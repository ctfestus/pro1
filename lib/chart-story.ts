// The VE "AI review: chart" task: the learner builds one chart from a small table (one label column,
// one to four value columns, charting one or two) and sends it with a note; an AI review pins comments on it.
//
// This file is the shared contract: the chart the learner builds (StoryChart), its layout on the
// same 320 x 220 grid lib/chart describes, the facts the review is told
// (worked out here, not by the model, so numbers like the lie factor are exact), and the anchors a
// review comment may be pinned to. Pure, so it is unit tested.

import type { ChartRow } from '@/lib/course-schema';
import { CHART_H, CHART_W, chartInk, rowValues, type ChartInk, type ChartLayout, type ChartMark, type ChartPath, type ChartText, type ChartTip } from '@/lib/chart';

export type StoryChartType = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter' | 'waterfall' | 'funnel' | 'treemap';
export const STORY_CHART_TYPES: { value: StoryChartType; label: string }[] = [
  { value: 'column', label: 'Column' }, { value: 'bar', label: 'Bar' }, { value: 'line', label: 'Line' }, { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' }, { value: 'donut', label: 'Donut' }, { value: 'scatter', label: 'Scatter' },
  { value: 'waterfall', label: 'Waterfall' }, { value: 'funnel', label: 'Funnel' }, { value: 'treemap', label: 'Treemap' },
];

export type StoryColor = 'blue' | 'orange' | 'green' | 'grey' | 'red';
export const STORY_COLORS: { value: StoryColor; label: string }[] = [
  { value: 'blue', label: 'Blue' }, { value: 'orange', label: 'Orange' }, { value: 'grey', label: 'Grey' }, { value: 'green', label: 'Green' }, { value: 'red', label: 'Red' },
];

/** The key in `colors` for the first series when two are shown: one colour for all its marks. */
export const FIRST_SERIES = '_first';
/** One mark of the first series, as a selection and as a key in `colors` (it overrides FIRST_SERIES). */
export const firstItem = (label: string) => `${FIRST_SERIES}:${label}`;
export const isFirstItem = (key: string | null) => !!key && key.startsWith(`${FIRST_SERIES}:`);
/** The selection of every mark of the last (or only) series. */
export const LAST_SERIES = '_last';
/** Excel's two clicks: the first selects the clicked mark's whole series, a second on the same
 *  series selects that one mark, and a click on the selected mark clears the selection. */
export function nextSelection(current: string | null, clicked: string): string | null {
  if (current === clicked) return null;
  const first = isFirstItem(clicked);
  const inSeries = first ? current === FIRST_SERIES || isFirstItem(current) : current === LAST_SERIES || (!!current && current !== FIRST_SERIES && !isFirstItem(current));
  return inSeries ? clicked : first ? FIRST_SERIES : LAST_SERIES;
}

export interface StoryChart {
  type: StoryChartType;
  /** Value columns on the chart (indexes into the series), one or two, in order. */
  show: number[];
  /** Two series: stacked instead of clustered (columns and bars only). */
  stacked: boolean;
  sort: 'data' | 'desc' | 'asc';
  /** Where the value axis starts. Bars must start at zero; the review checks it. */
  axisMin: number;
  /** A colour per label (the last shown series), FIRST_SERIES for the first of two, and
   *  firstItem(label) for one mark of the first series. */
  colors: Partial<Record<string, StoryColor>>;
  title: string;
  showTitle: boolean;
  legend: boolean;
  grid: boolean;
  frame: boolean;
  background: boolean;
  labels: boolean;
  note: { label: string; text: string } | null;
  /** The axis line. Left out, it follows the gridlines. */
  axisLine?: boolean;
}

export type ReviewTopic = 'choice' | 'honesty' | 'clutter' | 'story';
export const REVIEW_TOPICS: { value: ReviewTopic; label: string; color: string; hint: string }[] = [
  { value: 'choice', label: 'Chart choice', color: '#3E93FF', hint: 'Is it the right chart for the comparison, in an order that reads quickly?' },
  { value: 'honesty', label: 'Honesty', color: '#D9622B', hint: 'Do the marks show the true size of the numbers, with no hidden distortion?' },
  { value: 'clutter', label: 'Clutter', color: '#0E9F96', hint: 'Is anything there that does not help the message, such as a legend, frame or shading?' },
  { value: 'story', label: 'Story', color: '#C2417F', hint: 'Does the title say the point, and does colour lead the eye to it?' },
];

/** The story chart is drawn wider than the grid, as dashboard charts are: 2 wide to 1 high. */
export const STORY_ASPECT = 2;

export const isRoundStory = (t: StoryChartType) => t === 'pie' || t === 'donut';
/** Charts that draw one series (the last shown), as a pie does. Only the VE chart task offers the last three;
 *  storyLayout (certification exams) draws them as columns. */
export const isOneSeries = (t: StoryChartType) => isRoundStory(t) || t === 'waterfall' || t === 'funnel' || t === 'treemap';
/** Charts with no value axis, so no axis start to set. */
export const hasNoAxis = (t: StoryChartType) => isRoundStory(t) || t === 'funnel' || t === 'treemap';
/** Charts that show values by length from a baseline: their axis must start at zero. */
export const isLengthChart = (t: StoryChartType) => t === 'column' || t === 'bar' || t === 'area';

/** The software's defaults: what a chart tool draws before the learner decides anything. */
export function defaultStoryChart(seriesCount: number, title: string): StoryChart {
  return {
    type: 'column', show: seriesCount > 1 ? [0, 1] : [0], stacked: false, sort: 'data', axisMin: 0, colors: {},
    title, showTitle: true, legend: true, grid: true, frame: true, background: true, labels: false, note: null,
  };
}

/** Keeps a saved or posted chart inside the shapes the layout and review expect. */
export function normalizeStoryChart(raw: any, seriesCount: number): StoryChart {
  const base = defaultStoryChart(seriesCount, '');
  const c = raw && typeof raw === 'object' ? raw : {};
  const type = STORY_CHART_TYPES.some(t => t.value === c.type) ? c.type as StoryChartType : base.type;
  const show = Array.isArray(c.show) ? [...new Set(c.show.map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < seriesCount))].slice(0, 2) as number[] : base.show;
  const colors: StoryChart['colors'] = {};
  if (c.colors && typeof c.colors === 'object') {
    for (const [k, v] of Object.entries(c.colors).slice(0, 40)) if (STORY_COLORS.some(s => s.value === v)) colors[String(k).slice(0, 80)] = v as StoryColor;
  }
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const axisMin = Number(c.axisMin);
  return {
    type, show: show.length ? show.sort((a, b) => a - b) : base.show, stacked: !!c.stacked,
    sort: c.sort === 'desc' || c.sort === 'asc' ? c.sort : 'data',
    axisMin: Number.isFinite(axisMin) && axisMin > 0 ? axisMin : 0, colors,
    title: str(c.title, 160), showTitle: c.showTitle !== false, legend: !!c.legend, grid: !!c.grid, frame: !!c.frame, background: !!c.background, labels: !!c.labels,
    ...(typeof c.axisLine === 'boolean' ? { axisLine: c.axisLine } : {}),
    note: c.note && typeof c.note === 'object' && str(c.note.text, 200).trim() ? { label: str(c.note.label, 80), text: str(c.note.text, 200) } : null,
  };
}

/** Story inks: the platform's chart inks, plus the five named colours the learner picks from. */
export interface StoryInk extends ChartInk { pal: Record<StoryColor, string>; plotBg: string; frameInk: string; surface: string }
export function storyInk(dark: boolean, surface: string): StoryInk {
  const ink = chartInk(dark, surface);
  return {
    ...ink, surface,
    pal: { blue: ink.cat[0], orange: ink.cat[1], green: ink.cat[2], grey: dark ? '#4b515d' : '#c9ced6', red: dark ? '#eb6263' : '#ec4647' },
    plotBg: dark ? '#24262d' : '#eef1f5', frameInk: dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)',
  };
}

interface Datum { label: string; vals: number[]; v: number }

/** The rows as the chart uses them: trimmed labels, every value a number, sorted as asked. `v` is
 *  the value a one-series chart shows (the last shown series). */
export function storyData(chart: StoryChart, rows: ChartRow[], seriesCount: number): Datum[] {
  const last = chart.show[chart.show.length - 1] ?? 0;
  let d = rows.filter(r => r.label.trim()).map(r => {
    const vals = rowValues(r, seriesCount);
    return { label: r.label.trim(), vals, v: vals[last] ?? 0 };
  });
  if (chart.sort === 'desc') d = [...d].sort((a, b) => b.v - a.v);
  if (chart.sort === 'asc') d = [...d].sort((a, b) => a.v - b.v);
  return d;
}

/** Two series on one chart (columns, bars, lines, areas; pies and scatters use the data their own way). */
export const showsTwo = (c: StoryChart) => c.show.length > 1 && !isOneSeries(c.type) && c.type !== 'scatter';
export const isStacked = (c: StoryChart) => showsTwo(c) && c.stacked && (c.type === 'column' || c.type === 'bar');

/** Where a review comment can be pinned: a point on the grid, in grid units. */
export type Spots = Record<string, [number, number]>;

export interface StoryLayout {
  layout: ChartLayout;
  spots: Spots;
  /** The learner's annotation, placed next to its label. */
  note: { x: number; y: number; anchor: 'left' | 'right' | 'center'; text: string; maxW: number; color: string } | null;
}

const fmtN = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1));

/** Lays the learner's chart out on the 320 x 220 grid. `sel` outlines the selection: one mark (a
 *  label, or firstItem(label)) or a whole series (FIRST_SERIES, LAST_SERIES). Ported from the approved mockup. */
export function storyLayout(chart: StoryChart, rows: ChartRow[], series: string[], ink: StoryInk, sel: string | null = null): StoryLayout {
  const W = CHART_W, H = CHART_H;
  const marks: ChartMark[] = [], texts: ChartText[] = [], paths: ChartPath[] = [];
  const centers: Spots = {};
  const n = Math.max(1, series.length);
  const d = storyData(chart, rows, n);
  const empty: StoryLayout = { layout: { marks, texts, paths, tips: {} }, spots: { plot: [W / 2, H / 2] }, note: null };
  if (!d.length) return empty;

  const two = showsTwo(chart), stacked = isStacked(chart);
  const [s0, s1] = chart.show;
  const first = (e: Datum) => e.vals[s0] ?? 0;
  const second = (e: Datum) => e.vals[two ? s1 : s0] ?? 0;
  const ringSel = '0 0 0 2px ' + ink.surface + ', 0 0 0 4px #3E93FF';
  const colorOf = (label: string): StoryColor => chart.colors[label] ?? 'blue';
  const inkOf = (label: string) => ink.pal[colorOf(label)];
  const inkFirst = ink.pal[chart.colors[FIRST_SERIES] ?? 'orange'];
  const inkFirstOf = (label: string) => ink.pal[chart.colors[firstItem(label)] ?? chart.colors[FIRST_SERIES] ?? 'orange'];
  const ringOf = (label: string) => (label === sel || sel === LAST_SERIES ? ringSel : undefined);
  const ringFirstOf = (label: string) => (sel === FIRST_SERIES || sel === firstItem(label) ? ringSel : undefined);
  const text = (x: number, y: number, s: string, o: Partial<ChartText> = {}) => texts.push({ x, y, s, anchor: 'center', color: ink.faint, size: 10, ...o });
  const ann = chart.note && chart.note.text.trim() ? chart.note : null;
  // The note is kept on the mark it was written on: a label, or firstItem(label) for the first series.
  const annFirst = !!ann && isFirstItem(ann.label);
  const annAt = ann ? (annFirst ? ann.label.slice(FIRST_SERIES.length + 1) : ann.label) : null;
  const annInk = (label: string) => (annFirst ? inkFirstOf(label) : inkOf(label));
  // Tooltips: the label, then each shown series with its value (and the total when stacked).
  const tips: Record<string, ChartTip> = {};
  const tip = (region: string, e: Datum, x: number, y: number) => {
    tips[region] = two
      ? { x, y, title: e.label, rows: [{ name: series[s0] ?? '', color: inkFirstOf(e.label), value: first(e) }, { name: series[s1] ?? '', color: inkOf(e.label), value: second(e) }], ...(stacked ? { total: first(e) + second(e) } : {}) }
      : { x, y, title: e.label, rows: [{ value: e.v }] };
  };
  let note: StoryLayout['note'] = null;
  let noteAt: [number, number] | null = null;

  const vmax = Math.max(...d.map(e => (stacked ? first(e) + second(e) : two || chart.type === 'scatter' ? Math.max(e.vals[s0] ?? 0, e.vals[s1 ?? s0] ?? 0) : e.v)));
  const b = isRoundStory(chart.type) ? 0 : Math.max(0, Math.min(chart.axisMin, vmax));
  const top = niceTop(vmax, b);
  const ticks = [0, 1, 2, 3, 4, 5].map(i => b + (top - b) * i / 5);

  if (isRoundStory(chart.type)) {
    // One SVG wedge per slice, clockwise from 12 o'clock, outlined in the card colour so every
    // divider is a straight line of the same width. Slices follow the categorical order unless the learner coloured them.
    const total = d.reduce((a, e) => a + Math.max(0, e.v), 0) || 1, R = 80, cx = W / 2, cy = 108;
    const hole = chart.background ? ink.plotBg : ink.surface;
    const sliceInk = (e: Datum, i: number) => (chart.colors[e.label] ? ink.pal[chart.colors[e.label]!] : ink.cat[i % ink.cat.length]);
    let a0 = 0;
    const KX = (W / H) / STORY_ASPECT;  // the grid is stretched wider on screen, so pull x in to keep the circle round
    const P = (f: number, deg: number): [number, number] => { const r = deg * Math.PI / 180; return [cx + f * R * Math.sin(r) * KX, cy - f * R * Math.cos(r)]; };
    const pt = ([x, y]: [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
    const arc = `A ${(R * KX).toFixed(2)} ${R} 0`;
    const outlines: ChartPath[] = [];
    d.forEach((e, i) => {
      const a1 = a0 + Math.max(0, e.v) / total * 360, mid = (a0 + a1) / 2;
      const wedge = a1 - a0 >= 359.99 ? `M ${pt(P(1, 0))} ${arc} 1 1 ${pt(P(1, 180))} ${arc} 1 1 ${pt(P(1, 360))} Z`
        : a1 > a0 ? `M ${cx} ${cy} L ${pt(P(1, a0))} ${arc} ${a1 - a0 > 180 ? 1 : 0} 1 ${pt(P(1, a1))} Z` : '';
      if (wedge) {
        paths.push({ d: wedge, fill: sliceInk(e, i), stroke: a1 - a0 >= 359.99 ? undefined : hole, region: e.label });
        // The picked slice (or every slice, when the whole series is picked) gets a blue outline, drawn last so it sits on top.
        if (ringOf(e.label)) outlines.push({ d: wedge, stroke: '#3E93FF', region: e.label });
      }
      const right = Math.sin(mid * Math.PI / 180) >= 0, lp = P(1.16, mid);
      centers[e.label] = P(chart.type === 'donut' ? 0.79 : 0.6, mid);
      tips[e.label] = { x: centers[e.label][0], y: centers[e.label][1], title: e.label, rows: [{ value: e.v }] };
      text(lp[0], lp[1], e.label + (chart.labels ? '  ' + e.v.toFixed(1) : ''), { anchor: right ? 'left' : 'right', color: ink.text, size: 10.5, bold: e.label === sel || sel === LAST_SERIES, region: e.label });
      if (ann && annAt === e.label) { note = { x: lp[0], y: lp[1] + 8, anchor: right ? 'left' : 'right', text: ann.text, maxW: 96, color: sliceInk(e, i) }; noteAt = [lp[0], lp[1] + 12]; }
      a0 = a1;
    });
    paths.push(...outlines);
    if (chart.type === 'donut') marks.push({ x: cx - R * 0.58 * KX, y: cy - R * 0.58, w: R * 1.16 * KX, h: R * 1.16, bg: hole, radius: '50%' });
  } else if (chart.type === 'scatter') {
    // First shown column across, second up, on the same scale, with a dashed no-change line.
    const x0 = 34, x1 = 300, y0 = 186, y1 = 22;
    const ax = (v: number) => x0 + (v - b) / (top - b) * (x1 - x0), ay = (v: number) => y0 - (v - b) / (top - b) * (y0 - y1);
    const xs = (e: Datum) => e.vals[s0] ?? 0, ys = (e: Datum) => e.vals[s1 ?? s0] ?? 0;
    ticks.forEach((v, i) => {
      if (chart.grid || !i) marks.push({ x: x0, y: ay(v), w: x1 - x0, h: '1px', bg: i ? ink.grid : ink.axis });
      if (chart.grid && i) marks.push({ x: ax(v), y: y1, w: '1px', h: y0 - y1, bg: ink.grid });
      text(x0 - 6, ay(v), fmtN(v), { anchor: 'right' });
      text(ax(v), y0 + 9, fmtN(v));
    });
    marks.push({ x: x0, y: y1, w: '1px', h: y0 - y1, bg: ink.axis });
    paths.push({ d: `M${ax(b).toFixed(1)} ${ay(b).toFixed(1)} L${ax(top).toFixed(1)} ${ay(top).toFixed(1)}`, stroke: ink.axis, dash: true });
    text(x1, 210, series[s0] ?? '', { anchor: 'right', color: ink.faint });
    text(x0 + 4, y1 - 12, series[s1 ?? s0] ?? '', { anchor: 'left', color: ink.faint });
    text(ax(top) - 4, ay(top) + 10, 'No change', { anchor: 'right', size: 9.5 });
    d.forEach(e => {
      const x = ax(xs(e)), y = ay(ys(e)), left = x > 230;
      marks.push({ x, y, w: '11px', h: '11px', bg: inkOf(e.label), radius: '50%', center: true, ring: ringOf(e.label) ?? `0 0 0 2px ${ink.surface}`, region: e.label });
      text(x + (left ? -9 : 9), y, e.label + (chart.labels ? ' ' + ys(e).toFixed(1) : ''), { anchor: left ? 'right' : 'left', color: ink.text, region: e.label });
      centers[e.label] = [x, y];
      tips[e.label] = { x, y: y - 6, title: e.label, rows: [{ name: series[s0] ?? '', value: xs(e) }, { name: series[s1 ?? s0] ?? '', value: ys(e) }] };
    });
    const a = annAt && centers[annAt];
    // Centred over the point, kept inside the chart.
    if (a) { note = { x: Math.min(W - 55, Math.max(55, a[0])), y: a[1] - 16, anchor: 'center', text: ann!.text, maxW: 110, color: inkOf(annAt!) }; noteAt = [a[0], a[1] - 12]; }
  } else if (chart.type === 'bar') {
    const x0 = 84, span = ann ? 140 : 200, y0 = 6, row = 196 / d.length, X = (v: number) => x0 + (v - b) / (top - b) * span;
    ticks.forEach((v, i) => { if (chart.grid && i) marks.push({ x: X(v), y: y0, w: '1px', h: row * d.length, bg: ink.grid }); text(X(v), y0 + row * d.length + 9, fmtN(v)); });
    d.forEach((e, j) => {
      // Excel's default gap width (219%): a bar fills about a third of its row, a pair about half, with a cap.
      const h = Math.min(two && !stacked ? 34 : 20, row * (two && !stacked ? 0.48 : 0.31)), y = y0 + j * row + (row - h) / 2;
      // Each segment: from, to, top, height, ink, ring, region.
      const segs: [number, number, number, number, string, string | undefined, string][] = !two
        ? [[x0, X(e.v), y, h, inkOf(e.label), ringOf(e.label), e.label]]
        : stacked
          ? [[x0, X(first(e)), y, h, inkFirstOf(e.label), ringFirstOf(e.label), firstItem(e.label)], [X(first(e)), X(first(e) + second(e)), y, h, inkOf(e.label), ringOf(e.label), e.label]]
          : [[x0, X(first(e)), y, h / 2 - 0.6, inkFirstOf(e.label), ringFirstOf(e.label), firstItem(e.label)], [x0, X(second(e)), y + h / 2 + 0.6, h / 2 - 0.6, inkOf(e.label), ringOf(e.label), e.label]];
      segs.forEach(([a, z, sy, sh, col, rg, region], si) => {
        const gap = stacked && si ? 0.6 : 0, last = !stacked || si === segs.length - 1;
        marks.push({ x: a + gap, y: sy, w: Math.max(0, z - a - gap), h: sh, bg: col, radius: last ? '0 4px 4px 0' : '0', ring: rg, region });
        tip(region, e, z, sy);
        if (chart.labels && (!stacked || si)) text(z + 5, sy + sh / 2, (isFirstItem(region) ? first(e) : two ? second(e) : e.v).toFixed(1), { anchor: 'left', color: ink.head, size: two ? 9.5 : 10.5, bold: true });
      });
      const end = segs[segs.length - 1];
      centers[e.label] = [(end[0] + end[1]) / 2, end[2] + end[3] / 2];
      text(x0 - 8, y + h / 2, e.label, { anchor: 'right', color: ink.text, size: 11, region: e.label });
      if (ann && annAt === e.label) {
        // Beside the picked bar; on a stack, after the whole stack.
        const at = annFirst && !stacked && segs.length > 1 ? segs[0] : end, col = annInk(e.label);
        const nx = at[1] + (chart.labels ? 26 : 4), ny = at[2] + at[3] / 2;
        marks.push({ x: nx, y: ny, w: 10, h: '1px', bg: col });
        note = { x: nx + 13, y: ny, anchor: 'left', text: ann.text, maxW: W - nx - 15, color: col };
        noteAt = [nx + 22, ny - 22];
      }
    });
    marks.push({ x: x0, y: y0, w: '1px', h: row * d.length, bg: ink.axis });
  } else {
    // column, line, area: a value axis on the left, labels along the bottom
    const x0 = 30, x1 = 312, y0 = 190, y1 = 22, Y = (v: number) => y0 - (v - b) / (top - b) * (y0 - y1);
    ticks.forEach((v, i) => { if (chart.grid || !i) marks.push({ x: x0, y: Y(v), w: x1 - x0, h: '1px', bg: i ? ink.grid : ink.axis }); text(x0 - 6, Y(v), fmtN(v), { anchor: 'right' }); });
    const step = (x1 - x0) / d.length, cx = (j: number) => x0 + step * (j + 0.5);
    d.forEach((e, j) => text(cx(j), 204, e.label, { color: ink.text, size: d.length > 6 ? 9.5 : 10.5, region: e.label, w: step - 3 }));
    const anchors: Spots = {};
    // Where a note on a first-series mark goes, when that mark stands on its own (clustered columns, lines).
    const firstTops: Spots = {};
    const dot = (x: number, y: number, bg: string, rg: string | undefined, region: string) =>
      marks.push({ x, y, w: '9px', h: '9px', bg, radius: '50%', center: true, ring: rg ?? `0 0 0 2px ${ink.surface}`, region });
    if (chart.type === 'line' || chart.type === 'area') {
      const pathOf = (f: (e: Datum) => number) => 'M' + d.map((e, j) => `${cx(j).toFixed(1)} ${Y(f(e)).toFixed(1)}`).join(' L');
      const main = pathOf(second);
      if (chart.type === 'area') paths.push({ d: `${main} L${cx(d.length - 1).toFixed(1)} ${y0} L${cx(0).toFixed(1)} ${y0} Z`, fill: ink.areaFill });
      if (two) paths.push({ d: pathOf(first), stroke: inkFirst });
      paths.push({ d: main, stroke: ink.pal.blue });
      d.forEach((e, j) => {
        if (two) {
          dot(cx(j), Y(first(e)), inkFirstOf(e.label), ringFirstOf(e.label), firstItem(e.label));
          tip(firstItem(e.label), e, cx(j), Y(first(e)) - 6); firstTops[e.label] = [cx(j), Y(first(e)) - 8];
        }
        dot(cx(j), Y(second(e)), inkOf(e.label), ringOf(e.label), e.label);
        tip(e.label, e, cx(j), Y(second(e)) - 6);
        marks.push({ x: cx(j) - step / 2, y: y1, w: step, h: y0 - y1, bg: 'transparent', region: e.label, hit: true });
        anchors[e.label] = [cx(j), Y(second(e)) - 8]; centers[e.label] = [cx(j), Y(second(e))];
      });
    } else {
      // Excel's default gap width (219%): a column fills about a third of its slot, a pair about half, with a cap.
      const bw = Math.min(two && !stacked ? 44 : 26, step * (two && !stacked ? 0.48 : 0.31));
      d.forEach((e, j) => {
        const l = cx(j) - bw / 2;
        if (!two) {
          marks.push({ x: l, y: Y(e.v), w: bw, h: y0 - Y(e.v), bg: inkOf(e.label), radius: '4px 4px 0 0', ring: ringOf(e.label), region: e.label });
          anchors[e.label] = [cx(j), Y(e.v) - 4]; centers[e.label] = [cx(j), (Y(e.v) + y0) / 2];
          tip(e.label, e, cx(j), Y(e.v));
        } else if (stacked) {
          marks.push({ x: l, y: Y(first(e)), w: bw, h: y0 - Y(first(e)), bg: inkFirstOf(e.label), ring: ringFirstOf(e.label), region: firstItem(e.label) });
          marks.push({ x: l, y: Y(first(e) + second(e)), w: bw, h: Y(first(e)) - Y(first(e) + second(e)) - 0.8, bg: inkOf(e.label), radius: '4px 4px 0 0', ring: ringOf(e.label), region: e.label });
          anchors[e.label] = [cx(j), Y(first(e) + second(e)) - 4]; centers[e.label] = [cx(j), (Y(first(e) + second(e)) + Y(first(e))) / 2];
          tip(firstItem(e.label), e, cx(j), Y(first(e))); tip(e.label, e, cx(j), Y(first(e) + second(e)));
        } else {
          const hw = bw / 2 - 0.6;
          marks.push({ x: l, y: Y(first(e)), w: hw, h: y0 - Y(first(e)), bg: inkFirstOf(e.label), radius: '4px 4px 0 0', ring: ringFirstOf(e.label), region: firstItem(e.label) });
          marks.push({ x: l + hw + 1.2, y: Y(second(e)), w: hw, h: y0 - Y(second(e)), bg: inkOf(e.label), radius: '4px 4px 0 0', ring: ringOf(e.label), region: e.label });
          if (chart.labels) text(l + hw / 2, Y(first(e)) - 6, first(e).toFixed(1), { color: ink.head, size: 9, bold: true });
          anchors[e.label] = [l + hw * 1.5 + 1.2, Y(second(e)) - 4]; centers[e.label] = [l + hw * 1.5 + 1.2, (Y(second(e)) + y0) / 2];
          firstTops[e.label] = [l + hw / 2, Y(first(e)) - 4 - (chart.labels ? 12 : 0)];
          tip(firstItem(e.label), e, l + hw / 2, Y(first(e))); tip(e.label, e, l + hw * 1.5 + 1.2, Y(second(e)));
        }
      });
    }
    d.forEach(e => {
      if (!chart.labels) return;
      text(anchors[e.label][0], anchors[e.label][1] - 6, (two ? (stacked ? first(e) + second(e) : second(e)) : e.v).toFixed(1), { color: ink.head, size: two ? 9 : 10.5, bold: true });
      anchors[e.label][1] -= 12;
    });
    // On a stack, a note on either part sits over the whole stack.
    const a = annAt && ((annFirst && firstTops[annAt]) || anchors[annAt]);
    if (a) {
      const col = annInk(annAt!);
      marks.push({ x: a[0], y: a[1] - 12, w: '1px', h: 12, bg: col });
      // Centred over the tick above the mark, kept inside the chart.
      note = { x: Math.min(W - 55, Math.max(55, a[0])), y: a[1] - 14, anchor: 'center', text: ann!.text, maxW: 110, color: col };
      noteAt = [a[0], a[1] - 6];
    }
  }

  const legend = !chart.legend ? undefined
    : two ? [{ name: series[s0] ?? '', color: inkFirst }, { name: series[s1] ?? '', color: inkOf(d[0].label) }]
    : [{ name: isRoundStory(chart.type) || chart.type === 'scatter' ? 'Series 1' : series[chart.show[0]] ?? 'Series 1', color: ink.pal.blue }];
  const spots: Spots = {
    plot: [W / 2, H / 2], title: [40, -22], frame: [W - 4, -10], legend: [W / 2, -14], reply: [16, H + 30],
    axis: isRoundStory(chart.type) ? [W / 2, H / 2] : chart.type === 'bar' ? [84, 200] : chart.type === 'scatter' ? [34, 120] : [30, 186],
    grid: isRoundStory(chart.type) ? [W / 2, H / 2] : chart.type === 'bar' ? [180, 20] : [170, 90],
    ...centers,
  };
  spots.first = centers[d[0].label]; spots.last = centers[d[d.length - 1].label];
  spots.note = noteAt ?? spots.plot;
  return { layout: { marks, texts, paths, tips, legend }, spots, note };
}

/** A round top for the value axis: the next whole step above the largest value. */
function niceTop(vmax: number, b: number): number {
  const span = Math.max(vmax - b, 1e-9);
  const p = Math.pow(10, Math.floor(Math.log10(span)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => Math.ceil((vmax - b) / s) <= 5) ?? 10 * p;
  return Math.max(b + step, b + Math.ceil((vmax - b) / step - 1e-9) * step);
}

/** The anchors a review comment may be pinned to on this chart. */
export function storyAnchors(chart: StoryChart, rows: ChartRow[]): string[] {
  const base = ['plot', 'title', 'axis', 'grid', 'legend', 'frame', 'note', 'reply', 'first', 'last'];
  return [...base, ...rows.map(r => r.label.trim()).filter(Boolean)];
}

/**
 * What the review is told about the chart, worked out exactly: the model writes the comments, but
 * the numbers in them (the lie factor, the axis start, wrong values) come from here.
 */
export interface StoryFacts {
  type: StoryChartType;
  seriesShown: string[];
  stacked: boolean;
  sort: StoryChart['sort'];
  /** Length charts only: where the axis starts, and Tufte's lie factor for the smallest mark still drawn. */
  axisMin: number;
  lieFactor: number | null;
  /** Length charts only: labels whose bar the axis start cuts to nothing. */
  hiddenBars: string[];
  /** The one label coloured differently from every other, if there is exactly one. A StoryColor, or
   *  on a pie or donut the categorical colour an uncoloured slice takes (see SLICE_COLOURS). */
  highlight: { label: string; color: string; restGrey: boolean } | null;
  coloursUsed: number;
  defaultColours: boolean;
  nonDataInk: string[];
  legendForOneSeries: boolean;
  /** A legend is drawn. It always lists the series in the order and colours of the marks. */
  legendShown: boolean;
  /** Two series shown: the change from the first to the second for each label, with the percent
   *  change when the first value is above zero. */
  changeBetweenSeries: { label: string; from: number; to: number; change: number; percent: number | null }[];
  gridlines: boolean;
  valueLabels: boolean;
  title: string | null;
  note: { label: string; text: string } | null;
  /** Values that differ from the correct result, when the task has one. `entered` is null when the
   *  label is in the correct result but missing from the learner's rows. */
  wrongValues: { label: string; series: string; entered: number | null; correct: number }[];
}

/** Names for the categorical colours (lib/chart ink.cat) a pie gives uncoloured slices, in order.
 *  The first three are the blue, orange and green the learner can pick. */
const SLICE_COLOURS = ['blue', 'orange', 'green', 'amber', 'pink', 'bright green'];

export function storyFacts(chart: StoryChart, rows: ChartRow[], series: string[], correct?: ChartRow[]): StoryFacts {
  const n = Math.max(1, series.length);
  const d = storyData(chart, rows, n);
  const labels = d.map(e => e.label);
  // The colour rule storyLayout draws with: a picked colour, else blue, else on a pie or donut the
  // categorical colour for the slice's place.
  const cols: string[] = labels.map((l, i) => chart.colors[l] ?? (isRoundStory(chart.type) ? SLICE_COLOURS[i % SLICE_COLOURS.length] : 'blue'));
  const lone = labels.filter((_, i) => cols.filter(c => c === cols[i]).length === 1);
  const rest = cols.filter((_, i) => !lone.includes(labels[i]));
  const highlight = lone.length === 1 && new Set(rest).size === 1
    ? { label: lone[0], color: cols[labels.indexOf(lone[0])], restGrey: rest[0] === 'grey' } : null;
  const two = showsTwo(chart), stacked = isStacked(chart);
  const firstColour = chart.colors[FIRST_SERIES] ?? 'orange';
  const firstCols = labels.map(l => chart.colors[firstItem(l)] ?? firstColour);
  let lieFactor: number | null = null;
  const hiddenBars: string[] = [];
  if (isLengthChart(chart.type) && d.length) {
    // Every length drawn from the baseline: the stack totals, or each shown series of clustered
    // bars. An area fills only its last series; a first series over it is a line.
    const [s0, s1] = chart.show;
    const drawn = d.map(e => ({
      label: e.label,
      vals: stacked ? [(e.vals[s0] ?? 0) + (e.vals[s1] ?? 0)] : two && chart.type !== 'area' ? [e.vals[s0] ?? 0, e.vals[s1] ?? 0] : [e.v],
    }));
    // The same clamped baseline storyLayout uses (its top counts both series even on an area).
    const vmax = Math.max(...d.map(e => (stacked ? (e.vals[s0] ?? 0) + (e.vals[s1] ?? 0) : two ? Math.max(e.vals[s0] ?? 0, e.vals[s1] ?? 0) : e.v)));
    const b = Math.max(0, Math.min(chart.axisMin, vmax));
    if (b > 0) {
      for (const e of drawn) if (e.vals.some(v => v <= b)) hiddenBars.push(e.label);
      // Tufte: size of effect shown / size of effect in data. Both effects share the gap (hi - lo),
      // so it comes down to lo / (lo - b) for the smallest bar still drawn.
      const shown = drawn.flatMap(e => e.vals).filter(v => v > b);
      if (shown.length) { const lo = Math.min(...shown); lieFactor = +(lo / (lo - b)).toFixed(2); }
    }
  }
  const wrongValues: StoryFacts['wrongValues'] = [];
  if (correct?.length) {
    const key = (l: string) => l.trim().toLowerCase();
    // A value counts as right when it rounds to the correct one at the correct one's decimals (513.62 for
    // 513.6, not 513.65); just under half a step, so the halfway value, which rounds up, is wrong.
    const slack = (v: number) => 0.5 * 10 ** -((String(v).split('.')[1] ?? '').length) - 1e-9;
    const entered = new Map(rows.filter(r => r.label.trim()).map(r => [key(r.label), rowValues(r, n)]));
    for (const r of correct) {
      if (!r.label.trim()) continue;
      const got = entered.get(key(r.label));
      rowValues(r, n).forEach((want, k) => {
        if (!got || Math.abs(got[k] - want) > slack(want)) wrongValues.push({ label: r.label.trim(), series: series[k] ?? '', entered: got ? got[k] : null, correct: want });
      });
    }
  }
  return {
    type: chart.type, seriesShown: (chart.type === 'scatter' ? chart.show.slice(0, 2) : isOneSeries(chart.type) ? chart.show.slice(-1) : chart.show).map(i => series[i] ?? ''),
    stacked: isStacked(chart), sort: chart.sort,
    axisMin: isLengthChart(chart.type) || chart.type === 'line' || chart.type === 'scatter' || chart.type === 'waterfall' ? chart.axisMin : 0, lieFactor, hiddenBars,
    highlight, coloursUsed: new Set(two ? [...cols, ...firstCols] : cols).size,
    defaultColours: !labels.some(l => chart.colors[l]) && !(two && (chart.colors[FIRST_SERIES] || labels.some(l => chart.colors[firstItem(l)]))),
    nonDataInk: [chart.frame && 'a border', chart.background && 'a shaded background'].filter(Boolean) as string[],
    legendForOneSeries: chart.legend && !showsTwo(chart) && !isRoundStory(chart.type),
    legendShown: chart.legend,
    changeBetweenSeries: two ? rows.map(r => {
      const [from, to] = rowValues(r, 2);
      const round = (v: number) => Math.round(v * 100) / 100;
      return { label: r.label, from, to, change: round(to - from), percent: from > 0 ? Math.round(((to - from) / from) * 1000) / 10 : null };
    }) : [],
    gridlines: chart.grid && !hasNoAxis(chart.type), valueLabels: chart.labels,
    title: chart.showTitle && chart.title.trim() ? chart.title.trim() : null,
    note: chart.note && { label: isFirstItem(chart.note.label) ? chart.note.label.slice(FIRST_SERIES.length + 1) : chart.note.label, text: chart.note.text }, wrongValues,
  };
}

/** One review comment, pinned to an anchor on the chart. */
export interface StoryPoint { topic: ReviewTopic; ok: boolean; text: string; at: string }
export interface StoryReview {
  /** The manager's 5-second read: what they took away, and whether it matches the message. */
  read: { said: string; landed: boolean };
  points: StoryPoint[];
  /** 0-100: READ_WEIGHT when the manager's read landed, plus the rest scaled by the share of points marked Good. */
  score: number;
  passed: boolean;
}

/** Orders points by topic (the order learners step through them) and scores them. */
/** How much of the score the manager's 5-second read carries. The review comments share the rest,
 *  so with the default pass mark of 70 a chart whose message missed cannot pass. */
export const READ_WEIGHT = 40;

export function finishReview(read: StoryReview['read'], points: StoryPoint[], minScore: number): StoryReview {
  const order: ReviewTopic[] = ['choice', 'honesty', 'clutter', 'story'];
  const sorted = [...points].sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
  const good = sorted.length ? sorted.filter(p => p.ok).length / sorted.length : 0;
  const score = Math.round((read.landed ? READ_WEIGHT : 0) + good * (100 - READ_WEIGHT));
  return { read, points: sorted, score, passed: score >= minScore };
}

/** The saved attempt, kept in the requirement's progress notes. */
export interface StoryAttempt { chart: StoryChart; rows: ChartRow[]; note: string; review: StoryReview }
