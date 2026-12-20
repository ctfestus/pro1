'use client';

// The building blocks the two My plan screens share: the subscriber's plan
// (subscription-payments.tsx) and the bootcamp installments (payments.tsx). One plain header card
// that says where the learner stands, notices, the two numbered steps of a manual payment, and
// the payment account picker. Both screens read the same, whichever one a learner lands on.

import { useState } from 'react';
import { Bank, Check, CircleNotch, Copy, CreditCard, DeviceMobile, ArrowSquareOut, type Icon } from '@phosphor-icons/react';
import type { LIGHT_C } from '@/lib/theme';

type Colors = typeof LIGHT_C;

/** Buttons and selected controls, the same blue in both themes. */
export const BLUE = '#3E93FF';

/** Status and surface colours for both themes, on top of the lib/theme tokens. */
export function planTokens(C: Colors) {
  const dark = C.page === '#17181E';
  return dark ? {
    dark, tint: '#2a2b34', track: '#2a2b34', dash: '#4a4c57', sk: '#33343e',
    okBg: 'rgba(22,163,74,0.18)', okText: '#4ade80', waitBg: 'rgba(217,119,6,0.18)', waitText: '#fbbf24',
    badBg: 'rgba(217,45,32,0.18)', badText: '#f87171', infoBg: 'rgba(62,147,255,0.16)', infoText: '#7cb4ff',
    greyBg: '#2a2b34', greyText: C.muted, offer: '#fb923c',
    field: '#2a2b34', fieldRing: 'none', idle: 'inset 0 0 0 1px rgba(255,255,255,0.08)', selBg: 'rgba(62,147,255,0.10)', dot: '#4a4c57',
  } : {
    dark, tint: '#F2F5FA', track: '#E3E8F0', dash: '#C9D0DA', sk: '#E6EAF0',
    okBg: '#DCFCE7', okText: '#15803d', waitBg: '#FEF3C7', waitText: '#92400e',
    badBg: '#FEE4E2', badText: '#b42318', infoBg: '#E6F0FF', infoText: '#1d5fbf',
    greyBg: '#EEF1F5', greyText: C.muted, offer: '#c2410c',
    field: '#ffffff', fieldRing: 'inset 0 0 0 1px rgba(16,24,40,0.14)', idle: 'inset 0 0 0 1px rgba(16,24,40,0.10)', selBg: 'rgba(62,147,255,0.06)', dot: '#C9D0DA',
  };
}
export type PlanTokens = ReturnType<typeof planTokens>;
export type Tone = 'ok' | 'wait' | 'bad' | 'info' | 'grey';

export function toneColors(t: PlanTokens, tone: Tone) {
  return {
    ok: { bg: t.okBg, fg: t.okText }, wait: { bg: t.waitBg, fg: t.waitText }, bad: { bg: t.badBg, fg: t.badText },
    info: { bg: t.infoBg, fg: t.infoText }, grey: { bg: t.greyBg, fg: t.greyText },
  }[tone];
}

export function Badge({ tone, t, children }: { tone: Tone; t: PlanTokens; children: React.ReactNode }) {
  const { bg, fg } = toneColors(t, tone);
  return <span className="inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-bold" style={{ background: bg, color: fg }}>
    <span className="h-1.5 w-1.5 rounded-full" style={{ background: fg }}/>{children}
  </span>;
}

export const CARD = 'rounded-[20px]';

/** Arrow keys move the choice within a radio group, as the radio pattern expects; Tab leaves it. */
export function radioKeys(e: React.KeyboardEvent<HTMLElement>) {
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const at = radios.indexOf(document.activeElement as HTMLElement);
  const target = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1
    : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? at - 1 : null;
  if (target === null || at < 0) return;
  e.preventDefault();
  const next = radios[(target + radios.length) % radios.length];
  next.focus();
  next.click();
}

// White text set inline: the light theme rewrites the text-white class to near-black.
export function PrimaryButton({ children, onClick, disabled, busy, wide, size = 'md', href, external }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; busy?: boolean; wide?: boolean;
  size?: 'md' | 'lg'; href?: string; external?: boolean;
}) {
  const cls = `inline-flex ${size === 'lg' ? 'min-h-[52px] text-base' : 'min-h-11 text-sm'} items-center justify-center gap-2 rounded-[14px] px-5 font-bold transition-[filter,transform] duration-150 hover:-translate-y-px hover:brightness-95 disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transition-none ${wide ? 'w-full' : ''}`;
  if (href) return <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined} className={cls} style={{ background: BLUE, color: '#fff' }}>{children}</a>;
  return <button type="button" onClick={onClick} disabled={disabled || busy} className={cls} style={{ background: BLUE, color: '#fff' }}>
    {busy && <CircleNotch className="h-4 w-4 animate-spin" aria-hidden="true"/>}{children}
  </button>;
}

export function QuietButton({ children, onClick, disabled, C, t, filled = true }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; C: Colors; t: PlanTokens; filled?: boolean;
}) {
  return <button type="button" onClick={onClick} disabled={disabled} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-opacity hover:opacity-75 disabled:opacity-50"
    style={{ background: filled ? t.tint : 'transparent', color: filled ? C.text : C.muted }}>{children}</button>;
}

/** A status message: what happened, and the one thing to do about it. */
export function Notice({ C, t, tone, icon: IconCmp, title, body, quote, action }: {
  C: Colors; t: PlanTokens; tone: Tone; icon: Icon; title: string; body?: React.ReactNode; quote?: string | null;
  action?: { label: string; onClick?: () => void; href?: string; busy?: boolean; icon?: Icon } | null;
}) {
  const { bg, fg } = toneColors(t, tone);
  const ActionIcon = action?.icon;
  return <section role="status" className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:px-6`} style={{ background: C.card }}>
    <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-full" style={{ background: bg, color: fg }}><IconCmp className="h-[22px] w-[22px]" aria-hidden="true"/></span>
    <div className="min-w-0 flex-1">
      <p className="text-base font-bold" style={{ color: C.text }}>{title}</p>
      {body && <p className="mt-0.5 text-sm leading-relaxed" style={{ color: C.muted }}>{body}</p>}
      {quote && <p className="mt-2.5 rounded-xl px-3.5 py-3 text-sm leading-relaxed" style={{ background: t.tint, color: C.text }}>
        <span className="mb-0.5 block text-xs font-bold" style={{ color: C.muted }}>Note from the learning team</span>{quote}
      </p>}
    </div>
    {action && <PrimaryButton onClick={action.onClick} href={action.href} busy={action.busy}>{ActionIcon && !action.busy && <ActionIcon className="h-[18px] w-[18px]" aria-hidden="true"/>}{action.label}</PrimaryButton>}
  </section>;
}

/** Where the learner stands: the plan or programme, its status, and the figure that matters now. */
export function StatusHeader({ C, t, eyebrow, title, badge, body, progress, stat }: {
  C: Colors; t: PlanTokens; eyebrow: string; title: string;
  badge?: { tone: Tone; label: string } | null;
  body: React.ReactNode;
  progress?: { left: React.ReactNode; right?: React.ReactNode; rightColor?: string; pct: number; bar?: string } | null;
  stat?: { label: string; value: string; sub: React.ReactNode; subColor?: string; strong?: boolean; children?: React.ReactNode } | null;
}) {
  return <section className={`${CARD} flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-stretch`} style={{ background: C.card }}>
    <div className="flex min-w-0 flex-1 flex-col justify-center">
      <p className="text-[13px] font-bold" style={{ color: C.muted }}>{eyebrow}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        <h2 className="text-[26px] font-black leading-tight" style={{ color: C.text }}>{title}</h2>
        {badge && <Badge tone={badge.tone} t={t}>{badge.label}</Badge>}
      </div>
      <p className="mt-2 max-w-[560px] text-[15px] leading-relaxed" style={{ color: C.muted }}>{body}</p>
      {progress && <div className="mt-5 max-w-[560px]">
        <div className="flex justify-between gap-3 text-[13px]" style={{ color: C.muted }}><span>{progress.left}</span><span className="font-bold" style={{ color: progress.rightColor ?? C.muted }}>{progress.right}</span></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: t.track }}>
          <div className="h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${Math.max(0, Math.min(100, progress.pct))}%`, background: progress.bar ?? BLUE }}/>
        </div>
      </div>}
    </div>
    {stat && <div className="flex flex-col justify-center rounded-2xl p-5 lg:w-[280px] lg:flex-shrink-0" style={{ background: t.tint }}>
      <p className="text-[13px] font-bold" style={{ color: C.muted }}>{stat.label}</p>
      <p className="mt-1.5 text-2xl font-black" style={{ color: C.text }}>{stat.value}</p>
      <p className={`mt-1 text-[13px] ${stat.strong ? 'font-bold' : ''}`} style={{ color: stat.subColor ?? C.muted }}>{stat.sub}</p>
      {stat.children}
    </div>}
  </section>;
}

/** Two numbered steps on a dashed line: pay, then submit the details. */
export function TwoSteps({ C, t, first, second, firstDone = false }: {
  C: Colors; t: PlanTokens; firstDone?: boolean;
  first: { title: string; children: React.ReactNode };
  second: { title: string; sub?: string; children: React.ReactNode };
}) {
  const marker = (n: number, on: boolean, done = false) => <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full text-sm font-black"
    style={done ? { background: t.okBg, color: t.okText } : on ? { background: BLUE, color: '#fff' } : { background: t.tint, color: C.text }}>{n}</span>;
  return <ol className="mt-7 grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 sm:grid-cols-[36px_minmax(0,1fr)] sm:gap-x-4">
    <li className="contents">
      <div className="flex flex-col items-center">{marker(1, !firstDone, firstDone)}<span aria-hidden="true" className="my-2 w-0 flex-1 border-l-2 border-dashed" style={{ borderColor: t.dash }}/></div>
      <div className="min-w-0 pb-7"><p className="mt-1 text-[17px] font-bold" style={{ color: C.text }}>{first.title}</p>{first.children}</div>
    </li>
    <li className="contents">
      <div className="flex justify-center">{marker(2, firstDone)}</div>
      <div className="min-w-0">
        <p className="mt-1 text-[17px] font-bold" style={{ color: C.text }}>{second.title}</p>
        {second.sub && <p className="mt-1 text-sm" style={{ color: C.muted }}>{second.sub}</p>}
        {second.children}
      </div>
    </li>
  </ol>;
}

export function fieldStyle(C: Colors, t: PlanTokens): React.CSSProperties {
  return { background: t.field, boxShadow: t.fieldRing, color: C.text };
}
export const FIELD = 'mt-1.5 block h-[46px] w-full rounded-xl px-3.5 text-sm outline-none field-focus';
export const LABEL = 'block text-[13px] font-bold';

function CopyButton({ value, label, C }: { value: string; label: string; C: Colors }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" aria-label={`Copy ${label.toLowerCase()}`}
    onClick={() => navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {})}
    className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-lg" style={{ background: C.card, color: copied ? '#16a34a' : C.muted }}>
    {copied ? <Check className="h-[15px] w-[15px]" aria-hidden="true"/> : <Copy className="h-[15px] w-[15px]" aria-hidden="true"/>}
  </button>;
}

const OPTION_KIND: Record<string, string> = { bank_transfer: 'Bank transfer', mobile_money: 'Mobile money', online: 'Online payment' };
const OPTION_ICON: Record<string, Icon> = { bank_transfer: Bank, mobile_money: DeviceMobile, online: CreditCard };

/**
 * The learning team's payment accounts, one chosen at a time, with the chosen one's details ready
 * to copy. A logo shows when the option has one.
 */
export function PaymentOptionPicker({ options, selectedId, onSelect, C, t, note }: {
  options: any[]; selectedId: string; onSelect: (id: string) => void; C: Colors; t: PlanTokens; note?: string;
}) {
  const option = options.find(row => row.id === selectedId) ?? options[0];
  if (!option) return null;
  const details = [
    ['Bank', option.bank_name], ['Branch', option.branch], ['Country', option.country], ['Network', option.network],
    ['Account name', option.account_name], ['Account number', option.account_number, true], ['Mobile number', option.mobile_money_number, true],
    ['Platform', option.platform],
  ].filter(([, value]) => value) as [string, string, boolean?][];
  return <>
    <div role="radiogroup" aria-label="Payment account" onKeyDown={radioKeys} className="mt-3.5 grid gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      {options.map(row => {
        const on = row.id === option.id;
        const RowIcon = OPTION_ICON[row.type] ?? CreditCard;
        return <button key={row.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onSelect(row.id)}
          className="flex items-center gap-3 rounded-[14px] px-4 py-3.5 text-left transition-shadow"
          style={{ background: on ? t.selBg : C.card, boxShadow: on ? `inset 0 0 0 2px ${BLUE}` : t.idle }}>
          <span className="grid h-10 w-10 flex-shrink-0 place-items-center overflow-hidden rounded-[10px]" style={{ background: t.tint, color: C.text }}>
            {row.logo_url ? <img src={row.logo_url} alt="" className="h-full w-full object-contain p-1.5"/> : <RowIcon className="h-5 w-5" aria-hidden="true"/>}
          </span>
          <span className="min-w-0"><span className="block truncate text-[15px] font-bold" style={{ color: C.text }}>{row.label}</span><span className="block text-[13px]" style={{ color: C.muted }}>{OPTION_KIND[row.type] ?? 'Payment option'}</span></span>
        </button>;
      })}
    </div>
    {(details.length > 0 || option.payment_link || option.instructions) && <div className="mt-3 rounded-[14px] p-4 sm:px-5" style={{ background: t.tint }}>
      {details.length > 0 && <dl className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
        {details.map(([label, value, copy]) => <div key={label} className="min-w-0">
          <dt className="text-xs font-bold" style={{ color: C.muted }}>{label}</dt>
          <dd className="mt-1 flex items-center gap-2 text-[15px] font-bold" style={{ color: C.text }}><span className="min-w-0 break-all">{value}</span>{copy && <CopyButton value={value} label={label} C={C}/>}</dd>
        </div>)}
      </dl>}
      {option.instructions && <p className={`${details.length ? 'mt-4 pt-4' : ''} text-sm leading-relaxed`} style={{ color: C.muted, borderTop: details.length ? `1px solid ${C.divider}` : undefined }}>{option.instructions}</p>}
      {option.payment_link && <div className={details.length || option.instructions ? 'mt-4' : ''}>
        <PrimaryButton href={option.payment_link} external>Open payment page<ArrowSquareOut className="h-4 w-4" aria-hidden="true"/></PrimaryButton>
      </div>}
    </div>}
    {note && <p className="mt-2.5 text-[13px] leading-relaxed" style={{ color: C.muted }}>{note}</p>}
  </>;
}

export function EmptyCard({ C, t, icon: IconCmp, title, body, action }: {
  C: Colors; t: PlanTokens; icon: Icon; title: string; body: string; action?: { label: string; onClick: () => void; icon?: Icon } | null;
}) {
  const ActionIcon = action?.icon;
  return <section className={`${CARD} flex flex-col items-center px-6 py-14 text-center`} style={{ background: C.card }}>
    <span className="grid h-14 w-14 place-items-center rounded-full" style={{ background: t.tint, color: C.muted }}><IconCmp className="h-7 w-7" aria-hidden="true"/></span>
    <p className="mt-4 text-lg font-black" style={{ color: C.text }}>{title}</p>
    <p className="mt-1.5 max-w-md text-sm leading-relaxed" style={{ color: C.muted }}>{body}</p>
    {action && <div className="mt-5"><PrimaryButton onClick={action.onClick}>{ActionIcon && <ActionIcon className="h-[18px] w-[18px]" aria-hidden="true"/>}{action.label}</PrimaryButton></div>}
  </section>;
}

/** A status pill for history rows. */
export function historyTone(status: string): { tone: Tone; label: string } {
  if (['paid', 'confirmed', 'approved'].includes(status)) return { tone: 'ok', label: status === 'paid' ? 'Paid' : 'Confirmed' };
  if (['rejected', 'failed'].includes(status)) return { tone: 'bad', label: 'Not approved' };
  return { tone: 'wait', label: 'Under review' };
}
