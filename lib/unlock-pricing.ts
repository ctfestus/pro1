/**
 * How a locked item's price is worded, wherever a learner is asked to buy access.
 *
 * Kept apart from the data lookup in `lib/subscription-plan-access` because these run in the
 * browser, on more than one surface: the content detail page and the locked learning path both
 * quote a price and must word it the same way.
 *
 * Durations come from the data, never from a fixed list. A tenant selling only six months has
 * one price row, and any copy naming "1, 3 or 12 months" would be advertising options that are
 * not on sale while hiding the one that is.
 */

export interface UnlockPrice {
  id: string;
  durationMonths: number;
  amount: number;
  currency: string;
  /** Before a running discount; equal to amount when there is none. */
  listAmount?: number;
}

export interface UnlockPlan {
  id: string;
  name: string;
  description?: string | null;
  prices?: UnlockPrice[];
  /** How many courses, paths, experiences and certifications the plan opens. */
  coverage?: Partial<Record<'courses' | 'learning_paths' | 'virtual_experiences' | 'certifications', number>>;
}

export type UnlockInfo = { plans?: UnlockPlan[] } | null | undefined;

export function unlockDurationLabel(months: number) {
  if (months === 12) return '1 year';
  return `${months} month${months > 1 ? 's' : ''}`;
}

export function unlockMoney(currency: string, amount: number) {
  return `${currency || 'GHS'} ${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

/** Plans that actually have something on sale. */
export function sellablePlans(unlock: UnlockInfo): UnlockPlan[] {
  return (unlock?.plans ?? []).filter(plan => (plan.prices ?? []).length > 0);
}

/**
 * The one price a page leads with: the lowest amount that opens the item, with its plan and how
 * many prices there are to choose from. A longer length costs less a month but more today, and
 * every length is on the pricing page.
 */
export function leadOffer(unlock: UnlockInfo): { plan: UnlockPlan; price: UnlockPrice; choices: number } | null {
  const offers = sellablePlans(unlock).flatMap(plan => plan.prices!.map(price => ({ plan, price })));
  if (!offers.length) return null;
  const lead = offers.reduce((lowest, offer) => (offer.price.amount < lowest.price.amount ? offer : lowest));
  return { ...lead, choices: offers.length };
}

/** The cheapest way in, for compact panels with room for a single number. */
export function lowestUnlockPrice(unlock: UnlockInfo): UnlockPrice | null {
  const prices = (unlock?.plans ?? []).flatMap(plan => plan.prices ?? []);
  if (!prices.length) return null;
  return prices.reduce((cheapest, price) => (price.amount < cheapest.amount ? price : cheapest));
}

/**
 * The plan to name on a locked panel, and only when a single plan opens the item.
 *
 * Naming one of several would imply the others will not do, and the learner cannot tell from the
 * panel which is which. With one plan on sale -- which is the ordinary case -- naming it is the
 * clearest thing the button can say.
 */
export function unlockPlanName(unlock: UnlockInfo): string | null {
  const plans = sellablePlans(unlock);
  if (plans.length !== 1) return null;
  const name = (plans[0].name ?? '').trim();
  return name || null;
}

/**
 * Where a locked item's button goes: the pricing page, told which item it was, so it can show
 * the plans that open that item rather than every plan.
 */
export function pricingHrefFor(ref: string, type: string): string {
  return `/pricing?ref=${encodeURIComponent(ref)}&type=${encodeURIComponent(type)}`;
}

/**
 * What a locked item's button says. No figure: the price belongs on the pricing page beside the
 * lengths it applies to, not on a course panel where it reads as the price of that one course.
 */
export function enrollLabel(unlock: UnlockInfo): string {
  const name = unlockPlanName(unlock);
  return name ? `Enroll with ${name}` : 'Enroll with a plan';
}
