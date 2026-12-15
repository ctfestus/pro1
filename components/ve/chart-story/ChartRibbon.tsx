'use client';

import { useState } from 'react';
import type React from 'react';
import { CaretDown, Check, ListNumbers, PaintBucket, SortAscending, SortDescending } from '@phosphor-icons/react';
import { FIRST_SERIES, LAST_SERIES, STORY_COLORS, isFirstItem, showsTwo, type StoryChart, type StoryChartType, type StoryColor, type StoryInk } from '@/lib/chart-story';
import { PICK, markNoun, useCloseOutside, type StoryTheme } from './shared';

// The chart task's ribbon, after Excel's Insert tab: the chart types in a small grid (the ones with
// variants open a menu), the order, and the fill colour. White buttons on the soft panel; the
// picked one has a blue ring.

const svg = (body: React.ReactNode, size = 22) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>
);

// Small drawings of the chart types this ribbon offers (certification exams), not UI icons.
const GLYPHS: Partial<Record<StoryChartType, React.ReactNode>> = {
  column: <path d="M5 20V12M10 20V6M15 20V9M20 20V14" strokeWidth="3" />,
  bar: <path d="M4 5h12M4 10h16M4 15h9M4 20h6" strokeWidth="3" />,
  line: <path d="M3 17l5-6 4 3 4-7 5 4" />,
  area: <><path d="M3 19V15l5-6 4 3 4-6 5 4v9z" fill="currentColor" fillOpacity=".35" /><path d="M3 15l5-6 4 3 4-6 5 4" /></>,
  pie: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5V12l7.4 4.2" /></>,
  donut: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 3.5V8M19.4 16.2l-3.9-2.2" /></>,
  scatter: <><circle cx="6" cy="16" r="1.6" fill="currentColor" /><circle cx="10" cy="11" r="1.6" fill="currentColor" /><circle cx="14" cy="14" r="1.6" fill="currentColor" /><circle cx="17" cy="7" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /><path d="M3 3v18h18" strokeWidth="1.4" /></>,
};

/** Filled blocks for the menu pictures: x, y, w, h, light (the first series). */
type Block = [number, number, number, number, boolean?];
const CLUSTERED: Block[] = [[3, 10, 3, 10, true], [6.5, 6, 3, 14], [12.5, 12, 3, 8, true], [16, 8, 3, 12]];
const STACKED: Block[] = [[4, 13, 4, 7, true], [4, 7, 4, 6], [10, 11, 4, 9, true], [10, 4, 4, 7], [16, 15, 4, 5, true], [16, 10, 4, 5]];
const sideways = (b: Block[]): Block[] => b.map(([x, y, w, h, light]) => [24 - y - h, x, h, w, light]);
const blocks = (b: Block[]) => (
  <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
    {b.map(([x, y, w, h, light], i) => <rect key={i} x={x} y={y} width={w} height={h} fill="currentColor" fillOpacity={light ? 0.45 : 1} />)}
  </svg>
);
const PIE_PIC = (
  <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity=".45" /><path d="M12 12V3.5A8.5 8.5 0 0 1 20.5 12Z" fill="currentColor" />
  </svg>
);
const DONUT_PIC = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
    <circle cx="12" cy="12" r="7" strokeOpacity=".45" /><path d="M12 5A7 7 0 0 1 19 12" />
  </svg>
);

type Variant = { type: StoryChartType; stacked: boolean; label: string; pic: React.ReactNode };
const VARIANTS: Partial<Record<StoryChartType, Variant[]>> = {
  column: [
    { type: 'column', stacked: false, label: 'Clustered column', pic: blocks(CLUSTERED) },
    { type: 'column', stacked: true, label: 'Stacked column', pic: blocks(STACKED) },
  ],
  bar: [
    { type: 'bar', stacked: false, label: 'Clustered bar', pic: blocks(sideways(CLUSTERED)) },
    { type: 'bar', stacked: true, label: 'Stacked bar', pic: blocks(sideways(STACKED)) },
  ],
  pie: [
    { type: 'pie', stacked: false, label: 'Pie', pic: PIE_PIC },
    { type: 'donut', stacked: false, label: 'Donut', pic: DONUT_PIC },
  ],
};

/** The grid of type buttons, in two rows as in Excel. */
const TYPES: { key: StoryChartType; label: string }[] = [
  { key: 'column', label: 'Column chart' }, { key: 'line', label: 'Line chart' }, { key: 'pie', label: 'Pie or donut chart' },
  { key: 'bar', label: 'Bar chart' }, { key: 'area', label: 'Area chart' }, { key: 'scatter', label: 'Scatter chart' },
];

const SORTS: { value: StoryChart['sort']; label: string; icon: React.ReactNode }[] = [
  { value: 'data', label: 'As in file', icon: <ListNumbers size={15} weight="bold" aria-hidden /> },
  { value: 'desc', label: 'Largest first', icon: <SortDescending size={15} weight="bold" aria-hidden /> },
  { value: 'asc', label: 'Smallest first', icon: <SortAscending size={15} weight="bold" aria-hidden /> },
];

/** What Fill colours: one mark, a whole series (FIRST_SERIES or LAST_SERIES), or with nothing
 *  selected every mark of the last series. Shared by the ribbon and the chart task's pane. */
export function fillOf(chart: StoryChart, sel: string | null, labels: string[], series: string[], ink: StoryInk) {
  const firstName = series[chart.show[0]] ?? '', lastName = series[chart.show[chart.show.length - 1]] ?? '';
  const twoShown = showsTwo(chart);
  const item = sel && sel !== FIRST_SERIES && sel !== LAST_SERIES ? (isFirstItem(sel) ? sel.slice(FIRST_SERIES.length + 1) : sel) : null;
  const selColour: StoryColor | null = !sel ? null
    : sel === FIRST_SERIES ? chart.colors[FIRST_SERIES] ?? 'orange'
    : isFirstItem(sel) ? chart.colors[sel] ?? chart.colors[FIRST_SERIES] ?? 'orange'
    : sel === LAST_SERIES ? (labels.every(l => chart.colors[l] === chart.colors[labels[0]]) ? chart.colors[labels[0]] ?? 'blue' : null)
    : chart.colors[sel] ?? 'blue';
  const noun = markNoun(chart.type);
  const colourLabel = sel === FIRST_SERIES ? `Colour of ${firstName}`
    : item ? `Colour of ${item}${twoShown ? ` in ${isFirstItem(sel) ? firstName : lastName}` : ''}`
    : twoShown ? `Colour of ${lastName}` : `Colour of all ${noun}`;
  const colorsFor = (c: StoryColor) => {
    const colors = { ...chart.colors };
    if (sel === FIRST_SERIES) {
      // A colour for the whole series replaces the colours of its single marks.
      Object.keys(colors).forEach(k => { if (isFirstItem(k)) delete colors[k]; });
      colors[FIRST_SERIES] = c;
    } else if (item) colors[sel!] = c;
    else {
      // A colour for the whole series is also its line's colour, which stays when one mark is recoloured later.
      labels.forEach(l => { colors[l] = c; });
      colors[LAST_SERIES] = c;
    }
    return colors;
  };
  return { selColour, fillNow: ink.pal[selColour ?? 'blue'], noun, colourLabel, colorsFor };
}

export function ChartRibbon({ t, ink, chart, setChart, sel, labels, series, vertical = false }: {
  t: StoryTheme;
  ink: StoryInk;
  chart: StoryChart;
  setChart: (patch: Partial<StoryChart>) => void;
  sel: string | null;
  /** The labels on the chart, for "colour all". */
  labels: string[];
  series: string[];
  /** A panel beside the chart (certification exams): the groups stack, each with its name above. */
  vertical?: boolean;
}) {
  const [menu, setMenu] = useState<'column' | 'bar' | 'pie' | 'fill' | null>(null);
  const ref = useCloseOutside<HTMLDivElement>(!!menu, () => setMenu(null));
  // Clustered and stacked only differ when two series are on the chart.
  const two = chart.show.length > 1;
  const hasMenu = (k: StoryChartType) => k === 'pie' || ((k === 'column' || k === 'bar') && two);
  const isOn = (k: StoryChartType) => chart.type === k || (k === 'pie' && chart.type === 'donut');

  const btn = (on: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, height: 36, padding: '0 6px', border: 0, borderRadius: 8,
    background: t.surface, color: t.text, boxShadow: on ? `inset 0 0 0 2px ${PICK}` : 'none', cursor: 'pointer',
  });
  const group = (label: string, body: React.ReactNode) => (vertical ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: t.muted }}>{label}</span>
      {body}
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', gap: 4, padding: '0 14px' }}>
      {body}
      <span style={{ fontSize: 11.5, color: t.muted }}>{label}</span>
    </div>
  ));
  const divider = <div aria-hidden="true" style={vertical ? { height: 1, background: t.line } : { width: 1, alignSelf: 'stretch', margin: '2px 0 6px', background: t.line }} />;

  const { selColour, fillNow, noun, colourLabel, colorsFor } = fillOf(chart, sel, labels, series, ink);
  const pop: React.CSSProperties = { position: 'absolute', top: 'calc(100% + 4px)', zIndex: 30, padding: 6, borderRadius: 12, background: t.surface, boxShadow: '0 10px 28px rgba(0,0,0,.18)' };

  return (
    <div ref={ref} data-keep-sel style={vertical
      ? { position: 'relative', display: 'flex', flexDirection: 'column', gap: 14, padding: 16, borderRadius: 14, background: t.subtle }
      : { position: 'relative', display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', rowGap: 10, padding: '10px 0 6px', borderRadius: 14, background: t.subtle }}>
      <style>{`.ve-rb:hover{background:${t.isDark ? '#333333' : '#e9eef5'}!important}.ve-mi:hover{background:${t.subtle}!important}`}</style>
      {group('Charts', (
        <div role="group" aria-label="Chart type" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, ...(vertical ? { alignSelf: 'flex-start' } : {}) }}>
          {TYPES.map(o => {
            const on = isOn(o.key), menuKey = o.key as 'column' | 'bar' | 'pie';
            return hasMenu(o.key) ? (
              <button key={o.key} type="button" className="ve-rb" aria-label={o.label} aria-haspopup="menu" aria-expanded={menu === menuKey}
                onClick={() => setMenu(m => (m === menuKey ? null : menuKey))} style={btn(on)}>
                {svg(GLYPHS[o.key])}<CaretDown size={10} weight="bold" aria-hidden />
              </button>
            ) : (
              <button key={o.key} type="button" className="ve-rb" aria-label={o.label} aria-pressed={on}
                onClick={() => { setChart({ type: o.key }); setMenu(null); }} style={btn(on)}>
                {svg(GLYPHS[o.key])}
              </button>
            );
          })}
          {menu && menu !== 'fill' && (
            <div role="menu" style={{ ...pop, left: 0, width: 220 }}>
              {(VARIANTS[menu] ?? []).map(v => {
                const on = chart.type === v.type && (v.type === 'pie' || v.type === 'donut' || chart.stacked === v.stacked);
                return (
                  <button key={v.label} type="button" role="menuitemradio" aria-checked={on} className="ve-mi"
                    onClick={() => { setChart(v.type === 'pie' || v.type === 'donut' ? { type: v.type } : { type: v.type, stacked: v.stacked }); setMenu(null); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 42, padding: '0 10px', border: 0, borderRadius: 8, background: 'transparent', color: t.text, fontSize: 13.5, textAlign: 'left', cursor: 'pointer' }}>
                    <span style={{ display: 'flex', color: ink.pal.blue }}>{v.pic}</span>
                    <span style={{ flex: 1 }}>{v.label}</span>
                    {on && <Check size={16} weight="bold" color={PICK} aria-hidden />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
      {divider}
      {group('Order', (
        <div role="group" aria-label="Order" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {SORTS.map(o => (
            <button key={o.value} type="button" className="ve-rb" aria-pressed={chart.sort === o.value} onClick={() => { setChart({ sort: o.value }); setMenu(null); }}
              style={{ ...btn(chart.sort === o.value), justifyContent: 'flex-start', gap: 8, height: vertical ? 30 : 24, padding: '0 8px', borderRadius: 6, fontSize: 12.5 }}>
              {o.icon}{o.label}
            </button>
          ))}
        </div>
      ))}
      {divider}
      {group('Colour', (
        <div style={{ position: 'relative', ...(vertical ? { alignSelf: 'flex-start' } : {}) }}>
          <button type="button" className="ve-rb" aria-label="Fill colour" aria-haspopup="menu" aria-expanded={menu === 'fill'} onClick={() => setMenu(m => (m === 'fill' ? null : 'fill'))}
            style={{ ...btn(false), flexDirection: 'column', gap: 3, width: 64, height: 76 }}>
            <PaintBucket size={24} aria-hidden />
            <span style={{ width: 30, height: 5, borderRadius: 2, background: fillNow }} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 12 }}>Fill<CaretDown size={10} weight="bold" aria-hidden /></span>
          </button>
          {menu === 'fill' && (
            <div style={{ ...pop, left: 0, width: 220, padding: 12 }}>
              <p style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 600, color: t.muted }}>{colourLabel}</p>
              <div style={{ display: 'flex', gap: 6 }}>
                {STORY_COLORS.map(c => (
                  <button key={c.value} type="button" aria-label={c.label} aria-pressed={selColour === c.value}
                    onClick={() => setChart({ colors: colorsFor(c.value) })}
                    style={{ width: 30, height: 30, borderRadius: 8, border: 0, background: ink.pal[c.value], boxShadow: selColour === c.value ? `0 0 0 2px ${t.surface}, 0 0 0 4px ${PICK}` : 'none', cursor: 'pointer' }} />
                ))}
              </div>
              <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.45, color: t.muted }}>Click a {noun.slice(0, -1)} once to pick its series, twice to pick just that one.</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
