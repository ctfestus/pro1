'use client';

// The Chart block while the instructor edits it: the chart as learners see it, with its title and
// subtitle typed in place, and one panel of settings beside it in four tabs.

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { ArrowsOutSimple, Eye, Minus, Plus, Table, Trash } from '@phosphor-icons/react';
import { CHART_TYPES, FMT_L, MAX_SERIES, NO_AXIS, REF_TYPES, tableFromCells, type MakeoverSpec, type MakeoverTable } from '@/lib/chart-makeover';
import { CHART_HEIGHT, HEIGHT_RANGE, MAX_NOTES, WIDTH_RANGE, axisLineOn, clamp, withTable, type LessonChartData, type LessonChartNote, type LessonChartPanel } from '@/lib/lesson-chart';
import { tableFileCells } from '@/lib/chart-file';
import { padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { Seg, Switch, TypeButtons } from '@/components/charts/parts';
import { DataDialog, Field, Group, NO_ROWS, Swatches, Tabs, UNREADABLE } from '@/components/charts/editor-parts';
import { LessonChartBlock, LessonChartPanelView } from '@/components/charts/LessonChartBlock';

const PIE_LIKE: MakeoverSpec['type'][] = ['pie', 'donut', 'treemap'];
type Tab = 'chart' | 'colour' | 'text' | 'notes';

export function LessonChartEditor({ d, save, dark, accent, deleteButton, inStory = false }: {
  d: LessonChartData; save: (next: LessonChartData) => void; dark: boolean; accent: string; deleteButton?: React.ReactNode;
  /** Inside a Scroll story, which draws one chart at its own size on its own card, and has its own notes and learner view. */
  inStory?: boolean;
}) {
  const [sel, setSel] = useState<'0' | '1'>('0');
  const [openTab, setTab] = useState<Tab>('chart');
  const [preview, setPreview] = useState(false);
  const [lit, setLit] = useState<string | null>(null);
  const [picked, setPicked] = useState('');
  // The sheet as typed while the data window is open: empty cells stay empty until they are filled.
  const [sheet, setSheet] = useState<Cells | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [uploadError, setUploadError] = useState('');
  // The latest data, for an upload that finishes after other edits.
  const latest = useRef(d);
  useEffect(() => { latest.current = d; }, [d]);
  // The file being read. Closing the data window or the chart drops it, so it never replaces newer data.
  const reading = useRef<File | null>(null);
  useEffect(() => () => { reading.current = null; }, []);

  const two = d.layout === 'two', i = two && sel === '1' ? 1 : 0;
  const panel = d.charts[i], s = panel.spec, t = d.table, cols = t.columns, items = t.rows.map(r => r.label).filter(Boolean);
  const setPanel = (patch: Partial<LessonChartPanel>) => save({ ...d, charts: d.charts.map((c, k) => (k === i ? { ...c, ...patch } : c)) as LessonChartData['charts'] });
  const set = (patch: Partial<MakeoverSpec>) => setPanel({ spec: { ...s, ...patch } });

  const axis = !NO_AXIS.includes(s.type), pins = REF_TYPES.includes(s.type), plain = s.type === 'table', oneSeries = cols.length === 1;
  const round = s.type === 'pie' || s.type === 'donut', bars = s.type === 'column' || s.type === 'bar', line = s.type === 'line' || s.type === 'area';
  // Pie, donut and treemap read only with a colour per item and their labels.
  const setType = (type: MakeoverSpec['type']) => set({ type, ...(PIE_LIKE.includes(type) && s.colours === 'one' ? { colours: 'rainbow', labels: true, legend: type !== 'treemap' || s.legend } : {}) });

  // Highlighted items and notes: the first stays in the spec (as a makeover chart has it), the rest on the panel.
  const highlighted = [s.focus, ...(panel.also ?? [])].filter(Boolean);
  const toggleHighlight = (l: string) => {
    const next = items.filter(x => (x === l ? !highlighted.includes(x) : highlighted.includes(x)));
    // The last one stays: with none, the whole chart would be grey.
    if (next.length) setPanel({ also: next.slice(1), spec: { ...s, focus: next[0] } });
  };
  const notes: LessonChartNote[] = [{ note: s.note, on: s.noteOn }, ...(panel.moreNotes ?? [])];
  const setNotes = ([first = { note: '', on: '' }, ...more]: LessonChartNote[]) => setPanel({ moreNotes: more, spec: { ...s, note: first.note, noteOn: first.on } });

  const item = items.includes(picked) ? picked : items[0] ?? '';
  const setFill = (v: string) => { const fills = { ...s.fills }; if (v) fills[item] = v; else delete fills[item]; set({ fills }); };
  // Items an axis cut above them leaves without a mark.
  const hidden = axis && s.axisMin > 0 ? t.rows.filter(r => r.values.some(v => v < s.axisMin)).map(r => r.label) : [];
  const main = s.tint || accent, grey = dark ? '#4b515d' : '#c9ced6';

  // ---- Data
  const cellsOf = (x: MakeoverTable) => padCells(x.rows.map(r => [r.label, ...x.columns.map((_, j) => String(r.values[j] ?? 0))]), x.columns.length);
  const openSheet = () => { setSheet(cellsOf(t)); setUploaded(false); setUploadError(''); };
  const typed = (next: Cells) => {
    const was = sheet ?? [];
    setSheet(next);
    const rows = next.filter(r => r[0]?.trim()).map(r => ({ label: r[0].trim().slice(0, 80), values: cols.map((_, j) => Number(r[j + 1]) || 0) }));
    if (!rows.length) return;
    // Renames are read row by row in the sheet, so clearing one row never moves another row's highlight.
    const renamed = new Map<string, string>();
    next.forEach((r, k) => { const a = was[k]?.[0]?.trim(), b = r[0]?.trim(); if (a && b && a !== b) renamed.set(a, b.slice(0, 80)); });
    const moved = renamed.get(picked);
    if (moved) setPicked(moved);
    save(withTable(d, { ...t, rows }, renamed));
  };
  const setHeader = (j: number, name: string) => save({ ...d, table: j === 0 ? { ...t, cat: name } : { ...t, columns: cols.map((x, k) => (k === j - 1 ? { ...x, name } : x)) } });
  // A new series starts blank in the sheet; it draws as zero until it is filled.
  const addSeries = () => {
    setSheet(padCells(t.rows.map(r => [r.label, ...cols.map((_, j) => String(r.values[j] ?? 0)), '']), cols.length + 1));
    save(withTable(d, { ...t, columns: [...cols, { name: `Series ${cols.length + 1}`, unit: cols[0].unit }], rows: t.rows.map(r => ({ ...r, values: [...cols.map((_, c) => r.values[c] ?? 0), 0] })) }));
  };
  const removeSeries = () => {
    const table = { ...t, columns: cols.slice(0, -1), rows: t.rows.map(r => ({ ...r, values: r.values.slice(0, cols.length - 1) })) };
    setSheet(cellsOf(table));
    save(withTable(d, table));
  };
  // A file brings its own column names, units and series (up to three), and its name becomes the chart title.
  const importFile = async (f: File) => {
    setUploadError('');
    reading.current = f;
    try {
      const table = tableFromCells(await tableFileCells(f), t.id, t.name, MAX_SERIES);
      if (reading.current !== f) return false;
      if (!table) { setUploadError(NO_ROWS); return false; }
      setSheet(cellsOf(table));
      save(withTable(latest.current, table, undefined, { title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120) }));
      return true;
    } catch {
      if (reading.current === f) setUploadError(UNREADABLE);
      return false;
    }
  };

  // ---- Size, saved when a drag ends
  const area = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<{ h: number; w: number } | null>(null);
  const height = dragged?.h ?? d.height ?? CHART_HEIGHT[d.layout], width = two ? 100 : dragged?.w ?? d.width ?? 100;
  const sized = (h: number, w: number) => ({ h: clamp(h, HEIGHT_RANGE), w: two ? w : clamp(w, WIDTH_RANGE) });
  const saveSize = ({ h, w }: { h: number; w: number }) => save({ ...latest.current, height: h, ...(two ? {} : { width: w }) });
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY, span = area.current?.clientWidth || 800;
    let last = { h: height, w: width };
    el.setPointerCapture(e.pointerId);
    const move = (v: PointerEvent) => { last = sized(height + v.clientY - y0, width + ((v.clientX - x0) / span) * 100); setDragged(last); };
    const stop = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', stop); setDragged(null); };
    const up = () => { stop(); saveSize(last); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', stop);
  };
  const resizeKey = (e: React.KeyboardEvent) => {
    const dh = e.key === 'ArrowDown' ? 20 : e.key === 'ArrowUp' ? -20 : 0, dw = two ? 0 : e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
    if (!dh && !dw) return;
    e.preventDefault();
    saveSize(sized(height + dh, width + dw));
  };

  const tabs: [Tab, string][] = plain ? [['chart', 'Chart'], ['text', 'Text']] : [['chart', 'Chart'], ['colour', 'Colour'], ['text', 'Text'], ...(inStory ? [] : [['notes', 'Notes'] as [Tab, string]])];
  const tab = tabs.some(([k]) => k === openTab) ? openTab : 'chart';

  return (
    <div className="cx-ed">
      <div className="cx-ed-b">
        {!preview && (
          <>
            {!inStory && <Seg label="Layout" at={d.layout} set={layout => { save({ ...d, layout }); setSel('0'); }} items={[['one', 'One chart'], ['two', 'Two versions']]} />}
            <button type="button" className="cx-ib cx-tx" onClick={openSheet}><Table size={17} aria-hidden="true" /> Edit data</button>
          </>
        )}
        {!inStory && <button type="button" className="cx-ib cx-tx" aria-pressed={preview} onClick={() => setPreview(!preview)}><Eye size={17} aria-hidden="true" /> Learner view</button>}
        <span className="cx-end">{deleteButton}</span>
      </div>

      {preview ? <LessonChartBlock d={d} dark={dark} accent={accent} /> : (
        <div className="cx-ed-g">
          <div className="cx-ed-l" ref={area}>
            {two && <Seg label="Chart to edit" at={sel} set={setSel} items={[['0', d.charts[0].caption || 'Chart 1'], ['1', d.charts[1].caption || 'Chart 2']]} />}
            <div className="cx-ed-c" style={{ width: `${width}%` }}>
              <input className="cx-in-t" aria-label="Chart title" placeholder="Add a title" value={s.title} onChange={e => set({ title: e.target.value.slice(0, 120) })} />
              {/* The line under the title starts as the unit; cleared, it is hidden. */}
              {s.title.trim() && <input className="cx-in-s" aria-label="Subtitle" placeholder="Add a subtitle" value={panel.subtitle ?? cols[0]?.unit ?? ''} onChange={e => setPanel({ subtitle: e.target.value.slice(0, 120) })} />}
              <LessonChartPanelView d={d} i={i} dark={dark} accent={accent} height={height - 50} lit={lit} onLit={setLit} head={false} ring={tab === 'colour' && oneSeries ? item : undefined}
                onPick={plain || !oneSeries ? undefined : l => { if (items.includes(l)) { setPicked(l); setTab('colour'); } }} />
              {!inStory && <span className="cx-rz" role="slider" tabIndex={0} aria-label="Chart size" aria-valuenow={height} aria-valuemin={HEIGHT_RANGE[0]} aria-valuemax={HEIGHT_RANGE[1]}
                aria-valuetext={`${height} px high${two ? '' : `, ${width}% of the width`}`} title={two ? 'Drag to change the height' : 'Drag to resize'} onPointerDown={startResize} onKeyDown={resizeKey}>
                <ArrowsOutSimple size={14} weight="bold" />
              </span>}
            </div>
            {!inStory && <textarea className="cx-in-k" rows={2} aria-label="Takeaway" placeholder="What learners should take from this (optional)" value={d.takeaway} onChange={e => save({ ...d, takeaway: e.target.value.replace(/\n/g, ' ').slice(0, 240) })} />}
          </div>

          <aside className="cx-ed-p" aria-label="Chart settings">
            <Tabs items={tabs} at={tab} set={setTab} />

            {tab === 'chart' && (
              <>
                <TypeButtons small types={inStory ? CHART_TYPES.filter(k => k !== 'table') : CHART_TYPES} at={s.type} set={setType} />
                {!oneSeries && bars && <Group title="Series"><Seg label="Series" at={panel.stacked ? 'stacked' : 'clustered'} set={v => setPanel({ stacked: v === 'stacked' })} items={[['clustered', 'Clustered'], ['stacked', 'Stacked']]} /></Group>}
                {s.type !== 'treemap' && <Group title="Order"><Seg label="Order" at={s.sort} set={sort => set({ sort })} items={[['data', 'As in data'], ['desc', 'Largest'], ['asc', 'Smallest']]} /></Group>}
                {axis && (
                  <Group title="Axis">
                    <Field label="Starts at"><input type="number" value={s.axisMin} onChange={e => set({ axisMin: Number(e.target.value) || 0 })} /></Field>
                    {hidden.length > 0 && <p className="cx-warn" role="status">{hidden.join(', ')} {hidden.length > 1 ? 'are' : 'is'} below {s.axisMin} and hidden.</p>}
                    {s.type !== 'scatter' && <Switch label="Value axis" on={!panel.hideAxis} set={on => setPanel({ hideAxis: !on })} />}
                    <Switch label="Gridlines" on={s.grid} set={grid => set({ grid })} />
                    <Switch label="Axis line" on={axisLineOn(panel)} set={axisLine => setPanel({ axisLine })} />
                    <Switch label="Axis titles" on={s.axisTitles} set={axisTitles => set({ axisTitles })} />
                  </Group>
                )}
                {line && (
                  <Group title="Line">
                    <Seg label="Line width" at={s.lineW} set={lineW => set({ lineW })} items={[['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']]} />
                    <Switch label="Points" on={s.markers} set={markers => set({ markers })} />
                  </Group>
                )}
                {pins && (
                  <Group title="Reference line">
                    <Seg label="Reference line" at={s.refLine} items={[['none', 'None'], ['average', 'Average'], ['value', 'My value']]}
                      // A value of its own starts at the average, so the line shows at once.
                      set={refLine => set({ refLine, ...(refLine === 'value' && !s.refValue ? { refValue: Math.round(t.rows.reduce((a, r) => a + (r.values[0] ?? 0), 0) / (t.rows.length || 1)) } : {}) })} />
                    {s.refLine === 'value' && <Field label="Value"><input type="number" value={s.refValue} onChange={e => set({ refValue: Number(e.target.value) || 0 })} /></Field>}
                    {s.refLine !== 'none' && <Field label="Name"><input value={s.refLabel} placeholder={s.refLine === 'average' ? 'Average' : 'Target'} onChange={e => set({ refLabel: e.target.value.slice(0, 40) })} /></Field>}
                  </Group>
                )}
                {!plain && !inStory && (
                  <Group title="Frame">
                    <Switch label="Border" on={s.frame} set={frame => set({ frame })} />
                    <Switch label="Background" on={s.background} set={background => set({ background })} />
                  </Group>
                )}
              </>
            )}

            {tab === 'colour' && (
              <>
                <Group title="Colours">
                  <Seg label="Colours" at={s.colours} set={colours => set({ colours, ...(colours === 'focus' && !s.focus ? { focus: items[0] ?? '' } : {}) })} items={[['one', 'One'], ['focus', 'Highlight'], ['rainbow', 'Many']]} />
                  {s.colours === 'focus' && (
                    <div className="cx-chips" role="group" aria-label="Highlighted items">
                      {items.map(l => <button key={l} type="button" aria-pressed={highlighted.includes(l)} onClick={() => toggleHighlight(l)}>{l}</button>)}
                    </div>
                  )}
                  {s.colours !== 'rainbow' && (
                    <>
                      <p className="cx-eg-s">{s.colours === 'focus' ? 'Highlight colour' : 'Chart colour'}</p>
                      <Swatches label="Chart colour" at={s.tint} set={tint => set({ tint })} first={{ value: '', name: 'Course accent', paint: accent }} />
                    </>
                  )}
                  {s.colours === 'focus' && oneSeries && (
                    <>
                      <p className="cx-eg-s">Everything else</p>
                      <Swatches label="Everything else" at={panel.rest ?? ''} set={rest => setPanel({ rest })} first={{ value: '', name: 'Grey', paint: grey }}
                        extra={[{ value: 'light', name: 'Light shade', paint: `color-mix(in srgb, ${main} 38%, var(--cx-card))` }]} />
                    </>
                  )}
                </Group>
                {/* With several series each series keeps its colour. */}
                {oneSeries && (
                  <Group title="One item">
                    <p className="cx-eg-s">Click an item on the chart, or choose it here.</p>
                    <Field label="Item"><select value={item} onChange={e => setPicked(e.target.value)}>{items.map(l => <option key={l}>{l}</option>)}</select></Field>
                    <Swatches label={`Colour of ${item}`} at={s.fills[item] ?? ''} set={setFill} first={{ value: '', name: 'Same as the chart', paint: main }} extra={[{ value: 'grey', name: 'Grey', paint: grey }]} />
                    {Object.keys(s.fills).length > 0 && <button type="button" className="cx-ln" onClick={() => set({ fills: {} })}>Clear item colours</button>}
                  </Group>
                )}
              </>
            )}

            {tab === 'text' && (
              <>
                {!inStory && <Group title={two ? 'Name on the switch' : 'Caption'}>
                  <input className="cx-fi" aria-label={two ? 'Name on the switch' : 'Caption'} value={panel.caption} placeholder={two ? `Chart ${i + 1}` : 'Shown above the chart (optional)'} onChange={e => setPanel({ caption: e.target.value.slice(0, 80) })} />
                </Group>}
                {!plain && (
                  <>
                    <Group title="Values">
                      <Switch label="Show values" on={s.labels} set={labels => set({ labels })} />
                      {s.labels && (bars || s.type === 'waterfall') && <Seg label="Where values sit" at={s.labelPos} set={labelPos => set({ labelPos })} items={[['outside', 'Outside'], ['inside', 'Inside']]} />}
                      {s.labels && round && <Seg label="What the label shows" at={panel.pieLabel === 'catVal' ? 'catVal' : 'catPct'} set={pieLabel => setPanel({ pieLabel })} items={[['catPct', 'Percent'], ['catVal', 'Value']]} />}
                      <Field label="Numbers"><select value={s.fmt} onChange={e => set({ fmt: e.target.value as MakeoverSpec['fmt'] })}>{Object.entries(FMT_L).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                    </Group>
                    {!round && (
                      <Group title="Legend">
                        <Switch label="Show the legend" on={s.legend} set={legend => set({ legend })} />
                        {s.legend && <Seg label="Legend position" at={s.legendPos} set={legendPos => set({ legendPos })} items={[['top', 'Top'], ['bottom', 'Bottom']]} />}
                      </Group>
                    )}
                    <Group title="Text size"><Seg label="Text size" at={s.fontSize} set={fontSize => set({ fontSize })} items={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} /></Group>
                  </>
                )}
              </>
            )}

            {tab === 'notes' && (
              <Group title="Notes on the chart">
                {notes.map((n, k) => {
                  const put = (patch: Partial<LessonChartNote>) => setNotes(notes.map((x, j) => (j === k ? { ...x, ...patch } : x)));
                  return (
                    <div key={k} className="cx-nt">
                      <textarea rows={2} aria-label={`Note ${k + 1}`} value={n.note} placeholder="For example: Up 12% on last year"
                        onChange={e => put({ note: e.target.value.slice(0, 140), ...(!n.on && pins ? { on: highlighted[k] || items[0] || '' } : {}) })} />
                      {(n.note.trim() || notes.length > 1) && (
                        <div className="cx-nt-f">
                          {pins && <Field label="Points to"><select value={n.on} onChange={e => put({ on: e.target.value })}><option value="">Nothing</option>{items.map(l => <option key={l}>{l}</option>)}</select></Field>}
                          <button type="button" className="cx-ib" aria-label={`Remove note ${k + 1}`} onClick={() => setNotes(notes.filter((_, j) => j !== k))}><Trash size={16} /></button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {pins && notes.length < MAX_NOTES && notes[notes.length - 1].note.trim() && (
                  <button type="button" className="cx-ln" onClick={() => setNotes([...notes, { note: '', on: [...highlighted, ...items].find(l => !notes.some(x => x.on === l)) ?? '' }])}><Plus size={14} weight="bold" /> Add a note</button>
                )}
              </Group>
            )}
          </aside>
        </div>
      )}

      {sheet && (
        <DataDialog dark={dark} cells={sheet} setCells={typed} names={cols.map(c => c.name)} label={t.cat} onHeader={setHeader} close={() => { reading.current = null; setSheet(null); }}
          upload={{ done: uploaded, setDone: setUploaded, take: importFile, error: uploadError }}>
          <button type="button" className="cx-ib cx-tx" disabled={cols.length >= MAX_SERIES} onClick={addSeries}><Plus size={15} weight="bold" /> Series</button>
          {!oneSeries && <button type="button" className="cx-ib cx-tx" onClick={removeSeries}><Minus size={15} weight="bold" /> Remove {cols[cols.length - 1].name || 'the last series'}</button>}
          <Field label="Unit"><input value={cols[0].unit} placeholder="For example $ thousand" onChange={e => save({ ...d, table: { ...t, columns: cols.map(c => ({ ...c, unit: e.target.value.slice(0, 60) })) } })} /></Field>
        </DataDialog>
      )}
    </div>
  );
}
