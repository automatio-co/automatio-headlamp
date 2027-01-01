// Uses the plugin in Headlamp with a real Kubernetes API server. Calls to automatio.ai are answered here.
//   HEADLAMP=/path/to/Headlamp-0.47.0-linux-x64/resources ENVTEST=/path/to/envtest node e2e/run.mjs
import { execFileSync, spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { chromium } from "playwright-core";

const { HEADLAMP, ENVTEST, CHROME } = process.env;
const root = path.resolve(import.meta.dirname, "..");
const shots = path.join(root, "build/e2e");
fs.mkdirSync(shots, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "headlamp-automatio-"));
const PORTS = { etcd: 23791, peer: 23801, api: 26443, headlamp: 24466 };
const children = [];

const start = (file, args, env = {}) => {
  const log = fs.openSync(path.join(shots, `${path.basename(file)}.log`), "w");
  const child = spawn(file, args, { env: { ...process.env, ...env }, stdio: ["ignore", log, log] });
  children.push(child);
};
const stop = () => children.reverse().forEach((child) => child.kill("SIGKILL"));
process.on("exit", stop);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

const waitFor = async (what, isTrue) => {
  for (let i = 0; i < 120; i++) {
    if (await Promise.resolve().then(isTrue).catch(() => false)) return console.log(`  ok: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Waited in vain for ${what}`);
};
const check = (what, isTrue) => {
  if (!isTrue) throw new Error(`Not true: ${what}`);
  console.log(`  ok: ${what}`);
};

// --- a cluster without nodes: the state of the objects is written by hand

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const file = (name, content) => {
  fs.writeFileSync(path.join(dir, name), content);
  return path.join(dir, name);
};
const kubeconfig = file(
  "config",
  JSON.stringify({
    apiVersion: "v1",
    kind: "Config",
    clusters: [{ name: "demo", cluster: { server: `https://127.0.0.1:${PORTS.api}`, "insecure-skip-tls-verify": true } }],
    users: [{ name: "admin", user: { token: "admin-token" } }],
    contexts: [{ name: "demo", context: { cluster: "demo", user: "admin" } }],
    "current-context": "demo",
  }),
);
start(path.join(ENVTEST, "etcd"), [
  `--data-dir=${dir}/etcd`,
  `--listen-client-urls=http://127.0.0.1:${PORTS.etcd}`,
  `--advertise-client-urls=http://127.0.0.1:${PORTS.etcd}`,
  `--listen-peer-urls=http://127.0.0.1:${PORTS.peer}`,
  `--initial-advertise-peer-urls=http://127.0.0.1:${PORTS.peer}`,
  `--initial-cluster=default=http://127.0.0.1:${PORTS.peer}`,
]);
start(path.join(ENVTEST, "kube-apiserver"), [
  `--etcd-servers=http://127.0.0.1:${PORTS.etcd}`,
  `--cert-dir=${dir}/certs`,
  `--secure-port=${PORTS.api}`,
  "--bind-address=127.0.0.1",
  "--service-cluster-ip-range=10.0.0.0/24",
  "--service-account-issuer=https://localhost",
  `--service-account-key-file=${file("sa.pub", publicKey)}`,
  `--service-account-signing-key-file=${file("sa.key", privateKey)}`,
  `--token-auth-file=${file("tokens.csv", "admin-token,admin,admin,system:masters\n")}`,
  "--authorization-mode=RBAC",
  "--disable-admission-plugins=ServiceAccount",
]);
const kubectl = (args, input) =>
  execFileSync(path.join(ENVTEST, "kubectl"), ["--kubeconfig", kubeconfig, ...args], {
    input: input && JSON.stringify(input),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "ignore"],
  });
const apply = (object) => kubectl(["apply", "-f", "-"], object);
const patchStatus = (kind, name, status, ...args) =>
  kubectl(["patch", kind, name, "--subresource=status", "--type=merge", "-p", JSON.stringify({ status }), ...args]);

const POD = "checkout-5d8c7b9f6-abcde";
const createObjects = () => {
  apply({ apiVersion: "v1", kind: "Namespace", metadata: { name: "shop" } });
  apply({ apiVersion: "v1", kind: "Node", metadata: { name: "worker-3" } });
  apply({
    apiVersion: "v1",
    kind: "Secret",
    metadata: { name: "database", namespace: "shop" },
    stringData: { password: "hunter2" },
  });
  apply({
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name: POD, namespace: "shop" },
    spec: {
      nodeName: "worker-3",
      containers: [
        { name: "app", image: "harbor.acme.example/shop/checkout:4.2.0", env: [{ name: "DB_PASSWORD", value: "hunter2" }] },
      ],
    },
  });
  patchStatus(
    "pod",
    POD,
    {
      phase: "Pending",
      conditions: [{ type: "Ready", status: "False", reason: "ContainersNotReady" }],
      containerStatuses: [
        {
          name: "app",
          image: "harbor.acme.example/shop/checkout:4.2.0",
          imageID: "",
          ready: false,
          restartCount: 7,
          state: { waiting: { reason: "CrashLoopBackOff", message: `back-off 5m0s restarting failed container=app pod=${POD}_shop` } },
          lastState: { terminated: { reason: "OOMKilled", exitCode: 137 } },
        },
      ],
    },
    "-n",
    "shop",
  );
  const { uid } = JSON.parse(kubectl(["get", "pod", POD, "-n", "shop", "-o", "json"])).metadata;
  apply({
    apiVersion: "v1",
    kind: "Event",
    metadata: { name: "one", namespace: "shop" },
    involvedObject: { apiVersion: "v1", kind: "Pod", name: POD, namespace: "shop", uid },
    type: "Warning",
    reason: "Unhealthy",
    message: 'Readiness probe failed: Get "http://10.244.1.7:8080/ready": context deadline exceeded',
    count: 12,
    firstTimestamp: new Date().toISOString(),
    lastTimestamp: new Date().toISOString(),
  });
};

// --- the browser

const ANSWER = `## Out of memory

| Exit code | Meaning |
|---|---|
| 137 | [Example entry](https://example.com/137) |

[This](javascript:alert(1)) is text. ![chart](http://127.0.0.1:9/chart.png)
<img src="http://127.0.0.1:9/x.png">`;
const server = { mode: "answer", calls: [], jobs: new Map() };
const answerCall = async (route) => {
  const request = route.request();
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const body = request.postDataJSON();
  server.calls.push({ url: request.url(), key: request.headers().authorization, body });
  const reply = (status, json) => route.fulfill({ status, json, headers: cors });
  if (/^\d+$/.test(server.mode)) return reply(Number(server.mode), { error: "Refused" });
  if (body) {
    if (!server.jobs.has(body.idempotencyKey)) server.jobs.set(body.idempotencyKey, `job-${server.jobs.size + 1}`);
    return reply(202, { jobId: server.jobs.get(body.idempotencyKey), status: "running" });
  }
  const jobId = request.url().split("/").pop();
  return server.mode === "hold"
    ? reply(200, { jobId, status: "running" })
    : reply(200, { jobId, status: "completed", result: ANSWER, creditsSpent: 14 });
};

const openApp = async (browser, origin) => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.stack));
  await page.route("https://automatio.ai/**", answerCall);
  await page.route("http://127.0.0.1:9/**", (route) => {
    problems.push(`A picture was loaded: ${route.request().url()}`);
    return route.abort();
  });
  const open = async (route) => {
    await page.goto(`${origin}/c/demo${route}`);
    await page.getByText("Automatio", { exact: true }).first().waitFor();
  };
  return { page, problems, open };
};

const ask = async (page, question) => {
  await page.getByLabel("Question", { exact: true }).fill(question);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
};

const use = async (browser, origin) => {
  const { page, problems, open } = await openApp(browser, origin);
  const shot = (name) => page.screenshot({ path: path.join(shots, `${name}.png`) });
  const main = page.locator("main");
  try {
    // A pod, and the key that is still missing.
    await open(`/pods/shop/${POD}`);
    await page.getByLabel("Disable guided tooltips").check();
    await page.getByLabel("Don't show again").check();
    await page.getByRole("button", { name: /close/i }).first().click();
    await page.getByRole("button", { name: "Ask Automatio" }).click();
    const key = page.getByLabel("API key of automatio.ai");
    await key.fill("not a key");
    await page.getByText("This is not an API key.").waitFor();
    await key.fill(" aut_test ");
    await shot("key");
    await page.getByRole("button", { name: "Save" }).click();
    const material = page.getByLabel("Sent with the question");
    await material.waitFor();
    const text = await material.inputValue();
    console.log(text.replace(/^/gm, "    | "));
    check("the state of the pod is in the text", /CrashLoopBackOff/.test(text) && /OOMKilled, exit code 137/.test(text));
    check("the event is in the text", text.includes('Event Unhealthy (12 times): Readiness probe failed: Get "http://IP:8080/ready"'));
    check("the version of the cluster is in the text", /Kubernetes: v1\./.test(text));
    check("no name is in the text", !/checkout|shop|worker-3|acme|hunter2/.test(text));
    await page.getByLabel("Examples").click();
    await page.getByRole("option", { name: /^What causes this problem/ }).click();
    check("an example fills the question", (await page.getByLabel("Question", { exact: true }).inputValue()).startsWith("What causes"));
    await shot("question");
    server.mode = "hold";
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await main.getByText("The agent is working.").waitFor();
    await waitFor("the question to arrive", () => server.calls.some(({ url }) => url.endsWith("/agent/job-1")));
    check("the key is sent", server.calls[0].key === "Bearer aut_test");
    check("the question and the text are sent", server.calls[0].body.goal.startsWith("What causes") && server.calls[0].body.goal.endsWith(text));
    check("no name is sent", !/checkout|shop|worker-3|acme|hunter2/.test(JSON.stringify(server.calls)));
    check("the list says what it was about", await main.getByText(`Pod ${POD}`).first().isVisible());

    // The page is closed and opened while the agent works.
    await open("/automatio");
    await main.getByText("The agent is working.").waitFor();
    server.mode = "answer";
    await main.getByRole("heading", { name: "Out of memory" }).waitFor({ timeout: 40_000 });
    check("markup in the answer is text", await main.getByText('<img src="http://127.0.0.1:9/x.png">').isVisible());
    check("there is no picture", (await main.locator("img").count()) === 0);
    check("no script link is in the answer", (await main.locator('a[href^="javascript"]').count()) === 0);
    check("the cost is shown", await main.getByText("14 credits").isVisible());
    await shot("answer");

    // A question without an object, and a server that is away for a while.
    server.mode = "503";
    await main.getByRole("button", { name: "Ask a question" }).click();
    check("nothing else is sent without an object", (await material.count()) === 0);
    await ask(page, "What is new?");
    await main.getByText("automatio.ai has a problem (503)").waitFor();
    server.mode = "answer";
    await main.getByRole("heading", { name: "Out of memory" }).waitFor({ timeout: 60_000 });
    check("nothing was started twice", server.jobs.size === 2);
    server.mode = "401";
    await main.getByRole("button", { name: "Ask a question" }).click();
    await ask(page, "And now?");
    await main.getByText("The API key is wrong or was deleted.").waitFor();
    await main.getByRole("button", { name: "Remove" }).click();
    await main.getByText("And now?").first().waitFor({ state: "detached" });
    check("the others are still there", (await main.getByText("What is new?").count()) > 0);

    // Other pages.
    await open("/nodes/worker-3");
    await page.getByRole("button", { name: "Ask Automatio" }).click();
    check("a node can be asked about", (await material.inputValue()).startsWith("Kind: Node"));
    await page.getByRole("button", { name: "Cancel" }).click();
    await open("/secrets/shop/database");
    await main.getByRole("heading", { name: /database/ }).first().waitFor();
    check("a secret has no button", (await page.getByRole("button", { name: "Ask Automatio" }).count()) === 0);
    await page.goto(`${origin}/settings/plugins/automatio`);
    await key.waitFor();
    check("the settings show the key", (await key.inputValue()) === "aut_test");
    await shot("settings");
    await key.fill("");
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByText("The key was removed.").waitFor();
    await waitFor("the key to go", async () => !(await page.evaluate(() => JSON.stringify({ ...localStorage }))).includes("aut_test"));
    check(`no errors in the page ${problems.join("\n")}`, problems.length === 0);
  } catch (error) {
    await shot("failed");
    throw error;
  }
};

let code = 1;
try {
  await waitFor("Kubernetes", () => kubectl(["get", "--raw", "/readyz"]) === "ok");
  await waitFor("its namespace", () => kubectl(["get", "namespace", "default"]));
  createObjects();
  const plugins = path.join(dir, "plugins");
  fs.mkdirSync(path.join(plugins, "automatio"), { recursive: true });
  for (const name of ["dist/main.js", "package.json"]) {
    fs.copyFileSync(path.join(root, name), path.join(plugins, "automatio", path.basename(name)));
  }
  start(path.join(HEADLAMP, "headlamp-server"), [
    `-kubeconfig=${kubeconfig}`,
    `-port=${PORTS.headlamp}`,
    "-listen-addr=127.0.0.1",
    `-html-static-dir=${path.join(HEADLAMP, "frontend")}`,
    `-plugins-dir=${plugins}`,
  ], { HOME: dir });
  const origin = `http://127.0.0.1:${PORTS.headlamp}`;
  await waitFor("Headlamp", async () => (await fetch(`${origin}/plugins`)).ok);
  const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : { channel: "chrome" });
  await use(browser, origin);
  await browser.close();
  console.log("PASS");
  code = 0;
} catch (error) {
  console.error(error);
}
stop();
await new Promise((resolve) => setTimeout(resolve, 500));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(code);
