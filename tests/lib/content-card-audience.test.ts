import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { audience, unassignedCount, type Reach } from '@/components/dashboard/content/kit';

// Pro and Build, each with its own access cohort.
const planByCohort = { 'pro-cohort': 'pro', 'build-cohort': 'build' };
const reachWith = (plans: Record<string, string[]>): Reach => ({ plans, paths: {}, planByCohort });

describe('audience on a content card', () => {
  it('counts each plan once when its content list and its cohort agree', () => {
    const reach = reachWith({ ve1: ['pro', 'build'] });
    expect(audience({ id: 've1', cohort_ids: ['pro-cohort', 'build-cohort'] }, reach)).toBe('2 plans');
  });

  it('counts bootcamp cohorts next to the plans', () => {
    const reach = reachWith({ ve1: ['pro', 'build'] });
    expect(audience({ id: 've1', cohort_ids: ['cohort-1', 'pro-cohort', 'build-cohort'] }, reach)).toBe('1 cohort, 2 plans');
  });

  it("counts a plan whose cohort is on the item but whose content list is missing it", () => {
    const reach = reachWith({});
    const item = { id: 've1', status: 'published', cohort_ids: ['pro-cohort'] };
    expect(audience(item, reach)).toBe('1 plan');
    // Subscribers can open it, so it is never reported as reaching nobody.
    expect(unassignedCount([item], reach)).toBe(0);
  });

  it("counts a plan whose content list holds the item without its cohort, as before", () => {
    expect(audience({ id: 've1', cohort_ids: [] }, reachWith({ ve1: ['pro'] }))).toBe('1 plan');
  });

  it('counts every cohort while plans are still loading, as before', () => {
    expect(audience({ id: 've1', cohort_ids: ['cohort-1', 'pro-cohort'] }, null)).toBe('2 cohorts');
  });

  it('reports nobody when nothing reaches the item', () => {
    const item = { id: 've1', status: 'published', cohort_ids: [] };
    expect(audience(item, reachWith({}))).toBeNull();
    expect(unassignedCount([item], reachWith({}))).toBe(1);
  });
});
