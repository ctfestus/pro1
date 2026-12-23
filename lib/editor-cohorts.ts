/**
 * The cohort list to store when a content editor saves.
 *
 * Editors list bootcamp cohorts only. A subscription plan grants access by adding its own cohort
 * to the item, and the plan picker inside the editor writes that straight away, so the list the
 * editor sends on its next save is out of date: trusting it removed the plan's cohort (or put back
 * one just removed). So bootcamp cohorts come from the request, and every other cohort keeps
 * whatever is stored, as only the plan routes change those.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { COHORT_KIND_BOOTCAMP } from '@/lib/cohort-kind';

export async function editorCohortIds(
  db: SupabaseClient,
  stored: readonly string[] | null | undefined,
  submitted: readonly string[],
): Promise<string[]> {
  const before = stored ?? [];
  const ids = [...new Set([...before, ...submitted])];
  if (!ids.length) return [];
  const { data, error } = await db.from('cohorts').select('id, cohort_kind').in('id', ids);
  if (error) throw error;
  const bootcamp = new Set((data ?? []).filter((c: any) => c.cohort_kind === COHORT_KIND_BOOTCAMP).map((c: any) => c.id));
  return [
    ...new Set(submitted.filter(id => bootcamp.has(id))),
    ...before.filter(id => !bootcamp.has(id)),
  ];
}
