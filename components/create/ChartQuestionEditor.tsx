'use client';

// Course and certification editor panels for the two chart question types, built from ChartKit.
// Fix the chart: the data, the misleading chart learners start with, and what counts as fixed.
// Find on the chart: the data, the chart, and the right answer, marked by clicking it in the
// preview. Both take 2-4 series from the data table (`chartSeries`). Learner views:
// components/ChartQuestions.tsx; rules: lib/chart-questions.ts.

import { useState } from 'react';
import type { ChartRow, ChartSpec, ChartType, CourseQuestion } from '@/lib/course-schema';
import { CHART_TYPES, isRound, seriesCount } from '@/lib/chart';
import { CHART_SWITCH_LABEL, chartSettings, chartSwitches, fixPasses, fixRulesAnswer, parseFixRules, splitLabels, type ChartRule } from '@/lib/chart-questions';
import { useC } from '@/lib/theme';
import { useTheme } from '@/components/ThemeProvider';
import { Chart } from '@/components/Chart';
import { BLUE, ChartDataTable, ChartSwitches, ChartTypeChips, Toggle, dataTableBasis, type RowEdit } from '@/components/create/ChartKit';

interface Props {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
}

const RULES: { value: ChartRule; label: string }[] = [{ value: 'on', label: 'Must be on' }, { value: 'off', label: 'Must be off' }, { value: 'any', label: 'Either' }];
const FIND_TYPES: ChartType[] = ['column', 'bar', 'line'];

/** Title and unit, shared by both editors. */
function TitleUnit({ q, onUpdate, titleHint }: Props & { titleHint: string }) {
  const C = useC();
  const style = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  return (
    <div className="flex flex-wrap gap-4">
      <div className="min-w-0 flex-[2_1_260px]">
        <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`ch-title-${q.id}`}>Chart title <span style={{ fontWeight: 500 }}>(optional)</span></label>
        <input id={`ch-title-${q.id}`} type="text" value={q.chartTitle ?? ''} onChange={e => onUpdate({ chartTitle: e.target.value })}
          placeholder={titleHint} className="w-full rounded-lg px-4 py-3 text-sm outline-none" style={style} />
      </div>
      <div className="min-w-0 flex-[1_1_140px]">
        <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`ch-unit-${q.id}`}>Unit <span style={{ fontWeight: 500 }}>(optional)</span></label>
        <input id={`ch-unit-${q.id}`} type="text" value={q.chartUnit ?? ''} onChange={e => onUpdate({ chartUnit: e.target.value })}
          placeholder="GHS" className="w-full rounded-lg px-4 py-3 text-sm outline-none" style={style} />
      </div>
    </div>
  );
}

export function ChartFixEditor({ q, onUpdate }: Props) {
  const C = useC();
  const { theme } = useTheme();
  const [hover, setHover] = useState<string | null>(null);
  const chart: ChartSpec = q.chart ?? { type: 'column' };
  const rules = parseFixRules(q.correctAnswer);
  const setChart = (patch: Partial<ChartSpec>) => onUpdate({ chart: { ...chart, ...patch } });
  const setRules = (patch: Partial<typeof rules>) => onUpdate({ correctAnswer: fixRulesAnswer({ ...rules, ...patch }) });
  const nothingToFix = rules.types.length > 0 && fixPasses(rules, chartSettings(chart));
  const n = seriesCount(q.chartSeries);
  const switches = chartSwitches(n);
  // Two or more series rule out pie and donut; back to one, nothing is stacked.
  const setSeries = (names: string[] | undefined, edit: RowEdit) => onUpdate({
    chartSeries: names,
    chart: { ...chart, data: edit(chart.data ?? []), ...(names ? (isRound(chart.type) ? { type: 'column' as const } : {}) : { stacked: undefined }) },
    correctAnswer: fixRulesAnswer(names ? { ...rules, types: rules.types.filter(t => !isRound(t)) } : { ...rules, stacked: 'any' }),
  });

  return (
    <div className="space-y-6">
      <TitleUnit q={q} onUpdate={onUpdate} titleHint="Q3 sales by region (GHS)" />

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[0_1_auto]" style={{ flexBasis: dataTableBasis(q.chartSeries) }}>
          <ChartDataTable rows={chart.data ?? []} series={q.chartSeries} onChange={data => setChart({ data })} onSeries={setSeries} hover={hover} onHover={setHover} />
        </div>
        <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-3">
          <span className="text-xs font-semibold" style={{ color: C.faint }}>The chart learners start with</span>
          <div className="flex flex-col gap-3 rounded-xl p-3" style={{ background: C.page }}>
            <div className="rounded-lg px-3 pb-2 pt-5" style={{ background: C.card }}>
              <Chart chart={chart} rows={chart.data ?? []} series={q.chartSeries} unit={q.chartUnit} dark={theme === 'dark'} surface={C.card} hover={hover} onHover={setHover} />
            </div>
            <ChartTypeChips value={chart.type} onChange={type => setChart({ type })} surface={C.card} multi={n > 1} />
            <ChartSwitches chart={chart} onChange={setChart} surface={C.card} multi={n > 1} />
          </div>
          <p className="text-xs" style={{ color: C.faint }}>Set up the problem: learners see exactly this chart and fix it.</p>
        </div>
      </div>

      <div>
        <span className="mb-2 block text-xs font-semibold" style={{ color: C.faint }}>What counts as fixed</span>
        <div className="rounded-xl px-4 py-1" style={{ background: C.page }}>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3" style={{ borderBottom: `1px solid ${C.divider}` }}>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold" style={{ color: C.text }}>Chart type</span>
              <span className="text-xs" style={{ color: C.faint }}>Any of the ones you pick is right</span>
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chart types that count as fixed">
              {CHART_TYPES.map(ct => {
                const on = rules.types.includes(ct.value);
                const off = n > 1 && isRound(ct.value);
                return (
                  <button key={ct.value} type="button" role="checkbox" aria-checked={on} disabled={off}
                    onClick={() => setRules({ types: on ? rules.types.filter(x => x !== ct.value) : [...rules.types, ct.value] })}
                    className="h-8 rounded-lg px-2.5 text-[12px] font-semibold disabled:opacity-40" style={{ background: on ? BLUE : C.card, color: on ? '#ffffff' : C.text }}>
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>
          {switches.map((k, i) => (
            <div key={k} className="flex flex-wrap items-center justify-between gap-3 py-3" style={{ borderBottom: i < switches.length - 1 ? `1px solid ${C.divider}` : 'none' }}>
              <span className="text-sm font-semibold" style={{ color: C.text }}>{CHART_SWITCH_LABEL[k]}</span>
              <div role="radiogroup" aria-label={CHART_SWITCH_LABEL[k]} className="flex gap-1 rounded-lg p-0.5" style={{ background: C.pill }}>
                {RULES.map(r => {
                  const on = rules[k] === r.value;
                  return (
                    <button key={r.value} type="button" role="radio" aria-checked={on} onClick={() => setRules({ [k]: r.value })}
                      className="h-8 rounded-md px-2.5 text-[12px] font-semibold"
                      style={{ background: on ? C.card : 'transparent', color: on ? C.text : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,0.12)' : 'none' }}>
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p role="status" className="mt-2 text-xs" style={{ color: nothingToFix || !rules.types.length ? '#b45309' : C.faint }}>
          {!rules.types.length ? 'Pick at least one chart type that counts as fixed.'
            : nothingToFix ? 'The starting chart already counts as fixed. Change it, or the rules, so learners have something to fix.'
            : 'Learners pass when their chart meets every rule. Settings marked Either are up to them.'}
        </p>
      </div>
    </div>
  );
}

export function ChartFindEditor({ q, onUpdate }: Props) {
  const C = useC();
  const { theme } = useTheme();
  const [hover, setHover] = useState<string | null>(null);
  const chart: ChartSpec = q.chart ?? { type: 'column' };
  const rows = chart.data ?? [];
  const right = splitLabels(q.correctAnswer);
  const many = !!q.multiSelect;

  // Renaming one row keeps it marked right. Any other change (a paste, a removed row) keeps only
  // the marked labels still in the data, so the key never jumps to a different row.
  const setRows = (data: ChartRow[], more?: Partial<CourseQuestion>) => {
    const changed = data.length === rows.length ? data.flatMap((r, i) => (r.label !== rows[i].label ? [i] : [])) : [];
    const labels = new Set(data.map(r => r.label.trim()));
    const next = changed.length === 1
      ? right.map(l => (l === rows[changed[0]].label.trim() ? data[changed[0]].label.trim() : l))
      : right.filter(l => labels.has(l));
    onUpdate({ chart: { ...chart, data }, correctAnswer: next.filter(Boolean).join('|||'), ...more });
  };
  const setSeries = (names: string[] | undefined, edit: RowEdit) => setRows(edit(rows), { chartSeries: names });
  const mark = (label: string) => onUpdate({
    correctAnswer: (many ? (right.includes(label) ? right.filter(l => l !== label) : [...right, label]) : [label]).join('|||'),
  });

  return (
    <div className="space-y-6">
      <TitleUnit q={q} onUpdate={onUpdate} titleHint="Monthly sales, 2025 (GHS)" />

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[0_1_auto]" style={{ flexBasis: dataTableBasis(q.chartSeries) }}>
          <ChartDataTable rows={rows} series={q.chartSeries} onChange={data => setRows(data)} onSeries={setSeries} hover={hover} onHover={setHover} />
        </div>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
          <span className="text-xs font-semibold" style={{ color: C.faint }}>Correct answer: click it on the chart</span>
          <div className="flex flex-col gap-3 rounded-xl p-3" style={{ background: C.page }}>
            <div className="rounded-lg px-3 pb-2 pt-6" style={{ background: C.card }}>
              <Chart chart={chart} rows={rows} series={q.chartSeries} unit={q.chartUnit} dark={theme === 'dark'} surface={C.card} hover={hover} onHover={setHover}
                tooltips={!q.chartHideValues} onPick={mark}
                ringFor={l => (right.includes(l) ? `0 0 0 2px ${C.card}, 0 0 0 5px #16a34a` : undefined)} />
            </div>
            <ChartTypeChips value={chart.type} onChange={type => onUpdate({ chart: { ...chart, type } })} types={FIND_TYPES} surface={C.card} />
            <div className="rounded-lg px-3 py-1" style={{ background: C.card }}>
              {[
                { label: 'Values on hover', on: !q.chartHideValues, set: (v: boolean) => onUpdate({ chartHideValues: !v || undefined }) },
                { label: 'More than one right answer', on: many, set: (v: boolean) => onUpdate({ multiSelect: v || undefined, ...(!v && right.length > 1 ? { correctAnswer: right[0] } : {}) }) },
                { label: 'Value labels', on: !!chart.labels, set: (v: boolean) => onUpdate({ chart: { ...chart, labels: v || undefined } }) },
                ...(seriesCount(q.chartSeries) > 1 && chart.type !== 'line'
                  ? [{ label: 'Stack the series', on: !!chart.stacked, set: (v: boolean) => onUpdate({ chart: { ...chart, stacked: v || undefined } }) }] : []),
              ].map(o => (
                <div key={o.label} className="flex items-center justify-between gap-3 py-2 text-[13px] font-medium" style={{ color: C.text }}>
                  {o.label}
                  <Toggle on={o.on} label={o.label} onChange={o.set} />
                </div>
              ))}
            </div>
          </div>
          <p role="status" className="text-xs" style={{ color: right.length ? C.faint : '#b45309' }}>
            {!right.length ? 'Click a bar or point to mark the right answer.'
              : `Right answer: ${right.join(', ')}. ${many ? 'Learners must pick every right one.' : 'Click another to move it.'}${q.chartHideValues ? ' Values stay hidden, so learners read the axis.' : ''}`}
          </p>
        </div>
      </div>
    </div>
  );
}
