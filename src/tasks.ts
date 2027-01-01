// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { readJob, Reply, startJob } from './api';

export interface Task {
  id: string;
  question: string;
  /** What the question is about, for the list only. It is not sent. */
  about: string;
  askedAt: number;
  state: 'running' | 'done' | 'failed';
  /** What is sent; gone once the server has it. */
  goal?: string;
  jobId?: string;
  answer?: string;
  credits?: number;
  note?: string;
}

const STORAGE_KEY = 'automatio.questions';
const MAX_TASKS = 50;
const LOOK_MS = 5_000;
const PAUSE_MS = 30_000;

const listeners = new Set<() => void>();
let cache: { text: string | null; tasks: Task[] } = { text: null, tasks: [] };

/** Always read anew: another tab of Headlamp may have changed the list. */
export function getTasks(): Task[] {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text !== cache.text) {
    let tasks: Task[] = [];
    try {
      tasks = JSON.parse(text ?? '[]');
    } catch {
      // Not ours, or damaged: the next question writes a new list.
    }
    cache = { text, tasks };
  }
  return cache.tasks;
}

function write(tasks: Task[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.slice(0, MAX_TASKS)));
  listeners.forEach(listener => listener());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export const removeTask = (id: string) => write(getTasks().filter(task => task.id !== id));

/** Does nothing when the task was removed in the meantime. */
function update(id: string, reply: Reply) {
  write(getTasks().map(task => (task.id === id ? after(task, reply) : task)));
}

export function after(task: Task, reply: Reply): Task {
  const base = { ...task, goal: undefined, note: undefined };
  switch (reply.kind) {
    case 'running':
      return { ...base, jobId: reply.jobId };
    case 'done':
      return {
        ...base,
        jobId: reply.jobId,
        state: 'done',
        answer: reply.answer,
        credits: reply.credits,
      };
    case 'failed':
      return { ...base, state: 'failed', note: reply.text };
    case 'later':
      return { ...task, note: reply.text };
  }
}

let getKey = () => '';
let timer: ReturnType<typeof setTimeout> | undefined;
let isLooking = false;

/** Looks for answers, one call at a time, as long as a question is running. */
async function look() {
  clearTimeout(timer);
  timer = undefined;
  if (isLooking) {
    return;
  }
  isLooking = true;
  let pause = LOOK_MS;
  for (const { id } of getTasks().filter(({ state }) => state === 'running')) {
    const task = getTasks().find(task => task.id === id);
    if (!task) {
      continue;
    }
    const key = getKey();
    const reply: Reply =
      key === ''
        ? { kind: 'later', text: 'Enter an API key of automatio.ai in the settings first.' }
        : task.jobId
        ? await readJob(key, task.jobId)
        : await startJob(key, id, task.goal ?? '');
    update(id, reply);
    if (reply.kind === 'later') {
      pause = PAUSE_MS;
      break;
    }
  }
  isLooking = false;
  if (getTasks().some(({ state }) => state === 'running')) {
    timer = setTimeout(look, pause);
  }
}

export function startLooking(readKey: () => string) {
  getKey = readKey;
  look();
}

/** `crypto.randomUUID` is missing where Headlamp is served without HTTPS. */
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('');

export function ask(question: string, about: string, goal: string): Task {
  const task: Task = {
    id: newId(),
    question: question.trim(),
    about,
    askedAt: Date.now(),
    state: 'running',
    goal,
  };
  write([task, ...getTasks()]);
  look();
  return task;
}
