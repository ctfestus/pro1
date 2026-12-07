// Rules for the two chart question types. Pure and client-safe: the course player (instant
// feedback), lib/answer-rules (grading), the editors and the publish checks share them.
//
// chart_fix: learners start from `q.chart` and change its type and switches. Their answer is the
// chart's settings as JSON; correctAnswer holds the author's rules as JSON, so certification exams
// strip them like any answer key.
// chart_find: learners click the answer on `q.chart`. correctAnswer is the right label, or several
// '|||'-joined when multiSelect; the answer is the picked labels in the same form.

import type { ChartRow, ChartSpec, ChartType, CourseQuestion } from '@/lib/course-schema';
import { CHART_TYPES, isRound } from '@/lib/chart';

export type ChartRule = 'on' | 'off' | 'any';
export const CHART_SWITCHES = ['zero', 'sorted', 'labels'] as const;
export type ChartSwitch = (typeof CHART_SWITCHES)[number];

export const CHART_SWITCH_LABEL: Record<ChartSwitch, string> = {
  zero: 'Axis starts at zero', sorted: 'Largest first', labels: 'Value labels',
};

export interface ChartFixRules { types: ChartType[]; zero: ChartRule; sorted: ChartRule; labels: ChartRule }

/** The settings a fix-the-chart answer is judged on. */
export interface ChartSettings { type: ChartType; zero: boolean; sorted: boolean; labels: boolean }

export const DEFAULT_FIX_RULES: ChartFixRules = { types: ['column', 'bar'], zero: 'on', sorted: 'any', labels: 'any' };

export function parseFixRules(raw: unknown): ChartFixRules {
  try {
    const r = JSON.parse(String(raw ?? ''));
    const rule = (v: unknown): ChartRule => (v === 'on' || v === 'off' ? v : 'any');
    const types = Array.isArray(r?.types) ? r.types.filter((t: unknown) => CHART_TYPES.some(c => c.value === t)) : [];
    return { types, zero: rule(r?.zero), sorted: rule(r?.sorted), labels: rule(r?.labels) };
  } catch {
    return { types: [], zero: 'any', sorted: 'any', labels: 'any' };
  }
}

export const fixRulesAnswer = (rules: ChartFixRules) => JSON.stringify(rules);

/** A chart's settings. The axis switch keeps the learner's choice even on a pie, which has no
 *  value axis, so trying a pie and going back does not turn it off. */
export function chartSettings(chart: Pick<ChartSpec, 'type' | 'zero' | 'sorted' | 'labels'>): ChartSettings {
  return { type: chart.type, zero: chart.zero !== false, sorted: !!chart.sorted, labels: !!chart.labels };
}

export function parseSettings(raw: unknown): ChartSettings | null {
  try {
    const s = JSON.parse(String(raw ?? ''));
    if (!CHART_TYPES.some(c => c.value === s?.type)) return null;
    return chartSettings(s);
  } catch {
    return null;
  }
}

export const settingsAnswer = (s: ChartSettings) => JSON.stringify(s);

/** Which parts of a chart meet the rules: its type, and each switch. The axis rule does not apply
 *  to pie and donut charts, which have no value axis. */
export function fixChecks(rules: ChartFixRules, s: ChartSettings): { type: boolean } & Record<ChartSwitch, boolean> {
  const ok = (rule: ChartRule, on: boolean) => rule === 'any' || (rule === 'on') === on;
  return { type: rules.types.includes(s.type), zero: isRound(s.type) || ok(rules.zero, s.zero), sorted: ok(rules.sorted, s.sorted), labels: ok(rules.labels, s.labels) };
}

export function fixPasses(rules: ChartFixRules, s: ChartSettings): boolean {
  const c = fixChecks(rules, s);
  return c.type && c.zero && c.sorted && c.labels;
}

const RULE_TEXT: Record<ChartSwitch, { on: string; off: string }> = {
  zero: { on: 'axis starts at zero', off: 'axis does not start at zero' },
  sorted: { on: 'largest first', off: 'not sorted' },
  labels: { on: 'value labels on', off: 'no value labels' },
};

/** The right answer written out, for learners and answer reviews: "Bar or Column, axis starts at zero". */
export function fixRulesText(rules: ChartFixRules): string {
  const types = rules.types.map(t => CHART_TYPES.find(c => c.value === t)?.label ?? t).join(' or ');
  const round = rules.types.length > 0 && rules.types.every(isRound);
  const parts = CHART_SWITCHES.filter(k => rules[k] !== 'any' && !(k === 'zero' && round)).map(k => RULE_TEXT[k][rules[k] as 'on' | 'off']);
  return [types || 'Any chart', ...parts].join(', ');
}

/** A chart that meets the rules, kept as close to the learner's as it can be: their type when it
 *  counts, and their setting for any switch the rules leave open. */
export function fixedSettings(rules: ChartFixRules, from: ChartSettings): ChartSettings {
  const pick = (rule: ChartRule, mine: boolean) => (rule === 'any' ? mine : rule === 'on');
  return {
    type: rules.types.includes(from.type) || !rules.types.length ? from.type : rules.types[0],
    zero: pick(rules.zero, from.zero), sorted: pick(rules.sorted, from.sorted), labels: pick(rules.labels, from.labels),
  };
}

/** A learner's chart written out, for answer reviews: "Column, axis starts at zero off". */
export function settingsText(raw: unknown): string {
  const s = parseSettings(raw);
  if (!s) return String(raw ?? '');
  const type = CHART_TYPES.find(c => c.value === s.type)?.label ?? s.type;
  const shown = CHART_SWITCHES.filter(k => !(k === 'zero' && isRound(s.type)));
  return [type, ...shown.map(k => `${CHART_SWITCH_LABEL[k].toLowerCase()} ${s[k] ? 'on' : 'off'}`)].join(', ');
}

export const splitLabels = (raw: unknown) => String(raw ?? '').split('|||').map(s => s.trim()).filter(Boolean);

/** Right when the picked labels are exactly the right ones, in any order. */
export function findIsRight(correct: unknown, answer: unknown): boolean {
  const right = new Set(splitLabels(correct));
  const picked = new Set(splitLabels(answer));
  return right.size > 0 && right.size === picked.size && [...right].every(l => picked.has(l));
}

const blankRows = (): ChartRow[] => [{ label: '', value: 0 }, { label: '', value: 0 }, { label: '', value: 0 }];

export function newChartFixQuestion(): Partial<CourseQuestion> {
  return { options: [], chart: { type: 'column', zero: false, data: blankRows() }, correctAnswer: fixRulesAnswer(DEFAULT_FIX_RULES) };
}

export function newChartFindQuestion(): Partial<CourseQuestion> {
  return { options: [], chart: { type: 'column', zero: true, data: blankRows() }, correctAnswer: '' };
}
