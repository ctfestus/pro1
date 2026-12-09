import { describe, it, expect } from 'vitest';

import {
  DEFAULT_BUILD_RULES, buildChecks, buildRulesAnswer, countedChecks, fullMarksChart, gradeBuild, parseBuildRules, startChart,
  type ChartBuildRules,
} from '@/lib/chart-build';
import { FIRST_SERIES, firstItem } from '@/lib/chart-story';
import { gradeQuestion, sanitizeExamQuestions } from '@/lib/grade-question';

const rows = [
  { label: 'Greater Accra', value: 42, values: [42, 44] },
  { label: 'Ashanti', value: 38, values: [38, 39] },
  { label: 'Northern', value: 21, values: [21, 33] },
];
const series = ['Before March', 'After March'];
const TITLES = ['Sales per agent by region', 'Northern sales per agent jumped after the March training'];
const rules: ChartBuildRules = { ...DEFAULT_BUILD_RULES, focus: 'Northern', note: 'Northern', sort: 'desc', title: TITLES[1] };
const q = { id: 'b1', type: 'chart_build', question: 'Build the chart', options: TITLES, chart: { type: 'column' as const, data: rows }, chartSeries: series, correctAnswer: buildRulesAnswer(rules) };

const full = () => ({ ...fullMarksChart(rules, rows, 2), note: { label: 'Northern', text: 'The only region with the training' } });
const grade = (chart: object) => gradeQuestion(q, { storedAnswers: { b1: JSON.stringify(chart) }, persistedAnswers: { b1: JSON.stringify(chart) }, verifyProof: () => true });

describe('build the chart rules', () => {
  it('reads stored rules and falls back for missing ones', () => {
    expect(parseBuildRules(buildRulesAnswer(rules))).toEqual(rules);
    expect(parseBuildRules('')).toEqual({ ...DEFAULT_BUILD_RULES, types: [] });
    expect(parseBuildRules(JSON.stringify({ types: ['column', 'nope'], pass: 140 }))).toMatchObject({ types: ['column'], pass: 100 });
  });

  it('counts a check only when its rule is set', () => {
    expect(countedChecks(DEFAULT_BUILD_RULES)).toEqual(['type', 'axis', 'clutter']);
    expect(countedChecks(rules)).toEqual(['type', 'axis', 'focus', 'note', 'clutter', 'sort', 'title']);
  });
});

describe('build the chart checks', () => {
  it('passes every check on a full-marks chart', () => {
    const res = buildChecks(rules, full(), rows, series);
    expect(res.filter(r => !r.ok)).toEqual([]);
    expect(grade(full())).toBe(true);
  });

  it('fails the plain starting chart, naming what to change', () => {
    const res = buildChecks(rules, startChart(2), rows, series);
    const failed = Object.fromEntries(res.filter(r => !r.ok).map(r => [r.key, r.why]));
    expect(Object.keys(failed)).toEqual(['focus', 'note', 'clutter', 'sort', 'title']);
    // Two series on the chart, so the legend is not clutter.
    expect(failed.clutter).toBe('Still on: gridlines, border and background. Turn these off so the data stands out.');
    expect(grade(startChart(2))).toBe(false);
  });

  it('flags a truncated axis, a first series left in colour and the wrong title', () => {
    const res = Object.fromEntries(buildChecks(rules, { ...full(), axisMin: 20, colors: { ...full().colors, [FIRST_SERIES]: 'orange' }, title: TITLES[0] }, rows, series).map(r => [r.key, r]));
    expect(res.axis.ok).toBe(false);
    expect(res.axis.why).toContain('starts at 20');
    expect(res.focus.why).toBe('The Before March marks are still in colour. Make them grey.');
    expect(res.title.why).toBe('That title names the data. The other one states the point.');
  });

  it('marks against the pass mark: six of seven is 86 percent', () => {
    const one = { ...full(), sort: 'data' as const };
    expect(grade(one)).toBe(true);
    const strict = { ...q, correctAnswer: buildRulesAnswer({ ...rules, pass: 100 }) };
    expect(gradeQuestion(strict, { storedAnswers: { b1: JSON.stringify(one) }, persistedAnswers: { b1: JSON.stringify(one) }, verifyProof: () => true })).toBe(false);
  });

  it('treats a missing or broken answer as wrong', () => {
    expect(gradeBuild(q, '')).toBeNull();
    expect(gradeBuild(q, '{"type":"radar"}')).toBeNull();
    expect(grade({})).toBe(false);
  });
});

describe('build the chart edge cases', () => {
  it('ignores blank rows and spaces around labels, as the chart does', () => {
    const padded = [...rows.map(r => (r.label === 'Ashanti' ? { ...r, label: 'Ashanti ' } : r)), { label: '', value: 0, values: [0, 0] }];
    const res = buildChecks(rules, full(), padded, series).find(r => r.key === 'focus')!;
    expect(res.ok).toBe(true);
  });

  it('lets the focus label stay in colour in both series', () => {
    const chart = { ...full(), colors: { ...full().colors, [firstItem('Northern')]: 'orange' as const } };
    expect(buildChecks(rules, chart, rows, series).find(r => r.key === 'focus')!.ok).toBe(true);
  });

  it('fails focus on a label that is not in the data', () => {
    const res = buildChecks({ ...rules, focus: 'Volta' }, full(), rows, series).find(r => r.key === 'focus')!;
    expect(res).toMatchObject({ ok: false, why: 'Volta is not in the data.' });
  });

  it('names the allowed types with or, and the right article', () => {
    const pie = { ...full(), type: 'pie' as const };
    expect(buildChecks(rules, pie, rows, series)[0].why).toBe('Slices are hard to compare by eye. Use a column or bar chart.');
    expect(buildChecks({ ...rules, types: ['area'] }, full(), rows, series)[0].why).toContain('Use an area chart.');
  });
});

describe('build the chart in certification exams', () => {
  it('sends the data and both titles without the rules', () => {
    const [safe] = sanitizeExamQuestions([q]);
    expect(safe.correctAnswer).toBeUndefined();
    expect(safe.options).toEqual(TITLES);
    expect(safe.chart.data).toHaveLength(3);
  });
});
