// A student who leaves an exam is told their answers are saved, so "ok" has to mean saved, whatever
// other tabs are doing. The fake table below applies every filter the route sends, the way Postgres
// would, so a write that should not match really does not.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CERT = '11111111-1111-4111-8111-111111111111';
const QUESTIONS = vi.hoisted(() => [['q1', 'on the page'], ['q2', 'tab B']].map(([id, answer]) => (
  { id, type: 'multiple_choice', question: id, options: [answer, 'other'], correctAnswer: answer })));
const ensureCertificate = vi.hoisted(() => vi.fn(async () => ({ certId: 'cert-1', isNew: false })));
const db = vi.hoisted(() => ({
  rows: [] as any[], readError: null as any, updateError: null as any,
  /** Runs once, between a save's read and its write. */
  beforeWrite: null as null | (() => void | Promise<void>),
}));

vi.mock('@/lib/api-auth', () => ({
  requireStudentUser: async () => ({ user: { id: 'student-1', email: 's@example.test' } }),
  isAuthError: () => false,
}));
vi.mock('next/server', async original => ({ ...await original<typeof import('next/server')>(), after: () => {} }));
vi.mock('@/lib/issue-certificate', async original => ({ ...await original<typeof import('@/lib/issue-certificate')>(), ensureCertificate }));
vi.mock('@/lib/admin-client', () => ({
  adminClient: () => ({
    from: (table: string) => {
      let update: any = null;
      const filters: [string, any][] = [];
      const run = async () => {
        if (table === 'certifications') return { data: { id: CERT, user_id: 'owner', status: 'published', available_to_everyone: true, time_limit: 45, passmark: 70, questions: QUESTIONS }, error: null };
        if (table === 'students') return { data: { role: 'student', cohort_id: null }, error: null };
        if (update && db.beforeWrite) { const hook = db.beforeWrite; db.beforeWrite = null; await hook(); }
        const error = update ? db.updateError : db.readError;
        if (error) return { data: null, error };
        const rows = db.rows.filter(r => filters.every(([k, v]) => (r[k] ?? null) === v));
        if (update) rows.forEach(r => Object.assign(r, structuredClone(update)));
        return { data: structuredClone(rows), error: null };
      };
      const q: any = {
        update: (values: any) => { update = values; return q; },
        eq: (k: string, v: any) => { filters.push([k, v]); return q; },
        is: (k: string, v: any) => { filters.push([k, v]); return q; },
        maybeSingle: async () => { const r = await run(); return Array.isArray(r.data) ? { ...r, data: r.data[0] ?? null } : r; },
        then: (ok: any, bad: any) => run().then(ok, bad),
      };
      for (const m of ['select', 'order', 'limit', 'contains', 'or', 'not']) q[m] = () => q;
      return q;
    },
  }),
}));

import { POST } from '@/app/api/certification-attempt/route';

const call = async (action: string, body: Record<string, unknown> = {}) => {
  const res = await POST(new Request('http://localhost/api/certification-attempt', {
    method: 'POST', body: JSON.stringify({ action, certification_id: CERT, attempt_id: 'attempt-1', ...body }),
  }) as any) as Response;
  return { status: res.status, body: await res.json() };
};
const save = (answers: Record<string, unknown>, replaces: Record<string, string[]> = {}, extra = {}) =>
  call('save-progress', { current_question_index: 1, answers, replaces, ...extra });
const row = (id: string, answers = {}) => ({
  id, certification_id: CERT, student_id: 'student-1', completed_at: null, current_question_index: 0,
  answers, proctor: {}, question_ids: [], started_at: new Date().toISOString(), updated_at: '2026-01-01T00:00:00.123456+00:00',
});
const attempt = () => db.rows.find(r => r.id === 'attempt-1');

beforeEach(() => {
  ensureCertificate.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.assign(db, { rows: [row('attempt-1', { q1: 'old' })], readError: null, updateError: null, beforeWrite: null });
});

describe('changing an answer', () => {
  it('records an answer the student changed, including after a reply was lost', async () => {
    expect(await save({ q1: 'a', q2: 'b' }, { q1: ['old'], q2: [] })).toEqual({ status: 200, body: { ok: true } });
    expect(attempt().answers).toEqual({ q1: 'a', q2: 'b' });
    // The page never heard that 'a' was saved, but it knows it sent it.
    expect((await save({ q1: 'c' }, { q1: ['old', 'a'] })).body).toEqual({ ok: true });
    expect(attempt().answers).toEqual({ q1: 'c', q2: 'b' });
  });

  it('does not let a skipped exercise, or one whose solution was viewed, be answered again', async () => {
    const q1 = JSON.stringify({ skipped: true }), q2 = JSON.stringify({ solutionViewed: true });
    attempt().answers = { q1, q2 };
    expect((await save({ q1: '{"passed":true}', q2: '{"passed":true}' }, { q1: [q1], q2: [q2] })).body).toEqual({ ok: true });
    expect(attempt().answers).toEqual({ q1, q2 });
  });
});

describe('two tabs', () => {
  it('keeps the newer answer when an older tab sends a delayed change, and says so', async () => {
    await save({ q1: 'newer' }, { q1: ['old'] });
    const late = await save({ q1: 'delayed', q2: 'b' }, { q1: ['old'], q2: [] });
    expect(late.body.ignored).toBe('newer_answer');
    expect(attempt().answers).toEqual({ q1: 'newer', q2: 'b' });
  });

  it('keeps the recorded answer when a page did not change it', async () => {
    expect((await save({ q1: 'stale', q2: 'b' }, { q2: [] })).body).toEqual({ ok: true });
    expect(attempt().answers).toEqual({ q1: 'old', q2: 'b' });
    await save({ q1: 'stale' }, undefined);
    expect(attempt().answers.q1).toBe('old');
  });

  it('keeps both answers when two saves overlap', async () => {
    db.beforeWrite = async () => { expect((await save({ q3: 'tab B' }, { q3: [] })).body).toEqual({ ok: true }); };
    expect((await save({ q2: 'tab A' }, { q2: [] })).body).toEqual({ ok: true });
    expect(attempt().answers).toEqual({ q1: 'old', q2: 'tab A', q3: 'tab B' });
    await Promise.all([save({ q4: 'x' }, { q4: [] }), save({ q5: 'y' }, { q5: [] }), save({ q6: 'z' }, { q6: [] })]);
    expect(attempt().answers).toMatchObject({ q4: 'x', q5: 'y', q6: 'z' });
  });

  it('keeps the first answer when two overlapping saves change the same one', async () => {
    db.beforeWrite = async () => { await save({ q1: 'first' }, { q1: ['old'] }); };
    expect((await save({ q1: 'second' }, { q1: ['old'] })).body.ignored).toBe('newer_answer');
    expect(attempt().answers.q1).toBe('first');
  });
});

describe('submitting', () => {
  it('refuses an automatic submission that would replace a newer answer', async () => {
    // The page's last save failed or its reply was lost, so it was never told that it is out of date.
    attempt().answers = { q1: 'newer' };
    const res = await call('complete-attempt', { final_answers: { q1: 'stale' }, replaces: { q1: ['old', 'stale'] } });
    expect(res.body).toEqual({ ok: true, ignored: 'newer_answer' });
    expect(attempt()).toMatchObject({ completed_at: null, answers: { q1: 'newer' } });
  });

  it('accepts an automatic submission of answers only this page has', async () => {
    const res = await call('complete-attempt', { final_answers: { q1: 'changed', q2: 'b' }, replaces: { q1: ['old'], q2: [] } });
    expect(res.body.ignored).toBeUndefined();
    expect(attempt().completed_at).not.toBeNull();
    expect(attempt().answers).toEqual({ q1: 'changed', q2: 'b' });
  });

  it('accepts one whose last save was recorded but never confirmed', async () => {
    attempt().answers = { q1: 'mine' };
    expect((await call('complete-attempt', { final_answers: { q1: 'mine' }, replaces: { q1: ['old', 'mine'] } })).body.ignored).toBeUndefined();
    expect(attempt().completed_at).not.toBeNull();
  });

  it('takes every answer on the page when the student submits', async () => {
    attempt().answers = { q1: 'recorded', q3: 'c' };
    await call('complete-attempt', { final_answers: { q1: 'on the page', q2: 'b' } });
    expect(attempt().answers).toEqual({ q1: 'on the page', q2: 'b', q3: 'c' });
  });
});

describe('while an attempt is being scored', () => {
  it('scores again with an answer another tab saves meanwhile', async () => {
    db.beforeWrite = async () => { expect((await save({ q2: 'tab B' }, { q2: [] })).body).toEqual({ ok: true }); };
    const res = await call('complete-attempt', { final_answers: { q1: 'on the page' } });
    expect(res.body).toMatchObject({ ok: true, correctQuestions: 2, totalQuestions: 2, score: 100 });
    expect(attempt()).toMatchObject({ passed: true, score: 100, answers: { q1: 'on the page', q2: 'tab B' } });
  });

  it('leaves an attempt that is abandoned meanwhile as it is, and issues no certificate', async () => {
    db.beforeWrite = async () => { await call('abandon-attempt'); };
    const res = await call('complete-attempt', { final_answers: { q1: 'on the page', q2: 'tab B' } });
    expect(res.body).toEqual({ ok: true, ignored: 'no_active_attempt' });
    expect(attempt()).toMatchObject({ passed: false, score: 0, answers: { q1: 'old' } });
    expect(ensureCertificate).not.toHaveBeenCalled();
  });

  it('refuses an automatic submission when a newer answer arrives meanwhile', async () => {
    db.beforeWrite = async () => { await save({ q1: 'newer' }, { q1: ['old'] }); };
    const res = await call('complete-attempt', { final_answers: { q1: 'stale' }, replaces: { q1: ['old'] } });
    expect(res.body).toEqual({ ok: true, ignored: 'newer_answer' });
    expect(attempt()).toMatchObject({ completed_at: null, answers: { q1: 'newer' } });
  });
});

describe('an old page and a later attempt', () => {
  beforeEach(() => {
    attempt().completed_at = '2026-01-01T00:00:00Z';
    db.rows.push(row('attempt-2', { q1: 'fresh' }));
  });

  it('cannot save into, submit or end it', async () => {
    const before = structuredClone(db.rows);
    expect((await save({ q1: 'x', q2: 'y' }, { q1: ['fresh'], q2: [] })).body.ignored).toBe('no_active_attempt');
    expect((await call('complete-attempt')).body).toEqual({ ok: true, ignored: 'no_active_attempt' });
    await call('abandon-attempt');
    expect(db.rows).toEqual(before);
  });

  it('still serves a page opened before attempt ids were sent', async () => {
    expect((await save({ q2: 'y' }, {}, { attempt_id: undefined })).body).toEqual({ ok: true });
    expect(db.rows[1].answers).toEqual({ q1: 'fresh', q2: 'y' });
  });
});

describe('when nothing can be recorded', () => {
  it('says the attempt is over', async () => {
    db.beforeWrite = () => { attempt().completed_at = '2026-01-01T00:00:00Z'; };
    expect((await save({ q2: 'b' }, { q2: [] })).body.ignored).toBe('no_active_attempt');
    Object.assign(attempt(), { completed_at: null, started_at: new Date(Date.now() - 46 * 60_000).toISOString() });
    expect((await save({ q2: 'b' }, { q2: [] })).body.ignored).toBe('time_expired');
    expect(attempt().answers).toEqual({ q1: 'old' });
  });

  it('fails when the database does, rather than calling the attempt over', async () => {
    db.updateError = { message: 'down' };
    expect((await save({ q2: 'b' }, { q2: [] })).status).toBe(500);
    db.updateError = null; db.readError = { message: 'down' };
    expect((await save({ q2: 'b' }, { q2: [] })).status).toBe(500);
    expect((await call('complete-attempt')).status).toBe(500);
  });
});
