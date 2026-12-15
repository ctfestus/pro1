// Free placement on the chart makeover report page, as in Power BI: each visual sits at a position
// and size on the page (Rect, in page pixels inside the page's padding). Tasks saved before free
// placement have no positions; flowLayout places them as the old six-column grid did, so they open
// unchanged, and the first move fixes every visual where it was.

import type { Rect, TextSize } from '@/lib/chart-makeover';

export const PAGE_W = 1280, PAGE_H = 720, PAGE_PAD = 12;
/** The dashboard title takes this much of the page's top, its margin included. */
export const TITLE_H = 48;
export const GAP = 10, SNAP = 8;
/** The selected visual's header (Sort and More options) sits this far above it; a single chart page keeps the strip free. */
export const HEAD_ROOM = 36;
/** How close, in page pixels, an edge or centre must come to another before it lines up with it. */
export const GUIDE_NEAR = 6;

export interface Area { w: number; h: number }
/** A single chart page is only as big as its chart needs, so the chart fills it and shows near full size;
 *  a dashboard page is a full report page. */
export const pageOf = (mode: 'one' | 'dash'): Area => (mode === 'one' ? { w: 900, h: 560 } : { w: PAGE_W, h: PAGE_H });
export const areaOf = (mode: 'one' | 'dash'): Area => { const p = pageOf(mode); return { w: p.w - 2 * PAGE_PAD, h: p.h - 2 * PAGE_PAD - (mode === 'dash' ? TITLE_H : 0) }; };

/** What flowLayout needs to know of a visual: its kind, its grid columns (2-6) and, for a chart, its height. */
export interface FlowItem { id: string; kind: 'chart' | 'kpi' | 'text'; cols: number; h: number; textSize?: TextSize }

const CARD_H = 84;
const TEXT_H: Record<TextSize, number> = { small: 40, medium: 48, large: 60 };
/** A chart's box: the chart plus the 10px padding and border around it. */
export const CHART_PAD = 11;
const heightOf = (t: FlowItem) => (t.kind === 'chart' ? t.h + 2 * CHART_PAD : t.kind === 'kpi' ? CARD_H : TEXT_H[t.textSize || 'medium']);

/** The width of n of the six grid columns, as the old grid drew them. */
export const colsW = (n: number, area: Area) => Math.round(n * (area.w - 5 * GAP) / 6 + (n - 1) * GAP);

/**
 * Where the old grid put each visual. A dashboard fills rows of six columns, left to right. A single
 * chart page stacks its text boxes over the chart, which fills the rest of the page.
 */
export function flowLayout(items: FlowItem[], mode: 'one' | 'dash', area: Area): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  if (mode === 'one') {
    const texts = items.filter(t => t.kind !== 'chart').reduce((s, t) => s + heightOf(t) + GAP, 0) + HEAD_ROOM;
    let y = HEAD_ROOM;
    items.forEach(t => {
      const h = t.kind === 'chart' ? Math.max(minSize('chart').h, area.h - texts) : heightOf(t);
      out[t.id] = { x: 0, y, w: area.w, h }; y += h + GAP;
    });
    return out;
  }
  let col = 0, rowY = 0, rowH = 0;
  items.forEach(t => {
    const span = Math.max(2, Math.min(6, t.cols));
    if (col + span > 6) { col = 0; rowY += rowH + GAP; rowH = 0; }
    const h = heightOf(t);
    out[t.id] = { x: col === 0 ? 0 : colsW(col, area) + GAP, y: rowY, w: colsW(span, area), h };
    col += span; rowH = Math.max(rowH, h);
  });
  return out;
}

/** The smallest a visual can be resized to. */
export const minSize = (kind: FlowItem['kind']) => (kind === 'chart' ? { w: 200, h: 140 } : kind === 'kpi' ? { w: 120, h: 60 } : { w: 80, h: 32 });

/** Keeps a rect on the page and no smaller than its kind allows. */
export function clampRect(r: Rect, area: Area, min: { w: number; h: number }): Rect {
  const w = Math.max(min.w, Math.min(area.w, Math.round(r.w))), h = Math.max(min.h, Math.min(area.h, Math.round(r.h)));
  return { x: Math.max(0, Math.min(area.w - w, Math.round(r.x))), y: Math.max(0, Math.min(area.h - h, Math.round(r.y))), w, h };
}

export interface Guides { x: number[]; y: number[] }

/**
 * A moved rect, lined up with the page and the other visuals: an edge or centre that comes within
 * GUIDE_NEAR of another's lines up with it and shows a guide; otherwise it snaps to SNAP pixels.
 */
export function snapMove(r: Rect, others: Rect[], area: Area): { rect: Rect; guides: Guides } {
  const line = (a: number, size: number) => [a, a + size / 2, a + size];
  const xs = [0, area.w / 2, area.w, ...others.flatMap(o => line(o.x, o.w))];
  const ys = [0, area.h / 2, area.h, ...others.flatMap(o => line(o.y, o.h))];
  const fit = (pos: number, size: number, targets: number[]): { d: number; at: number } | null => {
    let best: { d: number; at: number } | null = null;
    for (const edge of line(pos, size)) {
      for (const t of targets) {
        const d = t - edge;
        if (Math.abs(d) <= GUIDE_NEAR && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: t };
      }
    }
    return best;
  };
  const fx = fit(r.x, r.w, xs), fy = fit(r.y, r.h, ys);
  const x = fx ? r.x + fx.d : Math.round(r.x / SNAP) * SNAP;
  const y = fy ? r.y + fy.d : Math.round(r.y / SNAP) * SNAP;
  return { rect: { ...r, x, y }, guides: { x: fx ? [fx.at] : [], y: fy ? [fy.at] : [] } };
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The first free spot for a new visual, scanning from the top left; the top left itself when the page is full. */
export function freeSpot(rects: Rect[], w: number, h: number, area: Area): Rect {
  for (let y = 0; y + h <= area.h; y += SNAP) {
    for (let x = 0; x + w <= area.w; x += SNAP) {
      const r = { x, y, w, h };
      if (!rects.some(o => overlaps({ x: o.x - GAP, y: o.y - GAP, w: o.w + 2 * GAP, h: o.h + 2 * GAP }, r))) return r;
    }
  }
  return { x: 0, y: 0, w: Math.min(w, area.w), h: Math.min(h, area.h) };
}
