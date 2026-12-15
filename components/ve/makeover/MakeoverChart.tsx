'use client';

import { useRef, useState } from 'react';
import type React from 'react';
import { CHART_INK, fmtNum, type MakeoverSpec, type VisualData } from '@/lib/chart-makeover';

// One chart of a chart makeover, drawn as positioned boxes so every type (column to treemap) looks
// the same in the editor, the learner's workspace and the before and after. Border and Background
// dress the whole visual, title included, so the content sits inside a padding. Hovering a mark
// shows a tooltip with its category and value, as BI tools do. A note sits beside the item it is
// pinned to (or free in the corner), and a reference line runs dashed across the plot.

const nice = (m: number) => { const raw = m / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
const BODY = 'var(--platform-body-font, Inter), system-ui, sans-serif';
const HEAD = 'var(--platform-heading-font, Lato), var(--platform-body-font, Inter), sans-serif';

type Tip = [string, string][];

// Text width in px at a font size, from a canvas, so labels are laid out by their real width.
let measureCtx: CanvasRenderingContext2D | null = null, bodyFont: string | undefined;
function textWidth(t: string, px: number): number {
  if (typeof document === 'undefined') return t.length * px * 0.58;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return t.length * px * 0.58;
  bodyFont ??= getComputedStyle(document.body).getPropertyValue('--platform-body-font').trim() || 'Inter';
  measureCtx.font = `${px}px ${bodyFont}, system-ui, sans-serif`;
  return measureCtx.measureText(t).width + 2;
}
/** How many lines a label takes wrapped at its words in `room` px; Infinity when one word is wider. */
function linesFor(t: string, px: number, room: number): number {
  let lines = 1, line = '';
  for (const w of t.split(/\s+/).filter(Boolean)) {
    if (textWidth(w, px) > room) return Infinity;
    const next = line ? `${line} ${w}` : w;
    if (line && textWidth(next, px) > room) { lines++; line = w; } else line = next;
  }
  return lines;
}
/** ring: 'only' for a point's marker, which shows the picked ring but leaves clicks to its hit area; 'none' for that hit area. */
interface Shape { style: React.CSSProperties; text?: string; tip?: Tip; item?: string; j?: number; ring?: 'only' | 'none' }
/** Places on the chart, in px inside its padding: each item's mark and the parts a comment can be pinned to. */
export type ChartSpots = Record<string, [number, number]>;
interface PieHit { cx: number; cy: number; r: number; hole: number; ends: number[]; tips: Tip[]; labels: string[] }
// Colours closer than this (straight-line distance in RGB) read as the same colour beside each other.
const NEAR = 110;
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const near = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) < NEAR;
function leadFirst(lead: string[], base: string[]): string[] {
  const out: string[] = [];
  for (const c of lead) if (/^#[0-9a-f]{6}$/i.test(c) && !out.some(o => near(o, c))) out.push(c);
  return [...out, ...base.filter(c => !out.some(o => near(o, c)))];
}
// Text on a fill: white on a dark colour, near-black on a light one (a light grey or a pale colour).
const inkOn = (bg: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(bg)) return '#ffffff';
  const [R, G, B] = rgb(bg).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B > 0.4 ? '#111111' : '#ffffff';
};
const mix = (a: string, b: string, t: number) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const FS = { small: 0.87, medium: 1, large: 1.2 }, LW = { thin: 1.4, medium: 2.2, thick: 3.6 };

export function MakeoverChart({ spec: s, data, dark, width: OW, height: OH, onPick, picked, multi, lead, fitAxis, rest, also, moreNotes, hideAxis: hideAxisP, subtitle: subtitleP, pieLabel: pieLabelP, lit, onLit, markFill, pickedMark, overlay }: {
  spec: MakeoverSpec; data: VisualData; dark: boolean; width: number; height: number;
  /** Two or more series (the lesson Chart block): their names, each row's values by its index i, and whether
   *  columns and bars stack. Drawn by column, bar, line and area charts; the other types show the first series. */
  multi?: { names: string[]; vals: number[][]; stacked: boolean };
  /** Clicking an item's mark (a bar, column or point) hands its label up, to pin a note to it; with
   *  several series, the series too. */
  onPick?: (item: string, e: React.MouseEvent, j?: number) => void;
  /** The item being annotated, outlined. */
  picked?: string;
  /** Colours that open the many-colours set (the lesson Chart block passes the course colours). Near-duplicates
   *  are dropped, and the built-in set follows, minus its colours too close to these. */
  lead?: string[];
  /** Axis steps fit the span shown, so an axis cut at 45 runs 45 to 65 in fives (the lesson Chart block). */
  fitAxis?: boolean;
  /** With Highlight, the colour of the other items (the lesson Chart block): 'light' is a pale version of
   *  the highlight colour, a hex is that colour, and none is the standard grey. */
  rest?: string;
  /** More items in the highlight colour beside spec.focus, and more notes beside spec.note (the lesson Chart block). */
  also?: string[];
  moreNotes?: { note: string; on: string }[];
  /** Leave out the value axis numbers and its title (the lesson Chart block). */
  hideAxis?: boolean;
  /** The line under the title: the unit when left out, else this text (empty hides it) (the lesson Chart block). */
  subtitle?: string;
  /** What a pie or donut's data labels say: the share inside each slice (the default), or the category with its
   *  share or value around the pie, joined to its slice by a line (the lesson Chart block). */
  pieLabel?: 'pct' | 'catPct' | 'catVal';
  /** An item lit from outside (a table row hovered in the lesson Chart block): the other items' marks fade.
   *  onLit hands up the item under the pointer, so a table beside the chart can light it too. */
  lit?: string | null;
  onLit?: (item: string | null) => void;
  /** With several series (the VE chart task): a colour for one item's mark in series j, over the series colour. */
  markFill?: (item: string, j: number) => string | undefined;
  /** The marks to outline, by item and (with several series) series, over `picked` (the VE chart task). */
  pickedMark?: (item: string, j?: number) => boolean;
  /** Drawn over the chart, unclipped, in the chart's own px: given where each mark and part is (the VE chart task's review pins). */
  overlay?: (spots: ChartSpots) => React.ReactNode;
}) {
  const pad = s.frame || s.background ? (OW < 460 ? 8 : 12) : 0, W = OW - pad * 2, H = OH - pad * 2;
  const k = dark
    ? { card: '#1E1F26', head: '#f8fafc', text: '#ACB8C5', faint: '#94A3B8', grid: 'rgba(255,255,255,0.10)', axis: 'rgba(255,255,255,0.28)', plotBg: '#24262d', frame: 'rgba(255,255,255,0.35)', ...CHART_INK.dark }
    : { card: '#ffffff', head: '#111111', text: '#333333', faint: '#767676', grid: 'rgba(0,0,0,0.10)', axis: 'rgba(0,0,0,0.3)', plotBg: '#eef1f5', frame: 'rgba(0,0,0,0.35)', ...CHART_INK.light };
  const cat = lead?.length ? leadFirst(lead, k.cat) : k.cat;
  let rows = data.rows;
  // A stacked chart sorts by the total it shows; other charts by their first value.
  const stackSort = !!multi && multi.names.length > 1 && multi.stacked && (s.type === 'column' || s.type === 'bar');
  const sv = (r: (typeof rows)[number]) => (stackSort ? (multi!.vals[r.i] ?? []).reduce((a, v) => a + v, 0) : r.v);
  if (s.sort === 'desc') rows = rows.slice().sort((a, b) => sv(b) - sv(a));
  if (s.sort === 'asc') rows = rows.slice().sort((a, b) => sv(a) - sv(b));
  const bg = s.background ? k.plotBg : k.card;
  // A column in % shows the sign on every number (labels, axis, tooltips); other units stay a caption.
  const pct = /^\s*(%|percent|percentage)\s*$/i.test(data.unit);
  const main = s.tint || k.blue, num = (v: number) => `${fmtNum(v, s.fmt)}${pct ? '%' : ''}`;
  // Axis steps can be fractions (0.2 for values under 1): show them as they are, without the float noise of adding them up.
  const tick = (t: number) => num(Number(t.toPrecision(12)));
  const fillOf = (l: string) => { const f = s.fills?.[l]; return f === undefined ? undefined : f === 'grey' ? k.grey : f || k.blue; };
  const others = rest === 'light' && /^#[0-9a-f]{6}$/i.test(main) ? mix(main, k.card, 0.62) : rest && /^#[0-9a-f]{6}$/i.test(rest) ? rest : k.grey;
  const focused = new Set([s.focus, ...(also ?? [])].filter(Boolean)), isOn = (l: string) => s.colours === 'focus' && focused.has(l);
  const colour = (r: { l: string; i: number }) => fillOf(r.l) ?? (s.colours === 'focus' ? (focused.has(r.l) ? main : others) : s.colours === 'rainbow' ? cat[r.i % cat.length] : main);
  const small = W < 460, fs = (small ? 10 : 11.5) * (FS[s.fontSize] || 1);
  // Label room is measured, so large text and long names fit: the widest axis number, or the widest item name
  // (bold when highlighted, hence the margin), up to a share of the chart.
  const half = (fs + 3) / 2;
  const tickRoom = (lo: number, hi: number, step: number) => {
    let w = 0;
    for (let t = lo; t <= hi + 1e-9; t += step) w = Math.max(w, textWidth(tick(t), fs));
    return w;
  };
  const nameRoom = (cap: number) => Math.min(cap, Math.max(0, ...rows.map(r => textWidth(r.l, fs) * 1.08)));
  const nameStyle = (room: number): React.CSSProperties => ({ maxWidth: room, overflow: 'hidden', textOverflow: 'ellipsis' });
  // The lesson Chart block passes these per chart; elsewhere they are the visual's own settings.
  const hideAxis = hideAxisP ?? s.hideAxis, subtitle = subtitleP ?? s.subtitle, pieLabel = pieLabelP ?? s.pieLabel;
  const hasTitle = !!(s.title || '').trim(), titleH = !hasTitle ? 0 : subtitle === '' ? (small ? 24 : 28) : (small ? 38 : 46);
  const font: React.CSSProperties = { fontFamily: BODY, fontSize: fs, lineHeight: `${fs + 3}px`, color: k.text, whiteSpace: 'nowrap' };
  const hi = (l: string): React.CSSProperties => (isOn(l) ? { color: k.head, fontWeight: 700 } : {});
  const S: Shape[] = [];
  const box = (x: number, y: number, w: number, h: number, extra: React.CSSProperties, tip?: Tip, item?: string, j?: number) => S.push({ style: { position: 'absolute', left: x, top: y, width: w, height: h, ...extra }, tip, item, j });
  // A point's hit area is wider than its marker; when the marker is drawn, the picked ring goes round the marker, not the hit area.
  const pointHit = (x: number, y: number, dot: boolean, tip: Tip, item: string, j?: number) => {
    if (dot) S[S.length - 1] = { ...S[S.length - 1], item, j, ring: 'only' };
    box(x - 11, y - 11, 22, 22, { borderRadius: '50%' }, tip, item, j);
    if (dot) S[S.length - 1].ring = 'none';
  };
  const tipOf = (r: { l: string; v: number; x?: number }): Tip => [
    [data.cat || 'Category', r.l], [data.valueName || 'Value', num(r.v)],
    ...(s.type === 'scatter' && r.x !== undefined ? [[data.xName || 'X', fmtNum(r.x, s.fmt)] as [string, string]] : []),
  ];
  let pie: PieHit | null = null;
  // Where each item's mark ends, for a note pinned to it: above a column or point, right of a bar.
  const anchors: Record<string, { x: number; y: number; side: 'up' | 'right' }> = {};
  const refOf = () => (s.refLine === 'average' ? rows.reduce((a, r) => a + r.v, 0) / (rows.length || 1) : s.refValue);
  const refText = (v: number) => `${s.refLabel.trim() || (s.refLine === 'average' ? 'Average' : 'Reference')} ${num(Math.round(v * 10) / 10)}`;
  const refColour = dark ? 'rgba(248,250,252,0.75)' : 'rgba(17,17,17,0.7)';
  // As in the chart review task: a note is plain text beside its item, wrapped to a narrow column.
  const notes = [{ note: s.note, on: s.noteOn }, ...(moreNotes ?? [])].map(n => ({ t: (n.note || '').trim(), on: n.on })).filter(n => n.t);
  const noteW = Math.max(80, Math.min(W * 0.3, 140));
  // A bar chart puts a note pinned to one of its bars on that bar's right, and leaves room for it.
  const onBar = (n: { on: string }) => s.type === 'bar' && rows.some(r => r.l === n.on);
  const barNoteW = notes.some(onBar) ? noteW : 0;
  // Any other note goes in a band above the plot, so it never sits on marks, ticks or labels; several share it side by side.
  const band = notes.filter(n => !onBar(n));
  const noteLH = (fs + 1) * 1.35, noteMax = Math.min(W - 4, Math.max(noteW, W * 0.45), band.length > 1 ? (W - 8 * (band.length - 1)) / band.length : Infinity);
  const linesOf = (t: string, room: number) => { const n = linesFor(t, fs + 1, room); return Math.min(4, n === Infinity ? Math.ceil(textWidth(t, fs + 1) * 1.08 / room) : n); };
  const noteBand = band.length ? Math.max(...band.map(n => linesOf(n.t, noteMax))) * noteLH + 12 : 0;
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; tip: Tip } | null>(null);
  const showTip = (e: React.MouseEvent, tip: Tip) => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setHover({ x: e.clientX - r.left, y: e.clientY - r.top, tip });
  };
  const text = (x: number, y: number, t: string, extra?: React.CSSProperties) => S.push({ text: t, style: { position: 'absolute', left: x, top: y, pointerEvents: 'none', ...font, ...extra } });
  const ms = multi && multi.names.length > 1 && ['column', 'bar', 'line', 'area'].includes(s.type) ? multi : null;
  const showLegend = !!s.legend && s.type !== 'pie' && s.type !== 'donut';
  // Series names do not fit beside a title, so a top legend of several series gets its own row under the title.
  const legBottom = showLegend && s.legendPos === 'bottom', legRow = showLegend && !legBottom && !!ms && hasTitle;
  const noteTop = titleH + ((s.legend && !hasTitle && !legBottom) || legRow ? 22 : 8), top = noteTop + noteBand;
  const valTitle = `${data.valueName || 'Value'}${data.unit && !hasTitle ? ` (${data.unit})` : ''}`, at = s.axisTitles ? fs + 8 : 0;
  const vText = (x: number, y: number, len: number, t: string) => S.push({ text: t, style: { position: 'absolute', left: x, top: y + len, width: len, textAlign: 'center', transform: 'rotate(-90deg)', transformOrigin: '0 0', pointerEvents: 'none', ...font, color: k.text, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' } });

  const stack = !!ms && ms.stacked && (s.type === 'column' || s.type === 'bar');
  const valsOf = (r: { i: number }) => ms?.vals[r.i] ?? [];
  // A series keeps a colour set on it (Virtual Experience); otherwise the first takes the main colour and the rest the palette.
  const seriesInk = (j: number) => { const f = ms ? s.seriesFills?.[ms.names[j]] : undefined; return f === undefined ? (j === 0 ? main : cat[j % cat.length]) : f === 'grey' ? k.grey : f || k.blue; };
  // A highlighted item keeps its series colours; the others fade, so the eye goes to it.
  const faded = (l: string) => s.colours === 'focus' && focused.size > 0 && !focused.has(l);

  // Where things are, for `overlay`: the plot, whether the value axis runs along the bottom (bars), and a spot per item.
  let plot = { x: 0, y: top, w: W, h: OH - pad * 2 - top }, axisBelow = false;
  const pins: ChartSpots = {};

  draw();
  drawNotes();
  function draw() {
    const H = OH - pad * 2 - (legBottom ? 22 : 0);
    if (!rows.length) return;
    if (s.type === 'pie' || s.type === 'donut') {
      // Category labels go around the pie and the legend, which would only repeat the names, is left out. Each side
      // keeps just the room its own labels need, so the pie takes the rest and sits in the middle of the group.
      const around = s.labels && (pieLabel === 'catPct' || pieLabel === 'catVal'), side = s.legend && !around;
      const tot = rows.reduce((a, r) => a + r.v, 0) || 1;
      const valOf = (r: { v: number }) => (pieLabel === 'catVal' ? num(r.v) : `${Math.round(r.v / tot * 100)}%`);
      const lh = fs + 6, gap = 16, wOf = (r: { l: string; v: number }) => Math.min(W * 0.32, textWidth(`${r.l} `, fs) + textWidth(valOf(r), fs) * 1.08 + 2);
      let acc0 = 0;
      const mids = rows.map(r => { const m = (acc0 + r.v / tot / 2) * 2 * Math.PI; acc0 += r.v / tot; return m; });
      const roomL = around ? Math.max(0, ...rows.map((r, i) => (Math.sin(mids[i]) < 0 ? wOf(r) : 0))) : 0;
      const roomR = around ? Math.max(0, ...rows.map((r, i) => (Math.sin(mids[i]) >= 0 ? wOf(r) : 0))) : 0;
      const D = Math.max(20, around ? Math.min(H - top - 2 * lh - 8, W - roomL - roomR - 2 * (gap + 6)) : Math.min(H - top - 14, W * (side ? 0.48 : 0.8)));
      const cx = side ? W * 0.28 : around ? (W - (roomL + roomR + D + 2 * (gap + 6))) / 2 + roomL + gap + 6 + D / 2 : W / 2;
      const cy = top + (around ? lh + 4 : 6) + D / 2, hole = s.type === 'donut' ? 0.6 : 0;
      let a = 0;
      const st = rows.map(r => { const b = a + r.v / tot * 360, x = `${colour(r)} ${a.toFixed(2)}deg ${b.toFixed(2)}deg`; a = b; return x; });
      box(cx - D / 2, cy - D / 2, D, D, { borderRadius: '50%', background: `conic-gradient(${st.join(', ')})` });
      // Even dividers in the surface colour, one at each slice's start, so slices of one colour (Highlight
      // greys the rest) stay apart. A single slice is a whole circle and has none.
      if (rows.filter(r => r.v > 0).length > 1) {
        let at = 0;
        rows.forEach(r => {
          if (r.v > 0) box(cx, cy - 1, D / 2, 2, { background: bg, transform: `rotate(${at - 90}deg)`, transformOrigin: '0 50%', pointerEvents: 'none' });
          at += r.v / tot * 360;
        });
      }
      let run = 0;
      pie = { cx, cy, r: D / 2, hole, ends: rows.map(r => (run += r.v / tot * 360)), tips: rows.map(r => [...tipOf(r), ['Share', `${Math.round(r.v / tot * 100)}%`]]), labels: rows.map(r => r.l) };
      plot = { x: cx - D / 2, y: cy - D / 2, w: D, h: D };
      rows.forEach((r, i) => { const rr = D / 2 * (hole ? (1 + hole) / 2 : 0.66); pins[r.l] = [cx + rr * Math.sin(mids[i]), cy - rr * Math.cos(mids[i])]; });
      if (hole) box(cx - D * hole / 2, cy - D * hole / 2, D * hole, D * hole, { borderRadius: '50%', background: bg });
      if (around) {
        // As in Excel and Power BI: a label sits just outside its own slice with no line, beside it on the sides,
        // centred above it at the top and below it at the bottom. Only a label that had to move away (crowded small
        // slices) gets a leader, in straight parts: out from the middle of the slice's edge to a bend, then a short
        // level line into the label.
        const R = D / 2, near = R + 6, far = R + gap + 8;
        const ls = rows.map((r, i) => {
          const sn = Math.sin(mids[i]), cs = Math.cos(mids[i]), w = wOf(r);
          // How far the label hangs off its point: 1 all to the right, 0 centred, -1 all to the left.
          const t = Math.max(-1, Math.min(1, sn * 1.6)), ax = cx + near * sn;
          const y0 = cy - near * cs - lh / 2 - (lh / 2) * cs;
          return { r, sn, mid: mids[i], right: sn >= 0, w, x0: ax - w * (1 - t) / 2, y0, y: y0 };
        });
        [true, false].forEach(right => {
          const one = ls.filter(l => l.right === right).sort((p, q) => p.y - q.y);
          one.forEach((l, i) => { l.y = Math.max(l.y, i ? one[i - 1].y + lh : top); });
          for (let i = one.length - 1; i >= 0; i--) one[i].y = Math.min(one[i].y, i === one.length - 1 ? H - lh : one[i + 1].y - lh);
        });
        const soft = dark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.25)', dir = (right: boolean) => (right ? 1 : -1);
        const line = (x0: number, y0: number, x1: number, y1: number) =>
          box(x0, y0, Math.hypot(x1 - x0, y1 - y0), 0, { borderTop: `1px solid ${soft}`, transform: `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`, transformOrigin: '0 0', pointerEvents: 'none' });
        ls.forEach(({ r, mid, right, w, x0: nx, y0, y }) => {
          let x0 = nx;
          if (Math.abs(y - y0) > 2) {
            // Moved: beside the pie on its side, with the leader.
            const ey = y + lh / 2, dy = ey - cy, ax = cx + dir(right) * Math.sqrt(Math.max(0, far * far - dy * dy)), bend = ax - dir(right) * 8;
            line(cx + R * Math.sin(mid), cy - R * Math.cos(mid), bend, ey);
            line(bend, ey, ax, ey);
            x0 = right ? ax + 3 : ax - 3 - w;
          }
          // The name in the body ink, the number after it in bold.
          const nameW = Math.min(textWidth(`${r.l} `, fs), w - textWidth(valOf(r), fs) * 1.08);
          text(x0, y + 3, r.l, { maxWidth: Math.max(0, nameW - 3), overflow: 'hidden', textOverflow: 'ellipsis', color: k.text, ...hi(r.l) });
          text(x0 + nameW, y + 3, valOf(r), { color: k.head, fontWeight: 700 });
        });
      } else if (s.labels) {
        let acc = 0;
        rows.forEach(r => {
          const share = r.v / tot, mid = (acc + share / 2) * 2 * Math.PI; acc += share;
          if (share < 0.06) return;
          const rr = D / 2 * (hole ? (1 + hole) / 2 : 0.66);
          text(cx + rr * Math.sin(mid), cy - rr * Math.cos(mid) - 7, `${Math.round(share * 100)}%`, { color: inkOn(colour(r)), fontWeight: 700, transform: 'translateX(-50%)', ...(inkOn(colour(r)) === '#ffffff' ? { textShadow: '0 0 3px rgba(0,0,0,0.55)' } : {}) });
        });
      }
      if (side) rows.forEach((r, i) => {
        const y = top + 6 + i * (fs + 7); if (y > H - 14) return;
        box(W * 0.58, y + 2, 9, 9, { borderRadius: 2, background: colour(r) });
        text(W * 0.58 + 15, y, r.l, hi(r.l));
      });
      return;
    }
    if (s.type === 'funnel') {
      const mx = Math.max(...rows.map(r => r.v), 1), lw = Math.max(small ? 74 : 104, nameRoom(W * 0.42) + 14), area = W - lw - 8, n = rows.length;
      const gap = 4, bh = Math.max(10, Math.min(30, (H - top - 6) / n - gap));
      plot = { x: lw, y: top + 4, w: area, h: n * (bh + gap) };
      rows.forEach((r, i) => {
        const y = top + 4 + i * (bh + gap), bw = Math.max(4, area * r.v / mx), x = lw + (area - bw) / 2;
        box(x, y, bw, bh, { background: colour(r), borderRadius: 6 }, tipOf(r), r.l);
        pins[r.l] = [lw + area / 2, y + bh / 2];
        text(lw - 8, y + bh / 2 - half, r.l, { transform: 'translateX(-100%)', ...nameStyle(lw - 12), ...hi(r.l) });
        if (s.labels) text(lw + area / 2, y + bh / 2 - half, num(r.v), { transform: 'translateX(-50%)', color: bw > 40 ? inkOn(colour(r)) : k.text, fontWeight: 600 });
      });
      return;
    }
    if (s.type === 'treemap') {
      const items = rows.slice().sort((a, b) => b.v - a.v).filter(r => r.v > 0);
      const lay = (list: typeof items, x: number, y: number, w: number, h: number) => {
        if (!list.length) return;
        if (list.length === 1) {
          const r = list[0];
          box(x + 1.5, y + 1.5, Math.max(0, w - 3), Math.max(0, h - 3), { background: colour(r), borderRadius: 4 }, tipOf(r), r.l);
          pins[r.l] = [x + w / 2, y + h / 2];
          if (w > 54 && h > 22) text(x + 7, y + 5, r.l, { color: inkOn(colour(r)), fontWeight: 600, maxWidth: w - 14, overflow: 'hidden', textOverflow: 'ellipsis' });
          if (s.labels && w > 40 && h > 40) text(x + 7, y + 5 + fs + 4, num(r.v), { color: inkOn(colour(r)) });
          return;
        }
        const tot = list.reduce((a, r) => a + r.v, 0);
        let acc = 0, cut = 0;
        while (cut < list.length - 1 && acc + list[cut].v <= tot / 2) { acc += list[cut].v; cut++; }
        if (cut === 0) { acc = list[0].v; cut = 1; }
        const f = acc / tot;
        if (w >= h) { lay(list.slice(0, cut), x, y, w * f, h); lay(list.slice(cut), x + w * f, y, w * (1 - f), h); }
        else { lay(list.slice(0, cut), x, y, w, h * f); lay(list.slice(cut), x, y + h * f, w, h * (1 - f)); }
      };
      lay(items, 0, top + 2, W, H - top - 2);
      return;
    }
    if (s.type === 'table') {
      const rh = Math.max(16, Math.min(28, (H - top - 8) / (rows.length + 2))), cw = Math.min(W, 420), vx = cw - 10;
      text(10, top + rh / 2 - 7, data.cat || 'Category', { color: k.head, fontWeight: 700 });
      text(vx, top + rh / 2 - 7, `Sum of ${data.valueName}`, { color: k.head, fontWeight: 700, transform: 'translateX(-100%)' });
      box(0, top + rh - 1, cw, 1, { background: k.axis });
      rows.forEach((r, i) => {
        const y = top + rh * (i + 1), on = isOn(r.l);
        if (on) box(0, y, cw, rh, { background: dark ? 'rgba(51,140,237,0.22)' : 'rgba(37,125,224,0.12)' });
        if (s.grid) box(0, y + rh - 1, cw, 1, { background: k.grid });
        text(10, y + rh / 2 - 7, r.l, hi(r.l));
        text(vx, y + rh / 2 - 7, num(r.v), { transform: 'translateX(-100%)', ...hi(r.l) });
      });
      const ty = top + rh * (rows.length + 1);
      box(0, ty, cw, 1, { background: k.axis });
      text(10, ty + rh / 2 - 7, 'Total', { color: k.head, fontWeight: 700 });
      text(vx, ty + rh / 2 - 7, num(rows.reduce((a, r) => a + r.v, 0)), { color: k.head, fontWeight: 700, transform: 'translateX(-100%)' });
      return;
    }
    if (s.type === 'scatter') {
      const ymin = s.axisMin || 0, ys = nice(Math.max(...rows.map(r => r.v), 1)), ymax = Math.max(ymin + ys, Math.ceil(Math.max(...rows.map(r => r.v)) / ys) * ys);
      const pl = Math.max(small ? 34 : 42, tickRoom(ymin, ymax, ys) + 12) + at, pr = 14, pt = top + 14, pb = small ? 34 : 40, pw = W - pl - pr, ph = H - pt - pb;
      if (at) vText(0, pt, ph, valTitle);
      const xs = nice(Math.max(...rows.map(r => r.x), 1)), xmax = Math.ceil(Math.max(...rows.map(r => r.x), 1) / xs) * xs;
      const fx = (x: number) => pl + pw * Math.max(0, x) / (xmax || 1), fy = (v: number) => pt + ph * (1 - Math.max(0, (v - ymin) / ((ymax - ymin) || 1)));
      plot = { x: pl, y: pt, w: pw, h: ph };
      for (let t = ymin; t <= ymax + 1e-9; t += ys) { const y = fy(t); if (s.grid && t > ymin) box(pl, y, pw, 1, { background: k.grid }); text(pl - 6, y - half, tick(t), { color: k.faint, transform: 'translateX(-100%)' }); }
      for (let t = 0; t <= xmax + 1e-9; t += xs) { const x = fx(t); if (s.grid && t > 0) box(x, pt, 1, ph, { background: k.grid }); text(x, pt + ph + 5, fmtNum(Number(t.toPrecision(12)), s.fmt), { color: k.faint, transform: 'translateX(-50%)' }); }
      box(pl, pt + ph, pw, 1, { background: k.axis }); box(pl, pt, 1, ph, { background: k.axis });
      text(pl + pw / 2, pt + ph + (small ? 18 : 21), data.xName, { color: k.text, fontWeight: 600, transform: 'translateX(-50%)' });
      rows.forEach(r => {
        const x = fx(r.x), y = fy(r.v), on = isOn(r.l), dd = on ? 12 : 10;
        box(x - dd / 2, y - dd / 2, dd, dd, { borderRadius: '50%', background: colour(r), boxShadow: `0 0 0 2px ${bg}` }, tipOf(r), r.l);
        anchors[r.l] = { x, y: y - dd / 2, side: 'up' };
        if (s.labels || on) text(x + 8, y - 8, r.l, hi(r.l));
      });
      if (s.refLine !== 'none') {
        const v = refOf(), y = fy(v);
        if (y >= pt && y <= pt + ph) { box(pl, y, pw, 0, { borderTop: `1.5px dashed ${refColour}` }); text(pl + pw - 4, y - fs - 6, refText(v), { transform: 'translateX(-100%)', color: k.head, fontWeight: 600, background: bg, padding: '0 3px', zIndex: 1 }); }
      }
      return;
    }
    const wf = s.type === 'waterfall', lineLike = s.type === 'line' || s.type === 'area';
    const bar = s.type === 'bar', n = rows.length + (wf ? 1 : 0);
    const mx = wf ? rows.reduce((a, r) => a + r.v, 0)
      : ms ? Math.max(0, ...rows.map(r => (stack ? valsOf(r).reduce((a, v) => a + v, 0) : Math.max(0, ...valsOf(r)))))
      : Math.max(...rows.map(r => r.v));
    const min = s.axisMin || 0;
    const step = fitAxis ? nice(Math.max(mx - min, mx * 0.1, 1)) : nice(Math.max(mx, 1));
    const max = fitAxis ? min + Math.max(1, Math.ceil((mx - min) / step)) * step : Math.max(min + step, Math.ceil(mx / step) * step);
    // A bar chart keeps room on its right for the value beside the longest bar and for the last axis number.
    const valueRoom = s.labels && s.labelPos !== 'inside' ? Math.max(...rows.map(r => textWidth(num(r.v), fs)), textWidth(num(mx), fs)) + 10 : 0;
    // The value axis can go: its numbers, its title and the room they took.
    const noVals = !!hideAxis;
    const pl = bar ? Math.max(small ? 78 : 100, nameRoom(W * 0.42) + 14) + at : noVals ? 8 : Math.max(small ? 34 : 42, tickRoom(min, max, step) + 12) + at;
    const pr = bar ? Math.max(34, valueRoom, textWidth(tick(max), fs) / 2 + 4) + (barNoteW ? barNoteW + 8 : 0) : 12, pt = top + (bar ? 0 : 14);
    const pw = W - pl - pr;
    // Category labels under the axis, as Power BI does, cut short only when even slanted they would take more than a
    // third of the chart. The room below the axis follows them.
    // Labels are measured, not guessed from their length: flat when each fits its slot, on two lines when its
    // words do, and slanted only when neither does.
    const labels = [...rows.map(r => r.l), ...(wf ? ['Total'] : [])], room = pw / Math.max(1, n) - 6;
    const labW = Math.max(0, ...labels.map(l => textWidth(l, fs)));
    const flat = labW <= room, wrap = !flat && labels.every(l => linesFor(l, fs, room) <= 2);
    const slantH = Math.min(H * 0.32, labW * 0.574 + fs + 8), slantW = Math.max(24, (slantH - fs - 8) / 0.574);
    const pb = bar && noVals ? 6 : (bar ? 22 : flat ? fs + 16 : wrap ? (fs + 3) * 2 + 14 : slantH + 4) + at;
    const xLabel = (x: number, y: number, l: string, extra?: React.CSSProperties) => text(x, y, l, flat
      ? { transform: 'translateX(-50%)', ...extra }
      : wrap ? { transform: 'translateX(-50%)', width: room, whiteSpace: 'normal', textAlign: 'center', ...extra }
      // A slanted label runs left from its tick, so near the left edge it is cut short instead of off the chart.
      : { transform: 'translateX(-100%) rotate(-35deg)', transformOrigin: '100% 0', maxWidth: Math.min(slantW, (x - 2) / 0.819), overflow: 'hidden', textOverflow: 'ellipsis', ...extra });
    const ph = H - pt - pb, frac = (v: number) => Math.max(0, (v - min) / (max - min || 1));
    plot = { x: pl, y: pt, w: pw, h: ph }; axisBelow = bar;
    // Bar corners: the outer end is round, the base end too when there is no axis line for it to sit on.
    const ends = (base: boolean, outer: boolean) => {
      const o = outer ? 4 : 0, b = base && !s.grid ? 4 : 0;
      return bar ? `${b}px ${o}px ${o}px ${b}px` : `${o}px ${o}px ${b}px ${b}px`;
    };
    if (at) {
      if (bar || !noVals) vText(0, pt, ph, bar ? (data.cat || 'Category') : valTitle);
      if (!bar || !noVals) text(pl + pw / 2, H - fs - 4, bar ? valTitle : (data.cat || 'Category'), { transform: 'translateX(-50%)', color: k.text, fontWeight: 600 });
    }
    // Numbers along a bar chart's bottom skip ticks rather than run into each other.
    const every = bar ? Math.max(1, Math.ceil((tickRoom(min, max, step) + 8) / (pw * step / (max - min || 1)))) : 1;
    for (let t = min, i = 0; t <= max + 1e-9; t += step, i++) {
      const lab = tick(t);
      if (bar) { const x = pl + pw * frac(t); if (s.grid && t > min) box(x, pt, 1, ph, { background: k.grid }); if (i % every === 0 && !noVals) text(x, pt + ph + 5, lab, { color: k.faint, transform: 'translateX(-50%)' }); }
      else { const y = pt + ph * (1 - frac(t)); if (s.grid && t > min) box(pl, y, pw, 1, { background: k.grid }); if (!noVals) text(pl - 6, y - half, lab, { color: k.faint, transform: 'translateX(-100%)' }); }
    }
    // Gridlines off takes the axis line with them; bars are then rounded at both ends (see ends()).
    if (s.grid) box(pl, bar ? pt : pt + ph, bar ? 1 : pw, bar ? ph : 1, { background: k.axis });
    if (s.refLine !== 'none' && !wf) {
      const v = refOf(), f = frac(v);
      if (v >= min && f <= 1) {
        // Drawn before the marks but stacked over them: the line reads across the bars, not behind them.
        const over: React.CSSProperties = { zIndex: 2, pointerEvents: 'none' };
        if (bar) { const x = pl + pw * f; box(x, pt, 0, ph, { borderLeft: `1.5px dashed ${refColour}`, ...over }); text(x + 4, pt + ph - fs - 4, refText(v), { color: k.head, fontWeight: 600, background: bg, padding: '0 3px', zIndex: 3 }); }
        else { const y = pt + ph * (1 - f); box(pl, y, pw, 0, { borderTop: `1.5px dashed ${refColour}`, ...over }); text(pl + pw - 4, y - fs - 6, refText(v), { transform: 'translateX(-100%)', color: k.head, fontWeight: 600, background: bg, padding: '0 3px', zIndex: 3 }); }
      }
    }
    const slot = (bar ? ph : pw) / n;
    if (ms) {
      const m = ms.names.length, tipFor = (r: { l: string; i: number }, j: number): Tip => [[data.cat || 'Category', r.l], [ms.names[j], num(valsOf(r)[j] ?? 0)],
        ...(stack ? [['Total', num(valsOf(r).reduce((a, v) => a + v, 0))] as [string, string]] : [])];
      if (lineLike) {
        ms.names.forEach((_, j) => {
          const pts = rows.map((r, i) => [pl + slot * i + slot / 2, pt + ph * (1 - frac(valsOf(r)[j] ?? 0))]);
          if (s.type === 'area') {
            const poly = [[pts[0][0], pt + ph], ...pts, [pts[pts.length - 1][0], pt + ph]].map(([x, y]) => `${(x - pl).toFixed(1)}px ${(y - pt).toFixed(1)}px`).join(', ');
            box(pl, pt, pw, ph, { background: seriesInk(j), opacity: 0.18, clipPath: `polygon(${poly})` });
          }
          const lw = LW[s.lineW] || 2.2;
          pts.slice(1).forEach((q, i) => {
            const a = pts[i], dx = q[0] - a[0], dy = q[1] - a[1];
            box(a[0], a[1] - lw / 2, Math.hypot(dx, dy), lw, { background: seriesInk(j), transform: `rotate(${Math.atan2(dy, dx)}rad)`, transformOrigin: '0 50%' });
          });
          rows.forEach((r, i) => {
            const [x, y] = pts[i], on = isOn(r.l), d = on ? 10 : 7;
            const dot = s.markers || on;
            if (dot) box(x - d / 2, y - d / 2, d, d, { borderRadius: '50%', background: markFill?.(r.l, j) ?? seriesInk(j), boxShadow: `0 0 0 2px ${bg}`, opacity: faded(r.l) ? 0.35 : 1 });
            pointHit(x, y, dot, tipFor(r, j), r.l, j);
            // The top series' value sits above its point and the others below theirs, so close values do not overprint.
            const above = (valsOf(r)[j] ?? 0) >= Math.max(...valsOf(r).slice(0, ms.names.length));
            if (s.labels || on) text(x, above ? y - 18 : y + 6, num(valsOf(r)[j] ?? 0), { transform: 'translateX(-50%)', ...hi(r.l) });
            const top = Math.min(anchors[r.l]?.y ?? Infinity, y - (above && (s.labels || on) ? 18 : 4));
            anchors[r.l] = { x, y: top, side: 'up' };
          });
        });
        rows.forEach((r, i) => xLabel(pl + slot * i + slot / 2, pt + ph + 6, r.l, { color: k.faint }));
        return;
      }
      // Clustered bars share the width one bar would have, a little wider, so each stays thick enough to read.
      const group = slot * (stack ? 0.62 : 0.8), gap = stack ? 0 : 2, each = stack ? group : (group - gap * (m - 1)) / m;
      // A part's own value: inside it when Inside is chosen and it fits (stacked parts centred, clustered at the end);
      // otherwise a clustered bar's value sits outside its end, and a stacked part shows none (its total does).
      const segLabel = (v: number, j: number, w: number, h: number, outX: number, outY: number, mid: number, endIn: number, l: string) => {
        const t = num(v), fits = textWidth(t, fs) + 8 <= w && fs + 6 <= h, ink = { color: inkOn(seriesInk(j)), fontWeight: 600 };
        if (s.labelPos === 'inside' && fits) {
          if (bar) text(stack ? mid : endIn, outY, t, { transform: stack ? 'translateX(-50%)' : 'translateX(-100%)', ...ink });
          else text(outX, stack ? mid : endIn, t, { transform: 'translateX(-50%)', ...ink });
        } else if (!stack) text(outX, outY, t, bar ? { ...hi(l) } : { transform: 'translateX(-50%)', ...hi(l) });
      };
      rows.forEach((r, i) => {
        const c0 = (bar ? pt : pl) + slot * i + (slot - group) / 2, vs = valsOf(r), op = faded(r.l) ? 0.3 : 1;
        let run = 0, edge = 0;
        vs.slice(0, m).forEach((v, j) => {
          const lo = stack ? run : 0, hi2 = stack ? run + v : v, off = stack ? 0 : j * (each + gap);
          run += v;
          const last = !stack || j === m - 1;
          // Stacked segments sit 2px apart, in the surface colour, so each reads as its own part.
          const seam = stack && j > 0 ? 2 : 0;
          if (bar) {
            const x0 = pl + pw * frac(lo), x1 = pl + pw * frac(hi2);
            box(x0 + seam, c0 + off, Math.max(0, x1 - x0 - seam), each, { background: markFill?.(r.l, j) ?? seriesInk(j), opacity: op, borderRadius: ends(j === 0 || !stack, last) }, tipFor(r, j), r.l, j);
            edge = Math.max(edge, x1);
            if (s.labels) segLabel(v, j, x1 - x0 - seam, each, x1 + 5, c0 + off + each / 2 - 7, (x0 + seam + x1) / 2, x1 - 5, r.l);
          } else {
            const y0 = pt + ph * (1 - frac(lo)), y1 = pt + ph * (1 - frac(hi2));
            box(c0 + off, y1, each, Math.max(0, y0 - y1 - seam), { background: markFill?.(r.l, j) ?? seriesInk(j), opacity: op, borderRadius: ends(j === 0 || !stack, last) }, tipFor(r, j), r.l, j);
            edge = Math.min(edge || Infinity, y1);
            if (s.labels) segLabel(v, j, each, y0 - y1 - seam, c0 + off + each / 2, y1 - 16, (y0 - seam + y1) / 2 - half, y1 + 4, r.l);
          }
        });
        const total = vs.slice(0, m).reduce((a, v) => a + v, 0);
        if (bar) {
          if (s.labels && stack) text(edge + 5, c0 + group / 2 - half, num(total), hi(r.l));
          anchors[r.l] = { x: edge + (s.labels ? 8 + num(stack ? total : Math.max(...vs)).length * fs * 0.6 : 4), y: c0 + group / 2, side: 'right' };
          text(pl - 8, c0 + group / 2 - half, r.l, { transform: 'translateX(-100%)', ...nameStyle(pl - at - 12), ...hi(r.l) });
        } else {
          if (s.labels && stack) text(c0 + group / 2, edge - 16, num(total), { transform: 'translateX(-50%)', ...hi(r.l) });
          anchors[r.l] = { x: c0 + group / 2, y: edge - (s.labels ? 18 : 4), side: 'up' };
          xLabel(c0 + group / 2, pt + ph + 7, r.l);
        }
      });
      return;
    }
    if (lineLike) {
      const pts = rows.map((r, i) => [pl + slot * i + slot / 2, pt + ph * (1 - frac(r.v))]);
      if (s.type === 'area') {
        const poly = [[pts[0][0], pt + ph], ...pts, [pts[pts.length - 1][0], pt + ph]].map(([x, y]) => `${(x - pl).toFixed(1)}px ${(y - pt).toFixed(1)}px`).join(', ');
        box(pl, pt, pw, ph, { background: s.colours === 'focus' ? others : main, opacity: s.colours === 'focus' ? 0.5 : 0.28, clipPath: `polygon(${poly})` });
      }
      pts.slice(1).forEach((q, i) => {
        const a = pts[i], dx = q[0] - a[0], dy = q[1] - a[1];
        const lw = LW[s.lineW] || 2.2;
        box(a[0], a[1] - lw / 2, Math.hypot(dx, dy), lw, { background: s.colours === 'one' || (s.type === 'area' && s.colours !== 'focus') ? main : others, transform: `rotate(${Math.atan2(dy, dx)}rad)`, transformOrigin: '0 50%' });
      });
      rows.forEach((r, i) => {
        const [x, y] = pts[i], on = isOn(r.l), d = on ? 10 : 7;
        const f = fillOf(r.l);
        const dot = s.markers || on || !!f;
        if (dot) box(x - d / 2, y - d / 2, d, d, { borderRadius: '50%', background: f ?? (s.colours === 'rainbow' ? cat[r.i % cat.length] : on || s.colours === 'one' ? main : others), boxShadow: `0 0 0 2px ${bg}` });
        pointHit(x, y, dot, tipOf(r), r.l);
        anchors[r.l] = { x, y: y - (s.labels || on ? 18 : 4), side: 'up' };
        if (s.labels || on) text(x, y - 18, num(r.v), { transform: 'translateX(-50%)', ...hi(r.l) });
        xLabel(x, pt + ph + 6, r.l, { color: k.faint });
      });
      return;
    }
    const thick = slot * 0.62;
    if (wf) {
      let cum = 0;
      [...rows.map(r => ({ ...r, total: false })), { l: 'Total', v: mx, i: -1, x: 0, total: true }].forEach((r, i) => {
        const c0 = pl + slot * i + (slot - thick) / 2, a = r.total ? 0 : cum, b = r.total ? mx : cum + r.v;
        const yTop = pt + ph * (1 - frac(b)), yBot = pt + ph * (1 - frac(a));
        box(c0, yTop, thick, Math.max(1, yBot - yTop), { background: r.total ? (dark ? '#8b93a1' : '#5b6472') : colour(r), borderRadius: s.grid ? 0 : 4 }, r.total ? [['Total', num(mx)]] : tipOf(r), r.total ? undefined : r.l);
        if (!r.total && i < rows.length) box(c0 + thick, yTop, slot - thick, 1, { background: k.axis });
        if (!r.total) pins[r.l] = [c0 + thick / 2, yTop];
        if (s.labels) { const inn = s.labelPos === 'inside' && yBot - yTop > fs + 8; text(c0 + thick / 2, inn ? yTop + 4 : yTop - 16, num(r.v), { transform: 'translateX(-50%)', ...(inn ? { color: inkOn(r.total ? (dark ? '#8b93a1' : '#5b6472') : colour(r)), fontWeight: 600 } : {}) }); }
        xLabel(c0 + thick / 2, pt + ph + 7, r.l, r.total ? { color: k.head, fontWeight: 700 } : undefined);
        if (!r.total) cum += r.v;
      });
      return;
    }
    rows.forEach((r, i) => {
      const c0 = (bar ? pt : pl) + slot * i + (slot - thick) / 2;
      if (bar) {
        const end = pl + pw * frac(r.v);
        box(pl, c0, end - pl, thick, { background: colour(r), borderRadius: ends(true, true) }, tipOf(r), r.l);
        anchors[r.l] = { x: end + (s.labels && s.labelPos !== 'inside' ? 8 + num(r.v).length * fs * 0.6 : 4), y: c0 + thick / 2, side: 'right' };
        if (s.labels) { const inn = s.labelPos === 'inside' && end - pl > 36; text(inn ? end - 5 : end + 5, c0 + thick / 2 - half, num(r.v), inn ? { transform: 'translateX(-100%)', color: inkOn(colour(r)), fontWeight: 600 } : undefined); }
        text(pl - 8, c0 + thick / 2 - half, r.l, { transform: 'translateX(-100%)', ...nameStyle(pl - at - 12), ...hi(r.l) });
      } else {
        const y = pt + ph * (1 - frac(r.v));
        box(c0, y, thick, pt + ph - y, { background: colour(r), borderRadius: ends(true, true) }, tipOf(r), r.l);
        anchors[r.l] = { x: c0 + thick / 2, y: y - (s.labels && s.labelPos !== 'inside' ? 18 : 4), side: 'up' };
        if (s.labels) { const inn = s.labelPos === 'inside' && pt + ph - y > fs + 8; text(c0 + thick / 2, inn ? y + 4 : y - 16, num(r.v), { transform: 'translateX(-50%)', ...(inn ? { color: inkOn(colour(r)), fontWeight: 600 } : {}) }); }
        xLabel(c0 + thick / 2, pt + ph + 7, r.l);
      }
    });
  }

  function drawNotes() {
    const style: React.CSSProperties = { position: 'absolute', ...font, whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: `${noteLH}px`, fontSize: fs + 1, fontWeight: 600, color: k.head, zIndex: 4 };
    // Neutral ink, so a note reads on any colour; its item's colour goes on the leader line.
    const leadOf = (on: string) => { const r = rows.find(x => x.l === on); return r && colour(r) !== others ? colour(r) : k.faint; };
    // On a bar chart: right of each bar, moved down when it would run into the note above.
    let below = -Infinity;
    notes.filter(onBar).map(n => ({ n, a: anchors[n.on] })).filter(x => x.a).sort((p, q) => p.a.y - q.a.y).forEach(({ n, a }) => {
      const h = linesOf(n.t, noteW) * noteLH, y = Math.max(a.y - h / 2, below + 4);
      below = y + h;
      S.push({ text: n.t, tip: [['Note', n.t]], style: { ...style, width: 'max-content', maxWidth: noteW, left: a.x + 8, top: y, textAlign: 'left' } });
    });
    // In the band: each note over its item where it fits (a free note at the right), then pushed apart and into the chart.
    const placed = band.map(n => {
      const a = n.on ? anchors[n.on] : undefined, w = Math.min(noteMax, textWidth(n.t, fs + 1) * 1.08 + 4);
      return { n, a, w, h: linesOf(n.t, noteMax) * noteLH, left: a ? a.x - w / 2 : W - w };
    }).sort((p, q) => p.left - q.left);
    for (let i = placed.length - 1; i >= 0; i--) placed[i].left = Math.min(placed[i].left, (i === placed.length - 1 ? W : placed[i + 1].left - 8) - placed[i].w);
    placed.forEach((p, i) => { p.left = Math.max(p.left, i ? placed[i - 1].left + placed[i - 1].w + 8 : 0); });
    placed.forEach(({ n, a, w, h, left }) => {
      S.push({ text: n.t, tip: [['Note', n.t]], style: { ...style, width: w, left, top: noteTop, textAlign: a ? 'center' : 'right' } });
      if (!a) return;
      // A dashed leader from under the note down to the mark: straight when the note sits over it, slanted when it was moved.
      const x0 = Math.min(left + w - 6, Math.max(left + 6, a.x)), y0 = noteTop + h + 3, dx = a.x - x0, dy = a.y - y0;
      if (dy <= 4) return;
      if (Math.abs(dx) < 1) box(a.x, y0, 0, dy, { borderLeft: `1.5px dashed ${leadOf(n.on)}`, zIndex: 4, pointerEvents: 'none' });
      else box(x0, y0, Math.hypot(dx, dy), 0, { borderTop: `1.5px dashed ${leadOf(n.on)}`, transform: `rotate(${Math.atan2(dy, dx)}rad)`, transformOrigin: '0 0', zIndex: 4, pointerEvents: 'none' });
    });
  }

  // Each item's spot, then the chart's parts, named as the VE chart task's review pins them.
  const spotsOf = (): ChartSpots => {
    const at: ChartSpots = { ...Object.fromEntries(Object.entries(anchors).map(([l, a]) => [l, [a.x, a.y] as [number, number]])), ...pins };
    const mid: [number, number] = [plot.x + plot.w / 2, plot.y + plot.h / 2], noted = notes[0]?.on && at[notes[0].on];
    return {
      ...at, plot: mid,
      title: hasTitle ? [Math.min(60, W / 4), 10] : [20, 6],
      legend: showLegend ? (legBottom ? [W / 2, OH - pad * 2 - 10] : legRow ? [30, titleH + 8] : [W - 30, hasTitle ? 10 : 6]) : s.legend ? [W * 0.62, top + 10] : mid,
      axis: s.type === 'pie' || s.type === 'donut' || s.type === 'funnel' || s.type === 'treemap' ? mid : axisBelow ? [plot.x + plot.w / 2, plot.y + plot.h + 12] : [plot.x - 14, plot.y + plot.h / 2],
      grid: [plot.x + plot.w * 0.62, plot.y + plot.h * 0.3],
      frame: [W - 4, 4 - pad], reply: [12, OH - pad * 2 - 8], note: noted || mid,
      ...(rows.length ? { first: at[rows[0].l] ?? mid, last: at[rows[rows.length - 1].l] ?? mid } : {}),
    };
  };
  const chart = (
    <div ref={ref} role="img" aria-label={`${s.type} chart${hasTitle ? ': ' + s.title : ''}`} onMouseLeave={() => setHover(null)}
      style={{ position: 'relative', boxSizing: 'border-box', width: OW, height: OH, background: bg, border: s.frame ? `1.5px solid ${k.frame}` : 0, borderRadius: pad ? 4 : 0, fontFamily: BODY, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: pad - (s.frame ? 1.5 : 0), top: pad - (s.frame ? 1.5 : 0), width: W, height: H }}>
        {hasTitle && (
          <>
            <div style={{ position: 'absolute', left: 0, top: 0, right: 0, fontFamily: HEAD, fontWeight: 900, fontSize: small ? 13.5 : 16, lineHeight: `${small ? 18 : 21}px`, color: k.head, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</div>
            <div style={{ position: 'absolute', left: 0, top: small ? 18 : 23, right: 0, fontSize: small ? 11 : 12, color: k.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{subtitle ?? data.unit}</div>
          </>
        )}
        {showLegend && (
          <div style={{ position: 'absolute', ...(legBottom ? { left: 0, right: 0, bottom: 2, justifyContent: 'center' } : legRow ? { left: 0, top: titleH } : { right: 2, top: hasTitle ? 2 : 0 }), display: 'flex', alignItems: 'center', gap: 6, fontSize: fs, color: k.text }}>
            {ms ? ms.names.map((nm, j) => (
              <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: j ? 8 : 0 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: seriesInk(j) }} />{nm}</span>
            )) : <><span style={{ width: 10, height: 10, borderRadius: 2, background: s.colours === 'rainbow' ? cat[0] : main }} />{data.valueName}</>}
          </div>
        )}
        {S.map((x, i) => {
          const pieHit = pie && i === 0 ? pie : null;
          if (pieHit) {
            // The slice under the pointer, or -1 off the ring. The box is scaled with the page, so the radius is read from it.
            const sliceAt = (e: React.MouseEvent) => {
              const b = e.currentTarget.getBoundingClientRect(), r = b.width / 2, dx = e.clientX - b.left - r, dy = e.clientY - b.top - r, d = Math.hypot(dx, dy);
              if (d > r || d < r * pieHit.hole) return -1;
              const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, at = pieHit.ends.findIndex(end => deg <= end);
              return at < 0 ? pieHit.ends.length - 1 : at;
            };
            return (
              <div key={i} style={onPick ? { ...x.style, cursor: 'pointer' } : x.style} onMouseLeave={() => setHover(null)}
                onMouseMove={e => { const at = sliceAt(e); if (at < 0) setHover(null); else showTip(e, pieHit.tips[at]); }}
                onClick={onPick ? e => { const at = sliceAt(e); if (at >= 0) onPick(pieHit.labels[at], e); } : undefined} />
            );
          }
          const pickable = !!onPick && x.item !== undefined;
          const dim = lit && x.item !== undefined && x.ring !== 'only' && x.item !== lit ? { opacity: Number(x.style.opacity ?? 1) * 0.3 } : {};
          const on = x.ring !== 'none' && (pickedMark ? x.item !== undefined && pickedMark(x.item, x.j) : x.item === picked);
          const style = { ...(pickable ? { ...x.style, ...(x.ring === 'only' ? {} : { cursor: 'pointer' }), ...(on ? { boxShadow: `0 0 0 2px ${bg}, 0 0 0 4px #3E93FF` } : {}) } : x.style), ...dim };
          return x.tip
            ? <div key={i} style={style} onMouseMove={e => showTip(e, x.tip!)} onMouseEnter={x.item !== undefined && onLit ? () => onLit(x.item!) : undefined}
                onMouseLeave={() => { setHover(null); if (x.item !== undefined) onLit?.(null); }}
                onClick={pickable ? e => onPick(x.item!, e, x.j) : undefined}>{x.text}</div>
            : <div key={i} style={style}>{x.text}</div>;
        })}
      </div>
      {hover && picked === undefined && (
        <div role="tooltip" style={{ position: 'absolute', zIndex: 5, pointerEvents: 'none', left: hover.x > OW - 170 ? undefined : hover.x + 14, right: hover.x > OW - 170 ? OW - hover.x + 14 : undefined,
          top: hover.y > OH - 70 ? undefined : hover.y + 14, bottom: hover.y > OH - 70 ? OH - hover.y + 10 : undefined,
          background: dark ? '#2a2b34' : '#ffffff', boxShadow: '0 2px 8px rgba(0,0,0,0.25)', borderRadius: 4, padding: '6px 10px', display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 12, rowGap: 2, fontSize: 12, lineHeight: '16px', whiteSpace: 'nowrap' }}>
          {hover.tip.flatMap(([name, value]) => [
            <span key={`${name}n`} style={{ color: k.faint }}>{name}</span>,
            <span key={`${name}v`} style={{ color: k.head, fontWeight: 700 }}>{value}</span>,
          ])}
        </div>
      )}
    </div>
  );
  if (!overlay) return chart;
  return (
    <div style={{ position: 'relative', width: OW, height: OH }}>
      {chart}
      <div style={{ position: 'absolute', left: pad - (s.frame ? 1.5 : 0), top: pad - (s.frame ? 1.5 : 0), width: W, height: H, pointerEvents: 'none' }}>{overlay(spotsOf())}</div>
    </div>
  );
}
