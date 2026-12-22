'use client';

// The running subscription discount, offered once a visitor is halfway down a learning detail
// page. Halfway is the point: someone who has read that far is weighing the content, and the
// discount is otherwise only stated on the landing and pricing pages they may never return to.
//
// Shown to people who could act on it: signed-out visitors and signed-in students without a
// running plan, on free and locked content alike. Staff and bootcamp learners (who cannot buy a
// plan) never see it. Closing it is remembered per browser for that same offer, so it does not
// nag on every page they open.
//
// It offers the plan's lengths the way the pricing page does, each priced per month, and starts
// the same checkout, so someone ready to pay does not have to find the plan again.
//
// Inside a course it waits for the learner to finish the midpoint lesson instead; see `reached`.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Briefcase, Certificate, CircleNotch, MonitorPlay, Path, ShieldCheck, Tag, Timer, X, type Icon } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { isAlumniCohort } from '@/lib/alumni';
import { useC } from '@/lib/theme';
import { useTheme } from '@/components/ThemeProvider';
import { useNow } from '@/lib/use-now';
import { promotionHeading } from '@/lib/subscription-discount';
import { formatMoney, offerEndsAt, offerKey, percentOff, type PromotionTeaser } from '@/lib/pricing-offer';
import { startPlanCheckout } from '@/lib/start-plan-checkout';
import type { PricingPrice } from '@/lib/pricing-contract';
import type { PurchasableContentTable } from '@/lib/subscription-plan-access';

const CLOSED_KEY = 'discount-popup-closed';
// Long enough that one offer does not follow a learner around every page, short enough that a
// promotion running for weeks gets a second look.
const REMIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
// A page too short to scroll has no "halfway"; a container at least this share of the viewport
// is the page's own scroller rather than a carousel or a code block someone happens to scroll.
const MIN_SCROLLABLE_PX = 240;
const MAIN_SCROLLER_SHARE = 0.6;
// Buttons and selections use the shared blue in both themes.
const BLUE = '#3E93FF';
// What an upgrade includes, one line per kind the plan opens, in the pricing page's order.
const INCLUDES: { kind: PurchasableContentTable; label: string; icon: Icon }[] = [
  { kind: 'courses', label: 'Full access to every course in the plan', icon: MonitorPlay },
  { kind: 'learning_paths', label: 'Guided learning paths', icon: Path },
  { kind: 'virtual_experiences', label: 'Virtual work experiences', icon: Briefcase },
  { kind: 'certifications', label: 'Professional certifications', icon: Certificate },
];

// Offer key to when it was closed. Keyed per offer, so closing one does not forget another: a
// visitor moving between a free course and a locked one can be shown two different offers.
function readClosed(): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function closedRecently(promotion: PromotionTeaser): boolean {
  return Date.now() - Number(readClosed()[offerKey(promotion)] ?? 0) < REMIND_AFTER_MS;
}

function rememberClosed(promotion: PromotionTeaser) {
  try {
    const now = Date.now();
    // Expired closings are dropped on the way, so the record cannot grow without bound.
    const live = Object.fromEntries(
      Object.entries(readClosed()).filter(([, at]) => now - Number(at) < REMIND_AFTER_MS),
    );
    localStorage.setItem(CLOSED_KEY, JSON.stringify({ ...live, [offerKey(promotion)]: now }));
  } catch {}
}

/**
 * Whether this viewer could take the offer: signed out, or a student with no running plan.
 *
 * Always the signed-in person, never a Student Mode target. Student Mode is staff viewing as a
 * learner, and judging the target would show staff an offer they are not meant to see.
 */
async function viewerCanSubscribe(): Promise<{ eligible: boolean; signedIn: boolean }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { eligible: true, signedIn: false };
  const studentId = session.user.id;
  const [{ data: student }, { data: subscription, error }] = await Promise.all([
    supabase.from('students').select('role, enrollment_model, cohort_id').eq('id', studentId).maybeSingle(),
    supabase.from('individual_subscriptions')
      .select('status, current_period_end')
      .eq('student_id', studentId)
      .maybeSingle(),
  ]);
  // When in doubt, stay quiet: offering a discount to someone who already paid is worse than
  // missing one visitor.
  if (error || !student || student.role !== 'student') return { eligible: false, signedIn: true };
  // A bootcamp learner is not offered plans, unless they have moved on to the alumni cohort.
  if (student.enrollment_model === 'bootcamp' && !(await isAlumniCohort(supabase, student.cohort_id).catch(() => false))) {
    return { eligible: false, signedIn: true };
  }
  const running = subscription?.status === 'active'
    && new Date(subscription.current_period_end).getTime() > Date.now();
  return { eligible: !running, signedIn: true };
}

/** How far down its scroller the event's target is, 0 to 1, or null when it is not the page. */
function scrolledShare(target: EventTarget | null): number | null {
  const el = target === document || target === window
    ? document.scrollingElement ?? document.documentElement
    : target instanceof HTMLElement ? target : null;
  if (!el) return null;
  const isPage = el === document.scrollingElement || el === document.documentElement;
  if (!isPage && el.clientHeight < window.innerHeight * MAIN_SCROLLER_SHARE) return null;
  const range = el.scrollHeight - el.clientHeight;
  if (range < MIN_SCROLLABLE_PX) return null;
  return el.scrollTop / range;
}

export function DiscountScrollPopup({ promotion, reached, paystackEnabled }: {
  promotion: PromotionTeaser | null;
  /** Whether a card checkout can be opened from here, as on the pricing page. */
  paystackEnabled: boolean;
  /**
   * When given, the host says when the moment has come instead of the scroll position. A
   * signed-in learner on an open course goes straight into the course with no overview to
   * scroll, so the page passes "finished the midpoint lesson" here.
   */
  reached?: boolean;
}) {
  const C = useC();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inCourse = reached !== undefined;
  // Who may see the offer, read once when the page loads. Null until known, and again once closed.
  const [audience, setAudience] = useState<{ signedIn: boolean } | null>(null);
  const [scrolledHalfway, setScrolledHalfway] = useState(false);
  const open = Boolean(promotion && audience && (inCourse ? reached : scrolledHalfway));

  useEffect(() => {
    if (!promotion || closedRecently(promotion)) return;
    let cancelled = false;
    viewerCanSubscribe()
      .then(result => { if (!cancelled && result.eligible) setAudience({ signedIn: result.signedIn }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [promotion]);

  // On a detail page, halfway down. Capture phase, because scroll does not bubble and some detail
  // pages scroll an inner container rather than the window. The listener goes once it has fired.
  useEffect(() => {
    if (inCourse || scrolledHalfway) return;
    const past = (target: EventTarget | null) => {
      const share = scrolledShare(target);
      return share !== null && share >= 0.5;
    };
    const onScroll = (event: Event) => { if (past(event.target)) setScrolledHalfway(true); };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    // A restored scroll position can already be past halfway when the page mounts.
    const frame = requestAnimationFrame(() => { if (past(document)) setScrolledHalfway(true); });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [inCourse, scrolledHalfway]);
  // showModal gives focus trapping, Escape and the inert page behind it for free. A layout effect,
  // so mid-course the prompt is up before the next slide is painted rather than a frame after.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      // showModal focuses the close button, which then wears a focus ring before anyone has
      // touched the keyboard. Focusing the dialog keeps it quiet; Tab still reaches the button first.
      dialog.focus();
    }
  }, [open]);

  if (!promotion || !open || !audience) return null;

  // Every way out -- the close button, the backdrop, Escape -- ends in the dialog's close event, so
  // the closing is remembered once, in onClose, rather than by each control.
  const dismiss = () => dialogRef.current?.close();
  const onClosed = () => {
    rememberClosed(promotion);
    setAudience(null);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="discount-popup-title"
      onClose={onClosed}
      onClick={event => { if (event.target === dialogRef.current) dismiss(); }}
      className="discount-popup"
      tabIndex={-1}
      // margin: auto is what centres a modal dialog; the CSS reset zeroes it, which left the
      // dialog pinned to the left edge.
      style={{ margin: 'auto', background: C.card, color: C.text, border: 'none', borderRadius: 24, padding: 0, width: 'min(880px, calc(100vw - 32px))', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 40px 100px -20px rgba(15,23,42,0.45)' }}
    >
      <style>{`
        .discount-popup { outline: none; }
        .discount-popup::backdrop { background: rgba(15,23,42,0.6); backdrop-filter: blur(3px); }
        @media (prefers-reduced-motion: no-preference) {
          .discount-popup[open] { animation: discount-popup-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1); }
          .discount-popup[open]::backdrop { animation: discount-popup-fade 260ms ease-out; }
          @keyframes discount-popup-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } }
          @keyframes discount-popup-fade { from { opacity: 0; } }
        }
      `}</style>
      <OfferBody promotion={promotion} signedIn={audience.signedIn} paystackEnabled={paystackEnabled} onClose={dismiss} />
    </dialog>
  );
}

function lengthName(months: number): string {
  if (months === 1) return 'Monthly';
  if (months === 3) return 'Quarterly';
  if (months === 12) return 'Yearly';
  return `${months} months`;
}

function lengthAdjective(months: number): string {
  if (months === 1) return 'monthly';
  if (months === 3) return 'quarterly';
  if (months === 12) return 'yearly';
  return `${months}-month`;
}

// A plan is one payment for its length and does not renew, so the line says so rather than
// "billed yearly", which reads as a charge every year. The length is already the card's name.
function paymentLine(price: PricingPrice): string {
  return `${formatMoney(price.currency, price.amount)} paid once`;
}

function timeLeft(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  return days > 0 ? `${days}d ${hours}h ${pad(minutes)}m` : `${hours}h ${pad(minutes)}m ${pad(seconds % 60)}s`;
}

/**
 * The offer itself. Its own component so the clock ticks only while the dialog is up, and the
 * chosen length starts fresh each time it opens.
 */
function OfferBody({ promotion, signedIn, paystackEnabled, onClose }: {
  promotion: PromotionTeaser;
  signedIn: boolean;
  paystackEnabled: boolean;
  onClose: () => void;
}) {
  const C = useC();
  const dark = useTheme().theme === 'dark';
  const now = useNow();
  // The discounted length is chosen first: it is what the prompt is about.
  const [pickedId, setPickedId] = useState(promotion.priceId);
  const [busy, setBusy] = useState(false);
  // Longest first, as on the sample the design follows; the per-month figures then read downwards.
  const prices = [...promotion.prices].sort((a, b) => b.durationMonths - a.durationMonths);
  const picked = prices.find(price => price.id === pickedId) ?? prices[0];
  const pickedOff = percentOff(picked);
  const end = offerEndsAt(picked, now);
  const includes = INCLUDES.filter(item => promotion.coverage[item.kind] > 0);
  const badge = promotionHeading(promotion.label, 'Limited offer');
  // Named for one length only when it is the only one on that offer: a promotion on the whole plan
  // read "off the monthly plan", as if yearly were not included.
  const wholePlan = prices.every(price => percentOff(price) === promotion.percentOff);
  const tone = dark
    ? { offer: '#fb923c', saveBg: 'rgba(22,163,74,0.18)', saveText: '#4ade80', selectedBg: 'rgba(62,147,255,0.10)', idle: 'rgba(255,255,255,0.08)', dot: '#4a4c57' }
    : { offer: '#c2410c', saveBg: '#DCFCE7', saveText: '#15803d', selectedBg: 'rgba(62,147,255,0.06)', idle: 'rgba(16,24,40,0.10)', dot: '#C9D0DA' };
  const footnote = signedIn
    ? (paystackEnabled ? 'Secure checkout by Paystack' : null)
    : (paystackEnabled ? 'Create a free account, then pay securely with Paystack' : 'Create a free account first, then choose how to pay');

  // The pricing page's checkout: signed out, the choice is kept through sign-up; without a card
  // provider, the payments screen takes over with the same length chosen.
  const checkout = async () => {
    setBusy(true);
    rememberClosed(promotion);
    const outcome = await startPlanCheckout(picked.id, { paystackEnabled, quotedAmount: picked.amount, quotedCurrency: picked.currency });
    if (outcome.kind !== 'redirecting') window.location.assign(outcome.href);
  };

  return (
    <div className="relative grid gap-8 p-6 md:grid-cols-[minmax(0,1fr)_400px] md:gap-12 md:p-10">
      <button type="button" onClick={onClose} aria-label="Close"
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full transition-opacity hover:opacity-70"
        style={{ background: C.pill, color: C.text, border: 'none', cursor: 'pointer' }}>
        <X size={18} />
      </button>

      <div className="flex min-w-0 flex-col">
        <span className="self-start rounded-full px-3 py-1.5 text-xs font-black uppercase tracking-[0.1em]" style={{ background: C.text, color: C.card }}>
          {promotion.planName}
        </span>
        <h2 id="discount-popup-title" className="mt-6 text-[30px] font-black leading-[1.1] tracking-[-0.02em] md:text-[40px]"
          style={{ color: C.text, fontFamily: 'var(--font-display), sans-serif', textWrap: 'balance' }}>
          Upgrade to {promotion.planName} and save {promotion.percentOff}%
        </h2>
        <p className="mt-4 flex items-center gap-2 text-[15px] font-bold" style={{ color: tone.offer }}>
          <Tag size={18} className="shrink-0" />
          {badge}: {promotion.percentOff}% off {wholePlan ? promotion.planName : `the ${lengthAdjective(promotion.durationMonths)} plan`}
        </p>
        {includes.length > 0 && (
          <ul className="mt-8 flex flex-col gap-4 pt-7" style={{ borderTop: `1px solid ${C.divider}` }}>
            {includes.map(({ kind, label, icon: ItemIcon }) => (
              <li key={kind} className="flex items-center gap-3 text-[15px]" style={{ color: C.muted }}>
                <ItemIcon size={22} className="shrink-0" style={{ color: C.text }} />
                {label}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex min-w-0 flex-col">
        <p id="discount-popup-lengths" className="mb-3.5 mt-1.5 text-[13px] font-bold" style={{ color: C.muted }}>Choose how you pay</p>
        <div role="radiogroup" aria-labelledby="discount-popup-lengths" className="flex flex-col gap-2.5">
          {prices.map(price => {
            const selected = price.id === picked.id;
            const off = percentOff(price);
            return (
              <button key={price.id} type="button" role="radio" aria-checked={selected} onClick={() => setPickedId(price.id)}
                className="flex items-center gap-3 rounded-2xl px-4 py-4 text-left sm:gap-3.5 sm:px-[18px] transition-[box-shadow,background-color] duration-150"
                style={{ border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: selected ? tone.selectedBg : C.card, boxShadow: `inset 0 0 0 ${selected ? `2px ${BLUE}` : `1px ${tone.idle}`}` }}>
                <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ border: `2px solid ${selected ? BLUE : tone.dot}` }}>
                  {selected && <span className="h-2.5 w-2.5 rounded-full" style={{ background: BLUE }} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="flex flex-wrap items-center gap-2 text-base font-bold" style={{ color: C.text }}>
                    {lengthName(price.durationMonths)}
                    {off > 0 && (
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-black tracking-[0.04em]" style={{ background: tone.saveBg, color: tone.saveText }}>
                        SAVE {off}%
                      </span>
                    )}
                  </span>
                  <span className="text-[13px]" style={{ color: C.muted }}>{paymentLine(price)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  {off > 0 && price.listAmount && (
                    <span className="text-[13px] line-through" style={{ color: C.muted }}>
                      {formatMoney(price.currency, price.listAmount / price.durationMonths)}
                    </span>
                  )}
                  <span className="whitespace-nowrap text-lg font-black sm:text-xl tracking-[-0.01em]" style={{ color: C.text }}>
                    {formatMoney(price.currency, price.amount / price.durationMonths)}
                    <span className="ml-0.5 text-[13px] font-bold tracking-normal" style={{ color: C.muted }}>/mo</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* On a phone the plans push the button below the fold, so it stays pinned to the bottom of
            the dialog while the rest scrolls. */}
        <div className="sticky bottom-0 -mx-6 -mb-6 mt-[18px] flex flex-col gap-3.5 border-t px-6 pb-6 pt-4 md:static md:m-0 md:mt-[18px] md:border-t-0 md:p-0"
          style={{ background: C.card, borderColor: C.divider }}>
        {end !== null && now !== null && (
          <p role="timer" className="flex items-center justify-center gap-1.5 text-[13px] font-bold tabular-nums" style={{ color: tone.offer }}>
            <Timer size={16} className="shrink-0" />
            Offer ends in {timeLeft(end - now)}
          </p>
        )}

        <button type="button" onClick={checkout} disabled={busy}
          className="flex h-14 w-full items-center justify-center gap-2.5 rounded-[14px] text-base font-bold transition-[filter,transform] duration-150 hover:-translate-y-px hover:brightness-95 disabled:cursor-wait motion-reduce:transition-none"
          style={{ background: BLUE, color: '#ffffff', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
          {busy
            ? <>Opening checkout <CircleNotch size={18} className="animate-spin" /></>
            : <>{pickedOff > 0 ? `Upgrade with ${pickedOff}% off` : 'Continue to checkout'} <ArrowRight size={18} /></>}
        </button>
        {footnote && (
          <p className="text-center text-[13px]" style={{ color: C.muted }}>
            <ShieldCheck size={16} className="mr-1.5 inline-block align-[-3px]" />
            {footnote}
          </p>
        )}
        </div>
      </div>
    </div>
  );
}
