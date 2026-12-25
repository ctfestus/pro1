import { beforeEach, describe, expect, it, vi } from 'vitest';

// The player saves drafts by itself, so a draft from a second tab can arrive after the submission.
// It must be refused, and never turn submitted work back into a draft.

vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireUser: vi.fn(async () => ({ user: { id: 'stu1' }, serviceDb: {}, token: 't' })),
}));
vi.mock('@/lib/admin-client', () => ({ adminClient: vi.fn() }));

import { adminClient } from '@/lib/admin-client';
import { POST } from '@/app/api/assignments/submit-scenario/route';

let row: { id: string; status: string } | null;

// Applies each update only to a row that matches its filters, as the database does.
function db() {
  const fixed: Record<string, any> = {
    assignments: { id: 'a1', type: 'standard', status: 'published', cohort_ids: ['c1'], group_ids: [], config: { scenarios: [{ id: 's1', title: 'S', tasks: [{ id: 't1', type: 'text', title: 'T' }] }] } },
    students: { id: 'stu1', cohort_id: 'c1', role: 'student' },
  };
  return {
    from(table: string) {
      let change: any = null;
      const filters: Record<string, unknown> = {};
      const run = async () => {
        if (table !== 'assignment_submissions') return { data: fixed[table], error: null };
        if (!change) return { data: row, error: null };
        if (row && filters.status && filters.status !== row.status) return { data: null, error: null };
        row = { id: 'sub1', ...row, ...change };
        return { data: row, error: null };
      };
      const query: any = {
        select: () => query, is: () => query, single: run, maybeSingle: run,
        eq: (key: string, value: unknown) => { filters[key] = value; return query; },
        update: (value: any) => { change = value; return query; },
        insert: (value: any) => { change = value; return query; },
      };
      return query;
    },
  };
}
const send = (asDraft: boolean) => POST(new Request('http://localhost/api/assignments/submit-scenario', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ assignmentId: 'a1', asDraft, answers: [{ taskId: 't1', text: '<p>Answer</p>' }] }),
}) as any);

beforeEach(() => { row = null; vi.mocked(adminClient).mockReturnValue(db() as any); });

describe('POST /api/assignments/submit-scenario', () => {
  it('saves a first draft, then updates it', async () => {
    expect((await send(true)).status).toBe(200);
    expect((await send(true)).status).toBe(200);
    expect(row?.status).toBe('draft');
  });

  it('refuses a draft that arrives after the submission', async () => {
    row = { id: 'sub1', status: 'submitted' };
    expect((await send(true)).status).toBe(409);
    expect(row.status).toBe('submitted');
  });

  it('still accepts a resubmission until the work is graded', async () => {
    row = { id: 'sub1', status: 'submitted' };
    expect((await send(false)).status).toBe(200);
    row = { id: 'sub1', status: 'graded' };
    expect((await send(false)).status).toBe(409);
  });
});
