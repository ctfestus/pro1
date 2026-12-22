/**
 * The single offer a pricing hero leads with.
 *
 * A hero has room for one number, so it has to be the right one: the option that genuinely
 * saves the most per month, with the rate it is being compared against. Everything here is
 * derived from what an admin priced -- nothing is chosen by hand, so the hero cannot end up
 * advertising an option that was withdrawn or repriced.
 */
import { comparePlanPrice } from '@/lib/plan-price-comparison';
import type { ContentCounts, PricingPlan, PricingPrice } from '@/lib/pricing-contract';
import { sellablePlans, type UnlockInfo } from '@/lib/unlock-pricing';

export interface FeaturedOffer {
  plan: PricingPlan;
  /** The option the hero leads with: the best value on offer. */
  price: PricingPrice;
  perMonth: number;
  savingPercent: number;
  /** The saving stated as months paid for at the short rate, or null when it cannot be. */
  monthsPaidFor: number | null;
  /** The rate the saving is measured against, for the struck-through figure. Null when there is no saving to show. */
  baselinePerMonth: number | null;
  /** A shorter option worth naming as the alternative, when one exists. */
  alternative: PricingPrice | null;
}

export function formatMoney(currency: string, amount: number): string {
  const value = Number(amount || 0);
  // Whole amounts stay short; anything else shows both decimals (89.40, not 89.4).
  return `${currency || 'GHS'} ${value.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** When a running offer ends, if that is still ahead of `now`; null with no offer, no end date or no clock yet. */
export function offerEndsAt(
  price: { amount: number; listAmount?: number | null; discountEndsAt?: string | null } | null | undefined,
  now: number | null,
): number | null {
  if (!price?.discountEndsAt || now === null || !(price.listAmount && price.listAmount > price.amount)) return null;
  const end = Date.parse(price.discountEndsAt);
  return Number.isFinite(end) && end > now ? end : null;
}

/** The plan's price at the chosen length, or at the length it is sold at closest to it. */
export function priceForLength(prices: PricingPrice[], months: number | null): PricingPrice | null {
  if (!prices.length) return null;
  if (months === null) return prices[0];
  return prices.find(row => row.durationMonths === months)
    ?? [...prices].sort((a, b) => Math.abs(a.durationMonths - months) - Math.abs(b.durationMonths - months) || a.durationMonths - b.durationMonths)[0];
}

/** Whether a promotion is running on this price: a list price above the charged one. */
export function onOffer(price: PricingPrice | null | undefined): price is PricingPrice & { listAmount: number } {
  return Boolean(price?.listAmount && price.listAmount > price.amount);
}

/** How many whole months a longer length gives for nothing, against paying for each month. */
export function monthsFree(price: PricingPrice, prices: PricingPrice[]): number {
  const monthly = prices.find(row => row.durationMonths === 1 && row.currency === price.currency);
  if (!monthly?.amount) return 0;
  return Math.max(0, Math.floor(price.durationMonths - price.amount / monthly.amount + 1e-6));
}

/** The price a day, a month counted as 30 days. */
export const dailyAmount = (price: PricingPrice) => price.amount / (price.durationMonths * 30);

/** Always to the cent, as on the course pages. */
export const perDayLabel = (price: PricingPrice) => `${price.currency || 'GHS'} ${dailyAmount(price).toFixed(2)}`;

export interface RunningOffer {
  price: PricingPrice;
  /** "40% off Pro", or "40% off every plan" when they all share it. */
  text: string;
}

/** The offer to announce at a length: the first plan (recommended first) that has one. */
export function runningOffer(plans: PricingPlan[], months: number | null): RunningOffer | null {
  const priced = plans.map(plan => ({ plan, price: priceForLength(plan.prices, months) }));
  const saving = (price: PricingPrice) => (price.discountType === 'percentage'
    ? `${price.discountValue}% off`
    : `${formatMoney(price.currency, price.discountAmount ?? 0)} off`);
  const lead = priced.find(row => onOffer(row.price));
  if (!lead?.price) return null;
  const text = saving(lead.price);
  const shared = priced.length > 1 && priced.every(row => onOffer(row.price)
    && saving(row.price) === text && row.price.discountEndsAt === lead.price!.discountEndsAt);
  return { price: lead.price, text: `${text} ${shared ? 'every plan' : lead.plan.name}` };
}

export function durationLabel(months: number): string {
  if (months === 12) return '1 year';
  return `${months} month${months > 1 ? 's' : ''}`;
}

function findFeaturedOffer(plans: PricingPlan[]): FeaturedOffer | null {
  let best: FeaturedOffer | null = null;

  for (const plan of plans) {
    for (const price of plan.prices) {
      const { perMonth, savingPercent, monthsPaidFor } = comparePlanPrice(price, plan.prices);
      // Biggest saving wins; where two save the same, the longer run of access does.
      const better = !best
        || savingPercent > best.savingPercent
        || (savingPercent === best.savingPercent && price.durationMonths > best.price.durationMonths);
      if (!better) continue;

      const sameCurrency = plan.prices.filter(row => row.currency === price.currency && row.durationMonths > 0);
      const shortest = sameCurrency.length
        ? sameCurrency.reduce((a, b) => (a.durationMonths <= b.durationMonths ? a : b))
        : null;

      best = {
        plan,
        price,
        perMonth,
        savingPercent,
        monthsPaidFor,
        // Only shown when there is a real saving, so the struck-through figure always means
        // something rather than decorating a single price with a fake discount.
        baselinePerMonth: savingPercent > 0 && shortest
          ? (shortest.listAmount ?? shortest.amount) / shortest.durationMonths
          : null,
        alternative: shortest && shortest.id !== price.id ? shortest : null,
      };
    }
  }

  return best;
}

/**
 * A marked plan outranks the arithmetic.
 *
 * Leading with whatever saves most meant the hero could advertise a plan the seller would rather
 * nobody took, with no way to say otherwise. Where a plan is marked, only that plan is
 * considered -- and the best of ITS terms still wins, so the figure shown is the best deal
 * inside what is being put forward.
 *
 * It falls back rather than showing nothing. A marked plan with no sellable term should not
 * empty the hero for the plans that do have one: the mark is a preference, not a veto.
 */
function preferred(
  plans: PricingPlan[],
  pick: (candidates: PricingPlan[]) => FeaturedOffer | null,
): FeaturedOffer | null {
  const marked = plans.filter(plan => plan.recommended);
  return (marked.length ? pick(marked) : null) ?? pick(plans);
}

export function featuredOffer(plans: PricingPlan[]): FeaturedOffer | null {
  return preferred(plans, candidates => findFeaturedOffer(candidates));
}

/**
 * A plan's running promotion, reduced to what a small prompt on a learning page can say.
 *
 * Plain data so it can cross from the server wrapper to the client page. Only a real promotion
 * counts -- a list price above the charged one -- never the arithmetic saving of a longer term,
 * because "subscribe and get N% off" has to be a discount the checkout will actually apply.
 */
export interface PromotionTeaser {
  planId: string;
  planName: string;
  /** Marked by the seller as the plan to lead with. */
  recommended: boolean;
  percentOff: number;
  /**
   * The term the discount is on. Promotions are set per price, so a plan can be 30% off for a
   * year and full price for a month; naming the term keeps the prompt from implying the first
   * applies to the second.
   */
  durationMonths: number;
  /** What the seller called the promotion, or null when they did not name it. */
  label: string | null;
  priceId: string;
  /** Every length the plan sells, so the prompt can offer the choice the pricing page does. */
  prices: PricingPrice[];
  /** What the plan opens, for the list of what an upgrade includes. */
  coverage: ContentCounts;
}

/**
 * The identity of an offer: which price, at what discount. A repriced or re-discounted price is a
 * different offer -- for closing it, and for checking it is still the one on sale.
 */
export function offerKey(promotion: PromotionTeaser): string {
  return `${promotion.priceId}:${promotion.percentOff}`;
}

/** The promotion on one price as a whole percent, or 0 when it has none. */
export function percentOff(price: PricingPrice): number {
  const list = Number(price.listAmount ?? price.amount);
  if (!(list > price.amount)) return 0;
  // A percentage promotion states its own figure; a fixed one is expressed against the list
  // price, floored so the prompt never claims more than is taken off.
  if (price.discountType === 'percentage' && Number(price.discountValue) > 0) {
    return Math.floor(Number(price.discountValue));
  }
  return Math.floor(((list - price.amount) / list) * 100);
}

/** Each plan's biggest running promotion. Plans with none are left out. */
export function planPromotions(plans: PricingPlan[]): PromotionTeaser[] {
  return plans.flatMap(plan => {
    let best: PromotionTeaser | null = null;
    for (const price of plan.prices) {
      const off = percentOff(price);
      if (off <= 0 || (best && off <= best.percentOff)) continue;
      best = { planId: plan.id, planName: plan.name, recommended: plan.recommended, percentOff: off, durationMonths: price.durationMonths, label: price.discountLabel ?? null, priceId: price.id, prices: plan.prices, coverage: plan.coverage };
    }
    return best ? [best] : [];
  });
}

function biggest(promotions: PromotionTeaser[]): PromotionTeaser | null {
  return promotions.reduce<PromotionTeaser | null>(
    (best, promotion) => (!best || promotion.percentOff > best.percentOff ? promotion : best),
    null,
  );
}

/**
 * The promotion to advertise on one learning detail page.
 *
 * Open content -- free, or already available to this viewer -- leads with the best discount on
 * offer, from the recommended plan when that one is discounted, the same preference the pricing
 * hero uses. Locked content only ever names a plan that opens it: a discount on a plan without
 * this item would be a true number about the wrong thing.
 */
export function promotionForItem(
  promotions: PromotionTeaser[],
  locked: boolean,
  unlock: UnlockInfo,
): PromotionTeaser | null {
  if (locked) {
    const opening = new Set(sellablePlans(unlock).map(plan => plan.id));
    return biggest(promotions.filter(promotion => opening.has(promotion.planId)));
  }
  return biggest(promotions.filter(promotion => promotion.recommended)) ?? biggest(promotions);
}
