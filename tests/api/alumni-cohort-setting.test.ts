// The alumni cohort setting (migration 262): alumni are known by the configured cohort, so it may
// not be pointed elsewhere, or cleared, while learners are still in it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSupabaseStub } from '../helpers/supabaseStub';

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('@supabase/supabase-js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@supabase/supabase-js')>()),
  createClient,
}));
vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireUser: vi.fn(async () => ({
    user: { id: 'admin-1', email: 'admin@example.com' },
    getActorDb: () => makeSupabaseStub({ students: { data: { role: 'admin' }, error: null } }),
  })),
}));

import { POST } from '@/app/api/payments/route';
import { getEligibleSubscriptionStudents } from '@/lib/db-subscriptions';

const save = (body: any) => POST(new Request('http://localhost/api/payments', {
  method: 'POST', body: JSON.stringify({ action: 'save-payment-config', ...body }), headers: { 'Content-Type': 'application/json' },
}) as any);

// Tables the save touches: the target cohort, its content (none), the current setting, and who
// sits in the current alumni cohort.
function db(members: any[]) {
  const empty = { data: [], error: null };
  return makeSupabaseStub({
    cohorts: { data: { cohort_kind: 'bootcamp' }, error: null },
    courses: empty, learning_paths: empty, virtual_experiences: empty, certifications: empty,
    payment_config: [{ data: { alumni_cohort_id: 'alumni-old' }, error: null }, { data: null, error: null }],
    students: { data: members, error: null },
  });
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'key';
});

describe('save-payment-config: alumni cohort', () => {
  it('refuses another alumni cohort while learners are in the current one', async () => {
    createClient.mockReturnValue(db([{ id: 'stu-1' }]));
    const res = await save({ outstandingCohortId: 'out-1', alumniCohortId: 'alumni-new' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/still has learners/);
  });

  it('refuses clearing it while learners are in it', async () => {
    createClient.mockReturnValue(db([{ id: 'stu-1' }]));
    expect((await save({ outstandingCohortId: 'out-1', alumniCohortId: '' })).status).toBe(400);
  });

  it('allows the change once the current cohort is empty', async () => {
    createClient.mockReturnValue(db([]));
    expect((await save({ outstandingCohortId: 'out-1', alumniCohortId: 'alumni-new' })).status).toBe(200);
  });
});

describe('save-payment-config: alumni discount', () => {
  it('refuses a rate outside 0 to 100, or with more than two decimals', async () => {
    for (const alumniDiscountPercent of [0, 100, -5, 12.345, 'abc']) {
      createClient.mockReturnValue(db([]));
      const res = await save({ outstandingCohortId: 'out-1', alumniCohortId: 'alumni-old', alumniDiscountPercent });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/alumni discount/);
    }
  });

  it('saves a rate, or clears it with an empty value', async () => {
    for (const alumniDiscountPercent of [20, '12.5', 0.29, '14.29', null, '']) {
      createClient.mockReturnValue(db([]));
      expect((await save({ outstandingCohortId: 'out-1', alumniCohortId: 'alumni-old', alumniDiscountPercent })).status).toBe(200);
    }
  });
});

describe('admin subscription picker', () => {
  it('lists alumni alongside learners with no cohort', async () => {
    const or = vi.fn();
    const stub: any = makeSupabaseStub({
      payment_config: { data: { alumni_cohort_id: 'alumni-1' }, error: null },
      students: { data: [{ id: 'stu-1' }], error: null },
      individual_subscriptions: { data: [], error: null },
      subscription_payment_requests: { data: [], error: null },
    });
    const from = stub.from.bind(stub);
    stub.from = (table: string) => {
      const builder = from(table);
      if (table !== 'students') return builder;
      return new Proxy(builder, { get: (t, p) => p === 'select' ? () => ({ eq: () => ({ or: (f: string) => { or(f); return builder; } }) }) : t[p] });
    };
    expect(await getEligibleSubscriptionStudents(stub)).toEqual([{ id: 'stu-1' }]);
    expect(or).toHaveBeenCalledWith('cohort_id.is.null,cohort_id.eq.alumni-1');
  });
});
