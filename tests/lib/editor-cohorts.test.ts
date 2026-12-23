import { describe, expect, it } from 'vitest';
import { editorCohortIds } from '@/lib/editor-cohorts';

const KINDS: Record<string, string> = { boot1: 'bootcamp', boot2: 'bootcamp', plan1: 'subscription_plan' };

// Only what editorCohortIds reads: the kind of each cohort asked about.
const db: any = {
  from: () => ({
    select: () => ({
      in: async (_col: string, ids: string[]) => ({
        data: ids.filter(id => KINDS[id]).map(id => ({ id, cohort_kind: KINDS[id] })),
        error: null,
      }),
    }),
  }),
};

describe('editorCohortIds', () => {
  it('on create, keeps bootcamp cohorts and drops a plan cohort', async () => {
    expect(await editorCohortIds(db, null, ['boot1', 'plan1'])).toEqual(['boot1']);
  });

  it('on save, takes bootcamp cohorts from the request and keeps the stored plan cohort', async () => {
    expect(await editorCohortIds(db, ['boot1', 'plan1'], ['boot2'])).toEqual(['boot2', 'plan1']);
  });

  it('on save, does not add a plan cohort the item did not have', async () => {
    expect(await editorCohortIds(db, ['boot1'], ['boot1', 'plan1'])).toEqual(['boot1']);
  });
});
