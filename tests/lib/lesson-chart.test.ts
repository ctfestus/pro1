import { describe, expect, it } from 'vitest';
import { normalizeLessonChart, starterLessonChart } from '@/lib/lesson-chart';

describe('lesson chart item colours', () => {
  it('keeps grey or any hex on single items, and drops anything else', () => {
    const d = starterLessonChart();
    d.charts[0].spec.fills = { Ashanti: '#f43f5e', Volta: 'grey', Central: '#123abc' };
    const raw = JSON.parse(JSON.stringify(d));
    raw.charts[0].spec.fills = { ...raw.charts[0].spec.fills, Eastern: 'red', Western: 7, '': '#ffffff' };
    expect(normalizeLessonChart(raw).charts[0].spec.fills).toEqual({ Ashanti: '#f43f5e', Volta: 'grey', Central: '#123abc' });
  });

  it('reads a saved chart with no item colours as none', () => {
    const raw = JSON.parse(JSON.stringify(starterLessonChart()));
    delete raw.charts[0].spec.fills;
    expect(normalizeLessonChart(raw).charts[0].spec.fills).toEqual({});
  });
});
