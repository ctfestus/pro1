'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { CaretDown, SortDescending } from '@phosphor-icons/react';
import {
  AGG_L, FILLS, FMT_L, MAX_ADDED, MESSY, NO_AXIS, TEXT_MAX, REF_TYPES, SHOW, TINTS, baseCard, isCustomColour, canStack, cardWith, colsOf, dataOf, seriesOf, MAX_SERIES, SERIES_TYPES, goodSpec, learnSpec, tableOf, visualName,
  type CardAgg, type CardLook, type CardView, type ChartMakeover, type LearnerVersion, type MakeoverSpec, type MakeoverVisual, type Rect,
} from '@/lib/chart-makeover';
import {
  HEAD_ROOM, PAGE_H, PAGE_PAD, PAGE_W, SNAP, TITLE_H, areaOf, pageOf, clampRect, colsW, flowLayout, freeSpot, minSize, snapMove, type Guides,
} from '@/lib/makeover-layout';
import { GalleryIcon, PaneTabIcon, ToolIcon } from './GalleryIcon';
import { MakeoverChart } from './MakeoverChart';
import { Tour, markTourFound, tourFound, tourSeen, type TourStep } from './Tour';
import { CardFace, PBFONT, Tick, btn, cardBox, makeoverTheme, workspaceTheme, type MakeoverTheme } from './shared';

// The chart makeover workspace, after a BI tool's report view in our own palette: a toolbar, the
// page of visuals, and the Visualizations pane (Build and Format tabs) and the Data pane. The instructor uses it
// for the bad and the good version, the learner for their own; each is a "version" below.

export type Surface = 'bad' | 'good' | 'learn';
type SetM = (f: (m: ChartMakeover) => ChartMakeover) => void;
type SetL = (f: (l: LearnerVersion) => LearnerVersion) => void;

interface Version {
  name: string;
  canLayout: boolean;
  ids: () => string[];
  size: (t: MakeoverVisual) => { w: number; h: number };
  spec: (t: MakeoverVisual) => MakeoverSpec;
  card: (t: MakeoverVisual) => CardView;
  removed: (t: MakeoverVisual) => boolean;
  setSpec: (t: MakeoverVisual, p: Partial<MakeoverSpec>) => void;
  setCard: (t: MakeoverVisual, p: Partial<CardLook>) => void;
  toggleRemoved: (t: MakeoverVisual) => void;
  setIds: (ids: string[]) => void;
  /** Where this version put a visual on the page; unset, the old grid places it (rectsOf). */
  pos: (t: MakeoverVisual) => Rect | undefined;
  setPos: (rects: Record<string, Rect>) => void;
  canMove: (t: MakeoverVisual) => boolean;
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
  fontFamily: 'Arial, sans-serif', fontSize: TEXT_PX[size] * scale, lineHeight: 1.35, fontWeight: size === 'large' ? 700 : 400, color, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
});
/** A colour swatch, the same in the Format pane and on a clicked item: a small square, ringed in blue when picked. */
const swatchBtn = (bg: string, on: boolean, surface: string): React.CSSProperties => ({
  width: 24, height: 24, padding: 0, borderRadius: 6, border: 0, cursor: 'pointer', background: bg, boxShadow: on ? `0 0 0 2px ${surface}, 0 0 0 4px #3E93FF` : 'none',
});
/** The last swatch in a colour row: any colour, from the system colour picker. Shows the colour once one is picked. */
function CustomSwatch({ value, onPick, surface, label }: { value: string; onPick: (v: string) => void; surface: string; label: string }) {
  const on = isCustomColour(value);
  return (
    <label title="Custom colour" style={{ ...swatchBtn(on ? value : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)', on, surface), position: 'relative', display: 'inline-block' }}>
      <input type="color" aria-label={label} value={on ? value : '#7c3aed'} onChange={e => { const v = e.target.value; onPick(TINTS.find(([t]) => t.toLowerCase() === v.toLowerCase())?.[0] ?? v); }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 0, padding: 0, cursor: 'pointer' }} />
    </label>
  );
}
const upTile = (m: ChartMakeover, id: string, f: (t: MakeoverVisual) => MakeoverVisual): ChartMakeover =>
  (m.mode === 'one' && id === m.one.id ? { ...m, one: f(m.one) } : { ...m, tiles: m.tiles.map(t => (t.id === id ? f(t) : t)) });

/** The bad, good or learner version of a task, as something the workspace can draw and change. */
export function versionOf(m: ChartMakeover, which: Surface, lv?: LearnerVersion, setM?: SetM, setLv?: SetL): Version {
  const tileIds = () => m.tiles.map(t => t.id);
  const base = (t: MakeoverVisual) => baseCard(t, tableOf(m, t.table));
  // A single chart fills its page, under any text boxes, so only those move; a dashboard visual is sized in grid columns.
  const fixed = (t: MakeoverVisual) => m.mode === 'one' && t.kind === 'chart';
  const sizeOf = (t: MakeoverVisual) => (m.mode === 'one' ? { w: t.w || 4, h: t.h || ONE_H } : badSize(t));
  if (which === 'bad') return {
    name: 'Bad version', canLayout: true, ids: tileIds, size: sizeOf, spec: t => t.spec || MESSY, card: base, text: t => textOf(t), removed: () => false,
    setSpec: (t, p) => setM?.(x => upTile(x, t.id, v => ({ ...v, spec: { ...(v.spec || MESSY), ...p } }))),
    setCard: (t, p) => setM?.(x => upTile(x, t.id, v => ({ ...v, ...p }))),
    toggleRemoved: noop,
    setIds: ids => setM?.(x => ({ ...x, tiles: ids.map(id => x.tiles.find(t => t.id === id)).filter((t): t is MakeoverVisual => !!t) })),
    pos: t => (fixed(t) ? undefined : t.pos), canMove: t => !fixed(t),
    setPos: r => setM?.(x => ({ ...x, one: r[x.one.id] ? { ...x.one, pos: r[x.one.id] } : x.one, tiles: x.tiles.map(t => (r[t.id] ? { ...t, pos: r[t.id] } : t)) })),
    title: m.dashTitle, setTitle: s => setM?.(x => ({ ...x, dashTitle: s })),
    added: [], addText: t => setM?.(x => ({ ...x, tiles: [...x.tiles, t] })), dropAdded: noop,
  };
  const goodAdded = m.good.added || [];
  if (which === 'good') return {
    name: 'Good version', canLayout: false, ids: () => [...tileIds(), ...goodAdded.map(t => t.id)], size: sizeOf, spec: t => goodSpec(m, t), card: t => cardWith(base(t), m.good.cards[t.id]), text: t => textOf(t, m.good.cards[t.id]), removed: t => !!m.good.removed[t.id],
    setSpec: (t, p) => setM?.(x => ({ ...x, good: { ...x.good, specs: { ...x.good.specs, [t.id]: { ...goodSpec(x, t), ...p } } } })),
    setCard: (t, p) => setM?.(x => ({ ...x, good: { ...x.good, cards: { ...x.good.cards, [t.id]: { ...(x.good.cards[t.id] || {}), ...p } } } })),
    toggleRemoved: t => setM?.(x => ({ ...x, good: { ...x.good, removed: { ...x.good.removed, [t.id]: !x.good.removed[t.id] } } })),
    setIds: noop,
    // The good version keeps the bad version's layout; only the text boxes added to it move.
    pos: t => (fixed(t) ? undefined : t.pos), canMove: t => goodAdded.some(a => a.id === t.id),
    setPos: r => setM?.(x => ({ ...x, good: { ...x.good, added: (x.good.added || []).map(t => (r[t.id] ? { ...t, pos: r[t.id] } : t)) } })),
    title: m.good.title ?? m.dashTitle, setTitle: s => setM?.(x => ({ ...x, good: { ...x.good, title: s } })),
    added: goodAdded, addText: t => setM?.(x => ({ ...x, good: { ...x.good, added: [...(x.good.added || []), t] } })),
    dropAdded: id => setM?.(x => ({ ...x, good: { ...x.good, added: (x.good.added || []).filter(t => t.id !== id) } })),
  };
  const l = lv || { specs: {}, cards: {}, removed: {}, order: null, sizes: {} };
  return {
    name: 'Your version', canLayout: true,
    ids: () => { const all = [...tileIds(), ...(l.added || []).map(t => t.id)], o = (l.order || []).filter(id => all.includes(id)); return [...o, ...all.filter(id => !o.includes(id))]; },
    size: t => ({ ...sizeOf(t), ...(l.sizes[t.id] || {}) }),
    spec: t => learnSpec(l, t), card: t => cardWith(base(t), l.cards[t.id]), text: t => textOf(t, l.cards[t.id]), removed: t => !!l.removed[t.id],
    setSpec: (t, p) => setLv?.(x => ({ ...x, specs: { ...x.specs, [t.id]: { ...learnSpec(x, t), ...p } } })),
    setCard: (t, p) => setLv?.(x => ({ ...x, cards: { ...x.cards, [t.id]: { ...(x.cards[t.id] || {}), ...p } } })),
    toggleRemoved: t => setLv?.(x => ({ ...x, removed: { ...x.removed, [t.id]: !x.removed[t.id] } })),
    setIds: ids => setLv?.(x => ({ ...x, order: ids })),
    pos: t => (fixed(t) ? undefined : l.pos?.[t.id] ?? t.pos), canMove: t => !fixed(t),
    setPos: r => setLv?.(x => ({ ...x, pos: { ...(x.pos || {}), ...r } })),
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

/** Where each visual of a version sits: its own position, or where the old grid put it. */
function rectsOf(m: ChartMakeover, ver: Version, list: MakeoverVisual[]): Record<string, Rect> {
  const flow = flowLayout(list.map(t => ({ id: t.id, kind: t.kind, cols: ver.size(t).w, h: ver.size(t).h, textSize: t.kind === 'text' ? ver.text(t).size : undefined })), m.mode, areaOf(m.mode));
  return Object.fromEntries(list.map(t => [t.id, ver.pos(t) ?? flow[t.id]]));
}

/** The chart drawn inside a chart visual's box (10px padding and a 1px border on each side). */
const chartW = (r: Rect) => Math.max(120, r.w - 24), chartH = (r: Rect) => Math.max(80, r.h - 22);

/** One visual, not interactive, at its place on the page. */
function StaticVisual({ m, ver, t, r, dark, T }: { m: ChartMakeover; ver: Version; t: MakeoverVisual; r: Rect; dark: boolean; T: MakeoverTheme }) {
  const rm = ver.removed(t), box: React.CSSProperties = { position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h };
  if (t.kind === 'kpi') return <div style={box}><div style={{ ...cardBox(ver.card(t), T, dark, false, rm), cursor: 'default' }}><CardFace k={ver.card(t)} T={T} dark={dark} /></div></div>;
  if (t.kind === 'text') { const x = ver.text(t); return <div style={{ ...box, boxSizing: 'border-box', padding: '6px 8px', overflow: 'hidden', opacity: rm ? 0.35 : 1, ...textStyle(x.size, T.head) }}>{x.words}</div>; }
  const spec = ver.spec(t), dat = dataOf(t, tableOf(m, t.table), spec.type);
  return (
    <div style={box}>
      <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, background: T.card, overflow: 'hidden', opacity: rm ? 0.35 : 1 }}>
        {dat.ok && <MakeoverChart spec={spec} data={dat} dark={dark} width={chartW(r)} height={chartH(r)} multi={multiOf(m, t, spec)} />}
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
  const s = w / PAGE_W, rects = rectsOf(m, ver, listOf(m, ver)), area = areaOf('dash');
  return (
    <div ref={ref} style={{ width: '100%', height: Math.round(PAGE_H * s), overflow: 'hidden' }}>
      <div style={{ width: PAGE_W, height: PAGE_H, boxSizing: 'border-box', padding: PAGE_PAD, transform: `scale(${s})`, transformOrigin: '0 0' }}>
        <div style={{ height: TITLE_H - 10, marginBottom: 10, display: 'flex', alignItems: 'center', padding: '0 10px', fontFamily: 'Arial, sans-serif', fontSize: 20, fontWeight: 700, color: T.head }}>{ver.title}</div>
        <div style={{ position: 'relative', width: area.w, height: area.h }}>
          {list.map(t => rects[t.id] && <StaticVisual key={t.id} m={m} ver={ver} t={t} r={rects[t.id]} dark={dark} T={T} />)}
        </div>
      </div>
    </div>
  );
}

/** A small copy of a version, for the before and after and for "What learners were sent". */
export function MakeoverThumbs({ m, which, lv, dark, hideRemoved }: { m: ChartMakeover; which: Surface; lv?: LearnerVersion; dark: boolean; hideRemoved?: boolean }) {
  const T = makeoverTheme(dark), ver = versionOf(m, which, lv);
  const list = listOf(m, ver).filter(t => !(hideRemoved && ver.removed(t)));
  if (m.mode === 'one') {
    const t = m.one, spec = ver.spec(t), dat = dataOf(t, tableOf(m, t.table), spec.type);
    const texts = list.filter(x => x.kind === 'text').map(x => ({ id: x.id, ...ver.text(x) })).filter(x => x.words.trim());
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 320, maxWidth: '100%' }}>
        {texts.map(x => <div key={x.id} style={textStyle(x.size, T.head, 0.8)}>{x.words}</div>)}
        {dat.ok && <MakeoverChart spec={spec} data={dat} dark={dark} width={320} height={220} multi={multiOf(m, t, spec)} />}
      </div>
    );
  }
  return <PageThumb m={m} ver={ver} list={list} dark={dark} T={T} />;
}

// The menu tabs of the report window. Home and Insert carry the few commands learners need; the
// rest are names only, so the window reads like the real tool without features we do not offer.
const MENU_TABS = ['File', 'Home', 'Insert', 'Modeling', 'View', 'Help'] as const;
// The report page is a fixed 16:9 page, as in the real tool, scaled to fit the canvas (lib/makeover-layout).
// A single chart's default height, before it is placed on the page.
const ONE_H = 460;
// The eight resize handles of a selected visual: which edges each one moves, and where it sits.
const HANDLES: [string, React.CSSProperties][] = [
  ['nw', { left: -12, top: -12, cursor: 'nwse-resize' }], ['n', { left: 'calc(50% - 12px)', top: -12, cursor: 'ns-resize' }],
  ['ne', { right: -12, top: -12, cursor: 'nesw-resize' }], ['e', { right: -12, top: 'calc(50% - 12px)', cursor: 'ew-resize' }],
  ['se', { right: -12, bottom: -12, cursor: 'nwse-resize' }], ['s', { left: 'calc(50% - 12px)', bottom: -12, cursor: 'ns-resize' }],
  ['sw', { left: -12, bottom: -12, cursor: 'nesw-resize' }], ['w', { left: -12, top: 'calc(50% - 12px)', cursor: 'ew-resize' }],
];

/** The sort orders, as the Sort button names them. */
const SORTS = [['desc', 'Largest first'], ['asc', 'Smallest first'], ['data', 'As in the data']] as const;

const GALLERY: [string, string][] = [['sbar', 'Stacked bar chart'], ['scol', 'Stacked column chart'], ['bar', 'Clustered bar chart'], ['column', 'Clustered column chart'], ['line', 'Line chart'], ['area', 'Area chart'], ['waterfall', 'Waterfall chart'],
  ['funnel', 'Funnel'], ['scatter', 'Scatter chart'], ['pie', 'Pie chart'], ['donut', 'Donut chart'], ['treemap', 'Treemap'], ['table', 'Table'], ['card', 'Card'], ['kpiV', 'KPI']];

/** Two or more number fields on a column, bar, line or area chart, drawn as series. */
const multiOf = (m: ChartMakeover, t: MakeoverVisual, spec: MakeoverSpec) => {
  const tbl = tableOf(m, t.table), sr = seriesOf(t, tbl, spec.type);
  return sr ? { ...sr, stacked: spec.stacked && canStack(tbl, sr.names) } : undefined;
};
/** The gallery's stacked items draw the bar or column type, stacked. */
const galType = (key: string) => (key === 'sbar' ? 'bar' : key === 'scol' ? 'column' : key);

interface Section {
  key: string; title: string;
  sw?: boolean; swGo?: () => void;
  text?: [string, string, (v: string) => void, string?];
  seg?: [boolean, string, () => void][];
  /** A second text field, under the choices. */
  text2?: [string, string, (v: string) => void, string?];
  /** A dropdown: value, setter, items, its label and the empty choice's wording. */
  select?: [string, (v: string) => void, string[], string?, string?];
  /** A row of colour swatches: the chosen value and its setter. */
  swatch?: [string, (v: string) => void];
  /** A row of swatches, Grey included, for each series: its name, its colour (undefined: the default) and the setter. */
  rows?: [string, string | undefined, (v: string) => void][];
  /** A line of help under the fields. */
  hint?: string;
}

export function Workspace({ m, surface, dark, accent, setM: rawSetM, lv, setLv: rawSetLv }: {
  m: ChartMakeover; surface: Surface; dark: boolean; setM?: SetM; lv?: LearnerVersion; setLv?: SetL;
  /** The virtual experience's accent, for the tour's buttons. */
  accent?: string;
}) {
  const T = makeoverTheme(dark), P = workspaceTheme(dark);

  // Undo: every change made here first records the version as it was. Changes in quick
  // succession (typing, a resize drag) are one step. Undo puts back only what this surface edits.
  const [hist, setHist] = useState<{ m: ChartMakeover; lv?: LearnerVersion; at: number }[]>([]);
  const record = () => {
    const now = nowMs();
    setHist(h => {
      const last = h[h.length - 1];
      if (last && now - last.at < 700) return [...h.slice(0, -1), { ...last, at: now }];
      return [...h.slice(-49), { m, lv, at: now }];
    });
  };
  const setM: SetM | undefined = rawSetM && (f => { record(); rawSetM(f); });
  const setLv: SetL | undefined = rawSetLv && (f => { record(); rawSetLv(f); });
  const undoN = hist.length;
  const undo = () => {
    const prev = hist[hist.length - 1];
    if (!prev) return;
    setHist(h => h.slice(0, -1).map((x, i, all) => (i === all.length - 1 ? { ...x, at: 0 } : x)));
    if (surface === 'learn') { if (prev.lv) rawSetLv?.(() => prev.lv as LearnerVersion); }
    else if (surface === 'good') rawSetM?.(x => ({ ...x, good: prev.m.good }));
    else rawSetM?.(x => ({ ...x, mode: prev.m.mode, one: prev.m.one, tiles: prev.m.tiles, dashTitle: prev.m.dashTitle }));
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
  const [tab, setTab] = useState<'build' | 'format'>('build');
  // Learners see the tour the first time they open the window; Help brings it back.
  const [tourOn, setTourOn] = useState(() => surface === 'learn' && !tourSeen());
  // Learners open on Help, so Take the tour is in plain sight; on Home while the tour runs, since it
  // walks through the Home buttons.
  const [ribbon, setRibbon] = useState<(typeof MENU_TABS)[number]>(surface === 'learn' && !tourOn ? 'Help' : 'Home');
  const [ribbonOpen, setRibbonOpen] = useState(true);
  const [helpDot, setHelpDot] = useState(() => surface === 'learn' && !tourFound());
  const [fmtOpen, setFmtOpen] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState('');
  const [showRef, setShowRef] = useState(false);
  // On a smaller screen the Data pane starts collapsed, leaving the page room to be read (not while the tour shows it).
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => ({ data: !tourOn && typeof window !== 'undefined' && window.innerWidth < 1366 }));
  const [drag, setDragKind] = useState('');
  const [over, setOver] = useState('');
  const [resizing, setResizing] = useState('');
  const [dataQ, setDataQ] = useState('');
  const [tblOpen, setTblOpen] = useState<Record<string, boolean>>({});
  const dragRef = useRef<{ kind: 'field'; table: string; name: string } | null>(null);
  // A visual being moved (dir '') or resized (dir: the edges a handle moves), and where it is now.
  const moveRef = useRef<{ id: string; kind: MakeoverVisual['kind']; x: number; y: number; start: Rect; dir: string; moved: boolean } | null>(null);
  const [live, setLive] = useState<{ id: string; rect: Rect; guides: Guides } | null>(null);
  const liveRef = useRef(live);
  const draggedRef = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasBox, setCanvasBox] = useState({ w: 900, h: 560 });
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setCanvasBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fit the page to the canvas, but never so small that the chart cannot be read: below that the canvas scrolls.
  const page = pageOf(m.mode), scale = Math.max(0.7, Math.min(1.25, canvasBox.w / page.w, canvasBox.h / page.h));
  const area = areaOf(m.mode);
  const areaRef = useRef<HTMLDivElement>(null);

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
      return { ...cur, table: key, field: off ? '' : name, ...(off || cur.field !== name || cur.table !== key ? { label: '' } : {}), agg: (num ? (wasNum ? cur.agg || 'sum' : 'sum') : 'count') as CardAgg };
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
  // Overlapping visuals draw in list order: the front is the end of the list.
  const toEdge = (id: string, front: boolean) => { const rest = V.ids().filter(x => x !== id); V.setIds(front ? [...rest, id] : [id, ...rest]); setMenu(''); };
  const accepts = (kind: string) => !!dragRef.current && dragRef.current.kind === kind;
  const overStyle = (id: string): React.CSSProperties => (drag && over === id ? { outline: `2px dashed ${dark ? '#F2C811' : '#C9A300'}`, outlineOffset: 3 } : {});
  const dropOnVisual = (t: MakeoverVisual) => {
    const d = dragRef.current; dragRef.current = null;
    if (d && d.kind === 'field' && canData && t.kind === 'chart') { setChartField(t, d.table, d.name, true); return; }
    if (d && d.kind === 'field' && canData && t.kind === 'kpi') { setCardField(t, d.table, d.name, true); return; }
    clearDrag();
  };

  const allVisuals = listOf(m, V), visuals = allVisuals.filter(t => !(surface === 'good' && V.removed(t)));
  const rects = rectsOf(m, V, allVisuals);
  // A change of place is saved for every visual this version can move, so the ones never moved stay
  // where the old grid put them instead of moving round the changed one.
  const placeAll = (extra: Record<string, Rect> = {}) => V.setPos({ ...Object.fromEntries(allVisuals.filter(t => V.canMove(t)).map(t => [t.id, rects[t.id]])), ...extra });
  // The window's pointer handlers read the latest of these.
  const commitRef = useRef(placeAll);
  const layoutRef = useRef({ scale, area, rects });
  useEffect(() => { liveRef.current = live; commitRef.current = placeAll; layoutRef.current = { scale, area, rects }; });
  // Moving and resizing, as in Power BI: a press on a visual that then moves more than a few pixels
  // drags it; a handle resizes it. A press that does not move is a click and selects as before.
  const startMove = (e: React.PointerEvent, t: MakeoverVisual, dir = '') => {
    if (e.button !== 0 || !V.canMove(t) || !rects[t.id]) return;
    if (!dir && (e.target as HTMLElement).closest('textarea, input, [data-nodrag]')) return;
    if (dir) { e.preventDefault(); e.stopPropagation(); }
    moveRef.current = { id: t.id, kind: t.kind, x: e.clientX, y: e.clientY, start: rects[t.id], dir, moved: false };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = moveRef.current;
      if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4)) return;
      const { scale: sc, area: ar, rects: rs } = layoutRef.current;
      const dx = (e.clientX - d.x) / sc, dy = (e.clientY - d.y) / sc;
      // Kept in the ref at once too, so a release right after the last move commits that move.
      const show = (next: { id: string; rect: Rect; guides: Guides }) => { liveRef.current = next; setLive(next); };
      if (!d.moved) { d.moved = true; setSel(d.id); setMenu(''); if (d.dir) setResizing(d.id); }
      if (!d.dir) {
        const keep = { w: d.start.w, h: d.start.h };
        const others = Object.entries(rs).filter(([id]) => id !== d.id).map(([, r]) => r);
        const snapped = snapMove(clampRect({ ...d.start, x: d.start.x + dx, y: d.start.y + dy }, ar, keep), others, ar);
        show({ id: d.id, rect: clampRect(snapped.rect, ar, keep), guides: snapped.guides });
        return;
      }
      const min = minSize(d.kind), snap = (v: number) => Math.round(v / SNAP) * SNAP;
      let { x, y, w, h } = d.start;
      if (d.dir.includes('e')) w = snap(w + dx);
      if (d.dir.includes('s')) h = snap(h + dy);
      if (d.dir.includes('w')) { const nx = Math.min(snap(x + dx), x + w - min.w); w = x + w - nx; x = nx; }
      if (d.dir.includes('n')) { const ny = Math.min(snap(y + dy), y + h - min.h); h = y + h - ny; y = ny; }
      show({ id: d.id, rect: clampRect({ x, y, w, h }, ar, min), guides: { x: [], y: [] } });
    };
    const up = () => {
      const d = moveRef.current, l = liveRef.current;
      moveRef.current = null;
      if (!d) return;
      if (d.moved && l && l.id === d.id) {
        commitRef.current({ [d.id]: l.rect });
        // The click that ends a drag must not also pick a bar or open a menu.
        draggedRef.current = true;
        setTimeout(() => { draggedRef.current = false; }, 0);
      }
      liveRef.current = null;
      setLive(null); setResizing('');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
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
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (!typing) { e.preventDefault(); undo(); }
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || !el || !rootRef.current?.contains(el)) return;
      if (e.key === 'Escape') { e.preventDefault(); if (menu) setMenu(''); else setSel(''); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSel(); return; }
      // Shift and an arrow key nudge the selected visual, a snap step at a time.
      const nudge = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
      if (e.shiftKey && nudge && selT && V.canMove(selT) && rects[selT.id]) {
        e.preventDefault();
        const r = rects[selT.id];
        placeAll({ [selT.id]: clampRect({ ...r, x: r.x + nudge[0] * SNAP, y: r.y + nudge[1] * SNAP }, area, { w: r.w, h: r.h }) });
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
    : selKpi && selT ? [['Fields', selT.field ? `${AGG_L[selT.field && isNumField(selT.table, selT.field) ? selT.agg || 'sum' : 'count']} of ${selT.field}` : '']] : [];
  // Every Format section starts closed, as in Power BI.
  const isOpen = (k: string) => !!fmtOpen[k];
  const sections: Section[] = [];
  if (canEdit && selT && V.canMove(selT) && rects[selT.id]) {
    const r = rects[selT.id];
    sections.push({ key: 'size', title: 'Width on the page', seg: ([[2, 'Third'], [3, 'Half'], [4, 'Two thirds'], [6, 'Full']] as [number, string][]).map(([n, l]) => [Math.abs(r.w - colsW(n, area)) <= 2, l, () => placeAll({ [selT.id]: clampRect({ ...r, w: colsW(n, area) }, area, minSize(selT.kind)) })]),
      hint: 'Drag a visual to move it, or drag its handles to resize it. Shift and the arrow keys nudge it.' });
  }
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
      const seg = k === 'legend' && !round ? segOf(s.legendPos, [['top', 'Top'], ['bottom', 'Bottom']], 'legendPos')
        : k === 'labels' && barLike ? segOf(s.labelPos, [['outside', 'Outside the bars'], ['inside', 'Inside the bars']], 'labelPos')
        : k === 'labels' && (s.type === 'pie' || s.type === 'donut') ? segOf(s.pieLabel, [['pct', 'Percent'], ['catPct', 'Category and percent'], ['catVal', 'Category and value']], 'pieLabel') : undefined;
      sections.push({ key: k, title: l, sw: !!s[k], swGo: () => ap({ [k]: !s[k] }), seg });
    });
    sections.push({ key: 'fmt', title: 'Number format', seg: segOf(s.fmt, Object.entries(FMT_L) as [MakeoverSpec['fmt'], string][], 'fmt') });
    sections.push({ key: 'fontSize', title: 'Text size', seg: segOf(s.fontSize, [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], 'fontSize') });
    if (lineLike) sections.push({ key: 'lineW', title: 'Line width', seg: segOf(s.lineW, [['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']], 'lineW') });
    const pinnable = REF_TYPES.includes(s.type);
    sections.push({ key: 'note', title: 'Annotation', text: ['Note text', s.note, v => ap({ note: v }), 'Up 12% on Q2'],
      select: pinnable ? [s.noteOn, v => ap({ noteOn: v }), (selTbl?.rows || []).map(r => r.label), 'Pinned to', 'No item, free on the chart'] : undefined,
      hint: pinnable && !s.noteOn ? 'You can also click an item on the chart to pin a note to it.' : undefined });
    if (pinnable) sections.push({ key: 'ref', title: 'Reference line', seg: segOf(s.refLine, [['none', 'None'], ['average', 'Average'], ['value', 'A value']], 'refLine'),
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
    sections.push({ key: 'category', title: 'Category label', text: ['Label', selKpi.label, v => ap({ label: v }), 'Leave empty to show the field name'] });
    sections.push({ key: 'kcmp', title: 'Comparison', seg: ([['none', 'None'], ['growth', 'Growth'], ['target', 'Target']] as const).map(([v, l]) => [selKpi.cmp === v, l, () => ap({ cmp: v })] as [boolean, string, () => void]) });
    if (selKpi.cmp === 'growth') {
      sections.push({ key: 'kgrowth', title: 'Growth', text: ['Change', selKpi.cmpValue, v => ap({ cmpValue: v }), 'For example 13% or -4%'] });
      sections.push({ key: 'kvs', title: 'Compared with', text: ['Text after the change', selKpi.cmpLabel, v => ap({ cmpLabel: v }), 'For example vs Q2'] });
    }
    if (selKpi.cmp === 'target') sections.push({ key: 'ktarget', title: 'Target', text: ['Target value', selKpi.cmpValue, v => ap({ cmpValue: v }), selKpi.cur ? `For example ${selKpi.cur} 1.2m` : 'For example 8,000'] });
    sections.push({ key: 'kbg', title: 'Background colour box', sw: selKpi.style === 'box', swGo: () => ap({ style: selKpi.style === 'box' ? 'plain' : 'box' }) });
  }

  // ---- Data pane ----
  const dataEditable = canData && (!!selSpec || !!selKpi);
  const q = dataQ.trim().toLowerCase();
  const tick = (key: string, name: string) => {
    if (!dataEditable || !selT) return;
    if (selKpi) { setCardField(selT, key, name); return; }
    if (selSpec) setChartField(selT, key, name);
  };

  // ---- Toolbar ----
  const canInsert = surface === 'bad' && m.mode === 'dash';
  const firstTable = m.tables[0]?.id || '';
  // A new visual goes to the first free spot on the page; every other visual keeps its place.
  const spot = (w: number, h: number) => freeSpot(Object.values(rects), w, h, area);
  const addVisual = (t: MakeoverVisual, tab: 'build' | 'format') => { placeAll(); setM?.(x => ({ ...x, tiles: [...x.tiles, t] })); setSel(t.id); setTab(tab); };
  const addChart = (type?: MakeoverSpec['type'], stacked = false) => addVisual({ id: newId('c'), kind: 'chart', w: 3, table: firstTable, spec: { ...MESSY, title: 'New chart', stacked, ...(type ? { type } : {}) }, pos: spot(colsW(3, area), 242) }, 'build');
  // Everyone can add a text box, on a dashboard or a single chart page. Text boxes are not marked.
  const canAddText = surface === 'bad' ? m.tiles.length < 12 : V.added.length < MAX_ADDED;
  const addText = () => {
    if (!canAddText) return;
    const id = newId('x');
    placeAll();
    // On a single chart page a new text box goes over the chart, which makes room for it.
    V.addText({ id, kind: 'text', w: 3, table: '', label: '', ...(m.mode === 'one' ? {} : { pos: spot(colsW(3, area), 48) }) });
    setSel(id); setTab('format');
  };
  const addKpi = (kpi?: boolean) => addVisual({ id: newId('k'), kind: 'kpi', w: 2, table: firstTable, field: '', agg: 'sum', label: '', ...(kpi ? { cmp: 'growth' as const } : {}), pos: spot(colsW(2, area), 84) }, 'build');
  const refName = surface === 'learn' ? 'What you were sent' : 'What learners were sent';
  const deleted = surface === 'good' && m.mode === 'dash' ? m.tiles.filter(t => m.good.removed[t.id]) : [];
  const chrome = dark ? '#16171C' : '#FFFFFF';
  // Light mode is all white: the parts are told apart by soft shadows, not grey fills and lines.
  const canvasBg = dark ? P.canvas : '#FFFFFF';
  const paneEdge: React.CSSProperties = dark ? { borderLeft: `1px solid ${P.line}` } : { boxShadow: '-6px 0 12px -8px rgba(0,0,0,0.18)', position: 'relative', zIndex: 1 };
  const reportName = (m.mode === 'dash' ? V.title.trim() : m.one.spec?.title.trim()) || 'Untitled';
  const rbBtn = (pressed: boolean): React.CSSProperties => ({ ...btn, flexDirection: 'column', gap: 3, minWidth: 60, minHeight: 52, padding: '6px 8px', fontSize: 12, fontWeight: 400, borderRadius: 4, background: pressed ? P.accSoft : 'transparent', color: P.text });
  const segP = (on: boolean): React.CSSProperties => ({ ...btn, justifyContent: 'flex-start', minHeight: 30, padding: '0 10px', fontSize: 12, fontWeight: 600, borderRadius: 4, background: on ? P.acc : 'transparent', color: on ? '#252423' : P.text, whiteSpace: 'nowrap' });
  const pInput: React.CSSProperties = { height: 32, borderRadius: 4, border: `1px solid ${P.sub}`, background: P.card, color: P.text, fontSize: 13.5, padding: '0 8px', boxSizing: 'border-box', width: '100%', fontFamily: 'inherit' };
  const fieldLabel: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, fontWeight: 600, color: P.sub };
  const hint: React.CSSProperties = { fontSize: 12.5, lineHeight: '18px', color: T.faint };
  const paneHead: React.CSSProperties = { fontSize: 21, fontWeight: 600, color: P.text };
  const collapseBtn: React.CSSProperties = { ...btn, width: 30, height: 30, borderRadius: 4, padding: 0, background: 'none', color: P.text };
  const collapsedPane: React.CSSProperties = { flex: '0 0 48px', boxSizing: 'border-box', ...paneEdge, display: 'flex', justifyContent: 'center', paddingTop: 10, background: P.pane };
  const collapsedBtn: React.CSSProperties = { ...btn, width: 40, minHeight: 160, padding: '8px 0', gap: 12, justifyContent: 'flex-start', borderRadius: 4, background: 'none', color: P.text, fontSize: 20, fontWeight: 600, flexDirection: 'column' };
  const chevrons = (dir: 'in' | 'out') => (
    <svg width="14" height="14" viewBox="0 0 256 256" aria-hidden="true"><path d={dir === 'out' ? 'M136 48l-80 80 80 80M200 48l-80 80 80 80' : 'M56 48l80 80-80 80M120 48l80 80-80 80'} fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
  const ribbonChev = (open: boolean) => (
    <svg width="14" height="14" viewBox="0 0 256 256" aria-hidden="true"><path d={open ? 'M48 160l80-80 80 80' : 'M48 96l80 80 80-80'} fill="none" stroke="currentColor" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
  const startTour = () => { markTourFound(); setHelpDot(false); setCollapsed({}); setRibbonOpen(true); setRibbon('Home'); setSel(firstSel()); setMenu(''); setTourOn(true); };
  const tourSteps: TourStep[] = [
    { target: 'page', title: 'Your report page', text: m.mode === 'one'
      ? 'This is the chart you were sent. Click it to select it, and click a bar or point to colour it or add a note to it.'
      : 'This is the dashboard you were sent. Click a visual to select it, drag it to move it and drag its corner to resize it. Click a bar or point to colour it or add a note to it.' },
    { target: 'more', title: 'Sort and More options', text: m.mode === 'one'
      ? 'Use Sort above the chart to order it by value, largest or smallest first, or back to the order in the data. More options, beside it, holds the rest.'
      : 'Select a visual to see Sort and More options above it. Sort orders a chart by value; More options moves the visual to the front or back, or removes it.' },
    { target: 'viz', title: 'Visualizations', text: 'Build visual changes the chart type and the fields the selected visual shows. Pick a type from the gallery.' },
    { target: 'format', title: 'Format visual', text: 'Colours, labels, legend, titles and number format live here. Each section opens when you click its name.' },
    { target: 'data', title: 'Data', text: 'These are the tables behind the visuals. Look here to check a number. The data itself is fixed.' },
    { target: 'ribbon', title: 'Home', text: 'Undo takes back your last change, and Ctrl+Z works too. What you were sent shows the original, so you can compare.' },
    { target: 'next', title: 'When you are done', text: m.headline === 'off' ? 'Submit your version when it answers the brief.' : 'Go on to write the headline, then submit your version.' },
  ];
  const chev = (open: boolean) => (
    <svg width="12" height="12" viewBox="0 0 256 256" aria-hidden="true" style={{ flex: 'none', transform: `rotate(${open ? 90 : 0}deg)` }}><path d="M96 48l80 80-80 80" fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );

  const pageDrop = (e: React.DragEvent) => {
    const d = dragRef.current; if (!d) return; e.preventDefault(); dragRef.current = null;
    if (d.kind === 'field' && canData) {
      if (m.mode === 'dash') {
        const tbl = m.tables.find(x => x.id === d.table), b = areaRef.current?.getBoundingClientRect(), w = colsW(3, area), h = 242;
        const at = b ? clampRect({ x: (e.clientX - b.left) / scale - w / 2, y: (e.clientY - b.top) / scale - h / 2, w, h }, area, { w, h }) : spot(w, h);
        addVisual({ id: newId('c'), kind: 'chart', w: 3, table: d.table, spec: { ...MESSY, title: `${tbl?.columns[0]?.name || 'Value'} by ${(tbl?.cat || 'category').toLowerCase()}` }, pos: at }, 'build');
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
  const gallery = () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 2, paddingBottom: 10, borderBottom: `1px solid ${P.line}` }}>
                  {GALLERY.map(([key, name]) => {
                    const kpiItem = key === 'card' || key === 'kpiV';
                    const type = galType(key) as MakeoverSpec['type'], barCol = type === 'bar' || type === 'column', stacked = key !== type;
                    const on = !adding && (kpiItem ? !!selKpi && (key === 'kpiV') === (selKpi.cmp !== 'none') : !!selSpec && selSpec.type === type && (!barCol || (!!selSpec.stacked && !noStack) === stacked));
                    const enabled = adding || ((kpiItem ? !!selKpi : !!selSpec) && canEdit && !(stacked && noStack));
                    return (
                      <button key={key} type="button" className="mk-gal" aria-pressed={on} aria-label={name} title={name} disabled={!enabled && !on}
                        onClick={() => {
                          if (adding) { if (kpiItem) addKpi(key === 'kpiV'); else addChart(type, stacked); return; }
                          if (!enabled || !selT) return;
                          if (key === 'card') V.setCard(selT, { cmp: 'none' });
                          else if (key === 'kpiV') { if (selKpi && selKpi.cmp === 'none') V.setCard(selT, { cmp: 'growth' }); }
                          else V.setSpec(selT, { type, ...(barCol ? { stacked } : {}) });
                        }}
                        style={{ ...btn, height: 32, borderRadius: 2, padding: 0, color: P.text, background: 'transparent', border: `1.5px solid ${on ? (dark ? '#f8fafc' : '#000000') : 'transparent'}`, opacity: enabled || on ? 1 : 0.35, cursor: enabled ? 'pointer' : 'default', transition: 'background-color .15s ease' }}>
                        <GalleryIcon type={key} gap={P.pane} size={28} />
                      </button>
                    );
                  })}
                </div>
  );
  const vizOpen = !collapsed.viz, dataOpen = !collapsed.data;
  const galHint = selRemoved ? 'This visual is removed. Put it back from its More options menu to change it.' : selT?.kind === 'text' ? 'A text box has no data. Type in it on the page, and set its size in Format visual.' : selKpi ? 'Number cards stay cards. Pick KPI to show growth or a target, then set it in Format visual.' : noStack ? 'A stacked chart adds its series into one total, so they must share a unit. These fields do not, so show them clustered.' : '';

  return (
    <div ref={rootRef} style={{ display: 'flex', flexDirection: 'column', height: 'max(560px, calc(100vh - 40px))', background: P.pane, ...(dark ? { border: `1px solid ${P.line}` } : { boxShadow: '0 8px 32px rgba(0,0,0,0.10), 0 1px 3px rgba(0,0,0,0.06)' }), borderRadius: 8, overflow: 'hidden', fontFamily: PBFONT, color: P.text }}>
      <style>{`.mk-gal:not(:disabled):not([aria-pressed="true"]):hover{background-color:rgba(127,127,127,.12)!important}.mk-title:hover{border-color:${P.sub}!important}.mk-title:focus-within{border-style:solid!important;border-color:${P.accLine}!important}.mk-title input:focus-visible{outline:none!important;box-shadow:none!important}@keyframes mk-dot{0%{box-shadow:0 0 0 0 rgba(34,197,94,.6)}70%{box-shadow:0 0 0 7px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}.mk-dot{animation:mk-dot 1.6s ease-out infinite}@media (prefers-reduced-motion:reduce){.mk-dot{animation:none}}`}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 30, paddingLeft: 12, background: chrome, fontSize: 12, color: P.text }}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="4" height="10" fill={P.acc} /><rect x="10" y="6" width="4" height="14" fill={P.acc} opacity="0.7" /><rect x="16" y="3" width="4" height="17" fill={P.acc} opacity="0.45" /></svg>
        {surface !== 'learn' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 8px', borderRadius: 999, background: P.pane, fontSize: 11.5 }}>
            <ToolIcon name="edit" gap={P.pane} size={13} />Editing: {V.name}
          </span>
        )}
        <span style={{ flex: 1, minWidth: 0, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{reportName} - Report</span>
        {['M1 5h8', 'M1.5 1.5h7v7h-7z', 'M1 1l8 8M9 1l-8 8'].map(d => (
          <span key={d} aria-hidden="true" style={{ width: 42, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="10" height="10" viewBox="0 0 10 10"><path d={d} fill="none" stroke="currentColor" strokeWidth="1" /></svg></span>
        ))}
      </div>
      <div role="tablist" aria-label="Menu" style={{ display: 'flex', flexWrap: 'wrap', gap: 2, padding: '0 8px', background: chrome, }}>
        {MENU_TABS.map(name => {
          const on = ribbon === name;
          return (
            <button key={name} type="button" role="tab" aria-selected={on && ribbonOpen} onClick={() => { setRibbon(name); setRibbonOpen(true); }}
              aria-label={name === 'Help' && helpDot ? 'Help, with a tour of this window' : undefined}
              style={{ ...btn, position: 'relative', minHeight: 32, padding: '0 12px', borderRadius: 0, background: 'transparent', color: P.text, fontSize: 13, fontWeight: on && ribbonOpen ? 600 : 400, boxShadow: on && ribbonOpen ? `inset 0 -2px 0 ${P.acc}` : 'none' }}>
              {name}
              {name === 'Help' && helpDot && <span aria-hidden="true" className="mk-dot" style={{ position: 'absolute', top: 5, right: 3, width: 8, height: 8, borderRadius: '50%', background: '#22C55E' }} />}
            </button>
          );
        })}
        {!ribbonOpen && (
          <button type="button" onClick={() => setRibbonOpen(true)} aria-label="Show the ribbon" title="Show the ribbon" style={{ ...collapseBtn, marginLeft: 'auto', alignSelf: 'center' }}>{ribbonChev(false)}</button>
        )}
      </div>
      {ribbonOpen && <div data-tour="ribbon" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, minHeight: 60, padding: '4px 10px', background: P.pane, ...(dark ? { borderBottom: `1px solid ${P.line}` } : { boxShadow: '0 6px 10px -8px rgba(0,0,0,0.18)', position: 'relative', zIndex: 2 }) }}>
        {ribbon === 'Home' && (
          <>
            <button type="button" onClick={undo} disabled={!undoN} title="Undo (Ctrl+Z)" style={{ ...rbBtn(false), opacity: undoN ? 1 : 0.45, cursor: undoN ? 'pointer' : 'default' }}>
              <ToolIcon name="undo" gap={P.pane} size={24} />
              <span>Undo</span>
            </button>
            {(surface === 'good' || surface === 'learn') && (
              <>
                <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', margin: '6px 4px', background: P.line }} />
                <button type="button" aria-pressed={showRef} onClick={() => setShowRef(v => !v)} style={rbBtn(showRef)}><ToolIcon name="compare" gap={P.pane} size={24} /><span>{refName}</span></button>
              </>
            )}
          </>
        )}
        {ribbon === 'Insert' && (
          <>
            {canInsert && (
              <>
                <button type="button" onClick={() => addChart()} style={rbBtn(false)}><ToolIcon name="newVisual" gap={P.pane} size={24} /><span>New visual</span></button>
                <button type="button" onClick={() => addKpi()} style={rbBtn(false)}><ToolIcon name="numCard" gap={P.pane} size={24} /><span>Number card</span></button>
              </>
            )}
            <button type="button" onClick={addText} disabled={!canAddText} title={canAddText ? undefined : 'This page has as many text boxes as it can take.'}
              style={{ ...rbBtn(false), opacity: canAddText ? 1 : 0.45, cursor: canAddText ? 'pointer' : 'default' }}><ToolIcon name="textBox" gap={P.pane} size={24} /><span>Text box</span></button>
          </>
        )}
        {ribbon === 'Help' && surface === 'learn' && (
          <button type="button" onClick={startTour} style={rbBtn(false)}><ToolIcon name="tour" gap={P.pane} size={24} /><span>Take the tour</span></button>
        )}
        <button type="button" onClick={() => setRibbonOpen(false)} aria-label="Collapse the ribbon" title="Collapse the ribbon" style={{ ...collapseBtn, marginLeft: 'auto', alignSelf: 'flex-end' }}>{ribbonChev(true)}</button>
      </div>}
      {/* With the ribbon collapsed, a divider keeps the menu apart from the page: the one line in the white window. */}
      {!ribbonOpen && <div style={{ borderBottom: `1px solid ${dark ? P.line : '#E6E6E6'}` }} />}

      {deleted.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '8px 14px', borderBottom: `1px solid ${P.line}`, background: P.pane }}>
          <span style={{ fontSize: 13, color: P.sub }}>Deleted from the good version</span>
          {deleted.map(t => (
            <button key={t.id} type="button" onClick={() => { V.toggleRemoved(t); setSel(t.id); setMenu(''); }}
              style={{ ...btn, gap: 6, minHeight: 30, padding: '0 10px', fontSize: 13, fontWeight: 400, borderRadius: 4, background: P.card, border: `1px solid ${P.line}`, color: P.text }}>
              <ToolIcon name="restore" gap={P.card} size={16} />
              Bring back {visualName(m, t)}
            </button>
          ))}
        </div>
      )}
      {(surface === 'good' || surface === 'learn') && showRef && (
        <div style={{ padding: '12px 14px', borderBottom: `1px solid ${P.line}`, background: P.pane, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: T.faint }}>{refName}</div>
          <div style={{ maxWidth: m.mode === 'one' ? 320 : 470 }}><MakeoverThumbs m={m} which="bad" dark={dark} /></div>
        </div>
      )}

      <div style={{ flex: '1 1 0', minHeight: 0, display: 'flex', alignItems: 'stretch' }}>
        <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div data-tour="page" style={{ position: 'relative', flex: '1 1 0', minHeight: 0, minWidth: 0, background: canvasBg, padding: 2, display: 'flex' }}>
           {/* Scrolls when the page is kept larger than the canvas; the padding leaves room for the page's shadow. */}
           {/* A click on empty space, on the page or around it, clears the selection, as in Power BI. */}
           <div ref={canvasRef} onClick={e => { if (!(e.target as HTMLElement).closest('button, textarea, input, select, label, [data-menu]')) { setSel(''); setMenu(''); } }} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', overflow: 'auto', padding: 14 }}>
            <div style={{ flex: 'none', width: page.w * scale, height: page.h * scale, boxShadow: dark ? '0 2px 6px rgba(0,0,0,0.5)' : '0 0 28px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.05)' }}>
            <div onDragOver={e => { if (!(accepts('field') && canData)) return; e.preventDefault(); if (over !== 'page') setOver('page'); }} onDrop={pageDrop}
              style={{ width: page.w, height: page.h, boxSizing: 'border-box', transform: `scale(${scale})`, transformOrigin: '0 0', overflow: 'hidden', background: P.page, padding: PAGE_PAD, ...overStyle('page') }}>
              {m.mode === 'dash' && (
                <label className="mk-title" title="Click to rename the dashboard"
                  style={{ display: 'flex', alignItems: 'center', gap: 6, border: `1.5px dashed ${P.wellBorder}`, borderRadius: 4, padding: '0 10px', height: TITLE_H - 10, boxSizing: 'border-box', marginBottom: 10, cursor: 'text', color: P.text }}>
                  <input aria-label="Dashboard title" value={V.title} placeholder="Dashboard title" onChange={e => V.setTitle(e.target.value)}
                    style={{ flex: 1, minWidth: 0, border: 0, outline: 'none', background: 'transparent', fontFamily: 'Arial, sans-serif', fontSize: 20, fontWeight: 700, color: P.text, padding: 0 }} />
                </label>
              )}
              {/* Visuals sit where they were put, as in Power BI; overlapping ones draw in list order. */}
              <div ref={areaRef} style={{ position: 'relative', width: area.w, height: area.h, userSelect: live ? 'none' : undefined }}>
                {visuals.map((t, zi) => {
                  const r = live?.id === t.id ? live.rect : rects[t.id];
                  if (!r) return null;
                  const selected = selT?.id === t.id;
                  const rm = V.removed(t), k = t.kind === 'kpi' ? V.card(t) : null, spec = t.kind === 'chart' ? V.spec(t) : null;
                  const dat = spec ? dataOf(t, tableOf(m, t.table), spec.type) : null;
                  const txt = t.kind === 'text' ? V.text(t) : null;
                  const movable = V.canMove(t);
                  const items: { label: string; on: boolean; go: () => void }[] = [];
                  // A chart's sort has its own labelled button over the visual, so learners cannot miss it; More options keeps the rest.
                  const sorts = spec ? SORTS.map(([v, l]) => ({ label: l, on: spec.sort === v, go: () => { V.setSpec(t, { sort: v }); setMenu(''); } })) : [];
                  if (V.canLayout && m.mode === 'dash') { items.push({ label: 'Bring to front', on: false, go: () => toEdge(t.id, true) }); items.push({ label: 'Send to back', on: false, go: () => toEdge(t.id, false) }); }
                  if (txt) items.push({ label: surface === 'learn' && !V.added.some(a => a.id === t.id) ? (rm ? 'Put this text box back' : 'Remove this text box') : 'Delete text box', on: false, go: () => { if (rm) { V.toggleRemoved(t); setMenu(''); } else deleteText(t); } });
                  else if (surface === 'bad' && m.mode === 'dash' && m.tiles.length > 1) items.push({ label: 'Delete visual', on: false, go: () => { const rest = m.tiles.filter(x => x.id !== t.id); setM?.(x => ({ ...x, tiles: x.tiles.filter(y => y.id !== t.id) })); setSel(rest[0].id); setMenu(''); } });
                  else if (surface === 'good' && m.mode === 'dash') items.push({ label: 'Delete visual', on: false, go: () => { const next = m.tiles.find(x => x.id !== t.id && !m.good.removed[x.id]); V.toggleRemoved(t); if (next) setSel(next.id); setMenu(''); } });
                  else if (surface === 'learn' && m.mode === 'dash') items.push({ label: rm ? 'Put this visual back' : 'Remove this visual', on: false, go: () => { V.toggleRemoved(t); setMenu(''); } });
                  const menuOpen = menu === t.id && items.length > 0, sortOpen = menu === `sort:${t.id}` && sorts.length > 0;
                  const menuBox: React.CSSProperties = { position: 'absolute', top: -2, zIndex: 8, minWidth: 230, background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, boxShadow: `0 8px 24px rgba(0,0,0,${dark ? 0.5 : 0.14})`, padding: 6, display: 'flex', flexDirection: 'column' };
                  const menuItem = (mi: { label: string; on: boolean; go: () => void }) => (
                    <button key={mi.label} type="button" role="menuitem" onClick={mi.go}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 36, padding: '0 10px', border: 0, borderRadius: 6, background: 'none', cursor: 'pointer', fontSize: 13.5, color: T.head, textAlign: 'left', fontFamily: 'inherit' }}>
                      <span style={{ display: 'inline-flex', width: 14, flex: 'none', color: dark ? '#F2C811' : '#C9A300' }}>{mi.on && <Tick size={14} width={28} />}</span>{mi.label}
                    </button>
                  );
                  const headBtn: React.CSSProperties = { ...btn, height: 30, borderRadius: 6, background: T.card, color: T.head, border: `1px solid ${T.line}`, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' };
                  return (
                    <div key={t.id} onPointerDown={e => startMove(e, t)}
                      onClickCapture={e => { if (draggedRef.current) { e.stopPropagation(); e.preventDefault(); } }}
                      onDragOver={e => { if (!(accepts('field') && canData)) return; e.preventDefault(); e.stopPropagation(); if (over !== t.id) setOver(t.id); }}
                      onDrop={e => { if (!dragRef.current) return; e.preventDefault(); e.stopPropagation(); dropOnVisual(t); }}
                      style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, zIndex: selected ? 500 : zi + 1, borderRadius: 8, cursor: movable && !(txt && selected) ? 'move' : undefined, touchAction: movable ? 'none' : undefined, ...overStyle(t.id) }}>
                      {txt && (selected && !rm
                        ? <textarea data-vid={t.id} aria-label="Text box" autoFocus value={txt.words} placeholder="Type your text" maxLength={TEXT_MAX} rows={Math.max(1, txt.words.split('\n').length)}
                            onChange={e => V.setCard(t, { label: e.target.value })}
                            style={{ display: 'block', width: '100%', height: '100%', boxSizing: 'border-box', resize: 'none', padding: '6px 8px', borderRadius: 4, border: `1.5px dashed ${P.wellBorder}`, background: 'transparent', outline: 'none', ...textStyle(txt.size, P.text), ...({ fieldSizing: 'content' } as React.CSSProperties) }} />
                        : <button type="button" data-vid={t.id} onClick={() => pick(t.id)} aria-label={`Select ${visualName(m, t)}`}
                            style={{ display: 'block', width: '100%', height: '100%', overflow: 'hidden', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 4, cursor: 'inherit', background: 'transparent', border: '1.5px solid transparent', textAlign: 'left', opacity: rm ? 0.35 : 1, ...textStyle(txt.size, txt.words ? P.text : P.sub) }}>
                            {txt.words || 'Empty text box'}
                          </button>)}
                      {!txt && <button type="button" data-vid={t.id} onClick={() => pick(t.id)} aria-label={`Select ${visualName(m, t)}`}
                        style={k ? cardBox(k, T, dark, selected, rm) : { display: 'block', width: '100%', height: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 6, cursor: 'inherit', background: T.card, border: '1px solid transparent', boxShadow: selected ? `0 0 18px rgba(0,0,0,${dark ? 0.55 : 0.16})` : 'none', overflow: 'hidden', textAlign: 'left', fontFamily: 'inherit' }}>
                        {k && <CardFace k={k} T={T} dark={dark} />}
                        {spec && dat?.ok && <span style={{ display: 'block', opacity: rm ? 0.35 : 1 }}><MakeoverChart spec={spec} data={dat} dark={dark} width={chartW(r)} height={chartH(r)} multi={multiOf(m, t, spec)}
                          onPick={!rm && spec.type !== 'table' ? (item, e) => setNotePick({ id: t.id, item, x: e.clientX, y: e.clientY }) : undefined}
                          picked={notePick?.id === t.id ? notePick.item : undefined} /></span>}
                        {spec && dat && !dat.ok && (
                          <span style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, height: chartH(r), padding: '0 16px', boxSizing: 'border-box', border: `1px dashed ${T.line}`, borderRadius: 4, fontSize: 13, color: T.faint }}>
                            <span style={{ fontSize: 15, fontWeight: 700, color: T.head }}>{spec.title}</span>
                            <span>Tick a category and a value in the Data pane to build this visual.</span>
                          </span>
                        )}
                      </button>}
                      {rm && <span style={{ position: 'absolute', top: 8, left: 8, fontSize: 11, fontWeight: 700, color: T.head, background: T.card, border: `1px solid ${T.line}`, borderRadius: 999, padding: '2px 8px', zIndex: 2 }}>Removed</span>}
                      {movable && selected && HANDLES.map(([dir, at]) => (
                        <button key={dir} type="button" data-nodrag tabIndex={dir === 'se' ? 0 : -1} aria-hidden={dir === 'se' ? undefined : true}
                          aria-label={dir === 'se' ? 'Resize visual. Drag a handle, or use the arrow keys.' : undefined} title="Drag to resize"
                          onPointerDown={e => startMove(e, t, dir)}
                          onKeyDown={dir === 'se' ? e => {
                            const d = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<string, number[]>)[e.key];
                            if (!d) return;
                            e.preventDefault(); e.stopPropagation();
                            placeAll({ [t.id]: clampRect({ ...r, w: r.w + d[0] * SNAP, h: r.h + d[1] * SNAP }, area, minSize(t.kind)) });
                          } : undefined}
                          style={{ position: 'absolute', ...at, zIndex: 6, width: 24, height: 24, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 0, touchAction: 'none' }}>
                          {/* The square is drawn at 10px; the button around it is 24px, so it is easy to grab. */}
                          <span style={{ width: 10, height: 10, boxSizing: 'border-box', background: dark ? '#2b2b2b' : '#ffffff', border: `1px solid ${dark ? '#c8c6c4' : '#605E5C'}` }} />
                        </button>
                      ))}
                      {resizing === t.id && (
                        <span style={{ position: 'absolute', right: 14, bottom: 14, zIndex: 6, fontSize: 12, fontWeight: 600, color: '#ffffff', background: '#252423', borderRadius: 6, padding: '3px 8px', pointerEvents: 'none' }}>
                          {r.w} by {r.h}
                        </span>
                      )}
                      {selected && (sorts.length > 0 || items.length > 0) && (
                        <div data-nodrag style={{ position: 'absolute', top: -HEAD_ROOM, right: 0, zIndex: 7, display: 'flex', gap: 4 }}>
                          {sorts.length > 0 && (
                            <button type="button" data-tour="more" onClick={() => setMenu(v => (v === `sort:${t.id}` ? '' : `sort:${t.id}`))} aria-haspopup="menu" aria-expanded={sortOpen}
                              style={{ ...headBtn, gap: 6, padding: '0 10px', fontSize: 13, fontWeight: 600 }}>
                              <SortDescending size={16} aria-hidden="true" />Sort: {SORTS.find(([v]) => v === spec?.sort)?.[1]}<CaretDown size={10} weight="bold" aria-hidden="true" />
                            </button>
                          )}
                          {items.length > 0 && (
                            <button type="button" {...(sorts.length ? {} : { 'data-tour': 'more' })} onClick={() => setMenu(v => (v === t.id ? '' : t.id))} aria-label="More options" title="More options" aria-haspopup="menu" aria-expanded={menuOpen}
                              style={{ ...headBtn, width: 30, padding: 0 }}>
                              <svg width="16" height="16" viewBox="0 0 256 256" aria-hidden="true"><circle cx="64" cy="128" r="16" fill="currentColor" /><circle cx="128" cy="128" r="16" fill="currentColor" /><circle cx="192" cy="128" r="16" fill="currentColor" /></svg>
                            </button>
                          )}
                        </div>
                      )}
                      {sortOpen && (
                        <div data-menu data-nodrag role="menu" aria-label="Sort" style={{ ...menuBox, right: items.length ? 34 : 0 }}>
                          <span style={{ padding: '6px 10px 2px', fontSize: 12, fontWeight: 600, color: T.faint }}>Sort by value</span>
                          {sorts.map(menuItem)}
                        </div>
                      )}
                      {menuOpen && (
                        <div data-menu data-nodrag role="menu" aria-label="More options" style={{ ...menuBox, right: 0 }}>
                          {items.map(menuItem)}
                        </div>
                      )}
                    </div>
                  );
                })}
                {live?.guides.x.map(x => <span key={`gx${x}`} aria-hidden="true" style={{ position: 'absolute', left: x, top: 0, height: area.h, borderLeft: '1px dashed #3E93FF', zIndex: 600, pointerEvents: 'none' }} />)}
                {live?.guides.y.map(y => <span key={`gy${y}`} aria-hidden="true" style={{ position: 'absolute', top: y, left: 0, width: area.w, borderTop: '1px dashed #3E93FF', zIndex: 600, pointerEvents: 'none' }} />)}
              </div>
            </div>
            </div>
           </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'stretch', gap: 2, height: 30, padding: '0 16px', background: chrome, ...(dark ? { borderTop: `1px solid ${P.line}` } : { boxShadow: '0 -6px 10px -8px rgba(0,0,0,0.16)', position: 'relative', zIndex: 1 }), fontSize: 12, color: P.text }}>
            <span style={{ display: 'flex', alignItems: 'center', padding: '0 14px', background: P.page, fontWeight: 600, boxShadow: `inset 0 -2px 0 ${P.acc}` }}>Page 1</span>
            <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', padding: '0 10px', color: P.sub, opacity: 0.6 }}>+</span>
          </div>
        </div>

        {!vizOpen && (
          <div style={collapsedPane}><button type="button" onClick={() => setCollapsed(c => ({ ...c, viz: false }))} aria-label="Open the Visualizations pane" style={collapsedBtn}>{chevrons('out')}<ToolIcon name="viz" gap={P.pane} size={22} /><span style={{ writingMode: 'vertical-rl' }}>Visualizations</span></button></div>
        )}
        {vizOpen && (
          <div data-tour="viz" style={{ flex: '0 0 204px', minWidth: 0, overflowY: 'auto', boxSizing: 'border-box', ...paneEdge, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, background: P.pane }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><div style={paneHead}>Visualizations</div><button type="button" onClick={() => setCollapsed(c => ({ ...c, viz: true }))} aria-label="Collapse the Visualizations pane" title="Collapse" style={collapseBtn}>{chevrons('in')}</button></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: P.text }}>{tab === 'format' ? 'Format visual' : 'Build visual'}</div>
            <div role="tablist" aria-label="Visual pane" style={{ display: 'flex', gap: 8, borderBottom: `1px solid ${P.line}` }}>
              {([['build', 'Build visual'], ['format', 'Format visual']] as const).map(([id, label]) => {
                const on = tab === id;
                return (
                  <button key={id} type="button" role="tab" aria-selected={on} aria-label={label} title={label} onClick={() => setTab(id)} data-tour={id === 'format' ? 'format' : undefined}
                    style={{ ...btn, width: 48, height: 40, padding: 0, borderRadius: 0, color: P.text, background: 'transparent', borderBottom: `2px solid ${on ? P.acc : 'transparent'}`, opacity: on ? 1 : 0.7 }}>
                    <PaneTabIcon tab={id} gap={P.pane} size={26} />
                  </button>
                );
              })}
            </div>
            {!selT && !((adding || idleOne) && tab === 'build') && <div style={hint}>Select a visual on the page to change it.</div>}
            {(adding || idleOne) && tab === 'build' && (
              <>
                {gallery()}
                <div style={hint}>{adding ? 'Pick a visual type to add it to the page, or select a visual to change it.' : 'Select the chart on the page to change its type.'}</div>
              </>
            )}
            {selT && tab === 'build' && (
              <>
                {gallery()}
                {galHint && <div style={hint}>{galHint}</div>}
                {wellDefs.map(([label, field], i) => (
                  <div key={`${label}${i}`} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: P.text }}>{label}</div>
                    {field ? (
                      <div onDragOver={e => { if (!(accepts('field') && dataEditable)) return; e.preventDefault(); if (over !== 'well') setOver('well'); }}
                        onDrop={e => { const d = dragRef.current; if (!d) return; e.preventDefault(); dragRef.current = null; if (d.kind === 'field' && dataEditable && selT) { if (selKpi) setCardField(selT, d.table, d.name, true); else setChartField(selT, d.table, d.name, true); } else clearDrag(); }}
                        style={{ border: `1px dashed ${drag === 'field' && dataEditable ? P.accLine : P.wellBorder}`, background: over === 'well' && drag ? P.accSoft : P.card, borderRadius: 4, padding: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {(Array.isArray(field) ? field : [field]).map(f => (
                          <span key={f} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, padding: '0 10px', borderRadius: 3, background: P.pane, border: `1px solid ${P.line}`, color: P.text, fontSize: 13.5 }}>
                            {f}<svg width="12" height="12" viewBox="0 0 256 256" aria-hidden="true"><path d="M48 96l80 80 80-80" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div style={{ border: `1px dashed ${P.wellBorder}`, background: P.card, borderRadius: 4, padding: '0 12px', minHeight: 36, display: 'flex', alignItems: 'center', fontSize: 14, color: P.sub }}>Add data fields here</div>
                    )}
                  </div>
                ))}
                {canData && canEdit && selKpi && selT.field && isNumField(selT.table, selT.field) && (
                  <label style={fieldLabel}>Summarize by
                    <select value={selT.agg || 'sum'} onChange={e => setM?.(x => upTile(x, selT.id, v => ({ ...v, agg: e.target.value as CardAgg })))} style={pInput}>
                      {(['sum', 'avg', 'min', 'max', 'count'] as CardAgg[]).map(v => <option key={v} value={v}>{AGG_L[v]}</option>)}
                    </select>
                  </label>
                )}
                {selSpec && SERIES_TYPES.includes(selSpec.type) && (selSeries || dataEditable) && <div style={hint}>{selSeries ? 'Each value is a series. The legend names them.' : 'Tick another number field in Data to add a series.'}</div>}
                {selSpec && <div style={hint}>To sort, use Sort above the selected chart.</div>}
              </>
            )}
            {selT && tab === 'format' && (
              <>
                {sections.length === 0 && <div style={hint}>This visual is removed. Put it back from its More options menu to format it.</div>}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {sections.map(sec => {
                    const hasBody = !!(sec.text || sec.text2 || sec.seg || sec.select || sec.swatch || sec.rows), open = hasBody && isOpen(sec.key);
                    return (
                      <div key={sec.key} style={{ borderBottom: `1px solid ${P.line}`, padding: '2px 0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          {hasBody ? (
                            <button type="button" onClick={() => setFmtOpen(f => ({ ...f, [sec.key]: !isOpen(sec.key) }))} aria-expanded={open}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: 1, minHeight: 40, background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 14, fontWeight: 600, color: P.text, textAlign: 'left', fontFamily: 'inherit' }}>
                              {chev(open)}{sec.title}
                            </button>
                          ) : <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, paddingLeft: 20, fontSize: 14, fontWeight: 600, color: P.text }}>{sec.title}</span>}
                          {sec.sw !== undefined && (
                            <button type="button" role="switch" aria-checked={sec.sw} aria-label={sec.title} onClick={sec.swGo} style={{ background: 'none', border: 0, padding: '6px 0', cursor: 'pointer', flex: 'none' }}>
                              <span style={{ display: 'block', width: 36, height: 20, borderRadius: 10, background: sec.sw ? P.acc : 'transparent', border: `1.5px solid ${sec.sw ? P.accLine : P.sub}`, boxSizing: 'border-box', position: 'relative' }}>
                                <span style={{ position: 'absolute', top: 2.5, left: sec.sw ? 18 : 3, width: 12, height: 12, borderRadius: '50%', background: sec.sw ? '#252423' : P.sub }} />
                              </span>
                            </button>
                          )}
                        </div>
                        {open && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '2px 0 12px 20px' }}>
                            {sec.text && <label style={fieldLabel}>{sec.text[0]}<input type="text" value={sec.text[1]} onChange={e => sec.text?.[2](e.target.value)} placeholder={sec.text[3] || ''} style={pInput} /></label>}
                            {sec.seg && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, background: P.card, border: `1px solid ${P.line}`, borderRadius: 4, padding: 2 }}>
                                {sec.seg.map(([on, l, go]) => <button key={l} type="button" aria-pressed={on} onClick={go} style={segP(on)}>{l}</button>)}
                              </div>
                            )}
                            {sec.text2 && <label style={fieldLabel}>{sec.text2[0]}<input type="text" value={sec.text2[1]} onChange={e => sec.text2?.[2](e.target.value)} placeholder={sec.text2[3] || ''} style={pInput} /></label>}
                            {sec.swatch && (
                              <div style={fieldLabel}>Colour
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                  {TINTS.map(([v, name]) => {
                                    const on = sec.swatch?.[0] === v;
                                    return <button key={name} type="button" aria-label={name} aria-pressed={on} title={name} onClick={() => sec.swatch?.[1](v)}
                                      style={swatchBtn(v || (dark ? '#338ced' : '#257de0'), on, P.pane)} />;
                                  })}
                                  <CustomSwatch value={sec.swatch[0]} onPick={v => sec.swatch?.[1](v)} surface={P.pane} label="Choose a custom colour" />
                                </div>
                              </div>
                            )}
                            {sec.select && (
                              <label style={fieldLabel}>{sec.select[3] || 'Item to highlight'}
                                <select value={sec.select[0]} onChange={e => sec.select?.[1](e.target.value)} style={pInput}>
                                  <option value="">{sec.select[4] || 'Choose an item'}</option>
                                  {sec.select[2].map(l => <option key={l} value={l}>{l}</option>)}
                                </select>
                              </label>
                            )}
                            {sec.rows && (
                              <div style={fieldLabel}>Series colours
                                {sec.rows.map(([name, cur, set]) => (
                                  <div key={name} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                    <span>{name}</span>
                                    <div role="group" aria-label={`Colour of ${name}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                      {FILLS.map(([v, nm]) => (
                                        <button key={nm} type="button" aria-label={nm} aria-pressed={cur === v} title={nm} onClick={() => set(v)}
                                          style={swatchBtn(v === 'grey' ? (dark ? '#4b515d' : '#c9ced6') : v || (dark ? '#338ced' : '#257de0'), cur === v, P.pane)} />
                                      ))}
                                      <CustomSwatch value={cur ?? ''} onPick={set} surface={P.pane} label={`Choose a custom colour for ${name}`} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                            {sec.hint && <p style={{ margin: 0, fontSize: 12.5, lineHeight: '17px', color: P.sub }}>{sec.hint}</p>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {!dataOpen && (
          <div style={{ ...collapsedPane, boxShadow: 'none', borderLeft: `1px solid ${P.line}` }}><button type="button" onClick={() => setCollapsed(c => ({ ...c, data: false }))} aria-label="Open the Data pane" style={collapsedBtn}>{chevrons('out')}<ToolIcon name="table" gap={P.pane} size={22} /><span style={{ writingMode: 'vertical-rl' }}>Data</span></button></div>
        )}
        {dataOpen && (
          <div data-tour="data" style={{ flex: '0 0 210px', minWidth: 0, overflowY: 'auto', boxSizing: 'border-box', borderLeft: `1px solid ${P.line}`, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, background: P.pane }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><div style={paneHead}>Data</div><button type="button" onClick={() => setCollapsed(c => ({ ...c, data: true }))} aria-label="Collapse the Data pane" title="Collapse" style={collapseBtn}>{chevrons('in')}</button></div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, height: 34, padding: '0 10px', border: `1px solid ${P.sub}`, borderRadius: 4, background: P.card, color: P.sub }}>
              <ToolIcon name="search" gap={P.pane} size={16} />
              <input type="search" aria-label="Search fields" placeholder="Search" value={dataQ} onChange={e => setDataQ(e.target.value)} style={{ flex: 1, minWidth: 0, border: 0, outline: 'none', background: 'none', fontSize: 14, color: P.text, fontFamily: 'inherit' }} />
            </label>
            {(() => {
              const tables = m.tables.map(tbl => {
                const on = !!selT && (!!selSpec || !!selKpi) && selT.table === tbl.id;
                const tOpen = q ? true : tblOpen[tbl.id] !== undefined ? tblOpen[tbl.id] : on;
                const nameHit = !q || tbl.name.toLowerCase().includes(q);
                const fields = ([[tbl.cat, false], ...tbl.columns.map(c => [c.name, true])] as [string, boolean][]).filter(([name]) => nameHit || name.toLowerCase().includes(q));
                return { tbl, on, tOpen, fields };
              }).filter(x => x.fields.length);
              if (!tables.length) return <div style={hint}>No fields match your search.</div>;
              return tables.map(({ tbl, on, tOpen, fields }) => (
                <div key={tbl.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <button type="button" onClick={() => setTblOpen(o => ({ ...o, [tbl.id]: !tOpen }))} aria-expanded={tOpen}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 34, background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 14.5, fontWeight: 400, color: P.text, textAlign: 'left', fontFamily: 'inherit' }}>
                    {chev(tOpen)}
                    <ToolIcon name="table" gap={P.pane} size={18} />
                    {tbl.name || 'Table'}
                  </button>
                  {tOpen && fields.map(([name, isSum]) => {
                    const fOn = on && !!selT && (selKpi ? selT.field === name : selSpec ? colsOf(selT, tbl, selSpec.type).includes(name) : false);
                    return (
                      <div key={name} draggable
                        onDragStart={e => { dragRef.current = { kind: 'field', table: tbl.id, name }; try { e.dataTransfer.setData('text/plain', name); e.dataTransfer.effectAllowed = 'copy'; } catch { /* older browsers */ } setDragKind('field'); setMenu(''); }}
                        onDragEnd={() => { dragRef.current = null; clearDrag(); }}
                        style={{ display: 'flex', alignItems: 'center', gap: 2, borderRadius: 4, cursor: 'grab' }}>
                        <button type="button" role="checkbox" aria-checked={fOn} onClick={() => tick(tbl.id, name)}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, minHeight: 30, padding: '0 6px 0 30px', border: 0, borderRadius: 4, background: 'none', cursor: dataEditable ? 'pointer' : 'default', fontSize: 13.5, color: P.text, textAlign: 'left', fontFamily: 'inherit' }}>
                          <span style={{ width: 16, height: 16, borderRadius: 3, flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', ...(fOn ? { background: '#F2C811', color: '#252423' } : { border: `1.5px solid ${P.sub}` }) }}>
                            {fOn && <Tick size={11} width={32} />}
                          </span>
                          <span style={{ display: 'inline-flex', width: 16, justifyContent: 'center', fontSize: 10, fontWeight: 700, color: P.sub, flex: 'none' }}>
                            {isSum
                              ? <ToolIcon name="sum" gap={P.pane} size={14} />
                              : 'abc'}
                          </span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                        </button>
                        <span style={{ display: 'inline-flex', color: P.sub, flex: 'none', padding: '0 4px' }} title="Drag">
                          <svg width="12" height="12" viewBox="0 0 256 256" aria-hidden="true">{[64, 128, 192].flatMap(y => [96, 160].map(x => <circle key={`${x}${y}`} cx={x} cy={y} r="14" fill="currentColor" />))}</svg>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ));
            })()}
            <div style={hint}>
              {surface === 'bad' ? 'Tick a field or drag it onto a visual. Column, bar, line and area charts show up to three number fields, each as a series.' : surface === 'learn' ? 'The data is fixed. You change how it is shown, not the numbers.' : 'The data is fixed. Learners change how it is shown, not the numbers.'}
            </div>
          </div>
        )}
      </div>
      {notePick && (() => {
        const t = visuals.find(x => x.id === notePick.id), sp = t?.kind === 'chart' ? V.spec(t) : null;
        if (!t || !sp) return null;
        // With series an item keeps its series colours, so the box offers only the note.
        const item = notePick.item, fill = sp.fills?.[item], pinnable = REF_TYPES.includes(sp.type), series = !!multiOf(m, t, sp);
        const mine = sp.noteOn === item, elsewhere = !mine && sp.note.trim() ? sp.noteOn : null;
        const setFill = (v: string) => { const fills = { ...(sp.fills || {}) }; if (fill === v) delete fills[item]; else fills[item] = v; V.setSpec(t, { fills }); };
        const sw = (v: string) => (v === 'grey' ? (dark ? '#4b515d' : '#c9ced6') : v || (dark ? '#338ced' : '#257de0'));
        const head: React.CSSProperties = { margin: 0, fontSize: 12.5, fontWeight: 600, color: P.sub };
        return (
          <div ref={noteRef} role="dialog" aria-label={item} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setNotePick(null); } }}
            style={{ position: 'fixed', zIndex: 120, left: Math.max(8, Math.min(notePick.x + 12, window.innerWidth - 280)), top: Math.max(8, Math.min(notePick.y + 12, window.innerHeight - (pinnable ? 250 : 140))),
              width: 268, boxSizing: 'border-box', padding: 12, borderRadius: 6, background: P.card, color: P.text, boxShadow: `0 6px 24px rgba(0,0,0,${dark ? 0.6 : 0.2})`, display: 'flex', flexDirection: 'column', gap: 8, fontFamily: PBFONT }}>
            {!series && <p style={head}>Colour of {item}</p>}
            {!series && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {FILLS.map(([v, name]) => (
                <button key={name} type="button" aria-label={name} title={name} aria-pressed={fill === v} onClick={() => setFill(v)}
                  style={swatchBtn(sw(v), fill === v, P.card)} />
              ))}
              <CustomSwatch value={fill ?? ''} onPick={v => V.setSpec(t, { fills: { ...(sp.fills || {}), [item]: v } })} surface={P.card} label={`Choose a custom colour for ${item}`} />
            </span>}
            {pinnable && (
              <>
                <p style={{ ...head, marginTop: series ? 0 : 4 }}>Note on {item}</p>
                <input aria-label={`Note on ${item}`} value={mine ? sp.note : ''} placeholder="Up 12% on Q2" maxLength={140}
                  onChange={e => V.setSpec(t, { note: e.target.value, noteOn: item })}
                  onKeyDown={e => { if (e.key === 'Enter') setNotePick(null); }} style={pInput} />
                {elsewhere !== null && <span style={{ fontSize: 12, lineHeight: '16px', color: P.sub }}>{elsewhere ? `A chart has one note. Typing here moves it from ${elsewhere}.` : 'A chart has one note. Typing here pins it to this item.'}</span>}
              </>
            )}
            <span style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              {pinnable && mine && sp.note.trim() && <button type="button" onClick={() => { V.setSpec(t, { note: '', noteOn: '' }); setNotePick(null); }}
                style={{ ...btn, height: 30, padding: '0 10px', borderRadius: 4, background: 'transparent', color: P.text, fontSize: 13 }}>Remove note</button>}
              <button type="button" onClick={() => setNotePick(null)}
                style={{ ...btn, height: 30, padding: '0 14px', borderRadius: 4, background: P.acc, color: '#252423', fontSize: 13, fontWeight: 600 }}>Done</button>
            </span>
          </div>
        );
      })()}
      {tourOn && <Tour steps={tourSteps} onClose={() => { setTourOn(false); setHelpDot(!tourFound()); }} P={P} accent={accent} />}
    </div>
  );
}
