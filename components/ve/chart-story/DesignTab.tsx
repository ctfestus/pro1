'use client';

import { useState } from 'react';
import type React from 'react';
import { FIRST_SERIES, STORY_CHART_TYPES, STORY_COLORS, isRoundStory, showsTwo, type StoryChart, type StoryChartType, type StoryColor, type StoryInk } from '@/lib/chart-story';
import { PICK, Seg, inputStyle, labelStyle, markNoun, type StoryTheme } from './shared';

// The chart-type glyphs from the approved mockup: small drawings of each chart, not UI icons.
const GLYPHS: Record<StoryChartType, React.ReactNode> = {
  column: <path d="M5 20V12M10 20V6M15 20V9M20 20V14" strokeWidth="3" />,
  bar: <path d="M4 5h12M4 10h16M4 15h9M4 20h6" strokeWidth="3" />,
  line: <path d="M3 17l5-6 4 3 4-7 5 4" />,
  area: <><path d="M3 19V15l5-6 4 3 4-6 5 4v9z" fill="currentColor" fillOpacity=".35" /><path d="M3 15l5-6 4 3 4-6 5 4" /></>,
  pie: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5V12l7.4 4.2" /></>,
  donut: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 3.5V8M19.4 16.2l-3.9-2.2" /></>,
  scatter: <><circle cx="6" cy="16" r="1.6" fill="currentColor" /><circle cx="10" cy="11" r="1.6" fill="currentColor" /><circle cx="14" cy="14" r="1.6" fill="currentColor" /><circle cx="17" cy="7" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /><path d="M3 3v18h18" strokeWidth="1.4" /></>,
};

const SHOWS: { key: 'showTitle' | 'legend' | 'grid' | 'frame' | 'background' | 'labels'; label: string }[] = [
  { key: 'showTitle', label: 'Title' }, { key: 'legend', label: 'Legend' }, { key: 'grid', label: 'Gridlines' },
  { key: 'frame', label: 'Border' }, { key: 'background', label: 'Background' }, { key: 'labels', label: 'Data labels' },
];

export function DesignTab({ idSuffix, t, ink, chart, setChart, sel, labels, series, pickSeries }: {
  /** Keeps the field ids unique when a lesson holds more than one chart task. */
  idSuffix: string;
  t: StoryTheme;
  ink: StoryInk;
  chart: StoryChart;
  setChart: (patch: Partial<StoryChart>) => void;
  sel: string | null;
  /** The labels on the chart, for "colour all". */
  labels: string[];
  series: string[];
  /** No Data tab (the instructor gave the data), so the series ticks live here. */
  pickSeries?: boolean;
}) {
  // Kept as typed, so "0." on the way to "0.5" is not rewritten to "0".
  const [axisText, setAxisText] = useState(String(chart.axisMin));
  const lbl = labelStyle(t);
  const field = inputStyle(t);
  const twoBars = showsTwo(chart) && (chart.type === 'column' || chart.type === 'bar');
  const selColour: StoryColor | null = !sel ? null : sel === FIRST_SERIES ? chart.colors[FIRST_SERIES] ?? 'orange' : chart.colors[sel] ?? 'blue';
  const colourLabel = sel === FIRST_SERIES ? `Colour of ${series[chart.show[0]] ?? ''}` : sel ? `Colour of ${sel}` : `Colour of all ${markNoun(chart.type)}`;
  const canNote = !!sel && sel !== FIRST_SERIES;
  const one = markNoun(chart.type).slice(0, -1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <span style={lbl}>Chart</span>
        <div role="group" aria-label="Chart type" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, padding: 3, borderRadius: 10, background: t.surface }}>
          {STORY_CHART_TYPES.map(o => {
            const on = chart.type === o.value;
            return (
              <button key={o.value} type="button" onClick={() => setChart({ type: o.value })} aria-pressed={on}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 2px 6px', borderRadius: 9, border: 0, background: on ? PICK : 'transparent', color: on ? '#ffffff' : t.text, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{GLYPHS[o.value]}</svg>
                {o.label}
              </button>
            );
          })}
        </div>
      </div>
      {pickSeries && series.length > 1 && !isRoundStory(chart.type) && chart.type !== 'scatter' && (
        <div>
          <span style={lbl}>On the chart</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
            {series.map((s, k) => {
              const on = chart.show.includes(k);
              const flip = () => setChart({ show: on ? (chart.show.length > 1 ? chart.show.filter(x => x !== k) : chart.show) : [...chart.show, k].sort((a, b) => a - b) });
              return (
                <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 26, fontSize: 13, color: t.text, cursor: 'pointer' }}>
                  <input type="checkbox" checked={on} onChange={flip} style={{ width: 15, height: 15, accentColor: PICK }} />{s}
                </label>
              );
            })}
          </div>
        </div>
      )}
      {twoBars && (
        <div>
          <span style={lbl}>Two series</span>
          <Seg t={t} label="Two series" value={chart.stacked ? 'stacked' : 'grouped'} onPick={v => setChart({ stacked: v === 'stacked' })}
            options={[{ value: 'grouped', label: 'Clustered' }, { value: 'stacked', label: 'Stacked' }]} />
        </div>
      )}
      <div>
        <span style={lbl}>Order</span>
        <Seg t={t} label="Order" value={chart.sort} onPick={v => setChart({ sort: v })}
          options={[{ value: 'data', label: 'As in file' }, { value: 'desc', label: 'Largest' }, { value: 'asc', label: 'Smallest' }]} />
      </div>
      <div>
        <label htmlFor={`ve-story-axis-${idSuffix}`} style={lbl}>Axis starts at</label>
        <input id={`ve-story-axis-${idSuffix}`} type="number" step="0.5" min="0" inputMode="decimal" value={axisText}
          onChange={e => { setAxisText(e.target.value); const v = Number(e.target.value); setChart({ axisMin: Number.isFinite(v) && v > 0 ? v : 0 }); }}
          style={{ ...field, fontSize: 14 }} />
      </div>
      <div>
        <span style={lbl}>{colourLabel}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {STORY_COLORS.map(c => (
            <button key={c.value} type="button" aria-label={c.label} aria-pressed={selColour === c.value}
              onClick={() => {
                const colors = { ...chart.colors };
                if (sel) colors[sel] = c.value; else labels.forEach(l => { colors[l] = c.value; });
                setChart({ colors });
              }}
              style={{ width: 30, height: 30, borderRadius: 8, border: 0, background: ink.pal[c.value], boxShadow: selColour === c.value ? `0 0 0 2px ${t.surface}, 0 0 0 4px ${PICK}` : 'none', cursor: 'pointer' }} />
          ))}
        </div>
      </div>
      <div>
        <span style={lbl}>Show</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {SHOWS.map(s => (
            <label key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 28, fontSize: 13.5, color: t.text, cursor: 'pointer' }}>
              <input type="checkbox" checked={chart[s.key]} onChange={() => setChart({ [s.key]: !chart[s.key] })} style={{ width: 16, height: 16, accentColor: PICK }} />
              {s.label}
            </label>
          ))}
        </div>
      </div>
      {chart.showTitle && (
        <div>
          <label htmlFor={`ve-story-title-${idSuffix}`} style={lbl}>Title</label>
          <input id={`ve-story-title-${idSuffix}`} value={chart.title} maxLength={160} onChange={e => setChart({ title: e.target.value })} style={field} />
        </div>
      )}
      <div>
        <span style={lbl}>{canNote ? `Annotation on ${sel}` : 'Annotation'}</span>
        <input aria-label="Annotation" value={canNote && chart.note?.label === sel ? chart.note.text : ''} disabled={!canNote} maxLength={200}
          placeholder={sel ? `A short note on this ${one}` : `Click a ${one} first`}
          onChange={e => { if (canNote) setChart({ note: e.target.value ? { label: sel!, text: e.target.value } : null }); }}
          style={field} />
      </div>
    </div>
  );
}
