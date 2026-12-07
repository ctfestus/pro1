import { describe, expect, it } from 'vitest';
import { chartInk, chartLayout, chartRows, chartScale, chartSummary, parseChartRows } from '@/lib/chart';
import { compareAnswerName, compareCardFilled, newCompareCard } from '@/lib/compare';
import { itemIssues } from '@/lib/course-validation';

const DATA = [
  { label: 'Accra', value: 12400 }, { label: 'Ashanti', value: 9850 }, { label: 'Western', value: 7300 },
  { label: 'Eastern', value: 5120 }, { label: 'Central', value: 4680 }, { label: 'Northern', value: 3950 },
];
const ink = chartInk(false, '#ffffff');

describe('chart cards', () => {
  it('steps the value axis in round numbers from zero', () => {
    expect(chartScale([12400, 3950], true)).toEqual({ lo: 0, hi: 15000, ticks: [0, 5000, 10000, 15000] });
  });

  it('starts a truncated axis just under the smallest value', () => {
    const sc = chartScale(DATA.map(r => r.value), false);
    expect(sc.lo).toBeGreaterThan(0);
    expect(sc.lo).toBeLessThanOrEqual(3950 * 0.75);
    expect(sc.hi).toBeGreaterThanOrEqual(12400);
  });

  it('draws one mark per region and sorts largest first when asked', () => {
    const layout = chartLayout({ type: 'bar', sorted: true }, [...DATA].reverse(), ink, null);
    const bars = layout.marks.filter(m => m.region);
    expect(bars.map(m => m.region)).toEqual(DATA.map(r => r.label));
    expect(Object.keys(layout.tips)).toHaveLength(6);
  });

  it('draws a line path for line and area charts', () => {
    expect(chartLayout({ type: 'line' }, DATA, ink, null).line).toMatch(/^M/);
    expect(chartLayout({ type: 'area' }, DATA, ink, null).area).toMatch(/Z$/);
  });

  it('skips rows without a label and draws nothing with no data', () => {
    expect(chartLayout({ type: 'column' }, [{ label: ' ', value: 4 }], ink, null).marks).toEqual([]);
  });

  it('reads the chart out for screen readers, without values when they are hidden', () => {
    expect(chartSummary({ type: 'column', zero: false }, DATA.slice(0, 2), 'GHS')).toBe('Column chart, axis not from zero: Accra 12,400 GHS, Ashanti 9,850 GHS');
    expect(chartSummary({ type: 'column' }, DATA.slice(0, 2), 'GHS', true)).toBe('Column chart: Accra, Ashanti');
  });

  it('uses a card\'s own data only when the question turns it on', () => {
    const own = [{ label: 'Accra', value: 1 }];
    expect(chartRows({ compareChartData: DATA }, { type: 'bar', data: own })).toBe(DATA);
    expect(chartRows({ compareChartData: DATA, compareChartOwnData: true }, { type: 'bar', data: own })).toBe(own);
  });

  it('reads two columns pasted from Excel, skipping the header', () => {
    expect(parseChartRows('Region\tSales\nAccra\t12,400\nAshanti\t9850\n')).toEqual([{ label: 'Accra', value: 12400 }, { label: 'Ashanti', value: 9850 }]);
    expect(parseChartRows('Accra, 12400')).toEqual([{ label: 'Accra', value: 12400 }]);
    expect(parseChartRows('Loss\t-300')).toEqual([{ label: 'Loss', value: -300 }]);
  });

  it('names chart cards and needs two rows of data to publish', () => {
    const q = {
      id: 'q1', type: 'compare', question: 'Which chart fits?', options: [], correctAnswer: 'a', compareKind: 'chart',
      compareCards: [{ id: 'a', chart: { type: 'bar' } }, { id: 'b', chart: { type: 'pie' } }], compareChartData: DATA,
    };
    expect(compareAnswerName(q as never, 'b')).toBe('Chart 2');
    expect(compareCardFilled('chart', newCompareCard('chart'))).toBe(true);
    expect(itemIssues(q, 1)).toEqual([]);
    expect(itemIssues({ ...q, compareChartData: [{ label: 'Accra', value: 1 }] }, 1).map(i => i.flag)).toContain('Needs chart data');
  });
});
