// Build the chart (certification exams): learners build one chart from the question's data with the
// chart task's tools (components/ve/chart-story) and pick one of two titles. Their answer is the
// chart as JSON; correctAnswer holds the author's rules as JSON, so exams strip them like any key.
// Marking uses fixed checks on the chart's settings, no AI, so the same chart always gets the same
// mark. Pure and client-safe: lib/answer-rules (grading), the practice review and the editor share it.

import type { ChartRow, CourseQuestion } from '@/lib/course-schema';
import {
  FIRST_SERIES, STORY_CHART_TYPES, defaultStoryChart, firstItem, isRoundStory, normalizeStoryChart, showsTwo, storyFacts,
  type StoryChart, type StoryChartType,
} from '@/lib/chart-story';

export const BUILD_CHECKS = ['type', 'axis', 'focus', 'note', 'clutter', 'sort', 'title'] as const;
export type BuildCheck = (typeof BUILD_CHECKS)[number];

export interface ChartBuildRules {
  /** Chart types that pass; any one of them. */
  types: StoryChartType[];
  /** The one label that must be in colour, every other mark grey ('' = no focus check). */
  focus: string;
  /** The label the note must sit on ('' = no note check). */
  note: string;
  /** The order the question asks for ('' = no sort check). */
  sort: 'desc' | 'asc' | '';
  /** The title option that states the point (one of the question's `options`). */
  title: string;
  /** The checks that count. A check also needs its rule set (a focus label, a sort, ...). */
  checks: BuildCheck[];
  /** Share of the counted checks, in percent, a chart needs to be right. */
  pass: number;
}

export const DEFAULT_BUILD_RULES: ChartBuildRules = { types: ['column', 'bar'], focus: '', note: '', sort: '', title: '', checks: [...BUILD_CHECKS], pass: 70 };

export function parseBuildRules(raw: unknown): ChartBuildRules {
  let r: any = null;
  try { r = JSON.parse(String(raw ?? '')); } catch { /* no rules yet */ }
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const pass = Number(r?.pass);
  return {
    types: Array.isArray(r?.types) ? r.types.filter((t: unknown) => STORY_CHART_TYPES.some(c => c.value === t)) : [],
    focus: str(r?.focus), note: str(r?.note), sort: r?.sort === 'desc' || r?.sort === 'asc' ? r.sort : '', title: str(r?.title),
    checks: Array.isArray(r?.checks) ? BUILD_CHECKS.filter(k => r.checks.includes(k)) : [...BUILD_CHECKS],
    pass: Number.isFinite(pass) ? Math.max(0, Math.min(100, Math.round(pass))) : 70,
  };
}

export const buildRulesAnswer = (rules: ChartBuildRules) => JSON.stringify(rules);

/** The value columns a question charts: its series names, or one unnamed column. */
export const buildSeries = (q: Pick<CourseQuestion, 'chartSeries' | 'chartUnit'>) => (q.chartSeries?.length ? q.chartSeries : [q.chartUnit?.trim() || 'Value']);

/** The checks that count: picked by the author, and with the rule each one needs. */
export function countedChecks(rules: ChartBuildRules): BuildCheck[] {
  const set: Record<BuildCheck, boolean> = {
    type: rules.types.length > 0, axis: true, focus: !!rules.focus, note: !!rules.note, clutter: true, sort: !!rules.sort, title: !!rules.title,
  };
  return rules.checks.filter(k => set[k]);
}

export const parseBuildAnswer = (raw: unknown, seriesCount: number): StoryChart | null => {
  try {
    const c = JSON.parse(String(raw ?? ''));
    return c && typeof c === 'object' && STORY_CHART_TYPES.some(t => t.value === c.type) ? normalizeStoryChart(c, seriesCount) : null;
  } catch {
    return null;
  }
};

/** The chart learners start from: a plain column chart with every element on, and no title yet. */
export const startChart = (seriesCount: number): StoryChart => ({ ...defaultStoryChart(seriesCount, ''), showTitle: false });

const TYPE_NAME = (t: StoryChartType) => STORY_CHART_TYPES.find(c => c.value === t)?.label ?? t;
const listed = (xs: string[], joint = 'and') => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${joint} ${xs[xs.length - 1]}` : xs[0] ?? '');
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

export interface BuildResult { key: BuildCheck; name: string; ok: boolean; why: string }

/** Each counted check, passed or not, with the reason learners see in a practice review. */
export function buildChecks(rules: ChartBuildRules, chart: StoryChart, rows: ChartRow[], series: string[]): BuildResult[] {
  const f = storyFacts(chart, rows, series);
  const round = isRoundStory(chart.type);
  // The labels the chart draws: trimmed, blank rows left out (as storyData does).
  const labels = rows.map(r => r.label.trim()).filter(Boolean);
  const out: Record<BuildCheck, () => Omit<BuildResult, 'key'>> = {
    type: () => {
      const ok = rules.types.includes(chart.type);
      const allowed = listed(rules.types.map(TYPE_NAME), 'or').toLowerCase();
      const use = `Use ${article(allowed)} ${allowed} chart.`;
      const mine = TYPE_NAME(chart.type).toLowerCase();
      return {
        name: 'Chart type', ok,
        why: ok ? `${TYPE_NAME(chart.type)} is one of the allowed types.`
          : chart.type === 'line' || chart.type === 'area' ? `A line between categories suggests a trend that is not there. ${use}`
          : round ? `Slices are hard to compare by eye. ${use}`
          : `${article(mine) === 'an' ? 'An' : 'A'} ${mine} chart does not fit this question. ${use}`,
      };
    },
    axis: () => {
      const ok = f.axisMin === 0;
      return { name: 'Axis starts at zero', ok, why: round ? 'A pie or doughnut has no value axis.' : ok ? 'The axis starts at zero, so the lengths match the values.' : `The axis starts at ${f.axisMin}, so the gaps look bigger than they are.` };
    },
    focus: () => {
      const two = showsTwo(chart);
      // The colour each mark is drawn in: the picked colour, else blue (pie slices get their own colours).
      const colour = (l: string) => chart.colors[l] ?? (round ? 'slice' : 'blue');
      const firstColour = (l: string) => chart.colors[firstItem(l)] ?? chart.colors[FIRST_SERIES] ?? 'orange';
      const present = labels.includes(rules.focus);
      const focusLit = present && colour(rules.focus) !== 'grey';
      const loud = labels.filter(l => l !== rules.focus && colour(l) !== 'grey');
      // With two series the focus label may be in colour in both; every other mark is grey.
      const firstLoud = two && labels.some(l => l !== rules.focus && firstColour(l) !== 'grey');
      const ok = focusLit && !loud.length && !firstLoud;
      const firstName = series[chart.show[0]] ?? '';
      return {
        name: `Focus on ${rules.focus}`, ok,
        why: ok ? `${rules.focus} is the only label in colour.`
          : !present ? `${rules.focus} is not in the data.`
          : !focusLit ? `${rules.focus} is grey, so nothing stands out.`
          : loud.length ? (loud.length === labels.length - 1 ? 'Every other label is still in colour.' : `Still in colour: ${listed(loud)}.`)
          : `The ${firstName} marks are still in colour. Make them grey.`,
      };
    },
    note: () => {
      const note = f.note && f.note.text.trim() ? f.note : null;
      const ok = !!note && note.label === rules.note;
      return { name: `Note on ${rules.note}`, ok, why: ok ? `The note sits on ${rules.note}.` : note ? `The note is on ${note.label}, not ${rules.note}.` : `There is no note on ${rules.note}.` };
    },
    clutter: () => {
      const extra = [f.gridlines && 'gridlines', chart.frame && 'border', chart.background && 'background', f.legendForOneSeries && 'legend'].filter(Boolean) as string[];
      return { name: 'No clutter', ok: !extra.length, why: extra.length ? `Still on: ${listed(extra)}. Turn these off so the data stands out.` : 'No gridlines, border or background, and no legend for one series.' };
    },
    sort: () => {
      const want = rules.sort === 'desc' ? 'Largest first' : 'Smallest first';
      const ok = chart.sort === rules.sort;
      return { name: want, ok, why: ok ? `${want}, as the question asks.` : chart.sort === 'data' ? `The data is in sheet order. The question asks for ${want.toLowerCase()}.` : `${chart.sort === 'desc' ? 'Largest' : 'Smallest'} first. The question asks for ${want.toLowerCase()}.` };
    },
    title: () => {
      const picked = chart.showTitle && chart.title.trim() ? chart.title.trim() : '';
      const ok = picked === rules.title.trim();
      return { name: 'Title', ok, why: ok ? 'The title states the point.' : !chart.title.trim() ? 'No title picked.' : !chart.showTitle ? 'The title is hidden.' : 'That title names the data. The other one states the point.' };
    },
  };
  return countedChecks(rules).map(key => ({ key, ...out[key]() }));
}

/** Right when the share of counted checks passed reaches the pass mark. */
export function buildPasses(rules: ChartBuildRules, chart: StoryChart, rows: ChartRow[], series: string[]): boolean {
  const res = buildChecks(rules, chart, rows, series);
  return res.length > 0 && (res.filter(r => r.ok).length / res.length) * 100 >= rules.pass;
}

/** The question's data, its value columns and its rules, for grading a stored answer. */
export function gradeBuild(q: Pick<CourseQuestion, 'chart' | 'chartSeries' | 'chartUnit' | 'correctAnswer'>, answer: unknown): { checks: BuildResult[]; ok: boolean } | null {
  const series = buildSeries(q);
  const chart = parseBuildAnswer(answer, series.length);
  if (!chart) return null;
  const rules = parseBuildRules(q.correctAnswer);
  const rows = q.chart?.data ?? [];
  const checks = buildChecks(rules, chart, rows, series);
  return { checks, ok: buildPasses(rules, chart, rows, series) };
}

/** What a full-marks chart needs, written out for practice reviews. */
export function buildRulesText(rules: ChartBuildRules): string {
  const counted = countedChecks(rules);
  const parts = counted.map(k => ({
    type: listed(rules.types.map(TYPE_NAME), 'or') + ' chart', axis: 'axis from zero', focus: `only ${rules.focus} in colour`, note: `a note on ${rules.note}`,
    clutter: 'no gridlines, border or background', sort: rules.sort === 'desc' ? 'largest first' : 'smallest first', title: `the title "${rules.title}"`,
  })[k]);
  return parts.length ? `${parts.join(', ')}. Correct at ${rules.pass}% of these.` : '';
}

/** A full-marks chart for the editor's preview: the first allowed type and every counted rule met. */
export function fullMarksChart(rules: ChartBuildRules, rows: ChartRow[], seriesCount: number): StoryChart {
  const type = rules.types[0] ?? 'column';
  const colors: StoryChart['colors'] = {};
  if (rules.focus) {
    rows.forEach(r => { colors[r.label] = r.label === rules.focus ? 'blue' : 'grey'; });
    colors[FIRST_SERIES] = 'grey';
  }
  return {
    ...defaultStoryChart(seriesCount, rules.title), type, sort: rules.sort || 'data', axisMin: 0, colors,
    showTitle: !!rules.title, grid: false, frame: false, background: false, legend: seriesCount > 1 && !isRoundStory(type),
    note: rules.note ? { label: rules.note, text: 'Your note' } : null,
  };
}

const blankRows = (): ChartRow[] => [{ label: '', value: 0 }, { label: '', value: 0 }, { label: '', value: 0 }];

export function newChartBuildQuestion(): Partial<CourseQuestion> {
  return { options: ['', ''], chart: { type: 'column', data: blankRows() }, correctAnswer: buildRulesAnswer(DEFAULT_BUILD_RULES) };
}
