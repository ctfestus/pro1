'use client';

/**
 * What the card beside a public page's title offers, and the same offer in one line for the bar at
 * the bottom: the price of the plan that opens a locked item, a free start, or the way in for a
 * learner who already has access.
 */
import type { ReactNode } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { CheckCircle, ShieldCheck } from '@phosphor-icons/react';
import { formatMoney } from '@/lib/pricing-offer';
import { enrollLabel, leadOffer, pricingHrefFor, unlockDurationLabel, type UnlockInfo } from '@/lib/unlock-pricing';

export type OfferKind = 'course' | 'virtual_experience' | 'learning_path' | 'certification';
const NOUN: Record<OfferKind, string> = { course: 'course', virtual_experience: 'experience', learning_path: 'path', certification: 'certification' };

// What the plan opens, one line per kind it has, in the order a learner cares about. Plans are
// meant to open everything of a kind, including what is added later, so the card names the kinds
// rather than counting today's items.
const KINDS = [
  { key: 'courses', label: 'Unlimited courses' },
  { key: 'learning_paths', label: 'Unlimited learning paths' },
  { key: 'virtual_experiences', label: 'Unlimited virtual experiences' },
  { key: 'certifications', label: 'Unlimited certifications' },
] as const;

/** Where the button goes: a page, with what it says while that page opens, or something it starts. */
export type OfferAction = { href: string; opening?: string } | { onClick: () => void; disabled?: boolean };

export interface Offer {
  ribbon?: string;
  body: ReactNode;
  action: OfferAction;
  bar: { title: string; note: string; label: string };
}

function LinkLabel({ label, opening }: { label: string; opening?: string }) {
  const { pending } = useLinkStatus();
  return <>{pending && opening ? opening : label}</>;
}

export function OfferButton({ action, label, id }: { action: OfferAction; label: string; id?: string }) {
  return 'href' in action
    ? <Link id={id} href={action.href} className="dp-cta"><LinkLabel label={label} opening={action.opening} /></Link>
    : <button id={id} type="button" onClick={action.onClick} disabled={action.disabled} className="dp-cta">{label}</button>;
}

export function Ticks({ lines }: { lines: string[] }) {
  return (
    <ul className="dp-ticks">
      {lines.map(line => <li key={line}><CheckCircle weight="fill" size={20} color="#16A34A" style={{ flex: 'none' }} />{line}</li>)}
    </ul>
  );
}

const planLabel = (name: string) => `${name.replace(/\s*plan$/i, '')} plan`;

/** The price of a locked item, which is its plan's: the lowest amount that opens it. */
export function planOffer({ kind, itemId, unlock, paystackEnabled }: {
  kind: OfferKind;
  itemId: string;
  unlock: UnlockInfo;
  /** Online checkout is on: Paystack takes Mobile Money, card and bank, so the card can say so. */
  paystackEnabled: boolean;
}): Offer | null {
  const lead = leadOffer(unlock);
  if (!lead) return null;
  const { plan, price, choices } = lead;
  const name = (plan.name ?? '').trim();
  const from = choices > 1 ? 'From ' : '';
  const amount = formatMoney(price.currency, price.amount);
  const length = unlockDurationLabel(price.durationMonths);
  const saving = price.listAmount && price.listAmount > price.amount ? Math.round((1 - price.amount / price.listAmount) * 100) : 0;
  // The price a day, a month counted as 30 days, always to the cent.
  const perDay = `${price.currency || 'GHS'} ${(price.amount / (price.durationMonths * 30)).toFixed(2)}`;
  const included = KINDS.filter(({ key }) => (plan.coverage?.[key] ?? 0) > 0).map(({ label }) => label);
  // Only a plan that opens every kind of learning is called the full library.
  const fullLibrary = (['courses', 'learning_paths', 'virtual_experiences'] as const).every(key => (plan.coverage?.[key] ?? 0) > 0);
  const action = { href: pricingHrefFor(itemId, kind), opening: 'Opening plans' };

  return {
    ribbon: name ? planLabel(name) : undefined,
    action,
    bar: { title: `${from}${amount}`, note: `for ${length}${name ? ` with ${name}` : ''}`, label: 'Enroll' },
    body: (
      <>
        <p style={{ fontWeight: 700, textWrap: 'balance' }}>Get this {NOUN[kind]} and {fullLibrary ? 'our full learning library' : 'more'}</p>
        <div>
          <p style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            {from && <span style={{ fontSize: 17, fontWeight: 700 }}>From</span>}
            <span style={{ fontSize: 34, lineHeight: '40px', letterSpacing: '-0.03em', fontWeight: 700 }}>{amount}</span>
            <span style={{ fontSize: 15, color: 'var(--muted)' }}>for {length}</span>
          </p>
          {saving > 0 && (
            <p style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, lineHeight: '22px', color: 'var(--muted)' }}>
              Usually <s>{formatMoney(price.currency, price.listAmount!)}</s>
              <span style={{ fontWeight: 700, color: 'var(--ok)' }}>Save {saving}%</span>
            </p>
          )}
        </div>
        <p style={{ fontSize: 15, lineHeight: '23px', color: 'var(--muted)' }}>
          Only{' '}
          <span style={{ position: 'relative', display: 'inline-block', fontWeight: 700, color: 'var(--ink)' }}>
            {perDay}
            <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: -5, width: '100%', height: 7, overflow: 'visible' }}>
              <path d="M2 7 C 25 1, 70 1, 98 5" fill="none" stroke="var(--swoosh)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </span>{' '}
          a day.
        </p>
        <OfferButton id="enroll" action={action} label={name ? `Enroll with ${name}` : enrollLabel(unlock)} />
        {paystackEnabled && (
          <p style={{ marginTop: -4, fontSize: 14, lineHeight: '20px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} style={{ flex: 'none' }} />Pay with Mobile Money, card or bank.
          </p>
        )}
        {included.length > 0 && (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
            <p style={{ marginBottom: 10, fontSize: 15, lineHeight: '22px', fontWeight: 700 }}>{name || 'The plan'} also includes</p>
            <Ticks lines={included} />
          </div>
        )}
      </>
    ),
  };
}

/** The offer for a course, path or experience, whoever is looking at it. */
export function itemOffer({ kind, itemId, locked, unlock, paystackEnabled, signedOut, signInHref, signupOpen, start, startLabel, includes, extra }: {
  kind: OfferKind;
  itemId: string;
  locked: boolean;
  unlock: UnlockInfo;
  paystackEnabled: boolean;
  signedOut: boolean;
  signInHref: string;
  /** Anyone may create an account; otherwise only existing learners can sign in. */
  signupOpen: boolean;
  /** What the button does for a learner who has access. */
  start: OfferAction;
  startLabel: string;
  /** What comes with it, for a page with no plan to describe. */
  includes: string[];
  /** Anything under the button, such as an experience's dataset. */
  extra?: ReactNode;
}): Offer {
  const priced = locked ? planOffer({ kind, itemId, unlock, paystackEnabled }) : null;
  if (priced) return priced;

  const card = (title: string, note: string, action: OfferAction, label: string): Offer => ({
    action,
    bar: { title, note, label },
    body: (
      <>
        <div>
          <p style={{ fontSize: signedOut && !locked ? 34 : 22, lineHeight: signedOut && !locked ? '40px' : '28px', letterSpacing: '-0.03em', fontWeight: 700 }}>{title}</p>
          <p style={{ marginTop: 4, fontSize: 15, lineHeight: '22px', color: 'var(--muted)' }}>{note}</p>
        </div>
        <OfferButton id="enroll" action={action} label={label} />
        {extra}
        {includes.length > 0 && <Ticks lines={includes} />}
      </>
    ),
  });

  // Locked with nothing on sale yet: the pricing page says what is available.
  if (locked) return card('Included in a plan', `Choose a plan to open this ${NOUN[kind]}.`, { href: pricingHrefFor(itemId, kind), opening: 'Opening plans' }, enrollLabel(unlock));
  if (signedOut) {
    const free = card('Free', signupOpen ? 'Create an account to start. No card needed.' : 'Sign in to start. No card needed.', { href: signInHref, opening: signupOpen ? 'Opening sign up' : 'Opening sign in' }, 'Start for free');
    return { ...free, bar: { ...free.bar, note: 'No card needed' } };
  }
  return card('You have access', `This ${NOUN[kind]} is open in your account.`, start, startLabel);
}
