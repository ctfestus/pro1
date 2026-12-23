import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { audience, type Reach } from '@/components/dashboard/content/kit';

const reach: Reach = { plans: { ve1: 2 }, paths: {}, planCohorts: new Set(['pro-cohort', 'build-cohort']) };

describe('audience on a content card', () => {
  it('counts a plan once, as a plan, not also as a cohort', () => {
    expect(audience({ id: 've1', cohort_ids: ['pro-cohort', 'build-cohort'] }, reach)).toBe('2 plans');
  });

  it('counts bootcamp cohorts next to the plans', () => {
    expect(audience({ id: 've1', cohort_ids: ['cohort-1', 'pro-cohort', 'build-cohort'] }, reach)).toBe('1 cohort, 2 plans');
  });
});
