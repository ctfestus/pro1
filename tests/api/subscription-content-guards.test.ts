import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabaseStub } from '../helpers/supabaseStub';

const requireRole = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api-auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireRole,
}));
vi.mock('@supabase/supabase-js', () => ({ createClient }));
vi.mock('@/lib/provision-individual-student', () => ({ provisionIndividualStudent: vi.fn() }));

import { POST } from '@/app/api/admissions/route';

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
  requireRole.mockResolvedValue({ user: { id: 'admin-1' }, role: 'admin' });
});

describe('subscription plan content on items open to everyone', () => {
  // Open access sits on top of the plan's cohort tag (migration 265), so a free promotion can
  // end without taking anything away from subscribers. Nothing is refused and nothing is closed.
  it.each([
    ['certifications', { id: 'cert-1', title: 'Open certification', slug: 'cert', status: 'published', cohort_ids: [], available_to_everyone: true, user_id: 'owner-1' }],
    ['courses', { id: 'course-1', title: 'Open course', slug: 'course', status: 'published', cohort_ids: ['cohort-a'], available_to_everyone: true, user_id: 'owner-1' }],
  ])('adds %s that are free to a plan and leaves them free', async (contentTable, row) => {
    rpc.mockResolvedValue({ data: null, error: null });
    createClient.mockReturnValue({
      ...makeSupabaseStub({
        [contentTable]: { data: row, error: null },
        subscription_plans: { data: { id: 'plan-1', cohort_id: 'plan-cohort-1', status: 'draft' }, error: null },
      }),
      rpc,
    });

    await POST(new NextRequest('http://localhost/api/admissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer token' },
      body: JSON.stringify({
        action: 'add-subscription-plan-content', planId: 'plan-1', contentTable, contentId: row.id,
      }),
    }));

    expect(rpc).toHaveBeenCalledWith('set_subscription_plan_content', expect.objectContaining({
      p_content_table: contentTable, p_content_id: row.id, p_add: true, p_clear_public: false,
    }));
  });
});
