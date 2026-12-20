import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Whether a cohort is the alumni cohort chosen in Payments settings (migration 262).
 *
 * Bootcamp learners move there once their bootcamp and its post-bootcamp access have ended. They
 * keep the bootcamp enrollment model, so every check that turns bootcamp learners away from
 * subscriptions asks this first: an alumnus may subscribe.
 */
export async function isAlumniCohort(db: SupabaseClient, cohortId: string | null | undefined): Promise<boolean> {
  if (!cohortId) return false;
  const { data, error } = await db.rpc('is_alumni_cohort', { p_cohort_id: cohortId });
  if (error) throw error;
  return data === true;
}
