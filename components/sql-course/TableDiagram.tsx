'use client';

import { useMemo, useState } from 'react';
import { Key, LinkSimple, Table } from '@phosphor-icons/react';
import type { SQLRuntime } from '@/lib/sql-engine';
import type { TableLink } from '@/lib/sql-relationships';

type RuntimeTable = SQLRuntime['tables'][number];

const HEAD = 36;
const ROW = 26;
const GAP_Y = 24;
const GAP_X = 112;
const PAD = 24;

interface Card { table: RuntimeTable; x: number; y: number; w: number; h: number }
interface Line { index: number; d: string; ax: number; ay: number; bx: number; by: number; manyLabel: { x: number; y: number; anchor: 'start' | 'end' }; oneLabel: { x: number; y: number; anchor: 'start' | 'end' } }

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
function layout(tables: RuntimeTable[], links: TableLink[]) {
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

function route(links: TableLink[], cards: Map<string, Card>): { lines: Line[]; extraWidth: number } {
  const raw = links.flatMap((l, index) => {
    const A = cards.get(l.many.table);
    const B = cards.get(l.one.table);
    if (!A || !B) return [];
    const ay = rowY(A, l.many.column);
    const by = rowY(B, l.one.column);
    if (A.x + A.w <= B.x) return [{ index, ax: A.x + A.w, ay, bx: B.x, by, gap: [A.x + A.w, B.x] as const, aDir: 1, bDir: -1 }];
    if (B.x + B.w <= A.x) return [{ index, ax: A.x, ay, bx: B.x + B.w, by, gap: [B.x + B.w, A.x] as const, aDir: -1, bDir: 1 }];
    // Same column: leave and come back on the right, round the outside.
    const right = Math.max(A.x + A.w, B.x + B.w);
    return [{ index, ax: A.x + A.w, ay, bx: B.x + B.w, by, gap: [right, right + 48] as const, aDir: 1, bDir: 1 }];
  });
  // Lines sharing a gap get their own lane, so their vertical runs do not sit on top of each other,
  // in the order with the fewest crossings.
  const groups = new Map<string, number[]>();
  raw.forEach((r, i) => {
    const key = `${r.gap[0]}:${r.gap[1]}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const midFor = (r: typeof raw[number], lane: number, count: number) => (r.aDir === r.bDir
    ? r.gap[0] + 20 + lane * 10
    : Math.round(r.gap[0] + ((r.gap[1] - r.gap[0]) * (lane + 1)) / (count + 1)));
  const crossings = (order: number[]) => {
    const shapes = order.map((i, lane) => {
      const r = raw[i];
      const m = midFor(r, lane, order.length);
      return {
        v: { x: m, y1: Math.min(r.ay, r.by), y2: Math.max(r.ay, r.by) },
        hs: [{ y: r.ay, x1: Math.min(r.ax, m), x2: Math.max(r.ax, m) }, { y: r.by, x1: Math.min(m, r.bx), x2: Math.max(m, r.bx) }],
      };
    });
    let n = 0;
    for (const a of shapes) for (const b of shapes) {
      if (a !== b) n += b.hs.filter(h => h.x1 < a.v.x && a.v.x < h.x2 && a.v.y1 < h.y && h.y < a.v.y2).length;
    }
    return n;
  };
  const permutations = (xs: number[]): number[][] => (xs.length <= 1 ? [xs]
    : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(p => [x, ...p])));
  const laneOf = new Map<number, { lane: number; count: number }>();
  for (const group of groups.values()) {
    const best = group.length > 6 ? group
      : permutations(group).reduce((a, b) => (crossings(b) < crossings(a) ? b : a));
    best.forEach((i, lane) => laneOf.set(i, { lane, count: group.length }));
  }
  let extraWidth = 0;
  const lines = raw.map((r, i) => {
    const { lane, count } = laneOf.get(i)!;
    const midX = midFor(r, lane, count);
    if (r.aDir === r.bDir) extraWidth = Math.max(extraWidth, 20 + count * 10);
    const label = (x: number, y: number, dir: number) => ({ x: x + dir * 6, y: y - 6, anchor: (dir > 0 ? 'start' : 'end') as 'start' | 'end' });
    return {
      index: r.index,
      d: `M${r.ax} ${r.ay} H${midX} V${r.by} H${r.bx}`,
      ax: r.ax, ay: r.ay, bx: r.bx, by: r.by,
      manyLabel: label(r.ax, r.ay, r.aDir),
      oneLabel: label(r.bx, r.by, r.bDir),
    };
  });
  return { lines, extraWidth };
}

export default function TableDiagram({ tables, links, isDark, accentColor }: {
  tables: RuntimeTable[];
  links: TableLink[];
  isDark: boolean;
  accentColor: string;
}) {
  const [hoverTable, setHoverTable] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [hoverLink, setHoverLink] = useState<number | null>(null);

  const { cards, width, height } = useMemo(() => layout(tables, links), [tables, links]);
  const { lines, extraWidth } = useMemo(() => route(links, cards), [links, cards]);

  const text = isDark ? '#ACB8C5' : '#111111';
  const muted = isDark ? '#A8B5C2' : '#555555';
  const typeColor = isDark ? '#8592A0' : '#6b7280';
  const card = isDark ? '#17181E' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.12)';
  const head = isDark ? '#23242C' : '#F2F5FA';
  const line = isDark ? '#5b6573' : '#94a3b8';
  const faint = isDark ? '#30333d' : '#d5dbe3';
  const keyColor = isDark ? '#F59E0B' : '#B45309';

  const table = hoverTable ?? pinned;
  const active = new Set(links.flatMap((l, i) =>
    hoverLink != null ? (i === hoverLink ? [i] : []) : table && (l.many.table === table || l.one.table === table) ? [i] : []));
  const focused = active.size > 0 || !!table;
  const activeLinks = links.filter((_, i) => active.has(i));
  const isHot = (t: string, c: string) => activeLinks.some(l => (l.many.table === t && l.many.column === c) || (l.one.table === t && l.one.column === c));
  const involved = (t: string) => t === table || activeLinks.some(l => l.many.table === t || l.one.table === t);
  const isKey = (t: string, c: string) => links.some(l => l.one.table === t && l.one.column === c);
  const linkOf = (t: string, c: string) => links.findIndex(l => (l.many.table === t && l.many.column === c) || (l.one.table === t && l.one.column === c));

  const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

  return (
    <div className="h-full overflow-auto px-4 pt-3 pb-4 flex flex-col gap-3" style={{ color: text }}>
      <p className="text-[12px]" style={{ color: muted }}>
        {links.length
          ? 'Lines join the columns you match in ON. Hover a line, a table or a linked column to trace it.'
          : 'These tables do not share a column that links them.'}
      </p>
      <ul className="sr-only">
        {links.map((l, i) => (
          <li key={i}>{`${l.many.table}.${l.many.column} links to ${l.one.table}.${l.one.column}${l.oneToOne ? ', one to one' : ', many to one'}`}</li>
        ))}
      </ul>
      <div className="relative flex-shrink-0 mx-auto" style={{ width: width + extraWidth, height }}>
        <svg aria-hidden="true" width={width + extraWidth} height={height} className="absolute inset-0" style={{ overflow: 'visible', pointerEvents: 'none' }}>
          {lines.map(ln => {
            const on = active.has(ln.index);
            const stroke = on ? accentColor : focused ? faint : line;
            const l = links[ln.index];
            return (
              <g key={ln.index}>
                <path d={ln.d} fill="none" stroke={stroke} strokeWidth={on ? 2.5 : 1.5} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={ln.ax} cy={ln.ay} r={3} fill={stroke} />
                <circle cx={ln.bx} cy={ln.by} r={3} fill={stroke} />
                <text x={ln.manyLabel.x} y={ln.manyLabel.y} textAnchor={ln.manyLabel.anchor} fontSize={12} fontWeight={700} fill={on ? accentColor : muted}>{l.oneToOne ? '1' : '*'}</text>
                <text x={ln.oneLabel.x} y={ln.oneLabel.y} textAnchor={ln.oneLabel.anchor} fontSize={12} fontWeight={700} fill={on ? accentColor : muted}>1</text>
                <path
                  d={ln.d} fill="none" stroke="transparent" strokeWidth={14} strokeLinejoin="round"
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onMouseEnter={() => setHoverLink(ln.index)}
                  onMouseLeave={() => setHoverLink(null)}
                />
              </g>
            );
          })}
        </svg>
        {[...cards.values()].map(c => {
          const name = c.table.tableName;
          const on = focused && involved(name);
          return (
            <div
              key={name}
              onMouseEnter={() => setHoverTable(name)}
              onMouseLeave={() => setHoverTable(null)}
              className="absolute overflow-hidden"
              style={{
                left: c.x, top: c.y, width: c.w, boxSizing: 'border-box',
                border: `1px solid ${on ? accentColor : border}`, borderRadius: 10, background: card,
                opacity: focused && !involved(name) ? 0.45 : 1, transition: 'opacity 150ms, border-color 150ms',
              }}
            >
              <button
                type="button"
                aria-pressed={pinned === name}
                onClick={() => setPinned(p => (p === name ? null : name))}
                className="w-full flex items-center gap-2 px-3 text-left text-[13px] font-bold"
                style={{ height: HEAD, background: head, color: text }}
              >
                <Table weight="duotone" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: muted }} />
                <span className="truncate">{name}</span>
              </button>
              {c.table.columns.map(col => {
                const hot = isHot(name, col.name);
                const link = linkOf(name, col.name);
                const key = isKey(name, col.name);
                return (
                  <div
                    key={col.name}
                    onMouseEnter={link >= 0 ? () => setHoverLink(link) : undefined}
                    onMouseLeave={link >= 0 ? () => setHoverLink(null) : undefined}
                    className="flex items-center gap-1.5 px-3"
                    style={{ height: ROW, background: hot ? `${accentColor}1F` : 'transparent', transition: 'background 150ms' }}
                  >
                    <span className="w-3.5 h-3.5 flex-shrink-0 inline-flex">
                      {key
                        ? <Key weight="duotone" className="w-3.5 h-3.5" style={{ color: keyColor }} aria-label="Key column" />
                        : link >= 0 && <LinkSimple weight="duotone" className="w-3.5 h-3.5" style={{ color: muted }} aria-label="Links to another table" />}
                    </span>
                    <span className="flex-1 min-w-0 truncate text-[12px]" style={{ ...mono, color: hot ? accentColor : text, fontWeight: hot ? 600 : 400 }}>{col.name}</span>
                    <span className="text-[11px] flex-shrink-0" style={{ ...mono, color: typeColor }}>{col.type.toLowerCase()}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {links.length > 0 && (
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[12px]" style={{ color: muted }}>
          <span className="inline-flex items-center gap-1.5"><Key weight="duotone" className="w-3.5 h-3.5" style={{ color: keyColor }} />Key: every value is different</span>
          <span className="inline-flex items-center gap-1.5"><LinkSimple weight="duotone" className="w-3.5 h-3.5" />Points to a key in another table</span>
          <span><b style={{ color: text }}>1</b> and <b style={{ color: text }}>*</b>: one row on the 1 side matches many rows on the * side</span>
        </div>
      )}
    </div>
  );
}
