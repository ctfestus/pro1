import { describe, expect, it } from 'vitest';
import { FIRST_SERIES, LAST_SERIES, defaultStoryChart, firstItem, normalizeStoryChart, storyFacts, storyInk, type StoryChart } from '@/lib/chart-story';
import { isPicked, regionOf, storyDrawing } from '@/lib/story-makeover';
import type { ChartRow } from '@/lib/course-schema';

const SERIES = ['2025', '2026'];
const ROWS: ChartRow[] = [['Greater Accra', 380, 412], ['Ashanti', 240, 268], ['Central', 70, 88]]
  .map(([label, a, b]) => ({ label: label as string, value: a as number, values: [a as number, b as number] }));
const ink = storyInk(false, '#ffffff');
const chart = (patch: Partial<StoryChart> = {}): StoryChart => ({ ...defaultStoryChart(2, 'Loans'), ...patch });

describe('storyDrawing', () => {
  it('hands both series to the makeover engine, clustered or stacked', () => {
    const d = storyDrawing(chart(), ROWS, SERIES, ink);
    expect(d.two).toBe(true);
    expect(d.multi).toEqual({ names: ['2025', '2026'], vals: [[380, 412], [240, 268], [70, 88]], stacked: false });
    expect(storyDrawing(chart({ stacked: true }), ROWS, SERIES, ink).multi?.stacked).toBe(true);
  });

  it('colours the first series orange and the last blue, with one mark of either coloured over its series', () => {
    const d = storyDrawing(chart({ colors: { [firstItem('Ashanti')]: 'grey', Central: 'green' } }), ROWS, SERIES, ink);
    expect(d.markFill?.('Greater Accra', 0)).toBe(ink.pal.orange);
    expect(d.markFill?.('Ashanti', 0)).toBe(ink.pal.grey);
    expect(d.markFill?.('Greater Accra', 1)).toBe(ink.pal.blue);
    expect(d.markFill?.('Central', 1)).toBe(ink.pal.green);
  });

  it('draws one series from the last shown, with picked colours as fills', () => {
    const d = storyDrawing(chart({ show: [1], colors: { Central: 'orange' } }), ROWS, SERIES, ink);
    expect(d.two).toBe(false);
    expect(d.multi).toBeUndefined();
    expect(d.data.rows.map(r => r.v)).toEqual([412, 268, 88]);
    expect(d.spec.fills).toEqual({ Central: ink.pal.orange });
  });

  it('draws the line in the series colour, which one recoloured point does not change', () => {
    const colors = { [LAST_SERIES]: 'green', 'Greater Accra': 'green', Ashanti: 'red', Central: 'green' } as const;
    const one = storyDrawing(chart({ type: 'line', show: [1], colors }), ROWS, SERIES, ink);
    expect(one.spec.tint).toBe(ink.pal.green);
    expect(one.spec.fills?.Ashanti).toBe(ink.pal.red);
    const two = storyDrawing(chart({ type: 'line', colors }), ROWS, SERIES, ink);
    expect(two.spec.seriesFills?.['2026']).toBe(ink.pal.green);
    expect(storyDrawing(chart({ type: 'line', show: [1] }), ROWS, SERIES, ink).spec.tint).toBe(ink.pal.blue);
  });

  it('shows one series on a treemap, funnel or waterfall even with two ticked', () => {
    for (const type of ['treemap', 'funnel', 'waterfall'] as const) {
      const d = storyDrawing(chart({ type }), ROWS, SERIES, ink);
      expect(d.two, type).toBe(false);
      expect(d.data.rows[0].v, type).toBe(412);
      expect(storyFacts(chart({ type }), ROWS, SERIES).seriesShown, type).toEqual(['2026']);
    }
  });

  it('puts the first series across and the second up on a scatter', () => {
    const d = storyDrawing(chart({ type: 'scatter' }), ROWS, SERIES, ink);
    expect(d.data.rows[0]).toMatchObject({ x: 380, v: 412 });
    expect(d.data).toMatchObject({ xName: '2025', valueName: '2026' });
  });

  it('pins the annotation to its label, whichever series it was written on', () => {
    expect(storyDrawing(chart({ note: { label: firstItem('Ashanti'), text: 'Up' } }), ROWS, SERIES, ink).spec).toMatchObject({ note: 'Up', noteOn: 'Ashanti' });
  });

  it('keeps the new chart types when a chart is saved', () => {
    expect(normalizeStoryChart({ type: 'treemap' }, 2).type).toBe('treemap');
    expect(normalizeStoryChart({ type: 'table' }, 2).type).toBe('column');
  });
});

describe('selecting marks drawn by the makeover engine', () => {
  it('maps a click to the selection it makes: the first series is firstItem', () => {
    expect(regionOf(true, 'Ashanti', 0)).toBe(firstItem('Ashanti'));
    expect(regionOf(true, 'Ashanti', 1)).toBe('Ashanti');
    expect(regionOf(false, 'Ashanti')).toBe('Ashanti');
  });

  it('outlines a whole series or one mark, never the other series', () => {
    expect(isPicked(FIRST_SERIES, true, 'Ashanti', 0)).toBe(true);
    expect(isPicked(FIRST_SERIES, true, 'Ashanti', 1)).toBe(false);
    expect(isPicked(LAST_SERIES, true, 'Ashanti', 1)).toBe(true);
    expect(isPicked(LAST_SERIES, false, 'Ashanti')).toBe(true);
    expect(isPicked(firstItem('Ashanti'), true, 'Ashanti', 0)).toBe(true);
    expect(isPicked(firstItem('Ashanti'), true, 'Central', 0)).toBe(false);
    expect(isPicked('Ashanti', true, 'Ashanti', 0)).toBe(false);
    expect(isPicked('Ashanti', true, 'Ashanti', 1)).toBe(true);
    expect(isPicked(null, true, 'Ashanti', 1)).toBe(false);
  });
});
