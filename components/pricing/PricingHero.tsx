'use client';

import { dailyAmount, perDayLabel, monthsFree, priceForLength, type FeaturedOffer, type RunningOffer } from '@/lib/pricing-offer';
import { promotionHeading } from '@/lib/subscription-discount';
import { offerEndsAt } from '@/lib/pricing-offer';
import type { PricingPlan } from '@/lib/pricing-contract';
import { useNow } from '@/lib/use-now';
import { COLUMN, FOCUS, GOLD, INK, PRESS } from '@/components/pricing/style';

function billingLabel(months: number): string {
  if (months === 1) return 'Monthly';
  if (months === 3) return 'Quarterly';
  if (months === 12) return 'Yearly';
  return `Every ${months} months`;
}

export interface PricingHeroProps {
  plans: PricingPlan[];
  offer: RunningOffer | null;
  /** The page's best value, whose saving the length switch names. */
  bestOffer: FeaturedOffer | null;
  durationOptions: number[];
  selectedDuration: number | null;
  onSelectDuration: (months: number) => void;
  primaryColor: string;
  /** The site's secondary accent, for the price in the headline. */
  accentColor: string;
  hFont?: string;
}

export function PricingHero({
  plans, offer, bestOffer, durationOptions, selectedDuration, onSelectDuration, primaryColor, accentColor, hFont,
}: PricingHeroProps) {
  const lowest = plans
    .map(plan => priceForLength(plan.prices, selectedDuration))
    .filter(price => price !== null)
    .sort((a, b) => dailyAmount(a) - dailyAmount(b))[0];

  return (
    <section style={{ background: primaryColor, color: '#FFFFFF' }}>
      <div className={`${COLUMN} pt-10 pb-[124px] min-[900px]:pt-16 min-[900px]:pb-[176px]`}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <h1 className="max-w-[700px] flex-[1_1_320px] text-[34px] leading-[1.12] font-bold tracking-[-0.035em] min-[900px]:text-[46px]" style={{ color: '#FFFFFF', fontFamily: hFont }}>
            {lowest ? (
              <>
                Build job-ready data and AI skills from{' '}
                <span className="relative inline-block whitespace-nowrap" style={{ color: accentColor }}>
                  {perDayLabel(lowest)}
                  <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-[9px] w-full overflow-visible">
                    <path d="M2 7 C 25 1, 70 1, 98 5" fill="none" stroke={accentColor} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                </span>
                &nbsp;a&nbsp;day
              </>
            ) : 'Build job-ready data and AI skills at your own pace'}
          </h1>

          {durationOptions.length === 2 && (
            <div role="radiogroup" aria-label="Length of access" className="inline-flex gap-1 rounded-lg p-1" style={{ background: 'rgba(255,255,255,0.16)' }}>
              {durationOptions.map(option => {
                const selected = option === selectedDuration;
                // In months, not percent: beside a running "40% off", a yearly "Save 17%" read as a second discount.
                const free = bestOffer?.price.durationMonths === option ? monthsFree(bestOffer.price, bestOffer.plan.prices) : 0;
                return (
                  <button key={option} type="button" role="radio" aria-checked={selected} onClick={() => onSelectDuration(option)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-5 font-bold ${PRESS} ${FOCUS}`}
                    style={{ background: selected ? '#FFFFFF' : 'transparent', color: selected ? INK : '#FFFFFF' }}>
                    {billingLabel(option)}
                    {free > 0 && <span className="rounded-[5px] px-2 text-[13px] leading-5" style={{ background: GOLD, color: '#3D2E00' }}>{free} month{free === 1 ? '' : 's'} free</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {offer && <OfferBanner offer={offer} />}
      </div>
    </section>
  );
}

function OfferBanner({ offer }: { offer: RunningOffer }) {
  const now = useNow();
  const end = offerEndsAt(offer.price, now);
  const left = end !== null && now !== null ? end - now : 0;
  const tiles = [
    { value: Math.floor(left / 86_400_000), unit: 'days' },
    { value: Math.floor(left / 3_600_000) % 24, unit: 'hrs' },
    { value: Math.floor(left / 60_000) % 60, unit: 'min' },
    { value: Math.floor(left / 1000) % 60, unit: 'sec' },
  ];
  return (
    <div className="mt-9 flex items-center justify-between gap-3 rounded-[10px] px-5 py-3 min-[900px]:mt-11" style={{ background: GOLD, color: '#3D2E00' }}>
      <p>
        <span className="block text-sm leading-[18px] font-medium">{promotionHeading(offer.price.discountLabel, 'Offer')}</span>
        <span className="block text-xl leading-6 font-bold">{offer.text}</span>
      </p>
      {end !== null && (
        <span role="timer" aria-label={`Offer ends in ${tiles[0].value} days ${tiles[1].value} hours`} className="flex shrink-0 gap-1">
          {tiles.map(tile => (
            <span key={tile.unit} className="min-w-10 rounded-lg py-1 text-center tabular-nums" style={{ background: INK, color: '#FFFFFF' }}>
              <span className="block text-[17px] leading-5 font-bold">{String(tile.value).padStart(2, '0')}</span>
              <span className="block text-xs leading-[14px]" style={{ color: '#D0D5DD' }}>{tile.unit}</span>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
