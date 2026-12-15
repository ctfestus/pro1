import { describe, expect, it } from 'vitest';
import { normalizeLessonChart, starterLessonChart, withTable } from '@/lib/lesson-chart';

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

describe('lesson chart new table', () => {
  it('moves item colours to renamed items and drops those of removed items', () => {
    const d = starterLessonChart();
    d.charts[0].spec.fills = { Ashanti: 'grey', Central: '#f43f5e' };
    d.charts[1].spec.fills = { Ashanti: '#10b981' };
    const table = { ...d.table, rows: d.table.rows.filter(r => r.label !== 'Central').map(r => (r.label === 'Ashanti' ? { ...r, label: 'East' } : r)) };
    const next = withTable(d, table, new Map([['Ashanti', 'East']]));
    expect(next.charts[0].spec.fills).toEqual({ East: 'grey' });
    expect(next.charts[1].spec.fills).toEqual({ East: '#10b981' });
  });
});
