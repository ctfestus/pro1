'use client';

// Building a chart: one large chart edited in place, and one pane with every tool. A click on a bar
// opens its colours and note beside it. Courses use it for "Build the chart" (components/ChartBuildQuestion)
// and virtual experiences for the reviewed chart task (components/ve/requirements/ChartStoryRequirement).

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { ArrowCounterClockwise, ArrowUUpLeft, ArrowUUpRight, CaretDown, ChartBar, NotePencil, Table, TextT, X } from '@phosphor-icons/react';
import type { ChartRow } from '@/lib/course-schema';
import { FIRST_SERIES, LAST_SERIES, STORY_COLORS, firstItem, hasNoAxis, isFirstItem, isOneSeries, storyInk, type StoryChart, type StoryColor } from '@/lib/chart-story';
import { isPicked, regionOf, storyDrawing } from '@/lib/story-makeover';
import { capital, plotInk, storyPlot } from '@/lib/plot-spec';
import { markNoun } from '@/components/ve/chart-story/shared';
import { kindsOf } from '@/components/ve/chart-story/VizPane';
import { ChartIcon } from '@/components/charts/ChartIcon';
import { Plot } from '@/components/charts/Plot';
import { ChartScope, Legend, Seg, Switch, useNarrow } from '@/components/charts/parts';

/** One section of the pane. All share this heading, which opens and closes them. */
export function Fold({ name, kind = 'build', start = true, children }: { name: string; kind?: 'build' | 'format'; start?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(start), id = useId();
  return (
    <section className="cx-fo" data-open={open}>
      <button type="button" className="cx-fo-h" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span>{name}</span><CaretDown size={16} weight="bold" aria-hidden="true" /></button>
      <div className="cx-fo-b" id={id} inert={!open}><div><div className={`cx-fo-p cx-fo-${kind}`}>{children}</div></div></div>
    </section>
  );
}

export interface StudioProps {
  dark: boolean;
  chart: StoryChart;
  /** The chart as stored: JSON, or empty before the learner changes anything. Undo goes back through these. */
  value: string | null;
  onChange: (answer: string) => void;
  rows: ChartRow[]; series: string[]; label?: string; unit?: string;
  /** The titles to pick from. Left out, the title is typed on the chart. */
  titles?: string[];
  /** The numbers, as a sheet. `onRow` picks the row's marks on the chart too. */
  sheet: (onRow: (label: string | null) => void) => React.ReactNode;
  /** Buttons beside the Data view, such as uploading a file. */
  sheetTools?: React.ReactNode;
  startOn?: 'chart' | 'data';
  /** The axis line can be switched on its own. */
  axisLine?: boolean;
  /** Sent for review: nothing can be changed, `pane` takes the place of the tools and `layer` sits over the chart. */
  sent?: { pane: React.ReactNode; layer: (spots: Record<string, { x: number; y: number }>, width: number) => React.ReactNode };
  /** Under the chart and its tools, inside the same frame. */
  foot?: React.ReactNode;
}

export function ChartStudio({ dark, chart, value, onChange, rows, series, label, unit, titles, sheet, sheetTools, startOn = 'chart', axisLine, sent, foot }: StudioProps) {
  const ink = useMemo(() => storyInk(dark, plotInk(dark).card), [dark]), n = series.length;
  const labels = rows.map(r => r.label.trim()).filter(Boolean), empty = !labels.length;

  // Undo and redo keep the stored answers, so undoing everything leaves the question unanswered again.
  const [past, setPast] = useState<string[]>([]), [next, setNext] = useState<string[]>([]);
  const merge = useRef('');
  const push = (answer: string) => { setPast(x => [...x, value ?? ''].slice(-60)); setNext([]); onChange(answer); };
  /** `field` joins quick edits of the same field, such as typing a note, into one step of undo. */
  const set = (patch: Partial<StoryChart>, field = '') => {
    const answer = JSON.stringify({ ...chart, ...patch });
    if (field && merge.current === field) onChange(answer); else push(answer);
    merge.current = field;
  };
  const undo = () => { const p = past[past.length - 1]; if (p === undefined) return; merge.current = ''; setPast(past.slice(0, -1)); setNext([value ?? '', ...next]); setPick(null); onChange(p); };
  const redo = () => { const [p, ...rest] = next; if (p === undefined) return; merge.current = ''; setPast([...past, value ?? '']); setNext(rest); setPick(null); onChange(p); };
  const startOver = () => { merge.current = ''; push(''); setPick(null); };

  const [view, setView] = useState<'chart' | 'data'>(startOn);
  /** The mark being formatted: its item, its series, and whether the whole series is. */
  const [pick, setPick] = useState<{ l: string; j: number; all: boolean } | null>(null);
  const [noting, setNoting] = useState(false), [titlesOpen, setTitlesOpen] = useState(false), [lit, setLit] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null), narrow = useNarrow(root, 780);

  const drawing = useMemo(() => storyDrawing(chart, rows, series, ink, label, unit), [chart, rows, series, ink, label, unit]);
  const { spec, two } = drawing, plot = useMemo(() => ({ ...storyPlot(drawing, ink.cat, unit, label), ends: false }), [drawing, ink.cat, unit, label]);

  const inFirst = two && pick?.j === 0, round = chart.type === 'pie' || chart.type === 'donut';
  const sel = !pick ? null : pick.all ? (inFirst ? FIRST_SERIES : LAST_SERIES) : regionOf(two, pick.l, pick.j);
  /** The colour the picked mark or series has now; none when its marks differ or a pie colours itself. */
  const colourOf = (): StoryColor | null => {
    const c = chart.colors;
    if (!sel) return null;
    if (sel === FIRST_SERIES) return c[FIRST_SERIES] ?? 'orange';
    if (isFirstItem(sel)) return c[sel] ?? c[FIRST_SERIES] ?? 'orange';
    if (sel === LAST_SERIES) return labels.every(l => c[l] === c[labels[0]]) ? c[labels[0]] ?? (round ? null : 'blue') : null;
    return c[sel] ?? (round ? null : 'blue');
  };
  const colour = colourOf();
  const paint = (c: StoryColor) => {
    const colors = { ...chart.colors };
    if (sel === FIRST_SERIES) { for (const k of Object.keys(colors)) if (isFirstItem(k)) delete colors[k]; colors[FIRST_SERIES] = c; }
    else if (sel === LAST_SERIES) { for (const l of labels) colors[l] = c; colors[LAST_SERIES] = c; }
    else if (sel) colors[sel] = c;
    set({ colors });
  };
  const noteKey = pick ? (inFirst ? firstItem(pick.l) : pick.l) : '', note = chart.note?.label === noteKey ? chart.note.text : '';
  const close = () => { setPick(null); setNoting(false); };
  const choose = (l: string, j: number) => {
    if (!labels.includes(l)) return;  // a waterfall's total is not an item
    setTitlesOpen(false); setLit(null); setNoting(false);
    setPick(pick && pick.l === l && (!two || pick.j === j) ? null : { l, j, all: false });
  };
  // A click anywhere but the chart, the sheet or their bar drops the selection.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Element, inside = root.current?.contains(el);
      if (!inside || !el.closest('.cx-bs-ch, .cx-bs-d, .cx-bs-b')) { setPick(null); setNoting(false); }
      if (!inside || !el.closest('.cx-bs-tt')) setTitlesOpen(false);
    };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, []);

  const nouns = markNoun(chart.type), wholeName = two && pick ? series[chart.show[pick.j]] : nouns;
  const toolbar = pick && (
    <div className="cx-bs-tool" role="toolbar" aria-label={`Format ${pick.l}`}>
      <div className="cx-bs-r"><b>{!pick.all ? pick.l : two ? wholeName : `All ${nouns}`}</b><button type="button" className="cx-bs-x" aria-label="Close" onClick={close}><X size={14} weight="bold" /></button></div>
      <div className="cx-bs-r">
        <div className="cx-sws" role="group" aria-label="Colour">
          {STORY_COLORS.map(c => <button key={c.value} type="button" title={c.label} aria-label={c.label} aria-pressed={colour === c.value} style={{ background: ink.pal[c.value] }} onClick={() => paint(c.value)} />)}
        </div>
      </div>
      <div className="cx-bs-r">
        <Seg label="Apply colour to" at={pick.all ? 'all' : 'one'} set={v => { setPick({ ...pick, all: v === 'all' }); setNoting(false); }} items={[['one', `This ${nouns.slice(0, -1)}`], ['all', `All ${wholeName}`]]} />
        {!pick.all && <button type="button" className="cx-ib cx-tx" aria-pressed={noting || !!note} onClick={() => setNoting(!noting)}><NotePencil size={17} aria-hidden="true" /> Note</button>}
      </div>
      {noting && (
        <input autoFocus aria-label={`Note on ${pick.l}`} placeholder="Type a short note" value={note} onKeyDown={e => { if (e.key === 'Enter') close(); }}
          onChange={e => set({ note: e.target.value ? { label: noteKey, text: e.target.value.slice(0, 200) } : null }, `note ${noteKey}`)} />
      )}
    </div>
  );

  const single = isOneSeries(chart.type), shown = single ? [chart.show[chart.show.length - 1] ?? 0] : chart.show;
  const toggleSeries = (k: number) => {
    setPick(null);
    if (single) set({ show: [k] });
    else if (!shown.includes(k)) set({ show: [...chart.show, k].slice(-2).sort((a, b) => a - b) });
    else if (chart.show.length > 1) set({ show: chart.show.filter(x => x !== k) });
  };
  const legend = spec.legend && !round && <Legend names={plot.names ?? [drawing.data.valueName]} colours={plot.names ? plot.cat : [plot.colour]} />;
  const titled = chart.showTitle && !!chart.title;

  return (
    <ChartScope dark={dark}>
      <div className="cx-bs" data-sent={!!sent} ref={root} onKeyDown={e => { if (e.key === 'Escape') { close(); setTitlesOpen(false); } }}>
        <div className="cx-bs-m">
          {!sent && <div className="cx-bs-b">
            <Seg label="View" at={view} set={v => { setView(v); setNoting(false); }} items={[['chart', <><ChartBar size={16} aria-hidden="true" /> Chart</>], ['data', <><Table size={16} aria-hidden="true" /> Data</>]]} />
            <span className="cx-bs-u">
              {view === 'data' && sheetTools}
              <button type="button" className="cx-ib" aria-label="Undo" title="Undo" disabled={!past.length} onClick={undo}><ArrowUUpLeft size={18} /></button>
              <button type="button" className="cx-ib" aria-label="Redo" title="Redo" disabled={!next.length} onClick={redo}><ArrowUUpRight size={18} /></button>
              <button type="button" className="cx-ib cx-tx" aria-label="Start over" disabled={!value} onClick={startOver}><ArrowCounterClockwise size={17} aria-hidden="true" /> <span className="cx-wide">Start over</span></button>
            </span>
          </div>}
          {view === 'data' && !sent ? (
            <div className="cx-bs-d">
              {/* A row picked in the sheet is picked on the chart too. */}
              {sheet(l => setPick(l && labels.includes(l.trim()) ? { l: l.trim(), j: two ? 1 : 0, all: false } : null))}
            </div>
          ) : (
            <div className="cx-bs-c">
              <div className="cx-pn" data-frame={spec.frame} data-bg={spec.background}>
                <div className="cx-bs-tt">
                  {sent || !titles ? (sent ? titled && <p className="cx-ch-t">{chart.title}</p> : (
                    <input className="cx-bs-t cx-bs-i" aria-label="Chart title" placeholder="Type a title" maxLength={160} value={chart.showTitle ? chart.title : ''} onFocus={close}
                      onChange={e => set({ title: e.target.value, showTitle: true }, 'title')} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                  )) : <button type="button" className={titled ? 'cx-bs-t' : 'cx-bs-t cx-bs-e'} aria-haspopup="menu" aria-expanded={titlesOpen} onClick={() => { setTitlesOpen(!titlesOpen); close(); }}>
                    {titled ? chart.title : <><TextT size={18} aria-hidden="true" /> Choose a title</>}<CaretDown size={14} weight="bold" aria-hidden="true" />
                  </button>}
                  {titlesOpen && titles && (
                    <div className="cx-bs-p" role="menu" aria-label="Title">
                      {titles.map(o => {
                        const on = titled && chart.title === o;
                        return <button key={o} type="button" role="menuitemradio" aria-checked={on} onClick={() => { set({ title: o, showTitle: true }); setTitlesOpen(false); }}><span className="cx-rd" data-on={on} />{o}</button>;
                      })}
                    </div>
                  )}
                  {unit && <p className="cx-ch-s">{capital(unit)}</p>}
                </div>
                {!empty && legend}
                <div className="cx-bs-ch">
                  {empty ? <div className="cx-none"><ChartBar size={34} aria-hidden="true" />Add a name and a number in Data to see your chart.<button type="button" className="cx-bt" onClick={() => setView('data')}>Go to the data</button></div> : <Plot spec={plot} dark={dark} height={narrow ? 370 : (legend ? 460 : 492) + (n > 1 ? 82 : 0)} lit={pick ? null : lit} onLit={setLit} onPick={sent ? undefined : choose} tips={!pick} layer={sent?.layer}
                    picked={pick ? (l, j) => isPicked(sel, two, l, two ? j : undefined) : undefined} over={pick ? { l: pick.l, node: toolbar } : undefined}
                    label={`${capital(chart.type)} chart. Use the arrow keys to move${sent ? '' : ' and Enter to format an item'}.`} />}
                </div>
              </div>
            </div>
          )}
        </div>
        <aside className="cx-bs-v" aria-label={sent ? 'Review' : 'Chart tools'}>
          {sent ? sent.pane : <>
          <Fold name="Visualizations" kind="build">
            <div className="cx-bs-k" role="group" aria-label="Chart type">
              {kindsOf(chart.show.length > 1).map(k => {
                const stacks = k.type === 'bar' || k.type === 'column', multi = chart.show.length > 1, on = chart.type === k.type && (!stacks || !multi || !!chart.stacked === k.stacked);
                return (
                  <button key={k.label} type="button" aria-pressed={on} title={k.label} onClick={() => { setView('chart'); setPick(null); set({ type: k.type, ...(stacks ? { stacked: k.stacked } : {}) }); }}>
                    <ChartIcon type={multi && k.icon === 'bar' ? 'cbar' : multi && k.icon === 'column' ? 'ccol' : k.icon} />
                    <span>{k.label === 'Clustered bar' ? 'Bars' : k.label === 'Clustered column' ? 'Columns' : k.label}</span>
                  </button>
                );
              })}
            </div>
            {n > 1 && (
              <div className="cx-eg"><p className="cx-eg-t">Series</p>
                <div className="cx-chips">
                  {series.map((name, k) => <button key={k} type="button" aria-pressed={shown.includes(k)} disabled={!single && !shown.includes(k) && chart.show.length > 1} onClick={() => toggleSeries(k)}>{name}</button>)}
                </div>
              </div>
            )}
            {chart.type !== 'treemap' && <div className="cx-eg"><p className="cx-eg-t">Order</p><Seg label="Order" at={chart.sort} set={sort => set({ sort })} items={[['data', 'As in data'], ['desc', 'Largest'], ['asc', 'Smallest']]} /></div>}
          </Fold>
          <Fold name="Format" kind="format">
            {/* With no title picked yet, turning it on opens the choice. */}
            <Switch label="Title" on={titled} set={() => { if (chart.title) set({ showTitle: !chart.showTitle }); else { setView('chart'); setTimeout(() => (titles ? setTitlesOpen(true) : root.current?.querySelector<HTMLElement>('.cx-bs-i')?.focus())); } }} />
            {([['labels', 'Data labels'], ['grid', 'Gridlines'], ['legend', 'Legend'], ['frame', 'Border'], ['background', 'Background']] as const).map(([k, name]) => <Switch key={k} label={name} on={chart[k]} set={on => set({ [k]: on })} />)}
            {axisLine && !hasNoAxis(chart.type) && <Switch label="Axis line" on={chart.axisLine ?? (chart.grid || chart.type === 'scatter')} set={on => set({ axisLine: on })} />}
            {!hasNoAxis(chart.type) && <label className="cx-ef"><span>Axis starts at</span><input type="number" min={0} value={chart.axisMin} onChange={e => set({ axisMin: Math.max(0, Number(e.target.value) || 0) }, 'axis')} /></label>}
          </Fold>
          </>}
        </aside>
        {foot && <div className="cx-bs-ft">{foot}</div>}
      </div>
    </ChartScope>
  );
}
