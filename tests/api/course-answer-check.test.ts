import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-auth')>();
  const requireUser = vi.fn();
  return { ...actual, requireUser, requireStudentUser: requireUser, requireRole: requireUser };
});
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/redis', () => ({ getRedis: () => null }));

import { requireUser } from '@/lib/api-auth';
import { createClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/course/route';
import { PATCH, PUT } from '@/app/api/forms/route';
import { signAnswerCheck } from '@/lib/answer-check-attempt';

// Made-up data only: the repository is public, so real exercises and their answers stay out of it.
const seed = (rows: string) => `CREATE TABLE sales (id INTEGER, amount INTEGER); INSERT INTO sales VALUES ${rows};`;
const exercise = () => ({
  id: 'q1', type: 'answer_check', question: 'Check the total', options: [], correctAnswer: '',
  sqlTables: [{ tableName: 'sales', seedSql: seed('(1, 100), (1, 100), (2, 50)') }],
  answerCheck: {
    bossName: 'Efua', bossRole: '', bossMessage: 'What are total sales?', prompt: 'Total sales?', reply: 'Here it is.',
    query: 'SELECT SUM(amount) FROM sales', dataNotes: [], resultFormat: 'Return one number.',
  },
});
const wrongKey = () => ({
  aiIsRight: false, reasons: ['Sale 1 is in the table twice', 'A sale is missing'], rightReason: 0,
  numberLabel: 'Too high by', number: 100, correctQuery: 'SELECT SUM(amount) FROM (SELECT DISTINCT * FROM sales)',
  hiddenCases: [{ message: 'another sale is doubled', seedSql: seed('(1, 5), (2, 7), (2, 7)') }, { message: 'nothing is doubled', seedSql: seed('(1, 5)') }],
  wrongDecision: 'SECRET look again', wrongReason: 'SECRET not that', rightReasonNote: 'SECRET yes', studentReply: 'SECRET reply', bossReply: 'SECRET thanks', lesson: 'SECRET lesson',
});
const RIGHT = 'SELECT SUM(amount) FROM (SELECT DISTINCT id, amount FROM sales)';

type Row = Record<string, any>;
let db: { course: Row; keys: Row[]; attempts: Row[] };
let failing = ''; // a table whose writes fail
let throws = false; // ... by throwing, not by returning an error

/** Just enough of Supabase to keep an attempt between requests. */
function client() {
  return {
    from(table: string) {
      const rows = table === 'courses' ? [db.course] : table === 'course_answer_keys' ? db.keys : table === 'course_attempts' ? db.attempts
        : table === 'students' ? [{ id: 'student1', role: 'student', cohort_id: null }] : [];
      let hits = rows.slice();
      let change: Row | null = null;
      let removing = false;
      const done = () => { if (change && table === failing && throws) throw new Error('down'); if (change && table !== failing) hits.forEach(r => Object.assign(r, change)); return hits; };
      const error = () => (change && table === failing ? { message: 'down' } : null);
      const b: any = {
        select: () => b, order: () => b, limit: () => b, in: (c: string, v: unknown[]) => { hits = hits.filter(r => v.includes(r[c])); if (removing) hits.forEach(r => rows.splice(rows.indexOf(r), 1)); return b; }, delete: () => { removing = true; return b; }, contains: () => b, not: (c: string) => { hits = hits.filter(r => r[c] != null); return b; },
        eq: (c: string, v: unknown) => { hits = hits.filter(r => r[c] === undefined || r[c] === v); return b; },
        is: (c: string, v: unknown) => { hits = hits.filter(r => (r[c] ?? null) === v); return b; },
        update: (u: Row) => { change = u; return b; },
        insert: (r: Row) => { const row = { id: `a${rows.length + 1}`, completed_at: null, ...r }; rows.push(row); hits = [row]; return b; },
        upsert: (rs: Row[]) => { change = {}; if (table !== failing) for (const r of rs) { const old = rows.find(x => x.question_id === r.question_id); if (old) Object.assign(old, r); else rows.push(r); } hits = []; return b; },
        single: async () => ({ data: done()[0] ?? null, error: null }),
        maybeSingle: async () => ({ data: done()[0] ?? null, error: null }),
        then: (ok: any, no: any) => Promise.resolve().then(() => ({ data: done(), error: error() })).then(ok, no),
      };
      return b;
    },
  };
}

const as = (id: string, role = 'student') =>
  vi.mocked(requireUser).mockResolvedValue({ user: { id, email: `${id}@example.com` }, serviceDb: client(), role, token: 't' } as any);

async function course(action: string, body: Row = {}) {
  const res = await POST(new Request('http://localhost/api/course', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' },
    body: JSON.stringify({ action, course_id: 'c1', question_id: 'q1', ...body }),
  }) as any) as unknown as Response;
  return { status: res.status, body: await res.json() };
}
const step = (name: string, body?: Row) => course(`answer-check-${name}`, body);
const stored = () => JSON.parse(db.attempts[0].answers.q1);

async function solve() {
  await step('decide', { trust: false });
  await step('explain', { reason: 0, number: '100' });
  await step('fix', { query: RIGHT });
  return step('send');
}

beforeEach(() => {
  failing = '';
  throws = false;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  db = {
    course: { id: 'c1', user_id: 'owner1', title: 'SQL', status: 'published', cohort_ids: [], available_to_everyone: true, questions: [exercise()], passmark: 50, points_system: null },
    keys: [{ course_id: 'c1', question_id: 'q1', key: wrongKey() }],
    attempts: [],
  };
  vi.mocked(createClient).mockImplementation(client as any);
  as('student1');
});

describe('Check the AI: the steps', () => {
  it('goes from deciding to a signed pass', async () => {
    expect((await step('decide', { trust: false })).body.view).toMatchObject({ step: 2, aiIsRight: false, numberLabel: 'Too high by' });
    expect((await step('explain', { reason: 0, number: 'GHS 100' })).body.view.step).toBe(3);
    expect((await step('fix', { query: 'SELECT 150' })).body.fix).toEqual({ passed: false, shop: { passed: true }, hidden: { passed: false, failures: ['another sale is doubled', 'nothing is doubled'] } });
    expect((await step('fix', { query: RIGHT })).body.view.step).toBe(4);
    expect((await step('send')).body.view).toMatchObject({ step: 5, query: RIGHT, lesson: 'SECRET lesson' });
    expect(stored()).toMatchObject({ passed: true, firstDecision: 'wrong', tries: { decide: 1, explain: 1, fix: 2 } });
  });

  it('skips the fix when the AI is right', async () => {
    db.keys[0].key = { ...wrongKey(), aiIsRight: true, correctQuery: '', hiddenCases: [] };
    await step('decide', { trust: true });
    expect((await step('explain', { reason: 0, number: '100' })).body.view.step).toBe(4);
    expect((await step('send')).body.view.step).toBe(5);
  });

  it('opening an exercise starts no attempt', async () => {
    expect((await step('load')).body.view).toEqual({ step: 1, ran: false, solutionViewed: false });
    expect(db.attempts).toEqual([]);
  });

  it('sends nothing private before the student has decided', async () => {
    const before = [await step('load'), await step('run', { query: 'SELECT 1' })];
    for (const r of before) {
      const text = JSON.stringify(r.body);
      for (const secret of ['SECRET', 'aiIsRight', 'DISTINCT', 'Sale 1', 'doubled', 'Too high']) expect(text).not.toContain(secret);
    }
    const wrong = JSON.stringify((await step('decide', { trust: true })).body);
    expect(wrong).toContain('SECRET look again');
    expect(wrong).not.toContain('DISTINCT');
  });

  it('never sends the correct query or hidden data while the student is fixing theirs', async () => {
    await step('decide', { trust: false });
    const told = [await step('explain', { reason: 0, number: '100' }), await step('fix', { query: 'SELECT 150' })];
    for (const r of told) expect(JSON.stringify(r.body)).not.toMatch(/DISTINCT|INSERT/);
  });
});

describe('Check the AI: it cannot be cheated', () => {
  it('refuses a step that is not open', async () => {
    for (const s of ['explain', 'fix', 'send']) expect((await step(s, { reason: 0, number: '100', query: RIGHT })).status).toBe(409);
  });

  it('starts again from an answer the student wrote themselves', async () => {
    db.attempts.push({ id: 'a1', course_id: 'c1', student_id: 'student1', completed_at: null, answers: {} });
    await step('decide', { trust: false });
    const { version } = stored();
    for (const proof of [undefined, 'v1:made-up', signAnswerCheck('c1', 'student2', 'q1', version, 4)]) {
      db.attempts[0].answers = { q1: JSON.stringify({ step: 4, version, proof, tries: { decide: 0, explain: 0, fix: 0 } }) };
      expect((await step('send')).status).toBe(409);
    }
  });

  it('does not let save-progress write the answer', async () => {
    await step('decide', { trust: false });
    const before = db.attempts[0].answers.q1;
    await course('save-progress', { answers: { q1: JSON.stringify({ step: 5, passed: true }) }, current_question_index: 1 });
    expect(db.attempts[0].answers.q1).toBe(before);
  });

  it('does not count a forged pass, and counts a real one', async () => {
    db.attempts.push({ id: 'a1', course_id: 'c1', student_id: 'student1', completed_at: null, answers: { q1: JSON.stringify({ step: 5, passed: true, version: 'x', proof: 'v1:x' }) } });
    const forged = await course('complete-attempt', { answers: { q1: db.attempts[0].answers.q1 } });
    expect(forged.body).toMatchObject({ passed: false });
    Object.assign(db.attempts[0], { answers: {}, completed_at: null, passed: null });
    await solve();
    expect((await course('complete-attempt', { answers: {} })).body).toMatchObject({ passed: true });
  });

  it('viewing the solution ends it as not passed, but cannot take back a solved one', async () => {
    await step('decide', { trust: false });
    const out = await step('solution');
    expect(out.body.view.solution).toMatchObject({ number: 100, reason: 'Sale 1 is in the table twice' });
    expect(stored().passed).toBe(false);
    expect((await step('explain', { reason: 0, number: '100' })).status).toBe(409);

    db.attempts = [];
    await solve();
    expect((await step('solution')).status).toBe(409);
    expect(stored().passed).toBe(true);
  });
});

describe('Check the AI: when the exercise changes', () => {
  it('starts again after a marking change, and not after a wording change', async () => {
    await step('decide', { trust: false });
    const answer = db.attempts[0].answers.q1;
    db.keys[0].key.lesson = 'New words';
    expect((await step('load', { answer })).body).toMatchObject({ updated: false, view: { step: 2 } });
    db.keys[0].key.number = 99;
    expect((await step('load', { answer })).body).toMatchObject({ updated: true, view: { step: 1 } });
    expect((await step('explain', { reason: 0, number: '99' })).status).toBe(409);
  });

  it('leaves a finished course alone', async () => {
    await solve();
    const answer = db.attempts[0].answers.q1;
    Object.assign(db.attempts[0], { completed_at: '2026-01-01', passed: true });
    db.keys[0].key.number = 99;
    expect((await step('load', { answer, review: true })).body).toMatchObject({ updated: false, view: { step: 5 } });
    await step('run', { query: 'SELECT 1', answer });
    expect(db.attempts).toHaveLength(1);
    expect(db.attempts[0].answers.q1).toBe(answer);
  });
});

describe('Check the AI: saving and publishing a course', () => {
  const save = async (method: typeof PUT, body: Row) => {
    const res = await method(new Request('http://localhost/api/forms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) as any);
    return { status: res.status, body: await res.json() };
  };
  const put = (key: Row | undefined, q: Row = exercise()) => save(PUT, { id: 'c1', title: 'SQL', config: { isCourse: true, title: 'SQL', questions: [{ ...q, ...(key ? { answerCheckKey: key } : {}) }] } });
  beforeEach(() => as('owner1', 'instructor'));

  it('keeps the private answers out of the course', async () => {
    expect((await put({ ...wrongKey(), lesson: 'SECRET new' })).status).toBe(200);
    expect(JSON.stringify(db.course)).not.toContain('SECRET');
    expect(db.course.questions[0].answerCheck.query).toContain('SUM');
    expect(db.keys[0].key.lesson).toBe('SECRET new');
  });

  it('keeps the stored answers when none are sent', async () => {
    expect((await put(undefined)).status).toBe(200);
    expect(db.keys[0].key.lesson).toBe('SECRET lesson');
  });

  it('keeps the old question and the old answers together when either save fails', async () => {
    const changed = { ...exercise(), question: 'New title' };
    for (const keys of [db.keys, []]) { // changing stored answers, and adding the first ones
      db.keys = keys;
      const before = JSON.stringify(db);
      for (throws of [false, true]) for (failing of ['courses', 'course_answer_keys']) {
        expect((await put({ ...wrongKey(), lesson: 'SECRET new' }, changed)).status).toBe(500);
        expect(JSON.stringify(db)).toBe(before);
      }
    }
  });

  it('will not leave a live course with a broken exercise', async () => {
    const before = JSON.stringify(db);
    for (const [change, message] of [
      [{ correctQuery: 'SELECT nope FROM sales' }, /Correct query does not run/],
      [{ correctQuery: 'SELECT SUM(amount) FROM sales' }, /passes every check/],
      [{ hiddenCases: [] }, /at least two sets/],
      [{ testQueries: [{ query: RIGHT, shouldPass: false }] }, /Test 1/],
    ] as const) {
      const out = await put({ ...wrongKey(), ...change });
      expect(out.status).toBe(422);
      expect(out.body.error).toMatch(message);
    }
    expect(JSON.stringify(db)).toBe(before);
  });

  it('checks a draft when it is published', async () => {
    db.course.status = 'draft';
    db.keys = [];
    expect((await save(PATCH, { formId: 'c1', status: 'published' })).status).toBe(422);
    expect((await put({ ...wrongKey(), hiddenCases: [] })).status).toBe(200); // a draft may be unfinished
    expect((await save(PATCH, { formId: 'c1', status: 'published' })).status).toBe(422);
    await put(wrongKey());
    expect((await save(PATCH, { formId: 'c1', status: 'published' })).status).toBe(200);
  });
});
