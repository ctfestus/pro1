// Charts in questions (compare chart cards, fix the chart, find on the chart): turns chart settings
// and data into marks and labels on a 320 x 220 grid, which components/Chart.tsx draws. Pure, so the axis maths is tested.
// Colours follow the data-viz rules: one series colour for bars and lines, the categorical order
// for pie and donut slices, text in text inks, 4px rounded data ends.

import type { ChartSpec, ChartRow, ChartType, CourseQuestion } from '@/lib/course-schema';

export const CHART_W = 320;
export const CHART_H = 220;
export const MAX_CHART_ROWS = 12;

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

/** The rows a card draws: its own copy when the question gives each card its own data. */
export function chartRows(q: Pick<CourseQuestion, 'compareChartData' | 'compareChartOwnData'>, chart?: ChartSpec): ChartRow[] {
  return (q.compareChartOwnData && chart?.data) ? chart.data : (q.compareChartData ?? []);
}

/** A value axis with round steps (1, 2, 2.5 or 5 times a power of ten): from zero, or from a
 *  round number just under three quarters of the smallest value. */
export function chartScale(values: number[], zero: boolean): { lo: number; hi: number; ticks: number[] } {
  const max = Math.max(1, ...values);
  const min = values.length ? Math.min(...values) : 0;
  const lo0 = zero ? 0 : Math.max(0, min * 0.75);
  const raw = (max - lo0) / 4 || 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  const lo = zero ? 0 : Math.floor(lo0 / step) * step;
  const hi = Math.max(lo + step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step / 2; i++) ticks.push(+(lo + i * step).toPrecision(12));
  return { lo, hi, ticks };
}

/** A shape on the grid. w and h are grid units, or a CSS length for hairlines. */
export interface ChartMark { x: number; y: number; w: number | string; h: number | string; bg: string; radius?: string; ring?: string; region?: string; hit?: boolean }
/** A label on the grid; `anchor` is where (x, y) sits on the text. */
export interface ChartText { x: number; y: number; s: string; anchor: 'center' | 'left' | 'right'; color: string; size: number; bold?: boolean; region?: string; /** Widest it may be, in grid units; longer text is cut. */ w?: number }

export interface ChartLayout {
  marks: ChartMark[];
  texts: ChartText[];
  line?: string;   // SVG path of the line, for line and area
  area?: string;   // SVG path of the filled area
  /** Where each region's tooltip points, and the value it shows. */
  tips: Record<string, { x: number; y: number; value: number }>;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** Slice colours follow the categorical order and never repeat: slices past the sixth are grey. */
const sliceInk = (ink: ChartInk, i: number) => ink.cat[i] ?? (ink.head === '#111111' ? '#9aa3af' : '#5b6472');
const tickLabel = (v: number) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toPrecision(6)}k` : String(v));

export function chartLayout(chart: ChartSpec, data: ChartRow[], ink: ChartInk, hover: string | null): ChartLayout {
  const marks: ChartMark[] = [];
  const texts: ChartText[] = [];
  const tips: ChartLayout['tips'] = {};
  let d = data.filter(r => r.label.trim()).map(r => ({ label: r.label.trim(), value: Number(r.value) || 0 }));
  if (chart.sorted) d = [...d].sort((a, b) => b.value - a.value);
  if (!d.length) return { marks, texts, tips };
  const labels = !!chart.labels;

  if (isRound(chart.type)) {
    const total = d.reduce((a, r) => a + Math.max(0, r.value), 0) || 1;
    let a = 0;
    const stops: string[] = [];
    d.forEach((r, i) => {
      const b = a + Math.max(0, r.value) / total * 360;
      const end = Math.max(a, b - 1.2);  // a thin card-coloured gap between slices
      const c = sliceInk(ink, i) + (hover && hover !== r.label ? '4d' : '');
      stops.push(`${c} ${a.toFixed(2)}deg ${end.toFixed(2)}deg`, `${ink.card} ${end.toFixed(2)}deg ${b.toFixed(2)}deg`);
      const mid = (a + b) / 2 * Math.PI / 180;
      tips[r.label] = { x: 102 + Math.sin(mid) * 60, y: 110 - Math.cos(mid) * 60, value: r.value };
      a = b;
    });
    marks.push({ x: 18, y: 26, w: 168, h: 168, bg: `conic-gradient(${stops.join(', ')})`, radius: '50%' });
    if (chart.type === 'donut') {
      marks.push({ x: 60, y: 68, w: 84, h: 84, bg: ink.card, radius: '50%' });
      texts.push({ x: 102, y: 106, s: fmt(d.reduce((s, r) => s + r.value, 0)), anchor: 'center', color: ink.head, size: 12, bold: true });
      texts.push({ x: 102, y: 121, s: 'total', anchor: 'center', color: ink.faint, size: 10 });
    }
    const gap = Math.min(28, 180 / d.length);
    d.forEach((r, i) => {
      const y = 110 - gap * (d.length - 1) / 2 + i * gap;
      marks.push({ x: 204, y: y - 5, w: 10, h: 10, bg: sliceInk(ink, i), radius: '3px', region: r.label });
      texts.push({ x: 220, y, s: r.label, anchor: 'left', color: ink.text, size: 11, region: r.label });
      if (labels) texts.push({ x: 316, y, s: fmt(r.value), anchor: 'right', color: ink.head, size: 11, bold: true, region: r.label });
    });
    return { marks, texts, tips };
  }

  const sc = chartScale(d.map(r => r.value), chart.zero !== false);
  const span = sc.hi - sc.lo || 1;

  if (chart.type === 'bar') {
    const x0 = 66, w0 = 206, top = 14, row = Math.min(32, 196 / d.length), bh = row * 0.7;
    d.forEach((r, i) => {
      const y = top + i * row;
      const w = Math.max(2, (r.value - sc.lo) / span * w0);
      marks.push({ x: x0, y, w, h: bh, bg: ink.series, radius: '0 4px 4px 0', region: r.label });
      texts.push({ x: x0 - 8, y: y + bh / 2, s: r.label, anchor: 'right', color: ink.text, size: 11, region: r.label });
      if (labels) texts.push({ x: x0 + w + 6, y: y + bh / 2, s: fmt(r.value), anchor: 'left', color: ink.head, size: 11, bold: true, region: r.label });
      tips[r.label] = { x: x0 + w / 2, y, value: r.value };
    });
    marks.push({ x: x0, y: top - 4, w: '1px', h: row * d.length + 4, bg: ink.axis });
    if (sc.lo) texts.push({ x: x0, y: top + row * d.length + 8, s: `Axis starts at ${fmt(sc.lo)}`, anchor: 'left', color: ink.faint, size: 10 });
    return { marks, texts, tips };
  }

  // column, line, area: a value axis on the left, categories along the bottom
  const x0 = 44, x1 = 312, y0 = 184, y1 = 14;
  const Y = (v: number) => y0 - (v - sc.lo) / span * (y0 - y1);
  for (const v of sc.ticks) {
    marks.push({ x: x0, y: Y(v), w: x1 - x0, h: '1px', bg: v === sc.lo ? ink.axis : ink.grid });
    texts.push({ x: x0 - 6, y: Y(v), s: tickLabel(v), anchor: 'right', color: ink.faint, size: 10 });
  }
  const step = (x1 - x0) / d.length;
  const cx = (i: number) => x0 + step * (i + 0.5);
  d.forEach((r, i) => texts.push({ x: cx(i), y: 202, s: r.label, anchor: 'center', color: ink.text, size: d.length > 6 ? 9.5 : 10.5, region: r.label, w: step - 3 }));

  if (chart.type === 'column') {
    const bw = step * 0.58;
    d.forEach((r, i) => {
      const top = Math.min(y0 - 1, Y(r.value));
      marks.push({ x: cx(i) - bw / 2, y: top, w: bw, h: y0 - top, bg: ink.series, radius: '4px 4px 0 0', region: r.label });
      if (labels) texts.push({ x: cx(i), y: top - 8, s: fmt(r.value), anchor: 'center', color: ink.head, size: 10, bold: true, region: r.label });
      tips[r.label] = { x: cx(i), y: top - (labels ? 14 : 2), value: r.value };
    });
    return { marks, texts, tips };
  }

  const pts = d.map((r, i) => [cx(i), Y(r.value)] as const);
  const line = 'M' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
  const area = chart.type === 'area'
    ? `${line} L${pts[pts.length - 1][0].toFixed(1)} ${y0} L${pts[0][0].toFixed(1)} ${y0} Z` : undefined;
  pts.forEach(([x, y], i) => {
    const r = d[i], hot = hover === r.label;
    if (hot) marks.push({ x, y: y1, w: '1px', h: y0 - y1, bg: ink.axis });
    marks.push({ x: x - step / 2, y: y1, w: step, h: y0 - y1, bg: 'transparent', region: r.label, hit: true });  // a wide hover target
    const s = hot ? 12 : 8;
    marks.push({ x: x - s / 2, y: y - s / 2, w: s, h: s, bg: ink.series, radius: '50%', ring: `0 0 0 2px ${ink.card}`, region: r.label });
    if (labels) texts.push({ x, y: y - 12, s: fmt(r.value), anchor: 'center', color: ink.head, size: 10, bold: true, region: r.label });
    tips[r.label] = { x, y: y - 6, value: r.value };
  });
  return { marks, texts, line, area, tips };
}

/** What a chart shows, read out for screen readers. */
export function chartSummary(chart: ChartSpec, data: ChartRow[], unit?: string, hideValues?: boolean): string {
  const name = CHART_TYPES.find(t => t.value === chart.type)?.label ?? 'Chart';
  let d = data.filter(r => r.label.trim());
  if (chart.sorted) d = [...d].sort((a, b) => b.value - a.value);
  const axis = !isRound(chart.type) && chart.zero === false ? ', axis not from zero' : '';
  if (hideValues) return `${name} chart${axis}: ${d.map(r => r.label).join(', ')}`;
  return `${name} chart${axis}: ${d.map(r => `${r.label} ${fmt(r.value)}${unit ? ` ${unit}` : ''}`).join(', ')}`;
}

/** Rows pasted from a spreadsheet: one per line, label then value, split by a tab (or the last
 *  comma when there is no tab). Lines without a number, like a header row, are skipped. */
export function parseChartRows(text: string): ChartRow[] {
  return text.split(/\r?\n/)
    .map(line => (line.includes('\t') ? line.split('\t') : line.split(/,(?=[^,]*$)/)))
    .filter(c => c.length >= 2 && c[0].trim() && /\d/.test(c[1]))
    .map(c => ({ label: c[0].trim(), value: Number(c[1].replace(/[^0-9.\-]/g, '')) || 0 }))
    .slice(0, MAX_CHART_ROWS);
}
