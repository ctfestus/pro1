import { describe, expect, it } from 'vitest';
import { lessonLegend, lessonPlot, questionPlot } from '@/lib/plot-spec';
import { normalizeLessonChart, starterLessonChart } from '@/lib/lesson-chart';

const ROWS = [{ label: ' Capital ', value: 40, values: [40, 30] }, { label: ' ', value: 9 }, { label: 'Coastal', value: 20, values: [20, 60] }];
const q = { type: 'chart_fix' as const, chartUnit: '$', compareChartUnit: 'million', chartSeries: ['Online', 'Store'] };

describe('question charts', () => {
  it('leaves out rows without a label and draws every series', () => {
    const p = questionPlot({ type: 'column', stacked: true, sorted: true }, ROWS, q, false);
    expect(p.rows).toEqual([{ l: 'Capital', v: [40, 30] }, { l: 'Coastal', v: [20, 60] }]);
    expect(p).toMatchObject({ names: ['Online', 'Store'], stacked: true, sort: 'desc', min: 0, unit: '$' });
  });

  it('draws one series on a pie, and cuts the axis only when told to', () => {
    expect(questionPlot({ type: 'pie' }, ROWS, q, false)).toMatchObject({ names: undefined, multi: true, rows: [{ v: [40] }, { v: [20] }] });
    expect(questionPlot({ type: 'bar', zero: false }, ROWS, q, false).min).toBe('cut');
  });

  it('takes the axis line off with the gridlines until it is set on its own', () => {
    expect(questionPlot({ type: 'column', grid: false }, ROWS, q, false)).toMatchObject({ grid: false, base: false });
    expect(questionPlot({ type: 'column', grid: false, axisLine: true }, ROWS, q, false)).toMatchObject({ grid: false, base: true });
  });

  it('uses the unit of the compare question on its cards', () => {
    expect(questionPlot({ type: 'bar' }, ROWS, { ...q, type: 'compare' }, false).unit).toBe('million');
  });
});

describe('lesson charts', () => {
  it('uses the course accent until the chart has its own colour', () => {
    const d = starterLessonChart();
    expect(lessonPlot(d, 0, '#10b981')).toMatchObject({ colour: '#10b981', min: 45 });
    d.charts[0].spec.tint = '#f43f5e';
    expect(lessonPlot(d, 0, '#10b981').colour).toBe('#f43f5e');
  });

  it('takes the axis line off with the gridlines until it is set on its own', () => {
    const d = starterLessonChart(), drawn = () => lessonPlot(normalizeLessonChart(d), 0, '#10b981');
    expect(drawn()).toMatchObject({ grid: true, base: true });
    d.charts[0].spec.grid = false;
    expect(drawn()).toMatchObject({ grid: false, base: false });
    d.charts[0].axisLine = true;
    expect(drawn()).toMatchObject({ grid: false, base: true });
    d.charts[0].spec.grid = true;
    d.charts[0].axisLine = false;
    expect(drawn()).toMatchObject({ grid: true, base: false });
  });

  it('keeps the axis lines of a scatter chart when only its gridlines are off', () => {
    const d = starterLessonChart();
    d.charts[0].spec = { ...d.charts[0].spec, type: 'scatter', grid: false };
    expect(lessonPlot(d, 0, '#10b981').base).toBe(true);
  });

  it('leaves the legend out for pies and for lines named at their ends', () => {
    const d = starterLessonChart(), at = (type: 'pie' | 'line' | 'column') => { d.charts[0].spec = { ...d.charts[0].spec, type, legend: true }; return lessonLegend(d, 0, lessonPlot(d, 0, '#10b981')); };
    d.table.columns.push({ name: 'Cost', unit: '' });
    expect(at('pie')).toBeNull();
    expect(at('line')).toBeNull();
    expect(at('column')?.names).toEqual(['Sales', 'Cost']);
  });
});
