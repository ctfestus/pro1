import { describe, expect, it, vi } from 'vitest';
import { createSubscriptionPlan } from '@/lib/db-subscriptions';

describe('createSubscriptionPlan', () => {
  it("names the plan's access cohort after the plan", async () => {
    const eq = vi.fn(async () => ({ error: null }));
    const update = vi.fn(() => ({ eq }));
    const db: any = {
      rpc: vi.fn(async () => ({ data: { ok: true, planId: 'plan-1', cohortId: 'cohort-1' }, error: null })),
      from: vi.fn(() => ({ update })),
    };

    await createSubscriptionPlan(db, { name: ' Pro ', createdBy: 'admin-1' });

    expect(db.from).toHaveBeenCalledWith('cohorts');
    expect(update).toHaveBeenCalledWith({ name: 'Pro' });
    expect(eq).toHaveBeenCalledWith('id', 'cohort-1');
  });

  it('still returns the created plan when naming the cohort fails', async () => {
    const created = { ok: true, planId: 'plan-1', cohortId: 'cohort-1' };
    const db: any = {
      rpc: vi.fn(async () => ({ data: created, error: null })),
      from: vi.fn(() => ({ update: () => ({ eq: async () => ({ error: { message: 'timeout' } }) }) })),
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(createSubscriptionPlan(db, { name: 'Pro', createdBy: 'admin-1' })).resolves.toEqual(created);
    quiet.mockRestore();
  });
});
