'use client';

// Course and certification editors for the four chart questions, in one layout: the chart as
// learners see it, one panel of settings beside it, and the numbers in the platform's data sheet.
// Fix the chart: the misleading chart learners start with, and what counts as fixed.
// Find on the chart: the right answer, marked by clicking it.
// Compare (chart cards): two to four charts from one table, or each with its own copy of it.
// Build the chart (certifications): what gets marked, the title options and the pass mark.
// Learner views: components/ChartQuestions.tsx and components/ChartBuildQuestion.tsx.

import { useMemo, useState } from 'react';
import type React from 'react';
import { Minus, Plus, Table, Trash } from '@phosphor-icons/react';
import type { ChartRow, ChartSpec, ChartType, CourseQuestion } from '@/lib/course-schema';
import { MAX_CHART_SERIES, chartRows, isRound, parseChartTable, reshapeSeries, rowValues, seriesCount } from '@/lib/chart';
import { CHART_SWITCH_LABEL, chartSettings, chartSwitches, fixPasses, fixRulesAnswer, fixedSettings, parseFixRules, splitLabels, type ChartRule } from '@/lib/chart-questions';
import { BUILD_CHECKS, buildPasses, buildRulesAnswer, buildSeries, countedChecks, fullMarksChart, parseBuildRules, startChart, type BuildCheck, type ChartBuildRules } from '@/lib/chart-build';
import { STORY_CHART_TYPES, storyInk } from '@/lib/chart-story';
import { storyDrawing } from '@/lib/story-makeover';
import { capital, plotInk, questionPlot, storyPlot, type PlotSpec } from '@/lib/plot-spec';
import { tableFileCells } from '@/lib/chart-file';
import { useTheme } from '@/components/ThemeProvider';
import { padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { Plot } from '@/components/charts/Plot';
import { ChartScope, Seg, Switch, TypeButtons } from '@/components/charts/parts';
import { DataDialog, Field, Group, NO_ROWS, Tabs, UNREADABLE } from '@/components/charts/editor-parts';
import { QUESTION_TYPES, SeriesLegend } from '@/components/ChartQuestions';

interface Props {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
}

const FIND_TYPES: ChartType[] = ['column', 'bar', 'line'];
const RULES: [ChartRule, string][] = [['on', 'On'], ['off', 'Off'], ['any', 'Either']];
const PLAIN: ChartSpec = { type: 'column' };

/** How a change to the rows applies to another copy of them (a compare card's own data). */
type RowEdit = (rows: ChartRow[]) => ChartRow[];
interface Status { warn?: boolean; text: string }

const hasData = (rows: ChartRow[]) => rows.some(r => r.label.trim());

// ---- The parts every editor shares

function Shell({ status, onData, stage, children }: { status: Status; onData: () => void; stage: React.ReactNode; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ChartScope dark={theme === 'dark'}>
      <div className="cx-ed cx-ed-q">
        <div className="cx-ed-b">
          <button type="button" className="cx-ib cx-tx" onClick={onData}><Table size={17} aria-hidden="true" /> Edit data</button>
          <p className="cx-stt" role="status" data-w={!!status.warn}>{status.text}</p>
        </div>
        <div className="cx-ed-g">
          <div className="cx-ed-l">{stage}</div>
          <aside className="cx-ed-p" aria-label="Question settings">{children}</aside>
        </div>
      </div>
    </ChartScope>
  );
}

/** A chart with its legend, or a button to the data sheet while there is nothing to draw. */
function Drawing({ plot, onData, ...rest }: { plot: PlotSpec; onData: () => void } & Omit<React.ComponentProps<typeof Plot>, 'spec'>) {
  if (!plot.rows.length) return <div className="cx-none"><p>The chart draws once it has data.</p><button type="button" className="cx-bt" onClick={onData}>Add data</button></div>;
  return <><SeriesLegend plot={plot} /><Plot spec={plot} {...rest} /></>;
}

/** The question's data sheet. `onRows` gets the new rows with the renames made and the same edit for
 *  copies of the rows; `onSeries` the new series names (undefined for one) with the edit that reshapes rows to match. */
function useDataSheet({ rows, series, unit, label, onRows, onSeries, onLabel, extra }: {
  rows: ChartRow[]; series?: string[]; unit?: string; label?: string;
  onRows: (rows: ChartRow[], renamed: Map<string, string>, edit: RowEdit) => void;
  onSeries: (names: string[] | undefined, edit: RowEdit) => void;
  onLabel?: (name: string) => void;
  extra?: React.ReactNode;
}) {
  const { theme } = useTheme();
  // The sheet as typed: empty cells stay empty until they are filled.
  const [cells, setCells] = useState<Cells | null>(null);
  const [uploaded, setUploaded] = useState(false), [uploadError, setUploadError] = useState('');
  const n = seriesCount(series);
  const cellsOf = (list: ChartRow[], count: number) => padCells(list.map(r => { const v = rowValues(r, count); return r.label.trim() || v.some(Boolean) ? [r.label, ...v.map(String)] : ['', ...v.map(() => '')]; }), count);
  const typed = (next: Cells) => {
    const was = cells ?? [];
    setCells(next);
    const list = next.filter(r => r[0]?.trim()).map((r): ChartRow => {
      const values = Array.from({ length: n }, (_, j) => Number(r[j + 1]) || 0);
      return { label: r[0].trim(), value: values[0], ...(n > 1 ? { values } : {}) };
    });
    if (!list.length) return;
    const renamed = new Map<string, string>(), before = new Map<string, string>();
    next.forEach((r, k) => { const a = was[k]?.[0]?.trim(), b = r[0]?.trim(); if (a && b && a !== b) { renamed.set(a, b); before.set(b, a); } });
    onRows(list, renamed, copy => list.map(r => { const own = copy.find(x => x.label.trim() === (before.get(r.label) ?? r.label)); return own ? { ...own, label: r.label } : { ...r }; }));
  };
  const reshape = (names: string[] | undefined, edit: RowEdit) => { setCells(cellsOf(edit(rows), seriesCount(names))); onSeries(names, edit); };
  // A table from Excel with several value columns brings its series and their names.
  const paste = (text: string) => {
    const table = parseChartTable(text);
    if (!table.series || !table.rows.length || text.split('\n')[0].split('\t').length <= n) return false;
    reshape(table.series, () => table.rows.map(r => ({ ...r })));
    return true;
  };
  const importFile = async (f: File) => {
    setUploadError('');
    try {
      const table = parseChartTable((await tableFileCells(f)).map(r => r.join('\t')).join('\n'));
      if (!table.rows.length) { setUploadError(NO_ROWS); return false; }
      reshape(table.series, () => table.rows.map(r => ({ ...r })));
      return true;
    } catch {
      setUploadError(UNREADABLE);
      return false;
    }
  };
  return {
    open: () => { setCells(cellsOf(rows, n)); setUploaded(false); setUploadError(''); },
    dialog: cells && (
      <DataDialog dark={theme === 'dark'} cells={cells} setCells={typed} names={n > 1 ? series! : [unit?.trim() || 'Value']} label={label?.trim() || 'Label'} close={() => setCells(null)} onPaste={paste} upload={{ done: uploaded, setDone: setUploaded, take: importFile, error: uploadError }}
        onHeader={n > 1 ? (j, name) => { if (j) onSeries(series!.map((x, k) => (k === j - 1 ? name : x)), r => r); else onLabel?.(name); } : undefined}>
        <button type="button" className="cx-ib cx-tx" disabled={n >= MAX_CHART_SERIES} onClick={() => reshape(n < 2 ? ['Series 1', 'Series 2'] : [...series!, `Series ${n + 1}`], r => reshapeSeries(r, n, n))}><Plus size={15} weight="bold" /> Series</button>
        {n > 1 && <button type="button" className="cx-ib cx-tx" onClick={() => reshape(n > 2 ? series!.slice(0, -1) : undefined, r => reshapeSeries(r, n, n - 1))}><Minus size={15} weight="bold" /> Remove {series![n - 1] || 'the last series'}</button>}
        {extra}
      </DataDialog>
    ),
  };
}

/** Chart type and switches of one chart. `keys` are the switches it offers. */
function ChartControls({ chart, set, n, types = QUESTION_TYPES, keys = ['stacked', 'sorted', 'zero', 'labels', 'grid', 'axisLine'], children }: {
  chart: ChartSpec; set: (patch: Partial<ChartSpec>) => void; n: number; types?: ChartType[]; keys?: ('stacked' | 'sorted' | 'zero' | 'labels' | 'grid' | 'axisLine')[]; children?: React.ReactNode;
}) {
  const round = isRound(chart.type);
  return (
    <>
      <TypeButtons small types={types} at={chart.type} set={type => set({ type })} isOff={t => n > 1 && isRound(t)} offNote="A pie shows one series only" />
      <Group title="Show">
        {keys.filter(k => k !== 'stacked' || n > 1).map(k => {
          const axis = k === 'zero' || k === 'grid' || k === 'axisLine', bare = chart.type === 'bar' && n < 2 && k === 'grid', off = (round && axis) || bare || (chart.type === 'line' && k === 'stacked');
          return (
            <Switch key={k} label={k === 'grid' ? 'Gridlines' : k === 'axisLine' ? 'Axis line' : CHART_SWITCH_LABEL[k]} off={off} hint={off ? (bare ? 'Bars with one series have none' : axis ? 'Not used by pie charts' : 'Lines are never stacked') : undefined}
              on={!off && (k === 'axisLine' ? chart.axisLine ?? chart.grid !== false : axis ? chart[k] !== false : !!chart[k])} set={on => set({ [k]: axis ? on : on || undefined })} />
          );
        })}
        {children}
      </Group>
    </>
  );
}

const TitleInput = ({ q, onUpdate }: Props) => <input className="cx-in-t" aria-label="Chart title" placeholder="Add a title (optional)" value={q.chartTitle ?? ''} onChange={e => onUpdate({ chartTitle: e.target.value })} />;
const UnitField = ({ q, onUpdate }: Props) => <Field label="Unit"><input value={q.chartUnit ?? ''} placeholder="$" onChange={e => onUpdate({ chartUnit: e.target.value })} /></Field>;
const TextTab = (props: Props) => <Group title="Text"><UnitField {...props} /><p className="cx-eg-s">Click the title on the chart to change it.</p></Group>;

const QUESTION_TABS = [['chart', 'Chart'], ['answer', 'Answer'], ['text', 'Text']] as const;
type Tab = (typeof QUESTION_TABS)[number][0];

// ---- Fix the chart

export function ChartFixEditor({ q, onUpdate }: Props) {
  const dark = useTheme().theme === 'dark';
  const [tab, setTab] = useState<Tab>('chart'), [view, setView] = useState<'start' | 'fixed'>('start'), [lit, setLit] = useState<string | null>(null);
  const chart = q.chart ?? PLAIN, rows = chart.data ?? [], n = seriesCount(q.chartSeries), rules = parseFixRules(q.correctAnswer);
  const setChart = (patch: Partial<ChartSpec>) => { setView('start'); onUpdate({ chart: { ...chart, ...patch } }); };
  const setRules = (patch: Partial<typeof rules>) => onUpdate({ correctAnswer: fixRulesAnswer({ ...rules, ...patch }) });
  const sheet = useDataSheet({
    rows, series: q.chartSeries, unit: q.chartUnit, onRows: data => onUpdate({ chart: { ...chart, data } }),
    // Two or more series rule out pie and donut; back to one, nothing is stacked.
    onSeries: (names, edit) => onUpdate({
      chartSeries: names,
      chart: { ...chart, data: edit(rows), ...(names ? (isRound(chart.type) ? { type: 'column' as const } : {}) : { stacked: undefined }) },
      correctAnswer: fixRulesAnswer(names ? { ...rules, types: rules.types.filter(t => !isRound(t)) } : { ...rules, stacked: 'any' }),
    }),
  });
  const plot = useMemo(() => {
    const shown = view === 'fixed' ? { ...chart, ...fixedSettings(parseFixRules(q.correctAnswer), chartSettings(chart)) } : chart;
    return questionPlot(shown, chart.data ?? [], q, dark);
  }, [view, chart, q, dark]);
  const status: Status = !hasData(rows) ? { warn: true, text: 'Add the data for the chart.' }
    : !rules.types.length ? { warn: true, text: 'Pick at least one chart type that counts as fixed.' }
    : fixPasses(rules, chartSettings(chart)) ? { warn: true, text: 'The starting chart already counts as fixed. Change it or the rules.' }
    : { text: 'Ready. Learners pass when their chart meets every rule.' };
  return (
    <Shell status={status} onData={sheet.open} stage={
      <>
        <Seg label="Chart to show" at={view} set={setView} items={[['start', 'Learners start with'], ['fixed', 'A fixed version']]} />
        <div className="cx-ed-c">
          <TitleInput q={q} onUpdate={onUpdate} />
          {q.chartUnit && <p className="cx-ch-s">{capital(q.chartUnit)}</p>}
          <Drawing plot={plot} onData={sheet.open} dark={dark} height={300} lit={lit} onLit={setLit} label="Chart" />
        </div>
      </>
    }>
      <Tabs items={QUESTION_TABS} at={tab} set={setTab} />
      {tab === 'chart' && <ChartControls chart={chart} set={setChart} n={n} />}
      {tab === 'answer' && (
        <>
          <Group title="Chart types that count as fixed">
            <TypeButtons small types={QUESTION_TYPES} at={rules.types} isOff={t => n > 1 && isRound(t)} offNote="A pie shows one series only"
              set={t => setRules({ types: rules.types.includes(t) ? rules.types.filter(x => x !== t) : [...rules.types, t] })} />
          </Group>
          <Group title="What the fixed chart needs">
            {chartSwitches(n).map(k => <div key={k} className="cx-rl"><span>{CHART_SWITCH_LABEL[k]}</span><Seg label={CHART_SWITCH_LABEL[k]} at={rules[k]} set={v => setRules({ [k]: v })} items={RULES} /></div>)}
          </Group>
        </>
      )}
      {tab === 'text' && <TextTab q={q} onUpdate={onUpdate} />}
      {sheet.dialog}
    </Shell>
  );
}

// ---- Find on the chart

export function ChartFindEditor({ q, onUpdate }: Props) {
  const dark = useTheme().theme === 'dark';
  const [tab, setTab] = useState<Tab>('chart'), [lit, setLit] = useState<string | null>(null);
  const chart = q.chart ?? PLAIN, rows = chart.data ?? [], right = useMemo(() => splitLabels(q.correctAnswer), [q.correctAnswer]), many = !!q.multiSelect;
  const setChart = (patch: Partial<ChartSpec>) => onUpdate({ chart: { ...chart, ...patch } });
  // A renamed row stays marked right; a row that is gone does not.
  const keep = (data: ChartRow[], renamed?: Map<string, string>) => { const labels = new Set(data.map(r => r.label.trim())); return right.map(l => renamed?.get(l) ?? l).filter(l => labels.has(l)).join('|||'); };
  const sheet = useDataSheet({
    rows, series: q.chartSeries, unit: q.chartUnit,
    onRows: (data, renamed) => onUpdate({ chart: { ...chart, data }, correctAnswer: keep(data, renamed) }),
    onSeries: (names, edit) => { const data = edit(rows); onUpdate({ chartSeries: names, chart: { ...chart, data, ...(names ? {} : { stacked: undefined }) }, correctAnswer: keep(data) }); },
  });
  const mark = (l: string) => onUpdate({ correctAnswer: (many ? (right.includes(l) ? right.filter(x => x !== l) : [...right, l]) : [l]).join('|||') });
  const plot = useMemo(() => questionPlot(chart, chart.data ?? [], q, dark), [chart, q, dark]);
  const state = useMemo(() => (right.length ? (l: string) => (right.includes(l) ? { tone: 'right' as const, tag: 'Right answer' } : undefined) : undefined), [right]);
  const status: Status = !hasData(rows) ? { warn: true, text: 'Add the data for the chart.' }
    : right.length ? { text: `Right answer: ${right.join(', ')}.${q.chartHideValues ? ' Values stay hidden, so learners read the axis.' : ''}` }
    : { warn: true, text: 'Click the right answer on the chart.' };
  return (
    <Shell status={status} onData={sheet.open} stage={
      <div className="cx-ed-c">
        <TitleInput q={q} onUpdate={onUpdate} />
        {q.chartUnit && <p className="cx-ch-s">{capital(q.chartUnit)}</p>}
        <Drawing plot={plot} onData={sheet.open} dark={dark} height={300} lit={lit} onLit={setLit} state={state} tips={!q.chartHideValues && !(!!lit && right.includes(lit))} onPick={mark} label="Chart. Click the right answer." />
      </div>
    }>
      <Tabs items={QUESTION_TABS} at={tab} set={setTab} />
      {tab === 'chart' && (
        <ChartControls chart={chart} set={setChart} n={seriesCount(q.chartSeries)} types={FIND_TYPES} keys={['stacked', 'labels']}>
          <Switch label="Values on hover" hint="Off, learners read the axis" on={!q.chartHideValues} set={on => onUpdate({ chartHideValues: !on || undefined })} />
        </ChartControls>
      )}
      {tab === 'answer' && (
        <Group title="Right answer">
          <p className="cx-eg-s">Click it on the chart, or here.</p>
          <div className="cx-chips">{plot.rows.map(r => <button key={r.l} type="button" aria-pressed={right.includes(r.l)} onClick={() => mark(r.l)}>{r.l}</button>)}</div>
          <Switch label="More than one right answer" on={many} set={on => onUpdate({ multiSelect: on || undefined, ...(!on && right.length > 1 ? { correctAnswer: right[0] } : {}) })} />
        </Group>
      )}
      {tab === 'text' && <TextTab q={q} onUpdate={onUpdate} />}
      {sheet.dialog}
    </Shell>
  );
}

// ---- Compare: chart cards. CompareEditor adds cards and removes them.

export function ChartCompareEditor({ q, onUpdate, onRemove }: Props & { onRemove: (id: string) => void }) {
  const dark = useTheme().theme === 'dark';
  const [tab, setTab] = useState<'chart' | 'answer'>('chart'), [picked, setPicked] = useState(0), [lit, setLit] = useState<string | null>(null);
  const cards = useMemo(() => q.compareCards ?? [], [q.compareCards]), at = Math.min(picked, cards.length - 1), card = cards[at], chart = card?.chart ?? PLAIN;
  const base = q.compareChartData ?? [], own = !!q.compareChartOwnData, n = seriesCount(q.chartSeries), rightAt = cards.findIndex(c => c.id === q.correctAnswer);
  const setChart = (patch: Partial<ChartSpec>) => onUpdate({ compareCards: cards.map((c, k) => (k === at ? { ...c, chart: { ...chart, ...patch } } : c)) });
  const copy = (rows: ChartRow[]) => rows.map(r => ({ ...r }));
  // Series reach every card: their own copies reshape the same way, and two or more turn pie and donut cards into columns.
  const onSeries = (names: string[] | undefined, edit: RowEdit) => onUpdate({
    chartSeries: names, compareChartData: edit(base),
    compareCards: cards.map(c => {
      if (!c.chart) return c;
      const next = { ...c.chart, ...(own && c.chart.data ? { data: edit(c.chart.data) } : {}) };
      if (names && isRound(next.type)) next.type = 'column';
      if (!names) delete next.stacked;
      return { ...c, chart: next };
    }),
  });
  const shared = {
    series: q.chartSeries, unit: q.compareChartUnit, onSeries,
    extra: <Field label="Unit"><input value={q.compareChartUnit ?? ''} placeholder="$" onChange={e => onUpdate({ compareChartUnit: e.target.value })} /></Field>,
  };
  const sheet = useDataSheet({
    ...shared, rows: base,
    // New, renamed and removed rows reach each card's own copy, so it stays lined up with the table.
    onRows: (rows, _, edit) => onUpdate({ compareChartData: rows, ...(own ? { compareCards: cards.map(c => (c.chart ? { ...c, chart: { ...c.chart, data: edit(c.chart.data ?? base) } } : c)) } : {}) }),
  });
  const ownRows = chartRows(q, chart), ownSheet = useDataSheet({ ...shared, rows: ownRows, onRows: data => setChart({ data }) });
  const setOwn = (on: boolean) => onUpdate({
    compareChartOwnData: on,
    compareCards: cards.map(c => { if (!c.chart) return c; const { data: _drop, ...rest } = c.chart; return { ...c, chart: on ? { ...rest, data: copy(base) } : rest }; }),
  });
  const plots = useMemo(() => cards.map(c => questionPlot(c.chart ?? PLAIN, chartRows(q, c.chart), q, dark)), [cards, q, dark]);
  const differs = ownRows.filter(r => { const t = base.find(b => b.label === r.label); return !t || rowValues(t, n).join() !== rowValues(r, n).join(); }).map(r => r.label);
  const status: Status = !hasData(base) ? { warn: true, text: 'Add the data for the charts.' }
    : rightAt < 0 ? { warn: true, text: 'Choose the right answer.' } : { text: `Chart ${rightAt + 1} is the right answer.` };
  return (
    <Shell status={status} onData={sheet.open} stage={
      <div className="cx-cmp">
        {cards.map((c, k) => (
          <div key={c.id} className="cx-cc" data-on={k === at} onClick={() => setPicked(k)}>
            <div className="cx-cc-r">
              <button type="button" className="cx-cc-h" aria-pressed={k === at}>Chart {k + 1}{k === rightAt && <span className="cx-rt">Right answer</span>}</button>
              {cards.length > 2 && <button type="button" className="cx-ib" aria-label={`Remove chart ${k + 1}`} title="Remove" onClick={e => { e.stopPropagation(); onRemove(c.id); }}><Trash size={16} /></button>}
            </div>
            <Drawing plot={plots[k]} onData={sheet.open} dark={dark} height={220} lit={lit} onLit={setLit} label={`Chart ${k + 1}`} />
          </div>
        ))}
      </div>
    }>
      <Tabs items={[['chart', 'Chart'], ['answer', 'Answer']]} at={tab} set={setTab} />
      {tab === 'chart' && card && (
        <>
          <Seg label="Chart to edit" at={String(at)} set={v => setPicked(Number(v))} items={cards.map((_, k) => [String(k), `Chart ${k + 1}`] as const)} />
          <ChartControls chart={chart} set={setChart} n={n} />
          <Group title="Data">
            <Switch label="Each chart has its own data" hint="For questions such as which chart is honest" on={own} set={setOwn} />
            {own && (
              <>
                <button type="button" className="cx-ln" onClick={ownSheet.open}><Table size={15} /> Edit the values of Chart {at + 1}</button>
                <button type="button" className="cx-ln" onClick={() => setChart({ data: copy(base) })}>Copy from the table</button>
                {differs.length > 0 && <p className="cx-warn">Different from the table: {differs.join(', ')}.</p>}
              </>
            )}
          </Group>
        </>
      )}
      {tab === 'answer' && <Group title="Right answer"><Seg label="Right answer" at={q.correctAnswer ?? ''} set={id => onUpdate({ correctAnswer: id })} items={cards.map((c, k) => [c.id, `Chart ${k + 1}`] as const)} /></Group>}
      {sheet.dialog}{ownSheet.dialog}
    </Shell>
  );
}

// ---- Build the chart

const CHECK_LABEL: Record<BuildCheck, string> = { type: 'Chart type', axis: 'Axis starts at zero', focus: 'Highlight', note: 'Note', clutter: 'No clutter', sort: 'Order', title: 'Title' };

export function ChartBuildEditor({ q, onUpdate }: Props) {
  const dark = useTheme().theme === 'dark';
  const [tab, setTab] = useState<'marking' | 'titles'>('marking'), [lit, setLit] = useState<string | null>(null);
  const chart = q.chart ?? PLAIN, rows = useMemo(() => q.chart?.data ?? [], [q.chart?.data]), series = useMemo(() => buildSeries(q), [q]);
  const rules = useMemo(() => parseBuildRules(q.correctAnswer), [q.correctAnswer]), counted = countedChecks(rules);
  const titles = [q.options?.[0] ?? '', q.options?.[1] ?? ''], labels = rows.map(r => r.label.trim()).filter(Boolean);
  // Which option is marked right, kept here too so clearing its text and typing again keeps the mark.
  const [rightAt, setRightAt] = useState(() => (rules.title ? titles.indexOf(rules.title) : -1)), right = rules.title ? titles.indexOf(rules.title) : rightAt;
  const setRules = (patch: Partial<ChartBuildRules>, more?: Partial<CourseQuestion>) => onUpdate({ correctAnswer: buildRulesAnswer({ ...rules, ...patch }), ...more });
  // A renamed row keeps the rules that point at it; a rule on a removed row is dropped.
  const setRows = (data: ChartRow[], renamed?: Map<string, string>, more?: Partial<CourseQuestion>) => {
    const keep = (l: string) => { const now = renamed?.get(l) ?? l; return data.some(r => r.label.trim() === now) ? now : ''; };
    setRules({ focus: keep(rules.focus), note: keep(rules.note) }, { chart: { ...chart, data }, ...more });
  };
  const setTitle = (i: number, text: string) => setRules(i === right ? { title: text.trim() ? text : '' } : {}, { options: titles.map((x, k) => (k === i ? text : x)) });
  const sheet = useDataSheet({
    rows, series: q.chartSeries, unit: q.chartUnit, label: q.chartLabel, onLabel: chartLabel => onUpdate({ chartLabel }),
    onRows: (data, renamed) => setRows(data, renamed), onSeries: (names, edit) => setRows(edit(rows), undefined, { chartSeries: names }),
  });
  const { title, plot } = useMemo(() => {
    const ink = storyInk(dark, plotInk(dark).card), drawing = storyDrawing(fullMarksChart(rules, rows, series.length), rows, series, ink, q.chartLabel, q.chartUnit);
    return { title: drawing.spec.title, plot: storyPlot(drawing, ink.cat, q.chartUnit, q.chartLabel) };
  }, [rules, rows, series, dark, q.chartLabel, q.chartUnit]);
  const problem = labels.length < 2 ? 'Add at least two labelled rows.'
    : new Set(labels).size !== labels.length ? 'Give every row a different label.'
    : !titles.every(x => x.trim()) ? 'Write both title options.'
    : !counted.length ? 'Pick at least one check that counts.'
    : rules.pass <= 0 ? 'Set a pass mark above 0, or every chart counts as correct.'
    // The plain starting chart with only the right title picked must not be correct.
    : buildPasses(rules, { ...startChart(series.length), title: rules.title, showTitle: !!rules.title }, rows, series) ? 'A learner who only picks the right title already passes. Add a rule or raise the pass mark.' : '';
  const labelSelect = (name: string, value: string, set: (v: string) => void) => <Field label={name}><select value={labels.includes(value) ? value : ''} onChange={e => set(e.target.value)}><option value="">None</option>{labels.map((l, i) => <option key={i}>{l}</option>)}</select></Field>;
  return (
    <Shell status={problem ? { warn: true, text: problem } : { text: `Ready. A chart is correct when it passes ${rules.pass}% of the checks that count.` }} onData={sheet.open} stage={
      <div className="cx-ed-c">
        <p className="cx-eg-s">A full-marks chart, drawn from your marking</p>
        {title && <p className="cx-ch-t">{title}</p>}
        {q.chartUnit && <p className="cx-ch-s">{capital(q.chartUnit)}</p>}
        <Drawing plot={plot} onData={sheet.open} dark={dark} height={300} lit={lit} onLit={setLit} label="A full-marks chart" />
      </div>
    }>
      <Tabs items={[['marking', 'Marking'], ['titles', 'Titles']]} at={tab} set={setTab} />
      {tab === 'marking' && (
        <>
          <Group title="Chart types that pass">
            <TypeButtons small types={STORY_CHART_TYPES.map(t => t.value)} at={rules.types} set={t => setRules({ types: rules.types.includes(t) ? rules.types.filter(x => x !== t) : [...rules.types, t] })} />
          </Group>
          <Group title="Rules">
            {labelSelect('Highlight', rules.focus, focus => setRules({ focus }))}
            {labelSelect('Note on', rules.note, note => setRules({ note }))}
            <p className="cx-eg-s">Order</p>
            <Seg label="Order" at={rules.sort} set={sort => setRules({ sort })} items={[['', 'Any'], ['desc', 'Largest'], ['asc', 'Smallest']]} />
          </Group>
          <Group title="Checks that count">
            {BUILD_CHECKS.map(k => {
              const on = rules.checks.includes(k);
              return <Switch key={k} label={CHECK_LABEL[k]} hint={on && !counted.includes(k) ? 'Set its rule first' : undefined} on={on} set={v => setRules({ checks: v ? [...rules.checks, k] : rules.checks.filter(x => x !== k) })} />;
            })}
            <Field label="Pass mark (%)"><input type="number" min={0} max={100} value={rules.pass} onChange={e => setRules({ pass: Number(e.target.value) || 0 })} /></Field>
          </Group>
        </>
      )}
      {tab === 'titles' && (
        <>
          <Group title="Titles learners choose from">
            <p className="cx-eg-s">Mark the one that states the point.</p>
            {titles.map((text, i) => (
              <div key={i} className="cx-to">
                <button type="button" role="radio" aria-checked={right === i} aria-label={`Title ${i + 1} is right`} disabled={!text.trim()} onClick={() => { setRightAt(i); setRules({ title: text }); }}><span className="cx-rd" data-on={right === i} /></button>
                <input className="cx-fi" aria-label={`Title ${i + 1}`} value={text} placeholder={i ? 'Northern sales jumped after the training' : 'Sales by region'} onChange={e => setTitle(i, e.target.value)} />
              </div>
            ))}
          </Group>
          <Group title="Data names">
            <Field label="Label column"><input value={q.chartLabel ?? ''} placeholder="Region" onChange={e => onUpdate({ chartLabel: e.target.value })} /></Field>
            <UnitField q={q} onUpdate={onUpdate} />
          </Group>
        </>
      )}
      {sheet.dialog}
    </Shell>
  );
}
