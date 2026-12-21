// The alumni offer (migration 264): a percentage off a bootcamp alumnus's first subscription
// payment, open for 30 days from the day they moved to the alumni cohort. One rate for every plan,
// set in Payments settings. It never stacks with a plan's own promotion: the learner gets the
// better of the two.

import type { SupabaseClient } from '@supabase/supabase-js';
import { effectiveSubscriptionPrice } from './subscription-discount';

export const ALUMNI_OFFER_DAYS = 30;
export const ALUMNI_OFFER_LABEL = 'Alumni offer on your first payment';

export type AlumniOffer = { percent: number; endsAt: string };

/** When the offer closes for a learner who moved at `movedAt`. */
export function alumniOfferEndsAt(movedAt: string): string {
  return new Date(Date.parse(movedAt) + ALUMNI_OFFER_DAYS * 86_400_000).toISOString();
}

/**
 * The offer open to this learner now, or null. Open when a rate is set, they moved to the alumni
 * cohort less than 30 days ago, and no subscription payment of theirs has been recorded since.
 */
export async function loadAlumniOffer(db: SupabaseClient, studentId: string, now = new Date()): Promise<AlumniOffer | null> {
  const { data: config, error: configError } = await db.from('payment_config')
    .select('alumni_discount_percent').eq('id', 'default').maybeSingle();
  if (configError) throw configError;
  const percent = Number(config?.alumni_discount_percent);
  if (!(percent > 0 && percent < 100)) return null;

  const { data: graduation, error: graduationError } = await db.from('bootcamp_graduations')
    .select('moved_at').eq('student_id', studentId).not('moved_at', 'is', null)
    .order('moved_at', { ascending: false }).limit(1).maybeSingle();
  if (graduationError) throw graduationError;
  if (!graduation?.moved_at) return null;
  const endsAt = alumniOfferEndsAt(graduation.moved_at);
  if (now.getTime() >= Date.parse(endsAt)) return null;

  const { count, error: paymentsError } = await db.from('subscription_payments')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId).gte('created_at', graduation.moved_at);
  if (paymentsError) throw paymentsError;
  if (count) return null;
  return { percent, endsAt };
}

/**
 * A price with the alumni offer applied when it beats what the price already is (its plan
 * promotion, if any). Works on a checkout price and on a listed plan price alike: both carry the
 * list amount the offer is taken from.
 */
export function withAlumniOffer<P extends { amount: number; listAmount: number }>(price: P, offer: AlumniOffer | null, now = new Date()): P {
  if (!offer) return price;
  const alumni = effectiveSubscriptionPrice(price.listAmount, {
    discount_type: 'percentage',
    discount_value: offer.percent,
    discount_ends_at: offer.endsAt,
    discount_label: ALUMNI_OFFER_LABEL,
  }, now);
  if (!alumni.discountActive || alumni.amount >= price.amount) return price;
  return { ...price, ...alumni, discountEndsAt: offer.endsAt };
}
