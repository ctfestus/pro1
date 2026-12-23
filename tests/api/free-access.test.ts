import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({ requireRole: vi.fn() }));
const pricing = vi.hoisted(() => ({ revalidate: vi.fn() }));

vi.mock('@/lib/api-auth', () => ({
  requireRole: authState.requireRole,
  isAuthError: (result: any) => result?.error instanceof NextResponse,
}));
vi.mock('@/lib/revalidate-pricing', () => ({ revalidatePricingPage: pricing.revalidate }));

import { GET, POST } from '@/app/api/free-access/route';

type Call = { table: string; update: Record<string, unknown> | null; filters: Array<[string, string, unknown]> };

// Reads return the table's rows; an update returns the rows its filters match, as Postgres would.
function makeDb(rows: Record<string, any[]>) {
  const calls: Call[] = [];
  const from = vi.fn((table: string) => {
    const call: Call = { table, update: null, filters: [] };
    calls.push(call);
    const chain: any = {
      select: vi.fn(() => chain),
      order: vi.fn(() => chain),
      eq: vi.fn((column: string, value: unknown) => { call.filters.push(['eq', column, value]); return chain; }),
      in: vi.fn((column: string, values: unknown) => { call.filters.push(['in', column, values]); return chain; }),
      update: vi.fn((payload: Record<string, unknown>) => { call.update = payload; return chain; }),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => {
        const all = rows[table] ?? [];
        const data = call.update
          ? all.filter((row) => call.filters.every(([op, column, value]) => (op === 'eq' ? row[column] === value : (value as unknown[]).includes(row[column]))))
            .map((row) => ({ id: row.id }))
          : all;
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    return chain;
  });
  return { db: { from }, calls };
}

const signedIn = (role: string, db: unknown) => authState.requireRole.mockResolvedValue({ user: { id: 'me' }, role, serviceDb: db });
const get = () => new NextRequest('http://localhost/api/free-access');
const post = (body: unknown) => new NextRequest('http://localhost/api/free-access', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

const CONTENT = {
  courses: [
    { id: 'c1', status: 'published', title: 'In a plan', available_to_everyone: false, free_until: null, cohort_ids: ['plan-cohort', 'boot'], user_id: 'me' },
    { id: 'c2', status: 'published', title: 'Only through a path', available_to_everyone: true, free_until: null, cohort_ids: [], user_id: 'me' },
    { id: 'c3', status: 'published', title: 'Nobody else', available_to_everyone: true, free_until: '2999-01-05', cohort_ids: [], user_id: 'someone-else' },
  ],
  virtual_experiences: [],
  certifications: [],
  learning_paths: [
    { id: 'p1', status: 'published', title: 'Path with a cohort', available_to_everyone: false, free_until: null, cohort_ids: ['boot'], instructor_id: 'me', item_ids: ['c2'] },
    { id: 'p2', status: 'published', title: 'Path without cohorts', available_to_everyone: true, free_until: null, cohort_ids: [], instructor_id: 'me', item_ids: ['c3'] },
  ],
  cohorts: [{ id: 'plan-cohort', name: 'Subscription - Basic' }, { id: 'boot', name: 'AI Career Accelerator 26.2' }],
  subscription_plans: [{ cohort_id: 'plan-cohort', name: 'Basic' }],
};

describe('free access list', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is closed to anyone but instructors and admins', async () => {
    authState.requireRole.mockResolvedValue({ error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) });
    expect((await GET(get())).status).toBe(403);
    expect(authState.requireRole).toHaveBeenCalledWith(expect.anything(), ['instructor', 'admin']);
  });

  it('shows who keeps access: plans by name, cohorts, or a path with cohorts', async () => {
    signedIn('instructor', makeDb(CONTENT).db);
    const { items } = await (await GET(get())).json();
    const byId = Object.fromEntries(items.map((item: any) => [item.id, item]));

    expect(byId.c1).toMatchObject({ table: 'courses', free: false, keeps: ['Basic', 'AI Career Accelerator 26.2'], viaPaths: [], editable: true });
    expect(byId.c2).toMatchObject({ free: true, freeUntil: null, keeps: [], viaPaths: ['Path with a cohort'] });
    // A path that is only free does not count: its access ends with the promotion.
    expect(byId.c3).toMatchObject({ freeUntil: '2999-01-05', keeps: [], viaPaths: [], editable: false });
  });

  it('marks items opened to everyone by a free learning path', async () => {
    signedIn('instructor', makeDb(CONTENT).db);
    const { items } = await (await GET(get())).json();
    const byId = Object.fromEntries(items.map((item: any) => [item.id, item]));

    expect(byId.c3.freeVia).toEqual(['p2']);
    // p1 includes c2 but is not free, so it opens nothing to everyone.
    expect(byId.c2.freeVia).toEqual([]);
    expect(byId.p2.freeVia).toEqual([]);
  });

  it('lets an admin change content anyone owns', async () => {
    signedIn('admin', makeDb(CONTENT).db);
    const { items } = await (await GET(get())).json();
    expect(items.every((item: any) => item.editable)).toBe(true);
  });
});

describe('making content free or ending it', () => {
  beforeEach(() => vi.clearAllMocks());

  it('makes an instructor\'s own items free until a day, and skips the rest', async () => {
    const recorder = makeDb(CONTENT);
    signedIn('instructor', recorder.db);

    const response = await POST(post({ free: true, freeUntil: '2999-01-31', items: [{ table: 'courses', id: 'c1' }, { table: 'courses', id: 'c3' }] }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ changed: 1, skipped: 1 });
    const update = recorder.calls.find((call) => call.update)!;
    expect(update.update).toEqual({ available_to_everyone: true, free_until: '2999-01-31' });
    expect(update.filters).toContainEqual(['eq', 'user_id', 'me']);
    expect(pricing.revalidate).toHaveBeenCalled();
  });

  it('ends free access with the end date cleared, on any owner\'s content for an admin', async () => {
    const recorder = makeDb(CONTENT);
    signedIn('admin', recorder.db);

    const response = await POST(post({ free: false, freeUntil: '2999-01-31', items: [{ table: 'courses', id: 'c3' }, { table: 'learning_paths', id: 'p2' }] }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ changed: 2 });
    const updates = recorder.calls.filter((call) => call.update);
    expect(updates.map((call) => call.table)).toEqual(['courses', 'learning_paths']);
    for (const call of updates) {
      expect(call.update).toEqual({ available_to_everyone: false, free_until: null });
      expect(call.filters.some(([, column]) => column === 'user_id' || column === 'instructor_id')).toBe(false);
    }
  });

  it('changes published content only, and counts the rest as skipped', async () => {
    const recorder = makeDb({ ...CONTENT, courses: [...CONTENT.courses, { id: 'd1', status: 'draft', title: 'Unpublished since the list loaded', available_to_everyone: false, free_until: null, cohort_ids: [], user_id: 'me' }] });
    signedIn('admin', recorder.db);

    const response = await POST(post({ free: true, items: [{ table: 'courses', id: 'c1' }, { table: 'courses', id: 'd1' }] }));

    expect(await response.json()).toMatchObject({ changed: 1, skipped: 1 });
    expect(recorder.calls.find((call) => call.update)!.filters).toContainEqual(['eq', 'status', 'published']);
  });

  it.each([
    ['a past day', { free: true, freeUntil: '2020-01-05', items: [{ table: 'courses', id: 'c1' }] }],
    ['a date that is not one', { free: true, freeUntil: 'soon', items: [{ table: 'courses', id: 'c1' }] }],
    ['no items', { free: true, items: [] }],
    ['a table that cannot be promoted', { free: true, items: [{ table: 'books', id: 'b1' }] }],
    ['no free flag', { items: [{ table: 'courses', id: 'c1' }] }],
  ])('refuses %s', async (_label, body) => {
    const recorder = makeDb(CONTENT);
    signedIn('instructor', recorder.db);
    expect((await POST(post(body))).status).toBe(400);
    expect(recorder.calls.some((call) => call.update)).toBe(false);
  });
});
