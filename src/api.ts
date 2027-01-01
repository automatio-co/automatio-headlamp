// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

const URL = 'https://automatio.ai/api/v1/agent';

/** What a call means for a question. After `later` nothing is decided, the same call can be repeated. */
export type Reply =
  | { kind: 'running'; jobId: string }
  | { kind: 'done'; jobId: string; answer: string; credits: number }
  | { kind: 'failed'; text: string }
  | { kind: 'later'; text: string };

const REFUSALS: Record<number, string> = {
  401: 'The API key is wrong or was deleted. Enter another one in the settings.',
  402: 'The Automatio account has no credits left.',
  403: 'This API key may not start the agent. Make one with "Agent runs" ticked.',
};

export function readReply(status: number, body: any): Reply {
  if (status === 429) {
    return {
      kind: 'later',
      text: 'automatio.ai received too many requests. Headlamp tries again.',
    };
  }
  if (status >= 400 && status < 500) {
    return {
      kind: 'failed',
      text: REFUSALS[status] ?? `automatio.ai refused the question (${status}).`,
    };
  }
  const jobId = body?.jobId;
  if (status >= 300 || typeof jobId !== 'string') {
    return { kind: 'later', text: `automatio.ai has a problem (${status}). Headlamp tries again.` };
  }
  switch (body.status) {
    case 'running':
      return { kind: 'running', jobId };
    case 'completed':
      return {
        kind: 'done',
        jobId,
        answer: body.result || body.resultWithheld || 'The agent left no text.',
        credits: body.creditsSpent ?? 0,
      };
    default:
      return { kind: 'failed', text: `The agent stopped: ${body.error || body.status}` };
  }
}

async function send(url: string, key: string, body?: object): Promise<Reply> {
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(60_000),
    });
    return readReply(response.status, await response.json().catch(() => undefined));
  } catch {
    return {
      kind: 'later',
      text: 'The browser could not reach automatio.ai. Headlamp tries again.',
    };
  }
}

/** The server answers a repeated id with the job it already started, so nothing runs twice. */
export const startJob = (key: string, id: string, goal: string) =>
  send(URL, key, { goal, idempotencyKey: id });

export const readJob = (key: string, jobId: string) =>
  send(`${URL}/${encodeURIComponent(jobId)}`, key);
