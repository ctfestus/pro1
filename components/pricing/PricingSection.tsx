'use client';

/** The plans: Starter beside the paid plans on a wide screen, an accordion of plans on a phone. */
import Link from 'next/link';
import { Bank, CheckCircle, CreditCard, DeviceMobile } from '@phosphor-icons/react';
import { durationLabel, formatMoney, onOffer, perDayLabel, priceForLength } from '@/lib/pricing-offer';
import type { PricingPlan, PricingPrice } from '@/lib/pricing-contract';
import { BLUE, COLUMN, FAINT, FOCUS, GOLD, INK, PRESS, SHADOW, SHADOW_SMALL, TEXT } from '@/components/pricing/style';

const SIGNUP = '/auth?mode=signup';

export interface PlanActions {
  selectedDuration: number | null;
  /** The price whose checkout is opening, or ''. */
  busyPriceId: string;
  onBuy: (price: PricingPrice) => void;
}

export interface PricingSectionProps extends PlanActions {
  plans: PricingPlan[];
  features: Map<string, string[]>;
  freeFeatures: string[];
  /** Pictures of what the plan opens, for the wide card when there is one plan. */
  covers: string[];
  signedIn: boolean;
  /** Whether a card checkout can be opened from here at all. */
  paystackEnabled: boolean;
  /** The plan open on a phone. */
  hasFreeCourses: boolean;
  openPlanId: string;
  onOpenPlan: (id: string) => void;
  /** Arrived from a locked item: only its plans are listed, so say which item, and offer the rest. */
  forItem?: { title: string; onShowAll: () => void } | null;
  hFont?: string;
}

export function PricingSection(props: PricingSectionProps) {
  const { plans, features, freeFeatures, covers, signedIn, paystackEnabled, hasFreeCourses, openPlanId, onOpenPlan, forItem, hFont } = props;
  // Picked out rather than spread from props, whose features would replace each card's own.
  const actions: PlanActions = { selectedDuration: props.selectedDuration, busyPriceId: props.busyPriceId, onBuy: props.onBuy };
  // The free tier does not open a locked item, so it is not offered as one of its plans.
  const starter = !forItem;
  const solo = plans.length === 1;
  const columns = solo
    ? (starter ? 'minmax(0, 1fr) minmax(0, 2.4fr)' : 'minmax(0, 1fr)')
    : `repeat(${Math.min(4, plans.length + (starter ? 1 : 0))}, minmax(0, 1fr))`;

  return (
    <section id="pricing-plans" aria-label="Plans" className={`${COLUMN} relative -mt-[88px] scroll-mt-24 min-[900px]:-mt-32`}>
      {forItem && (
        <p className="mb-4 rounded-xl bg-white px-5 py-4 text-[15px] leading-[22px]" style={{ color: TEXT, boxShadow: SHADOW }}>
          {solo ? 'The plan that includes' : 'Plans that include'}{' '}
          <span className="font-bold" style={{ color: INK }}>{forItem.title}</span>.{' '}
          <button type="button" onClick={forItem.onShowAll} className={`font-bold ${FOCUS}`} style={{ color: INK }}>See all plans</button>
        </p>
      )}

      <div className="hidden items-stretch gap-4 min-[900px]:grid" style={{ gridTemplateColumns: columns }}>
        {starter && <StarterCard signedIn={signedIn} features={freeFeatures} hFont={hFont} />}
        {plans.map(plan => (solo
          ? <SoloCard key={plan.id} plan={plan} features={features.get(plan.id) ?? []} covers={covers} hFont={hFont} {...actions} />
          : <PlanCard key={plan.id} plan={plan} features={features.get(plan.id) ?? []} hFont={hFont} {...actions} />))}
      </div>

      <div className="grid gap-3 min-[900px]:hidden">
        {plans.map(plan => (
          <PlanRow key={plan.id} plan={plan} features={features.get(plan.id) ?? []} hFont={hFont}
            open={plan.id === openPlanId} onOpen={() => onOpenPlan(plan.id)} {...actions} />
        ))}
        {starter && (
          <article className="flex items-center justify-between gap-3 rounded-[10px] bg-white p-4" style={{ boxShadow: SHADOW_SMALL }}>
            <div>
              <h2 className="text-lg leading-6 font-bold" style={{ color: INK, fontFamily: hFont }}>Starter</h2>
              <p className="text-sm leading-5" style={{ color: TEXT }}>{hasFreeCourses ? 'Free courses, no card needed' : 'No card needed'}</p>
            </div>
            {!signedIn && (
              <Link href={SIGNUP} className={`inline-flex min-h-11 items-center rounded-lg px-4 font-bold whitespace-nowrap ${PRESS} ${FOCUS}`} style={{ background: '#EEF1F5', color: INK }}>Start free</Link>
            )}
          </article>
        )}
      </div>

      {plans.length === 0 ? (
        <div className="mt-4 rounded-xl bg-white p-6 text-center" style={{ boxShadow: SHADOW }}>
          <p className="font-bold" style={{ color: INK }}>Paid access is not available yet.</p>
          <p className="mt-1 text-[15px]" style={{ color: TEXT }}>Start free and check back soon.</p>
        </div>
      ) : (
        <ul className="mt-10 flex flex-wrap justify-center gap-x-[22px] gap-y-2 text-[15px] leading-6" style={{ color: TEXT }}>
          <li>One payment, no automatic renewal</li>
          {paystackEnabled && <li className="inline-flex items-center gap-1.5"><CreditCard size={22} weight="duotone" color={INK} aria-hidden="true" />Card</li>}
          <li className="inline-flex items-center gap-1.5"><DeviceMobile size={22} weight="duotone" color={INK} aria-hidden="true" />Mobile money</li>
          <li className="inline-flex items-center gap-1.5"><Bank size={22} weight="duotone" color={INK} aria-hidden="true" />Bank transfer</li>
        </ul>
      )}
    </section>
  );
}

function BestValue() {
  // The seller's own pick, and openly that, not a claim about what other buyers chose.
  return <span className="rounded-[5px] px-2.5 text-[13px] leading-[22px] font-bold whitespace-nowrap" style={{ background: GOLD, color: '#3D2E00' }}>Best Value</span>;
}

function Features({ lines }: { lines: string[] }) {
  return (
    <ul className="grid content-start gap-2.5">
      {lines.map(line => (
        <li key={line} className="flex gap-2.5 text-[15px] leading-[22px]" style={{ color: INK }}>
          <CheckCircle size={20} weight="fill" color="#16A34A" className="mt-px shrink-0" aria-hidden="true" />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function Price({ price, months, hFont }: { price: PricingPrice; months: number | null; hFont?: string }) {
  return (
    <div>
      {onOffer(price) && <s className="block text-[15px] leading-5" style={{ color: FAINT }}>{formatMoney(price.currency, price.listAmount)}</s>}
      <span className="block text-[34px] leading-[42px] font-bold tracking-[-0.03em] whitespace-nowrap" style={{ color: INK, fontFamily: hFont }}>{formatMoney(price.currency, price.amount)}</span>
      <span className="block text-[15px] leading-[22px]" style={{ color: TEXT }}>
        {/* "only" when the plan is not sold at the chosen length and shows the one it is sold at. */}
        for {durationLabel(price.durationMonths)}{months !== null && price.durationMonths !== months ? ' only' : ''}, {perDayLabel(price)} a day
      </span>
    </div>
  );
}

export function EnrollButton({ plan, price, busyPriceId, onBuy, main, label, className = 'w-full' }: {
  plan: PricingPlan; price: PricingPrice; main: boolean; label?: string; className?: string;
} & Pick<PlanActions, 'busyPriceId' | 'onBuy'>) {
  return (
    <button type="button" onClick={() => onBuy(price)} disabled={!!busyPriceId}
      className={`min-h-12 rounded-lg px-5 text-base font-bold whitespace-nowrap disabled:opacity-60 ${PRESS} ${FOCUS} ${className}`}
      style={main ? { background: BLUE, color: '#FFFFFF' } : { background: '#EEF1F5', color: INK }}>
      {busyPriceId === price.id ? 'Opening checkout' : label ?? `Enroll with ${plan.name}`}
    </button>
  );
}

const describe = (plan: PricingPlan) => plan.description || 'Full access while your selected term runs.';

type CardProps = PlanActions & { plan: PricingPlan; features: string[]; hFont?: string };

function StarterCard({ signedIn, features, hFont }: { signedIn: boolean; features: string[]; hFont?: string }) {
  return (
    <article className="flex flex-col gap-4 rounded-xl bg-white px-6 py-[26px]" style={{ boxShadow: SHADOW }}>
      <div>
        <h2 className="text-[22px] leading-7 font-bold" style={{ color: INK, fontFamily: hFont }}>Starter</h2>
        <p className="mt-1 min-h-11 text-[15px] leading-[22px]" style={{ color: TEXT }}>Try the platform at no cost.</p>
      </div>
      <div className="flex min-h-[84px] flex-col justify-end">
        <span className="text-[34px] leading-[42px] font-bold tracking-[-0.03em]" style={{ color: INK, fontFamily: hFont }}>Free</span>
        <span className="text-[15px] leading-[22px]" style={{ color: TEXT }}>No card needed</span>
      </div>
      {/* This card only has an action for someone who has no account yet. */}
      {!signedIn && (
        <Link href={SIGNUP} className={`inline-flex min-h-12 w-full items-center justify-center rounded-lg font-bold ${PRESS} ${FOCUS}`} style={{ background: '#EEF1F5', color: INK }}>Create a free account</Link>
      )}
      <Features lines={features} />
    </article>
  );
}

const RECOMMENDED_SHADOW = `inset 0 0 0 3px ${GOLD}, 0 4px 8px rgba(16,24,40,0.04), 0 28px 60px -14px rgba(16,24,40,0.28)`;

function SoloCard({ plan, features, covers, selectedDuration, busyPriceId, onBuy, hFont }: CardProps & { covers: string[] }) {
  const price = priceForLength(plan.prices, selectedDuration);
  return (
    <article className="grid grid-cols-2 items-center gap-8 rounded-xl bg-white px-7 py-[26px]" style={{ boxShadow: RECOMMENDED_SHADOW }}>
      <div className="flex flex-col gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-[22px] leading-7 font-bold" style={{ color: INK, fontFamily: hFont }}>{plan.name}</h2>
            {plan.recommended && <BestValue />}
          </div>
          <p className="mt-1 text-[15px] leading-[22px]" style={{ color: TEXT }}>{describe(plan)}</p>
        </div>
        {price && <Price price={price} months={selectedDuration} hFont={hFont} />}
        {price && <EnrollButton plan={plan} price={price} busyPriceId={busyPriceId} onBuy={onBuy} main />}
        <p className="text-sm leading-5" style={{ color: TEXT }}>One payment. No automatic renewal.</p>
      </div>
      <div className="flex flex-col gap-5">
        {covers.length > 0 && (
          <div aria-hidden="true" className="grid grid-cols-3 gap-2">
            {covers.map(url => <img key={url} src={url} alt="" className="block aspect-[4/3] w-full rounded-lg object-cover" />)}
          </div>
        )}
        <Features lines={features} />
      </div>
    </article>
  );
}

function PlanCard({ plan, features, selectedDuration, busyPriceId, onBuy, hFont }: CardProps) {
  const price = priceForLength(plan.prices, selectedDuration);
  return (
    <article className="relative flex flex-col gap-4 rounded-xl bg-white px-6 py-[26px]" style={{ boxShadow: plan.recommended ? RECOMMENDED_SHADOW : SHADOW }}>
      {plan.recommended && <span className="absolute -top-3 left-6 inline-flex"><BestValue /></span>}
      <div>
        <h2 className="text-[22px] leading-7 font-bold" style={{ color: INK, fontFamily: hFont }}>{plan.name}</h2>
        <p className="mt-1 min-h-11 text-[15px] leading-[22px]" style={{ color: TEXT }}>{describe(plan)}</p>
      </div>
      <div className="flex min-h-[84px] flex-col justify-end">{price && <Price price={price} months={selectedDuration} hFont={hFont} />}</div>
      {price && <EnrollButton plan={plan} price={price} busyPriceId={busyPriceId} onBuy={onBuy} main={plan.recommended} />}
      <Features lines={features} />
    </article>
  );
}

function PlanRow({ plan, features, selectedDuration, busyPriceId, onBuy, hFont, open, onOpen }: CardProps & { open: boolean; onOpen: () => void }) {
  const price = priceForLength(plan.prices, selectedDuration);
  return (
    <article className="rounded-[10px] bg-white" style={{ boxShadow: open ? `inset 0 0 0 2px ${BLUE}, 0 20px 40px -12px rgba(16,24,40,0.22)` : SHADOW_SMALL }}>
      <h2 style={{ fontFamily: hFont }}>
        <button type="button" onClick={onOpen} aria-expanded={open} aria-disabled={open} className={`flex min-h-[76px] w-full items-center justify-between gap-3 rounded-[10px] p-4 text-left ${FOCUS}`} style={{ color: INK }}>
          <span>
            <span className="flex items-center gap-2 text-lg leading-6 font-bold">{plan.name}{plan.recommended && <BestValue />}</span>
            {!open && <span className="block text-sm leading-5 font-normal" style={{ color: TEXT }}>{describe(plan)}</span>}
          </span>
          {!open && price && (
            <span className="text-right text-lg font-bold whitespace-nowrap">
              {formatMoney(price.currency, price.amount)}
              {/* Not sold at the chosen length, so the price needs its own. */}
              {selectedDuration !== null && price.durationMonths !== selectedDuration && (
                <span className="block text-sm leading-5 font-normal" style={{ color: TEXT }}>for {durationLabel(price.durationMonths)} only</span>
              )}
            </span>
          )}
        </button>
      </h2>
      {open && (
        <div className="grid gap-4 px-4 pb-[18px]">
          {price && <Price price={price} months={selectedDuration} hFont={hFont} />}
          {price && <EnrollButton plan={plan} price={price} busyPriceId={busyPriceId} onBuy={onBuy} main />}
          <Features lines={features} />
        </div>
      )}
    </article>
  );
}

/** The price and button that stay in reach once the plans have scrolled away. */
export function PriceBar({ plan, selectedDuration, busyPriceId, onBuy, className }: PlanActions & { plan: PricingPlan; className: string }) {
  const price = priceForLength(plan.prices, selectedDuration);
  if (!price) return null;
  return (
    <div className={`fixed inset-x-0 bottom-0 z-40 bg-white ${className}`} style={{ boxShadow: '0 -6px 24px rgba(16,24,40,0.12)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className={`${COLUMN} flex items-center justify-between gap-3 py-2.5`}>
        <p>
          <span className="block text-[17px] leading-[22px] font-bold whitespace-nowrap" style={{ color: INK }}>{plan.name}, {formatMoney(price.currency, price.amount)}</span>
          <span className="block text-sm leading-5" style={{ color: TEXT }}>
            for {durationLabel(price.durationMonths)}
            <a href="#pricing-plans" className={`ml-2 font-bold ${FOCUS}`} style={{ color: INK }}>See plans</a>
          </span>
        </p>
        <EnrollButton plan={plan} price={price} busyPriceId={busyPriceId} onBuy={onBuy} main label="Enroll" className="" />
      </div>
    </div>
  );
}
