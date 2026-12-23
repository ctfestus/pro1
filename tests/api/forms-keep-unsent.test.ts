import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ table: 'courses', updates: [] as any[] }));

const db = {
  from: (table: string) => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: table === h.table
            ? { id: 'x1', user_id: 'u1', status: 'draft', slug: 's', cohort_ids: [], available_to_everyone: false }
            : null,
        }),
      }),
    }),
    update: (payload: any) => {
      h.updates.push(payload);
      return { eq: async () => ({ error: null }) };
    },
  }),
};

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

async function save(body: any) {
  const res = await PUT(new Request('http://localhost/api/forms', { method: 'PUT', body: JSON.stringify(body) }) as any);
  expect(res.status).toBe(200);
  return h.updates[0];
}

describe('PUT /api/forms keeps settings that were not sent', () => {
  beforeEach(() => { h.table = 'courses'; h.updates.length = 0; });

  it('changes only the course settings in the request', async () => {
    const update = await save({ id: 'x1', title: 'New title', config: { isCourse: true, passmark: 70 } });
    expect(update).toEqual({
      title: 'New title', passmark: 70, status: 'draft', cohort_ids: [], available_to_everyone: false, free_until: null,
    });
  });

  it('still clears course settings sent as empty', async () => {
    const update = await save({
      id: 'x1',
      config: {
        isCourse: true, coverImage: '', difficulty: null, tags: [], tools: [],
        courseTimer: null, maxAttempts: null, customAccent: null, deadline_days: null,
      },
    });
    expect(update).toMatchObject({
      cover_image: '', difficulty: null, tags: [], tools: [],
      course_timer: null, max_attempts: null, custom_accent: null, deadline_days: null,
    });
  });

  it('accepts the legacy setting names', async () => {
    const update = await save({ id: 'x1', config: { isCourse: true, timer: 20, pointsBase: 80 } });
    expect(update).toMatchObject({ course_timer: 20, points_base: 80 });
  });

  it('keeps and clears live session settings the same way', async () => {
    h.table = 'events';
    const update = await save({ id: 'x1', config: { eventDetails: { isEvent: true, time: '10:00', capacity: null } } });
    expect(update).toEqual({ event_time: '10:00', capacity: null, status: 'draft', cohort_ids: [] });
  });
});
