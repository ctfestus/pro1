// Which items a learner has only through a free promotion: the ones tagged "Free until ..." and
// the ones whose player says when access ends. Anything their cohort or plan opens is left out.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  rows: {} as Record<string, any[]>,
  student: { role: 'student', cohort_id: null } as { role: string; cohort_id: string | null },
}));

vi.mock('@/lib/api-auth', () => ({
  requireStudentUser: async () => ({ user: { id: 's1' } }),
  isAuthError: (value: any) => !!value?.error,
}));
vi.mock('@/lib/admin-client', () => ({
  adminClient: () => ({
    from: (table: string) => {
      const data = h.rows[table] ?? [];
      const page: any = {
        eq: () => page, order: () => page,
        range: async (from: number, to: number) => ({ data: data.slice(from, to + 1), count: data.length, error: null }),
        maybeSingle: async () => ({ data: h.student, error: null }),
      };
      return { select: () => page };
    },
  }),
}));

import { GET } from '@/app/api/student/free-access/route';

const free = async () => (await (await GET(new NextRequest('http://localhost/api/student/free-access'))).json()).items;
const row = (id: string, over: Record<string, any> = {}) => ({ id, cohort_ids: [], available_to_everyone: false, free_until: null, ...over });
const open = (until: string | null, over: Record<string, any> = {}) => ({ available_to_everyone: true, free_until: until, ...over });

beforeEach(() => {
  h.rows = {};
  h.student = { role: 'student', cohort_id: null };
});

describe('GET /api/student/free-access', () => {
  it('lists every type with its last day, or null with no end date', async () => {
    h.rows = {
      courses: [row('c1', open('2026-12-31')), row('c2', open(null)), row('paid')],
      virtual_experiences: [row('v1', open('2026-12-31'))],
      certifications: [row('x1', open('2026-12-30'))],
      learning_paths: [row('p1', open('2027-01-05', { item_ids: [] }))],
    };
    expect(await free()).toEqual({ c1: '2026-12-31', c2: null, v1: '2026-12-31', x1: '2026-12-30', p1: '2027-01-05' });
  });

  it('leaves out what the learner also has through their cohort or plan, directly or in a path', async () => {
    h.student.cohort_id = 'plan1';
    h.rows = {
      courses: [row('c1', open('2026-12-31', { cohort_ids: ['plan1'] })), row('c2', open('2026-12-31')), row('c3', open('2026-12-31', { cohort_ids: ['other'] }))],
      learning_paths: [row('p1', { cohort_ids: ['plan1'], item_ids: ['c2'] })],
    };
    expect(await free()).toEqual({ c3: '2026-12-31' });
  });

  it('uses the date of a free path for the items inside it', async () => {
    h.rows = { courses: [row('c1')], learning_paths: [row('p1', open('2026-12-31', { item_ids: ['c1'] }))] };
    expect(await free()).toEqual({ p1: '2026-12-31', c1: '2026-12-31' });
  });

  it('keeps the latest end when an item is free in more than one way', async () => {
    h.rows = {
      courses: [row('c1', open('2026-12-31')), row('c2', open('2026-12-31'))],
      learning_paths: [row('p1', open('2027-01-31', { item_ids: ['c1'] })), row('p2', open(null, { item_ids: ['c2'] }))],
    };
    expect(await free()).toMatchObject({ c1: '2027-01-31', c2: null });
  });

  it('is empty for staff', async () => {
    h.student.role = 'instructor';
    h.rows = { courses: [row('c1', open('2026-12-31'))] };
    expect(await free()).toEqual({});
  });
});
