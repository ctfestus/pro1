'use client';

// The Learner recap tab on the Platform page: whether the recap shows, the period it covers and
// when learners see it. Part of the page's shared form, so the page's Save changes saves it.

import type { CSSProperties, ReactNode } from 'react';
import { Sparkle } from '@phosphor-icons/react';
import type { ThemeColors } from '@/lib/theme';
import { DateField, formatDateKey } from '@/components/DatePicker';
import { MenuSelect } from '@/components/MenuSelect';
import { Hint, Label, SwitchRow } from '@/components/create/EditorKit';
import { btnClass, DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';
import { RecapPreviewButton } from '@/components/LearnerRecap';
import {
  presetDates, recapErrors, recapStatus, recapWording, suggestedShow, todayKey,
  RECAP_PRESETS, type RecapPreset,
} from '@/lib/learner-recap';

const CONTROL_BLUE = '#3E93FF';

export interface RecapForm {
  recapEnabled: boolean;
  recapPreset: string;
  recapFrom: string;
  recapTo: string;
  recapShowFrom: string;
  recapShowUntil: string;
}

export function RecapSettingsTab({ C, value, onChange }: { C: ThemeColors; value: RecapForm; onChange: (patch: Partial<RecapForm>) => void }) {
  const preset = value.recapPreset as RecapPreset;
  const dates = { preset, from: value.recapFrom, to: value.recapTo, showFrom: value.recapShowFrom, showUntil: value.recapShowUntil };
  const errors = recapErrors(dates);
  const today = todayKey();
  const status = recapStatus({ enabled: value.recapEnabled, ...dates }, today);
  const year = Number(value.recapFrom.slice(0, 4)) || Number(today.slice(0, 4));
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear - 1, thisYear, thisYear + 1, year])].sort();
  const suggested = value.recapTo ? suggestedShow(preset, value.recapTo) : null;
  const w = !errors.from && !errors.to ? recapWording({ preset, from: value.recapFrom, to: value.recapTo }, '') : null;
  const presetLabel = RECAP_PRESETS.find(p => p.id === preset)?.label ?? 'Custom';

  const fill = (p: RecapPreset, y: number) => {
    if (p === 'custom') {
      onChange({ recapPreset: p, ...(value.recapTo ? toForm(suggestedShow('custom', value.recapTo)) : {}) });
      return;
    }
    const d = presetDates(p, y);
    onChange({ recapPreset: p, recapFrom: d.from, recapTo: d.to, recapShowFrom: d.showFrom, recapShowUntil: d.showUntil });
  };

  const badge = status === 'live'
    ? <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: C.card, color: '#15803D', boxShadow: 'inset 0 0 0 1px rgba(34,197,94,0.45)' }}><span className="h-[7px] w-[7px] rounded-full bg-current" />Showing now</span>
    : <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: C.card, color: C.muted, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
        {status === 'off' ? 'Off' : status === 'scheduled' ? `Scheduled, shows from ${formatDateKey(value.recapShowFrom)}` : `Ended ${formatDateKey(value.recapShowUntil)}`}
      </span>;

  const dim = value.recapEnabled ? undefined : { opacity: 0.45, pointerEvents: 'none' as const };
  const date = (label: string, key: keyof RecapForm & `recap${'From' | 'To' | 'ShowFrom' | 'ShowUntil'}`, error: string | undefined, hint?: string, byHand?: () => Partial<RecapForm>) => (
    <div>
      <Label C={C}>{label}</Label>
      <DateField utc clearable={false} label={label} value={value[key]} C={C}
        onChange={v => onChange({ [key]: v, ...byHand?.() })} />
      {error ? <Hint C={C} tone={C.errorText}>{error}</Hint> : hint && <Hint C={C}>{hint}</Hint>}
    </div>
  );

  return (
    <>
      <Section C={C} first title={<>Learner recap {badge}</>}>
        <Sub C={C}>A short story of each learner&apos;s progress over a period you choose, ending in a card they can save and share. While it is showing, learners who finished something in the period see a banner on their dashboard.</Sub>
        <SwitchRow C={C} title="Show the recap" on={value.recapEnabled} onChange={on => onChange({ recapEnabled: on })}
          sub="Off hides the banner for every learner. Your dates are kept for when you turn it back on." />
      </Section>

      <Section C={C} title="Period it covers" style={dim}>
        <Sub C={C}>Courses, certificates and everything else on the recap are counted between these dates.</Sub>
        <div className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl p-1" style={{ background: C.pill }} role="group" aria-label="Period">
          {RECAP_PRESETS.map(p => (
            <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => fill(p.id, year)}
              className="h-[34px] rounded-[9px] px-3.5 text-[13.5px] font-semibold"
              style={preset === p.id ? { background: CONTROL_BLUE, color: '#ffffff' } : { color: C.muted }}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid max-w-[760px] grid-cols-1 gap-4 sm:grid-cols-3">
          {preset !== 'custom' && (
            <div>
              <Label C={C}>Year</Label>
              <MenuSelect field label="Year" value={String(year)} options={years.map(y => ({ value: String(y), label: String(y) }))}
                onChange={y => fill(preset, Number(y))} C={C} />
            </div>
          )}
          {/* A date picked by hand makes the period custom. */}
          {date('From', 'recapFrom', errors.from, undefined, () => ({ recapPreset: 'custom' }))}
          {date('To', 'recapTo', errors.to, preset === 'custom' ? 'Up to 12 months.' : undefined, () => ({ recapPreset: 'custom' }))}
        </div>
      </Section>

      <Section C={C} title="When learners see it" style={dim}>
        <Sub C={C}>The banner shows between these dates. It can start before the period ends, as the year-end recap does; the figures then count up to the day the learner opens it.</Sub>
        <div className="grid max-w-[760px] grid-cols-1 gap-4 sm:grid-cols-3">
          {date('Show from', 'recapShowFrom', errors.showFrom)}
          {date('Show until', 'recapShowUntil', errors.showUntil)}
        </div>
        {suggested && (
          <p className="-mt-1.5 text-xs" style={{ color: C.muted }}>
            Suggested for {presetLabel.toLowerCase()}: {formatDateKey(suggested.showFrom)} to {formatDateKey(suggested.showUntil)}.{' '}
            <button type="button" onClick={() => onChange(toForm(suggested))} className="font-semibold underline" style={{ color: C.text }}>Use these dates</button>
          </p>
        )}
      </Section>

      {w && (
        <Section C={C} title="How it reads" style={dim}>
          <Sub C={C}>The title follows the period. Learners see this on the banner, the slides and their card.</Sub>
          <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative grid max-w-[520px] gap-1.5 overflow-hidden rounded-2xl px-5 py-[18px]" style={{ background: '#0C1A2E', color: '#ffffff' }}>
              <span aria-hidden className="pointer-events-none absolute -bottom-6 right-[-6px] whitespace-nowrap text-[92px] font-black leading-none tracking-[-0.06em]"
                style={{ color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,0.1)', fontFamily: DISPLAY_FONT }}>{value.recapTo.slice(0, 4)}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#F5D77A' }}><Sparkle size={12} weight="fill" />{w.label}</span>
              <b className="text-[19px] font-extrabold tracking-[-0.01em]" style={{ fontFamily: DISPLAY_FONT }}>{w.heading}</b>
              <small className="text-[12.5px]" style={{ color: 'rgba(255,255,255,0.72)' }}>See the courses you finished, the certificates you earned and how you stacked up, then share your card.</small>
            </div>
            <div>
              <RecapPreviewButton period={{ preset, from: value.recapFrom, to: value.recapTo }} className={btnClass} style={{ background: C.pill, color: C.text }} />
              <p className="mt-1.5 text-xs" style={{ color: C.muted }}>Opens the story with your own data, at any time.</p>
            </div>
          </div>
        </Section>
      )}
    </>
  );
}

const toForm = (s: { showFrom: string; showUntil: string }) => ({ recapShowFrom: s.showFrom, recapShowUntil: s.showUntil });

// The page's Sect, with room for a status badge beside the title.
function Section({ C, title, first, style, children }: { C: ThemeColors; title: ReactNode; first?: boolean; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-4 p-5" style={{ ...(first ? {} : { borderTop: `1px solid ${C.divider}` }), ...style }}>
      <h3 className="flex flex-wrap items-center gap-2.5 text-base font-semibold" style={{ color: C.text }}>{title}</h3>
      {children}
    </div>
  );
}

function Sub({ C, children }: { C: ThemeColors; children: ReactNode }) {
  return <p className="-mt-2 max-w-[720px] text-xs leading-relaxed" style={{ color: C.muted }}>{children}</p>;
}
