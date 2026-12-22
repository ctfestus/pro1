import { describe, expect, it } from 'vitest';
import { chartRows, chartSummary, parseChartTable, reshapeSeries } from '@/lib/chart';
import { compareAnswerName, compareCardFilled, newCompareCard } from '@/lib/compare';
import { itemIssues } from '@/lib/course-validation';

const DATA = [
  { label: 'Accra', value: 12400 }, { label: 'Ashanti', value: 9850 }, { label: 'Western', value: 7300 },
  { label: 'Eastern', value: 5120 }, { label: 'Central', value: 4680 }, { label: 'Northern', value: 3950 },
];

describe('chart cards', () => {
  const SALES = [
    { label: 'Jan', value: 40, values: [40, 30] }, { label: 'Feb', value: 20, values: [20, 60] }, { label: 'Mar', value: 50, values: [50, 10] },
  ];
  it('adds and removes series, keeping value as the first series', () => {
    const three = reshapeSeries(SALES, 2, 2);
    expect(three[0]).toEqual({ label: 'Jan', value: 40, values: [40, 30, 0] });
    expect(reshapeSeries(SALES, 2, 0)[1]).toEqual({ label: 'Feb', value: 60 });
    expect(reshapeSeries([{ label: 'A', value: 5 }], 1, 1)[0]).toEqual({ label: 'A', value: 5, values: [5, 0] });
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
    expect(parseChartTable('Region\tSales\nAccra\t12,400\nAshanti\t9850\n')).toEqual({ rows: [{ label: 'Accra', value: 12400 }, { label: 'Ashanti', value: 9850 }] });
    expect(parseChartTable('Accra, 12400').rows).toEqual([{ label: 'Accra', value: 12400 }]);
    expect(parseChartTable('Loss\t-300').rows).toEqual([{ label: 'Loss', value: -300 }]);
  });

  it('reads a pasted table with a header row as several named series', () => {
    expect(parseChartTable('Month\tOnline\tStore 2025\nJan\t40\t30\nFeb\t20\t60')).toEqual({
      series: ['Online', 'Store 2025'],
      rows: [{ label: 'Jan', value: 40, values: [40, 30] }, { label: 'Feb', value: 20, values: [20, 60] }],
    });
    expect(parseChartTable('Jan\t1\t2\t3').series).toEqual(['Series 1', 'Series 2', 'Series 3']);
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
