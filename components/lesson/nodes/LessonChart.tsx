'use client';

// Chart: one chart, or two side by side, for teaching a point about chart design. The instructor clicks
// the block, then a chart, and formats it in the panel beside it, as the Excel sheet block does.

import { useEffect, useRef, useState, type DragEvent } from 'react';
import type React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { ChartBar, Eye, Minus, Plus, Table, X } from '@phosphor-icons/react';
import { THEME_ACCENT_COLORS } from '@/lib/theme-types';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { useLessonRuntime } from '@/components/lesson/LessonRuntimeContext';
import { MakeoverChart } from '@/components/ve/makeover/MakeoverChart';
import { ChartTable } from '@/components/Chart';
import { DataTab, padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { tableFileCells } from '@/lib/chart-file';
import { PICK, storyTheme } from '@/components/ve/chart-story/shared';
import {
  CHART_TYPES, FMT_L, MAX_COLUMNS, NO_AXIS, REF_TYPES, SHOW, SORT_L, TYPE_L, dataOf, tableFromCells,
  type MakeoverSpec, type MakeoverTable,
} from '@/lib/chart-makeover';
import {
  CHART_HEIGHT, HEIGHT_RANGE, MAX_NOTES, WIDTH_RANGE, clamp, lessonChartText, normalizeLessonChart, starterLessonChart,
  type LessonChartData, type LessonChartNote, type LessonChartPanel,
} from '@/lib/lesson-chart';

// The course editor's accent colours. Empty follows the course accent; anything else not listed is a custom colour.
const COURSE_TINTS = (Object.entries(THEME_ACCENT_COLORS) as [string, string][]).map(([k, v]) => [v, k[0].toUpperCase() + k.slice(1)] as const);
const tintOf = (hex: string) => COURSE_TINTS.find(([v]) => v.toLowerCase() === hex.toLowerCase())?.[0];

const COLOURS: [MakeoverSpec['colours'], string][] = [['one', 'Mono'], ['focus', 'Highlight'], ['rainbow', 'Multi']];
const SIZES: [MakeoverSpec['fontSize'], string][] = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];

const noop = () => {};
const PIE_LIKE: MakeoverSpec['type'][] = ['pie', 'donut', 'treemap'];

// Multi and extra series: the chart's own colour first, then the course colours that stay apart side by side.
const MANY = [THEME_ACCENT_COLORS.ocean, THEME_ACCENT_COLORS.amber, THEME_ACCENT_COLORS.forest, THEME_ACCENT_COLORS.rose];

/** A chart that fills its column. A chart with no colour of its own takes the course accent from the page,
 *  read once the block is laid out (a block just inserted is not on the page when it first renders). */
function FitChart({ panel: { spec, stacked, rest, also, moreNotes, hideAxis, subtitle, pieLabel }, table, dark, height, lit, onLit, onPick }: {
  panel: LessonChartPanel; table: MakeoverTable; dark: boolean; height: number;
  /** While authoring: a click on an item picks it for Colour one item. */
  onPick?: (item: string) => void;
  /** The item hovered in either chart of the block: a table row lights its marks in the chart beside it, and back. */
  lit: string | null; onLit: (item: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [accent, setAccent] = useState('');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWidth(Math.floor(el.clientWidth));
      setAccent(getComputedStyle(el).getPropertyValue('--lesson-accent-base').trim());
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = spec.tint || !accent ? spec : { ...spec, tint: accent };
  const data = dataOf({ id: 'c', kind: 'chart', w: 6, table: table.id }, table, s.type);
  // A table is the "which chart is honest" question's data table: a column per series, rows lit on hover.
  if (s.type === 'table') {
    const sub = subtitle ?? table.columns[0]?.unit ?? '';
    const rows = s.sort === 'data' ? table.rows : table.rows.slice().sort((p, q) => ((p.values[0] ?? 0) - (q.values[0] ?? 0)) * (s.sort === 'desc' ? -1 : 1));
    return (
      <div ref={ref} className="lesson-ch__plot lesson-ch__table" style={{ height }}>
        {s.title.trim() && <p className="lesson-ch__table-title">{s.title}</p>}
        {s.title.trim() && sub && <p className="lesson-ch__table-sub">{sub}</p>}
        <ChartTable rows={rows.map(r => ({ label: r.label, value: r.values[0] ?? 0, values: r.values }))} series={table.columns.length > 1 ? table.columns.map(c => c.name) : undefined}
          unit={table.columns[0]?.unit} labelName={table.cat || 'Label'} valueName={table.columns[0]?.name || 'Value'} dark={dark} hover={lit} onHover={onLit} />
      </div>
    );
  }
  return (
    <div ref={ref} className="lesson-ch__plot" style={{ height }}>
      {width > 0 && <MakeoverChart spec={s} data={data} dark={dark} width={width} height={height} lead={[s.tint, ...MANY]} fitAxis rest={rest} also={also} moreNotes={moreNotes} hideAxis={hideAxis} subtitle={subtitle} pieLabel={pieLabel} lit={lit} onLit={onLit} onPick={onPick}
        multi={table.columns.length > 1 ? { names: table.columns.map(c => c.name), vals: table.rows.map(r => r.values), stacked } : undefined} />}
    </div>
  );
}

function LessonChartView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const editable = editor.isEditable;
  const d = normalizeLessonChart(node.attrs.chart);
  const dark = useLessonRuntime()?.dark ?? false;
  const [active, setActive] = useState(false);
  const [preview, setPreview] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  const [fillPick, setFillPick] = useState('');
  const [dataOpen, setDataOpen] = useState(false);
  // The sheet as typed while the data window is open: empty cells stay empty until they are filled.
  const [sheet, setSheet] = useState<Cells | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const blockRef = useRef<HTMLDivElement>(null);
  const dataBtnRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  // The latest data, for an upload that finishes after other edits.
  const latest = useRef(d);
  latest.current = d;
  useEffect(() => {
    if (!editable || !active) return;
    const close = (event: MouseEvent) => {
      // The path, not contains(): a click on a caption swaps it for its input, so the target has already left the page.
      if (blockRef.current && event.composedPath().includes(blockRef.current)) return;
      setActive(false); setPreview(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [editable, active]);
  // The data window takes the focus while it is open and gives it back to Edit data when it closes.
  useEffect(() => {
    if (!dataOpen) return;
    modalRef.current?.querySelector<HTMLElement>('[role="grid"]')?.focus();
    const back = dataBtnRef.current;
    return () => back?.focus();
  }, [dataOpen]);
  const modalKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); setDataOpen(false); return; }
    if (e.key !== 'Tab' || !modalRef.current) return;
    const all = [...modalRef.current.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]')].filter(el => !el.hasAttribute('disabled') && el.offsetParent);
    const first = all[0], last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  const authoring = editable && active && !preview;

  const save = (next: LessonChartData) => updateAttributes({ chart: next });
  const shown = d.layout === 'one' ? [d.charts[0]] : d.charts;
  const at = Math.min(sel, shown.length - 1);
  const spec = d.charts[at].spec;
  const custom = spec.tint !== '' && !tintOf(spec.tint);
  const rest = d.charts[at].rest ?? '', restCustom = rest.startsWith('#') && !tintOf(rest);
  const setSpec = (patch: Partial<MakeoverSpec>) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? { ...c, spec: { ...c.spec, ...patch } } : c)) as LessonChartData['charts'] });
  const setCaption = (i: number, caption: string) => save({ ...d, charts: d.charts.map((c, k) => (k === i ? { ...c, caption: caption.slice(0, 80) } : c)) as LessonChartData['charts'] });
  const setStacked = (stacked: boolean) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? { ...c, stacked } : c)) as LessonChartData['charts'] });
  const setRest = (rest: string) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? { ...c, rest } : c)) as LessonChartData['charts'] });
  // Highlighted items and notes: the first stays in the spec (as a makeover chart has it), the rest on the panel.
  const setPanel = (f: (c: LessonChartPanel) => LessonChartPanel) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? f(c) : c)) as LessonChartData['charts'] });
  const lit = [spec.focus, ...(d.charts[at].also ?? [])].filter(Boolean);
  const setLit = (list: string[]) => {
    const inOrder = d.table.rows.map(r => r.label).filter(l => list.includes(l));
    setPanel(c => ({ ...c, also: inOrder.slice(1), spec: { ...c.spec, focus: inOrder[0] ?? '' } }));
  };
  const notes: LessonChartNote[] = [{ note: spec.note, on: spec.noteOn }, ...(d.charts[at].moreNotes ?? [])];
  const setNotes = (list: LessonChartNote[]) => {
    const [first = { note: '', on: '' }, ...more] = list;
    setPanel(c => ({ ...c, moreNotes: more, spec: { ...c.spec, note: first.note, noteOn: first.on } }));
  };
  const setLayout = (layout: LessonChartData['layout']) => { save({ ...d, layout }); if (layout === 'one') setSel(0); };
  // Pie, donut and treemap read only with a colour per item and their labels; a pie names its slices in the legend.
  const setType = (type: MakeoverSpec['type']) => setSpec({ type, ...(PIE_LIKE.includes(type) && spec.colours === 'one' ? { colours: 'rainbow', labels: true, legend: type !== 'treemap' || spec.legend } : {}) });

  const t = d.table, cols = t.columns;
  const items = t.rows.map(r => r.label).filter(Boolean);
  const setTable = (table: MakeoverTable) => save({ ...d, table });
  const cellsOf = (table: MakeoverTable): Cells => padCells(table.rows.map(r => [r.label, ...table.columns.map((_, j) => String(r.values[j] ?? 0))]), table.columns.length);
  const openData = () => { setSheet(cellsOf(t)); setUploaded(false); setUploadError(''); setDataOpen(true); };
  // A new table: highlights and notes follow renamed items and leave removed ones; a second series turns the legend on.
  const commit = (base: LessonChartData, table: MakeoverTable, renamed = new Map<string, string>(), patch: Partial<MakeoverSpec> = {}) => {
    const labels = new Set(table.rows.map(r => r.label));
    const fix = (l: string) => { const n = renamed.get(l) ?? l; return labels.has(n) ? n : ''; };
    const legend = table.columns.length > 1 && base.table.columns.length < 2;
    save({ ...base, table, charts: base.charts.map(c => {
      const lit = [...new Set([c.spec.focus, ...(c.also ?? [])].map(fix).filter(Boolean))];
      return { ...c, also: lit.slice(1), moreNotes: c.moreNotes?.map(n => ({ ...n, on: fix(n.on) })),
        spec: { ...c.spec, ...patch, focus: lit[0] || table.rows[0].label, noteOn: fix(c.spec.noteOn), ...(legend ? { legend: true } : {}) } };
    }) as LessonChartData['charts'] });
  };
  const setCells = (next: Cells) => {
    const was = sheet ?? [];
    setSheet(next);
    const rows = next.filter(r => r[0]?.trim()).map(r => ({ label: r[0].trim().slice(0, 80), values: cols.map((_, j) => Number(r[j + 1]) || 0) }));
    if (!rows.length) return;
    // Renames are read row by row in the sheet, so clearing one row never moves another row's highlight.
    const renamed = new Map<string, string>();
    next.forEach((r, i) => { const a = was[i]?.[0]?.trim(), b = r[0]?.trim(); if (a && b && a !== b) renamed.set(a, b.slice(0, 80)); });
    commit(d, { ...t, rows }, renamed);
  };
  const setHeader = (j: number, name: string) => setTable(j === 0 ? { ...t, cat: name } : { ...t, columns: cols.map((x, k) => (k === j - 1 ? { ...x, name } : x)) });
  const setSeries = (table: MakeoverTable, cells = cellsOf(table)) => { setSheet(cells); commit(d, table); };
  // A new series starts blank in the sheet; it draws as zero until it is filled.
  const addSeries = () => {
    const table = { ...t, columns: [...cols, { name: `Series ${cols.length + 1}`, unit: cols[0].unit }], rows: t.rows.map(r => ({ ...r, values: [...cols.map((_, c) => r.values[c] ?? 0), 0] })) };
    setSeries(table, padCells(t.rows.map(r => [r.label, ...cols.map((_, j) => String(r.values[j] ?? 0)), '']), table.columns.length));
  };
  const removeSeries = () => setSeries({ ...t, columns: cols.slice(0, -1), rows: t.rows.map(r => ({ ...r, values: r.values.slice(0, cols.length - 1) })) });
  // A file brings its own column names, units and series (up to three), and its name becomes the chart title.
  const importFile = async (f: File) => {
    setUploadError('');
    try {
      const table = tableFromCells(await tableFileCells(f), t.id, t.name);
      if (!table) { setUploadError('No rows with a label and a number were found in that file.'); return false; }
      setSheet(cellsOf(table));
      commit(latest.current, table, undefined, { title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120) });
      return true;
    } catch {
      setUploadError('That file could not be read. Try a CSV or an .xlsx file.');
      return false;
    }
  };

  const axis = !NO_AXIS.includes(spec.type);
  // A pie or donut whose labels name each slice needs no legend: the labels sit around it.
  const round = spec.type === 'pie' || spec.type === 'donut', named = round && spec.labels && !!d.charts[at].pieLabel;
  const pinnable = REF_TYPES.includes(spec.type);
  // Items an axis cut above them leaves without a bar.
  const hidden = axis && spec.axisMin > 0 ? t.rows.filter(r => r.values.some(v => v < spec.axisMin)).map(r => r.label) : [];
  // The size while the corner is dragged; it saves when the drag ends.
  const [size, setSize] = useState<{ h: number; w: number } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const endResize = useRef<(() => void) | null>(null);
  useEffect(() => () => endResize.current?.(), []);
  const one = d.layout === 'one';
  const height = size?.h ?? d.height ?? CHART_HEIGHT[d.layout];
  const width = size?.w ?? d.width ?? 50;
  const saveSize = (h: number, w: number) => save({ ...d, height: clamp(h, HEIGHT_RANGE), ...(one ? { width: clamp(w, WIDTH_RANGE) } : {}) });
  // Down and up change the height of every chart in the block; with one chart, left and right change its width too.
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, y0 = e.clientY, h0 = height, w0 = width, span = (gridRef.current?.clientWidth ?? 800) + 16;
    let last = { h: h0, w: w0 };
    const move = (ev: PointerEvent) => {
      last = { h: clamp(h0 + ev.clientY - y0, HEIGHT_RANGE), w: one ? clamp(w0 + (ev.clientX - x0) / span * 100, WIDTH_RANGE) : w0 };
      setSize(last);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      endResize.current = null; setSize(null);
    };
    const up = () => { stop(); saveSize(last.h, last.w); };
    const cancel = () => stop();
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    endResize.current = stop;
  };
  const resizeKey = (e: React.KeyboardEvent) => {
    const dh = e.key === 'ArrowDown' ? 20 : e.key === 'ArrowUp' ? -20 : 0, dw = one ? (e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0) : 0;
    if (!dh && !dw) return;
    e.preventDefault(); saveSize(height + dh, width + dw);
  };
  const fillItem = items.includes(fillPick) ? fillPick : items[0] ?? '';
  const fill = spec.fills[fillItem] ?? '';
  const fillCustom = !!fill && fill !== 'grey' && !tintOf(fill);
  const setFill = (v: string) => { const f = { ...spec.fills }; if (v) f[fillItem] = v; else delete f[fillItem]; setSpec({ fills: f }); };
  const markWord = spec.type === 'line' || spec.type === 'area' || spec.type === 'scatter' ? 'point' : spec.type === 'pie' || spec.type === 'donut' ? 'slice' : spec.type === 'treemap' ? 'tile' : 'bar';

  return (
    <NodeViewWrapper ref={blockRef} className="lesson-ch-block" data-idle={editable && !active ? 'true' : 'false'} contentEditable={false}
      onMouseDownCapture={() => editable && setActive(true)} onFocusCapture={() => editable && setActive(true)}
      // Nothing in the block is dragged: a press and move in a field selects its text, never carries it into the lesson.
      onDragStartCapture={(e: DragEvent) => e.preventDefault()}>
      {editable && active && (
        <div className="lesson-ch__bar">
          <span className="lesson-ch__name"><ChartBar weight="duotone" width={15} height={15} aria-hidden="true" /> Chart</span>
          {!preview && (
            <>
              <div className="lesson-ch__seg lesson-ch__seg--bar" role="group" aria-label="Layout">
                <button type="button" data-on={d.layout === 'one'} aria-pressed={d.layout === 'one'} onClick={() => setLayout('one')}>One chart</button>
                <button type="button" data-on={d.layout === 'two'} aria-pressed={d.layout === 'two'} onClick={() => setLayout('two')}>Two side by side</button>
              </div>
              <button ref={dataBtnRef} type="button" className="lesson-ch__tool" onClick={openData}><Table weight="bold" width={13} height={13} aria-hidden="true" /> Edit data</button>
            </>
          )}
          <button type="button" className="lesson-ch__tool" data-on={preview} aria-pressed={preview} onClick={() => setPreview(p => !p)}>
            <Eye weight="bold" width={13} height={13} aria-hidden="true" /> Learner view
          </button>
          <span className="lesson-ch__spacer" />
          <NodeDeleteButton editor={editor} getPos={getPos} nodeSize={node.nodeSize} label="Chart" />
        </div>
      )}

      <div className="lesson-ch__layout" data-panel={authoring ? 'true' : 'false'}>
        <div className="lesson-ch">
          <div ref={gridRef} className="lesson-ch__grid" data-cols={shown.length} style={one ? { '--ch-f': width / 100 } as React.CSSProperties : undefined}>
            {shown.map((c, i) => (
              <figure key={i} className="lesson-ch__panel" data-sel={authoring && at === i ? 'true' : undefined}
                onMouseDownCapture={() => authoring && setSel(i)}>
                {authoring
                  ? <input className="lesson-ch__caption lesson-ch__caption--input" value={c.caption} placeholder={i === 0 ? 'Caption, for example Axis starts at 45' : 'Caption, for example Axis starts at zero'}
                      aria-label={`Caption for chart ${i + 1}`} onChange={e => setCaption(i, e.target.value)} onFocus={() => setSel(i)} />
                  : c.caption && <figcaption className="lesson-ch__caption">{c.caption}</figcaption>}
                <FitChart panel={c} table={t} dark={dark} height={height} lit={hovered} onLit={setHovered}
                  onPick={authoring && t.columns.length === 1 && c.spec.type !== 'table' ? l => { setSel(i); setFillPick(l); } : undefined} />
                {authoring && (
                  <span className="lesson-ch__resize" role="slider" tabIndex={0} aria-label="Chart size" data-one={one}
                    aria-valuemin={HEIGHT_RANGE[0]} aria-valuemax={HEIGHT_RANGE[1]} aria-valuenow={height}
                    aria-valuetext={`${height} px high${one ? `, ${width}% of the width` : ''}`}
                    title={one ? 'Drag to resize' : 'Drag to change the height'} onPointerDown={startResize} onKeyDown={resizeKey} />
                )}
              </figure>
            ))}
          </div>
          {authoring
            ? <textarea className="lesson-ch__takeaway lesson-ch__takeaway--input" rows={1} value={d.takeaway} placeholder="What learners should take from this (optional)" aria-label="Takeaway"
                ref={el => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } }}
                onChange={e => save({ ...d, takeaway: e.target.value.replace(/\n/g, ' ').slice(0, 240) })} />
            : d.takeaway && <p className="lesson-ch__takeaway">{d.takeaway}</p>}
          {!authoring && !spec.labels && spec.type !== 'table' && <p className="lesson-ch__hint">Hover or tap a {markWord} to see its value.</p>}
        </div>

        {authoring && (
          <aside className="lesson-ch__side" aria-label="Format chart">
            {d.layout === 'two'
              ? <div className="lesson-ch__seg" role="group" aria-label="Chart to format">
                  {[0, 1].map(i => <button key={i} type="button" data-on={at === i} aria-pressed={at === i} onClick={() => setSel(i)}>Chart {i + 1}</button>)}
                </div>
              : <p className="lesson-ch__side-title">Format the chart</p>}

            <label className="lesson-ch__field"><span>Chart type</span>
              <select value={spec.type} onChange={e => setType(e.target.value as MakeoverSpec['type'])}>
                {CHART_TYPES.map(k => <option key={k} value={k}>{TYPE_L[k]}</option>)}
              </select>
            </label>
            {cols.length > 1 && (spec.type === 'column' || spec.type === 'bar') && (
              <div className="lesson-ch__group">
                <p className="lesson-ch__label">Series</p>
                <div className="lesson-ch__seg" role="group" aria-label="Series">
                  <button type="button" data-on={!d.charts[at].stacked} aria-pressed={!d.charts[at].stacked} onClick={() => setStacked(false)}>Clustered</button>
                  <button type="button" data-on={d.charts[at].stacked} aria-pressed={d.charts[at].stacked} onClick={() => setStacked(true)}>Stacked</button>
                </div>
              </div>
            )}
            <label className="lesson-ch__field"><span>Chart title</span>
              <input value={spec.title} placeholder="No title" onChange={e => setSpec({ title: e.target.value.slice(0, 120) })} />
            </label>
            {/* The line under the title starts as the unit; cleared, it is hidden. */}
            {spec.title.trim() && (
              <label className="lesson-ch__field"><span>Subtitle</span>
                <input value={d.charts[at].subtitle ?? cols[0]?.unit ?? ''} placeholder="No subtitle" onChange={e => setPanel(c => ({ ...c, subtitle: e.target.value.slice(0, 120) }))} />
              </label>
            )}
            {axis && (
              <label className="lesson-ch__field"><span>Axis starts at</span>
                <input type="number" value={spec.axisMin} onChange={e => setSpec({ axisMin: Number(e.target.value) || 0 })} />
              </label>
            )}
            {hidden.length > 0 && (
              <p className="lesson-ch__warn" role="status">
                {hidden.length > 1 ? `${hidden.slice(0, -1).join(', ')} and ${hidden[hidden.length - 1]} are` : `${hidden[0]} is`} below {spec.axisMin} and {hidden.length > 1 ? 'are' : 'is'} hidden.
              </p>
            )}
            <label className="lesson-ch__field"><span>Order</span>
              <select value={spec.sort} onChange={e => setSpec({ sort: e.target.value as MakeoverSpec['sort'] })}>
                {Object.entries(SORT_L).map(([k, l]) => <option key={k} value={k}>{l[0].toUpperCase() + l.slice(1)}</option>)}
              </select>
            </label>

            {/* A table shows its rows and numbers only: colours, notes and chart settings do not apply to it. */}
            {spec.type !== 'table' && (<>
            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Colours</p>
              <div className="lesson-ch__seg lesson-ch__seg--3" role="group" aria-label="Colours">
                {COLOURS.map(([k, l]) => <button key={k} type="button" data-on={spec.colours === k} aria-pressed={spec.colours === k}
                  onClick={() => setSpec({ colours: k, ...(k === 'focus' && !spec.focus ? { focus: items[0] ?? '' } : {}) })}>{l}</button>)}
              </div>
              {spec.colours === 'focus' && (
                <div className="lesson-ch__field" role="group" aria-label="Highlighted items"><span>Highlighted items</span>
                  <div className="lesson-ch__checks">
                    {items.map(l => {
                      const on = lit.includes(l);
                      return (
                        <label key={l} className="lesson-ch__check" title={l}>
                          {/* The last ticked item stays: with none, the whole chart would be grey. */}
                          <input type="checkbox" checked={on} disabled={on && lit.length === 1} onChange={e => setLit(e.target.checked ? [...lit, l] : lit.filter(x => x !== l))} />
                          <span>{l}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              {spec.colours === 'focus' && cols.length === 1 && <p className="lesson-ch__label">Highlight colour</p>}
              {spec.colours !== 'rainbow' && (
                <div className="lesson-ch__swatches" role="group" aria-label="Colour">
                    {[['', 'Course accent'] as const, ...COURSE_TINTS].map(([v, name]) => (
                      <button key={name} type="button" aria-label={name} title={name} data-on={spec.tint === v} aria-pressed={spec.tint === v} data-course={!v || undefined}
                        style={{ background: v || 'var(--lesson-accent-base)' }} onClick={() => setSpec({ tint: v })} />
                    ))}
                    <label className="lesson-ch__custom" title="Custom colour" data-on={custom}
                      style={{ background: custom ? spec.tint : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)' }}>
                      {!custom && <span className="lesson-ch__custom-dot"><Plus size={10} weight="bold" /></span>}
                      <input type="color" aria-label="Choose a custom colour" value={spec.tint || PICK} onChange={e => setSpec({ tint: tintOf(e.target.value) ?? e.target.value })} />
                    </label>
                </div>
              )}
              {spec.colours === 'focus' && cols.length === 1 && (<>
                <p className="lesson-ch__label">Other items</p>
                <div className="lesson-ch__swatches" role="group" aria-label="Other items colour">
                  <button type="button" aria-label="Grey" title="Grey" data-on={rest === ''} aria-pressed={rest === ''}
                    style={{ background: dark ? '#4b515d' : '#c9ced6' }} onClick={() => setRest('')} />
                  <button type="button" aria-label="Light" title="Light" data-on={rest === 'light'} aria-pressed={rest === 'light'}
                    style={{ background: `color-mix(in srgb, ${spec.tint || 'var(--lesson-accent-base)'} 38%, var(--lb-card))` }} onClick={() => setRest('light')} />
                  {COURSE_TINTS.map(([v, name]) => (
                    <button key={name} type="button" aria-label={name} title={name} data-on={rest === v} aria-pressed={rest === v}
                      style={{ background: v }} onClick={() => setRest(v)} />
                  ))}
                  <label className="lesson-ch__custom" title="Custom colour" data-on={restCustom}
                    style={{ background: restCustom ? rest : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)' }}>
                    {!restCustom && <span className="lesson-ch__custom-dot"><Plus size={10} weight="bold" /></span>}
                    <input type="color" aria-label="Choose a custom colour for the other items" value={rest.startsWith('#') ? rest : PICK} onChange={e => setRest(tintOf(e.target.value) ?? e.target.value)} />
                  </label>
                </div>
              </>)}
              {/* Colour one item, over the Colours setting. With several series each series keeps its colour. */}
              {cols.length === 1 && (<>
                <p className="lesson-ch__label">Colour one item</p>
                <label className="lesson-ch__field"><span>Item</span>
                  <select value={fillItem} onChange={e => setFillPick(e.target.value)}>
                    {items.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <div className="lesson-ch__swatches" role="group" aria-label={`Colour for ${fillItem}`}>
                  <button type="button" aria-label="Chart colour" title="Chart colour" data-on={!fill} aria-pressed={!fill} data-course
                    style={{ background: spec.tint || 'var(--lesson-accent-base)' }} onClick={() => setFill('')} />
                  {COURSE_TINTS.map(([v, name]) => (
                    <button key={name} type="button" aria-label={name} title={name} data-on={fill === v} aria-pressed={fill === v}
                      style={{ background: v }} onClick={() => setFill(v)} />
                  ))}
                  <button type="button" aria-label="Grey" title="Grey" data-on={fill === 'grey'} aria-pressed={fill === 'grey'}
                    style={{ background: dark ? '#4b515d' : '#c9ced6' }} onClick={() => setFill('grey')} />
                  <label className="lesson-ch__custom" title="Custom colour" data-on={fillCustom}
                    style={{ background: fillCustom ? fill : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)' }}>
                    {!fillCustom && <span className="lesson-ch__custom-dot"><Plus size={10} weight="bold" /></span>}
                    <input type="color" aria-label={`Choose a custom colour for ${fillItem}`} value={fillCustom ? fill : PICK} onChange={e => setFill(tintOf(e.target.value) ?? e.target.value)} />
                  </label>
                </div>
                <p className="lesson-ch__label">Or click a {markWord} on the chart to pick it.</p>
                {Object.keys(spec.fills).length > 0 && (
                  <button type="button" className="lesson-ch__tool" onClick={() => setSpec({ fills: {} })}>Clear item colours</button>
                )}
              </>)}
            </div>

            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Annotation</p>
              {notes.map((n, i) => {
                const put = (patch: Partial<LessonChartNote>) => setNotes(notes.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <div key={i} className="lesson-ch__note">
                    {notes.length > 1 && (
                      <div className="lesson-ch__note-head">
                        <span>Note {i + 1}</span>
                        <button type="button" aria-label={`Remove note ${i + 1}`} title="Remove note" onClick={() => setNotes(notes.filter((_, j) => j !== i))}><X size={12} weight="bold" /></button>
                      </div>
                    )}
                    <textarea rows={2} value={n.note} placeholder="For example: Up 12% on Q2" aria-label={`Annotation ${i + 1}`}
                      onChange={e => put({ note: e.target.value.slice(0, 140), ...(!n.on && pinnable ? { on: lit[i] || items[0] || '' } : {}) })} />
                    {n.note.trim() && pinnable && (
                      <label className="lesson-ch__field"><span>Pinned to</span>
                        <select value={n.on} onChange={e => put({ on: e.target.value })}>
                          <option value="">Free on the chart</option>
                          {items.map(l => <option key={l} value={l}>{l}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                );
              })}
              {pinnable && notes.length < MAX_NOTES && notes[notes.length - 1].note.trim() && (
                <button type="button" className="lesson-ch__tool lesson-ch__add" onClick={() => setNotes([...notes, { note: '', on: [...lit, ...items].find(l => !notes.some(x => x.on === l)) ?? '' }])}>
                  <Plus weight="bold" width={12} height={12} aria-hidden="true" /> Add a note
                </button>
              )}
            </div>

            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Show</p>
              <div className="lesson-ch__checks">
                {SHOW.filter(([k]) => (k === 'markers' ? spec.type === 'line' || spec.type === 'area' : k === 'grid' || k === 'axisTitles' ? axis : k === 'legend' ? !named : true)).map(([k, l]) => (
                  <label key={k} className="lesson-ch__check">
                    <input type="checkbox" checked={!!spec[k]} onChange={e => setSpec({ [k]: e.target.checked })} /> {l}
                  </label>
                ))}
                {axis && spec.type !== 'scatter' && (
                  <label className="lesson-ch__check">
                    <input type="checkbox" checked={!d.charts[at].hideAxis} onChange={e => setPanel(c => ({ ...c, hideAxis: !e.target.checked }))} /> {spec.type === 'bar' ? 'X-axis' : 'Y-axis'}
                  </label>
                )}
              </div>
              {round && spec.labels && (
                <label className="lesson-ch__field"><span>Label shows</span>
                  <select value={d.charts[at].pieLabel ?? ''} onChange={e => { const v = e.target.value; setPanel(c => ({ ...c, pieLabel: v === 'catPct' || v === 'catVal' ? v : undefined })); }}>
                    <option value="">Percent</option>
                    <option value="catPct">Category and percent</option>
                    <option value="catVal">Category and value</option>
                  </select>
                </label>
              )}
              {spec.labels && (spec.type === 'column' || spec.type === 'bar' || spec.type === 'waterfall') && (
                <div className="lesson-ch__field"><span>Labels sit</span>
                  <div className="lesson-ch__seg" role="group" aria-label="Labels sit">
                    {(['outside', 'inside'] as const).map(k => <button key={k} type="button" data-on={spec.labelPos === k} aria-pressed={spec.labelPos === k} onClick={() => setSpec({ labelPos: k })}>{k === 'outside' ? 'Outside' : 'Inside'}</button>)}
                  </div>
                </div>
              )}
              {spec.legend && !round && (
                <div className="lesson-ch__field"><span>Legend</span>
                  <div className="lesson-ch__seg" role="group" aria-label="Legend position">
                    {(['top', 'bottom'] as const).map(k => <button key={k} type="button" data-on={spec.legendPos === k} aria-pressed={spec.legendPos === k} onClick={() => setSpec({ legendPos: k })}>{k === 'top' ? 'Top' : 'Bottom'}</button>)}
                  </div>
                </div>
              )}
              {(spec.type === 'line' || spec.type === 'area') && (
                <div className="lesson-ch__field"><span>Line width</span>
                  <div className="lesson-ch__seg lesson-ch__seg--3" role="group" aria-label="Line width">
                    {(['thin', 'medium', 'thick'] as const).map(k => <button key={k} type="button" data-on={spec.lineW === k} aria-pressed={spec.lineW === k} onClick={() => setSpec({ lineW: k })}>{k[0].toUpperCase() + k.slice(1)}</button>)}
                  </div>
                </div>
              )}
            </div>

            {pinnable && (
              <div className="lesson-ch__group">
                <label className="lesson-ch__field"><span>Reference line</span>
                  <select value={spec.refLine} onChange={e => setSpec({ refLine: e.target.value as MakeoverSpec['refLine'] })}>
                    <option value="none">None</option><option value="average">Average</option><option value="value">A value I set</option>
                  </select>
                </label>
                {spec.refLine === 'value' && (
                  <label className="lesson-ch__field"><span>Value</span>
                    <input type="number" value={spec.refValue} onChange={e => setSpec({ refValue: Number(e.target.value) || 0 })} />
                  </label>
                )}
                {spec.refLine !== 'none' && (
                  <label className="lesson-ch__field"><span>Line name</span>
                    <input value={spec.refLabel} placeholder={spec.refLine === 'average' ? 'Average' : 'Target'} onChange={e => setSpec({ refLabel: e.target.value.slice(0, 40) })} />
                  </label>
                )}
              </div>
            )}

            <label className="lesson-ch__field"><span>Numbers</span>
              <select value={spec.fmt} onChange={e => setSpec({ fmt: e.target.value as MakeoverSpec['fmt'] })}>
                {Object.entries(FMT_L).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Text size</p>
              <div className="lesson-ch__seg lesson-ch__seg--3" role="group" aria-label="Text size">
                {SIZES.map(([k, l]) => <button key={k} type="button" data-on={spec.fontSize === k} aria-pressed={spec.fontSize === k} onClick={() => setSpec({ fontSize: k })}>{l}</button>)}
              </div>
            </div>
            </>)}
          </aside>
        )}
      </div>

      {dataOpen && (
        <div ref={modalRef} className="lesson-ch__modal" role="dialog" aria-modal="true" aria-label="Chart data" onKeyDown={modalKey}
          onMouseDown={e => { if (e.target === e.currentTarget) setDataOpen(false); }}>
          <div className="lesson-ch__modal-card">
            <div className="lesson-ch__modal-head">
              <p className="lesson-ch__modal-title">Chart data</p>
              <button type="button" className="lesson-ch__icon" aria-label="Close" onClick={() => setDataOpen(false)}><X weight="bold" width={14} height={14} /></button>
            </div>
            {sheet && <DataTab t={storyTheme(dark, PICK)} cells={sheet} setCells={setCells} series={cols.map(c => c.name)} labelName={t.cat} setSel={noop} onHeader={setHeader}
              source={{ label: 'Type or paste', menuLabel: 'Type or paste', sub: 'Into the sheet', reset: noop }} uploaded={uploaded} setUploaded={setUploaded} onUpload={importFile} uploadError={uploadError} />}
            <div className="lesson-ch__modal-row">
              <button type="button" className="lesson-ch__tool" disabled={cols.length >= MAX_COLUMNS} onClick={addSeries}><Plus weight="bold" width={12} height={12} aria-hidden="true" /> Series</button>
              {cols.length > 1 && <button type="button" className="lesson-ch__tool" onClick={removeSeries}><Minus weight="bold" width={12} height={12} aria-hidden="true" /> Remove {cols[cols.length - 1].name || 'the last series'}</button>}
              <label className="lesson-ch__field lesson-ch__field--inline"><span>Unit</span>
                <input value={cols[0].unit} placeholder="For example GHS thousand" onChange={e => setTable({ ...t, columns: cols.map(x => ({ ...x, unit: e.target.value.slice(0, 60) })) })} />
              </label>
            </div>
            <div className="lesson-ch__modal-actions">
              <button type="button" className="lesson-ch__tool lesson-ch__tool--primary" onClick={() => setDataOpen(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const LessonChart = Node.create({
  name: 'lessonChart',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      chart: {
        default: starterLessonChart(),
        parseHTML: (el) => { try { return normalizeLessonChart(JSON.parse(el.getAttribute('data-chart') || 'null')); } catch { return starterLessonChart(); } },
        renderHTML: (attrs) => ({ 'data-chart': JSON.stringify(attrs.chart) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-lesson-chart]' }];
  },

  // Legacy fallback for surfaces that only keep sanitized HTML: the captions and data as text.
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-lesson-chart': '' }), ['pre', lessonChartText(normalizeLessonChart(node.attrs.chart))]];
  },

  // The block handles its own events, so the lesson editor never treats a drag or a click in its fields as its own.
  addNodeView() {
    return ReactNodeViewRenderer(LessonChartView, { stopEvent: () => true });
  },
});

/** Inserted from the lesson insert menu: the axis lesson, ready to edit. */
export const LESSON_CHART_STARTER = { type: 'lessonChart', attrs: { chart: starterLessonChart() } };
