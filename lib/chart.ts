// Charts in questions (compare chart cards, fix the chart, find on the chart): turns chart settings
// and data into marks and labels on a 320 x 220 grid, which components/Chart.tsx draws. Pure, so the axis maths is tested.
// Colours follow the data-viz rules: one series colour for bars and lines, the categorical order
// for pie and donut slices and for 2-4 series (grouped or stacked), text in text inks, 4px rounded
// data ends. With several series, hover, pick and outlines work per category, and the tooltip
// lists every series.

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
/** Slice colours follow the categorical order and never repeat: slices past the sixth are grey. */
const sliceInk = (ink: ChartInk, i: number) => ink.cat[i] ?? (ink.head === '#111111' ? '#9aa3af' : '#5b6472');
const tickLabel = (v: number) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toPrecision(6)}k` : String(v));

export function chartLayout(chart: ChartSpec, data: ChartRow[], ink: ChartInk, hover: string | null, series?: string[]): ChartLayout {
  if (seriesCount(series) > 1 && !isRound(chart.type)) return multiLayout(chart, data, ink, hover, series!);
  const marks: ChartMark[] = [];
  const texts: ChartText[] = [];
  const paths: ChartPath[] = [];
  const tips: ChartLayout['tips'] = {};
  let d = data.filter(r => r.label.trim()).map(r => ({ label: r.label.trim(), value: Number(r.value) || 0 }));
  if (chart.sorted) d = [...d].sort((a, b) => b.value - a.value);
  if (!d.length) return { marks, texts, paths, tips };
  const labels = !!chart.labels;
  // Gridlines off takes the axis line with them, and bars are then rounded at both ends.
  const grid = chart.grid !== false;

  if (isRound(chart.type)) {
    // One SVG wedge per slice, clockwise from 12 o'clock, outlined in the card colour so every
    // divider is a straight line of the same width (a gap cut by angle tapers to the centre).
    const total = d.reduce((a, r) => a + Math.max(0, r.value), 0) || 1, R = 84, cx = 102, cy = 110;
    const P = (deg: number) => { const t = deg * Math.PI / 180; return `${(cx + R * Math.sin(t)).toFixed(2)} ${(cy - R * Math.cos(t)).toFixed(2)}`; };
    const arc = `A ${R} ${R} 0`;
    let a = 0;
    d.forEach((r, i) => {
      const b = a + Math.max(0, r.value) / total * 360;
      const whole = b - a >= 359.99;
      const wedge = whole ? `M ${P(0)} ${arc} 1 1 ${P(180)} ${arc} 1 1 ${P(360)} Z`
        : b > a ? `M ${cx} ${cy} L ${P(a)} ${arc} ${b - a > 180 ? 1 : 0} 1 ${P(b)} Z` : '';
      if (wedge) paths.push({ d: wedge, fill: sliceInk(ink, i), stroke: whole ? undefined : ink.card, region: r.label });
      const mid = (a + b) / 2 * Math.PI / 180;
      tips[r.label] = { x: cx + Math.sin(mid) * 60, y: cy - Math.cos(mid) * 60, rows: [{ value: r.value }] };
      a = b;
    });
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
    return { marks, texts, paths, tips };
  }

  const sc = chartScale(d.map(r => r.value), chart.zero !== false);
  const span = sc.hi - sc.lo || 1;

  if (chart.type === 'bar') {
    const x0 = 66, w0 = 206, top = 14, row = Math.min(32, 196 / d.length), bh = row * 0.7;
    d.forEach((r, i) => {
      const y = top + i * row;
      const w = Math.max(2, (r.value - sc.lo) / span * w0);
      marks.push({ x: x0, y, w, h: bh, bg: ink.series, radius: grid ? '0 4px 4px 0' : '4px', region: r.label });
      texts.push({ x: x0 - 8, y: y + bh / 2, s: r.label, anchor: 'right', color: ink.text, size: 11, region: r.label });
      if (labels) texts.push({ x: x0 + w + 6, y: y + bh / 2, s: fmt(r.value), anchor: 'left', color: ink.head, size: 11, bold: true, region: r.label });
      tips[r.label] = { x: x0 + w / 2, y, rows: [{ value: r.value }] };
    });
    if (grid) marks.push({ x: x0, y: top - 4, w: '1px', h: row * d.length + 4, bg: ink.axis });
    if (sc.lo) texts.push({ x: x0, y: top + row * d.length + 8, s: `Axis starts at ${fmt(sc.lo)}`, anchor: 'left', color: ink.faint, size: 10 });
    return { marks, texts, paths, tips };
  }

  // column, line, area: a value axis on the left, categories along the bottom
  const x0 = 44, x1 = 312, y0 = 184, y1 = 14;
  const Y = (v: number) => y0 - (v - sc.lo) / span * (y0 - y1);
  for (const v of sc.ticks) {
    if (grid) marks.push({ x: x0, y: Y(v), w: x1 - x0, h: '1px', bg: v === sc.lo ? ink.axis : ink.grid });
    texts.push({ x: x0 - 6, y: Y(v), s: tickLabel(v), anchor: 'right', color: ink.faint, size: 10 });
  }
  const step = (x1 - x0) / d.length;
  const cx = (i: number) => x0 + step * (i + 0.5);
  d.forEach((r, i) => texts.push({ x: cx(i), y: 202, s: r.label, anchor: 'center', color: ink.text, size: d.length > 6 ? 9.5 : 10.5, region: r.label, w: step - 3 }));

  if (chart.type === 'column') {
    const bw = step * 0.58;
    d.forEach((r, i) => {
      const top = Math.min(y0 - 1, Y(r.value));
      marks.push({ x: cx(i) - bw / 2, y: top, w: bw, h: y0 - top, bg: ink.series, radius: grid ? '4px 4px 0 0' : '4px', region: r.label });
      if (labels) texts.push({ x: cx(i), y: top - 8, s: fmt(r.value), anchor: 'center', color: ink.head, size: 10, bold: true, region: r.label });
      tips[r.label] = { x: cx(i), y: top - (labels ? 14 : 2), rows: [{ value: r.value }] };
    });
    return { marks, texts, paths, tips };
  }

  const pts = d.map((r, i) => [cx(i), Y(r.value)] as const);
  const line = 'M' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
  if (chart.type === 'area') paths.push({ d: `${line} L${pts[pts.length - 1][0].toFixed(1)} ${y0} L${pts[0][0].toFixed(1)} ${y0} Z`, fill: ink.areaFill });
  paths.push({ d: line, stroke: ink.series });
  pts.forEach(([x, y], i) => {
    const r = d[i], hot = hover === r.label;
    if (hot) marks.push({ x, y: y1, w: '1px', h: y0 - y1, bg: ink.axis });
    marks.push({ x: x - step / 2, y: y1, w: step, h: y0 - y1, bg: 'transparent', region: r.label, hit: true });  // a wide hover target
    const s = hot ? 12 : 8;
    marks.push({ x: x - s / 2, y: y - s / 2, w: s, h: s, bg: ink.series, radius: '50%', ring: `0 0 0 2px ${ink.card}`, region: r.label });
    if (labels) texts.push({ x, y: y - 12, s: fmt(r.value), anchor: 'center', color: ink.head, size: 10, bold: true, region: r.label });
    tips[r.label] = { x, y: y - 6, rows: [{ value: r.value }] };
  });
  return { marks, texts, paths, tips };
}

const path = (pts: (readonly [number, number])[]) => pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');

/** Two to four series: grouped or stacked columns and bars, one line per series, or areas
 *  (stacked areas build on the series below; lines never stack). Categories sort by their total. */
function multiLayout(chart: ChartSpec, data: ChartRow[], ink: ChartInk, hover: string | null, series: string[]): ChartLayout {
  const marks: ChartMark[] = [];
  const texts: ChartText[] = [];
  const paths: ChartPath[] = [];
  const tips: ChartLayout['tips'] = {};
  const n = Math.min(series.length, MAX_CHART_SERIES);
  const ser = series.slice(0, n).map((name, k) => ({ name: name.trim() || `Series ${k + 1}`, color: sliceInk(ink, k) }));
  const legend = ser.map(s => ({ name: s.name, color: s.color }));
  let d = data.filter(r => r.label.trim()).map(r => {
    const vals = rowValues(r, n).map(v => Math.max(0, v));
    return { label: r.label.trim(), vals, total: vals.reduce((a, v) => a + v, 0) };
  });
  if (chart.sorted) d = [...d].sort((a, b) => b.total - a.total);
  if (!d.length) return { marks, texts, paths, tips };
  const labels = !!chart.labels;
  const stacked = !!chart.stacked && chart.type !== 'line';
  const grid = chart.grid !== false;
  // Bar corners, round (r) or square: the outer end always, the base end only with no axis line to sit on.
  const ends = (r: number, base: boolean, outer: boolean, across: boolean) => {
    const o = outer ? r : 0, b = base && !grid ? r : 0;
    return across ? `${b}px ${o}px ${o}px ${b}px` : `${o}px ${o}px ${b}px ${b}px`;
  };
  const sc = chartScale(stacked ? d.map(r => r.total) : d.flatMap(r => r.vals), chart.zero !== false);
  const frac = (v: number) => Math.max(0, Math.min(1, (v - sc.lo) / (sc.hi - sc.lo || 1)));
  const tip = (r: (typeof d)[number], x: number, y: number) => {
    tips[r.label] = { x, y, rows: ser.map((s, k) => ({ name: s.name, color: s.color, value: r.vals[k] })), ...(stacked ? { total: r.total } : {}) };
  };
  const box = (region: string, x: number, y: number, w: number, h: number) =>
    marks.push({ x, y, w, h, bg: 'transparent', radius: '6px', region, box: true });

  if (chart.type === 'bar') {
    const x0 = 74, span = 214, top = 8, row = Math.min(44, 186 / d.length);
    const X = (v: number) => x0 + frac(v) * span;
    for (const v of sc.ticks) {
      if (grid) marks.push({ x: X(v), y: top, w: '1px', h: row * d.length, bg: v === sc.lo ? ink.axis : ink.grid });
      texts.push({ x: X(v), y: top + row * d.length + 9, s: tickLabel(v), anchor: 'center', color: ink.faint, size: 10 });
    }
    d.forEach((r, j) => {
      const y = top + j * row + row * 0.13, gh = row * 0.74;
      marks.push({ x: 0, y: top + j * row, w: CHART_W, h: row, bg: 'transparent', region: r.label, hit: true });
      texts.push({ x: x0 - 8, y: y + gh / 2, s: r.label, anchor: 'right', color: ink.text, size: 11, region: r.label, w: x0 - 10 });
      let end = x0;
      if (stacked) {
        let acc = 0;
        ser.forEach((s, k) => {
          const a = X(acc), b = X(acc + r.vals[k]);
          marks.push({ x: a, y, w: Math.max(0, b - a - (k < n - 1 ? 1 : 0)), h: gh, bg: s.color, radius: ends(4, k === 0, k === n - 1, true), region: r.label, part: true });
          if (labels && b - a > 20) texts.push({ x: (a + b) / 2, y: y + gh / 2, s: fmt(r.vals[k]), anchor: 'center', color: '#ffffff', size: 9.5, bold: true, region: r.label });
          acc += r.vals[k];
        });
        end = X(acc);
        if (labels) texts.push({ x: end + 5, y: y + gh / 2, s: fmt(r.total), anchor: 'left', color: ink.head, size: 10, bold: true, region: r.label });
      } else {
        const bh = gh / n;
        ser.forEach((s, k) => {
          const w = Math.max(1, X(r.vals[k]) - x0);
          marks.push({ x: x0, y: y + k * bh, w, h: bh - 1, bg: s.color, radius: ends(3, true, true, true), region: r.label, part: true });
          if (labels) texts.push({ x: x0 + w + 4, y: y + k * bh + bh / 2, s: fmt(r.vals[k]), anchor: 'left', color: ink.head, size: 9, bold: true, region: r.label });
          end = Math.max(end, x0 + w);
        });
      }
      box(r.label, x0 - 3, y - 3, end - x0 + 6, gh + 6);
      tip(r, (x0 + end) / 2, y);
    });
    if (grid) marks.push({ x: x0, y: top, w: '1px', h: row * d.length, bg: ink.axis });
    return { marks, texts, paths, legend, tips };
  }

  // column, line, area: a value axis on the left, categories along the bottom
  const x0 = 40, x1 = 314, y0 = 186, y1 = 12;
  const Y = (v: number) => y0 - frac(v) * (y0 - y1);
  for (const v of sc.ticks) {
    if (grid) marks.push({ x: x0, y: Y(v), w: x1 - x0, h: '1px', bg: v === sc.lo ? ink.axis : ink.grid });
    texts.push({ x: x0 - 6, y: Y(v), s: tickLabel(v), anchor: 'right', color: ink.faint, size: 10 });
  }
  const step = (x1 - x0) / d.length;
  const cx = (j: number) => x0 + step * (j + 0.5);
  d.forEach((r, j) => {
    marks.push({ x: cx(j) - step / 2, y: y1, w: step, h: y0 - y1, bg: 'transparent', region: r.label, hit: true });
    texts.push({ x: cx(j), y: 203, s: r.label, anchor: 'center', color: ink.text, size: d.length > 6 ? 9.5 : 10.5, region: r.label, w: step - 3 });
  });

  if (chart.type === 'column') {
    d.forEach((r, j) => {
      const gw = step * (stacked ? 0.56 : 0.76), gx = cx(j) - gw / 2;
      let topY = y0;
      if (stacked) {
        let acc = 0;
        ser.forEach((s, k) => {
          const a = Y(acc), b = Y(acc + r.vals[k]);
          marks.push({ x: gx, y: b, w: gw, h: Math.max(0, a - b - (k > 0 ? 1 : 0)), bg: s.color, radius: ends(4, k === 0, k === n - 1, false), region: r.label, part: true });
          if (labels && a - b > 14) texts.push({ x: cx(j), y: (a + b) / 2, s: fmt(r.vals[k]), anchor: 'center', color: '#ffffff', size: 9.5, bold: true, region: r.label });
          acc += r.vals[k];
        });
        topY = Y(acc);
        if (labels) texts.push({ x: cx(j), y: topY - 8, s: fmt(r.total), anchor: 'center', color: ink.head, size: 10, bold: true, region: r.label });
      } else {
        const bw = gw / n;
        ser.forEach((s, k) => {
          const top = Math.min(y0 - 1, Y(r.vals[k]));
          marks.push({ x: gx + k * bw, y: top, w: bw - 1, h: y0 - top, bg: s.color, radius: ends(3, true, true, false), region: r.label, part: true });
          if (labels) texts.push({ x: gx + k * bw + bw / 2, y: top - 7, s: fmt(r.vals[k]), anchor: 'center', color: ink.head, size: 9, bold: true, region: r.label });
          topY = Math.min(topY, top);
        });
      }
      box(r.label, gx - 4, topY - 4, gw + 8, y0 - topY + 4);
      tip(r, cx(j), topY - (labels ? 14 : 2));
    });
    return { marks, texts, paths, legend, tips };
  }

  // line and area: one path per series, drawn last series first so the first sits on top
  const base = d.map(() => 0);
  const tops = d.map(() => y0);
  const lines: ChartPath[] = [];
  ser.forEach((s, k) => {
    const under = [...base];
    const pts = d.map((r, j) => [cx(j), Y(r.vals[k] + (stacked ? base[j] : 0))] as const);
    if (stacked) d.forEach((r, j) => { base[j] += r.vals[k]; });
    const line = 'M' + path(pts);
    lines.push({ d: line, stroke: s.color });
    if (chart.type === 'area') {
      const floor = stacked ? d.map((_, j) => [cx(j), Y(under[j])] as const).reverse() : [[pts[pts.length - 1][0], y0] as const, [pts[0][0], y0] as const];
      paths.push({ d: `${line} L${path(floor)} Z`, fill: s.color + (stacked ? '59' : '29') });
    }
    pts.forEach(([x, y], j) => {
      const r = d[j], hot = hover === r.label, sz = hot ? 11 : 7;
      tops[j] = Math.min(tops[j], y);
      marks.push({ x: x - sz / 2, y: y - sz / 2, w: sz, h: sz, bg: s.color, radius: '50%', ring: `0 0 0 2px ${ink.card}`, region: r.label, part: true });
      if (labels) texts.push({ x, y: y - 10, s: fmt(r.vals[k]), anchor: 'center', color: ink.head, size: 9, bold: true, region: r.label });
    });
  });
  paths.reverse().push(...lines.reverse());
  d.forEach((r, j) => {
    const topY = tops[j] - 8;
    box(r.label, cx(j) - step * 0.36, topY, step * 0.72, y0 - topY);
    if (hover === r.label) marks.push({ x: cx(j), y: y1, w: '1px', h: y0 - y1, bg: ink.axis });
    tip(r, cx(j), topY);
  });
  return { marks, texts, paths, legend, tips };
}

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
