'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';
import { Table } from '@phosphor-icons/react';
import { FormatSections, swatchBtn, type Section } from '@/components/ve/makeover/FormatSections';
import { GalleryIcon, PaneTabIcon } from '@/components/ve/makeover/GalleryIcon';
import { PBFONT, btn, makeoverTheme, workspaceTheme } from '@/components/ve/makeover/shared';
import { MenuItem, SORTS, SortLabel, visualMenuStyles } from '@/components/ve/makeover/VisualMenu';
import { HEAD_ROOM, PAGE_PAD } from '@/lib/makeover-layout';
import { FIRST_SERIES, LAST_SERIES, STORY_COLORS, hasNoAxis, isFirstItem, isOneSeries, showsTwo, type StoryChart, type StoryChartType, type StoryColor, type StoryInk } from '@/lib/chart-story';
import { PICK, markNoun, useCloseOutside, type StoryTheme } from './shared';

// The chart task in a light take on Power BI: the chart on a report canvas, with a Visualizations
// pane beside it, and the chart types as Power BI's gallery icons. No window chrome, menus or Data pane.

type Kind = { type: StoryChartType; stacked: boolean; label: string; icon: string };
/** The chart types, in the order of Power BI's gallery. Columns and bars come clustered or stacked
 *  only with two series, where the two differ. */
export const kindsOf = (two: boolean): Kind[] => [
  ...(two ? [{ type: 'bar' as const, stacked: true, label: 'Stacked bar', icon: 'sbar' }, { type: 'column' as const, stacked: true, label: 'Stacked column', icon: 'scol' }] : []),
  { type: 'bar', stacked: false, label: two ? 'Clustered bar' : 'Bar', icon: 'bar' },
  { type: 'column', stacked: false, label: two ? 'Clustered column' : 'Column', icon: 'column' },
  { type: 'line', stacked: false, label: 'Line', icon: 'line' },
  { type: 'area', stacked: false, label: 'Area', icon: 'area' },
  { type: 'waterfall', stacked: false, label: 'Waterfall', icon: 'waterfall' },
  { type: 'funnel', stacked: false, label: 'Funnel', icon: 'funnel' },
  { type: 'scatter', stacked: false, label: 'Scatter', icon: 'scatter' },
  { type: 'pie', stacked: false, label: 'Pie', icon: 'pie' },
  { type: 'donut', stacked: false, label: 'Donut', icon: 'donut' },
  { type: 'treemap', stacked: false, label: 'Treemap', icon: 'treemap' },
];

/** The report canvas as the chart makeover draws it: all white in light mode, the parts told apart
 *  by soft shadows; the page a step lighter than the canvas in dark. */
export const reportLook = (dark: boolean) => {
  const P = workspaceTheme(dark);
  return { canvas: dark ? P.canvas : '#FFFFFF', page: P.page, pageShadow: dark ? '0 2px 6px rgba(0,0,0,0.5)' : '0 0 28px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.05)' };
};

/** The Visualize menu's colour: a step up from the sheet in dark, where a shadow does not show. */
export const menuBg = (t: StoryTheme) => (t.isDark ? t.subtle : t.surface);

/** The chart elements, as switches in the Format pane. */
const ELEMENTS: { key: 'showTitle' | 'labels' | 'grid' | 'legend' | 'frame' | 'background'; label: string }[] = [
  { key: 'showTitle', label: 'Chart title' }, { key: 'labels', label: 'Data labels' }, { key: 'grid', label: 'Gridlines' },
  { key: 'legend', label: 'Legend' }, { key: 'frame', label: 'Border' }, { key: 'background', label: 'Background' },
];

/** The series a learner can tick on or off, and what ticking each gives. A pie (and the other one-series
 *  charts) shows the last shown, so ticking one swaps it in; the other charts show up to two. */
function seriesChoices(chart: StoryChart, series: string[]) {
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

/** What Fill colours: one mark, a whole series (FIRST_SERIES or LAST_SERIES), or with nothing
 *  selected every mark of the last series. Used by the pane's Colours section. */
function fillOf(chart: StoryChart, sel: string | null, labels: string[], series: string[], ink: StoryInk) {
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

/** The pane's width beside the canvas, and the least room the canvas needs to keep it there. */
const PANE_W = 236, CANVAS_MIN = 440;

const PB_HOVER = '.ve-pb:hover:not([aria-pressed="true"]){background-color:rgba(127,127,127,.12)!important}';


/** The two steps of building a chart, Data then Design, as numbered pills joined by a dashed line. */
export function StepTabs({ t, step, setStep, label }: { t: StoryTheme; step: 'data' | 'design'; setStep: (s: 'data' | 'design') => void; label: string }) {
  const pill = (k: 'data' | 'design', n: number, name: string) => (
    <button type="button" role="tab" aria-selected={step === k} onClick={() => setStep(k)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px 0 6px', borderRadius: 99, border: 0, background: step === k ? t.subtle : 'transparent', color: step === k ? t.text : t.muted, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
      <span style={{ width: 22, height: 22, borderRadius: '50%', background: step === k ? PICK : t.subtle, color: step === k ? '#ffffff' : t.muted, fontSize: 12, lineHeight: '22px', textAlign: 'center' }}>{n}</span>{name}
    </button>
  );
  return (
    <div role="tablist" aria-label={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {pill('data', 1, 'Data')}
      <span aria-hidden="true" style={{ width: 28, borderTop: `2px dashed ${t.line}` }} />
      {pill('design', 2, 'Design')}
    </div>
  );
}

/** The sheet as Power BI's data window, on the report canvas. */
export function DataCard({ t, title, children }: { t: StoryTheme; title: string; children: React.ReactNode }) {
  const P = workspaceTheme(t.isDark), look = reportLook(t.isDark);
  return (
    <div style={{ padding: 18, borderRadius: 8, background: look.canvas, ...(t.isDark ? {} : { boxShadow: '0 8px 32px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)' }) }}>
      <div style={{ maxWidth: 600, margin: '0 auto', boxSizing: 'border-box', padding: '18px 20px 20px', borderRadius: 6, background: t.surface, boxShadow: look.pageShadow }}>
        <p style={{ margin: '0 0 12px', fontFamily: PBFONT, fontSize: 18, fontWeight: 600, color: P.text }}>{title}</p>
        {children}
      </div>
    </div>
  );
}

/** The report canvas and, while building, the Visualizations pane beside it. */
export function ReportFrame({ t, ink, chart, setChart, sel, labels, series, building, onData, dataLabel = 'Edit data', titleHint, children }: {
  t: StoryTheme;
  ink: StoryInk;
  chart: StoryChart;
  setChart: (patch: Partial<StoryChart>) => void;
  sel: string | null;
  labels: string[];
  series: string[];
  /** False once the chart is sent: the canvas stays, the pane goes. */
  building: boolean;
  /** Back to the sheet: to edit the numbers, or (dataLabel View data) to read them. */
  onData?: () => void;
  dataLabel?: string;
  /** The title is picked elsewhere (an exam's title choices): Chart title keeps its switch and shows this instead of a text field. */
  titleHint?: string;
  /** The chart. */
  children: React.ReactNode;
}) {
  const P = workspaceTheme(t.isDark);
  const { canvas, page, pageShadow } = reportLook(t.isDark);
  const two = chart.show.length > 1;
  const { selColour, noun, colourLabel, colorsFor } = fillOf(chart, sel, labels, series, ink);
  const [tab, setTab] = useState<'build' | 'format'>('build');
  const T = makeoverTheme(t.isDark);
  const { menuBox, headBtn } = visualMenuStyles(T, t.isDark);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useCloseOutside<HTMLDivElement>(sortOpen, () => setSortOpen(false));
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Kept as typed, so "0." on the way to "0.5" is not rewritten to "0".
  const [axisText, setAxisText] = useState(String(chart.axisMin));
  const one = noun.slice(0, -1);
  // A note sits by one label, so it needs one mark picked (of either series).
  const noteLabel = !sel || sel === FIRST_SERIES || sel === LAST_SERIES ? null : isFirstItem(sel) ? sel.slice(FIRST_SERIES.length + 1) : sel;
  const { choices, hint: seriesHint } = seriesChoices(chart, series);
  // Too narrow for the chart and the pane side by side (as when the task's side panel is open): the pane goes above the canvas, in view.
  const frameRef = useRef<HTMLDivElement>(null);
  // Unknown until measured; the chart waits for it, so it is drawn at its real width.
  const [stacked, setStacked] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const fit = () => setStacked(el.clientWidth < CANVAS_MIN + PANE_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Build visual: the series and the data; the chart types sit above them as in Power BI, and Sort is on the visual.
  const build: Section[] = [
    ...(series.length > 1 ? [{ key: 'series', title: 'Series', hint: seriesHint || undefined, body: (
      <div role="group" aria-label="Series on the chart" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {choices.map(c => (
          <label key={c.k} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 28, fontSize: 13, color: P.text, cursor: c.disabled ? 'default' : 'pointer', opacity: c.disabled ? 0.45 : 1 }}>
            <input type="checkbox" checked={c.on} disabled={c.disabled} onChange={() => setChart({ show: c.show })} style={{ width: 15, height: 15, margin: 0, accentColor: P.accLine }} />{c.name}
          </label>
        ))}
      </div>
    ) }] : []),
    ...(onData ? [{ key: 'data', title: 'Data', body: (
      <button type="button" className="ve-pb" onClick={onData}
        style={{ ...btn, alignSelf: 'flex-start', gap: 8, height: 30, padding: '0 10px', borderRadius: 4, border: `1px solid ${P.wellBorder}`, background: 'transparent', color: P.text, fontSize: 12.5, fontWeight: 400 }}>
        <Table size={16} aria-hidden /> {dataLabel}
      </button>
    ) }] : []),
  ];
  // Format visual: the chart elements as switches, then the axis, colours and annotation.
  const format: Section[] = [
    ...ELEMENTS.map(e => ({ key: e.key, title: e.label, sw: chart[e.key], swGo: () => setChart({ [e.key]: !chart[e.key] }),
      ...(e.key !== 'showTitle' ? {} : titleHint ? { body: <p style={{ margin: 0, fontSize: 12.5, lineHeight: '17px', color: P.sub }}>{titleHint}</p> }
        : { text: ['Title text', chart.title, (v: string) => setChart({ title: v.slice(0, 160) }), 'No title'] as [string, string, (v: string) => void, string] }) })),
    ...(hasNoAxis(chart.type) ? [] : [{ key: 'axis', title: 'Value axis', text: ['Starts at', axisText, (v: string) => { setAxisText(v); const x = Number(v); setChart({ axisMin: Number.isFinite(x) && x > 0 ? x : 0 }); }] as [string, string, (v: string) => void] }]),
    { key: 'colours', title: 'Colours', hint: `Click a ${one} once to pick its series, twice to pick just that one.`, body: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, fontWeight: 600, color: P.sub }}>{colourLabel}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {STORY_COLORS.map(c => (
            <button key={c.value} type="button" aria-label={c.label} aria-pressed={selColour === c.value} title={c.label} onClick={() => setChart({ colors: colorsFor(c.value) })}
              style={swatchBtn(ink.pal[c.value], selColour === c.value, P.pane)} />
          ))}
        </div>
      </div>
    ) },
    { key: 'note', title: 'Annotation',
      ...(noteLabel ? { text: [`Note on ${noteLabel}`, chart.note?.label === sel ? chart.note.text : '', (v: string) => setChart({ note: v ? { label: sel!, text: v.slice(0, 200) } : null }), `A short note on this ${one}`] as [string, string, (v: string) => void, string] }
        : { body: <p style={{ margin: 0, fontSize: 12.5, lineHeight: '17px', color: P.sub }}>Click a {one} twice to pick it, then type the note here.</p> }) },
  ];

  return (
    <div ref={frameRef} style={{ display: 'flex', flexDirection: stacked ? 'column-reverse' : 'row', borderRadius: 8, overflow: 'hidden', fontFamily: PBFONT, color: P.text, background: P.pane,
      ...(t.isDark ? { boxShadow: `inset 0 0 0 1px ${P.line}` } : { boxShadow: '0 8px 32px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)' }) }}>
      <style>{PB_HOVER}</style>
      <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', background: canvas }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 12 }}>
          {/* The page's padding, as the chart makeover's, plus room above the visual for its header, so Sort clears the page edge. */}
          <div style={{ flex: 1, padding: `${PAGE_PAD + HEAD_ROOM}px ${PAGE_PAD}px ${PAGE_PAD}px`, background: page, boxShadow: pageShadow }}>
            {/* The visual: a card on the page, selected while the learner builds it. */}
            <div data-keep-sel style={{ position: 'relative', padding: 10, borderRadius: 6, background: T.card,
              boxShadow: building ? `0 0 18px rgba(0,0,0,${t.isDark ? 0.55 : 0.16})` : 'none' }}>
              {/* Sort sits on top of the visual, above its top edge; a treemap orders its tiles itself. */}
              {building && chart.type !== 'treemap' && (
                <div ref={sortRef} style={{ position: 'absolute', top: -HEAD_ROOM, right: 0, zIndex: 7, display: 'flex', gap: 4, fontFamily: PBFONT }}>
                  <button type="button" onClick={() => setSortOpen(o => !o)} aria-haspopup="menu" aria-expanded={sortOpen}
                    style={{ ...headBtn, gap: 6, padding: '0 10px', fontSize: 13, fontWeight: 600 }}>
                    <SortLabel sort={chart.sort} />
                  </button>
                  {sortOpen && (
                    <div role="menu" aria-label="Sort" style={{ ...menuBox, top: HEAD_ROOM - 2, right: 0 }}>
                      <span style={{ padding: '6px 10px 2px', fontSize: 12, fontWeight: 600, color: T.faint }}>Sort by value</span>
                      {SORTS.map(([v, l]) => <MenuItem key={v} label={l} on={chart.sort === v} go={() => { setChart({ sort: v }); setSortOpen(false); }} T={T} dark={t.isDark} />)}
                    </div>
                  )}
                </div>
              )}
              {stacked !== null && children}
            </div>
          </div>
        </div>
        {/* The page tabs under the canvas, as in a report. */}
        <div aria-hidden="true" style={{ display: 'flex', alignItems: 'stretch', gap: 2, height: 30, padding: '0 16px', background: P.pane, fontSize: 12,
          ...(t.isDark ? { borderTop: `1px solid ${P.line}` } : { boxShadow: '0 -6px 10px -8px rgba(0,0,0,0.16)', position: 'relative', zIndex: 1 }) }}>
          <span style={{ display: 'flex', alignItems: 'center', padding: '0 14px', background: P.page, fontWeight: 600, boxShadow: `inset 0 -2px 0 ${P.acc}` }}>Page 1</span>
          <span style={{ display: 'flex', alignItems: 'center', padding: '0 10px', color: P.sub, opacity: 0.6 }}>+</span>
        </div>
      </div>
      {building && (
        <div data-keep-sel style={{ flex: stacked ? 'none' : `0 0 ${PANE_W}px`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px 8px', background: P.pane,
          ...(t.isDark ? { [stacked ? 'borderBottom' : 'borderLeft']: `1px solid ${P.line}` }
            : { boxShadow: stacked ? '0 6px 12px -8px rgba(0,0,0,0.18)' : '-6px 0 12px -8px rgba(0,0,0,0.18)', position: 'relative', zIndex: 1 }) }}>
          {/* Above the canvas the tabs sit beside the heading, so the pane stays short. */}
          <div style={stacked ? { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, borderBottom: `1px solid ${P.line}` } : { display: 'contents' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: stacked ? 10 : 0 }}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>Visualizations</div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{tab === 'format' ? 'Format visual' : 'Build visual'}</div>
          </div>
          <div role="tablist" aria-label="Visual pane" style={{ display: 'flex', gap: 8, ...(stacked ? {} : { borderBottom: `1px solid ${P.line}` }) }}>
            {([['build', 'Build visual'], ['format', 'Format visual']] as const).map(([id, label]) => {
              const on = tab === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={on} aria-label={label} title={label} onClick={() => setTab(id)}
                  style={{ ...btn, width: 48, height: 40, padding: 0, borderRadius: 0, color: P.text, background: 'transparent', borderBottom: `2px solid ${on ? P.acc : 'transparent'}`, opacity: on ? 1 : 0.7 }}>
                  <PaneTabIcon tab={id} gap={P.pane} size={26} />
                </button>
              );
            })}
          </div>
          </div>
          {tab === 'build' ? (
            <>
              <div role="group" aria-label="Chart type" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 36px)', gap: 2, paddingBottom: 10, borderBottom: `1px solid ${P.line}` }}>
                {kindsOf(two).map(k => {
                  const on = chart.type === k.type && (k.type !== 'bar' && k.type !== 'column' ? true : !two || !!chart.stacked === k.stacked);
                  return (
                    <button key={k.label} type="button" className="ve-pb" aria-pressed={on} aria-label={k.label} title={k.label}
                      onClick={() => setChart(k.type === 'bar' || k.type === 'column' ? { type: k.type, stacked: k.stacked } : { type: k.type })}
                      style={{ ...btn, width: 36, height: 32, padding: 0, borderRadius: 2, background: 'transparent', color: P.text,
                        border: `1.5px solid ${on ? (t.isDark ? '#f8fafc' : '#000000') : 'transparent'}`, transition: 'background-color .15s ease' }}>
                      <GalleryIcon type={k.icon} gap={P.pane} size={28} />
                    </button>
                  );
                })}
              </div>
              <FormatSections sections={build} dark={t.isDark} isOpen={k => open[k] ?? true} toggle={k => setOpen(o => ({ ...o, [k]: !(o[k] ?? true) }))} />
            </>
          ) : <FormatSections sections={format} dark={t.isDark} isOpen={k => !!open[k]} toggle={k => setOpen(o => ({ ...o, [k]: !o[k] }))} columns={stacked ? 2 : 1} />}
        </div>
      )}
    </div>
  );
}

/** The chart types as a menu of gallery tiles, for learners who have just entered their numbers:
 *  a pick sets the type and takes them to the design step. Names only, so the menu does not hint
 *  which chart fits the question. */
export function ChartTypeMenu({ t, two, onPick }: {
  t: StoryTheme;
  /** Two series on the chart: columns and bars come clustered or stacked. */
  two: boolean;
  onPick: (type: StoryChartType, stacked: boolean) => void;
}) {
  const P = workspaceTheme(t.isDark);
  return (
    <div role="menu" aria-label="Chart type" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 4, fontFamily: PBFONT }}>
      <style>{PB_HOVER}</style>
      {kindsOf(two).map(k => (
        <button key={k.label} type="button" role="menuitem" className="ve-pb" onClick={() => onPick(k.type, k.stacked)}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, height: 84, padding: '0 6px', border: 0, borderRadius: 4, background: 'transparent', color: P.text, fontSize: 12, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer' }}>
          <GalleryIcon type={k.icon} gap={menuBg(t)} size={36} />{k.label}
        </button>
      ))}
    </div>
  );
}
