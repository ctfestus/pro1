'use client';

import { useState } from 'react';
import type React from 'react';
import { Funnel, Plus } from '@phosphor-icons/react';
import { FIRST_SERIES, LAST_SERIES, isFirstItem, isOneSeries, type StoryChart } from '@/lib/chart-story';
import { PICK, inputStyle, markNoun, useCloseOutside, type StoryTheme } from './shared';

// The buttons at the chart's top right, after Excel's: + opens the chart elements, the funnel picks
// which series are on the chart.

export const ELEMENTS: { key: 'showTitle' | 'labels' | 'grid' | 'legend' | 'frame' | 'background'; label: string }[] = [
  { key: 'showTitle', label: 'Chart title' }, { key: 'labels', label: 'Data labels' }, { key: 'grid', label: 'Gridlines' },
  { key: 'legend', label: 'Legend' }, { key: 'frame', label: 'Border' }, { key: 'background', label: 'Background' },
];

/** The series a learner can tick on or off, and what ticking each gives. A pie (and the other one-series
 *  charts) shows the last shown, so ticking one swaps it in; the other charts show up to two. */
export function seriesChoices(chart: StoryChart, series: string[]) {
  const [s0, s1] = chart.show;
  const round = isOneSeries(chart.type);
  const shown = round ? [chart.show[chart.show.length - 1] ?? 0] : chart.show;
  const hint = round ? `A ${chart.type} shows one series.`
    : chart.type === 'scatter' ? `${series[s0] ?? ''} across, ${series[s1 ?? s0] ?? ''} up.`
    : series.length > 2 ? 'Up to two at a time.' : '';
  const choices = series.map((name, k) => {
    const on = shown.includes(k);
    return {
      k, name, on, disabled: !on && !round && chart.show.length >= 2,
      show: round ? [k] : on ? (chart.show.length > 1 ? chart.show.filter(x => x !== k) : chart.show) : [...chart.show, k].sort((a, b) => a - b),
    };
  });
  return { choices, hint };
}

export function ChartTools({ idSuffix, t, chart, setChart, sel, series }: {
  /** Keeps the field ids unique when a lesson holds more than one chart task. */
  idSuffix: string;
  t: StoryTheme;
  chart: StoryChart;
  setChart: (patch: Partial<StoryChart>) => void;
  sel: string | null;
  series: string[];
}) {
  const [open, setOpen] = useState<'elements' | 'series' | null>(null);
  const ref = useCloseOutside<HTMLDivElement>(!!open, () => setOpen(null));
  // Kept as typed, so "0." on the way to "0.5" is not rewritten to "0".
  const [axisText, setAxisText] = useState(String(chart.axisMin));
  const field = inputStyle(t);
  const one = markNoun(chart.type).slice(0, -1);
  // A note sits by one label, so it needs one mark picked (of either series).
  const noteLabel = !sel || sel === FIRST_SERIES || sel === LAST_SERIES ? null : isFirstItem(sel) ? sel.slice(FIRST_SERIES.length + 1) : sel;
  const canNote = !!noteLabel;
  const n = series.length;
  const { choices, hint: pickHint } = seriesChoices(chart, series);

  const iconBtn = (on: boolean): React.CSSProperties => ({
    width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, borderRadius: 8,
    border: `1px solid ${on ? PICK : t.fieldLine}`, background: on ? PICK : t.surface, color: on ? '#ffffff' : t.text, cursor: 'pointer',
  });
  const panel: React.CSSProperties = {
    position: 'absolute', top: 0, right: 44, zIndex: 30, width: 250, boxSizing: 'border-box', padding: 12, borderRadius: 12,
    background: t.surface, boxShadow: '0 10px 28px rgba(0,0,0,.18)', display: 'flex', flexDirection: 'column', gap: 2,
  };
  const head = (s: string) => <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: t.muted }}>{s}</p>;
  const tick = (key: string, label: string, on: boolean, flip: () => void, disabled = false) => (
    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, height: 30, fontSize: 13.5, color: t.text, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1 }}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={flip} style={{ width: 16, height: 16, margin: 0, accentColor: PICK }} />{label}
    </label>
  );

  return (
    <div ref={ref} data-keep-sel style={{ position: 'absolute', top: 10, right: 10, zIndex: 7, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <style>{`.ve-tool:hover{filter:brightness(${t.isDark ? 1.25 : 0.95})}`}</style>
      <button type="button" className="ve-tool" aria-label="Chart elements" aria-expanded={open === 'elements'} onClick={() => setOpen(o => (o === 'elements' ? null : 'elements'))} style={iconBtn(open === 'elements')}>
        <Plus size={16} weight="bold" aria-hidden />
      </button>
      {n > 1 && (
        <button type="button" className="ve-tool" aria-label="Series on the chart" aria-expanded={open === 'series'} onClick={() => setOpen(o => (o === 'series' ? null : 'series'))} style={iconBtn(open === 'series')}>
          <Funnel size={16} weight="bold" aria-hidden />
        </button>
      )}

      {open === 'elements' && (
        <div role="dialog" aria-label="Chart elements" style={panel}>
          {head('Chart elements')}
          {ELEMENTS.map(e => tick(e.key, e.label, chart[e.key], () => setChart({ [e.key]: !chart[e.key] })))}
          <div style={{ height: 1, margin: '8px 0', background: t.line }} />
          <label htmlFor={`ve-story-axis-${idSuffix}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 9, height: 36, fontSize: 13.5, color: t.text }}>
            Axis starts at
            <input id={`ve-story-axis-${idSuffix}`} type="number" step="0.5" min="0" inputMode="decimal" value={axisText}
              onChange={e => { setAxisText(e.target.value); const v = Number(e.target.value); setChart({ axisMin: Number.isFinite(v) && v > 0 ? v : 0 }); }}
              style={{ ...field, width: 76, height: 32 }} />
          </label>
          <label htmlFor={`ve-story-note-at-${idSuffix}`} style={{ marginTop: 6, fontSize: 13.5, color: t.text }}>{canNote ? `Annotation on ${noteLabel}` : 'Annotation'}</label>
          <input id={`ve-story-note-at-${idSuffix}`} value={canNote && chart.note?.label === sel ? chart.note.text : ''} disabled={!canNote} maxLength={200}
            placeholder={canNote ? `A short note on this ${one}` : `Click a ${one} twice to pick it`}
            onChange={e => { if (canNote) setChart({ note: e.target.value ? { label: sel!, text: e.target.value } : null }); }}
            style={{ ...field, marginTop: 5, height: 32 }} />
        </div>
      )}

      {open === 'series' && (
        <div role="dialog" aria-label="Series on the chart" style={{ ...panel, top: 40, width: 230 }}>
          {head('On the chart')}
          {choices.map(c => tick(String(c.k), c.name, c.on, () => setChart({ show: c.show }), c.disabled))}
          {pickHint && <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.45, color: t.muted }}>{pickHint}</p>}
        </div>
      )}
    </div>
  );
}
