# Automatio for Headlamp

Ask an AI agent why a pod, a node or another resource has a problem, from its page in [Headlamp](https://headlamp.dev). The agent runs on a large language model (LLM) at [automatio.ai](https://automatio.ai): what you send is processed by that LLM, and its answer can be wrong. The plugin itself connects to no LLM provider and needs no model key, only an API key of automatio.ai.

The agent searches documentation, release notes and issue trackers and answers with links to the sources.

For example:

- "What causes this problem, and how do I fix it?"
- "Is this a known bug in one of these versions? Link the issue and the release that fixes it."
- "Which of these images are out of date, and what changed since? Link the release notes."

![An answer about a pod that restarts again and again](https://raw.githubusercontent.com/automatio-co/automatio-headlamp/main/docs/answer.png)

The plugin reads the object and its events and changes nothing in the cluster, and the agent cannot reach the cluster. For a chat that works with an LLM of your own choice there is Headlamp's [AI Assistant](https://github.com/headlamp-k8s/plugins/tree/main/ai-assistant).

## Set up

1. Install the plugin:
   - **Desktop app:** open Plugin Catalog, search for Automatio and press Install. If it does not appear, switch off "Only official plugins" in the filters.
   - **In a cluster:** add `https://artifacthub.io/packages/headlamp/automatio-headlamp/automatio` as a source to [`pluginsManager`](https://github.com/kubernetes-sigs/headlamp/tree/main/charts/headlamp#pluginsmanager-configuration) of the Helm chart, or unpack the file from the [releases](https://github.com/automatio-co/automatio-headlamp/releases) in the plugins folder.
2. Make an API key at [automatio.ai, Integrations, API Keys](https://automatio.ai/integrations?tab=api-keys) and tick "Agent runs". "Max credits per job" limits what one question can spend.
3. In Headlamp open Settings, Plugins, automatio and enter the key. Everybody who uses Headlamp enters their own.

You need an account at automatio.ai. It is free to start: 1,000 credits, no card. Paid plans start at $18 a month. The question in the picture cost 128 credits.

## Use it

1. Open a pod, node, deployment or any other object and press the button with the lines and the magnifier, "Ask Automatio".
2. Choose an example or write a question. Change the text about the object if you want.
3. Press Ask. An answer usually takes a few minutes; you can go on working. A question also goes on when Headlamp is closed and opened again.

"Automatio" in the sidebar shows your questions and asks one without an object.

![The question and everything that is sent with it](https://raw.githubusercontent.com/automatio-co/automatio-headlamp/main/docs/question.png)

## What is sent, and where

- Your question, the text in the dialog, a short instruction ([goal.ts](https://github.com/automatio-co/automatio-headlamp/blob/main/src/goal.ts)) and your API key go from your browser to `https://automatio.ai`, and to no other server. Nothing is sent before you press Ask.
- The text has the kind, the version of Kubernetes, the state, the conditions, the containers with their images, and the warning events of the object. Environment variables, commands, labels, annotations and logs are not in it ([material.ts](https://github.com/automatio-co/automatio-headlamp/blob/main/src/material.ts)). The pages of secrets have no button.
- It replaces the names of the object, its namespace, its owner and its node, except common ones such as `kube-system`; IP addresses; private registries and hosts; e-mail addresses; IDs; and values after words such as token or password ([mask.ts](https://github.com/automatio-co/automatio-headlamp/blob/main/src/mask.ts)).
- The names of containers and public images stay, and this finds the usual places, not every name and secret. Read the text before you send it.
- The key and the last 50 questions are kept as plain text in the storage of your browser. Empty the field in the settings to remove the key.
- Pictures in an answer become links, so showing it loads nothing.
- The plugin itself collects no usage data. Privacy policy of the service: https://automatio.ai/privacy

The answers are written by an LLM. Check a command before you run it.

## When something goes wrong

| Message | What to do |
|---|---|
| The API key is wrong or was deleted | Enter a new one in the settings. |
| This API key may not start the agent | Make a key with "Agent runs" ticked. |
| The browser could not reach automatio.ai | Check whether your network lets you open https://automatio.ai. The plugin tries again every 30 seconds; remove the question to stop. |

Other problems: [open an issue](https://github.com/automatio-co/automatio-headlamp/issues) or write to support@automatio.ai.

## Development

```bash
npm ci
npm test
npm run build
HEADLAMP=/path/to/Headlamp-0.47.0-linux-x64/resources ENVTEST=/path/to/envtest node e2e/run.mjs
```

The last command starts a real Kubernetes API server and Headlamp and uses the plugin in Chrome; the calls to automatio.ai are answered on your computer. The plugin was used with Headlamp 0.47.0 on Linux, in the browser and in the desktop app. macOS and Windows are not tested.

The plugin is made by Automatio, not by the Headlamp team. MIT licence; the packages it contains are in [THIRD_PARTY_LICENSES.txt](https://github.com/automatio-co/automatio-headlamp/blob/main/THIRD_PARTY_LICENSES.txt).
