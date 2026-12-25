'use client';

// The chart question types as learners see them (course player and certification exams).
// Fix the chart: learners change a misleading chart's type and switches until it is fair; their
// answer is the chart as they leave it, and they can look back at the original at any time.
// Find on the chart: learners click the bar or point that answers the question.
// Compare: two to four charts, and one pick. A pick is outlined in blue; once checked, green and red
// outlines say what was right. With two or more series (`chartSeries`), pie and donut are
// off, fix gains a Stack the series switch, and find picks a whole category.
// Rules: lib/chart-questions.ts.

import { useMemo, useState } from 'react';
import type React from 'react';
import { ArrowCounterClockwise } from '@phosphor-icons/react';
import type { ChartSpec, ChartType, CourseQuestion } from '@/lib/course-schema';
import { CHART_TYPES, chartRows, chartSummary, isRound, rowValues, seriesCount } from '@/lib/chart';
import { CHART_SWITCH_LABEL, chartSettings, chartSwitches, fixChecks, fixPasses, fixedSettings, parseFixRules, parseSettings, settingsAnswer, splitLabels, type ChartSwitch } from '@/lib/chart-questions';
import { compareCardName } from '@/lib/compare';
import { capital, questionPlot, type PlotSpec } from '@/lib/plot-spec';
import { Plot } from '@/components/charts/Plot';
import { PickCard } from '@/components/CompareParts';
import { ChartScope, DataTable, Legend, Mark, Seg, TypeButtons } from '@/components/charts/parts';

export const QUESTION_TYPES: ChartType[] = CHART_TYPES.map(t => t.value);

/** Series names above a chart. Lines name theirs at their ends. */
export const SeriesLegend = ({ plot }: { plot: PlotSpec }) => (plot.names && plot.type !== 'line' && plot.type !== 'area' ? <Legend names={plot.names} colours={plot.cat} /> : null);

/** A question chart's title and unit; a unit the title already gives is not repeated. */
function Heading({ q }: { q: CourseQuestion }) {
  const unit = q.chartUnit?.trim();
  return <>{q.chartTitle && <p className="cx-ch-t">{q.chartTitle}</p>}{unit && !q.chartTitle?.includes(`(${unit})`) && <p className="cx-ch-s">{capital(unit)}</p>}</>;
}

interface ChartQuestionProps {
  q: CourseQuestion;
  isDark: boolean;
  /** The stored answer: the chart's settings as JSON (fix), or the picked labels (find). */
  value: string | null;
  /** Empty when the learner has cleared their answer. */
  onChange: (answer: string) => void;
  /** True once the answer is checked: right and wrong show, and changes stop. */
  checked: boolean;
  /** A taller chart where there is room beside or under it, as in an exam. */
  tall?: boolean;
}

const SWITCH_HELP: Record<ChartSwitch, string> = {
  stacked: 'One bar per category, split by series', zero: 'Bar lengths match the values', sorted: 'Sorts the categories by value', labels: 'Shows each value on the chart',
};

/** The fix question's chart with the settings (JSON) that are showing. */
function FixPlot({ q, isDark, settings, tall }: { q: CourseQuestion; isDark: boolean; settings: string; tall?: boolean }) {
  const [lit, setLit] = useState<string | null>(null);
  const chart = useMemo((): ChartSpec => ({ ...q.chart, ...JSON.parse(settings) }), [q.chart, settings]);
  const plot = useMemo(() => questionPlot(chart, chart.data ?? [], q, isDark), [chart, q, isDark]);
  return (
    <>
      <SeriesLegend plot={plot} />
      <Plot spec={plot} dark={isDark} height={tall ? 360 : 300} lit={lit} onLit={setLit} label={`${q.chartTitle ? `${q.chartTitle}. ` : ''}${chartSummary(chart, chart.data ?? [], q.chartUnit, false, q.chartSeries)}`} />
    </>
  );
}

export function ChartFixQuestion({ q, isDark, value, onChange, checked, tall }: ChartQuestionProps) {
  const [picked, setView] = useState<'original' | 'mine' | 'fixed'>('mine');
  // Checking an answer shows the learner's own chart first.
  const [wasChecked, setWasChecked] = useState(checked);
  if (wasChecked !== checked) { setWasChecked(checked); setView('mine'); }
  const chart: ChartSpec = useMemo(() => q.chart ?? { type: 'column' }, [q.chart]);
  const n = seriesCount(q.chartSeries), start = chartSettings(chart), mine = parseSettings(value) ?? start;
  const rules = useMemo(() => parseFixRules(q.correctAnswer), [q.correctAnswer]), pass = fixPasses(rules, mine), ruled = checked && rules.types.length > 0;
  const view = picked === 'fixed' && !(ruled && !pass) ? 'mine' : picked;
  const shown = view === 'original' ? start : view === 'fixed' ? fixedSettings(rules, mine) : mine, ok = fixChecks(rules, shown), marked = checked && view !== 'original';
  const shownKey = settingsAnswer(shown), startKey = settingsAnswer(start), changed = settingsAnswer(mine) !== startKey;
  // Back to how it started is no answer yet, so Check answer waits for a change.
  const set = (patch: Partial<typeof mine>) => { setView('mine'); const next = settingsAnswer(chartSettings({ ...mine, ...patch })); onChange(next === startKey ? '' : next); };
  // A switch that does not apply to the chart showing: the axis on a pie, stacking on a line.
  const offNote = (k: ChartSwitch) => (k === 'zero' && isRound(shown.type) ? 'Not used by pie charts' : k === 'stacked' && shown.type === 'line' ? 'Lines are never stacked' : '');

  return (
    <ChartScope dark={isDark}>
      <div className="cx-fx">
        <div className="cx-fx-c" data-r={checked && (view === 'fixed' || (view === 'mine' && pass))} data-w={checked && view === 'mine' && !pass}>
          <div className="cx-ch-bar">
            <Seg label="Which chart to show" at={view} set={setView} items={[['original', 'Original'], ['mine', 'Your version'], ...(ruled && !pass ? [['fixed', 'Fixed version'] as const] : [])]} />
            {!checked && <button type="button" className="cx-ib cx-tx" disabled={!changed} onClick={() => { setView('mine'); onChange(''); }}><ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" /> Reset</button>}
          </div>
          <Heading q={q} />
          <FixPlot q={q} isDark={isDark} settings={shownKey} tall={tall} />
        </div>
        <div className="cx-fx-p">
          <p className="cx-lb">Chart type{marked && rules.types.length > 0 && <Mark ok={ok.type} />}</p>
          <TypeButtons types={QUESTION_TYPES} at={shown.type} set={type => set({ type })} isOff={t => checked || (n > 1 && isRound(t))} offNote={checked ? undefined : 'A pie shows one series only'} />
          <div className="cx-sw">
            {chartSwitches(n).map(k => {
              const note = offNote(k), on = !note && shown[k];
              return (
                <button key={k} type="button" role="switch" aria-checked={on} disabled={checked || !!note} onClick={() => set({ [k]: !mine[k] })}>
                  <span><b>{CHART_SWITCH_LABEL[k]}</b><small>{note || SWITCH_HELP[k]}</small></span>
                  {marked && rules[k] !== 'any' && !note && <Mark ok={ok[k]} />}
                  <i data-on={on} data-off={!!note} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ChartScope>
  );
}

export function ChartFindQuestion({ q, isDark, value, onChange, checked, tall, pickColor }: ChartQuestionProps & {
  /** Exams fill the picked mark with this colour rather than outlining it and fading the rest. */
  pickColor?: string;
}) {
  const [lit, setLit] = useState<string | null>(null);
  const chart: ChartSpec = useMemo(() => q.chart ?? { type: 'column' }, [q.chart]), many = !!q.multiSelect;
  const plot = useMemo(() => questionPlot(chart, chart.data ?? [], q, isDark), [chart, q, isDark]);
  const picked = useMemo(() => splitLabels(value), [value]), right = useMemo(() => splitLabels(q.correctAnswer), [q.correctAnswer]);
  const state = useMemo(() => (picked.length === 0 || pickColor ? undefined : (l: string) => {
    const mine = picked.includes(l);
    if (!checked) return mine ? { tone: 'pick' as const } : undefined;
    if (right.includes(l)) return { tone: 'right' as const, tag: mine ? 'Correct' : many ? 'Missed' : 'Right answer' };
    return mine ? { tone: 'wrong' as const, tag: many ? 'Not this one' : 'Your answer' } : undefined;
  }), [picked, right, checked, many, pickColor]);
  const pick = (l: string) => { if (!checked) onChange((many ? (picked.includes(l) ? picked.filter(x => x !== l) : [...picked, l]) : [l]).join('|||')); };

  return (
    <ChartScope dark={isDark}>
      <div className="cx-fx-c">
        <div className="cx-fd">
          <div><Heading q={q} /></div>
          <p className="cx-an" data-on={picked.length > 0} aria-live="polite">
            {picked.length
              ? <>{many ? 'Your answers: ' : 'Your answer: '}{picked.map((l, i) => <span key={l}>{i > 0 && ', '}<b>{l}</b></span>)}</>
              : many ? 'Click every one that fits' : 'Click the answer on the chart'}
          </p>
        </div>
        <SeriesLegend plot={plot} />
        {/* A tagged mark says enough: its tooltip would sit on the tag. */}
        <Plot spec={plot} dark={isDark} height={tall ? 370 : 310} lit={lit} onLit={setLit} onPick={pick} state={state} fill={pickColor ? l => (picked.includes(l) ? pickColor : undefined) : undefined} tips={!q.chartHideValues && !(checked && !!lit && !!state?.(lit))}
          label={`${q.chartTitle ? `${q.chartTitle}. ` : ''}${chartSummary(chart, chart.data ?? [], q.chartUnit, q.chartHideValues, q.chartSeries)}. Use the arrow keys to move and Enter to pick.`} />
      </div>
    </ChartScope>
  );
}

/** The cards of a compare question about charts. All share one hover, so an item lights up in every
 *  chart at once. When each card has its own data, the true numbers show above them. */
export function ChartCompareCards({ q, isDark, selected, onSelect, checked }: { q: CourseQuestion; isDark: boolean; selected: string | null; onSelect: (id: string) => void; checked: boolean }) {
  const [lit, setLit] = useState<string | null>(null);
  const cards = useMemo(() => q.compareCards ?? [], [q.compareCards]), n = seriesCount(q.chartSeries);
  const plots = useMemo(() => cards.map(c => questionPlot(c.chart ?? { type: 'column' }, chartRows(q, c.chart), q, isDark)), [cards, q, isDark]);
  return (
    <ChartScope dark={isDark}>
      {q.compareChartOwnData && (
        <div className="cx-tb">
          <DataTable rows={(q.compareChartData ?? []).map(r => ({ l: r.label.trim(), v: rowValues(r, n) }))} names={n > 1 ? q.chartSeries! : ['Value']} label="Label" unit={q.compareChartUnit} lit={lit} onLit={setLit} />
        </div>
      )}
      <div className="cq-cards cq-pickers">
        {cards.map((card, i) => {
          const name = compareCardName('chart', i);
          return (
            <PickCard key={card.id} kind="chart" dark={isDark} name={name} picked={selected === card.id} right={card.id === q.correctAnswer} checked={checked} onPick={() => onSelect(card.id)}>
              <div className="cq-plot">
                <SeriesLegend plot={plots[i]} />
                <Plot spec={plots[i]} dark={isDark} height={270} lit={lit} onLit={setLit} label={`${name}: ${chartSummary(card.chart ?? { type: 'column' }, chartRows(q, card.chart), q.compareChartUnit, false, q.chartSeries)}`} />
              </div>
            </PickCard>
          );
        })}
      </div>
    </ChartScope>
  );
}
