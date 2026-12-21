import 'server-only';

/**
 * Which published content each plan on sale opens, for the pricing page.
 *
 * Anonymous callers cannot read plan coverage, so this uses the service role and returns ids only.
 * Every id is one publicly_offered_content already lists, so nothing private leaves the server:
 * a draft or a cohort-only item attached to a plan is dropped here.
 */
import { unstable_cache } from 'next/cache';
import { adminClient } from '@/lib/admin-client';
import type { PlanContent } from '@/lib/plan-content';
import { PRICING_CACHE_TAG } from '@/lib/revalidate-pricing';

const readPlanContent = unstable_cache(
  async (): Promise<PlanContent> => {
    const db = adminClient();
    const [offeredResult, freeResult, plansResult, pathsResult] = await Promise.all([
      db.from('publicly_offered_content').select('content_table, content_id'),
      db.from('public_free_content').select('content_id'),
      db.from('public_pricing_plans').select('plan_id'),
      db.from('learning_paths').select('id, item_ids').eq('status', 'published'),
    ]);
    for (const result of [offeredResult, freeResult, plansResult, pathsResult]) if (result.error) throw result.error;

    const offered: PlanContent['offered'] = { courses: [], learning_paths: [], virtual_experiences: [], certifications: [] };
    for (const row of offeredResult.data ?? []) offered[row.content_table as keyof typeof offered]?.push(row.content_id);
    const isOffered = new Set(Object.values(offered).flat());
    const free = (freeResult.data ?? []).map(row => row.content_id as string).filter(id => isOffered.has(id));
    const pathItems = new Map((pathsResult.data ?? []).map(row => [row.id as string, (row.item_ids ?? []) as string[]]));

    // One read per plan, so a long list on one plan can never crowd another out of the row limit.
    const opens: PlanContent['opens'] = {};
    await Promise.all((plansResult.data ?? []).map(async ({ plan_id }) => {
      const { data, error } = await db.from('subscription_plan_content').select('content_id').eq('plan_id', plan_id);
      if (error) throw error;
      const attached = (data ?? []).map(row => row.content_id as string);
      const all = new Set([...free, ...attached, ...attached.flatMap(id => pathItems.get(id) ?? [])]);
      opens[plan_id] = [...all].filter(id => isOffered.has(id));
    }));
    return { opens, offered, free };
  },
  ['pricing-plan-content-v1'],
  { revalidate: 60, tags: [PRICING_CACHE_TAG, 'landing-programmes'] },
);

/** Null when it cannot be read: the page then names the kinds a plan holds and leaves out the detail. */
export async function getPlanContentOrNull(): Promise<PlanContent | null> {
  try {
    return await readPlanContent();
  } catch (error) {
    console.error('[pricing] plan contents unavailable:', error);
    return null;
  }
}
