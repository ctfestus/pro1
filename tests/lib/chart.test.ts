import { describe, expect, it } from 'vitest';
import { chartInk, chartLayout, chartRows, chartScale, chartSummary, parseChartTable, reshapeSeries } from '@/lib/chart';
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
    expect(chartLayout({ type: 'line' }, DATA, ink, null).paths.map(p => p.d)).toEqual([expect.stringMatching(/^M/)]);
    const area = chartLayout({ type: 'area' }, DATA, ink, null).paths;
    expect(area[0].d).toMatch(/Z$/);
    expect(area[1].stroke).toBe(ink.series);
  });

  const SALES = [
    { label: 'Jan', value: 40, values: [40, 30] }, { label: 'Feb', value: 20, values: [20, 60] }, { label: 'Mar', value: 50, values: [50, 10] },
  ];
  const SERIES = ['Online', 'Store'];

  it('groups or stacks two series, one colour each, with a legend and every series in the tooltip', () => {
    const grouped = chartLayout({ type: 'column' }, SALES, ink, null, SERIES);
    expect(grouped.legend).toEqual([{ name: 'Online', color: ink.cat[0] }, { name: 'Store', color: ink.cat[1] }]);
    expect(grouped.marks.filter(m => m.part).map(m => m.bg)).toEqual([ink.cat[0], ink.cat[1], ink.cat[0], ink.cat[1], ink.cat[0], ink.cat[1]]);
    expect(grouped.tips.Feb.rows).toEqual([{ name: 'Online', color: ink.cat[0], value: 20 }, { name: 'Store', color: ink.cat[1], value: 60 }]);
    expect(grouped.tips.Feb.total).toBeUndefined();
    const stacked = chartLayout({ type: 'bar', stacked: true }, SALES, ink, null, SERIES);
    expect(stacked.tips.Feb.total).toBe(80);
    // One outline box per category, so find-on-the-chart picks the whole category.
    expect(stacked.marks.filter(m => m.box).map(m => m.region)).toEqual(['Jan', 'Feb', 'Mar']);
  });

  it('drops gridlines and the axis line when gridlines are off, rounding bars at both ends', () => {
    const lines = (l: ReturnType<typeof chartLayout>) => l.marks.filter(m => m.bg === ink.axis || m.bg === ink.grid);
    const bars = (l: ReturnType<typeof chartLayout>) => l.marks.filter(m => m.region && !m.box && !m.hit).map(m => m.radius);
    expect(lines(chartLayout({ type: 'column' }, DATA, ink, null)).length).toBeGreaterThan(1);
    expect(bars(chartLayout({ type: 'column' }, DATA, ink, null))[0]).toBe('4px 4px 0 0');
    const col = chartLayout({ type: 'column', grid: false }, DATA, ink, null);
    expect(lines(col)).toEqual([]);
    expect(new Set(bars(col))).toEqual(new Set(['4px']));
    expect(lines(chartLayout({ type: 'bar', grid: false }, DATA, ink, null))).toEqual([]);
    expect(lines(chartLayout({ type: 'line', grid: false }, DATA, ink, null))).toEqual([]);
    // Stacked: the first part is round at the base, the last at the outer end, the seams stay square.
    const stack = chartLayout({ type: 'bar', stacked: true, grid: false }, SALES, ink, null, SERIES);
    expect(lines(stack)).toEqual([]);
    expect(stack.marks.filter(m => m.part).slice(0, 2).map(m => m.radius)).toEqual(['4px 0px 0px 4px', '0px 4px 4px 0px']);
    expect(chartLayout({ type: 'column', stacked: true }, SALES, ink, null, SERIES).marks.filter(m => m.part).slice(0, 2).map(m => m.radius))
      .toEqual(['0px 0px 0px 0px', '4px 4px 0px 0px']);
  });

  it('sorts several series by their total and never stacks lines', () => {
    const sorted = chartLayout({ type: 'column', sorted: true, stacked: true }, SALES, ink, null, SERIES);
    expect(sorted.marks.filter(m => m.box).map(m => m.region)).toEqual(['Feb', 'Jan', 'Mar']);
    expect(chartLayout({ type: 'line', stacked: true }, SALES, ink, null, SERIES).tips.Jan.total).toBeUndefined();
    const areas = chartLayout({ type: 'area', stacked: true }, SALES, ink, null, SERIES).paths;
    expect(areas.filter(p => p.fill)).toHaveLength(2);
    expect(areas.filter(p => p.stroke)).toHaveLength(2);
  });

  it('adds and removes series, keeping value as the first series', () => {
    const three = reshapeSeries(SALES, 2, 2);
    expect(three[0]).toEqual({ label: 'Jan', value: 40, values: [40, 30, 0] });
    expect(reshapeSeries(SALES, 2, 0)[1]).toEqual({ label: 'Feb', value: 60 });
    expect(reshapeSeries([{ label: 'A', value: 5 }], 1, 1)[0]).toEqual({ label: 'A', value: 5, values: [5, 0] });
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

describe('pie and donut slices', () => {
  const ink = chartInk(false, '#ffffff');
  const rows = [{ label: 'A', value: 50 }, { label: 'B', value: 30 }, { label: 'C', value: 20 }];

  it('draws one wedge per slice, outlined in the card colour so dividers are even', () => {
    const l = chartLayout({ type: 'pie' }, rows, ink, null);
    expect(l.paths.map(p => p.region)).toEqual(['A', 'B', 'C']);
    expect(l.paths.every(p => p.stroke === ink.card && p.fill)).toBe(true);
    expect(l.marks.some(m => String(m.bg).includes('gradient'))).toBe(false);
  });

  it('draws a single slice as a whole circle with no divider', () => {
    const [p] = chartLayout({ type: 'donut' }, [{ label: 'A', value: 10 }], ink, null).paths;
    expect(p.stroke).toBeUndefined();
  });
});
