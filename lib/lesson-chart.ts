// The Chart lesson block: one chart, or two side by side, drawn from one table, to teach what a
// single formatting choice changes. Nothing is marked. Drawn by components/charts/LessonChartBlock.tsx.

import { FORMAT_DEFAULTS, MAX_SERIES, normalizeSpec, normalizeTable, type MakeoverSpec, type MakeoverTable } from '@/lib/chart-makeover';

/** stacked: with two or more series, columns and bars stack instead of standing side by side.
 *  rest: with Highlight one, the colour of the other items: '' grey, 'light' a pale highlight colour, or a hex.
 *  also: more highlighted items beside spec.focus. moreNotes: up to two more notes beside spec.note.
 *  hideAxis: the value axis is left out. axisLine: the axis line; left out it follows the gridlines (see axisLineOn). subtitle: the line under the title; left out it shows the unit, empty hides it.
 *  pieLabel: a pie or donut's labels name the category with its share or value, around the pie (left out: the share). */
export interface LessonChartPanel { caption: string; spec: MakeoverSpec; stacked: boolean; rest?: string; also?: string[]; moreNotes?: LessonChartNote[]; hideAxis?: boolean; axisLine?: boolean; subtitle?: string; pieLabel?: 'catPct' | 'catVal' }
export interface LessonChartNote { note: string; on: string }
export const MAX_NOTES = 3;
export interface LessonChartData {
  layout: 'one' | 'two';
  table: MakeoverTable;
  /** Always two: the second is kept while the block shows one chart, so switching back restores it. */
  charts: [LessonChartPanel, LessonChartPanel];
  /** One line under the charts: what learners should take from them. */
  takeaway: string;
  /** Set by dragging the chart's corner: its height in px, and with one chart its share of the width in %. */
  height?: number;
  width?: number;
}

export const CHART_HEIGHT = { one: 360, two: 340 } as const;
export const HEIGHT_RANGE = [200, 640] as const;
export const WIDTH_RANGE = [30, 100] as const;
export const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v)));

const CLEAN: MakeoverSpec = {
  ...FORMAT_DEFAULTS, type: 'column', sort: 'desc', axisMin: 0, colours: 'one', focus: '', legend: false, grid: true, labels: true,
  frame: false, background: false, title: 'Sales by region, Q3 2026',
};

/** What the block starts as: the axis lesson, ready to edit. */
export function starterLessonChart(): LessonChartData {
  return {
    layout: 'two',
    table: {
      id: 't0', name: 'Data', cat: 'Region', columns: [{ name: 'Sales', unit: 'GHS thousand' }],
      rows: [['Greater Accra', 62], ['Ashanti', 58], ['Western', 55], ['Eastern', 53], ['Central', 51]].map(([label, v]) => ({ label: label as string, values: [v as number] })),
    },
    charts: [
      { caption: 'Axis starts at 45', spec: { ...CLEAN, axisMin: 45 }, stacked: false },
      { caption: 'Axis starts at zero', spec: { ...CLEAN }, stacked: false },
    ],
    takeaway: 'With the axis cut at 45, Greater Accra looks almost three times as big as Central. From zero, the bars show the real gap: about a fifth.',
  };
}

/** The block with a new table: highlights, notes and item colours follow renamed items and leave removed ones;
 *  a second series turns the legend on. `patch` changes both charts' settings. */
export function withTable(base: LessonChartData, table: MakeoverTable, renamed = new Map<string, string>(), patch: Partial<MakeoverSpec> = {}): LessonChartData {
  const labels = new Set(table.rows.map(r => r.label));
  const fix = (l: string) => { const n = renamed.get(l) ?? l; return labels.has(n) ? n : ''; };
  const legend = table.columns.length > 1 && base.table.columns.length < 2;
  return { ...base, table, charts: base.charts.map(c => {
    const lit = [...new Set([c.spec.focus, ...(c.also ?? [])].map(fix).filter(Boolean))];
    return { ...c, also: lit.slice(1), moreNotes: c.moreNotes?.map(n => ({ ...n, on: fix(n.on) })),
      spec: { ...c.spec, ...patch, focus: lit[0] || table.rows[0].label, noteOn: fix(c.spec.noteOn), ...(legend ? { legend: true } : {}),
        fills: Object.fromEntries(Object.entries(c.spec.fills || {}).map(([l, f]) => [fix(l), f]).filter(([l]) => l)) } };
  }) as LessonChartData['charts'] };
}

/** Whether the axis line shows. Until the author sets it, it follows the gridlines; a scatter chart keeps its two. */
export const axisLineOn = (p: LessonChartPanel) => p.axisLine ?? (p.spec.grid || p.spec.type === 'scatter');

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function normalizeLessonChart(v: unknown): LessonChartData {
  if (!v || typeof v !== 'object') return starterLessonChart();
  const d = v as Record<string, unknown>;
  const charts = Array.isArray(d.charts) ? d.charts : [];
  const panel = (x: unknown): LessonChartPanel => {
    const p = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    // A lesson chart takes any colour: empty follows the course accent, otherwise a hex the author picked.
    const tint = (p.spec as { tint?: unknown } | undefined)?.tint;
    // Likewise a colour set on one item: grey or any hex (the makeover keeps only its own standard colours).
    const rawFills = (p.spec as { fills?: unknown } | undefined)?.fills;
    const fills = Object.fromEntries(Object.entries(rawFills && typeof rawFills === 'object' ? rawFills as Record<string, unknown> : {})
      .filter((e): e is [string, string] => !!e[0] && e[0].length <= 80 && typeof e[1] === 'string' && (e[1] === 'grey' || /^#[0-9a-f]{6}$/i.test(e[1]))).slice(0, 50));
    const spec = { ...normalizeSpec(p.spec), tint: typeof tint === 'string' && /^#[0-9a-f]{6}$/i.test(tint) ? tint : '', fills };
    const rest = typeof p.rest === 'string' && (p.rest === 'light' || /^#[0-9a-f]{6}$/i.test(p.rest)) ? p.rest : '';
    const also = Array.isArray(p.also) ? p.also.filter((l): l is string => typeof l === 'string' && !!l).map(l => l.slice(0, 80)).slice(0, 50) : [];
    const moreNotes = Array.isArray(p.moreNotes) ? p.moreNotes.slice(0, MAX_NOTES - 1).map(n => {
      const o = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>;
      return { note: str(o.note, 140), on: str(o.on, 80) };
    }) : [];
    return { caption: str(p.caption, 80), spec, stacked: p.stacked === true, ...(rest ? { rest } : {}), ...(also.length ? { also } : {}), ...(moreNotes.length ? { moreNotes } : {}), ...(p.hideAxis === true ? { hideAxis: true } : {}), ...(typeof p.axisLine === 'boolean' ? { axisLine: p.axisLine } : {}), ...(typeof p.subtitle === 'string' ? { subtitle: str(p.subtitle, 120) } : {}), ...(p.pieLabel === 'catPct' || p.pieLabel === 'catVal' ? { pieLabel: p.pieLabel } : {}) };
  };
  const first = panel(charts[0]);
  const table = normalizeTable(d.table, 0, MAX_SERIES);
  return {
    layout: d.layout === 'one' ? 'one' : 'two',
    table: table.columns.length ? table : starterLessonChart().table,
    charts: [first, charts[1] ? panel(charts[1]) : { ...first, caption: '' }],
    takeaway: str(d.takeaway, 240),
    ...(typeof d.height === 'number' && Number.isFinite(d.height) ? { height: clamp(d.height, HEIGHT_RANGE) } : {}),
    ...(typeof d.width === 'number' && Number.isFinite(d.width) ? { width: clamp(d.width, WIDTH_RANGE) } : {}),
  };
}

/** The block as plain text, for surfaces that only keep sanitized HTML. */
export function lessonChartText(d: LessonChartData): string {
  const t = d.table;
  const shown = d.layout === 'one' ? d.charts.slice(0, 1) : d.charts;
  return [
    ...shown.map(c => [c.caption, c.spec.title].filter(Boolean).join(': ')),
    [t.cat, ...t.columns.map(c => `${c.name}${c.unit ? ` (${c.unit})` : ''}`)].join('\t'),
    ...t.rows.map(r => [r.label, ...r.values].join('\t')),
    d.takeaway,
  ].filter(Boolean).join('\n');
}
