import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({ requireUser: vi.fn() }));
const notifications = vi.hoisted(() => ({ send: vi.fn(), sendPath: vi.fn() }));

vi.mock('@/lib/api-auth', () => ({
  requireUser: authState.requireUser,
  isAuthError: () => false,
}));
vi.mock('@/lib/send-assignment-notification', () => ({ sendAssignmentNotifications: notifications.send }));
vi.mock('@/lib/send-path-notification', () => ({ sendPathNotification: notifications.sendPath }));

import { DELETE, POST } from '@/app/api/cohort-content-assignment/route';

type CourseState = {
  id: string;
  title: string;
  slug: string;
  status: string;
  cohort_ids: string[];
  available_to_everyone: boolean;
  user_id: string;
};

function makeDb(course: CourseState, cohortKind = 'bootcamp') {
  const updates: Array<Record<string, unknown>> = [];
  let courseReads = 0;

  const from = vi.fn((table: string) => {
    let mutationResult = { error: null as null | { message: string } };
    const chain: any = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => {
        if (table === 'cohorts') return { data: { id: 'cohort-a', cohort_kind: cohortKind }, error: null };
        if (table === 'courses') {
          courseReads += 1;
          return { data: { ...course, cohort_ids: [...course.cohort_ids] }, error: null };
        }
        return { data: null, error: null };
      }),
      update: vi.fn((payload: Record<string, unknown>) => {
        updates.push(payload);
        if (table === 'courses') Object.assign(course, payload);
        return chain;
      }),
      upsert: vi.fn(async () => ({ error: null })),
      then: (resolve: (value: typeof mutationResult) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(mutationResult).then(resolve, reject),
    };
    return chain;
  });

  return { db: { from }, updates, get courseReads() { return courseReads; } };
}

const request = (method = 'POST') => new NextRequest('http://localhost/api/cohort-content-assignment', {
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    contentId: 'course-1',
    contentTable: 'courses',
    cohortId: 'cohort-a',
  }),
});

describe('cohort content assignment on a course open to everyone', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds the cohort and leaves the course open to everyone', async () => {
    // Open access sits on top of cohort access (migration 265), so there is nothing to confirm:
    // the cohort keeps access once a free promotion ends.
    const state: CourseState = {
      id: 'course-1', title: 'Open course', slug: 'open-course', status: 'published',
      cohort_ids: ['cohort-other'], available_to_everyone: true, user_id: 'owner-1',
    };
    const recorder = makeDb(state);
    authState.requireUser.mockResolvedValue({ user: { id: 'owner-1' }, serviceDb: recorder.db });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(recorder.updates).toContainEqual({ cohort_ids: ['cohort-other', 'cohort-a'] });
    expect(state.available_to_everyone).toBe(true);
    expect(state.cohort_ids).toEqual(['cohort-other', 'cohort-a']);
  });
});

describe('a subscription plan cohort', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Only the plan's content list may add or remove its cohort, or the item opens to a plan that
  // does not show it.
  it.each(['POST', 'DELETE'])('is refused by %s and nothing changes', async (method) => {
    const state: CourseState = {
      id: 'course-1', title: 'Course', slug: 'course', status: 'published',
      cohort_ids: method === 'DELETE' ? ['cohort-a'] : [], available_to_everyone: false, user_id: 'owner-1',
    };
    const recorder = makeDb(state, 'subscription_plan');
    authState.requireUser.mockResolvedValue({ user: { id: 'owner-1' }, serviceDb: recorder.db });

    const response = await (method === 'POST' ? POST : DELETE)(request(method));

    expect(response.status).toBe(400);
    expect(recorder.updates).toEqual([]);
    expect(notifications.send).not.toHaveBeenCalled();
  });
});
