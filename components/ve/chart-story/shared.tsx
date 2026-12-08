'use client';

import { useEffect, useRef } from 'react';
import type React from 'react';
import { isRoundStory, type StoryChartType } from '@/lib/chart-story';

// The tokens and small parts the chart task is built from, taken from the approved mockup
// (VeStory): the card surface, a soft panel, hairlines, and the review's good and fix colours.

export interface StoryTheme {
  isDark: boolean;
  accent: string;
  surface: string;
  subtle: string;
  line: string;
  text: string;
  body: string;
  muted: string;
  fieldLine: string;
  ok: string;
  bad: string;
}

export function storyTheme(isDark: boolean, accent: string): StoryTheme {
  return isDark
    ? { isDark, accent, surface: '#1a1a1a', subtle: '#262626', line: 'rgba(255,255,255,0.08)', text: '#f0f0f0', body: '#d4d4d4', muted: '#9a9a9a', fieldLine: 'rgba(255,255,255,0.16)', ok: '#22c55e', bad: '#f87171' }
    : { isDark, accent, surface: '#ffffff', subtle: '#F4F6F9', line: 'rgba(0,0,0,0.08)', text: '#111111', body: '#333333', muted: '#666666', fieldLine: '#cbd5e1', ok: '#16a34a', bad: '#dc2626' };
}

/** Closes a menu or panel on a press outside `ref`, or on Escape, while `open`. A press on the
 *  chart itself (marked `data-keep-open`) leaves it open: the panels ask the learner to click a bar. */
export function useCloseOutside<E extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<E>(null);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const target = e.target as Element;
      if (ref.current && !ref.current.contains(target) && !target.closest?.('[data-keep-open]')) closeRef.current();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return ref;
}

/** Selections and primary controls. */
export const PICK = '#3E93FF';

export const labelStyle = (t: StoryTheme): React.CSSProperties => ({ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 600, color: t.muted });

export const inputStyle = (t: StoryTheme): React.CSSProperties => ({
  width: '100%', boxSizing: 'border-box', height: 34, padding: '0 10px', borderRadius: 8, border: `1px solid ${t.fieldLine}`,
  background: t.surface, color: t.text, fontSize: 13.5,
});

/** A row of options, one picked: blue fill on the picked one. */
export function Seg<V extends string>({ t, options, value, onPick, label }: {
  t: StoryTheme; options: { value: V; label: string }[]; value: V; onPick: (v: V) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 10, background: t.surface }}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" onClick={() => onPick(o.value)} aria-pressed={on}
            style={{ flex: 1, height: 30, padding: '0 8px', borderRadius: 7, border: 0, background: on ? PICK : 'transparent', color: on ? '#ffffff' : t.text, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Initials for an avatar: the first letter of the first and last names. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** What the marks of a chart type are called in instructions: bars, points or slices. */
export const markNoun = (type: StoryChartType) => (isRoundStory(type) ? 'slices' : type === 'column' || type === 'bar' ? 'bars' : 'points');

/** A saved chart row this task can draw: a label and a finite number. */
export const isStoryRow = (r: any) => !!r && typeof r === 'object' && typeof r.label === 'string' && typeof r.value === 'number' && Number.isFinite(r.value);
