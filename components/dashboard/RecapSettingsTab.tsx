'use client';

// The Learner recap tab on the Platform page: whether the recap shows, the period it covers and
// when learners see it. Part of the page's shared form, so the page's Save changes saves it.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { PaperPlaneTilt, Sparkle } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import type { ThemeColors } from '@/lib/theme';
import { DateField, formatDateKey } from '@/components/DatePicker';
import { MenuSelect } from '@/components/MenuSelect';
import { Hint, Label, SwitchRow } from '@/components/create/EditorKit';
import { btnClass, DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';
import { BANNER_LINE, NAVY, RecapPreviewButton } from '@/components/LearnerRecap';
import {
  presetDates, recapErrors, recapStatus, recapWording, suggestedShow, todayKey,
  RECAP_PRESETS, type RecapPreset,
} from '@/lib/learner-recap';

const CONTROL_BLUE = '#3E93FF';

interface RecapForm {
  recapEnabled: boolean;
  recapPreset: RecapPreset;
  recapFrom: string;
  recapTo: string;
  recapShowFrom: string;
  recapShowUntil: string;
}

export function RecapSettingsTab({ C, value, onChange }: { C: ThemeColors; value: RecapForm; onChange: (patch: Partial<RecapForm>) => void }) {
  const preset = value.recapPreset;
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
    // Custom keeps the dates already chosen; they become editable.
    if (p === 'custom') { onChange({ recapPreset: p }); return; }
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
        <SwitchRow C={C} title="Show the recap" on={value.recapEnabled} onChange={on => onChange({ recapEnabled: on })}
          sub="Off hides it for every learner." />
      </Section>

      <Section C={C} title="Period it covers" style={dim}>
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

      <Section C={C} title="Email learners" style={dim}>
        <RecapEmail C={C} />
      </Section>

      {w && (
        <Section C={C} title="How it reads">
          <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative grid max-w-[520px] gap-1.5 overflow-hidden rounded-2xl px-5 py-[18px]" style={{ background: NAVY, color: '#ffffff', opacity: value.recapEnabled ? 1 : 0.45 }}>
              <span aria-hidden className="pointer-events-none absolute -bottom-6 right-[-6px] whitespace-nowrap text-[92px] font-black leading-none tracking-[-0.06em]"
                style={{ color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,0.1)', fontFamily: DISPLAY_FONT }}>{value.recapTo.slice(0, 4)}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#F5D77A' }}><Sparkle size={12} weight="fill" />{w.label}</span>
              <b className="text-[19px] font-extrabold tracking-[-0.01em]" style={{ fontFamily: DISPLAY_FONT }}>{w.heading}</b>
              <small className="text-[12.5px]" style={{ color: 'rgba(255,255,255,0.72)' }}>{BANNER_LINE}</small>
            </div>
            <RecapPreviewButton period={{ preset, from: value.recapFrom, to: value.recapTo }} className={btnClass} style={{ background: C.pill, color: C.text }} />
          </div>
        </Section>
      )}
    </>
  );
}

/** Sends the year in review email to every learner with a recap. Uses the saved settings, so it
 *  only offers to send while the recap is showing. */
function RecapEmail({ C }: { C: ThemeColors }) {
  const [info, setInfo] = useState<{ live: boolean; count: number; sentAt: string | null } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const call = async (method: 'GET' | 'POST') => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Your session expired. Sign in again.');
    const res = await fetch('/api/recap-email', { method, headers: { Authorization: `Bearer ${session.access_token}` } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Something went wrong. Please try again.');
    return json;
  };
  useEffect(() => {
    call('GET').then(setInfo).catch(e => setNote({ ok: false, text: e.message }));
  }, []);

  const send = async () => {
    setBusy(true); setNote(null);
    try {
      const { sent, sentAt } = await call('POST');
      setInfo(i => i && { ...i, sentAt });
      setNote({ ok: true, text: `Sent to ${sent} ${sent === 1 ? 'learner' : 'learners'}.` });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not send the email.' });
    }
    setBusy(false); setConfirming(false);
  };

  const who = info ? `${info.count} ${info.count === 1 ? 'learner' : 'learners'}` : '';
  return (
    <div className="grid max-w-[620px] gap-3">
      <p className="text-sm" style={{ color: C.muted }}>
        Each learner with a recap gets an email with their courses and certificates for the period, and a button that opens their story.
        You can change the wording in Email templates, under Year in review.
      </p>
      {info && !info.live && <p className="text-sm" style={{ color: C.muted }}>You can send it while the recap is showing.</p>}
      {info?.live && (
        <div className="flex flex-wrap items-center gap-3">
          {confirming ? (
            <>
              <span className="text-sm font-semibold" style={{ color: C.text }}>Send it to {who} now?</span>
              <button type="button" onClick={send} disabled={busy} className={btnClass} style={{ background: CONTROL_BLUE, color: '#ffffff' }}>
                {busy ? 'Sending' : 'Send'}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={btnClass} style={{ background: C.pill, color: C.text }}>Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => { setNote(null); setConfirming(true); }} disabled={!info.count} className={btnClass} style={{ background: CONTROL_BLUE, color: '#ffffff' }}>
              <PaperPlaneTilt size={16} weight="bold" />Email {who}
            </button>
          )}
        </div>
      )}
      {info?.sentAt && <p className="text-xs" style={{ color: C.muted }}>Last sent {formatDateKey(info.sentAt.slice(0, 10))}.</p>}
      {note && <p className="text-sm font-semibold" style={{ color: note.ok ? '#15803D' : C.errorText }}>{note.text}</p>}
    </div>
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

