'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  FILLS, FMT_L, MAX_ADDED, MAX_H, MAX_TILES, MESSY, NO_AXIS, TEXT_MAX, REF_TYPES, SHOW, aggFor, baseCard, canStack, colsOf, dataOf, goodCard, learnCard, startCompare, seriesOf, trendOf, trendTables, MAX_SERIES, SERIES_TYPES, goodSpec, learnSpec, tableOf, visualName,
  type CardLook, type CardView, type ChartMakeover, type LearnerVersion, type MakeoverSpec, type MakeoverVisual, type Rect,
} from '@/lib/chart-makeover';
import {
  PAGE_PAD, PAGE_W, TITLE_H, apart, append, areaOf, beside, bottomOf, fill, fitIn, flowLayout, moveTo, newSize, resizeTo, settle, type Guides, type Kinds, type Side,
} from '@/lib/makeover-layout';
import {
  ArrowCounterClockwise, ArrowUUpLeft, ArrowUUpRight, ArrowsOut, CardsThree, ChartBar, Check, Columns, DotsSixVertical, Hash, PencilSimple, Plus, Question, Table, TextAa, TextT, Trash, X,
} from '@phosphor-icons/react';
import { ChartIcon } from '@/components/charts/ChartIcon';
import { Fold } from '@/components/charts/ChartStudio';
import { Worksheet } from '@/components/charts/Worksheet';
import { ChartScope, Seg, useNarrow } from '@/components/charts/parts';
import { Colours, FormatSections, type Section } from './FormatSections';
import { Figure } from './Figure';
import { Tour, markTourFound, tourFound, tourSeen, type TourStep } from './Tour';
import { CardTools, KpiCard } from './KpiCard';
import { makeoverTheme, type MakeoverTheme } from './shared';

// The chart makeover workspace: a bar of views and undo, the page of visuals, and one pane with every
// tool, as charts are edited in courses. The instructor uses it for the bad and the good version, the
// learner for their own; each is a "version" below.

export type Surface = 'bad' | 'good' | 'learn';
type SetM = (f: (m: ChartMakeover) => ChartMakeover) => void;
type SetL = (f: (l: LearnerVersion) => LearnerVersion) => void;

interface Version {
  name: string;
  ids: () => string[];
  size: (t: MakeoverVisual) => { w: number; h: number };
  spec: (t: MakeoverVisual) => MakeoverSpec;
  card: (t: MakeoverVisual) => CardView;
  removed: (t: MakeoverVisual) => boolean;
  setSpec: (t: MakeoverVisual, p: Partial<MakeoverSpec>) => void;
  setCard: (t: MakeoverVisual, p: Partial<CardLook>) => void;
  toggleRemoved: (t: MakeoverVisual) => void;
  /** Where this version put a visual on the page; unset, the old grid places it (rectsOf). */
  pos: (t: MakeoverVisual) => Rect | undefined;
  setPos: (rects: Record<string, Rect>) => void;
  /** The dashboard page's height, when this version changed it. */
  pageH?: number;
  setPageH: (h: number) => void;
  title: string;
  setTitle: (s: string) => void;
  text: (t: MakeoverVisual) => ReturnType<typeof textOf>;
  /** Text boxes this version added, over the bad version's visuals. */
  added: MakeoverVisual[];
  addText: (t: MakeoverVisual) => void;
  dropAdded: (id: string) => void;
}

const noop = () => {};
/** A new visual's id, unique within the task. */
const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}`;
/** The time now, for grouping quick changes into one undo step (read in handlers, not render). */
const nowMs = () => Date.now();
const badSize = (t: MakeoverVisual) => ({ w: t.w || (t.kind === 'chart' ? 3 : 2), h: t.h || 220 });
/** A text box's words and size in one version: the visual itself, with that version's changes over it. */
export const textOf = (t: MakeoverVisual, over?: Partial<CardLook>) => ({ words: over?.label ?? t.label ?? '', size: over?.textSize ?? t.textSize ?? 'medium' });
const TEXT_PX = { small: 13, medium: 16, large: 24 } as const;
/** How a text box's words look, on the page and in a thumbnail. */
const textStyle = (size: keyof typeof TEXT_PX, color: string, scale = 1): React.CSSProperties => ({
  fontFamily: 'inherit', fontSize: TEXT_PX[size] * scale, lineHeight: 1.35, fontWeight: size === 'large' ? 700 : 400, color, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
});
const upTile = (m: ChartMakeover, id: string, f: (t: MakeoverVisual) => MakeoverVisual): ChartMakeover =>
  (m.mode === 'one' && id === m.one.id ? { ...m, one: f(m.one) } : { ...m, tiles: m.tiles.map(t => (t.id === id ? f(t) : t)) });

/** The bad, good or learner version of a task, as something the workspace can draw and change. */
export function versionOf(m: ChartMakeover, which: Surface, lv?: LearnerVersion, setM?: SetM, setLv?: SetL): Version {
  const tileIds = () => m.tiles.map(t => t.id);
  const base = (t: MakeoverVisual) => baseCard(t, tableOf(m, t.table));
  const sizeOf = (t: MakeoverVisual) => (m.mode === 'one' ? { w: t.w || 4, h: t.h || ONE_H } : badSize(t));
  if (which === 'bad') return {
    name: 'Bad version', ids: tileIds, size: sizeOf, spec: t => t.spec || MESSY, card: base, text: t => textOf(t), removed: () => false,
    setSpec: (t, p) => setM?.(x => upTile(x, t.id, v => ({ ...v, spec: { ...(v.spec || MESSY), ...p } }))),
    setCard: (t, p) => setM?.(x => upTile(x, t.id, v => ({ ...v, ...p }))),
    toggleRemoved: noop,
    pos: t => t.pos,
    setPos: r => setM?.(x => ({ ...x, one: r[x.one.id] ? { ...x.one, pos: r[x.one.id] } : x.one, tiles: x.tiles.map(t => (r[t.id] ? { ...t, pos: r[t.id] } : t)) })),
    pageH: m.pageH, setPageH: h => setM?.(x => ({ ...x, pageH: h })),
    title: m.dashTitle, setTitle: s => setM?.(x => ({ ...x, dashTitle: s })),
    added: [], addText: t => setM?.(x => ({ ...x, tiles: [...x.tiles, t] })), dropAdded: noop,
  };
  const goodAdded = m.good.added || [];
  if (which === 'good') return {
    name: 'Good version', ids: () => [...tileIds(), ...goodAdded.map(t => t.id)], size: sizeOf, spec: t => goodSpec(m, t), card: t => goodCard(m, t), text: t => textOf(t, m.good.cards[t.id]), removed: t => !!m.good.removed[t.id],
    setSpec: (t, p) => setM?.(x => ({ ...x, good: { ...x.good, specs: { ...x.good.specs, [t.id]: { ...goodSpec(x, t), ...p } } } })),
    setCard: (t, p) => setM?.(x => ({ ...x, good: { ...x.good, cards: { ...x.good.cards, [t.id]: { ...(x.good.cards[t.id] || {}), ...p } } } })),
    toggleRemoved: t => setM?.(x => ({ ...x, good: { ...x.good, removed: { ...x.good.removed, [t.id]: !x.good.removed[t.id] } } })),
    // The good version starts from the bad version's layout, and keeps where the author moves things.
    pos: t => m.good.pos?.[t.id] ?? t.pos,
    setPos: r => setM?.(x => ({ ...x, good: { ...x.good, pos: { ...x.good.pos, ...r } } })),
    pageH: m.good.pageH ?? m.pageH, setPageH: h => setM?.(x => ({ ...x, good: { ...x.good, pageH: h } })),
    title: m.good.title ?? m.dashTitle, setTitle: s => setM?.(x => ({ ...x, good: { ...x.good, title: s } })),
    added: goodAdded, addText: t => setM?.(x => ({ ...x, good: { ...x.good, added: [...(x.good.added || []), t] } })),
    dropAdded: id => setM?.(x => ({ ...x, good: { ...x.good, added: (x.good.added || []).filter(t => t.id !== id) } })),
  };
  const l = lv || { specs: {}, cards: {}, removed: {}, order: null, sizes: {} };
  return {
    name: 'Your version',
    ids: () => { const all = [...tileIds(), ...(l.added || []).map(t => t.id)], o = (l.order || []).filter(id => all.includes(id)); return [...o, ...all.filter(id => !o.includes(id))]; },
    size: t => ({ ...sizeOf(t), ...(l.sizes[t.id] || {}) }),
    spec: t => learnSpec(l, t), card: t => learnCard(m, l, t), text: t => textOf(t, l.cards[t.id]), removed: t => !!l.removed[t.id],
    setSpec: (t, p) => setLv?.(x => ({ ...x, specs: { ...x.specs, [t.id]: { ...learnSpec(x, t), ...p } } })),
    setCard: (t, p) => setLv?.(x => ({ ...x, cards: { ...x.cards, [t.id]: { ...(x.cards[t.id] || {}), ...p } } })),
    toggleRemoved: t => setLv?.(x => ({ ...x, removed: { ...x.removed, [t.id]: !x.removed[t.id] } })),
    pos: t => l.pos?.[t.id] ?? t.pos,
    setPos: r => setLv?.(x => ({ ...x, pos: { ...(x.pos || {}), ...r } })),
    pageH: l.pageH ?? m.pageH, setPageH: h => setLv?.(x => ({ ...x, pageH: h })),
    title: l.title ?? m.dashTitle, setTitle: s => setLv?.(x => ({ ...x, title: s })),
    added: l.added || [], addText: t => setLv?.(x => ({ ...x, added: [...(x.added || []), t] })),
    dropAdded: id => setLv?.(x => ({ ...x, added: (x.added || []).filter(t => t.id !== id) })),
  };
}

// A single chart page shows the chart under any text boxes; a dashboard shows every visual in order.
const listOf = (m: ChartMakeover, ver: Version) => {
  const pool = [...m.tiles, ...ver.added];
  const list = ver.ids().map(id => pool.find(t => t.id === id)).filter((t): t is MakeoverVisual => !!t);
  return m.mode === 'one' ? [...list.filter(t => t.kind === 'text'), m.one] : list;
};

const kindsOf = (list: MakeoverVisual[]): Kinds => Object.fromEntries(list.map(t => [t.id, t.kind]));
/** Where each visual of a version is: where it was put, or where an unplaced one goes. A single chart always fills its page. */
function placesOf(m: ChartMakeover, ver: Version, list: MakeoverVisual[]) {
  const area = areaOf(m.mode), flow = flowLayout(list.map(t => ({ id: t.id, kind: t.kind, cols: ver.size(t).w, h: ver.size(t).h, textSize: t.kind === 'text' ? ver.text(t).size : undefined })), m.mode, area);
  const rects = Object.fromEntries(list.map(t => [t.id, ver.pos(t) ?? flow[t.id]]));
  return m.mode === 'one' ? fill(rects, kindsOf(list), area) : apart(rects);
}
/** The page's area: as tall as the version made it, and always tall enough for its visuals. */
const pageArea = (m: ChartMakeover, ver: Version, rects: Record<string, Rect>, h = ver.pageH) => { const a = areaOf(m.mode); return m.mode === 'one' ? a : { w: a.w, h: Math.max(h ?? a.h, bottomOf(rects)) }; };

/** The chart drawn inside a chart visual's box (10px padding and a 1px border on each side). */
const chartW = (r: Rect) => Math.max(120, r.w - 24), chartH = (r: Rect) => Math.max(80, r.h - 22);

/** One visual, not interactive, at its place on the page. */
function StaticVisual({ m, ver, t, r, dark, T }: { m: ChartMakeover; ver: Version; t: MakeoverVisual; r: Rect; dark: boolean; T: MakeoverTheme }) {
  const box: React.CSSProperties = { position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h };
  if (t.kind === 'kpi') return <div style={box}><KpiCard k={ver.card(t)} trend={trendOf(m, t, ver.card(t))} /></div>;
  if (t.kind === 'text') { const x = ver.text(t); return <div style={{ ...box, boxSizing: 'border-box', padding: '6px 8px', overflow: 'hidden', ...textStyle(x.size, T.head) }}>{x.words}</div>; }
  const spec = ver.spec(t), dat = dataOf(t, tableOf(m, t.table), spec.type);
  return (
    <div className="mk-tile" style={box}>
      <div style={{ padding: 10 }}>
        {dat.ok && <Figure spec={spec} data={dat} dark={dark} width={chartW(r)} height={chartH(r)} multi={multiOf(m, t, spec)} />}
      </div>
    </div>
  );
}

/** A dashboard page drawn at full size and scaled down to the width it is given. */
function PageThumb({ m, ver, list, dark, T }: { m: ChartMakeover; ver: Version; list: MakeoverVisual[]; dark: boolean; T: MakeoverTheme }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = w / PAGE_W, shown = list.filter(t => !ver.removed(t)), rects = placesOf(m, ver, shown), area = pageArea(m, ver, rects), h = area.h + 2 * PAGE_PAD + TITLE_H;
  return (
    <div ref={ref} style={{ width: '100%', height: Math.round(h * s), overflow: 'hidden' }}>
      <div style={{ width: PAGE_W, height: h, boxSizing: 'border-box', padding: PAGE_PAD, transform: `scale(${s})`, transformOrigin: '0 0' }}>
        <div style={{ height: TITLE_H - 10, marginBottom: 10, display: 'flex', alignItems: 'center', padding: '0 10px', fontFamily: 'var(--cx-hf)', fontSize: 24, fontWeight: 900, color: T.head }}>{ver.title}</div>
        <div style={{ position: 'relative', width: area.w, height: area.h }}>
          {shown.map(t => rects[t.id] && <StaticVisual key={t.id} m={m} ver={ver} t={t} r={rects[t.id]} dark={dark} T={T} />)}
        </div>
      </div>
    </div>
  );
}

/** A small copy of a version, for the before and after and for "What learners were sent". */
export function MakeoverThumbs({ m, which, lv, dark, hideRemoved, height = 300 }: { m: ChartMakeover; which: Surface; lv?: LearnerVersion; dark: boolean; hideRemoved?: boolean; height?: number }) {
  const T = makeoverTheme(dark), ver = versionOf(m, which, lv);
  const list = listOf(m, ver).filter(t => !(hideRemoved && ver.removed(t)));
  if (m.mode === 'one') {
    const t = m.one, spec = ver.spec(t), dat = dataOf(t, tableOf(m, t.table), spec.type);
    const texts = list.filter(x => x.kind === 'text').map(x => ({ id: x.id, ...ver.text(x) })).filter(x => x.words.trim());
    return (
      <ChartScope dark={dark}><div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {texts.map(x => <div key={x.id} style={textStyle(x.size, T.head, 0.8)}>{x.words}</div>)}
        {dat.ok && <Figure spec={spec} data={dat} dark={dark} height={height} multi={multiOf(m, t, spec)} />}
      </div></ChartScope>
    );
  }
  return <ChartScope dark={dark}><PageThumb m={m} ver={ver} list={list} dark={dark} T={T} /></ChartScope>;
}

// A single chart's default height, before it is placed on the page.
const ONE_H = 460;
// The height a dashboard page is drawn at before it grows.
const DASH_H = 740;

/** Where a dragged visual would go: beside another, or a free place on the page. */
type Drop = { zone: React.CSSProperties } & ({ id: string; side: Side } | { free: Rect; guides: Guides });
const NO_GUIDES: Guides = { x: [], y: [] };
/** The edges and corners a visual is resized by. */
const EDGES = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];

const GALLERY: [string, string][] = [['sbar', 'Stacked bar'], ['scol', 'Stacked column'], ['bar', 'Bar'], ['column', 'Column'], ['line', 'Line'], ['area', 'Area'], ['waterfall', 'Waterfall'],
  ['funnel', 'Funnel'], ['scatter', 'Scatter'], ['pie', 'Pie'], ['donut', 'Donut'], ['treemap', 'Treemap'], ['table', 'Table'], ['card', 'Number'], ['kpiV', 'KPI']];

/** Two or more number fields on a column, bar, line or area chart, drawn as series. */
const multiOf = (m: ChartMakeover, t: MakeoverVisual, spec: MakeoverSpec) => {
  const tbl = tableOf(m, t.table), sr = seriesOf(t, tbl, spec.type);
  return sr ? { ...sr, stacked: spec.stacked && canStack(tbl, sr.names) } : undefined;
};
/** The gallery's stacked items draw the bar or column type, stacked. */
const galType = (key: string) => (key === 'sbar' ? 'bar' : key === 'scol' ? 'column' : key);


export function Workspace({ m, surface, dark, accent, setM: rawSetM, lv, setLv: rawSetLv, onReset }: {
  /** Starts again from what the learner was sent. */
  onReset?: () => void;
  m: ChartMakeover; surface: Surface; dark: boolean; setM?: SetM; lv?: LearnerVersion; setLv?: SetL;
  /** The virtual experience's accent, for the tour's buttons. */
  accent?: string;
}) {
  const T = makeoverTheme(dark);

  // Undo: every change made here first records the version as it was. Changes in quick
  // succession (typing, a resize drag) are one step. Undo puts back only what this surface edits.
  const [hist, setHist] = useState<{ m: ChartMakeover; lv?: LearnerVersion; at: number }[]>([]);
  const [undone, setUndone] = useState<{ m: ChartMakeover; lv?: LearnerVersion }[]>([]);
  const record = () => {
    const now = nowMs();
    setUndone([]);
    setHist(h => {
      const last = h[h.length - 1];
      if (last && now - last.at < 700) return [...h.slice(0, -1), { ...last, at: now }];
      return [...h.slice(-49), { m, lv, at: now }];
    });
  };
  const setM: SetM | undefined = rawSetM && (f => { record(); rawSetM(f); });
  const setLv: SetL | undefined = rawSetLv && (f => { record(); rawSetLv(f); });
  const undoN = hist.length;
  const show = (to: { m: ChartMakeover; lv?: LearnerVersion }) => {
    if (surface === 'learn') { if (to.lv) rawSetLv?.(() => to.lv as LearnerVersion); }
    else if (surface === 'good') rawSetM?.(x => ({ ...x, good: to.m.good }));
    else rawSetM?.(x => ({ ...x, mode: to.m.mode, one: to.m.one, tiles: to.m.tiles, dashTitle: to.m.dashTitle }));
  };
  const undo = () => {
    const prev = hist[hist.length - 1];
    if (!prev) return;
    setUndone(u => [...u, { m, lv }]);
    setHist(h => h.slice(0, -1).map((x, i, all) => (i === all.length - 1 ? { ...x, at: 0 } : x)));
    show(prev);
  };
  const redo = () => {
    const to = undone[undone.length - 1];
    if (!to) return;
    setUndone(undone.slice(0, -1));
    setHist(h => [...h, { m, lv, at: 0 }]);
    show(to);
  };
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const V = versionOf(m, surface, lv, setM, setLv);
  const firstSel = () => (m.mode === 'one' ? m.one.id : (m.tiles.find(t => t.kind === 'chart') || m.tiles[0])?.id || '');
  const [selId, setSel] = useState(firstSel);
  // The item a note is being written for, after a click on its bar or point.
  const [notePick, setNotePick] = useState<{ id: string; item: string; x: number; y: number } | null>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!notePick) return;
    const away = (e: MouseEvent) => { if (!noteRef.current?.contains(e.target as Node)) setNotePick(null); };
    document.addEventListener('mousedown', away);
    noteRef.current?.querySelector('button')?.focus();
    return () => document.removeEventListener('mousedown', away);
  }, [notePick]);
  const [view, setView] = useState<'page' | 'data' | 'compare'>('page'), [sheet, setSheet] = useState('');
  const narrow = useNarrow(rootRef, 780);
  // Learners see the tour the first time they open the window; Help brings it back.
  const [tourOn, setTourOn] = useState(() => surface === 'learn' && !tourSeen());
  const [helpDot, setHelpDot] = useState(() => surface === 'learn' && !tourFound());
  const [menu, setMenu] = useState('');
  const [drag, setDragKind] = useState('');
  const [over, setOver] = useState('');
  const dragRef = useRef<{ kind: 'field'; table: string; name: string } | null>(null);
  // A visual, or a new one from the bar, being dragged (`gx`, `gy`: where in it the pointer holds it), and where it would go.
  const moveRef = useRef<{ what: string; x: number; y: number; gx: number; gy: number; moved: boolean } | null>(null);
  const [live, setLive] = useState<{ what: string; x: number; y: number; to: Drop | null } | null>(null);
  const liveRef = useRef(live);
  // An edge of a visual, or the page's bottom ('page'), being dragged, and the page as it was when the drag began.
  const sizeRef = useRef<{ id: string; dir: string; x: number; y: number; from: Record<string, Rect>; h: number; at?: number } | null>(null);
  const [sized, setSized] = useState<{ id: string; rects: Record<string, Rect>; h?: number; guides: Guides } | null>(null);
  const draggedRef = useRef(false);
  const lastClick = useRef({ x: 0, y: 0 });
  const askRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  // The page fills the canvas, so what is on it is always at reading size.
  const [box, setBox] = useState({ w: 860, h: 560 });
  useEffect(() => {
    const el = areaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) setBox({ w: e.contentRect.width, h: e.contentRect.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // On a single chart page the chart is selected unless a text box is.
  const findVisual = (id: string) => [...m.tiles, ...V.added].find(t => t.id === id);
  const selT = m.mode === 'one' ? (!selId ? null : findVisual(selId)?.kind === 'text' ? findVisual(selId)! : m.one) : (findVisual(selId) || null);
  const selRemoved = !!selT && V.removed(selT);
  const canData = surface === 'bad';
  const clearDrag = () => { setDragKind(''); setOver(''); };
  const pick = (id: string) => { setSel(id); setMenu(''); };

  const isNumField = (key: string, name: string) => !!m.tables.find(x => x.id === key)?.columns.some(c => c.name === name);
  // Ticking the card's own field again clears it; a drop always sets it.
  const setCardField = (t: MakeoverVisual, key: string, name: string, keep?: boolean) => {
    setM?.(x => upTile(x, t.id, cur => {
      const off = !keep && cur.table === key && cur.field === name;
      const num = isNumField(key, name), wasNum = !!cur.field && isNumField(cur.table, cur.field);
      return { ...cur, table: key, field: off ? '' : name, ...(off || cur.field !== name || cur.table !== key ? { label: '' } : {}), agg: num && wasNum && cur.field === name ? cur.agg : aggFor(m.tables.find(x => x.id === key)?.columns.find(c => c.name === name)), ...(cur.table === key ? {} : { row: '', cmpFrom: '' }) };
    }));
    setSel(t.id); clearDrag();
  };
  // Ticking a field and dropping it on a chart do the same: a number field joins the series (up to three),
  // a field from another table moves the chart to that table. Ticking a field again takes it off; a drop never does.
  const setChartField = (t: MakeoverVisual, key: string, name: string, keep?: boolean) => {
    const spec = V.spec(t), tbl = m.tables.find(x => x.id === key);
    const scatter = spec.type === 'scatter', value = isNumField(key, name);
    const upd = (p: Partial<MakeoverVisual>) => setM?.(x => upTile(x, t.id, v => ({ ...v, ...p })));
    if (t.table !== key) upd({ table: key, cols: value && !scatter && tbl && name !== tbl.columns[0]?.name ? [tbl.cat, name] : undefined });
    else {
      const cur = colsOf(t, tableOf(m, t.table), spec.type);
      if (keep && cur.includes(name)) { clearDrag(); return; }
      let next = cur.includes(name) ? cur.filter(n => n !== name) : [...cur, name];
      // Column, bar, line and area charts take up to three values, each a series (the oldest makes way for a fourth);
      // other charts one at a time, except a scatter, which plots one number against another.
      if (!cur.includes(name) && value && !scatter) {
        const vals = next.filter(n => isNumField(key, n));
        if (!SERIES_TYPES.includes(spec.type)) next = next.filter(n => n === name || !isNumField(key, n));
        else if (vals.length > MAX_SERIES) next = next.filter(n => n !== vals[0]);
      }
      upd({ cols: next });
    }
    if (m.mode === 'dash') setSel(t.id);
    clearDrag();
  };
  const accepts = (kind: string) => !!dragRef.current && dragRef.current.kind === kind;
  const overStyle = (id: string): React.CSSProperties => (drag && over === id ? { outline: '2px dashed #3E93FF', outlineOffset: 3 } : {});
  const dropOnVisual = (t: MakeoverVisual) => {
    const d = dragRef.current; dragRef.current = null;
    if (d && d.kind === 'field' && canData && t.kind === 'chart') { setChartField(t, d.table, d.name, true); return; }
    if (d && d.kind === 'field' && canData && t.kind === 'kpi') { setCardField(t, d.table, d.name, true); return; }
    clearDrag();
  };

  const firstTable = m.tables[0]?.id || '';
  const firstField = m.tables[0]?.columns[0]?.name || '';
  const allVisuals = listOf(m, V), visuals = allVisuals.filter(t => !V.removed(t)), removed = allVisuals.filter(t => V.removed(t));
  const kinds = kindsOf(visuals), placed = placesOf(m, V, visuals), rects = sized?.rects ?? placed;
  const area = pageArea(m, V, rects, sized?.h ?? V.pageH), base = areaOf(m.mode);
  const othersOf = (all: Record<string, Rect>, id: string) => Object.entries(all).filter(([k]) => k !== id).map(([, q]) => q);
  // A dashboard is drawn as tall as its page, so more rows make it longer, not smaller.
  const pageH = m.mode === 'dash' ? Math.round(DASH_H * area.h / base.h) : box.h, sx = area.w / box.w, sy = area.h / pageH;
  const onPage = (q: Rect) => ({ left: q.x / sx, top: q.y / sy, width: q.w / sx, height: q.h / sy });
  // New visuals from the bar are named by kind; adding one puts it beside the last of its kind.
  const NEW: Record<string, string> = { chart: 'New chart', kpi: 'New number card', text: 'New text box' };
  const start = (e: React.PointerEvent, what: string) => {
    if (e.button !== 0 || narrow || (e.target as HTMLElement).closest('textarea, input, [data-nodrag]')) return;
    const b = areaRef.current?.getBoundingClientRect(), q = placed[what];
    moveRef.current = { what, x: e.clientX, y: e.clientY, gx: b && q ? (e.clientX - b.left) * sx - q.x : 60, gy: b && q ? (e.clientY - b.top) * sy - q.y : 30, moved: false };
  };
  // Where a drop at a point goes: beside the visual under it, in its middle to swap the two, or a free place on the page.
  const dropAt = (cx: number, cy: number, what: string): Drop | null => {
    const b = areaRef.current?.getBoundingClientRect(), d = moveRef.current;
    if (!b || !d || cx < b.left - 24 || cx > b.right + 24 || cy < b.top - 24 || cy > b.bottom + 24) return null;
    const x = (cx - b.left) * sx, y = (cy - b.top) * sy;
    const t = visuals.find(v => { const q = placed[v.id]; return v.id !== what && x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h; });
    if (t) {
      const q = placed[t.id], u = [(x - q.x) / q.w, 1 - (x - q.x) / q.w, (y - q.y) / q.h, 1 - (y - q.y) / q.h];
      const side: Side = Math.min(...u) > 0.3 && !NEW[what] ? 'swap' : (['left', 'right', 'top', 'bottom'] as const)[u.indexOf(Math.min(...u))];
      const zone = { ...q, ...(side === 'left' || side === 'right' ? { w: q.w / 2, x: side === 'right' ? q.x + q.w / 2 : q.x } : side === 'swap' ? {} : { h: q.h / 2, y: side === 'bottom' ? q.y + q.h / 2 : q.y }) };
      return { id: t.id, side, zone: onPage(zone) };
    }
    if (m.mode === 'one') return null;
    const kind = kinds[what] ?? what as MakeoverVisual['kind'], rest = othersOf(placed, what), size = placed[what] ?? newSize(kind, base);
    const { rect, guides } = moveTo({ x: x - d.gx, y: y - d.gy, w: size.w, h: size.h }, rest, area);
    const free = fitIn(rect, { x: Math.max(0, Math.min(area.w, x)), y: Math.max(rect.y, y) }, rest, area, kind);
    return free && { free, guides: free === rect ? guides : NO_GUIDES, zone: onPage(free) };
  };
  /** The page after a drop, or after a click that adds a visual where there is room. */
  const placeAt = (id: string, kind: MakeoverVisual['kind'], to?: Drop) => {
    const all = { ...kinds, [id]: kind }, size = placed[id] ?? newSize(kind, base);
    const next = !to ? (m.mode === 'one' ? beside(placed, all, id, m.one.id, 'top', size) : append(placed, all, base, id))
      : 'free' in to ? { ...placed, [id]: to.free } : beside(placed, all, id, to.id, to.side, size);
    V.setPos(m.mode === 'one' ? fill(next, all, base) : next);
    setSel(id);
  };
  const put = (what: string, to?: Drop) => {
    if (kinds[what]) { placeAt(what, kinds[what], to); return; }
    const kind = what as MakeoverVisual['kind'];
    addVisual(kind === 'chart' ? { id: newId('c'), kind, w: 3, table: firstTable, spec: { ...MESSY, title: 'New chart' } }
      : kind === 'kpi' ? { id: newId('k'), kind, w: 2, table: firstTable, field: firstField, agg: 'sum', label: '', style: 'plain' } : { id: newId('x'), kind, w: 3, table: '', label: '' }, to);
  };
  const addVisual = (t: MakeoverVisual, to?: Drop) => {
    if (surface === 'bad' && m.tiles.length >= MAX_TILES) return;
    if (t.kind === 'text') V.addText(t); else setM?.(x => ({ ...x, tiles: [...x.tiles, t] }));
    placeAt(t.id, t.kind, to);
    setTimeout(() => areaRef.current?.querySelector(`[data-vid="${t.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 260);
  };
  const startSize = (e: React.PointerEvent, id: string, dir: string) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    sizeRef.current = { id, dir, x: e.clientX, y: e.clientY, from: placed, h: area.h };
  };
  /** The page with an edge moved by so much: a visual's alone, or the page's own height. */
  const sizedBy = (d: { id: string; dir: string; from: Record<string, Rect>; h: number }, dx: number, dy: number) => {
    if (d.id === 'page') return { id: d.id, rects: d.from, h: Math.round(Math.max(120, bottomOf(d.from), Math.min(MAX_H, d.h + dy))), guides: NO_GUIDES };
    const { rect, guides } = resizeTo(d.from[d.id], d.dir, dx, dy, othersOf(d.from, d.id), area, kinds[d.id]);
    return { id: d.id, rects: settle(d.from, d.id, rect), guides };
  };
  const keepSize = (z: NonNullable<typeof sized>) => { if (z.h !== undefined) V.setPageH(z.h); else V.setPos(z.rects); };
  const sizeTo = (x: number, y: number) => { const d = sizeRef.current; return d && sizedBy(d, (x - d.x) * sx, (y - d.y) * sy); };
  // The window's pointer handlers read the latest of these.
  const actRef = useRef({ dropAt, put, sizeTo, keepSize });
  useEffect(() => { liveRef.current = live; actRef.current = { dropAt, put, sizeTo, keepSize }; });
  // A press that then moves more than a few pixels drags; one that does not is a click and selects.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (sizeRef.current) { sizeRef.current.at = e.clientY; setSized(actRef.current.sizeTo(e.clientX, e.clientY)); return; }
      const d = moveRef.current;
      if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)) return;
      if (!d.moved) { d.moved = true; setMenu(''); }
      // Kept in the ref at once too, so a release right after the last move uses that move.
      liveRef.current = { what: d.what, x: e.clientX, y: e.clientY, to: actRef.current.dropAt(e.clientX, e.clientY, d.what) };
      setLive(liveRef.current);
    };
    // On a page taller than the screen, holding a visual or an edge near the top or bottom scrolls to the rest.
    const scroll = setInterval(() => {
      const l = liveRef.current, d = sizeRef.current, el = areaRef.current?.parentElement, b = el?.getBoundingClientRect();
      if (!el || !b) return;
      const low = Math.min(b.bottom, window.innerHeight);
      if (d) {
        if (!d.at || d.at <= d.y || d.at < low - 24 || !(d.id === 'page' || d.dir.includes('s'))) return;
        d.y -= 6; setSized(actRef.current.sizeTo(d.x, d.at)); el.scrollTop += 6;
        return;
      }
      if (!moveRef.current?.moved || !l || l.x < b.left || l.x > b.right) return;
      const by = l.y > low - 44 ? 12 : l.y < Math.max(b.top, 0) + 44 && l.y > b.top - 10 ? -12 : 0, was = el.scrollTop;
      if (by) el.scrollTop += by;
      if (el.scrollTop === was) return;
      liveRef.current = { ...l, to: actRef.current.dropAt(l.x, l.y, l.what) };
      setLive(liveRef.current);
    }, 16);
    const up = (e: PointerEvent) => {
      if (sizeRef.current) {
        const z = sizeRef.current.at === undefined ? null : actRef.current.sizeTo(e.clientX, e.clientY);
        if (z && e.type === 'pointerup') actRef.current.keepSize(z);
        sizeRef.current = null; setSized(null);
      } else {
        const d = moveRef.current, l = liveRef.current;
        if (d?.moved && e.type === 'pointerup' && l?.to) actRef.current.put(d.what, l.to);
        moveRef.current = null; liveRef.current = null; setLive(null);
        if (!d?.moved) return;
      }
      // The click that ends a drag must not also pick a bar, add a visual or clear the selection.
      draggedRef.current = true;
      setTimeout(() => { draggedRef.current = false; }, 0);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { clearInterval(scroll); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);

  // Keys, as in BI tools. Ctrl+Z undoes anywhere outside a text box. Inside the workspace, Delete
  // removes the selected visual, Escape closes a menu or clears the selection, and the arrow keys
  // move between visuals.
  // A text box the author made, or one this version added, is deleted; one the learner was sent is removed, as a visual is.
  const deleteText = (t: MakeoverVisual) => {
    if (V.added.some(a => a.id === t.id)) V.dropAdded(t.id);
    else if (surface === 'bad') setM?.(x => ({ ...x, tiles: x.tiles.filter(y => y.id !== t.id) }));
    else { V.toggleRemoved(t); return; }
    setSel(m.mode === 'one' ? m.one.id : ''); setMenu('');
  };
  const removeSel = () => {
    const t = m.mode === 'dash' ? findVisual(selId) : undefined;
    if (selT?.kind === 'text') { if (!V.removed(selT)) deleteText(selT); setMenu(''); return; }
    if (!t) return;
    if (surface === 'bad') {
      if (m.tiles.length < 2) return;
      setM?.(x => ({ ...x, tiles: x.tiles.filter(y => y.id !== t.id) }));
      setSel(m.tiles.filter(x => x.id !== t.id)[0].id);
    } else if (!V.removed(t)) {
      V.toggleRemoved(t);
      const next = surface === 'good' ? m.tiles.find(x => x.id !== t.id && !m.good.removed[x.id]) : undefined;
      if (next) setSel(next.id);
    }
    setMenu('');
  };
  useEffect(() => {
    keyRef.current = e => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        if (!typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || !el || !rootRef.current?.contains(el)) return;
      if (e.key === 'Escape' && (moveRef.current || sizeRef.current)) { moveRef.current = null; liveRef.current = null; setLive(null); sizeRef.current = null; setSized(null); return; }
      if (e.key === 'Escape') { e.preventDefault(); if (menu) setMenu(''); else setSel(''); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSel(); return; }
      // Shift and an arrow key move the selected visual a little, up to the next one.
      const way = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, number[]>)[e.key], me = selT && m.mode === 'dash' && placed[selT.id];
      if (e.shiftKey && way && me) {
        e.preventDefault();
        const to = { ...me, x: Math.max(0, Math.min(area.w - me.w, me.x + way[0])), y: Math.max(0, me.y + way[1]) }, next = settle(placed, selT.id, to);
        if (othersOf(placed, selT.id).every(o => othersOf(next, selT.id).some(n => n.x === o.x && n.y === o.y))) V.setPos(next);
        return;
      }
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!dir || m.mode !== 'dash' || !visuals.length) return;
      e.preventDefault();
      const ids = visuals.map(t => t.id), i = ids.indexOf(selId);
      const next = ids[i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + dir))];
      setSel(next);
      setMenu('');
      rootRef.current.querySelector<HTMLElement>(`[data-vid="${next}"]`)?.focus();
    };
  });

  // ---- Visualizations and Data panes ----
  const selSpec = selT && selT.kind === 'chart' ? V.spec(selT) : null;
  const selKpi = selT && selT.kind === 'kpi' ? V.card(selT) : null;
  const selTbl = selT ? tableOf(m, selT.table) : undefined;
  const canEdit = !!selT && !selRemoved;
  const selCols = selSpec && selT ? colsOf(selT, selTbl, selSpec.type) : [];
  const nums = selTbl ? selTbl.columns.map(c => c.name) : [];
  const sumOf = (n?: string) => (n && selCols.includes(n) ? `Sum of ${n}` : '');
  const cat = selSpec && selTbl && selCols.includes(selTbl.cat) ? selTbl.cat : '';
  const pickedNums = nums.filter(n => selCols.includes(n));
  const val = sumOf(pickedNums[0]);
  // A chart with series lists each value in its well, as in Power BI.
  const selSeries = selSpec && selT ? seriesOf(selT, selTbl, selSpec.type) : null;
  const vals = selSeries ? selSeries.names.map(n => `Sum of ${n}`) : val;
  const wellDefs: [string, string | string[]][] = selSpec
    ? (selSpec.type === 'pie' || selSpec.type === 'donut' ? [['Legend', cat], ['Values', val]]
      : selSpec.type === 'funnel' || selSpec.type === 'treemap' ? [['Category', cat], ['Values', val]]
      : selSpec.type === 'table' ? [['Columns', cat], ['Columns', val]]
      : selSpec.type === 'waterfall' ? [['Category', cat], ['Y-axis', val]]
      : selSpec.type === 'scatter' ? [['Values', cat], ['X-axis', sumOf(pickedNums[1])], ['Y-axis', val]]
      : selSpec.type === 'bar' ? [['Y-axis', cat], ['X-axis', vals]]
      : [['X-axis', cat], ['Y-axis', vals]])
    : selKpi && selT ? [['Value', selT.field || '']] : [];
  const sections: Section[] = [], extras: Section[] = [];
  if (canEdit && selT && selSpec) {
    const s = selSpec, ap = (p: Partial<MakeoverSpec>) => V.setSpec(selT, p), round = NO_AXIS.includes(s.type);
    if (!round) sections.push({ key: 'axis', title: 'Value axis', text: ['Starts at', String(s.axisMin), v => ap({ axisMin: Number(v) || 0 })],
      ...(s.type !== 'scatter' ? { sw: !s.hideAxis, swGo: () => ap({ hideAxis: !s.hideAxis }) } : {}) });
    // Highlight starts on the largest item, so the choice shows at once.
    const largest = () => [...dataOf(selT, selTbl, s.type).rows].sort((a, b) => b.v - a.v)[0]?.l || '';
    // The item menu opens the same colour and note box as a click on the chart, for keyboard users.
    const openItem = (v: string) => { const r = document.activeElement?.getBoundingClientRect(); if (v && r) setNotePick({ id: selT.id, item: v, x: r.left - 290, y: r.top }); };
    // With series each keeps its own colour, set in a row of its own; Highlight still fades the other items.
    if (selSeries) sections.push({ key: 'colours', title: 'Colours', seg: ([['one', 'Mono'], ['focus', 'Highlight']] as const).map(([v, l]) => [(s.colours === 'focus') === (v === 'focus'), l, () => ap({ colours: v, ...(v === 'focus' && !s.focus ? { focus: largest() } : {}) })] as [boolean, string, () => void]),
      select: s.colours === 'focus' ? [s.focus, v => ap({ focus: v }), (selTbl?.rows || []).map(r => r.label)] : undefined,
      rows: selSeries.names.map((n, j) => [n, s.seriesFills?.[n] ?? (j === 0 ? s.tint : undefined), v => ap({ seriesFills: { ...(s.seriesFills || {}), [n]: v } })]),
      hint: 'Multi gives each item its own colour, so it is there for one series. Colour one item works the same way.' });
    else sections.push({ key: 'colours', title: 'Colours', seg: ([['one', 'Mono'], ['focus', 'Highlight'], ['rainbow', 'Multi']] as const).map(([v, l]) => [s.colours === v, l, () => ap({ colours: v, fills: {}, ...(v === 'focus' && !s.focus ? { focus: largest() } : {}) })] as [boolean, string, () => void]),
      select: s.colours === 'focus' ? [s.focus, v => ap({ focus: v }), (selTbl?.rows || []).map(r => r.label)]
        : s.type === 'table' ? undefined : ['', openItem, (selTbl?.rows || []).map(r => r.label), 'Colour one item', 'Choose an item'],
      swatch: s.colours === 'rainbow' ? undefined : [s.tint, v => ap({ tint: v, fills: {} })],
      hint: Object.keys(s.fills || {}).length ? 'Choosing here clears the colours set on single items.' : 'To colour one item, click it on the chart.' });
    // The subtitle starts as the unit; cleared, the line is hidden.
    sections.push({ key: 'title', title: 'Title', text: ['Title text', s.title || '', v => ap({ title: v }), 'No title'],
      ...(s.type !== 'table' ? { text2: ['Subtitle', s.subtitle ?? dataOf(selT, selTbl, s.type).unit, v => ap({ subtitle: v }), 'No subtitle'] as Section['text2'], hint: 'The subtitle starts as the unit. Clear it to hide the line.' } : {}) });
    const lineLike = s.type === 'line' || s.type === 'area', barLike = s.type === 'bar' || s.type === 'column' || s.type === 'waterfall';
    const segOf = <V extends string>(cur: V, opts: [V, string][], k: keyof MakeoverSpec) => opts.map(([v, l]) => [cur === v, l, () => ap({ [k]: v })] as [boolean, string, () => void]);
    SHOW.forEach(([k, l]) => {
      if (round && k === 'grid' && s.type !== 'table') return;
      if (s.type === 'table' && (k === 'labels' || k === 'legend')) return;
      if (k === 'axisTitles' && round) return;
      if (k === 'markers' && !lineLike) return;
      if (k === 'labels' && !round) sections.push({ key: 'base', title: 'Axis line', sw: s.axisLine ?? (s.grid || s.type === 'scatter'), swGo: () => ap({ axisLine: !(s.axisLine ?? (s.grid || s.type === 'scatter')) }) });
      const seg = k === 'legend' && !round ? segOf(s.legendPos, [['top', 'Top'], ['bottom', 'Bottom']], 'legendPos')
        : k === 'labels' && barLike ? segOf(s.labelPos, [['outside', 'Outside the bars'], ['inside', 'Inside the bars']], 'labelPos')
        : k === 'labels' && (s.type === 'pie' || s.type === 'donut') ? segOf(s.pieLabel, [['pct', 'Percent'], ['catPct', 'Category and percent'], ['catVal', 'Category and value']], 'pieLabel') : undefined;
      sections.push({ key: k, title: l, sw: !!s[k], swGo: () => ap({ [k]: !s[k] }), seg });
    });
    sections.push({ key: 'fmt', title: 'Number format', seg: segOf(s.fmt, Object.entries(FMT_L) as [MakeoverSpec['fmt'], string][], 'fmt') });
    sections.push({ key: 'fontSize', title: 'Text size', seg: segOf(s.fontSize, [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], 'fontSize') });
    if (lineLike) sections.push({ key: 'lineW', title: 'Line width', seg: segOf(s.lineW, [['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']], 'lineW') });
    const pinnable = REF_TYPES.includes(s.type);
    extras.push({ key: 'note', title: 'Annotation', text: ['Note text', s.note, v => ap({ note: v }), 'Up 12% on Q2'],
      select: pinnable ? [s.noteOn, v => ap({ noteOn: v }), (selTbl?.rows || []).map(r => r.label), 'Pinned to', 'No item, free on the chart'] : undefined,
      hint: pinnable && !s.noteOn ? 'You can also click an item on the chart to add a note to it.' : undefined });
    if (pinnable) extras.push({ key: 'ref', title: 'Reference line', seg: segOf(s.refLine, [['none', 'None'], ['average', 'Average'], ['value', 'A value']], 'refLine'),
      text: s.refLine === 'value' ? ['Value', String(s.refValue), v => ap({ refValue: Number(v) || 0 })] : undefined,
      text2: s.refLine === 'none' ? undefined : ['Label', s.refLabel, v => ap({ refLabel: v }), s.refLine === 'average' ? 'Average' : 'For example Target'] });
  }
  if (canEdit && selT && selT.kind === 'text') {
    const x = V.text(selT);
    sections.push({ key: 'textSize', title: 'Text size', seg: ([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large, bold']] as const).map(([v, l]) => [x.size === v, l, () => V.setCard(selT, { textSize: v })] as [boolean, string, () => void]),
      hint: 'Text boxes are not marked. Use one to explain what the page shows.' });
  }
  if (canEdit && selT && selKpi) {
    const ap = (p: Partial<CardLook>) => V.setCard(selT, p);
    sections.push({ key: 'category', title: 'Name', text: ['Name', selKpi.label, v => ap({ label: v }), 'Leave empty to show the field name'] });
    sections.push({ key: 'kbg', title: 'Coloured background', sw: selKpi.style === 'box', swGo: () => ap({ style: selKpi.style === 'box' ? 'plain' : 'box' }) });
    sections.push({ key: 'dec', title: 'Decimals', seg: ([[undefined, 'Auto'], [0, '0'], [1, '1'], [2, '2']] as const).map(([v, l]) => [selKpi.dec === v, l, () => ap({ dec: v })] as [boolean, string, () => void]) });
  }

  // ---- Data pane ----
  const dataEditable = canData && (!!selSpec || !!selKpi);
  const tick = (key: string, name: string) => {
    if (!dataEditable || !selT) return;
    if (selKpi) { setCardField(selT, key, name); return; }
    if (selSpec) setChartField(selT, key, name);
  };

  // ---- Toolbar ----
  const canInsert = surface === 'bad' && m.mode === 'dash';
  // Everyone can add a text box, on a dashboard or a single chart page. Text boxes are not marked.
  const canAddText = surface === 'bad' ? m.tiles.length < MAX_TILES : V.added.length < MAX_ADDED;
  const add = (what: string) => { if (!draggedRef.current) put(what); };
  const full = m.tiles.length >= MAX_TILES ? 'This page has as many visuals as it can take.' : undefined;
  const startTour = () => { markTourFound(); setHelpDot(false); setView('page'); setSel(firstSel()); setMenu(''); setTourOn(true); };
  const tourSteps: TourStep[] = [
    { target: 'page', title: m.mode === 'one' ? 'Your chart' : 'Your dashboard', text: m.mode === 'one'
      ? 'This is the chart you were sent. Click a bar or point to colour it or add a note to it.'
      : 'This is the dashboard you were sent. Click a visual to select it, drag it to move it, and drag its edges or corners to resize it. Click a number card to add a target or a trend. Click a bar or point to colour it or add a note to it.' },
    { target: 'viz', title: 'Visualizations', text: 'Change the chart type and the order of its items here.' },
    { target: 'format', title: 'Format', text: 'Title, colours, labels, legend and axis settings are here. Annotations, below it, holds the note and the reference line.' },
    { target: 'views', title: 'Views', text: 'Data shows the numbers behind the visuals. Compare puts your version beside what you were sent.' },
    { target: 'undo', title: 'Undo and redo', text: 'Take back your last change, or bring it back. Ctrl+Z works too.' },
    { target: 'next', title: 'When you are done', text: m.headline === 'off' ? 'Submit your version when it answers the brief.' : 'Go on to write the headline, then submit your version.' },
  ];

  const pageDrop = (e: React.DragEvent) => {
    const d = dragRef.current; if (!d) return; e.preventDefault(); dragRef.current = null;
    if (d.kind === 'field' && canData) {
      if (m.mode === 'dash') {
        const tbl = m.tables.find(x => x.id === d.table);
        addVisual({ id: newId('c'), kind: 'chart', w: 3, table: d.table, spec: { ...MESSY, title: `${tbl?.columns[0]?.name || 'Value'} by ${(tbl?.cat || 'category').toLowerCase()}` } });
      } else setChartField(m.one, d.table, d.name, true);
      clearDrag(); return;
    }
    clearDrag();
  };

  // With nothing selected, a visual type picked in the pane adds a new visual, as in Power BI, where
  // adding is allowed. A single chart page shows the types greyed out until its chart is selected.
  const adding = !selT && canInsert, idleOne = !selT && m.mode === 'one';
  // Fields in different units cannot be stacked: their total would mean nothing.
  const colSeries = selT && selSpec ? seriesOf(selT, selTbl, 'column') : null, noStack = !!colSeries && !canStack(selTbl, colSeries.names);
  const gallery = (
    <div className="cx-bs-k mk-k" role="group" aria-label="Visual type">
      {GALLERY.map(([key, name]) => {
        const kpiItem = key === 'card' || key === 'kpiV';
        const type = galType(key) as MakeoverSpec['type'], barCol = type === 'bar' || type === 'column', stacked = key !== type;
        // One chart has no number cards, and only a chart with two or more values can be stacked.
        if ((kpiItem && !adding) || (stacked && !kpiItem && !adding && !selSeries)) return null;
        const on = !adding && (!!selSpec && selSpec.type === type && (!barCol || !selSeries || (!!selSpec.stacked && !noStack) === stacked));
        const enabled = adding || (!!selSpec && canEdit && !(stacked && noStack));
        return (
          <button key={key} type="button" aria-pressed={on} title={name} disabled={!enabled && !on}
            onClick={() => {
              if (adding) { addVisual(kpiItem ? { id: newId('k'), kind: 'kpi', w: 2, table: firstTable, field: firstField, agg: 'sum', label: '', style: 'plain', ...(key === 'kpiV' ? { cmp: 'target' as const, cmpLabel: 'Target', trend: 'area' as const } : {}) } : { id: newId('c'), kind: 'chart', w: 3, table: firstTable, spec: { ...MESSY, title: 'New chart', stacked, type } }); return; }
              if (!enabled || !selT) return;
              V.setSpec(selT, { type, ...(barCol ? { stacked } : {}) });
            }}>
            {key === 'card' ? <Hash size={24} weight="bold" aria-hidden /> : key === 'kpiV' ? <CardsThree size={24} weight="duotone" aria-hidden /> : <ChartIcon type={selSeries && key === 'bar' ? 'cbar' : selSeries && key === 'column' ? 'ccol' : key} />}
            <span>{selSeries && key === 'bar' ? 'Bars' : selSeries && key === 'column' ? 'Columns' : name}</span>
          </button>
        );
      })}
    </div>
  );
  const galHint = !selT ? (adding ? 'Choose a type to add it to the page, or select a visual to change it.' : 'Select a visual on the page to change it.')
    : selT.kind === 'text' ? 'A text box has no data. Type in it on the page.'
          : noStack ? 'These values have different units, so they cannot be stacked into one total.' : '';
  const views: [typeof view, React.ReactNode][] = [
    ['page', <><ChartBar size={16} aria-hidden /> {m.mode === 'one' ? 'Chart' : 'Dashboard'}</>], ['data', <><Table size={16} aria-hidden /> Data</>],
    ...(surface === 'bad' ? [] : [['compare', <><Columns size={16} aria-hidden /> Compare</>] as [typeof view, React.ReactNode]]),
  ];
  const tbl = m.tables.find(t => t.id === sheet) ?? selTbl ?? m.tables[0];
  const pickItem = (t: MakeoverVisual) => (item: string) => { const e = lastClick.current; setNotePick({ id: t.id, item, x: e.x, y: e.y }); };
  const chartOf = (t: MakeoverVisual, w: number | undefined, h: number) => {
    const spec = V.spec(t), dat = dataOf(t, tableOf(m, t.table), spec.type);
    return dat.ok
      ? <Figure spec={spec} data={dat} dark={dark} width={w} height={h} multi={multiOf(m, t, spec)} onPick={spec.type === 'table' ? undefined : pickItem(t)} ring={notePick?.id === t.id ? notePick.item : undefined} />
      : <div className="mk-empty" style={{ height: h }}><b>{spec.title}</b><span>Choose a category and a value under Fields to build this visual.</span></div>;
  };

  return (
    <ChartScope dark={dark}>
      <div ref={rootRef} className="cx-bs mk-ws" data-mode={m.mode} onPointerDownCapture={e => { lastClick.current = { x: e.clientX, y: e.clientY }; }}>
        <div className="cx-bs-m">
          <div className="cx-bs-b">
            <span data-tour="views"><Seg label="View" at={view} set={setView} items={views} /></span>
            <span className="cx-bs-u" data-tour="undo">
              {surface !== 'learn' && <span className="mk-tag"><PencilSimple size={14} aria-hidden /> {V.name}</span>}
              {view === 'page' && canInsert && <>
                <button type="button" className="cx-ib cx-tx" disabled={!!full} title={full ?? 'Click to add, or drag onto the page'} onPointerDown={e => start(e, 'chart')} onClick={() => add('chart')}><Plus size={16} weight="bold" aria-hidden /> Chart</button>
                <button type="button" className="cx-ib cx-tx" disabled={!!full} title={full ?? 'Click to add, or drag onto the page'} onPointerDown={e => start(e, 'kpi')} onClick={() => add('kpi')}><Hash size={17} aria-hidden /> Number card</button>
              </>}
              {view === 'page' && m.mode === 'dash' && !narrow && <button type="button" className="cx-ib cx-tx" title="Stretch the visuals to fill the empty space on the page" onClick={() => V.setPos(fill(placed, kinds, area))}><ArrowsOut size={17} aria-hidden /> Fill page</button>}
              {view === 'page' && <button type="button" className="cx-ib cx-tx" aria-label="Add a text box" disabled={!canAddText} title={canAddText ? 'Click to add, or drag onto the page' : 'This page has as many text boxes as it can take.'} onPointerDown={e => start(e, 'text')} onClick={() => add('text')}><TextT size={17} aria-hidden /> <span className="cx-wide">Text box</span></button>}
              <button type="button" className="cx-ib" aria-label="Undo" title="Undo" disabled={!undoN} onClick={undo}><ArrowUUpLeft size={18} /></button>
              <button type="button" className="cx-ib" aria-label="Redo" title="Redo" disabled={!undone.length} onClick={redo}><ArrowUUpRight size={18} /></button>
              {onReset && <button type="button" className="cx-ib cx-tx" aria-label="Start over" onClick={onReset}><ArrowCounterClockwise size={17} aria-hidden /> <span className="cx-wide">Start over</span></button>}
              {surface === 'learn' && <button type="button" className="cx-ib mk-help" aria-label="Take the tour" title="Take the tour" onClick={startTour}><Question size={19} aria-hidden />{helpDot && <i />}</button>}
            </span>
          </div>
          {removed.length > 0 && view === 'page' && (
            <div className="mk-del"><span>Removed from the page</span>
              {removed.map(t => <button key={t.id} type="button" className="cx-ib cx-tx" onClick={() => { V.toggleRemoved(t); setSel(t.id); setMenu(''); }}><ArrowUUpLeft size={16} aria-hidden /> Put back {visualName(m, t)}</button>)}
            </div>
          )}
          {view === 'data' && tbl && (
            <div className="mk-data">
              {m.tables.length > 1 && <div className="cx-tabs">{m.tables.map(t => <button key={t.id} type="button" role="tab" aria-selected={t.id === tbl.id} onClick={() => setSheet(t.id)}>{t.name || 'Table'}</button>)}</div>}
              <div className="cx-bs-d"><Worksheet key={tbl.id} onRow={() => {}} rows={[[tbl.cat, ...tbl.columns.map(c => (c.unit && c.unit !== c.name ? `${c.name} (${c.unit})` : c.name))], ...tbl.rows.map(r => [r.label, ...r.values])]} /></div>
            </div>
          )}
          {view === 'compare' && (
            <div className="mk-cmp"><div className="cx-ch-2">
              <div><p className="cx-ch-c">{surface === 'learn' ? 'What you were sent' : 'What learners are sent'}</p><MakeoverThumbs m={m} which="bad" dark={dark} height={400} /></div>
              <div><p className="cx-ch-c">{V.name}</p><MakeoverThumbs m={m} which={surface} lv={lv} dark={dark} height={400} hideRemoved /></div>
            </div></div>
          )}
          {/* A click on empty space, on the page or around it, clears the selection. */}
          <div data-tour="page" className="mk-canvas" hidden={view !== 'page'} onClick={e => { if (!(e.target as HTMLElement).closest('[data-vid], button, textarea, input, select, label, [data-nodrag]') && !draggedRef.current) setSel(''); }}
            onDragOver={e => { if (!(accepts('field') && canData)) return; e.preventDefault(); if (over !== 'page') setOver('page'); }} onDrop={pageDrop}>
            {m.mode === 'dash' && <input className="cx-bs-t cx-bs-i mk-title" aria-label="Dashboard title" value={V.title} placeholder="Type a dashboard title" onChange={e => V.setTitle(e.target.value)} />}
            <div ref={areaRef} className="mk-area" data-stack={narrow} data-busy={!!live || !!sized} style={{ ...(m.mode === 'dash' && !narrow ? { flex: 'none', height: pageH } : {}), ...overStyle('page') }}>
              {/* One under the other on a phone, in the order they are read on the page. */}
              {(narrow ? [...visuals].sort((a, b) => rects[a.id].y - rects[b.id].y || rects[a.id].x - rects[b.id].x) : visuals).map(t => {
                const q = narrow ? { left: 0, top: 0, width: box.w, height: m.mode === 'one' ? 400 : 340 } : onPage(rects[t.id]);
                const selected = selT?.id === t.id, k = t.kind === 'kpi' ? V.card(t) : null, txt = t.kind === 'text' ? V.text(t) : null, alone = m.mode === 'one' && t.kind === 'chart';
                return (
                  <div key={t.id} className="mk-v" data-kind={t.kind} data-on={selected && !alone} data-moving={live?.what === t.id} onPointerDown={e => start(e, t.id)}
                    onClickCapture={e => { if (draggedRef.current) { e.stopPropagation(); e.preventDefault(); } }}
                    onDragOver={e => { if (!(accepts('field') && canData)) return; e.preventDefault(); e.stopPropagation(); if (over !== t.id) setOver(t.id); }}
                    onDrop={e => { if (!dragRef.current) return; e.preventDefault(); e.stopPropagation(); dropOnVisual(t); }}
                    style={{ ...(narrow ? (t.kind === 'chart' ? { height: q.height } : {}) : q), ...overStyle(t.id) }}>
                    {txt && selected
                      ? <textarea data-vid={t.id} aria-label="Text box" autoFocus value={txt.words} placeholder="Type your text" maxLength={TEXT_MAX} onChange={e => V.setCard(t, { label: e.target.value })} style={textStyle(txt.size, T.head)} />
                      : <div data-vid={t.id} role="button" tabIndex={0} aria-label={`Select ${visualName(m, t)}`} onClick={() => pick(t.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) pick(t.id); }}
                          style={txt ? { padding: '6px 8px', overflow: 'hidden', ...textStyle(txt.size, txt.words ? T.head : T.faint) } : k ? {} : { padding: alone ? 0 : 12 }}>
                          {k ? <KpiCard k={k} trend={trendOf(m, t, k)} canTrend={trendTables(m, t, k.row).length > 0} edit={selected && canEdit ? p => V.setCard(t, p) : undefined} start={c => startCompare(t, tableOf(m, t.table), c, k)} onAsk={() => setTimeout(() => (askRef.current?.querySelector('input') ?? askRef.current?.querySelector('select'))?.focus(), 60)} />
                            : txt ? txt.words || 'Empty text box' : chartOf(t, q.width - (alone ? 0 : 24), q.height - (alone ? 0 : 24))}
                        </div>}
                    {selected && !alone && (
                      <span className="mk-tools">
                        {!narrow && visuals.length > 1 && <span title="Drag to move this visual"><DotsSixVertical size={18} weight="bold" aria-hidden /></span>}
                        {(txt || surface !== 'bad' || m.tiles.length > 1) && <button type="button" data-nodrag aria-label={`Remove ${visualName(m, t)}`} title={surface === 'bad' || txt ? 'Delete' : 'Remove from the page'} onClick={removeSel}><Trash size={17} /></button>}
                      </span>
                    )}
                    {selected && m.mode === 'dash' && !narrow && !live && EDGES.map(d => (
                      <button key={d} type="button" className="mk-hd" data-d={d} data-nodrag tabIndex={d === 'se' ? 0 : -1} aria-hidden={d !== 'se'} aria-label={d === 'se' ? 'Resize this visual. Drag an edge or corner, or use the arrow keys.' : undefined}
                        onPointerDown={e => startSize(e, t.id, d)}
                        onKeyDown={e => {
                          const by = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, number[]>)[e.key];
                          if (by && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); keepSize(sizedBy({ id: t.id, dir: 'se', from: placed, h: area.h }, by[0], by[1])); }
                        }}><i /></button>
                    ))}
                    {sized?.id === t.id && <span className="mk-size">{Math.round(rects[t.id].w)} x {Math.round(rects[t.id].h)}</span>}
                  </div>
                );
              })}
              {!narrow && m.mode === 'dash' && (
                <div role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Change the height of the page. Drag, or use the up and down arrow keys." title="Drag to change the height of the page" className="mk-gut" data-nodrag data-on={sized?.id === 'page'}
                  onPointerDown={e => startSize(e, 'page', 's')}
                  onKeyDown={e => {
                    const by = e.key === 'ArrowDown' ? 24 : e.key === 'ArrowUp' ? -24 : 0;
                    if (by) { e.preventDefault(); e.stopPropagation(); keepSize(sizedBy({ id: 'page', dir: 's', from: placed, h: area.h }, 0, by)); }
                  }}><i /></div>
              )}
              {(['x', 'y'] as const).flatMap(a => (sized?.guides ?? (live?.to && 'free' in live.to ? live.to.guides : NO_GUIDES))[a].map(v => <span key={`${a}${v}`} className="mk-gl" data-a={a} aria-hidden style={a === 'x' ? { left: v / sx } : { top: v / sy }} />))}
              {live?.to && <div className="mk-zone" style={live.to.zone}>{'side' in live.to && <span>{live.to.side === 'swap' ? 'Swap places' : `Place ${({ left: 'on the left', right: 'on the right', top: 'above', bottom: 'below' })[live.to.side]}`}</span>}</div>}
              {!visuals.length && <p className="mk-empty">Add a visual to start this page.</p>}
            </div>
            {live && <div className="mk-ghost" style={{ left: live.x + 14, top: live.y + 14 }}>{NEW[live.what] ?? visualName(m, findVisual(live.what)!)}</div>}
          </div>
        </div>

        <aside className="cx-bs-v" aria-label="Chart tools"><div>
          <div data-tour="viz"><Fold name={selKpi ? 'Number card' : 'Visualizations'}>
            {selKpi && selT ? <CardTools key={selT.id} t={selT} tbl={selTbl} k={selKpi} set={p => V.setCard(selT, p)} tables={trendTables(m, selT, selKpi.row)} askRef={askRef} /> : gallery}
            {galHint && <p className="mk-h">{galHint}</p>}
            {selSpec && canEdit && selSpec.type !== 'treemap' && (
              <div className="cx-eg"><p className="cx-eg-t">Order</p><Seg label="Order" at={selSpec.sort} set={v => V.setSpec(selT!, { sort: v })} items={[['data', 'As in data'], ['desc', 'Largest'], ['asc', 'Smallest']]} /></div>
            )}
            {(selSpec || selKpi) && canEdit && (
              <div className="cx-eg"><p className="cx-eg-t">Fields</p>
                {dataEditable && selT && <>
                  {m.tables.length > 1 && <select className="mk-sel" aria-label="Table" value={selTbl?.id} onChange={e => { const t = m.tables.find(x => x.id === e.target.value); if (t) setM?.(x => upTile(x, selT.id, v => ({ ...v, table: t.id, cols: undefined, field: '' }))); }}>{m.tables.map(t => <option key={t.id} value={t.id}>{t.name || 'Table'}</option>)}</select>}
                  {/* A field can be ticked, or dragged onto any visual. */}
                  <div className="mk-fl">{selTbl && [[selTbl.cat, false] as const, ...selTbl.columns.map(c => [c.name, true] as const)].map(([name, isNum]) => {
                    const on = selKpi ? selT.field === name : selCols.includes(name);
                    return (
                      <button key={name} type="button" role="checkbox" aria-checked={on} draggable onClick={() => tick(selTbl.id, name)}
                        onDragStart={e => { dragRef.current = { kind: 'field', table: selTbl.id, name }; try { e.dataTransfer.setData('text/plain', name); e.dataTransfer.effectAllowed = 'copy'; } catch { /* older browsers */ } setDragKind('field'); setMenu(''); }}
                        onDragEnd={() => { dragRef.current = null; clearDrag(); }}>
                        <i>{on && <Check size={12} weight="bold" />}</i><span>{name}</span>{isNum ? <Hash size={14} aria-hidden /> : <TextAa size={15} aria-hidden />}
                      </button>
                    );
                  })}</div>
                </>}
                {!dataEditable && <dl className="mk-wl">{wellDefs.map(([label, f], i) => { const v = Array.isArray(f) ? f.join(', ') : f; return v ? <div key={i}><dt>{label}</dt><dd>{v}</dd></div> : null; })}</dl>}
              </div>
            )}
          </Fold></div>
          {sections.length > 0 && <div data-tour="format"><Fold name="Format" kind="format"><FormatSections sections={sections} dark={dark} /></Fold></div>}
          {extras.length > 0 && <Fold name="Annotations" kind="format" start={false}><FormatSections sections={extras} dark={dark} /></Fold>}
        </div></aside>

        {notePick && (() => {
          const t = visuals.find(x => x.id === notePick.id), sp = t?.kind === 'chart' ? V.spec(t) : null;
          if (!t || !sp) return null;
          // With series an item keeps its series colours, so the box offers only the note.
          const item = notePick.item, fill = sp.fills?.[item], pinnable = REF_TYPES.includes(sp.type), series = !!multiOf(m, t, sp);
          const mine = sp.noteOn === item, elsewhere = !mine && sp.note.trim() ? sp.noteOn : null;
          const setFill = (v: string) => { const fills = { ...(sp.fills || {}) }; if (fill === v) delete fills[item]; else fills[item] = v; V.setSpec(t, { fills }); };
          return (
            <div ref={noteRef} className="cx-bs-tool mk-tool" role="dialog" aria-label={item} onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && e.target instanceof HTMLInputElement)) { e.stopPropagation(); setNotePick(null); } }}
              style={{ left: Math.max(8, Math.min(notePick.x + 14, window.innerWidth - 326)), top: Math.max(8, Math.min(notePick.y + 14, window.innerHeight - 230)) }}>
              <div className="cx-bs-r"><b>{item}</b><button type="button" className="cx-bs-x" aria-label="Close" onClick={() => setNotePick(null)}><X size={14} weight="bold" /></button></div>
              {!series && <div className="cx-bs-r"><Colours label={`Colour of ${item}`} at={fill} set={setFill} dark={dark} grey /></div>}
              {pinnable && <>
                <input aria-label={`Note on ${item}`} value={mine ? sp.note : ''} placeholder="Type a short note" maxLength={140} onChange={e => V.setSpec(t, { note: e.target.value, noteOn: item })} />
                {elsewhere !== null && <p className="mk-h">{elsewhere ? `A chart has one note. Typing here moves it from ${elsewhere}.` : 'A chart has one note. Typing here pins it to this item.'}</p>}
                {mine && sp.note.trim() && <div className="cx-bs-r"><button type="button" className="cx-ib cx-tx" onClick={() => V.setSpec(t, { note: '', noteOn: '' })}>Remove note</button></div>}
              </>}
            </div>
          );
        })()}
        {tourOn && <Tour steps={tourSteps} onClose={() => { setTourOn(false); setHelpDot(!tourFound()); }} T={T} accent={accent} />}
      </div>
    </ChartScope>
  );
}
