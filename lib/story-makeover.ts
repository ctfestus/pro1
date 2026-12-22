// The VE chart task's chart, drawn by the chart makeover's engine (components/ve/makeover/MakeoverChart),
// so the task looks and behaves as the makeover does. This turns the learner's StoryChart and sheet into
// that engine's settings, and maps its clicks and outlines back to the task's selections
// (lib/chart-story nextSelection). Pure, so it is unit tested.

import type { ChartRow } from '@/lib/course-schema';
import type { MakeoverSpec, VisualData } from '@/lib/chart-makeover';
import { rowValues } from '@/lib/chart';
import { FIRST_SERIES, LAST_SERIES, firstItem, isFirstItem, isRoundStory, isStacked, showsTwo, type StoryChart, type StoryInk } from '@/lib/chart-story';

export interface StoryDrawing {
  spec: MakeoverSpec;
  data: VisualData;
  /** Two series: their names and each row's two values, by row index. */
  multi?: { names: string[]; vals: number[][]; stacked: boolean };
  /** Two series: one mark's own colour, over its series colour. */
  markFill?: (item: string, j: number) => string | undefined;
  two: boolean;
}

export function storyDrawing(chart: StoryChart, rows: ChartRow[], series: string[], ink: StoryInk, labelName = '', unit = ''): StoryDrawing {
  const n = Math.max(1, series.length);
  const d = rows.filter(r => r.label.trim()).map((r, i) => ({ label: r.label.trim(), vals: rowValues(r, n), i }));
  const [s0, s1] = chart.show;
  const last = chart.show[chart.show.length - 1] ?? 0;
  const two = showsTwo(chart), scatter = chart.type === 'scatter';
  // A scatter puts the first shown series across and the second up; every other chart shows the last shown.
  const y = scatter ? s1 ?? s0 : last, x = s0;
  const hex = (c: keyof StoryInk['pal'] | undefined, fallback: keyof StoryInk['pal']) => ink.pal[c ?? fallback];
  const fills: Record<string, string> = {};
  if (!two) for (const e of d) { const c = chart.colors[e.label]; if (c) fills[e.label] = ink.pal[c]; }
  const firstName = series[s0] ?? '', lastName = series[s1 ?? s0] ?? '';
  const note = chart.note && chart.note.text.trim() ? chart.note : null;
  const spec: MakeoverSpec = {
    type: chart.type, sort: chart.sort, axisMin: chart.axisMin,
    // A pie gives uncoloured slices the categorical colours, as the review is told; other charts start in one colour.
    colours: isRoundStory(chart.type) ? 'rainbow' : 'one', focus: '',
    legend: chart.legend, grid: chart.grid, ...(chart.axisLine === undefined ? {} : { axisLine: chart.axisLine }), labels: chart.labels, frame: chart.frame, background: chart.background,
    title: chart.showTitle ? chart.title : '', fmt: 'plain', labelPos: 'outside', legendPos: 'top', axisTitles: false, fontSize: 'medium',
    lineW: 'medium', markers: true, tint: hex(chart.colors[LAST_SERIES], 'blue'), fills, stacked: isStacked(chart),
    seriesFills: two ? { [firstName]: hex(chart.colors[FIRST_SERIES], 'orange'), [lastName]: hex(chart.colors[LAST_SERIES] ?? (d[0] ? chart.colors[d[0].label] : undefined), 'blue') } : {},
    subtitle: '', hideAxis: false, pieLabel: 'pct',
    note: note?.text ?? '', noteOn: note ? (isFirstItem(note.label) ? note.label.slice(FIRST_SERIES.length + 1) : note.label) : '',
    refLine: 'none', refValue: 0, refLabel: '',
  };
  const data: VisualData = {
    ok: d.length > 0, rows: d.map(e => ({ l: e.label, v: e.vals[y] ?? 0, x: e.vals[x] ?? 0, i: e.i })),
    unit, valueName: series[y] ?? 'Value', xName: series[x] ?? '', cat: labelName,
  };
  if (!two) return { spec, data, two };
  return {
    spec, data, two,
    multi: { names: [firstName, lastName], vals: d.map(e => [e.vals[s0] ?? 0, e.vals[s1] ?? 0]), stacked: isStacked(chart) },
    markFill: (item, j) => (j === 0 ? hex(chart.colors[firstItem(item)] ?? chart.colors[FIRST_SERIES], 'orange') : hex(chart.colors[item], 'blue')),
  };
}

/** A click on a mark, as the selection it makes: the first series' marks are firstItem(label). */
export const regionOf = (two: boolean, item: string, j?: number) => (two && j === 0 ? firstItem(item) : item);

/** Whether a mark is in the selection: a whole series, or one mark. Marks without a series index are the last series'. */
export function isPicked(sel: string | null, two: boolean, item: string, j?: number): boolean {
  if (!sel) return false;
  const first = two && j === 0;
  if (sel === LAST_SERIES) return !first;
  if (sel === FIRST_SERIES) return first;
  if (isFirstItem(sel)) return first && sel === firstItem(item);
  return !first && sel === item;
}
