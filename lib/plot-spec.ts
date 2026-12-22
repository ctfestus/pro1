// What the course charts draw. The saved settings of a lesson chart, a chart question or a built
// chart become one PlotSpec, which components/charts/Plot.tsx draws. Pure and client-safe.

import type { ChartRow, ChartSpec, CourseQuestion } from '@/lib/course-schema';
import type { MakeoverSpec, VisualData } from '@/lib/chart-makeover';
import { axisLineOn, type LessonChartData } from '@/lib/lesson-chart';
import type { StoryDrawing } from '@/lib/story-makeover';
import { chartInk, isRound, rowValues, seriesCount } from '@/lib/chart';

export type PlotType = 'column' | 'bar' | 'line' | 'area' | 'waterfall' | 'funnel' | 'scatter' | 'pie' | 'donut' | 'treemap';

export interface PlotRow {
  l: string;
  v: number[];
  /** A scatter point's value across. */
  x?: number;
}

export interface PlotSpec {
  type: PlotType;
  rows: PlotRow[];
  /** Series names, when there are two or more. */
  names?: string[];
  unit?: string;
  sort?: 'desc' | 'asc' | 'data';
  /** Where the value axis starts; 'cut' starts it just under the smallest value. */
  min?: number | 'cut';
  labels?: boolean;
  grid?: boolean;
  /** The axis line. Off, bars are round at both ends. */
  base?: boolean;
  hideAxis?: boolean;
  stacked?: boolean;
  /** Highlighted items. */
  focus?: string[];
  colour: string;
  /** Series and slice colours, in order. */
  cat: string[];
  /** A colour per item. */
  multi?: boolean;
  notes?: { t: string; on: string }[];
  ref?: { v: number; t: string };
  /** Pie labels show a share instead of the value. */
  pieShare?: boolean;
  /** Colours of single items, the colour of everything not highlighted, and one series' mark. */
  fills?: Record<string, string>;
  rest?: string;
  cell?: (l: string, j: number) => string | undefined;
  fmt?: MakeoverSpec['fmt'];
  /** Values sit inside their bars. */
  inside?: boolean;
  axisTitles?: boolean;
  size?: MakeoverSpec['fontSize'];
  lineW?: MakeoverSpec['lineW'];
  markers?: boolean;
  /** Series named at the ends of their lines. Off when the legend is hidden or sits below. */
  ends?: boolean;
  catName?: string;
  vName?: string;
  xName?: string;
}

export const PLOT_NAMES: Record<PlotType | 'table', string> = {
  column: 'Column', bar: 'Bar', line: 'Line', area: 'Area', waterfall: 'Waterfall', funnel: 'Funnel', scatter: 'Scatter', pie: 'Pie', donut: 'Donut', treemap: 'Treemap', table: 'Table',
};

export const plotInk = (dark: boolean) => (dark
  ? { card: '#1E1F26', head: '#f8fafc', text: '#ACB8C5', faint: '#94A3B8', grid: 'rgba(255,255,255,.08)', axis: 'rgba(255,255,255,.28)', grey: '#4b515d' }
  : { card: '#ffffff', head: '#111111', text: '#444a53', faint: '#6b7280', grid: 'rgba(15,23,42,.07)', axis: 'rgba(15,23,42,.28)', grey: '#cdd2da' });

export const capital = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : '');

const MANY_SERIES: MakeoverSpec['type'][] = ['column', 'bar', 'line', 'area'];

/** Series and item colours of a lesson chart: its own colour first. */
const lessonColours = (own: string) => [own, ...['#3E93FF', '#f59e0b', '#f43f5e', '#0891b2', '#84a318', '#ee7fac', '#8a94a3', '#94713a', '#5f7f9d'].filter(c => c.toLowerCase() !== own.toLowerCase())];

interface MakeoverExtras extends Pick<PlotSpec, 'names' | 'unit' | 'catName' | 'vName' | 'xName' | 'colour' | 'cat' | 'stacked' | 'rest' | 'hideAxis' | 'base' | 'cell'> {
  also?: string[];
  moreNotes?: { note: string; on: string }[];
  pieLabel?: MakeoverSpec['pieLabel'];
}

function fromMakeover(s: MakeoverSpec, rows: PlotRow[], o: MakeoverExtras): PlotSpec {
  const many = (o.names?.length ?? 0) > 1 && MANY_SERIES.includes(s.type);
  const drawn = rows.map(r => ({ ...r, v: many ? r.v : [r.v[0] ?? 0] }));
  const average = drawn.reduce((a, r) => a + r.v[0], 0) / (drawn.length || 1);
  return {
    type: s.type as PlotType, rows: drawn, names: many ? o.names : undefined, unit: o.unit, catName: o.catName, vName: o.vName, xName: o.xName,
    colour: o.colour, cat: o.cat, stacked: o.stacked, cell: o.cell, sort: s.sort, min: s.axisMin, labels: s.labels, grid: s.grid, base: o.base ?? s.axisLine ?? (s.grid || s.type === 'scatter'), hideAxis: o.hideAxis,
    multi: s.colours === 'rainbow', focus: s.colours === 'focus' ? [s.focus, ...(o.also ?? [])].filter(Boolean) : [], fills: s.fills,
    rest: o.rest === 'light' ? `color-mix(in srgb, ${o.colour} 38%, var(--cx-card))` : o.rest || undefined,
    fmt: s.fmt, inside: s.labelPos === 'inside', axisTitles: s.axisTitles, size: s.fontSize, lineW: s.lineW, markers: s.markers,
    pieShare: (o.pieLabel ?? s.pieLabel) !== 'catVal', ends: s.legend && s.legendPos !== 'bottom',
    notes: [{ t: s.note, on: s.noteOn }, ...(o.moreNotes ?? []).map(n => ({ t: n.note, on: n.on }))].filter(n => n.t?.trim()),
    ref: s.refLine === 'none' ? undefined
      : { v: s.refLine === 'average' ? Math.round(average * 10) / 10 : s.refValue, t: s.refLabel || (s.refLine === 'average' ? 'Average' : 'Target') },
  };
}

/** One chart of a lesson's Chart block. `accent` is the course accent, used when the chart has no colour of its own. */
export function lessonPlot(d: LessonChartData, i: number, accent: string): PlotSpec {
  const p = d.charts[i], columns = d.table.columns, colour = p.spec.tint || accent;
  return fromMakeover(p.spec, d.table.rows.map(r => ({ l: r.label, v: r.values, x: r.values[1] ?? 0 })), {
    names: columns.map(c => c.name), unit: columns[0]?.unit, catName: d.table.cat, vName: columns[0]?.name, xName: p.spec.type === 'scatter' ? columns[1]?.name : undefined,
    colour, cat: lessonColours(colour), stacked: p.stacked, also: p.also, rest: p.rest, moreNotes: p.moreNotes, hideAxis: p.hideAxis, base: axisLineOn(p), pieLabel: p.pieLabel,
  });
}

/** A lesson chart's legend. Names at line ends, on slices and on tiles need none. */
export function lessonLegend(d: LessonChartData, i: number, plot: PlotSpec) {
  const s = d.charts[i].spec;
  if (!s.legend || s.type === 'pie' || s.type === 'donut' || s.type === 'table') return null;
  if (plot.ends && plot.names && (plot.type === 'line' || plot.type === 'area')) return null;
  return { names: plot.names ?? [d.table.columns[0]?.name ?? 'Value'], colours: plot.names ? plot.cat : [plot.colour], below: s.legendPos === 'bottom' };
}

/** A built chart (Build the chart), from the drawing the chart task makes of it. */
export function storyPlot(d: StoryDrawing, colours: string[], unit?: string, label?: string): PlotSpec {
  const cat = d.multi ? (Object.values(d.spec.seriesFills ?? {}) as string[]) : colours;
  return fromMakeover(d.spec, d.data.rows.map(r => ({ l: r.l, x: r.x, v: d.multi ? d.multi.vals[r.i] : [r.v] })), {
    names: d.multi?.names, unit, catName: label, vName: d.data.valueName, xName: d.data.xName, colour: d.spec.tint, cat, stacked: d.multi?.stacked, cell: d.markFill,
  });
}

/** One chart of a chart makeover. */
export function makeoverPlot(s: MakeoverSpec, data: VisualData, multi: { names: string[]; vals: number[][]; stacked: boolean } | undefined, dark: boolean): PlotSpec {
  const grey = plotInk(dark).grey, hue = (c: string | undefined, d: string) => (c === 'grey' ? grey : c || d), colour = hue(s.tint, '#3E93FF'), cat = lessonColours('#3E93FF');
  const fills = Object.fromEntries(Object.entries(s.fills ?? {}).map(([l, c]) => [l, hue(c, '#3E93FF')]));
  return fromMakeover({ ...s, fills }, data.rows.map(r => ({ l: r.l, x: r.x, v: multi ? multi.vals[r.i] : [r.v] })), {
    names: multi?.names, unit: data.unit, catName: data.cat, vName: data.valueName, xName: data.xName, colour, hideAxis: s.hideAxis, stacked: multi?.stacked,
    cat: multi ? multi.names.map((n, j) => hue(s.seriesFills?.[n], j ? cat[j] : colour)) : cat,
  });
}

/** The chart of a compare card, or of a fix or find question. */
export function questionPlot(chart: ChartSpec, rows: ChartRow[], q: Pick<CourseQuestion, 'chartSeries' | 'chartUnit' | 'compareChartUnit' | 'type'>, dark: boolean): PlotSpec {
  const n = seriesCount(q.chartSeries), round = isRound(chart.type), many = n > 1 && !round, ink = chartInk(dark, plotInk(dark).card);
  return {
    type: chart.type, rows: rows.filter(r => r.label.trim()).map(r => ({ l: r.label.trim(), v: many ? rowValues(r, n) : [r.value] })), names: many ? q.chartSeries : undefined,
    unit: q.type === 'compare' ? q.compareChartUnit : q.chartUnit, sort: chart.sorted ? 'desc' : 'data', min: chart.zero === false ? 'cut' : 0, labels: chart.labels,
    grid: chart.grid !== false && (chart.type !== 'bar' || many), base: chart.axisLine ?? chart.grid !== false, hideAxis: chart.type === 'bar' && chart.labels, stacked: chart.stacked, colour: ink.series, multi: round,
    cat: [...ink.cat, '#0891b2', '#84a318', '#94713a', '#5f7f9d', '#d96a5b', '#7fa7a0'],
  };
}
