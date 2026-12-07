import { describe, expect, it } from 'vitest';
import { isAnswerRight } from '@/lib/answer-rules';
import { itemIssues } from '@/lib/course-validation';
import { sanitizeExamQuestions } from '@/lib/grade-question';
import { DEFAULT_FIX_RULES, fixPasses, fixRulesAnswer, fixRulesText, fixedSettings, parseFixRules, settingsAnswer, settingsText } from '@/lib/chart-questions';

const DATA = [{ label: 'Accra', value: 12400 }, { label: 'Ashanti', value: 9850 }, { label: 'Northern', value: 3950 }];
const fix = (over: Record<string, unknown> = {}) => ({
  id: 'f1', type: 'chart_fix', question: 'Fix this chart.', options: [],
  chart: { type: 'column', zero: false, data: DATA },
  correctAnswer: fixRulesAnswer({ types: ['bar', 'column'], stacked: 'any', zero: 'on', sorted: 'on', labels: 'any' }),
  ...over,
});
const find = (over: Record<string, unknown> = {}) => ({
  id: 'n1', type: 'chart_find', question: 'Which region sold least?', options: [],
  chart: { type: 'column', data: DATA }, correctAnswer: 'Northern', ...over,
});
const answer = (type: string, zero: boolean, sorted: boolean, labels = false, stacked = false) => settingsAnswer({ type: type as never, stacked, zero, sorted, labels });

describe('fix the chart', () => {
  it('passes only a chart that meets every rule', () => {
    expect(isAnswerRight(fix(), answer('bar', true, true))).toBe(true);
    expect(isAnswerRight(fix(), answer('bar', true, true, true))).toBe(true);   // labels: either
    expect(isAnswerRight(fix(), answer('bar', false, true))).toBe(false);       // axis still cut off
    expect(isAnswerRight(fix(), answer('pie', true, true))).toBe(false);        // pie has no axis, and is not allowed
    expect(isAnswerRight(fix(), 'not json')).toBe(false);
  });

  it('does not hold a pie or donut to the axis rule, since they have no value axis', () => {
    const toPie = fix({ correctAnswer: fixRulesAnswer({ types: ['pie'], stacked: 'any', zero: 'on', sorted: 'any', labels: 'any' }) });
    expect(isAnswerRight(toPie, answer('pie', false, false))).toBe(true);
    expect(isAnswerRight(toPie, answer('column', true, false))).toBe(false);
  });

  it('is ready to publish, and flags a start chart that is already fixed', () => {
    expect(itemIssues(fix(), 1)).toEqual([]);
    const already = fix({ chart: { type: 'bar', sorted: true, data: DATA } });
    expect(itemIssues(already, 1).map(i => i.flag)).toContain('Nothing to fix');
    expect(itemIssues(fix({ correctAnswer: fixRulesAnswer({ ...DEFAULT_FIX_RULES, types: [] }) }), 1).map(i => i.flag)).toContain('No chart type');
  });

  it('writes the rules and a learner chart out for answer reviews', () => {
    expect(fixRulesText({ types: ['bar', 'column'], stacked: 'any', zero: 'on', sorted: 'any', labels: 'off' })).toBe('Bar or Column, axis starts at zero, no value labels');
    expect(settingsText(answer('column', false, true))).toBe('Column, axis starts at zero off, largest first on, value labels off');
  });

  it('builds a fixed chart that passes and keeps what the rules leave open', () => {
    const rules = { types: ['bar', 'column'] as ('bar' | 'column')[], stacked: 'any' as const, zero: 'on' as const, sorted: 'on' as const, labels: 'any' as const };
    const fixed = fixedSettings(rules, { type: 'donut', stacked: false, zero: false, sorted: false, labels: true });
    expect(fixed).toEqual({ type: 'bar', stacked: false, zero: true, sorted: true, labels: true });
    expect(fixPasses(rules, fixed)).toBe(true);
    expect(fixedSettings(rules, { type: 'column', stacked: false, zero: false, sorted: true, labels: false }).type).toBe('column');
  });

  it('leaves the axis out of the right answer when only pie or donut counts', () => {
    expect(fixRulesText({ types: ['pie'], stacked: 'any', zero: 'on', sorted: 'any', labels: 'on' })).toBe('Pie, value labels on');
  });

  it('judges stacking only on charts with several series, and never on lines', () => {
    const SERIES = [{ label: 'Jan', value: 4, values: [4, 6] }, { label: 'Feb', value: 5, values: [5, 3] }];
    const unstack = fix({
      chartSeries: ['Online', 'Store'], chart: { type: 'column', stacked: true, data: SERIES },
      correctAnswer: fixRulesAnswer({ types: ['column', 'bar', 'line'], stacked: 'off', zero: 'on', sorted: 'any', labels: 'any' }),
    });
    expect(itemIssues(unstack, 1)).toEqual([]);
    expect(isAnswerRight(unstack, answer('column', true, false, false, true))).toBe(false);
    expect(isAnswerRight(unstack, answer('column', true, false))).toBe(true);
    expect(isAnswerRight(unstack, answer('line', true, false, false, true))).toBe(true);  // lines never stack
    expect(fixRulesText(parseFixRules(unstack.correctAnswer))).toBe('Column or Bar or Line, series not stacked, axis starts at zero');
    expect(settingsText(answer('bar', true, false, false, true))).toBe('Bar, stack the series on, axis starts at zero on, largest first off, value labels off');
    // Rules from before stacking existed still parse, with stacking left open.
    expect(parseFixRules(JSON.stringify({ types: ['bar'], zero: 'on' })).stacked).toBe('any');
  });

  it('flags pie charts and unnamed series when there are several series', () => {
    const SERIES = [{ label: 'Jan', value: 4, values: [4, 6] }, { label: 'Feb', value: 5, values: [5, 3] }];
    const flags = (over: Record<string, unknown>) => itemIssues(find({ chart: { type: 'column', data: SERIES }, correctAnswer: 'Jan', chartSeries: ['Online', 'Store'], ...over }), 1).map(i => i.flag);
    expect(flags({})).toEqual([]);
    expect(flags({ chart: { type: 'pie', data: SERIES } })).toContain('Pie with series');
    expect(flags({ chartSeries: ['Online', 'Online'] })).toContain('Series name');
    expect(flags({ chartSeries: ['Online'] })).toContain('Series count');
    expect(flags({ chart: { type: 'column', data: [{ label: 'Jan', value: 1, values: [1, -2] }, SERIES[1]] } })).toContain('Negative value');
  });

  it('keeps the rules out of certification exams', () => {
    const [safe] = sanitizeExamQuestions([fix()]);
    expect(safe.correctAnswer).toBeUndefined();
    expect(safe.chart.data).toHaveLength(3);
  });
});

describe('find on the chart', () => {
  it('is right only for the marked label, or every marked label when there are several', () => {
    expect(isAnswerRight(find(), 'Northern')).toBe(true);
    expect(isAnswerRight(find(), 'Accra')).toBe(false);
    const many = find({ multiSelect: true, correctAnswer: 'Accra|||Ashanti' });
    expect(isAnswerRight(many, 'Ashanti|||Accra')).toBe(true);
    expect(isAnswerRight(many, 'Accra')).toBe(false);
  });

  it('needs a marked answer that is still in the data, and unique labels', () => {
    expect(itemIssues(find(), 1)).toEqual([]);
    expect(itemIssues(find({ correctAnswer: '' }), 1).map(i => i.flag)).toContain('No correct answer');
    expect(itemIssues(find({ correctAnswer: 'Volta' }), 1).map(i => i.flag)).toContain('No correct answer');
    expect(itemIssues(find({ chart: { type: 'column', data: [...DATA, { label: 'Accra', value: 1 }] } }), 1).map(i => i.flag)).toContain('Repeated label');
    expect(itemIssues(find({ chart: { type: 'column', data: [...DATA, { label: 'Volta', value: -5 }] } }), 1).map(i => i.flag)).toContain('Negative value');
  });
});
