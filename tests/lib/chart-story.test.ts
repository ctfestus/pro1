import { describe, expect, it } from 'vitest';
import {
  FIRST_SERIES, LAST_SERIES, STORY_CHART_TYPES, firstItem, nextSelection, defaultStoryChart, finishReview, normalizeStoryChart, storyAnchors, storyFacts, storyInk, storyLayout,
  type StoryChart,
} from '@/lib/chart-story';
import type { ChartRow } from '@/lib/course-schema';

const SERIES = ['Before March', 'After March'];
const ROWS: ChartRow[] = [
  ['Greater Accra', 3.0, 3.1], ['Ashanti', 2.7, 2.8], ['Western', 2.5, 2.6], ['Eastern', 2.4, 2.4], ['Central', 2.2, 2.2], ['Northern', 2.3, 4.0],
].map(([label, a, b]) => ({ label: label as string, value: a as number, values: [a as number, b as number] }));
const ink = storyInk(false, '#ffffff');
const chart = (patch: Partial<StoryChart> = {}): StoryChart => ({ ...defaultStoryChart(2, 'Sales per agent by region'), ...patch });

describe('storyLayout', () => {
  it('draws every chart type, with a spot for each label', () => {
    for (const { value: type } of STORY_CHART_TYPES) {
      const { layout, spots } = storyLayout(chart({ type }), ROWS, SERIES, ink);
      expect(layout.marks.length + layout.paths.length, type).toBeGreaterThan(0);
      for (const r of ROWS) expect(spots[r.label], `${type} ${r.label}`).toBeDefined();
    }
  });

  it('clusters two series side by side, one mark each per label', () => {
    const { layout } = storyLayout(chart({ type: 'column' }), ROWS, SERIES, ink);
    expect(layout.marks.filter(m => m.region?.startsWith(FIRST_SERIES + ':'))).toHaveLength(6);
    expect(layout.marks.filter(m => m.region === 'Northern')).toHaveLength(1);
    expect(layout.legend?.map(l => l.name)).toEqual(SERIES);
  });

  it('puts the annotation next to its label and pins the note there', () => {
    const { note, spots } = storyLayout(chart({ type: 'bar', note: { label: 'Northern', text: 'The only region with the training' } }), ROWS, SERIES, ink);
    expect(note?.text).toBe('The only region with the training');
    expect(spots.note).not.toEqual(spots.plot);
  });

  it('draws a dashed no-change line on a scatter', () => {
    const { layout } = storyLayout(chart({ type: 'scatter' }), ROWS, SERIES, ink);
    expect(layout.paths.some(p => p.dash)).toBe(true);
  });
});

describe('storyFacts', () => {
  it('works out the lie factor for a bar axis that does not start at zero', () => {
    const f = storyFacts(chart({ show: [1], axisMin: 2 }), ROWS, SERIES);
    // smallest value 2.2, axis at 2: 2.2 / 0.2 = 11
    expect(f.lieFactor).toBe(11);
  });

  it('counts every bar drawn: stack totals when stacked, each series when clustered', () => {
    const two = (a: number[], b: number[]): ChartRow[] => [{ label: 'A', value: a[0], values: a }, { label: 'B', value: b[0], values: b }];
    // Stack totals 70 and 100, axis at 50: 70 / 20 = 3.5
    expect(storyFacts(chart({ stacked: true, axisMin: 50 }), two([60, 10], [80, 20]), SERIES).lieFactor).toBe(3.5);
    // Smallest of all four bars is 60, axis at 50: 60 / 10 = 6
    expect(storyFacts(chart({ axisMin: 50 }), two([60, 100], [80, 120]), SERIES).lieFactor).toBe(6);
  });

  it('names the bars an axis start cuts to nothing', () => {
    const rows: ChartRow[] = [{ label: 'Small', value: 3 }, { label: 'Big', value: 10 }];
    const f = storyFacts({ ...defaultStoryChart(1, 'x'), axisMin: 5 }, rows, ['Sales']);
    expect(f.hiddenBars).toEqual(['Small']);
    expect(f.lieFactor).toBe(2);
    expect(storyFacts(defaultStoryChart(1, 'x'), rows, ['Sales']).hiddenBars).toEqual([]);
  });

  it('has no lie factor for a line, which shows values by position', () => {
    expect(storyFacts(chart({ type: 'line', axisMin: 2 }), ROWS, SERIES).lieFactor).toBeNull();
  });

  it('finds the one highlighted label against grey', () => {
    const grey = Object.fromEntries(ROWS.map(r => [r.label, 'grey' as const]));
    const f = storyFacts(chart({ colors: { ...grey, Northern: 'orange' } }), ROWS, SERIES);
    expect(f.highlight).toEqual({ label: 'Northern', color: 'orange', restGrey: true });
    expect(f.defaultColours).toBe(false);
  });

  it('lists values that differ from the correct result', () => {
    const entered = ROWS.map(r => (r.label === 'Northern' ? { ...r, values: [2.3, 4.5] } : r));
    expect(storyFacts(chart(), entered, SERIES, ROWS).wrongValues).toEqual([{ label: 'Northern', series: 'After March', entered: 4.5, correct: 4 }]);
  });

  it('allows for rounding to the correct result\'s decimals', () => {
    const key = [{ label: 'Deposits', value: 513.6 }];
    expect(storyFacts(chart(), [{ label: 'Deposits', value: 513.62 }], ['Value'], key).wrongValues).toEqual([]);
    expect(storyFacts(chart(), [{ label: 'Deposits', value: 513.65 }], ['Value'], key).wrongValues).toHaveLength(1);
  });

  it('lists labels in the correct result that the chart leaves out', () => {
    const entered = ROWS.filter(r => r.label !== 'Central');
    expect(storyFacts(chart(), entered, SERIES, ROWS).wrongValues).toEqual([
      { label: 'Central', series: 'Before March', entered: null, correct: 2.2 },
      { label: 'Central', series: 'After March', entered: null, correct: 2.2 },
    ]);
  });

  it('reads pie colours as the layout draws them: uncoloured slices take the categorical colours', () => {
    const pie = storyFacts(chart({ type: 'pie' }), ROWS, SERIES);
    expect(pie.coloursUsed).toBe(6);
    expect(pie.highlight).toBeNull();
    const grey = Object.fromEntries(ROWS.slice(1).map(r => [r.label, 'grey' as const]));
    // Greater Accra is the first slice, so uncoloured it is drawn blue against the grey.
    expect(storyFacts(chart({ type: 'pie', colors: grey }), ROWS, SERIES).highlight).toEqual({ label: 'Greater Accra', color: 'blue', restGrey: true });
  });

  it('gives the change between the two series for each label', () => {
    const f = storyFacts(chart(), ROWS, SERIES);
    expect(f.changeBetweenSeries.find(c => c.label === 'Northern')).toEqual({ label: 'Northern', from: 2.3, to: 4, change: 1.7, percent: 73.9 });
    expect(storyFacts(chart({ show: [1] }), ROWS, SERIES).changeBetweenSeries).toEqual([]);
  });

  it('names the software defaults and the non-data ink', () => {
    const f = storyFacts(chart(), ROWS, SERIES);
    expect(f.defaultColours).toBe(true);
    expect(f.nonDataInk).toEqual(['a border', 'a shaded background']);
  });
});

describe('normalizeStoryChart', () => {
  it('keeps a posted chart inside the allowed shapes', () => {
    const c = normalizeStoryChart({ type: 'radar', show: [5, 1, 1], axisMin: -3, colors: { Northern: 'purple', Ashanti: 'grey' }, note: { label: 'X', text: '' } }, 2);
    expect(c.type).toBe('column');
    expect(c.show).toEqual([1]);
    expect(c.axisMin).toBe(0);
    expect(c.colors).toEqual({ Ashanti: 'grey' });
    expect(c.note).toBeNull();
  });
});

describe('storyAnchors and finishReview', () => {
  it('offers the fixed anchors plus every label', () => {
    expect(storyAnchors(chart(), ROWS)).toEqual(expect.arrayContaining(['title', 'axis', 'reply', 'Northern']));
  });

  it('orders points by topic and adds the read weight to the share marked Good', () => {
    const r = finishReview({ said: 'x', landed: true }, [
      { topic: 'story', ok: true, text: 's', at: 'title' },
      { topic: 'choice', ok: false, text: 'c', at: 'plot' },
      { topic: 'honesty', ok: true, text: 'h', at: 'axis' },
      { topic: 'clutter', ok: true, text: 'k', at: 'frame' },
    ], 70);
    expect(r.points.map(p => p.topic)).toEqual(['choice', 'honesty', 'clutter', 'story']);
    expect(r.score).toBe(85);
    expect(r.passed).toBe(true);
  });

  it('a missed read cannot pass the default mark, even with every point Good', () => {
    const r = finishReview({ said: 'x', landed: false }, [
      { topic: 'story', ok: true, text: 's', at: 'title' },
      { topic: 'choice', ok: true, text: 'c', at: 'plot' },
    ], 70);
    expect(r.score).toBe(60);
    expect(r.passed).toBe(false);
  });
});

describe('selecting marks, as in Excel', () => {
  it('selects the whole series first, then the one mark, then nothing', () => {
    expect(nextSelection(null, 'Northern')).toBe(LAST_SERIES);
    expect(nextSelection(LAST_SERIES, 'Northern')).toBe('Northern');
    expect(nextSelection('Northern', 'Ashanti')).toBe('Ashanti');
    expect(nextSelection('Ashanti', 'Ashanti')).toBeNull();
    expect(nextSelection(null, firstItem('Northern'))).toBe(FIRST_SERIES);
    expect(nextSelection(FIRST_SERIES, firstItem('Northern'))).toBe(firstItem('Northern'));
  });

  it('moves to the other series as a whole when a mark there is clicked', () => {
    expect(nextSelection('Northern', firstItem('Ashanti'))).toBe(FIRST_SERIES);
    expect(nextSelection(firstItem('Ashanti'), 'Northern')).toBe(LAST_SERIES);
  });

  it('colours one mark of the first series over the series colour, and outlines only it', () => {
    const { layout } = storyLayout(chart({ colors: { [FIRST_SERIES]: 'grey', [firstItem('Northern')]: 'red' } }), ROWS, SERIES, ink, firstItem('Northern'));
    const firsts = layout.marks.filter(m => m.region?.startsWith(FIRST_SERIES + ':'));
    expect(firsts).toHaveLength(ROWS.length);
    expect(firsts.find(m => m.region === firstItem('Northern'))?.bg).toBe(ink.pal.red);
    expect(firsts.filter(m => m.bg === ink.pal.grey)).toHaveLength(ROWS.length - 1);
    expect(firsts.filter(m => m.ring)).toHaveLength(1);
  });

  it('gives every mark a tooltip, titled with its label', () => {
    for (const { value: type } of STORY_CHART_TYPES) {
      const { layout } = storyLayout(chart({ type }), ROWS, SERIES, ink);
      const regions = new Set([...layout.marks, ...layout.paths].map(m => m.region).filter(Boolean) as string[]);
      expect(regions.size, type).toBeGreaterThan(0);
      for (const r of regions) expect(layout.tips[r]?.title, `${type} ${r}`).toBe(r.startsWith(FIRST_SERIES + ':') ? r.slice(FIRST_SERIES.length + 1) : r);
    }
  });

  it('makes each pie slice its own region, outlining the picked one', () => {
    const { layout } = storyLayout(chart({ type: 'pie' }), ROWS, SERIES, ink, 'Ashanti');
    expect(layout.paths.filter(p => p.fill).map(p => p.region)).toEqual(ROWS.map(r => r.label));
    expect(layout.paths.filter(p => p.stroke === '#3E93FF').map(p => p.region)).toEqual(['Ashanti']);
    const all = storyLayout(chart({ type: 'pie' }), ROWS, SERIES, ink, LAST_SERIES).layout;
    expect(all.paths.filter(p => p.stroke === '#3E93FF')).toHaveLength(ROWS.length);
  });

  it('colours the note like the mark it was written on', () => {
    const last = storyLayout(chart({ type: 'column', note: { label: 'Ashanti', text: 'Up' } }), ROWS, SERIES, ink);
    expect(last.note?.color).toBe(ink.pal.blue);
    const first = storyLayout(chart({ type: 'column', note: { label: firstItem('Ashanti'), text: 'Up' } }), ROWS, SERIES, ink);
    expect(first.note?.color).toBe(ink.pal.orange);
    expect(first.note!.x).toBeLessThan(last.note!.x);
    expect(storyFacts(chart({ note: { label: firstItem('Northern'), text: 'Up' } }), ROWS, SERIES).note?.label).toBe('Northern');
  });

  it('charts the two picked columns of four', () => {
    const Q = ['Q1', 'Q2', 'Q3', 'Q4'];
    const rows = [{ label: 'North', value: 1, values: [1, 2, 3, 4] }, { label: 'South', value: 5, values: [5, 6, 7, 8] }];
    const { layout } = storyLayout(chart({ type: 'column', show: [2, 3] }), rows, Q, ink);
    expect(layout.tips.North.rows.map(r => [r.name, r.value])).toEqual([['Q3', 3], ['Q4', 4]]);
    expect(layout.legend?.map(l => l.name)).toEqual(['Q3', 'Q4']);
    expect(storyFacts(chart({ show: [2, 3] }), [{ ...rows[0], values: [1, 2, 9, 4] }, rows[1]], Q, rows).wrongValues)
      .toEqual([{ label: 'North', series: 'Q3', entered: 9, correct: 3 }]);
  });
});

