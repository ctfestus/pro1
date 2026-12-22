// The chart makeover report page, laid out as in Power BI: each visual has its own place and size (Rect,
// in page pixels inside the page's padding), empty space is allowed, and the page has its own height.
// Visuals never overlap: one moved or resized over others sends those, and what is below them, down.

import { MAX_H, type Rect, type TextSize } from '@/lib/chart-makeover';

export const PAGE_W = 1280, PAGE_H = 720, PAGE_PAD = 12;
/** The dashboard title takes this much of the page's top, its margin included. */
export const TITLE_H = 48;
export const GAP = 10;

export interface Area { w: number; h: number }
/** A single chart page is only as big as its chart needs, so the chart fills it and shows near full size;
 *  a dashboard page is a full report page. */
export const pageOf = (mode: 'one' | 'dash'): Area => (mode === 'one' ? { w: 900, h: 560 } : { w: PAGE_W, h: PAGE_H });
export const areaOf = (mode: 'one' | 'dash'): Area => { const p = pageOf(mode); return { w: p.w - 2 * PAGE_PAD, h: p.h - 2 * PAGE_PAD - (mode === 'dash' ? TITLE_H : 0) }; };

/** What flowLayout needs to know of a visual: its kind, its grid columns (2-6) and, for a chart, its height. */
export interface FlowItem { id: string; kind: 'chart' | 'kpi' | 'text'; cols: number; h: number; textSize?: TextSize }

const CARD_H = 136;
const TEXT_H: Record<TextSize, number> = { small: 40, medium: 48, large: 60 };
/** A chart's box: the chart plus the 10px padding and border around it. */
export const CHART_PAD = 11;
const heightOf = (t: FlowItem) => (t.kind === 'chart' ? t.h + 2 * CHART_PAD : t.kind === 'kpi' ? CARD_H : TEXT_H[t.textSize || 'medium']);

/** The width of n of the six grid columns. */
const colsW = (n: number, area: Area) => Math.round(n * (area.w - 5 * GAP) / 6 + (n - 1) * GAP);

/**
 * Where visuals nobody has placed go. A dashboard fills rows of six columns, left to right, and its
 * charts share the height that is left. A single chart page stacks its text boxes over the chart, which fills the rest of the page.
 */
export function flowLayout(items: FlowItem[], mode: 'one' | 'dash', area: Area): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  if (mode === 'one') {
    const texts = items.filter(t => t.kind !== 'chart').reduce((s, t) => s + heightOf(t) + GAP, 0);
    let y = 0;
    items.forEach(t => {
      const h = t.kind === 'chart' ? Math.max(MIN.chart.h, area.h - texts) : heightOf(t);
      out[t.id] = { x: 0, y, w: area.w, h }; y += h + GAP;
    });
    return out;
  }
  const rows: { at: number; span: number; t: FlowItem }[][] = [];
  let col = 6;
  items.forEach(t => {
    const span = Math.max(2, Math.min(6, t.cols));
    if (col + span > 6) { col = 0; rows.push([]); }
    rows[rows.length - 1].push({ at: col, span, t });
    col += span;
  });
  const hs = rows.map(r => Math.max(...r.map(x => heightOf(x.t)))), charts = rows.map(r => r.some(x => x.t.kind === 'chart'));
  const spare = (area.h - hs.reduce((n, h) => n + h, 0) - GAP * (rows.length - 1)) / (charts.filter(Boolean).length || 1);
  let y = 0;
  rows.forEach((r, i) => {
    const h = charts[i] ? Math.max(ROOM, Math.round(hs[i] + spare)) : hs[i];
    r.forEach(({ at, span, t }) => { out[t.id] = { x: at ? colsW(at, area) + GAP : 0, y, w: colsW(span, area), h }; });
    y += h + GAP;
  });
  return out;
}

// ---- Places ----

export type Kinds = Record<string, FlowItem['kind']>;
export type Side = 'left' | 'right' | 'top' | 'bottom' | 'swap';
type Rects = Record<string, Rect>;

/** The smallest a visual can be resized to. */
const MIN = { chart: { w: 200, h: 140 }, kpi: { w: 130, h: 64 }, text: { w: 80, h: 32 } };
/** The least height a chart is given when it is placed for someone. */
const ROOM = 300;
/** Edges this close line up with each other. */
const SNAP = 8;

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Where the lowest visual ends. */
export const bottomOf = (rects: Rects) => Math.max(0, ...Object.values(rects).map(r => r.y + r.h));

/** Moves a visual down past any it overlaps, from the top of the page: for places saved before visuals kept apart. */
export function apart(rects: Rects): Rects {
  const out: Rects = {};
  Object.entries(rects).sort(([, a], [, b]) => a.y - b.y || a.x - b.x).forEach(([id, r]) => {
    const at = { ...r };
    for (let o; (o = Object.values(out).find(p => hit(p, at)));) at.y = o.y + o.h + GAP;
    out[id] = at;
  });
  return out;
}

/** Puts a visual at a place. Visuals it covers go below it, and everything lower moves with them, so rows stay in line. */
export function settle(rects: Rects, id: string, r: Rect): Rects {
  const others = Object.entries(rects).filter(([k]) => k !== id), under = others.filter(([, o]) => hit(o, r)).map(([, o]) => o.y);
  const from = Math.min(...under), by = under.length ? r.y + r.h + GAP - from : 0;
  return { ...Object.fromEntries(others.map(([k, o]) => [k, o.y >= from ? { ...o, y: o.y + by } : o])), [id]: r };
}

/** The visuals level with one, itself included, left to right. */
const rowOf = (rects: Rects, r: Rect) => Object.entries(rects).filter(([, o]) => Math.abs(o.y - r.y) < 2 && Math.abs(o.h - r.h) < 2).sort(([, a], [, b]) => a.x - b.x);

/** Puts a visual, new or already there, beside, above or below another, or swaps the two. `size` is its own size. */
export function beside(rects: Rects, kinds: Kinds, id: string, target: string, side: Side, size: { w: number; h: number }): Rects {
  const { [id]: old, ...rest } = rects, t = rects[target];
  if (side === 'swap') return old ? { ...rects, [id]: t, [target]: old } : rects;
  if (side === 'left' || side === 'right') {
    // The row makes room: its visuals share its width in the proportions they had.
    const row = rowOf(rest, t), all = old && rowOf(rects, t).some(([k]) => k === id) ? [...row.map(([, r]) => r), old] : row.map(([, r]) => r);
    const x0 = Math.min(...all.map(r => r.x)), room = Math.max(...all.map(r => r.x + r.w)) - x0 - GAP * row.length;
    const share = all.length > row.length ? old.w : room / (row.length + 1), now = row.reduce((n, [, r]) => n + r.w, 0);
    const order = row.map(([k, r]) => [k, r.w * (room - share) / now] as const);
    order.splice(row.findIndex(([k]) => k === target) + (side === 'right' ? 1 : 0), 0, [id, share]);
    if (order.every(([k, w]) => w >= MIN[kinds[k]].w)) {
      const out = { ...rest };
      let x = x0;
      order.forEach(([k, w]) => { const a = Math.round(x); x += w; out[k] = { x: a, y: t.y, w: Math.round(x) - a, h: t.h }; x += GAP; });
      return out;
    }
  }
  const half = Math.floor((t.h - GAP) / 2), above = side === 'top';
  if (kinds[id] === 'chart' && kinds[target] === 'chart' && half >= ROOM) {
    return { ...rest, [target]: { ...t, y: above ? t.y + half + GAP : t.y, h: half }, [id]: { ...t, y: above ? t.y : t.y + half + GAP, h: half } };
  }
  return settle(rest, id, { x: t.x, y: above ? t.y : t.y + t.h + GAP, w: t.w, h: size.h });
}

/** The size a new visual starts with. */
export const newSize = (kind: FlowItem['kind'], area: Area) => ({ w: colsW(kind === 'kpi' ? 2 : 3, area), h: kind === 'chart' ? 340 : kind === 'kpi' ? CARD_H : TEXT_H.medium });

/** Adds a visual after the last of its kind: in the space beside it, in its row while that has room, or in a new row under it. */
export function append(rects: Rects, kinds: Kinds, area: Area, id: string): Rects {
  const kind = kinds[id], size = newSize(kind, area), last = Object.entries(rects).filter(([k]) => kinds[k] === kind).sort(([, a], [, b]) => a.y - b.y || a.x - b.x).pop();
  if (!last) return settle(rects, id, { x: 0, y: kind === 'chart' && Object.keys(rects).length ? bottomOf(rects) + GAP : 0, ...size });
  const [near, r] = last, x = r.x + r.w + GAP, free = { x, y: r.y, w: Math.min(size.w, area.w - x), h: r.h };
  if (free.w >= size.w / 2 && !Object.values(rects).some(o => hit(o, free))) return { ...rects, [id]: free };
  if (kind !== 'text' && rowOf(rects, r).length < (kind === 'kpi' ? 4 : 2)) return beside(rects, kinds, id, near, 'right', size);
  return settle(rects, id, { x: 0, y: r.y + r.h + GAP, ...size });
}

// ---- Moving and resizing by hand ----

export interface Guides { x: number[]; y: number[] }

/** Places the edges of others, and the gap beside them, that a visual lines up with. */
const lines = (others: Rect[], axis: 'x' | 'y', end: number) => {
  const d = axis === 'x' ? 'w' as const : 'h' as const;
  return [0, end, ...others.flatMap(o => [o[axis], o[axis] + o[d], o[axis] - GAP, o[axis] + o[d] + GAP])];
};
const nearest = (v: number, to: number[]) => { const n = to.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity); return Math.abs(n - v) <= SNAP ? n : null; };

/** A visual dragged to a place: kept on the page and lined up with the others. */
export function moveTo(r: Rect, others: Rect[], area: Area): { rect: Rect; guides: Guides } {
  const guides: Guides = { x: [], y: [] };
  const along = (axis: 'x' | 'y', size: number, end: number) => {
    const max = axis === 'x' ? end - size : MAX_H - size, v = Math.max(0, Math.min(max, r[axis])), to = lines(others, axis, end);
    const a = nearest(v, to), b = nearest(v + size, to);
    const useA = a !== null && (b === null || Math.abs(a - v) <= Math.abs(b - v - size)), at = useA ? a : b !== null ? b - size : v;
    if (at < 0 || at > max) return Math.round(v);
    if (useA || b !== null) guides[axis].push(useA ? a! : b!);
    return Math.round(at);
  };
  return { rect: { ...r, x: along('x', r.w, area.w), y: along('y', r.h, area.h) }, guides };
}

/** Fits a dragged visual into the empty space under the pointer: moved aside a little, else cut to the space, else null. */
export function fitIn(r: Rect, at: { x: number; y: number }, others: Rect[], area: Area, kind: FlowItem['kind']): Rect | null {
  const has = (q: Rect) => at.x >= q.x && at.x <= q.x + q.w && at.y >= q.y && at.y <= q.y + q.h, clear = (q: Rect) => !others.some(o => hit(o, q));
  let q = r;
  for (let i = 0; i < 4 && !clear(q); i++) {
    const o = others.find(v => hit(v, q))!, moves = [{ ...q, x: o.x - GAP - q.w }, { ...q, x: o.x + o.w + GAP }, { ...q, y: o.y - GAP - q.h }, { ...q, y: o.y + o.h + GAP }];
    const cost = (m: Rect) => Math.abs(m.x - q.x) + Math.abs(m.y - q.y), ok = moves.filter(m => m.x >= 0 && m.y >= 0 && m.x + m.w <= area.w).sort((a, b) => cost(a) - cost(b));
    if (!ok.length) break;
    q = ok[0];
  }
  if (clear(q) && has(q)) return q;
  q = r;
  for (const o of others) {
    if (!hit(o, q)) continue;
    const cuts = [{ ...q, w: o.x - GAP - q.x }, { ...q, x: o.x + o.w + GAP, w: q.x + q.w - o.x - o.w - GAP }, { ...q, h: o.y - GAP - q.y }, { ...q, y: o.y + o.h + GAP, h: q.y + q.h - o.y - o.h - GAP }];
    const ok = cuts.filter(c => c.w > 0 && c.h > 0 && has(c)).sort((a, b) => b.w * b.h - a.w * a.h);
    if (!ok.length) return null;
    q = ok[0];
  }
  return q.w >= MIN[kind].w && q.h >= MIN[kind].h ? q : null;
}

/** A visual resized by an edge or corner ('n', 'se', ...), alone: the others keep their size. */
export function resizeTo(r: Rect, dir: string, dx: number, dy: number, others: Rect[], area: Area, kind: FlowItem['kind']): { rect: Rect; guides: Guides } {
  const guides: Guides = { x: [], y: [] }, min = MIN[kind];
  let { x, y } = r, right = r.x + r.w, bottom = r.y + r.h;
  const edge = (axis: 'x' | 'y', v: number, lo: number, hi: number) => {
    const c = Math.max(lo, Math.min(hi, v)), n = nearest(c, lines(others, axis, axis === 'x' ? area.w : area.h));
    if (n === null || n < lo || n > hi) return Math.round(c);
    guides[axis].push(n); return n;
  };
  if (dir.includes('e')) right = edge('x', right + dx, x + min.w, area.w);
  if (dir.includes('w')) x = edge('x', x + dx, 0, right - min.w);
  if (dir.includes('s')) bottom = edge('y', bottom + dy, y + min.h, MAX_H);
  if (dir.includes('n')) y = edge('y', y + dy, 0, bottom - min.h);
  return { rect: { x, y, w: right - x, h: bottom - y }, guides };
}

// ---- Fill the page ----

type Tile = { id: string; w: number; h: number } | { axis: 'x' | 'y'; kids: Tile[]; w: number; h: number };
const dim = (axis: 'x' | 'y') => (axis === 'x' ? 'w' as const : 'h' as const);

/** Splits places into rows and columns. Where they overlap, each is shrunk about its centre until they come apart. */
function treeOf(items: [string, Rect][]): Tile {
  const x0 = Math.min(...items.map(([, r]) => r.x)), y0 = Math.min(...items.map(([, r]) => r.y));
  const size = { w: Math.max(...items.map(([, r]) => r.x + r.w)) - x0, h: Math.max(...items.map(([, r]) => r.y + r.h)) - y0 };
  if (items.length === 1) return { id: items[0][0], ...size };
  for (const keep of [1, 0.9, 0.7, 0.5, 0.3, 0.1, 0]) {
    for (const axis of ['y', 'x'] as const) {
      const d = dim(axis), from = (r: Rect) => r[axis] + r[d] * (1 - keep) / 2, to = (r: Rect) => r[axis] + r[d] * (1 + keep) / 2;
      const groups: [string, Rect][][] = [];
      let end = -Infinity;
      [...items].sort((a, b) => from(a[1]) - from(b[1])).forEach(it => {
        if (from(it[1]) >= end - 1 && (keep > 0 || from(it[1]) > end + 1)) groups.push([]);
        groups[groups.length - 1].push(it); end = Math.max(end, to(it[1]));
      });
      if (groups.length > 1) return { axis, kids: groups.map(treeOf), ...size };
    }
  }
  // Visuals at the very same place: side by side.
  return { axis: 'x', kids: items.map(([id, r]) => ({ id, w: r.w, h: r.h })), ...size };
}

const flexible = (t: Tile, kinds: Kinds): boolean => ('id' in t ? kinds[t.id] === 'chart' : t.kids.some(k => flexible(k, kinds)));
const least = (t: Tile, axis: 'x' | 'y', kinds: Kinds): number => {
  if ('id' in t) return MIN[kinds[t.id]][dim(axis)];
  const each = t.kids.map(k => least(k, axis, kinds));
  return t.axis === axis ? each.reduce((a, b) => a + b, 0) + GAP * (each.length - 1) : Math.max(...each);
};

/** Sizes that fill the room: charts take up what is spare or missing before cards and text do. */
function fit(kids: Tile[], axis: 'x' | 'y', room: number, kinds: Kinds): number[] {
  const d = dim(axis), low = kids.map(k => least(k, axis, kinds)), sizes = kids.map((k, i) => Math.max(k[d], low[i])), flex = kids.map(k => flexible(k, kinds));
  const share = (which: boolean[], floor: number[]) => {
    const now = sizes.reduce((a, b) => a + b, 0), of = sizes.reduce((a, b, i) => a + (which[i] ? b : 0), 0);
    if (of > 0) sizes.forEach((v, i) => { if (which[i]) sizes[i] = Math.max(floor[i], v + (room - now) * v / of); });
  };
  if (flex.some(Boolean)) share(flex, low);
  for (let i = 0; i < 4; i++) share(sizes.map((v, k) => v > low[k] + 0.5), low);
  share(kids.map(() => true), kids.map(() => 0));
  return sizes;
}

function place(t: Tile, r: Rect, kinds: Kinds, out: Rects) {
  if ('id' in t) { out[t.id] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.x + r.w) - Math.round(r.x), h: Math.round(r.y + r.h) - Math.round(r.y) }; return; }
  const d = dim(t.axis), sizes = fit(t.kids, t.axis, r[d] - GAP * (t.kids.length - 1), kinds);
  let at = r[t.axis];
  t.kids.forEach((k, i) => { place(k, { ...r, [t.axis]: at, [d]: sizes[i] }, kinds, out); at += sizes[i] + GAP; });
}

/** Stretches or shrinks the visuals, where they are, to fill the page with no empty space. */
export function fill(rects: Rects, kinds: Kinds, area: Area): Rects {
  const out: Rects = {}, items = Object.entries(rects);
  if (items.length) place(treeOf(items), { x: 0, y: 0, ...area }, kinds, out);
  return out;
}
