import { describe, it, expect } from 'vitest';
import { GAP, HEAD_ROOM, areaOf, clampRect, colsW, flowLayout, freeSpot, snapMove } from '@/lib/makeover-layout';

const dash = areaOf('dash');

describe('flowLayout', () => {
  it('places a dashboard as the old six-column grid did', () => {
    const r = flowLayout([
      { id: 'k1', kind: 'kpi', cols: 2, h: 0 }, { id: 'k2', kind: 'kpi', cols: 2, h: 0 }, { id: 'k3', kind: 'kpi', cols: 2, h: 0 },
      { id: 'c1', kind: 'chart', cols: 3, h: 220 }, { id: 'c2', kind: 'chart', cols: 3, h: 220 },
    ], 'dash', dash);
    expect(r.k1).toMatchObject({ x: 0, y: 0, w: colsW(2, dash) });
    expect(r.k3.x + r.k3.w).toBe(dash.w);
    expect(r.c1).toMatchObject({ x: 0, y: r.k1.h + GAP, h: 242 });
    expect(r.c2.x).toBe(colsW(3, dash) + GAP);
  });

  it('stacks text boxes over a single chart, which fills the rest of its page', () => {
    const one = areaOf('one');
    expect(one.w).toBeLessThan(dash.w);
    const r = flowLayout([{ id: 'x1', kind: 'text', cols: 4, h: 460 }, { id: 'c0', kind: 'chart', cols: 4, h: 460 }], 'one', one);
    expect(r.c0.y).toBe(r.x1.y + r.x1.h + GAP);
    expect(r.c0).toMatchObject({ x: 0, w: one.w, h: one.h - HEAD_ROOM - r.x1.h - GAP });
    expect(r.x1.w).toBe(r.c0.w);
    // The strip above the top visual stays free for the selected visual's Sort and More options.
    expect(flowLayout([{ id: 'c0', kind: 'chart', cols: 4, h: 460 }], 'one', one).c0).toEqual({ x: 0, y: HEAD_ROOM, w: one.w, h: one.h - HEAD_ROOM });
  });
});

describe('moving and resizing', () => {
  it('lines an edge up with another visual and shows the guide', () => {
    const other = { x: 400, y: 100, w: 300, h: 200 };
    const { rect, guides } = snapMove({ x: 403, y: 517, w: 200, h: 100 }, [other], dash);
    expect(rect.x).toBe(400);
    expect(guides.x).toEqual([400]);
  });

  it('snaps to 8 pixels when nothing is near', () => {
    const { rect, guides } = snapMove({ x: 213, y: 333, w: 200, h: 100 }, [], dash);
    expect(rect).toMatchObject({ x: 216, y: 336 });
    expect(guides).toEqual({ x: [], y: [] });
  });

  it('keeps a visual on the page and no smaller than its kind allows', () => {
    expect(clampRect({ x: -50, y: 900, w: 10, h: 10 }, dash, { w: 200, h: 140 })).toEqual({ x: 0, y: dash.h - 140, w: 200, h: 140 });
  });

  it('puts a new visual in the first free spot', () => {
    const full = { x: 0, y: 0, w: dash.w, h: 300 };
    expect(freeSpot([full], 200, 100, dash).y).toBeGreaterThanOrEqual(300 + GAP);
    expect(freeSpot([{ x: 0, y: 0, w: dash.w, h: dash.h }], 200, 100, dash)).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });
});
