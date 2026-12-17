import { describe, expect, it } from 'vitest';
import { route } from '@/lib/sql-diagram-layout';
import type { SQLRuntime } from '@/lib/sql-engine';
import type { TableLink } from '@/lib/sql-relationships';

type RuntimeTable = SQLRuntime['tables'][number];
type Card = { table: RuntimeTable; x: number; y: number; w: number; h: number };

const table = (tableName: string, ...columns: string[]): RuntimeTable => ({
  tableName,
  columns: columns.map(name => ({ name, type: 'INTEGER' })),
  rowCount: 10,
});

const link = (many: string, one: string): TableLink => {
  const [mt, mc] = many.split('.');
  const [ot, oc] = one.split('.');
  return { many: { table: mt, column: mc }, one: { table: ot, column: oc } };
};

// Straight stretches of an "M x y H x V y ..." path, as [fixed coordinate, from, to].
function segments(d: string) {
  const parts = d.match(/[MHV]|-?\d+(\.\d+)?/g)!;
  let x = 0;
  let y = 0;
  const vertical: number[][] = [];
  const horizontal: number[][] = [];
  for (let i = 0; i < parts.length; i++) {
    const cmd = parts[i];
    if (cmd === 'M') { x = +parts[++i]; y = +parts[++i]; }
    if (cmd === 'H') { const nx = +parts[++i]; horizontal.push([y, Math.min(x, nx), Math.max(x, nx)]); x = nx; }
    if (cmd === 'V') { const ny = +parts[++i]; vertical.push([x, Math.min(y, ny), Math.max(y, ny)]); y = ny; }
  }
  return { vertical, horizontal };
}

// Two lines share a stretch when they run along the same x (or y) for more than a point.
function sharedStretches(paths: string[]) {
  const segs = paths.map(segments);
  const hits: string[] = [];
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      for (const kind of ['vertical', 'horizontal'] as const) {
        for (const [c1, a1, b1] of segs[i][kind]) {
          for (const [c2, a2, b2] of segs[j][kind]) {
            if (c1 === c2 && Math.min(b1, b2) - Math.max(a1, a2) > 0) hits.push(`${kind} ${i}/${j} at ${c1}`);
          }
        }
      }
    }
  }
  return hits;
}

describe('table diagram layout', () => {
  it('gives each line that meets one key column its own point, and labels the group once', () => {
    const many = ['usage', 'recharges', 'complaints', 'transfers'].map(n => table(n, `${n}_id`, 'subscriber_id'));
    const hub = table('subscribers', 'subscriber_id', 'name');
    // Placed by hand: all four tables to the left, so four lines meet one edge of one row.
    const cards = new Map([
      ...many.map((t, i) => [t.tableName, { table: t, x: 8, y: 8 + i * 110, w: 200, h: 90 }] as [string, Card]),
      ['subscribers', { table: hub, x: 300, y: 8, w: 200, h: 90 }],
    ]);
    const links = many.map(t => link(`${t.tableName}.subscriber_id`, 'subscribers.subscriber_id'));
    const { lines } = route(links, cards);
    const ys = lines.map(l => l.by).sort((a, b) => a - b);
    expect(new Set(lines.map(l => l.bx)).size).toBe(1);
    expect(new Set(ys).size).toBe(lines.length);
    // The dots stay apart: neighbouring points are further apart than one dot is wide.
    const nearest = Math.min(...ys.slice(1).map((y, i) => y - ys[i]));
    for (const l of lines) expect(l.dot.b * 2).toBeLessThan(nearest);
    expect(lines.filter(l => l.oneLabel).length).toBe(1);
    expect(sharedStretches(lines.map(l => l.d))).toEqual([]);
  });

  it('keeps lines that go underneath the tables apart', () => {
    const tables = [
      table('left', 'id', 'b_id', 'c_id'),
      table('middle', 'id'),
      table('right', 'id', 'b_id', 'c_id'),
    ];
    // Placed by hand: middle sits between the other two, so both lines must go underneath it.
    const cards = new Map(tables.map((t, i) => [t.tableName, { table: t, x: 8 + i * 300, y: 8, w: 200, h: 36 + 26 * t.columns.length + 2 }]));
    const links = [link('left.b_id', 'right.b_id'), link('left.c_id', 'right.c_id')];
    const { lines, extraHeight } = route(links, cards);
    const bottom = Math.max(...[...cards.values()].map(c => c.y + c.h));
    for (const l of lines) {
      const { horizontal } = segments(l.d);
      expect(Math.max(...horizontal.map(h => h[0]))).toBeGreaterThan(bottom);
      expect(Math.max(...horizontal.map(h => h[0]))).toBeLessThanOrEqual(bottom + extraHeight);
    }
    expect(sharedStretches(lines.map(l => l.d))).toEqual([]);
  });
});
