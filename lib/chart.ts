// Charts in questions (compare chart cards, fix the chart, find on the chart): their data, colours
// and the text read out for screen readers. lib/plot-spec.ts turns them into the drawing. The layout
// types are the 320 x 220 grid lib/chart-story.ts lays its charts out on.

import type { ChartSpec, ChartRow, ChartType, CourseQuestion } from '@/lib/course-schema';

export const CHART_W = 320;
export const CHART_H = 220;
export const MAX_CHART_ROWS = 12;
export const MAX_CHART_SERIES = 4;

export const CHART_TYPES: { value: ChartType; label: string }[] = [
  { value: 'column', label: 'Column' }, { value: 'bar', label: 'Bar' }, { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' }, { value: 'pie', label: 'Pie' }, { value: 'donut', label: 'Donut' },
];

export const isRound = (type: ChartType) => type === 'pie' || type === 'donut';

export interface ChartInk {
  card: string; head: string; text: string; faint: string;
  series: string; areaFill: string; grid: string; axis: string; cat: string[];
}

export function chartInk(dark: boolean, card: string): ChartInk {
  return dark
    ? { card, head: '#f8fafc', text: '#ACB8C5', faint: '#94A3B8', series: '#338ced', areaFill: 'rgba(51,140,237,0.16)', grid: 'rgba(255,255,255,0.08)', axis: 'rgba(255,255,255,0.28)',
        cat: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'] }
    : { card, head: '#111111', text: '#333333', faint: '#767676', series: '#257de0', areaFill: 'rgba(37,125,224,0.14)', grid: 'rgba(0,0,0,0.08)', axis: 'rgba(0,0,0,0.3)',
        cat: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'] };
}

/** How many series a chart has: the question's series names when there are two or more, else one. */
export const seriesCount = (series?: string[]) => (series && series.length >= 2 ? series.length : 1);

/** A row's values, one per series. */
export function rowValues(r: ChartRow, n: number): number[] {
  if (n < 2) return [Number(r.value) || 0];
  return Array.from({ length: n }, (_, k) => Number(r.values?.[k] ?? (k === 0 ? r.value : 0)) || 0);
}

/** A row with series k set to v; `value` keeps mirroring the first series. */
export function withRowValue(r: ChartRow, n: number, k: number, v: number): ChartRow {
  if (n < 2) return { ...r, value: v };
  const values = rowValues(r, n).map((x, i) => (i === k ? v : x));
  return { ...r, value: values[0], values };
}

/** The rows with series `k` removed (or a new empty series added when k is n), from n series. */
export function reshapeSeries(rows: ChartRow[], n: number, k: number): ChartRow[] {
  return rows.map(r => {
    const vals = rowValues(r, n);
    const next = k >= n ? [...vals, 0] : vals.filter((_, i) => i !== k);
    if (next.length < 2) return { label: r.label, value: next[0] ?? 0 };
    return { label: r.label, value: next[0], values: next };
  });
}

/** The rows a card draws: its own copy when the question gives each card its own data. */
export function chartRows(q: Pick<CourseQuestion, 'compareChartData' | 'compareChartOwnData'>, chart?: ChartSpec): ChartRow[] {
  return (q.compareChartOwnData && chart?.data) ? chart.data : (q.compareChartData ?? []);
}

/** A shape on the grid. w and h are grid units, or a CSS length for hairlines. `hit` marks are
 *  invisible hover targets; `part` marks are one series of a category, outlined by the category's
 *  `box` instead of on their own. */
export interface ChartMark { x: number; y: number; w: number | string; h: number | string; bg: string; radius?: string; ring?: string; region?: string; hit?: boolean; part?: boolean; box?: boolean; /** (x, y) is the mark's centre, for fixed-size dots. */ center?: boolean }
/** A label on the grid; `anchor` is where (x, y) sits on the text. */
export interface ChartText { x: number; y: number; s: string; anchor: 'center' | 'left' | 'right'; color: string; size: number; bold?: boolean; region?: string; /** Widest it may be, in grid units; longer text is cut. */ w?: number }

/** A line or filled area in grid units, drawn as SVG: `stroke` for a line, `fill` for an area. */
export interface ChartPath { d: string; stroke?: string; fill?: string; /** A dashed reference line. */ dash?: boolean; /** Hover and click target, like a mark's (pie slices). */ region?: string }

/** A region's tooltip: where it points, and one row per series (with a name and colour when
 *  there are several), plus the total when the series are stacked. */
export interface ChartTip { x: number; y: number; /** Heading; the region when left out. */ title?: string; rows: { name?: string; color?: string; value: number }[]; total?: number }

export interface ChartLayout {
  marks: ChartMark[];
  texts: ChartText[];
  /** Lines and areas, areas first so lines sit on top. */
  paths: ChartPath[];
  /** Series names and colours, for two or more series. */
  legend?: { name: string; color: string }[];
  tips: Record<string, ChartTip>;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** What a chart shows, read out for screen readers. */
export function chartSummary(chart: ChartSpec, data: ChartRow[], unit?: string, hideValues?: boolean, series?: string[]): string {
  const name = CHART_TYPES.find(t => t.value === chart.type)?.label ?? 'Chart';
  const n = isRound(chart.type) ? 1 : seriesCount(series);
  let d = data.filter(r => r.label.trim()).map(r => ({ label: r.label, vals: rowValues(r, n) }));
  const total = (v: number[]) => v.reduce((a, x) => a + x, 0);
  if (chart.sorted) d = [...d].sort((a, b) => total(b.vals) - total(a.vals));
  const axis = !isRound(chart.type) && chart.zero === false ? ', axis not from zero' : '';
  const kind = n > 1 ? `, ${n} series${chart.stacked && chart.type !== 'line' ? ' stacked' : ''} (${series!.slice(0, n).join(', ')})` : '';
  const u = unit ? ` ${unit}` : '';
  if (hideValues) return `${name} chart${kind}${axis}: ${d.map(r => r.label).join(', ')}`;
  if (n > 1) return `${name} chart${kind}${axis}: ${d.map(r => `${r.label} ${r.vals.map((v, k) => `${series![k]} ${fmt(v)}${u}`).join(', ')}`).join('; ')}`;
  return `${name} chart${axis}: ${d.map(r => `${r.label} ${fmt(r.vals[0])}${u}`).join(', ')}`;
}

const toNumber = (c: string) => Number(c.replace(/[^0-9.\-]/g, '')) || 0;

/** A table pasted from a spreadsheet: one row per line, the label then one value per series, split
 *  by tabs (or, for two columns, the last comma). A first line without plain numbers is the header and
 *  names the series; other lines without a number are skipped. Three or more columns make 2-4
 *  series (`series` is then set); two make one. */
export function parseChartTable(text: string): { rows: ChartRow[]; series?: string[] } {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
    .map(line => (line.includes('\t') ? line.split('\t') : line.split(/,(?=[^,]*$)/)));
  const plain = (c: string) => /^\s*[-+]?[\d,]*\.?\d+\s*%?\s*$/.test(c);
  const head = lines[0] && !lines[0].slice(1).some(plain) ? lines[0] : null;
  const body = lines.filter(c => c !== head && c.length >= 2 && c[0].trim() && /\d/.test(c[1]));
  const n = Math.min(MAX_CHART_SERIES, Math.max(1, ...body.map(c => c.length - 1)));
  const rows = body.slice(0, MAX_CHART_ROWS).map(c => {
    const vals = Array.from({ length: n }, (_, k) => toNumber(c[k + 1] ?? ''));
    return n > 1 ? { label: c[0].trim(), value: vals[0], values: vals } : { label: c[0].trim(), value: vals[0] };
  });
  if (n < 2) return { rows };
  return { rows, series: Array.from({ length: n }, (_, k) => head?.[k + 1]?.trim() || `Series ${k + 1}`) };
}
