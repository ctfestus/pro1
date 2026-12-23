// What a learner can open once the hourly sweep has ended a free promotion (migration 265).
// Open access sits on top of cohorts and plans, so only the people it alone let in lose access.
import { describe, expect, it } from 'vitest';
import { endFreePromotions } from '@/lib/free-promotions';
import { hasPublishedStudentContentAccess } from '@/lib/student-content-access';

function memoryDb(course: Record<string, any>) {
  const noPath: any = {
    select: () => noPath, eq: () => noPath, contains: () => noPath, or: () => noPath, limit: () => noPath,
    maybeSingle: async () => ({ data: null, error: null }),
  };
  return {
    from: (table: string) => table === 'learning_paths' ? { ...noPath, update: (payload: any) => sweep(payload, null) } : {
      update: (payload: any) => sweep(payload, table === 'courses' ? course : null),
    },
  };
  function sweep(payload: any, row: Record<string, any> | null) {
    return {
      lt: (column: string, before: string) => ({
        select: async () => {
          if (!row || !(row[column] && row[column] < before)) return { data: [], error: null };
          Object.assign(row, payload);
          return { data: [{ id: row.id }], error: null };
        },
      }),
    };
  }
}

const canOpen = (db: any, course: any, cohortId: string | null) => hasPublishedStudentContentAccess(db, {
  contentId: course.id, status: course.status, cohortId, cohortIds: course.cohort_ids, availableToEveryone: course.available_to_everyone,
});

describe('after a free promotion ends', () => {
  it('free users lose access, while cohort members and subscribers keep it', async () => {
    // Free until a past day, assigned to a bootcamp cohort and sold in a plan (its cohort plan1).
    const course = { id: 'c1', status: 'published', available_to_everyone: true, free_until: '2020-01-05', cohort_ids: ['boot1', 'plan1'] };
    const db = memoryDb(course);

    expect(await canOpen(db, course, null)).toBe(true);
    expect(await canOpen(db, course, 'other-bootcamp')).toBe(true);

    const result = await endFreePromotions(db as any);
    expect(result).toEqual({ ended: 1, failures: [] });
    expect(course).toMatchObject({ available_to_everyone: false, free_until: null, cohort_ids: ['boot1', 'plan1'] });

    expect(await canOpen(db, course, null)).toBe(false);              // free account
    expect(await canOpen(db, course, 'other-bootcamp')).toBe(false);  // unrelated cohort
    expect(await canOpen(db, course, 'boot1')).toBe(true);            // assigned cohort member
    expect(await canOpen(db, course, 'plan1')).toBe(true);            // active subscriber
  });

  it('leaves a promotion that has not ended alone', async () => {
    const course = { id: 'c1', status: 'published', available_to_everyone: true, free_until: '2999-01-05', cohort_ids: [] };
    await endFreePromotions(memoryDb(course) as any);
    expect(await canOpen(memoryDb(course), course, null)).toBe(true);
  });
});
