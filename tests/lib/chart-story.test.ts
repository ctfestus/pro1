import { describe, expect, it } from 'vitest';
import {
  FIRST_SERIES, STORY_CHART_TYPES, defaultStoryChart, finishReview, normalizeStoryChart, storyAnchors, storyFacts, storyInk, storyLayout,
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
      expect(layout.marks.length, type).toBeGreaterThan(0);
      for (const r of ROWS) expect(spots[r.label], `${type} ${r.label}`).toBeDefined();
    }
  });

  it('clusters two series side by side, one mark each per label', () => {
    const { layout } = storyLayout(chart({ type: 'column' }), ROWS, SERIES, ink);
    expect(layout.marks.filter(m => m.region === FIRST_SERIES)).toHaveLength(6);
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

  it('orders points by topic and scores the share marked Good', () => {
    const r = finishReview({ said: 'x', landed: true }, [
      { topic: 'story', ok: true, text: 's', at: 'title' },
      { topic: 'choice', ok: false, text: 'c', at: 'plot' },
      { topic: 'honesty', ok: true, text: 'h', at: 'axis' },
      { topic: 'clutter', ok: true, text: 'k', at: 'frame' },
    ], 70);
    expect(r.points.map(p => p.topic)).toEqual(['choice', 'honesty', 'clutter', 'story']);
    expect(r.score).toBe(75);
    expect(r.passed).toBe(true);
  });
});
