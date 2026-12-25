'use client';

// The one drawing behind every course chart: lesson charts, chart questions and their editors.
// Marks keep their identity, so a change of type, order, axis or grouping moves them instead of
// redrawing them. What to draw comes from lib/plot-spec.ts.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmtNum } from '@/lib/chart-makeover';
import { plotInk, type PlotSpec } from '@/lib/plot-spec';

type N = Record<string, number>;
interface El {
  k: string;
  t: 'rect' | 'dot' | 'text' | 'rule' | 'slice' | 'path' | 'area';
  n: N;
  /** How it is painted: colour, weight, the item it belongs to (`l`). */
  s?: any;
  from?: N;
}
type Anchor = 'start' | 'middle' | 'end';
interface Layout {
  els: El[];
  /** Where an item's tooltip points. */
  spots: Record<string, { x: number; y: number }>;
  /** Items in reading order, for the arrow keys. */
  order: string[];
  /** Extra tooltip lines, such as a slice's share. */
  tip: Record<string, [string, string][]>;
  hit: (x: number, y: number) => string | null;
  /** The pointer line of a line chart. */
  cross?: { y1: number; y0: number };
}

const nice = (r: number) => {
  const p = 10 ** Math.floor(Math.log10(r)),
    n = r / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
const still = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
const pctUnit = (u?: string) => /^\s*(%|percent)\s*$/i.test(u ?? '');
/** Dark or white text, whichever reads better on a colour. */
const inkOn = (c: string) => {
  const h = /^#([0-9a-f]{6})$/i.exec(c)?.[1];
  if (!h) return '#111111';
  const [r, g, b] = [0, 2, 4].map(i => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#111111' : '#ffffff';
};

let canvas: CanvasRenderingContext2D | null = null;
/** Text widths in the site's body font. */
function measure(family: string) {
  canvas ??= document.createElement('canvas').getContext('2d')!;
  const ctx = canvas;
  const tw = (s: string, px: number, weight = 500) => {
    ctx.font = `${weight} ${px}px ${family}`;
    // Digits are drawn at one width each, the width of a 0.
    return ctx.measureText(s.replace(/\d/g, '0')).width;
  };
  /** Text broken to fit a width, four lines at most. */
  const wrap = (s: string, px: number, room: number) => {
    const out: string[] = [];
    let line = '';
    for (const word of s.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && tw(next, px, 600) > room) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
    return out.length > 4 ? [...out.slice(0, 3), out[3] + '...'] : out;
  };
  const clip = (s: string, px: number, room: number) => {
    if (tw(s, px) <= room) return s;
    let t = s;
    while (t.length > 1 && tw(t + '...', px) > room) t = t.slice(0, -1);
    return t + '...';
  };
  return { tw, wrap, clip };
}

/** Moves every element from where it is drawn now to where the new scene puts it. */
function useMotion(scene: El[], size: string) {
  const [shown, setShown] = useState<El[]>([]),
    live = useRef<El[]>([]),
    was = useRef(''),
    raf = useRef(0);
  useLayoutEffect(() => {
    cancelAnimationFrame(raf.current);
    const jump = was.current !== size || still();
    was.current = size;
    if (jump) {
      live.current = scene;
      // Before paint, so a resized chart never shows a frame at its old size.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShown(scene);
      return;
    }
    const old = new Map(live.current.map(e => [e.t + e.k, e])),
      next = new Map(scene.map(e => [e.t + e.k, e]));
    const pairs = scene.map(e => {
      const o = old.get(e.t + e.k);
      const same = o && Object.keys(o.n).length === Object.keys(e.n).length;
      return { e, a: same ? o!.n : { ...e.n, ...e.from, o: 0 }, b: e.n };
    });
    const gone = live.current.filter(e => !next.has(e.t + e.k)).map(e => ({ e, a: e.n, b: { ...e.n, ...e.from, o: 0 } }));
    const t0 = performance.now(),
      D = 520;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / D),
        q = 1 - (1 - p) ** 3,
        fast = Math.min(1, p * 2.4);
      const mix = ({ e, a, b }: { e: El; a: N; b: N }): El => ({
        ...e,
        n: Object.fromEntries(Object.keys(b).map(k => [k, a[k] + (b[k] - a[k]) * (k === 'o' && b.o < a.o ? fast : q)])),
      });
      live.current = p < 1 ? [...gone.map(mix), ...pairs.map(mix)] : scene;
      setShown(live.current);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [scene, size]);
  return shown;
}

/** Rows that share a label drawn apart: repeats get an invisible mark, which picks leave out. */
const REPEAT = '\u200b';
function distinct(spec: PlotSpec): PlotSpec {
  const seen = new Map<string, number>();
  const rows = spec.rows.map(r => {
    const k = seen.get(r.l) ?? 0;
    seen.set(r.l, k + 1);
    return k ? { ...r, l: r.l + REPEAT.repeat(k) } : r;
  });
  return seen.size === rows.length ? spec : { ...spec, rows };
}

export function Plot({
  spec,
  dark,
  height: H,
  lit,
  onLit,
  onPick,
  state,
  fill,
  tips = true,
  label,
  ring,
  picked: isPick,
  over,
  layer,
}: {
  /** Drawn over the chart, given where each item is: the review's numbered pins. */
  layer?: (spots: Record<string, { x: number; y: number }>, width: number) => React.ReactNode;
  /** Marks outlined one by one, for charts where a single series' mark can be picked; and a panel shown by an item. */
  picked?: (l: string, j: number) => boolean;
  over?: { l: string; node: React.ReactNode };
  /** An item picked while editing: outlined, with the rest left as they are. */
  ring?: string;
  spec: PlotSpec;
  dark: boolean;
  height: number;
  lit: string | null;
  onLit: (l: string | null) => void;
  onPick?: (l: string, j: number) => void;
  /** Marks for a question: the picked, right and wrong items. */
  state?: (l: string) => { tone: 'pick' | 'right' | 'wrong'; tag?: string } | undefined;
  /** A colour of its own for some items, such as the pick in an exam: no outline, and the rest stay as they are. */
  fill?: (l: string) => string | undefined;
  tips?: boolean;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null),
    [W, setW] = useState(0),
    s = useMemo(() => distinct(spec), [spec]),
    k = plotInk(dark),
    [font, setFont] = useState('sans-serif'),
    [fonts, setFonts] = useState(false);
  useEffect(() => {
    let on = true;
    document.fonts.ready.then(() => on && setFonts(true));
    return () => {
      on = false;
    };
  }, []);
  useLayoutEffect(() => {
    const el = box.current!,
      ro = new ResizeObserver(() => setW(Math.floor(el.clientWidth)));
    setW(Math.floor(el.clientWidth));
    setFont(getComputedStyle(el).fontFamily);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const m = Math.max(1, s.names?.length ?? 1),
    pct = pctUnit(s.unit);
  const withUnit = (v: number) => (pct || !s.unit ? num(v) : /^\$/.test(s.unit) ? `$${num(v)}${s.unit.slice(1).trimEnd()}` : `${num(v)} ${s.unit}`);
  const num = (v: number) => (s.fmt ? fmtNum(v, s.fmt) : v.toLocaleString('en-US', { maximumFractionDigits: 1 })) + (pct ? '%' : '');
  const pickable = !!onPick;
  const L = useMemo((): Layout => {
    const els: El[] = [],
      spots: Record<string, { x: number; y: number }> = {};
    if (!W || !s.rows.length) return { els, spots, hit: () => null, order: [], tip: {} };
    const { tw, wrap, clip } = measure(font);
    const total = (r: { v: number[] }) => r.v.reduce((a, b) => a + b, 0),
      by = (r: { v: number[] }) => (m > 1 ? total(r) : r.v[0]);
    let rows = s.rows;
    if (s.sort === 'desc') rows = [...rows].sort((a, b) => by(b) - by(a));
    if (s.sort === 'asc') rows = [...rows].sort((a, b) => by(a) - by(b));
    const wf = s.type === 'waterfall',
      sumAll = rows.reduce((a, r) => a + r.v[0], 0),
      tip: Record<string, [string, string][]> = {};
    if (wf) rows = [...rows, { l: 'Total', v: [sumAll] }];
    const n = rows.length,
      fs = (W < 420 ? 11.5 : 12.5) * { small: 0.9, medium: 1, large: 1.22 }[s.size ?? 'medium'],
      order = rows.map(r => r.l);
    const on = (l: string) => !s.focus?.length || s.focus.includes(l),
      tone = (l: string) => state?.(l)?.tone;
    const own = (l: string) => {
      const f = s.fills?.[l];
      return f === undefined ? undefined : f === 'grey' ? k.grey : f || s.colour;
    };
    const fill = (l: string, j: number, i: number) =>
      wf && i === n - 1
        ? dark
          ? '#8b93a1'
          : '#5b6472'
        : m > 1
          ? (s.cell?.(l, j) ?? s.cat[j])
          : (own(l) ??
            (s.focus?.length ? (on(l) ? s.colour : s.rest || k.grey) : s.multi ? s.cat[s.rows.findIndex(r => r.l === l) % s.cat.length] : s.colour));
    const text = (key: string, x: number, y: number, str: string, a: Anchor, o: any = {}) =>
      els.push({ k: key, t: 'text', n: { x, y, o: 1, r: o.r ?? 0 }, s: { str, a, fs, c: k.text, w: 500, ...o } });
    const picked = (l: string) => {
      const t = tone(l);
      return t ? { c: k.head, w: 700 } : s.focus?.includes(l) ? { c: k.head, w: 700 } : {};
    };

    // Notes: beside its bar on a bar chart, otherwise in a band above the marks with a dashed line down to the item.
    const pins = ['column', 'bar', 'line', 'area', 'scatter'].includes(s.type),
      nfs = fs + 0.5,
      lh = nfs + 5;
    const all = (s.notes ?? []).filter(x => x.t.trim()).map(x => ({ ...x, on: pins && rows.some(r => r.l === x.on) ? x.on : '' })),
      side = all.filter(x => s.type === 'bar' && x.on);
    const top = all.filter(x => !side.includes(x)),
      roomN = top.length > 1 ? (W - 14 * (top.length - 1)) / top.length : Math.min(W - 4, Math.max(160, W * 0.5)),
      band = top.map(x => ({ ...x, lines: wrap(x.t, nfs, roomN) }));
    const bh = band.length ? Math.max(...band.map(b => b.lines.length)) * lh + 16 : 0,
      noted = (l: string) => band.some(b => b.on === l);
    const drawBand = (at: (l: string) => { x: number; y: number } | undefined) => {
      const ps = band
        .map((b, i) => {
          const a = b.on ? at(b.on) : undefined,
            w = Math.max(...b.lines.map(t => tw(t, nfs, 600))) + 2;
          return { ...b, i, a, w, x: a ? a.x - w / 2 : W - w };
        })
        .sort((p, q) => p.x - q.x);
      for (let i = ps.length - 1; i >= 0; i--) ps[i].x = Math.min(ps[i].x, (i === ps.length - 1 ? W : ps[i + 1].x - 14) - ps[i].w);
      ps.forEach((p, i) => {
        p.x = Math.max(p.x, i ? ps[i - 1].x + ps[i - 1].w + 14 : 0);
      });
      ps.forEach(p => {
        p.lines.forEach((t, q) =>
          text(`note${p.i}|${q}`, p.a ? p.x + p.w / 2 : p.x + p.w, 9 + q * lh, t, p.a ? 'middle' : 'end', { c: k.head, w: 600, fs: nfs }),
        );
        if (p.a) {
          const y = 9 + p.lines.length * lh - 3,
            x = Math.min(p.x + p.w - 6, Math.max(p.x + 6, p.a.x));
          if (p.a.y - y > 4)
            els.push({
              k: 'lead' + p.i,
              t: 'rule',
              n: { x1: x, x2: p.a.x, y1: y, y2: p.a.y, o: 1 },
              s: { c: k.faint, dash: 1, top: 1 },
              from: { y2: y },
            });
        }
      });
    };

    if (s.type === 'funnel') {
      const x0 = Math.min(W * 0.4, Math.max(...rows.map(r => tw(r.l, fs, 700))) + 16),
        mx = Math.max(...rows.map(r => r.v[0]), 1),
        slot = Math.min(76, (H - bh - 4) / n),
        th = Math.max(8, slot - 6),
        cx = (x0 + W) / 2;
      rows.forEach((r, i) => {
        const w = Math.max(4, ((W - x0) * r.v[0]) / mx),
          y = bh + 2 + i * slot,
          f = fill(r.l, 0, i),
          v = num(r.v[0]),
          fits = tw(v, fs, 700) + 12 < w;
        els.push({ k: r.l + '|0', t: 'rect', n: { x: cx - w / 2, y, w, h: th, o: 1, rr: 6 }, s: { f, l: r.l, all: 1 }, from: { w: 1, x: cx } });
        text('n' + r.l, x0 - 12, y + th / 2, clip(r.l, fs, x0 - 14), 'end', { l: r.l, ...picked(r.l) });
        if (s.labels)
          text(`v${r.l}|0`, fits ? cx : cx + w / 2 + 8, y + th / 2, v, fits ? 'middle' : 'start', { l: r.l, c: fits ? inkOn(f) : k.head, w: 700 });
        spots[r.l] = { x: cx, y: y + 2 };
      });
      drawBand(() => undefined);
      return { els, spots, order, tip, hit: (_: number, y: number) => order[Math.floor((y - bh - 2) / slot)] ?? null };
    }
    if (s.type === 'treemap') {
      const cells: { l: string; x: number; y: number; w: number; h: number }[] = [],
        big = [...rows].filter(r => r.v[0] > 0).sort((a, b) => b.v[0] - a.v[0]);
      const lay = (list: typeof big, x: number, y: number, w: number, h: number) => {
        if (!list.length) return;
        if (list.length === 1) {
          cells.push({ l: list[0].l, x, y, w, h });
          return;
        }
        const tot = list.reduce((a, r) => a + r.v[0], 0);
        let acc = 0,
          cut = 0;
        while (cut < list.length - 1 && acc + list[cut].v[0] <= tot / 2) acc += list[cut++].v[0];
        if (!cut) {
          acc = list[0].v[0];
          cut = 1;
        }
        const f = acc / tot;
        if (w >= h) {
          lay(list.slice(0, cut), x, y, w * f, h);
          lay(list.slice(cut), x + w * f, y, w * (1 - f), h);
        } else {
          lay(list.slice(0, cut), x, y, w, h * f);
          lay(list.slice(cut), x, y + h * f, w, h * (1 - f));
        }
      };
      lay(big, 0, bh, W, H - bh);
      cells.forEach(c => {
        const i = rows.findIndex(r => r.l === c.l),
          f = fill(c.l, 0, i),
          v = rows[i].v[0],
          share = `${Math.round((v / (sumAll || 1)) * 100)}%`;
        els.push({
          k: c.l + '|0',
          t: 'rect',
          n: { x: c.x + 1.5, y: c.y + 1.5, w: Math.max(1, c.w - 3), h: Math.max(1, c.h - 3), o: 1, rr: 6 },
          s: { f, l: c.l, all: 1 },
        });
        if (c.w > 46 && c.h > 26) text('n' + c.l, c.x + 11, c.y + 16, clip(c.l, fs, c.w - 20), 'start', { l: c.l, c: inkOn(f), w: 600, solid: 1 });
        if (s.labels && c.w > 46 && c.h > 46)
          text(`v${c.l}|0`, c.x + 11, c.y + 16 + fs + 6, num(v), 'start', { l: c.l, c: inkOn(f), w: 700, solid: 1 });
        tip[c.l] = [['Share', share]];
        spots[c.l] = { x: c.x + c.w / 2, y: c.y + c.h / 2 - 4 };
      });
      drawBand(() => undefined);
      return {
        els,
        spots,
        order: big.map(r => r.l),
        tip,
        hit: (x: number, y: number) => cells.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)?.l ?? null,
      };
    }
    if (s.type === 'scatter') {
      const ax = s.axisTitles ? fs + 10 : 0,
        ys = rows.map(r => r.v[0]),
        xs = rows.map(r => r.x ?? 0),
        lo = s.min === 'cut' ? 0 : (s.min ?? 0),
        sy = nice((Math.max(...ys, s.ref?.v ?? 0, 1) - lo) / 5),
        sx = nice(Math.max(...xs, 1) / (W < 420 ? 4 : 6)),
        hy = lo + Math.max(1, Math.ceil((Math.max(...ys, s.ref?.v ?? 0) - lo) / sy - 1e-9)) * sy,
        hx = Math.max(1, Math.ceil(Math.max(...xs) / sx - 1e-9)) * sx;
      const ty: number[] = [],
        tx: number[] = [];
      for (let t = lo; t <= hy + sy / 9; t += sy) ty.push(+t.toPrecision(10));
      for (let t = 0; t <= hx + sx / 9; t += sx) tx.push(+t.toPrecision(10));
      const x0 = Math.max(...ty.map(t => tw(num(t), fs))) + 12 + ax,
        y0 = H - 46,
        y1 = bh + 14,
        x1 = W - (s.ref ? tw(`${s.ref.t} ${num(s.ref.v)}`, fs, 700) + 12 : 14),
        X = (v: number) => x0 + (v / hx) * (x1 - x0),
        Y = (v: number) => y0 - Math.max(0, (v - lo) / (hy - lo)) * (y0 - y1);
      ty.forEach((t, i) => {
        if (i ? s.grid !== false : s.base !== false)
          els.push({ k: 'g' + i, t: 'rule', n: { x1: x0, x2: x1, y1: Y(t), y2: Y(t), o: 1 }, s: { c: i ? k.grid : k.axis } });
        text('t' + i, x0 - 8, Y(t), num(t), 'end', { c: k.faint });
      });
      tx.forEach((t, i) => {
        if (i ? s.grid !== false : s.base !== false) els.push({ k: 'gx' + i, t: 'rule', n: { x1: X(t), x2: X(t), y1, y2: y0, o: 1 }, s: { c: i ? k.grid : k.axis } });
        text('tx' + i, X(t), y0 + 16, s.fmt ? fmtNum(t, s.fmt) : t.toLocaleString('en-US'), 'middle', { c: k.faint });
      });
      text('xt', (x0 + x1) / 2, H - 8, s.xName ?? '', 'middle', { c: k.head, w: 600 });
      if (ax) text('yt', fs / 2 + 1, (y0 + y1) / 2, s.vName ?? '', 'middle', { c: k.head, w: 600, r: -90 });
      const taken: [number, number, number, number][] = rows.map(r => [X(r.x ?? 0) - 7, Y(r.v[0]) - 7, X(r.x ?? 0) + 7, Y(r.v[0]) + 7]);
      rows.forEach((r, i) => {
        const x = X(r.x ?? 0),
          y = Y(r.v[0]),
          hot = s.focus?.includes(r.l);
        els.push({ k: r.l + '|0', t: 'dot', n: { x, y, r: hot ? 7.5 : 6, o: 1 }, s: { f: fill(r.l, 0, i), l: r.l } });
        if (s.labels || hot) {
          const w = tw(r.l, fs, 600),
            tries: [number, number, Anchor][] = [
              [x + 11, y, 'start'],
              [x - 11, y, 'end'],
              [x, y - 16, 'middle'],
              [x, y + 17, 'middle'],
            ];
          const boxOf = ([a, b, t]: [number, number, Anchor]): [number, number, number, number] => {
            const l = t === 'start' ? a : t === 'end' ? a - w : a - w / 2;
            return [l, b - fs / 2, l + w, b + fs / 2];
          };
          const free =
            tries.find(t => {
              const b = boxOf(t);
              return b[0] > x0 && b[2] < W && b[1] > bh && b[3] < y0 && !taken.some(o => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3]);
            }) ?? tries[0];
          taken.push(boxOf(free));
          text('n' + r.l, free[0], free[1], r.l, free[2], { l: r.l, ...picked(r.l) });
        }
        spots[r.l] = { x, y: y - 6 };
        tip[r.l] = [[s.xName || 'Across', s.fmt ? fmtNum(r.x ?? 0, s.fmt) : (r.x ?? 0).toLocaleString('en-US')]];
      });
      if (s.ref) {
        els.push({
          k: 'ref',
          t: 'rule',
          n: { x1: x0, x2: x1, y1: Y(s.ref.v), y2: Y(s.ref.v), o: 1 },
          s: { c: k.head, dash: 1, top: 1 },
          from: { x2: x0 },
        });
        text('refl', x1 + 8, Y(s.ref.v), `${s.ref.t} ${num(s.ref.v)}`, 'start', { c: k.head, w: 700 });
      }
      drawBand(l => (spots[l] ? { x: spots[l].x, y: spots[l].y - 6 } : undefined));
      return {
        els,
        spots,
        order: [...rows].sort((a, b) => (a.x ?? 0) - (b.x ?? 0)).map(r => r.l),
        tip,
        hit: (x: number, y: number) => {
          let b: string | null = null,
            d = 60;
          rows.forEach(r => {
            const q = Math.hypot(x - X(r.x ?? 0), y - Y(r.v[0]));
            if (q < d) {
              d = q;
              b = r.l;
            }
          });
          return b;
        },
      };
    }

    if (s.type === 'pie' || s.type === 'donut') {
      const sum = rows.reduce((a, r) => a + r.v[0], 0) || 1,
        val = (r: { v: number[] }) => (s.labels ? (s.pieShare ? `${Math.round((r.v[0] / sum) * 100)}%` : num(r.v[0])) : '');
      const room = Math.max(...rows.map(r => tw(r.l, fs) + (s.labels ? tw(val(r), fs, 700) + 6 : 0))) + 24;
      const beside = (W - room * 2) / 2,
        under = beside < 84,
        cols = Math.max(1, Math.min(3, Math.floor(W / (room + 6)))),
        per = Math.ceil(n / cols),
        keyH = under ? per * (fs + 9) + 14 : 0;
      const R = Math.max(50, under ? Math.min((H - bh - keyH - 8) / 2, W / 2 - 8) : Math.min((H - bh - 34) / 2, beside)),
        cx = W / 2,
        cy = bh + (under ? R + 4 : (H - bh) / 2),
        hole = s.type === 'donut' ? R * 0.6 : 0;
      let a = 0;
      const labs: { r: (typeof rows)[number]; mid: number; right: boolean; y: number }[] = [];
      const ends: { l: string; b: number }[] = [];
      rows.forEach((r, i) => {
        const b = a + (r.v[0] / sum) * Math.PI * 2,
          mid = (a + b) / 2;
        els.push({
          k: r.l,
          t: 'slice',
          n: { cx, cy, r: R, h: hole, a, b, o: 1 },
          s: { f: fill(r.l, 0, i), l: r.l },
          from: { a: a * 0.6, b: a * 0.6 + 0.01 },
        });
        labs.push({ r, mid, right: Math.sin(mid) >= 0, y: cy - Math.cos(mid) * (R + 14) });
        tip[r.l] = [['Share', `${Math.round((r.v[0] / sum) * 100)}%`]];
        spots[r.l] = { x: cx + Math.sin(mid) * R * (hole ? 0.8 : 0.62), y: cy - Math.cos(mid) * R * (hole ? 0.8 : 0.62) - 6 };
        ends.push({ l: r.l, b });
        a = b;
      });
      [true, false].forEach(side => {
        const g = labs.filter(x => x.right === side).sort((p, q) => p.y - q.y),
          lh = fs + 6;
        g.forEach((x, i) => {
          if (i) x.y = Math.max(x.y, g[i - 1].y + lh);
        });
        for (let i = g.length - 1; i >= 0; i--) g[i].y = Math.min(g[i].y, i === g.length - 1 ? H - 8 : g[i + 1].y - lh);
      });
      // No room beside a narrow chart: the names go under it, so the slices stay large enough to read and touch.
      if (under)
        rows.forEach((r, i) => {
          const x = Math.floor(i / per) * (W / cols) + 6,
            y = H - keyH + 18 + (i % per) * (fs + 9),
            v = val(r);
          els.push({ k: 'k' + r.l, t: 'dot', n: { x, y, r: 6, o: 1 }, s: { f: fill(r.l, 0, i) } });
          text('n' + r.l, x + 12, y, r.l, 'start', { l: r.l, ...picked(r.l) });
          if (v) text('v' + r.l, x + 18 + tw(r.l, fs, 600), y, v, 'start', { l: r.l, c: k.head, w: 700 });
        });
      else
        labs.forEach(({ r, right, y }) => {
          const dy = Math.min(R + 12, Math.abs(y - cy)),
            x = cx + (right ? 1 : -1) * (Math.sqrt((R + 13) ** 2 - dy * dy) + 2),
            v = val(r),
            nw = tw(r.l, fs, 600);
          text('n' + r.l, right ? x : x - (v ? tw(v, fs, 700) + 7 : 0), y, r.l, right ? 'start' : 'end', { l: r.l, ...picked(r.l) });
          if (v) text('v' + r.l, right ? x + nw + 6 : x, y, v, right ? 'start' : 'end', { l: r.l, c: k.head, w: 700 });
        });
      if (hole && !s.pieShare) {
        text('tot', cx, cy - 6, num(sum), 'middle', { fs: 20, w: 700, c: k.head });
        text('totl', cx, cy + 14, 'total', 'middle', { c: k.faint });
      }
      drawBand(() => undefined);
      return {
        els,
        spots,
        order,
        tip,
        hit: (x: number, y: number) => {
          const d = Math.hypot(x - cx, y - cy);
          if (d > R + 6 || d < hole) return null;
          const t = (Math.atan2(x - cx, cy - y) + Math.PI * 2) % (Math.PI * 2);
          return ends.find(e => t <= e.b)?.l ?? null;
        },
      };
    }

    const bar = s.type === 'bar',
      line = s.type === 'line' || s.type === 'area',
      stack = !!s.stacked && !line && m > 1;
    const vals = rows.flatMap(r => (stack ? [total(r)] : r.v)),
      hi0 = Math.max(...vals, s.ref?.v ?? 0, 1),
      lo0 = s.min === 'cut' ? Math.min(...vals) * 0.75 : (s.min ?? 0);
    const step = nice((hi0 - lo0) / (H < 200 ? 3 : H < 280 && W < 420 ? 4 : 5) || 1),
      lo = s.min === 'cut' ? Math.floor(lo0 / step) * step : lo0,
      hi = lo + Math.max(1, Math.ceil((hi0 - lo) / step - 1e-9)) * step;
    const f = (v: number) => Math.max(0, (v - lo) / (hi - lo)),
      ticks: number[] = [];
    for (let t = lo; t <= hi + step / 9; t += step) ticks.push(+t.toPrecision(10));
    const tk = (t: number) => (s.fmt ? num(t) : t >= 10000 ? `${+(t / 1000).toPrecision(4)}k` : num(t)),
      axis = !s.hideAxis;
    const lineEnds = line && m > 1 && s.ends !== false,
      endW = lineEnds ? Math.max(...s.names!.map(x => tw(x, fs, 700))) + 14 : 0;
    const ax = s.axisTitles ? fs + 10 : 0;
    const names = Math.max(...rows.map(r => tw(r.l, fs, 700)));
    const x0 = (bar ? Math.min(W * 0.4, names + 14) : axis ? Math.max(...ticks.map(t => tw(tk(t), fs))) + 12 : 2) + (bar || axis ? ax : 0);
    const sideW = Math.min(150, W * 0.3),
      sides = side.map(x => ({ ...x, lines: wrap(x.t, nfs, sideW) })),
      noteR = sides.length ? Math.max(...sides.flatMap(x => x.lines.map(t => tw(t, nfs, 600)))) + 30 : 0;
    const refW = s.ref && !bar ? tw(`${s.ref.t} ${num(s.ref.v)}`, fs, 700) + 10 : 0;
    const x1 =
      W -
      (bar
        ? (s.labels && (!s.inside || stack) ? Math.max(...rows.map(r => tw(num(stack ? total(r) : Math.max(...r.v)), fs, 700))) + 12 : 18) + noteR
        : Math.max(4, endW, refW));
    const slot0 = (x1 - x0) / n,
      tight = !bar && names > slot0 - 2,
      every = tight && line && n > 7 && !pickable ? Math.ceil((names + 6) / slot0) : 1,
      slant = tight && every === 1;
    const y0 = (bar ? (axis ? H - 26 : H - 4) : H - (slant ? Math.min(74, names * 0.62 + 16) : 28)) - (bar && !axis ? 0 : ax),
      y1 = bar ? bh + 2 : bh + (s.labels && !s.inside ? 24 : 12) + (line && s.labels && band.length ? 4 : 0);
    const X = (v: number) => x0 + f(v) * (x1 - x0),
      Y = (v: number) => y0 - f(v) * (y0 - y1);
    // Grid lines keep one key per position, so they slide between the two directions and fade when turned off.
    ticks.forEach((t, i) => {
      const base = i === 0;
      if (base ? s.base !== false : s.grid !== false)
        els.push(
          bar
            ? { k: 'g' + i, t: 'rule', n: { x1: X(t), x2: X(t), y1, y2: y0, o: 1 }, s: { c: base ? k.axis : k.grid } }
            : { k: 'g' + i, t: 'rule', n: { x1: x0, x2: x1, y1: Y(t), y2: Y(t), o: 1 }, s: { c: base ? k.axis : k.grid } },
        );
      if (axis) bar ? text('t' + i, X(t), y0 + 16, tk(t), 'middle', { c: k.faint }) : text('t' + i, x0 - 8, Y(t), tk(t), 'end', { c: k.faint });
    });
    if (ax) {
      const vt = s.vName ?? 'Value',
        ct = s.catName ?? 'Category';
      if (bar || axis) text('yt', fs / 2 + 1, (y0 + y1) / 2, bar ? ct : vt, 'middle', { c: k.head, w: 600, r: -90 });
      if (!bar || axis) text('xt', (x0 + x1) / 2, H - 7, bar ? vt : ct, 'middle', { c: k.head, w: 600 });
    }
    let cum = 0;
    const slot = (bar ? y0 - y1 : x1 - x0) / n,
      mid = (i: number) => (bar ? y1 : x0) + slot * (i + 0.5),
      group = slot * (m > 1 && !stack ? 0.74 : 0.62),
      each = stack || m < 2 ? Math.min(group, 88) : group / m,
      // Many bars in a short chart: their labels shrink to fit, then every other name is left out.
      bfs = Math.max(8, Math.min(fs, slot * 0.95)),
      nth = Math.ceil(bfs / slot);
    rows.forEach((r, i) => {
      const c = mid(i),
        g0 = c - (stack || m < 2 ? each : group) / 2,
        last = wf && i === n - 1,
        faded = m > 1 && !!s.focus?.length && !on(r.l) ? 0.28 : undefined;
      let run = wf && !last ? cum : 0;
      const from0 = run;
      if (wf && !last) cum += r.v[0];
      bar
        ? i % nth === 0 && text('n' + r.l, x0 - 10, c, clip(r.l, bfs, x0 - 12 - ax), 'end', { l: r.l, fs: bfs, ...picked(r.l) })
        : i % every === 0 &&
          text('n' + r.l, slant ? c + 5 : c, y0 + (slant ? 12 : 17), slant ? clip(r.l, fs, 92) : r.l, slant ? 'end' : 'middle', {
            l: r.l,
            r: slant ? -38 : 0,
            ...picked(r.l),
          });
      if (!line)
        r.v.forEach((v, j) => {
          const a = stack ? run : wf ? Math.max(lo, from0) : lo,
            b = stack ? run + v : wf ? from0 + v : v,
            off = stack || m < 2 ? 0 : j * each;
          run += v;
          const th = Math.max(2, each - (m > 1 && !stack ? 2 : 0)),
            seam = stack && j ? 1.5 : 0,
            end = !stack || j === m - 1;
          const q = bar
            ? { x: X(a) + seam, y: g0 + off, w: Math.max(1, X(b) - X(a) - seam), h: th }
            : { x: g0 + off, y: Y(b), w: th, h: Math.max(1, Y(a) - Y(b) - seam) };
          els.push({
            k: r.l + '|' + j,
            t: 'rect',
            n: { ...q, o: 1, rr: end ? 4 : 0 },
            s: { f: fill(r.l, j, i), l: r.l, bar, op: faded, foot: s.base === false && (!stack || !j) },
            from: bar ? { w: 1, x: X(a) } : { h: 1, y: Y(a) },
          });
          const f0 = fill(r.l, j, i),
            t0 = num(v),
            fits = bar ? tw(t0, fs, 700) + 12 < q.w && fs + 2 <= q.h : fs + 8 < q.h && tw(t0, fs, 700) < q.w + (m < 2 ? 4 : 0);
          if (s.labels && s.inside && fits)
            bar
              ? text(`v${r.l}|${j}`, stack ? q.x + q.w / 2 : X(b) - 7, g0 + off + th / 2, t0, stack ? 'middle' : 'end', {
                  l: r.l,
                  c: inkOn(f0),
                  w: 700,
                  op: faded,
                })
              : text(`v${r.l}|${j}`, g0 + off + th / 2, stack ? q.y + q.h / 2 : Y(b) + fs / 2 + 5, t0, 'middle', {
                  l: r.l,
                  c: inkOn(f0),
                  w: 700,
                  op: faded,
                });
          else if (s.labels && !stack)
            bar
              ? text(`v${r.l}|${j}`, X(b) + 7, g0 + off + th / 2, num(v), 'start', { l: r.l, fs: Math.max(8, Math.min(fs, each * 1.5)), c: k.head, w: 700 })
              : text(`v${r.l}|${j}`, g0 + off + th / 2, Y(b) - 10, num(v), 'middle', { l: r.l, c: k.head, w: 700 });
        });
      if (s.labels && stack)
        bar
          ? text(`v${r.l}|t`, X(total(r)) + 7, c, num(total(r)), 'start', { l: r.l, c: k.head, w: 700 })
          : text(`v${r.l}|t`, c, Y(total(r)) - 10, num(total(r)), 'middle', { l: r.l, c: k.head, w: 700 });
      if (wf && i < n - 1)
        els.push({
          k: 'j' + i,
          t: 'rule',
          n: { x1: g0 + each, x2: mid(i + 1) - each / 2, y1: Y(from0 + r.v[0]), y2: Y(from0 + r.v[0]), o: 1 },
          s: { c: k.axis },
        });
      if (wf && !last) tip[r.l] = [['Running total', num(from0 + r.v[0])]];
      const top = stack ? total(r) : wf ? from0 + r.v[0] : Math.max(...r.v);
      spots[r.l] = bar ? { x: Math.min(X(top), x1), y: g0 } : { x: c, y: Y(top) - (s.labels && !line && !s.inside ? 18 : line ? 8 : 3) };
    });
    if (line)
      for (let j = m - 1; j >= 0; j--) {
        const pts: N = { o: 1 },
          col =
            m > 1
              ? s.cat[j]
              : s.focus?.length
                ? s.rest || (dark ? '#7b8494' : '#aab1bd')
                : s.multi && s.type === 'line'
                  ? dark
                    ? '#7b8494'
                    : '#aab1bd'
                  : s.colour;
        rows.forEach((r, i) => {
          pts['x' + i] = mid(i);
          pts['y' + i] = Y(r.v[j]);
        });
        if (s.type === 'area') els.push({ k: 'a' + j, t: 'area', n: { ...pts, b: y0 }, s: { f: col, n } });
        els.push({ k: 'p' + j, t: 'path', n: pts, s: { c: col, n, lw: { thin: 1.6, medium: 2.5, thick: 4.5 }[s.lineW ?? 'medium'] } });
        rows.forEach((r, i) => {
          const hot = !!s.focus?.includes(r.l),
            mine = m < 2 ? own(r.l) : undefined,
            show = hot || !!mine || (s.markers ?? n <= 12);
          els.push({
            k: r.l + '|' + j,
            t: 'dot',
            n: { x: mid(i), y: Y(r.v[j]), r: hot ? 6.5 : show ? (slot < 34 ? 3.5 : 4.5) : 0, o: 1 },
            s: {
              f: mine ?? (m > 1 ? (s.cell?.(r.l, j) ?? col) : hot ? s.colour : s.multi ? fill(r.l, 0, i) : col),
              l: r.l,
              op: m > 1 && s.focus?.length && !hot ? 0.35 : undefined,
            },
          });
          const up = m < 2 ? !noted(r.l) : r.v[j] >= Math.max(...r.v);
          if (s.labels || hot) text(`v${r.l}|${j}`, mid(i), Y(r.v[j]) + (up ? -16 : 18), num(r.v[j]), 'middle', { l: r.l, c: k.head, w: 700 });
        });
      }
    if (lineEnds) {
      const e = s.names!.map((nm, j) => ({ nm, j, y: Y(rows[n - 1].v[j]) })).sort((p, q) => p.y - q.y);
      e.forEach((x, i) => {
        if (i) x.y = Math.max(x.y, e[i - 1].y + fs + 5);
      });
      e.forEach(x => text('e' + x.j, x1 - slot / 2 + 10, x.y, x.nm, 'start', { c: k.head, w: 700 }));
    }
    if (s.ref) {
      const q = bar ? { x1: X(s.ref.v), x2: X(s.ref.v), y1, y2: y0 } : { x1: x0, x2: x1, y1: Y(s.ref.v), y2: Y(s.ref.v) };
      els.push({ k: 'ref', t: 'rule', n: { ...q, o: 1 }, s: { c: k.head, dash: 1, top: 1 }, from: bar ? { y2: y1 } : { x2: x0 } });
      const t = `${s.ref.t} ${num(s.ref.v)}`;
      bar
        ? text('refl', X(s.ref.v) + 6, y0 - 10, t, 'start', { c: k.head, w: 700, halo: 1 })
        : text('refl', x1 + 8, Y(s.ref.v), t, 'start', { c: k.head, w: 700 });
    }
    let below = -1e9;
    sides
      .map(x => ({ x, i: order.indexOf(x.on) }))
      .sort((p, q) => p.i - q.i)
      .forEach(({ x, i }) => {
        const v = stack ? total(rows[i]) : Math.max(...rows[i].v),
          sx = X(v) + (s.labels && (!s.inside || stack) ? tw(num(v), fs, 700) + 14 : 8),
          h = x.lines.length * lh,
          y = Math.max(mid(i) - h / 2, below + 6, 0);
        below = y + h;
        els.push({ k: 'lead' + x.on, t: 'rule', n: { x1: sx, x2: sx + 14, y1: mid(i), y2: mid(i), o: 1 }, s: { c: k.faint, dash: 1, top: 1 } });
        x.lines.forEach((t, q) => text(`note${x.on}|${q}`, sx + 20, y + lh / 2 + q * lh, t, 'start', { c: k.head, w: 600, fs: nfs }));
      });
    drawBand(l => {
      const i = order.indexOf(l);
      return i < 0 ? undefined : { x: mid(i), y: Y(stack ? total(rows[i]) : Math.max(...rows[i].v)) - (line ? 10 : s.labels && !s.inside ? 22 : 6) };
    });
    return {
      els,
      spots,
      order,
      tip,
      cross: line ? { y1, y0 } : undefined,
      hit: (x: number, y: number) => {
        const i = Math.floor((bar ? y - y1 : x - x0) / slot);
        return order[Math.max(0, Math.min(n - 1, i))] ?? null;
      },
    };
    // k, m and num follow s and dark; fonts redraws once the page's fonts have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, W, H, dark, state, font, fonts, pickable]);
  const els = useMotion(L.els, `${W}x${H}${dark}${font}${fonts}`);
  const at = lit ? L.spots[lit] : undefined,
    row = lit
      ? (s.rows.find(r => r.l === lit) ??
        (s.type === 'waterfall' && lit === 'Total' ? { l: lit, v: [s.rows.reduce((a, r) => a + r.v[0], 0)] } : undefined))
      : undefined;
  const find = (e: React.PointerEvent | React.MouseEvent) => {
    const b = box.current!.getBoundingClientRect(),
      z = b.width / W || 1;
    return L.hit((e.clientX - b.left) / z, (e.clientY - b.top) / z);
  };
  /** Which series' mark was clicked: the one under the pointer, else the nearest of that item. */
  const markAt = (e: React.MouseEvent, l: string) => {
    const b = box.current!.getBoundingClientRect(),
      px = e.clientX - b.left,
      py = e.clientY - b.top;
    let j = 0,
      d = 1e9;
    L.els.forEach(x => {
      if (x.s?.l !== l || (x.t !== 'rect' && x.t !== 'dot')) return;
      const w = x.n.w ?? 0,
        h = x.n.h ?? 0,
        q = Math.hypot(Math.max(x.n.x - px, 0, px - x.n.x - w), Math.max(x.n.y - py, 0, py - x.n.y - h));
      if (q < d) {
        d = q;
        j = Number(x.k.slice(x.k.lastIndexOf('|') + 1)) || 0;
      }
    });
    return j;
  };
  const anyState = state && s.rows.some(r => state(r.l));
  const dim = (l?: string) => {
    if (!l || fill?.(l)) return 1;
    if (anyState && !state!(l) && l !== lit) return 0.32;
    return lit && l !== lit && !anyState ? 0.35 : 1;
  };
  const key = (e: React.KeyboardEvent) => {
    const d = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0,
      i = lit ? L.order.indexOf(lit) : -1;
    if (d) {
      e.preventDefault();
      onLit(L.order[(i + d + L.order.length) % L.order.length] ?? null);
    } else if (e.key === 'Escape') onLit(null);
    else if (onPick && lit && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onPick(lit.replaceAll(REPEAT, ''), 0);
    }
  };
  const poly = (n: N, c: number) => Array.from({ length: c }, (_, i) => `${n['x' + i].toFixed(1)} ${n['y' + i].toFixed(1)}`).join('L');
  const arc = (n: N) => {
    const b = Math.min(n.b, n.a + Math.PI * 2 - 0.001),
      P = (r: number, a: number) => `${(n.cx + r * Math.sin(a)).toFixed(2)} ${(n.cy - r * Math.cos(a)).toFixed(2)}`,
      big = b - n.a > Math.PI ? 1 : 0;
    return n.h > 0
      ? `M${P(n.r, n.a)}A${n.r} ${n.r} 0 ${big} 1 ${P(n.r, b)}L${P(n.h, b)}A${n.h} ${n.h} 0 ${big} 0 ${P(n.h, n.a)}Z`
      : `M${n.cx} ${n.cy}L${P(n.r, n.a)}A${n.r} ${n.r} 0 ${big} 1 ${P(n.r, b)}Z`;
  };
  const RING = { pick: '#3E93FF', right: dark ? '#34d399' : '#059669', wrong: dark ? '#F28B82' : '#D93025' };
    return (
    <div ref={box} className="cx-pl" style={{ height: over && W < 460 ? undefined : H }}>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          tabIndex={0}
          role={onPick ? 'application' : 'img'}
          aria-label={label}
          onKeyDown={key}
          onBlur={() => onLit(null)}
          onPointerMove={e => {
            const l = find(e);
            if (l !== lit) onLit(l);
          }}
          onPointerLeave={e => {
            if (e.pointerType === 'mouse') onLit(null);
          }}
          onClick={e => {
            const l = find(e);
            onLit(l);
            if (l) onPick?.(l.replaceAll(REPEAT, ''), markAt(e, l));
          }}
          style={{ cursor: onPick && lit ? 'pointer' : 'default' }}
        >
          {L.cross && at && <line x1={at.x} x2={at.x} y1={L.cross.y1} y2={L.cross.y0} stroke={k.axis} strokeWidth={1} />}
          {[...els]
            .sort((a, b) => (a.s?.top ? 1 : 0) - (b.s?.top ? 1 : 0))
            .map(({ k: key, t, n, s: q = {} }) => {
              const o = n.o * dim(q.l) * (q.op ?? 1),
                st = q.l
                  ? (state?.(q.l) ??
                    ((ring && (ring === q.l || ring === '*')) || isPick?.(q.l, Number(key.slice(key.lastIndexOf('|') + 1)) || 0)
                      ? { tone: 'pick' as const }
                      : undefined))
                  : undefined,
                own = q.l ? fill?.(q.l) : undefined,
                id = t + key,
                fade = { opacity: o, transition: 'opacity .15s' };
              if (t === 'rule')
                return (
                  <line
                    key={id}
                    x1={n.x1}
                    x2={n.x2}
                    y1={n.y1}
                    y2={n.y2}
                    stroke={q.c}
                    strokeWidth={q.dash ? 1.5 : 1}
                    strokeDasharray={q.dash ? '5 4' : undefined}
                    opacity={n.o}
                  />
                );
              if (t === 'rect') {
                const { x, y, w, h } = n,
                  most = Math.min(w / 2, h / 2),
                  r = Math.min(n.rr, most),
                  // The end on the axis: square, or round when there is no axis line for it to sit on.
                  f = q.all ? r : q.foot ? Math.min(4, most) : 0,
                  [tl, tr, br, bl] = q.bar ? [f, r, r, f] : [r, r, f, f];
                const d = `M${x + tl} ${y}H${x + w - tr}Q${x + w} ${y} ${x + w} ${y + tr}V${y + h - br}Q${x + w} ${y + h} ${x + w - br} ${y + h}H${x + bl}Q${x} ${y + h} ${x} ${y + h - bl}V${y + tl}Q${x} ${y} ${x + tl} ${y}Z`;
                return (
                  <g key={id}>
                    <path d={d} fill={own ?? q.f} style={fade} />
                    {st && (
                      <rect
                        x={x - (q.all ? 1 : 4)}
                        y={y - (q.all ? 1 : 4)}
                        width={w + (q.all ? 2 : 8)}
                        height={h + (q.all ? 2 : 8)}
                        rx={8}
                        fill="none"
                        stroke={RING[st.tone]}
                        strokeWidth={3}
                      />
                    )}
                  </g>
                );
              }
              if (t === 'dot')
                return (
                  <g key={id}>
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={own || (lit && lit === q.l) ? Math.max(own ? 7 : 5, n.r + 1.5) : n.r}
                      fill={own ?? q.f}
                      stroke={k.card}
                      strokeWidth={n.r < 4 ? 1 : 2}
                      style={{ opacity: anyState || q.op || s.type === 'scatter' ? o : n.o }}
                    />
                    {st && <circle cx={n.x} cy={n.y} r={11} fill="none" stroke={RING[st.tone]} strokeWidth={3} />}
                  </g>
                );
              if (t === 'path')
                return (
                  <path
                    key={id}
                    d={'M' + poly(n, q.n)}
                    fill="none"
                    stroke={q.c}
                    strokeWidth={q.lw ?? 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={n.o * (anyState ? 0.55 : 1)}
                  />
                );
              if (t === 'area')
                return <path key={id} d={`M${poly(n, q.n)}L${n['x' + (q.n - 1)]} ${n.b}L${n.x0} ${n.b}Z`} fill={q.f} opacity={n.o * 0.14} />;
              if (t === 'slice')
                return (
                  <path
                    key={id}
                    d={arc(n)}
                    fill={own ?? q.f}
                    stroke={st ? RING[st.tone] : k.card}
                    strokeWidth={st ? 3 : 2}
                    strokeLinejoin="round"
                    style={fade}
                  />
                );
              return (
                <text
                  key={id}
                  x={n.x}
                  y={n.y}
                  textAnchor={q.a}
                  dominantBaseline="central"
                  fontSize={q.fs}
                  fontWeight={own ? 700 : q.w}
                  fill={(own || (lit && q.l === lit)) && !q.solid && q.c === k.text ? k.head : q.c}
                  transform={n.r ? `rotate(${n.r} ${n.x} ${n.y})` : undefined}
                  style={{
                    opacity: n.o * (q.op ? 0.6 : 1) * (q.l ? Math.max(0.55, dim(q.l)) : 1),
                    fontVariantNumeric: 'tabular-nums',
                    ...(q.halo ? { paintOrder: 'stroke', stroke: k.card, strokeWidth: 5, strokeLinejoin: 'round' } : {}),
                  }}
                >
                  {q.str}
                </text>
              );
            })}
        </svg>
      )}
      {layer && W > 0 && layer(L.spots, W)}
      {tips && at && row && (
        <div
          className="cx-pl-tip"
          // Slides from its left edge to its right edge as the item moves across, so it never leaves the chart.
          style={{ left: at.x, top: at.y, maxWidth: W, transform: `translate(${(-100 * Math.max(0, Math.min(W, at.x))) / W}%, ${at.y < 60 ? '14px' : 'calc(-100% - 10px)'})` }}
        >
          <b>{lit}</b>
          {(m > 1 ? s.names! : [s.type === 'scatter' ? (s.vName ?? '') : '']).map((nm, j) => (
            <span key={j}>
              {nm && m > 1 && <i style={{ background: s.cat[j] }} />}
              {nm && <em>{nm}</em>}
              <strong>{withUnit(row.v[j])}</strong>
            </span>
          ))}
          {(L.tip[lit!] ?? []).map(([a, b]) => (
            <span key={a}>
              <em>{a}</em>
              <strong>{b}</strong>
            </span>
          ))}
          {m > 1 && s.stacked && s.type !== 'line' && (
            <span>
              <i />
              <em>Total</em>
              <strong>{withUnit(row.v.reduce((a, b) => a + b, 0))}</strong>
            </span>
          )}
        </div>
      )}
      {state &&
        s.rows.map(r => {
          const t = state(r.l),
            p = L.spots[r.l];
          return t?.tag && p ? (
            <div
              key={r.l}
              className="cx-pl-tag"
              style={{
                left: Math.max(52, Math.min(W - 52, p.x)),
                top: p.y - 12,
                background: RING[t.tone],
                color: dark && t.tone !== 'pick' ? '#111' : '#fff',
              }}
            >
              {t.tag}
            </div>
          ) : null;
        })}
      {over &&
        L.spots[over.l] &&
        (() => {
          const p = L.spots[over.l],
            gap = W / Math.max(5, L.order.length) / 2 + 10,
            right = p.x + gap + 312 <= W + 16 || p.x < W / 2;
          return (
            <div
              className="cx-pl-over"
              style={
                W < 460
                  ? undefined
                  : {
                      position: 'absolute',
                      left: right ? Math.min(p.x + gap, W - 302) : Math.max(-10, p.x - gap - 312),
                      top: Math.max(-8, Math.min(H - 190, p.y - 6)),
                    }
              }
            >
              {over.node}
            </div>
          );
        })()}
      <span className="cx-sr" aria-live="polite">
        {lit && row ? `${lit}${tips ? ': ' + row.v.map((v, j) => `${s.names?.[j] ?? ''} ${num(v)}`).join(', ') : ''}` : ''}
      </span>
    </div>
  );
}
