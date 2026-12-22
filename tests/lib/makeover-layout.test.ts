import { describe, it, expect } from 'vitest';
import type { Rect } from '@/lib/chart-makeover';
import { GAP, apart, append, areaOf, beside, bottomOf, fill, fitIn, flowLayout, moveTo, newSize, resizeTo, settle, type Kinds } from '@/lib/makeover-layout';

const dash = areaOf('dash');
const kinds: Kinds = { k1: 'kpi', k2: 'kpi', k3: 'kpi', c1: 'chart', c2: 'chart', k9: 'kpi', c9: 'chart' };
const start = () => flowLayout([
  { id: 'k1', kind: 'kpi', cols: 2, h: 0 }, { id: 'k2', kind: 'kpi', cols: 2, h: 0 }, { id: 'k3', kind: 'kpi', cols: 2, h: 0 },
  { id: 'c1', kind: 'chart', cols: 3, h: 220 }, { id: 'c2', kind: 'chart', cols: 3, h: 220 },
], 'dash', dash);

function expectApart(rects: Record<string, Rect>) {
  const all = Object.values(rects);
  all.forEach((a, i) => {
    expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(dash.w);
    all.slice(i + 1).forEach(b => expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true));
  });
}
const others = (rects: Record<string, Rect>, id: string) => Object.entries(rects).filter(([k]) => k !== id).map(([, r]) => r);

describe('flowLayout', () => {
  it('puts cards in a row and gives the charts the rest of the page', () => {
    const r = start();
    expect(r.k3.x + r.k3.w).toBe(dash.w);
    expect(r.c1.y).toBe(r.k1.h + GAP);
    expect(bottomOf(r)).toBe(dash.h);
    expectApart(r);
  });

  it('stacks text boxes over a single chart, which fills the rest of its page', () => {
    const one = areaOf('one');
    const r = flowLayout([{ id: 'x1', kind: 'text', cols: 4, h: 460 }, { id: 'c0', kind: 'chart', cols: 4, h: 460 }], 'one', one);
    expect(r.c0).toMatchObject({ x: 0, y: r.x1.h + GAP, w: one.w, h: one.h - r.x1.h - GAP });
  });
});

describe('resizing', () => {
  it('makes one visual smaller and leaves every other as it was', () => {
    const all = start(), { rect } = resizeTo(all.c1, 'se', -240, -150, others(all, 'c1'), dash, 'chart');
    const r = settle(all, 'c1', rect);
    expect(rect).toMatchObject({ x: all.c1.x, y: all.c1.y, w: all.c1.w - 240, h: all.c1.h - 150 });
    expect({ ...r, c1: null }).toEqual({ ...all, c1: null });
  });

  it('sends what it grows over down, at the same size, with the row below it', () => {
    const all = start();
    const wide = settle(all, 'c1', resizeTo(all.c1, 'e', 300, 0, others(all, 'c1'), dash, 'chart').rect);
    expect(wide.c2).toEqual({ ...all.c2, y: all.c1.y + all.c1.h + GAP });
    const tall = settle(all, 'k1', { ...all.k1, h: all.k1.h + 60 });
    expect(tall.k2).toEqual(all.k2);
    expect([tall.c1.y, tall.c2.y]).toEqual([all.c1.y + 60, all.c2.y + 60]);
    expect([tall.c1.h, tall.c2.h]).toEqual([all.c1.h, all.c2.h]);
    [wide, tall].forEach(expectApart);
  });

  it('stops at the smallest size and the page edge, and lines up with nearby edges', () => {
    const all = start();
    expect(resizeTo(all.c1, 'se', -9999, -9999, [], dash, 'chart').rect).toMatchObject({ w: 200, h: 140 });
    expect(resizeTo(all.c2, 'e', 500, 0, [], dash, 'chart').rect.w).toBe(all.c2.w);
    const near = resizeTo(all.c1, 'e', all.k1.x + all.k1.w - all.c1.w + 5, 0, others(all, 'c1'), dash, 'chart');
    expect(near.rect.w).toBe(all.k1.w);
    expect(near.guides.x).toEqual([all.k1.w]);
  });
});

describe('moving', () => {
  it('goes anywhere empty, lined up with the others, and leaves its old place empty', () => {
    const all = start(), m = moveTo({ ...all.k1, x: 5, y: dash.h + 6 }, others(all, 'k1'), dash);
    expect(m.rect).toMatchObject({ x: 0, y: dash.h + GAP, w: all.k1.w, h: all.k1.h });
    const r = settle(all, 'k1', m.rect);
    expect({ ...r, k1: null }).toEqual({ ...all, k1: null });
  });

  it('fits a visual into the empty space it is dropped on', () => {
    const all = start(), rest = others(all, 'k2');
    // Nudged over its neighbour, it stays beside it; a chart dropped in a card's empty place takes that place's size.
    expect(fitIn({ ...all.k2, x: all.k2.x + 60 }, { x: all.k2.x + 80, y: 50 }, rest, dash, 'kpi')).toEqual(all.k2);
    expect(fitIn({ x: all.k2.x + 20, y: 20, w: 623, h: 340 }, { x: all.k2.x + 40, y: 40 }, rest, dash, 'text')).toMatchObject({ w: all.k2.w - 20, y: 20 });
    expect(fitIn({ x: all.k2.x, y: 0, w: 623, h: 340 }, { x: all.k2.x + 40, y: 40 }, rest, dash, 'chart')).toBeNull();
  });

  it.each(['left', 'right', 'top', 'bottom', 'swap'] as const)('puts a visual at the %s of another without changing other rows', side => {
    const all = start(), r = beside(all, kinds, 'c1', 'c2', side, all.c1);
    expectApart(r);
    expect(r.k2.h).toBe(all.k2.h);
    if (side === 'right') expect(r.c1.x).toBeGreaterThan(r.c2.x);
    if (side === 'bottom') expect(r.c1).toEqual({ ...all.c2, y: all.c2.y + all.c2.h + GAP, h: all.c1.h });
    if (side === 'swap') expect(r.c1).toEqual(all.c2);
  });
});

describe('adding', () => {
  it('fills a row, then starts a new one, and keeps every size', () => {
    let r = start();
    const more: Kinds = { ...kinds, k4: 'kpi', k5: 'kpi', c3: 'chart', c4: 'chart' };
    r = append(r, more, dash, 'k4');
    expect(r.k4.y).toBe(r.k1.y);
    expect(Math.abs(r.k4.w - r.k1.w)).toBeLessThan(3);
    const before = r.c1;
    r = append(r, more, dash, 'k5');
    expect(r.k5.y).toBe(r.k1.y + r.k1.h + GAP);
    expect(r.c1).toEqual({ ...before, y: r.k5.y + r.k5.h + GAP });
    r = append(append(r, more, dash, 'c3'), more, dash, 'c4');
    expect(r.c4).toMatchObject({ y: r.c3.y, h: newSize('chart', dash).h });
    expect(r.c1.h).toBe(before.h);
    expectApart(r);
  });
});

describe('older pages', () => {
  it('keeps places that do not overlap, and separates those that do', () => {
    expect(apart(start())).toEqual(start());
    const same = { x: 10, y: 10, w: 300, h: 200 };
    expectApart(apart({ c1: same, c2: same, k1: { x: 0, y: 0, w: 400, h: 90 } }));
  });

  it('fills the page when asked', () => {
    const { k2: _, ...rest } = start(), r = fill(rest, kinds, dash);
    expectApart(r);
    expect(bottomOf(r)).toBe(dash.h);
    expect(r.k1.w + r.k3.w + GAP).toBe(dash.w);
    expect(fill(start(), kinds, dash)).toEqual(start());
  });
});
