import type { SQLRuntime } from '@/lib/sql-engine';
import type { TableLink } from '@/lib/sql-relationships';

// Where the table diagram puts each table and how its lines run. Pure geometry, so it can be tested
// without a browser; components/sql-course/TableDiagram.tsx draws the result.

type RuntimeTable = SQLRuntime['tables'][number];

export const HEAD = 36;
export const ROW = 26;
const GAP_Y = 24;
const GAP_X = 80;
const PAD = 8;

interface Card { table: RuntimeTable; x: number; y: number; w: number; h: number }
type Label = { x: number; y: number; anchor: 'start' | 'end' } | null;
interface Line { index: number; d: string; ax: number; ay: number; bx: number; by: number; dot: { a: number; b: number }; manyLabel: Label; oneLabel: Label }

function cardWidth(t: RuntimeTable) {
  const widest = Math.max(
    t.tableName.length * 8 + 48,
    ...t.columns.map(c => 56 + c.name.length * 7.3 + c.type.length * 6.7),
  );
  return Math.round(Math.min(300, Math.max(190, widest)));
}

const cardHeight = (t: RuntimeTable) => HEAD + ROW * t.columns.length + 2;

// Places each group of linked tables around its most linked table. Its neighbours go left or right,
// whichever side is shorter so far, and tables further along a chain move one column further out on
// the same side. Within a column, tables sit in the order of the rows they link to, so lines do not
// have to cross. Tables with no links share one column at the end.
export function layout(tables: RuntimeTable[], links: TableLink[]) {
  const names = tables.map(t => t.tableName);
  const byName = new Map(tables.map(t => [t.tableName, t]));
  const adj = new Map<string, { next: string; row: number }[]>(names.map(n => [n, []]));
  const rowOf = (table: string, column: string) => Math.max(0, byName.get(table)!.columns.findIndex(c => c.name === column));
  for (const l of links) {
    adj.get(l.many.table)?.push({ next: l.one.table, row: rowOf(l.many.table, l.many.column) });
    adj.get(l.one.table)?.push({ next: l.many.table, row: rowOf(l.one.table, l.one.column) });
  }
  const byDegree = [...names].sort((a, b) => adj.get(b)!.length - adj.get(a)!.length);
  const seen = new Set<string>();
  const groups: string[][][] = [];
  for (const hub of byDegree) {
    if (seen.has(hub) || adj.get(hub)!.length === 0) continue;
    const col = new Map<string, number>([[hub, 0]]);
    const rank = new Map<string, number>([[hub, 0]]);
    const queue = [hub];
    seen.add(hub);
    const sideHeight = { '-1': 0, '1': 0 };
    while (queue.length) {
      const cur = queue.shift()!;
      const c = col.get(cur)!;
      const fresh = adj.get(cur)!.filter(e => !seen.has(e.next) && !queue.includes(e.next));
      // Tallest first, so the shorter side can take the rest.
      const order = c === 0 ? [...fresh].sort((a, b) => cardHeight(byName.get(b.next)!) - cardHeight(byName.get(a.next)!)) : fresh;
      for (const e of order) {
        if (seen.has(e.next)) continue;
        seen.add(e.next);
        let side = Math.sign(c);
        if (c === 0) {
          side = sideHeight['-1'] <= sideHeight['1'] ? -1 : 1;
          sideHeight[side === -1 ? '-1' : '1'] += cardHeight(byName.get(e.next)!) + GAP_Y;
        }
        col.set(e.next, c + side);
        rank.set(e.next, rank.get(cur)! * 100 + e.row);
        queue.push(e.next);
      }
    }
    const min = Math.min(...col.values());
    const max = Math.max(...col.values());
    const columns: string[][] = Array.from({ length: max - min + 1 }, () => []);
    for (const [name, c] of col) columns[c - min].push(name);
    columns.forEach(list => list.sort((a, b) => rank.get(a)! - rank.get(b)!));
    groups.push(columns);
  }
  const loose = names.filter(n => !seen.has(n));
  if (loose.length) groups.push([loose]);

  const cards = new Map<string, Card>();
  const columnHeights: number[] = [];
  let x = PAD;
  const placed: { names: string[]; x: number; w: number }[] = [];
  for (const columns of groups) {
    for (const colNames of columns) {
      const w = Math.max(...colNames.map(n => cardWidth(byName.get(n)!)));
      placed.push({ names: colNames, x, w });
      columnHeights.push(colNames.reduce((sum, n) => sum + HEAD + ROW * byName.get(n)!.columns.length + 2, 0) + GAP_Y * (colNames.length - 1));
      x += w + GAP_X;
    }
  }
  const height = Math.max(...columnHeights) + PAD * 2;
  placed.forEach((p, i) => {
    let y = PAD + (height - PAD * 2 - columnHeights[i]) / 2;
    for (const n of p.names) {
      const t = byName.get(n)!;
      const h = HEAD + ROW * t.columns.length + 2;
      cards.set(n, { table: t, x: p.x, y: Math.round(y), w: p.w, h });
      y += h + GAP_Y;
    }
  });
  const width = x - GAP_X + PAD;
  return { cards, width, height };
}

function rowY(card: Card, column: string) {
  const i = Math.max(0, card.table.columns.findIndex(c => c.name === column));
  return card.y + 1 + HEAD + ROW * i + ROW / 2;
}

export function route(links: TableLink[], cards: Map<string, Card>): { lines: Line[]; extraWidth: number; extraHeight: number } {
  const all = [...cards.values()];
  const bottom = Math.max(...all.map(c => c.y + c.h));
  type Raw = { index: number; ax: number; ay: number; bx: number; by: number; aDir: number; bDir: number; kind: 'gap' | 'under' | 'side'; gap: string; yl: number; yr: number; aBelow?: boolean; bBelow?: boolean; aDot: number; bDot: number; aHide?: boolean; bHide?: boolean };
  const raw = links.flatMap((l, index): Raw[] => {
    const A = cards.get(l.many.table);
    const B = cards.get(l.one.table);
    if (!A || !B) return [];
    const ay = rowY(A, l.many.column);
    const by = rowY(B, l.one.column);
    if (A.x + A.w <= B.x || B.x + B.w <= A.x) {
      const aDir = A.x < B.x ? 1 : -1;
      const ax = aDir > 0 ? A.x + A.w : A.x;
      const bx = aDir > 0 ? B.x : B.x + B.w;
      const [left, right] = [Math.min(ax, bx), Math.max(ax, bx)];
      // A table in between: go round underneath, so no part of the line hides behind it.
      const around = all.some(c => c !== A && c !== B && c.x >= left && c.x + c.w <= right);
      return [{ index, ax, ay, bx, by, aDir, bDir: -aDir, kind: around ? 'under' : 'gap', gap: `${left}:${right}`, yl: aDir > 0 ? ay : by, yr: aDir > 0 ? by : ay, aDot: 3, bDot: 3 }];
    }
    // Same column: leave and come back on the right, round the outside.
    const right = Math.max(A.x + A.w, B.x + B.w);
    return [{ index, ax: A.x + A.w, ay, bx: B.x + B.w, by, aDir: 1, bDir: 1, kind: 'side', gap: `side:${right}`, yl: ay, yr: by, aDot: 3, bDot: 3 }];
  });
  // Lines meeting the same column on the same edge each get their own point on it, spread down the
  // row, so no two share a stretch of line. The line heading higher takes the higher point, so they
  // do not cross. When the labels are all the same, as when several tables point at one key, the
  // group shows that label once, above the top line; otherwise the lower points put theirs under the
  // line, clear of the one above. When three or more crowd one row, the dots shrink to stay apart.
  const ends = new Map<string, { r: Raw; end: 'a' | 'b'; other: number }[]>();
  for (const r of raw) {
    for (const end of ['a', 'b'] as const) {
      const key = end === 'a' ? `${r.ax}:${r.ay}` : `${r.bx}:${r.by}`;
      ends.set(key, [...(ends.get(key) ?? []), { r, end, other: end === 'a' ? r.by : r.ay }]);
    }
  }
  for (const group of ends.values()) {
    if (group.length < 2) continue;
    group.sort((p, q) => p.other - q.other);
    const step = Math.min(10, (ROW - 6) / (group.length - 1));
    const dot = Math.min(3, step / 2 - 1);
    const shared = group.every(g => g.end === group[0].end);
    group.forEach((g, i) => {
      const shift = Math.round((i - (group.length - 1) / 2) * step);
      const hide = shared && i > 0;
      if (g.end === 'a') { g.r.ay += shift; g.r.aBelow = shift > 0 && !shared; g.r.aDot = dot; g.r.aHide = hide; }
      else { g.r.by += shift; g.r.bBelow = shift > 0 && !shared; g.r.bDot = dot; g.r.bHide = hide; }
    });
  }
  for (const r of raw) {
    const leftIsA = r.kind === 'side' || r.aDir > 0;
    r.yl = leftIsA ? r.ay : r.by;
    r.yr = leftIsA ? r.by : r.ay;
  }
  // Lines sharing a gap get their own lane. Lines climbing to the left go first, the lower one
  // nearer the left; then lines dropping to the left, the higher one nearer the left. In a star of
  // tables round one table, which is how course datasets are built, no two lines then cross.
  const groups = new Map<string, Raw[]>();
  for (const r of raw) groups.set(r.gap, [...(groups.get(r.gap) ?? []), r]);
  for (const g of groups.values()) g.sort((p, q) => (p.yl < p.yr ? -p.yl : p.yl) - (q.yl < q.yr ? -q.yl : q.yl));
  // Lines going underneath each get their own distance out from the tables and their own level
  // below them, so no two share a stretch. The one furthest out sits nearest the tables, so the
  // routes nest inside each other.
  const under = raw.filter(r => r.kind === 'under');
  let extraWidth = 0;
  const extraHeight = under.length ? 20 + under.length * 10 : 0;
  const label = (x: number, y: number, dir: number, below = false, hide = false): Label =>
    hide ? null : { x: x + dir * 6, y: below ? y + 14 : y - 6, anchor: dir > 0 ? 'start' : 'end' };
  const lines = raw.map(r => {
    const group = groups.get(r.gap)!;
    const lane = group.indexOf(r);
    let d: string;
    if (r.kind === 'under') {
      const i = under.indexOf(r);
      const out = 16 + i * 10;
      const yb = bottom + 20 + (under.length - 1 - i) * 10;
      d = `M${r.ax} ${r.ay} H${r.ax + r.aDir * out} V${yb} H${r.bx + r.bDir * out} V${r.by} H${r.bx}`;
    } else if (r.kind === 'side') {
      const x = r.ax + 20 + lane * 10;
      extraWidth = Math.max(extraWidth, 20 + group.length * 10);
      d = `M${r.ax} ${r.ay} H${x} V${r.by} H${r.bx}`;
    } else {
      const [left, right] = r.gap.split(':').map(Number);
      const x = Math.round(left + ((right - left) * (lane + 1)) / (group.length + 1));
      d = `M${r.ax} ${r.ay} H${x} V${r.by} H${r.bx}`;
    }
    return { index: r.index, d, ax: r.ax, ay: r.ay, bx: r.bx, by: r.by, dot: { a: r.aDot, b: r.bDot }, manyLabel: label(r.ax, r.ay, r.aDir, r.aBelow, r.aHide), oneLabel: label(r.bx, r.by, r.bDir, r.bBelow, r.bHide) };
  });
  return { lines, extraWidth, extraHeight };
}
