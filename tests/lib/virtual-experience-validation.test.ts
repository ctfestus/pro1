import { describe, expect, it } from 'vitest';
import { validateVirtualExperienceForPublish } from '@/lib/virtual-experience-validation';

const validConfig = () => ({
  company: 'AFC',
  role: 'Financial Analyst',
  tagline: 'Build a decision-ready model.',
  modules: [{
    id: 'm1',
    title: 'Analysis',
    lessons: [{
      id: 'l1',
      title: 'Review the data',
      body: '<p>Read the brief.</p>',
      requirements: [{ id: 'r1', type: 'task', label: 'Complete the analysis', description: '' }],
    }],
  }],
});

describe('validateVirtualExperienceForPublish', () => {
  it('accepts a complete experience', () => {
    expect(validateVirtualExperienceForPublish(validConfig())).toEqual([]);
  });

  it('rejects empty experiences', () => {
    const issues = validateVirtualExperienceForPublish({ modules: [] });
    expect(issues.map(issue => issue.message)).toEqual(expect.arrayContaining([
      'Add the company or organization name.',
      'Add the learner role.',
      'Add a short experience tagline.',
      'Add at least one module.',
    ]));
  });

  it('rejects incomplete multiple-choice and decision tasks', () => {
    const config: any = validConfig();
    config.modules[0].lessons[0].requirements = [
      { id: 'mcq', type: 'mcq', label: 'Choose', description: '', options: ['Only'], correctAnswer: '' },
      { id: 'decision', type: 'decision', label: 'Decide', description: '', options: ['A', 'B'], correctAnswer: 'C' },
    ];
    const messages = validateVirtualExperienceForPublish(config).map(issue => issue.message);
    expect(messages.some(message => message.includes('at least two answer options'))).toBe(true);
    expect(messages.some(message => message.includes('valid correct answer'))).toBe(true);
    expect(messages.some(message => message.includes('recommended path'))).toBe(true);
  });

  it('reads every AI review pass mark out of 100, as the graders score', () => {
    const withScore = (type: string, minScore: number) => {
      const config: any = validConfig();
      config.modules[0].lessons[0].requirements = [{ id: 'r', type, label: 'Review', description: '', minScore }];
      return validateVirtualExperienceForPublish(config).map(issue => issue.message);
    };
    for (const type of ['code_review', 'excel_review', 'dashboard_critique', 'document_review']) {
      expect(withScore(type, 70)).toEqual([]);
      expect(withScore(type, 101).some(message => message.includes('invalid minimum score'))).toBe(true);
    }
  });

  it('checks a chart review pass mark and its data lightly', () => {
    const chartTask = (patch: Record<string, unknown>) => {
      const config: any = validConfig();
      config.modules[0].lessons[0].requirements = [{
        id: 'c', type: 'chart_story', label: 'Chart it', description: '', chartSeries: ['Before', 'After'],
        chartRows: [{ label: 'North', value: 2, values: [2, 4] }], ...patch,
      }];
      return validateVirtualExperienceForPublish(config).map(issue => issue.message);
    };
    expect(chartTask({})).toEqual([]);
    expect(chartTask({ minScore: 70 })).toEqual([]);
    expect(chartTask({ minScore: 101 }).some(m => m.includes('invalid minimum score'))).toBe(true);
    expect(chartTask({ chartSeries: [] }).some(m => m.includes('one to four value columns'))).toBe(true);
    expect(chartTask({ chartSeries: ['A', 'B', 'C', 'D', 'E'] }).some(m => m.includes('one to four value columns'))).toBe(true);
    expect(chartTask({ chartRows: Array.from({ length: 13 }, (_, i) => ({ label: `R${i}`, value: i })) }).some(m => m.includes('at most 12 rows'))).toBe(true);
    expect(chartTask({ chartRows: [{ label: 'North', value: 2, values: [2, 'x'] }] }).some(m => m.includes('not a number'))).toBe(true);
    expect(chartTask({ chartRows: [] }).some(m => m.includes('needs data to chart'))).toBe(true);
    expect(chartTask({ chartSeries: ['Before', ' '] }).some(m => m.includes('Name every value column'))).toBe(true);
    expect(chartTask({ chartRows: [{ label: 'North', value: -1, values: [-1, 4] }] }).some(m => m.includes('Chart values must be zero or more'))).toBe(true);
    expect(chartTask({ chartRows: [{ label: 'North', value: 2, values: [2, 4] }, { label: 'north ', value: 3, values: [3, 5] }] })
      .some(m => m.includes('Row labels must be different'))).toBe(true);
  });

  it('checks the optional answer key of a chart learners bring their own data to', () => {
    const withChart = (patch: Record<string, unknown>) => {
      const config: any = validConfig();
      config.modules[0].lessons[0].requirements.push({ id: 'c', type: 'chart_story', label: 'Chart it', description: '', chartSeries: ['Sales'], chartSource: 'task', chartRows: [], ...patch });
      return validateVirtualExperienceForPublish(config).map(issue => issue.message);
    };
    // No key, or rows without a label: the review checks the chart only.
    expect(withChart({})).toEqual([]);
    expect(withChart({ chartRows: [{ label: '', value: 0 }] })).toEqual([]);
    expect(withChart({ chartRows: [{ label: 'North', value: 4 }, { label: 'South', value: 0 }] })).toEqual([]);
    expect(withChart({ chartRows: [{ label: 'North', value: 0 }, { label: 'South', value: 0 }] }).some(m => m.includes('Enter the correct numbers'))).toBe(true);
    expect(withChart({ chartSeries: ['Q1', 'Q2', 'Q3', 'Q4'] })).toEqual([]);
    expect(withChart({ chartSeries: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'] }).some(m => m.includes('one to four value columns'))).toBe(true);
  });

  it('only accepts web links for the dataset and solution links learners open', () => {
    const config: any = validConfig();
    config.dataset = { filename: 'data.csv', description: '', url: 'javascript:alert(1)' };
    config.modules[0].solutionVideo = 'data:text/html,x';
    const messages = validateVirtualExperienceForPublish(config).map(issue => issue.message);
    expect(messages).toContain('The dataset link must be a web address (https://...).');
    expect(messages.some(message => message.includes('solution link must be a web address'))).toBe(true);

    config.dataset.url = 'https://example.com/data.csv';
    config.modules[0].solutionVideo = 'https://youtu.be/abc';
    expect(validateVirtualExperienceForPublish(config)).toEqual([]);
  });
});
