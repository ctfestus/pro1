// Saving a course during a free promotion (migration 265): the editor's cohort list can be out of
// date after the plan picker has written, and the Free until date is checked, never guessed.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  row: {} as any,
  updates: [] as any[],
  deleted: [] as string[][],
  kinds: { boot1: 'bootcamp', boot2: 'bootcamp', plan1: 'subscription_plan' } as Record<string, string>,
}));

function chain(table: string): any {
  const c: any = {
    select: () => c,
    eq: () => c,
    in: (_col: string, ids: string[]) => {
      if (table === 'cohorts') return Promise.resolve({ data: ids.filter(id => h.kinds[id]).map(id => ({ id, cohort_kind: h.kinds[id] })), error: null });
      if (table === 'cohort_assignments') { h.deleted.push(ids); return Promise.resolve({ error: null }); }
      return c;
    },
    maybeSingle: async () => ({ data: table === 'courses' ? h.row : null }),
    update: (payload: any) => { h.updates.push(payload); return { eq: async () => ({ error: null }) }; },
    delete: () => c,
    upsert: async () => ({ error: null }),
  };
  return c;
}
const db = { from: (table: string) => chain(table) };

vi.mock('@/lib/api-auth', () => ({
  requireRole: async () => ({ user: { id: 'u1' }, serviceDb: db, role: 'instructor' }),
  requireUser: async () => ({ user: { id: 'u1' }, serviceDb: db, role: 'instructor' }),
  isAuthError: () => false,
}));
vi.mock('@/lib/admin-client', () => ({ adminClient: () => db }));
vi.mock('@/lib/vector', () => ({ getVectorIndex: () => null }));
vi.mock('@/lib/cloudinary-server', () => ({ cloudinary: {}, extractPublicId: () => null }));
vi.mock('@/lib/send-assignment-notification', () => ({ sendAssignmentNotifications: vi.fn() }));
vi.mock('@/lib/auto-register-event-cohorts', () => ({ autoRegisterEventCohorts: vi.fn() }));
vi.mock('@/lib/events/store-cache', () => ({ refreshEventsStore: vi.fn() }));

import { PUT } from '@/app/api/forms/route';

const put = (body: any) => PUT(new Request('http://localhost/api/forms', {
  method: 'PUT', body: JSON.stringify({ id: 'c1', config: { isCourse: true }, ...body }),
}) as any);

beforeEach(() => {
  h.row = { id: 'c1', user_id: 'u1', status: 'published', slug: 's', cohort_ids: ['boot1', 'plan1'], available_to_everyone: false, free_until: null };
  h.updates.length = 0;
  h.deleted.length = 0;
});

describe('saving a course while its plans changed in the same session', () => {
  it('keeps a plan cohort the editor did not send', async () => {
    // The plan picker added plan1 after the editor loaded with only boot1.
    const res = await put({ cohort_ids: ['boot1'], available_to_everyone: true, free_until: '2099-01-05' });
    expect(res.status).toBe(200);
    expect(h.updates[0].cohort_ids).toEqual(['boot1', 'plan1']);
    expect(h.updates[0].available_to_everyone).toBe(true);
    expect(h.deleted).toEqual([]);
  });

  it('does not put back a plan cohort the plan picker removed', async () => {
    h.row.cohort_ids = ['boot1'];
    await put({ cohort_ids: ['boot1', 'plan1'] });
    expect(h.updates[0].cohort_ids).toEqual(['boot1']);
  });

  it('still takes bootcamp cohorts from the editor', async () => {
    await put({ cohort_ids: ['boot2'] });
    expect(h.updates[0].cohort_ids).toEqual(['boot2', 'plan1']);
    expect(h.deleted).toEqual([['boot1']]);
  });
});

describe('the Free until date on save', () => {
  it('refuses a date it cannot read instead of making the promotion open-ended', async () => {
    const res = await put({ available_to_everyone: true, free_until: '5 Jan 2027' });
    expect(res.status).toBe(400);
    expect(h.updates).toEqual([]);
  });

  it('refuses a day that has passed, so a stale editor cannot turn an ended promotion back on', async () => {
    const res = await put({ available_to_everyone: true, free_until: '2020-01-05' });
    expect(res.status).toBe(400);
    expect(h.updates).toEqual([]);
  });

  it('keeps the stored date when the request leaves it out', async () => {
    h.row = { ...h.row, available_to_everyone: true, free_until: '2099-01-05' };
    await put({ title: 'Renamed' });
    expect(h.updates[0].free_until).toBe('2099-01-05');
  });

  it('keeps a promotion set on the Free access tab when an editor opened before it saves a title', async () => {
    h.row = { ...h.row, available_to_everyone: true, free_until: '2099-01-05' };
    // The editor loaded the course as not free and only the title changed, so it sends no promotion fields.
    await put({ title: 'Renamed', cohort_ids: ['boot1'] });
    expect(h.updates[0]).toMatchObject({ available_to_everyone: true, free_until: '2099-01-05' });
  });

  it('clears the date when the switch is turned off', async () => {
    h.row = { ...h.row, available_to_everyone: true, free_until: '2099-01-05' };
    await put({ available_to_everyone: false, free_until: '2099-01-05' });
    expect(h.updates[0]).toMatchObject({ available_to_everyone: false, free_until: null });
  });
});
