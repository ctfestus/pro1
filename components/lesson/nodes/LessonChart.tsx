'use client';

// Chart: one chart, or two side by side, for teaching a point about chart design (axis from zero,
// a note, one item highlighted). Learners look and hover for values; nothing is marked. In the
// editor the instructor clicks the block, then a chart, and formats it in the panel beside it, as
// the Excel sheet block does. Data rules live in lib/lesson-chart.ts; charts are drawn by the chart
// makeover's MakeoverChart.

import { useEffect, useRef, useState, type DragEvent } from 'react';
import type React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { ChartBar, Eye, Minus, Plus, Table, X } from '@phosphor-icons/react';
import { THEME_ACCENT_COLORS } from '@/lib/theme-types';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { useLessonRuntime } from '@/components/lesson/LessonRuntimeContext';
import { MakeoverChart } from '@/components/ve/makeover/MakeoverChart';
import { DataTab, padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { tableFileCells } from '@/lib/chart-file';
import { storyTheme } from '@/components/ve/chart-story/shared';
import {
  CHART_TYPES, FMT_L, MAX_COLUMNS, NO_AXIS, REF_TYPES, SHOW, SORT_L, TYPE_L, dataOf, tableFromCells,
  type MakeoverSpec, type MakeoverTable,
} from '@/lib/chart-makeover';
import { CHART_HEIGHT, HEIGHT_RANGE, WIDTH_RANGE, clamp, lessonChartText, normalizeLessonChart, starterLessonChart, type LessonChartData } from '@/lib/lesson-chart';

// The course editor's accent colours. Empty follows the course accent; anything else not listed is a custom colour.
const COURSE_TINTS = (Object.entries(THEME_ACCENT_COLORS) as [string, string][]).map(([k, v]) => [v, k[0].toUpperCase() + k.slice(1)] as const);
const TINT_BLUE = '#257de0';
const PICKED = new Set<string>(COURSE_TINTS.map(([v]) => v));

function Swatch({ name, colour, on, onPick, course }: { name: string; colour: string; on: boolean; onPick: () => void; course?: boolean }) {
  return <button type="button" aria-label={name} title={name} data-on={on} aria-pressed={on} data-course={course || undefined} style={{ background: colour }} onClick={onPick} />;
}

const COLOURS: [MakeoverSpec['colours'], string][] = [['one', 'One colour'], ['focus', 'Highlight one'], ['rainbow', 'Many colours']];
const SIZES: [MakeoverSpec['fontSize'], string][] = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];

/** A chart that fills its column: it measures its width and redraws when the column changes. */
const BLUE = '#3E93FF';
const noop = () => {};

// Many colours and extra series: the chart's own colour first, then the course colours that stay apart side by side.
const MANY = [THEME_ACCENT_COLORS.ocean, THEME_ACCENT_COLORS.amber, THEME_ACCENT_COLORS.forest, THEME_ACCENT_COLORS.rose];

function FitChart({ spec, table, stacked, dark, height }: { spec: MakeoverSpec; table: MakeoverTable; stacked: boolean; dark: boolean; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const data = dataOf({ id: 'c', kind: 'chart', w: 6, table: table.id }, table, spec.type);
  return (
    <div ref={ref} className="lesson-ch__plot" style={{ height }}>
      {width > 0 && <MakeoverChart spec={spec} data={data} dark={dark} width={width} height={height} lead={[spec.tint, ...MANY]}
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
  const [sel, setSel] = useState(0);
  const [dataOpen, setDataOpen] = useState(false);
  // The sheet as typed while the data window is open: empty cells stay empty until they are filled.
  const [sheet, setSheet] = useState<Cells | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const blockRef = useRef<HTMLDivElement>(null);
  // The course accent, as the lesson sets it on its container: a chart with no colour of its own wears it.
  const [accent, setAccent] = useState('');
  useEffect(() => {
    // Read once from the page's CSS: the accent lives in a style, not in React state.
    if (blockRef.current) setAccent(getComputedStyle(blockRef.current).getPropertyValue('--lesson-accent-base').trim());
  }, []);
  useEffect(() => {
    if (!editable || !active) return;
    const close = (event: MouseEvent) => {
      // The path, not contains(): a click on a caption swaps it for its input, so the target has already left the page.
      const path = event.composedPath();
      if ((blockRef.current && path.includes(blockRef.current)) || path.some(n => (n as Element).classList?.contains('lesson-ch__modal'))) return;
      setActive(false); setPreview(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [editable, active]);
  const authoring = editable && active && !preview;

  const save = (next: LessonChartData) => updateAttributes({ chart: next });
  const shown = d.layout === 'one' ? [d.charts[0]] : d.charts;
  const at = Math.min(sel, shown.length - 1);
  const spec = d.charts[at].spec;
  const custom = spec.tint !== '' && !PICKED.has(spec.tint);
  const setSpec = (patch: Partial<MakeoverSpec>) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? { ...c, spec: { ...c.spec, ...patch } } : c)) as LessonChartData['charts'] });
  const setCaption = (i: number, caption: string) => save({ ...d, charts: d.charts.map((c, k) => (k === i ? { ...c, caption: caption.slice(0, 80) } : c)) as LessonChartData['charts'] });
  // A new second chart starts as a copy of the first, so the instructor changes only the one thing being taught.
  const setStacked = (stacked: boolean) => save({ ...d, charts: d.charts.map((c, i) => (i === at ? { ...c, stacked } : c)) as LessonChartData['charts'] });
  const setLayout = (layout: LessonChartData['layout']) => {
    const fresh = layout === 'two' && !d.charts[1].caption && JSON.stringify(d.charts[1].spec) === JSON.stringify(d.charts[0].spec);
    save({ ...d, layout, charts: fresh ? [d.charts[0], { ...d.charts[0], caption: '', spec: { ...d.charts[0].spec } }] : d.charts });
    if (layout === 'one') setSel(0);
  };

  const t = d.table, cols = t.columns.length ? t.columns : [{ name: 'Value', unit: '' }];
  const items = t.rows.map(r => r.label).filter(Boolean);
  const setTable = (table: MakeoverTable) => save({ ...d, table });
  const cellsOf = (table: MakeoverTable): Cells => padCells(table.rows.map(r => [r.label, ...table.columns.map((_, j) => String(r.values[j] ?? 0))]), table.columns.length);
  const openData = () => { setSheet(cellsOf(t)); setUploaded(false); setUploadError(''); setDataOpen(true); };
  // The sheet's filled rows become the table. A renamed row keeps its highlight and its note.
  const setCells = (next: Cells) => {
    setSheet(next);
    const rows = next.filter(r => r[0]?.trim()).map(r => ({ label: r[0].trim().slice(0, 80), values: cols.map((_, j) => Number(r[j + 1]) || 0) }));
    if (!rows.length) return;
    const renamed = new Map(t.rows.map((r, i) => [r.label, rows[i]?.label ?? r.label]));
    const charts = d.charts.map(c => ({ ...c, spec: { ...c.spec, focus: renamed.get(c.spec.focus) ?? c.spec.focus, noteOn: renamed.get(c.spec.noteOn) ?? c.spec.noteOn } })) as LessonChartData['charts'];
    save({ ...d, table: { ...t, rows }, charts });
  };
  const setHeader = (j: number, name: string) => setTable(j === 0 ? { ...t, cat: name } : { ...t, columns: cols.map((x, k) => (k === j - 1 ? { ...x, name } : x)) });
  // A second series turns the legend on, so learners can tell the series apart.
  const setSeries = (table: MakeoverTable) => {
    setSheet(cellsOf(table));
    save({ ...d, table, charts: (table.columns.length > 1 && t.columns.length < 2 ? d.charts.map(c => ({ ...c, spec: { ...c.spec, legend: true } })) : d.charts) as LessonChartData['charts'] });
  };
  const addSeries = () => setSeries({ ...t, columns: [...cols, { name: `Series ${cols.length + 1}`, unit: cols[0].unit }], rows: t.rows.map(r => ({ ...r, values: [...cols.map((_, c) => r.values[c] ?? 0), 0] })) });
  // A file brings its own column names and series (up to three); the unit stays unless the header names one.
  const importFile = async (f: File) => {
    setUploadError('');
    try {
      const next = tableFromCells(await tableFileCells(f), t.id, t.name);
      if (!next) { setUploadError('No rows with a label and a number were found in that file.'); return false; }
      const labels = next.rows.map(r => r.label);
      const keep = (l: string) => (labels.includes(l) ? l : '');
      const table = { ...next, columns: next.columns.map(c => ({ ...c, unit: c.unit || cols[0].unit })) };
      setSheet(cellsOf(table));
      save({ ...d, table, charts: d.charts.map(c => ({ ...c, spec: { ...c.spec, focus: keep(c.spec.focus) || labels[0], noteOn: keep(c.spec.noteOn), legend: c.spec.legend || table.columns.length > 1 } })) as LessonChartData['charts'] });
      return true;
    } catch {
      setUploadError('That file could not be read. Try a CSV or an .xlsx file.');
      return false;
    }
  };
  const removeSeries = () => setSeries({ ...t, columns: cols.slice(0, -1), rows: t.rows.map(r => ({ ...r, values: r.values.slice(0, cols.length - 1) })) });


  const axis = !NO_AXIS.includes(spec.type);
  const pinnable = REF_TYPES.includes(spec.type);
  // The size while the corner is dragged; it saves when the drag ends.
  const [size, setSize] = useState<{ h: number; w: number } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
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
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); saveSize(last.h, last.w); setSize(null); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const resizeKey = (e: React.KeyboardEvent) => {
    const dh = e.key === 'ArrowDown' ? 20 : e.key === 'ArrowUp' ? -20 : 0, dw = one ? (e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0) : 0;
    if (!dh && !dw) return;
    e.preventDefault(); saveSize(height + dh, width + dw);
  };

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
              <button type="button" className="lesson-ch__tool" onClick={openData}><Table weight="bold" width={13} height={13} aria-hidden="true" /> Edit data</button>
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
                <FitChart spec={c.spec.tint || !accent ? c.spec : { ...c.spec, tint: accent }} table={t} stacked={c.stacked} dark={dark} height={height} />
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
            ? <input className="lesson-ch__takeaway lesson-ch__takeaway--input" value={d.takeaway} placeholder="What learners should take from this (optional)" aria-label="Takeaway"
                onChange={e => save({ ...d, takeaway: e.target.value.slice(0, 240) })} />
            : d.takeaway && <p className="lesson-ch__takeaway">{d.takeaway}</p>}
          {!authoring && <p className="lesson-ch__hint">Hover a {spec.type === 'line' || spec.type === 'area' || spec.type === 'scatter' ? 'point' : 'bar'} to see its value.</p>}
        </div>

        {authoring && (
          <aside className="lesson-ch__side" aria-label="Format chart">
            {d.layout === 'two'
              ? <div className="lesson-ch__seg" role="group" aria-label="Chart to format">
                  {[0, 1].map(i => <button key={i} type="button" data-on={at === i} aria-pressed={at === i} onClick={() => setSel(i)}>Chart {i + 1}</button>)}
                </div>
              : <p className="lesson-ch__side-title">Format the chart</p>}

            <label className="lesson-ch__field"><span>Chart type</span>
              <select value={spec.type} onChange={e => setSpec({ type: e.target.value as MakeoverSpec['type'] })}>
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
            {axis && (
              <label className="lesson-ch__field"><span>Axis starts at</span>
                <input type="number" value={spec.axisMin} onChange={e => setSpec({ axisMin: Number(e.target.value) || 0 })} />
              </label>
            )}
            <label className="lesson-ch__field"><span>Order</span>
              <select value={spec.sort} onChange={e => setSpec({ sort: e.target.value as MakeoverSpec['sort'] })}>
                {Object.entries(SORT_L).map(([k, l]) => <option key={k} value={k}>{l[0].toUpperCase() + l.slice(1)}</option>)}
              </select>
            </label>

            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Colours</p>
              <div className="lesson-ch__seg lesson-ch__seg--3" role="group" aria-label="Colours">
                {COLOURS.map(([k, l]) => <button key={k} type="button" data-on={spec.colours === k} aria-pressed={spec.colours === k}
                  onClick={() => setSpec({ colours: k, ...(k === 'focus' && !spec.focus ? { focus: items[0] ?? '' } : {}) })}>{l}</button>)}
              </div>
              {spec.colours === 'focus' && (
                <label className="lesson-ch__field"><span>Highlighted item</span>
                  <select value={spec.focus} onChange={e => setSpec({ focus: e.target.value })}>
                    {items.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
              {spec.colours !== 'rainbow' && (
                <div className="lesson-ch__swatches" role="group" aria-label="Colour">
                    {[['', 'Course accent'] as const, ...COURSE_TINTS].map(([v, name]) => <Swatch key={name} name={name} on={spec.tint === v} course={!v}
                      colour={v || accent || TINT_BLUE} onPick={() => setSpec({ tint: v })} />)}
                    <label className="lesson-ch__custom" title="Custom colour" data-on={custom}
                      style={{ background: custom ? spec.tint : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)' }}>
                      {!custom && <span className="lesson-ch__custom-dot"><Plus size={10} weight="bold" /></span>}
                      <input type="color" aria-label="Choose a custom colour" value={spec.tint || accent || TINT_BLUE} onChange={e => setSpec({ tint: e.target.value })} />
                    </label>
                </div>
              )}
            </div>

            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Annotation</p>
              <textarea rows={2} value={spec.note} placeholder="For example: Up 12% on Q2" aria-label="Annotation"
                onChange={e => setSpec({ note: e.target.value.slice(0, 140), ...(!spec.noteOn && pinnable ? { noteOn: spec.focus || items[0] || '' } : {}) })} />
              {spec.note.trim() && pinnable && (
                <label className="lesson-ch__field"><span>Pinned to</span>
                  <select value={spec.noteOn} onChange={e => setSpec({ noteOn: e.target.value })}>
                    <option value="">Free on the chart</option>
                    {items.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
            </div>

            <div className="lesson-ch__group">
              <p className="lesson-ch__label">Show</p>
              <div className="lesson-ch__checks">
                {SHOW.filter(([k]) => (k === 'markers' ? spec.type === 'line' || spec.type === 'area' : true)).map(([k, l]) => (
                  <label key={k} className="lesson-ch__check">
                    <input type="checkbox" checked={!!spec[k]} onChange={e => setSpec({ [k]: e.target.checked })} /> {l}
                  </label>
                ))}
              </div>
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
          </aside>
        )}
      </div>

      {dataOpen && (
        <div className="lesson-ch__modal" role="dialog" aria-modal="true" aria-label="Chart data"
          onMouseDown={e => { if (e.target === e.currentTarget) setDataOpen(false); }}>
          <div className="lesson-ch__modal-card">
            <div className="lesson-ch__modal-head">
              <p className="lesson-ch__modal-title">Chart data</p>
              <button type="button" className="lesson-ch__icon" aria-label="Close" onClick={() => setDataOpen(false)}><X weight="bold" width={14} height={14} /></button>
            </div>
            <p className="lesson-ch__note">Both charts draw this data. Type the column names in row 1. Add a series to show clustered or stacked bars.</p>
            {sheet && <DataTab t={storyTheme(dark, BLUE)} cells={sheet} setCells={setCells} series={cols.map(c => c.name)} labelName={t.cat} setSel={noop} onHeader={setHeader}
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
