// Copyright (c) 2027 Automatio OÜ
// SPDX-License-Identifier: MIT

import { readReply } from './api';
import { after, Task } from './tasks';

const TASK: Task = {
  id: '1',
  question: 'Why?',
  about: '',
  askedAt: 0,
  state: 'running',
  goal: 'Why?',
};

describe('readReply', () => {
  it('reads the state of a job', () => {
    expect(readReply(202, { jobId: 'j1', status: 'running' })).toEqual({
      kind: 'running',
      jobId: 'j1',
    });
    expect(
      readReply(200, { jobId: 'j1', status: 'completed', result: 'Text', creditsSpent: 14 })
    ).toEqual({ kind: 'done', jobId: 'j1', answer: 'Text', credits: 14 });
    expect(
      readReply(200, { jobId: 'j1', status: 'completed', result: null, resultWithheld: 'Withheld' })
    ).toMatchObject({ answer: 'Withheld', credits: 0 });
    expect(readReply(200, { jobId: 'j1', status: 'cancelled' })).toEqual({
      kind: 'failed',
      text: 'The agent stopped: cancelled',
    });
  });

  it.each([400, 401, 402, 403, 404])('ends with status %i', status => {
    expect(readReply(status, {}).kind).toBe('failed');
  });

  it.each([429, 500, 503])('tries again with status %i', status => {
    expect(readReply(status, {}).kind).toBe('later');
  });

  it('tries again when the answer is not ours', () => {
    expect(readReply(200, undefined).kind).toBe('later');
    expect(readReply(200, { error: 'x' }).kind).toBe('later');
  });
});

describe('after', () => {
  it('keeps what is sent until the server has it', () => {
    const later = after(TASK, { kind: 'later', text: 'Wait' });
    expect(later).toMatchObject({ state: 'running', goal: 'Why?', note: 'Wait' });

    const running = after(later, { kind: 'running', jobId: 'j1' });
    expect(running.goal).toBeUndefined();
    expect(running.note).toBeUndefined();
    expect(running.jobId).toBe('j1');
  });
});
