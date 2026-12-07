'use client';

// The two chart question types as learners see them (course player and certification exams).
// Fix the chart: learners change a misleading chart's type and switches until it is fair; their
// answer is the chart as they leave it. Find on the chart: learners click the bar or point that
// answers the question. As with compare cards, outlines are the only right and wrong signal: once
// checked, the chart and each ruled control turn green or red. Rules: lib/chart-questions.ts.

import { useMemo, useState } from 'react';
import type { ChartSpec, CourseQuestion } from '@/lib/course-schema';
import { CHART_TYPES } from '@/lib/chart';
import { CHART_SWITCHES, CHART_SWITCH_LABEL, chartSettings, fixChecks, parseFixRules, parseSettings, settingsAnswer, splitLabels, type ChartSwitch } from '@/lib/chart-questions';
import { Chart } from '@/components/Chart';
import { CompareBar } from '@/components/CompareQuestion';

interface ChartQuestionProps {
  q: CourseQuestion;
  isDark: boolean;
  accent: string;
  rightInk: string;
  wrongInk: string;
  /** The stored answer: the chart's settings as JSON (fix), or the picked labels (find). */
  value: string | null;
  onChange: (answer: string) => void;
  /** True once the answer is checked: outlines turn green and red, and changes stop. */
  checked: boolean;
}

const ink = (dark: boolean) => ({
  card: dark ? '#1E1F26' : '#ffffff',
  chip: dark ? '#2a2b34' : '#EEF1F5',
  head: dark ? '#f8fafc' : '#111111',
  muted: dark ? '#A8B5C2' : '#555555',
  faint: dark ? '#94A3B8' : '#767676',
  idle: `0 0 0 1px ${dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)'}`,
});

const SWITCH_HELP: Record<ChartSwitch, string> = {
  zero: 'Bar lengths match the values', sorted: 'Sorts the categories by value', labels: 'Shows each value on the chart',
};

export function ChartFixQuestion({ q, isDark, accent, rightInk, wrongInk, value, onChange, checked }: ChartQuestionProps) {
  const t = ink(isDark);
  const [hover, setHover] = useState<string | null>(null);
  const start: ChartSpec = q.chart ?? { type: 'column' };
  const settings = parseSettings(value) ?? chartSettings(start);
  const chart: ChartSpec = { ...start, ...settings };
  const rules = useMemo(() => parseFixRules(q.correctAnswer), [q.correctAnswer]);
  const checks = fixChecks(rules, settings);
  const pass = checks.type && checks.zero && checks.sorted && checks.labels;
  const ring = (ruled: boolean, ok: boolean) => (checked && ruled ? `0 0 0 3px ${ok ? rightInk : wrongInk}` : 'none');
  const set = (patch: Partial<typeof settings>) => { if (!checked) onChange(settingsAnswer(chartSettings({ ...settings, ...patch }))); };
  const round = chart.type === 'pie' || chart.type === 'donut';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[1_1_520px] overflow-hidden rounded-2xl transition-shadow"
          style={{ background: t.card, boxShadow: checked ? `0 0 0 3px ${pass ? rightInk : wrongInk}` : t.idle }}>
          <CompareBar kind="chart" dark={isDark} name={q.chartTitle || 'Your chart'} />
          <div className="px-4 pb-3 pt-6 sm:px-6">
            <Chart chart={chart} rows={start.data ?? []} unit={q.chartUnit} dark={isDark} surface={t.card} hover={hover} onHover={setHover} />
          </div>
        </div>

        <div className="flex min-w-[240px] flex-[0_1_320px] flex-col gap-4 rounded-2xl p-4" style={{ background: t.card }}>
          <div>
            <span className="mb-2 block text-[13px] font-semibold" style={{ color: t.muted }}>Chart type</span>
            <div role="group" aria-label="Chart type" className="flex flex-wrap gap-1.5 rounded-xl p-0.5" style={{ boxShadow: ring(rules.types.length > 0, checks.type) }}>
              {CHART_TYPES.map(ct => {
                const on = settings.type === ct.value;
                return (
                  <button key={ct.value} type="button" disabled={checked} onClick={() => set({ type: ct.value })} aria-pressed={on}
                    className="h-9 rounded-lg px-3 text-[13px] font-semibold disabled:cursor-default" style={{ background: on ? accent : t.chip, color: on ? '#ffffff' : t.head }}>
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            {CHART_SWITCHES.map(k => {
              const off = k === 'zero' && round;
              const on = !off && settings[k];
              return (
                <button key={k} type="button" role="switch" aria-checked={on} disabled={checked || off} onClick={() => set({ [k]: !settings[k] })}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left disabled:cursor-default"
                  style={{ background: isDark ? '#17181E' : '#F2F5FA', boxShadow: ring(rules[k] !== 'any' && !off, checks[k]) }}>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-medium" style={{ color: t.head }}>{CHART_SWITCH_LABEL[k]}</span>
                    <span className="text-[12px]" style={{ color: t.faint }}>{off ? 'Not used by pie charts' : SWITCH_HELP[k]}</span>
                  </span>
                  <span className="relative h-[22px] w-9 flex-shrink-0 rounded-full transition-colors" style={{ background: on ? accent : (isDark ? '#4a5060' : '#c4cad3'), opacity: off ? 0.4 : 1 }}>
                    <span className="absolute top-[3px] h-4 w-4 rounded-full bg-white transition-[left]" style={{ left: on ? 17 : 3 }} />
                  </span>
                </button>
              );
            })}
          </div>
          {checked && rules.types.length > 0 && (
            <p role="status" className="sr-only">
              {pass ? 'Your chart meets every rule.' : `Still to fix: ${[!checks.type && 'chart type', ...CHART_SWITCHES.filter(k => !checks[k]).map(k => CHART_SWITCH_LABEL[k].toLowerCase())].filter(Boolean).join(', ')}.`}
            </p>
          )}
          {!checked && value && (
            <button type="button" onClick={() => onChange(settingsAnswer(chartSettings(start)))}
              className="self-start rounded-lg px-3 py-2 text-[13px] font-semibold" style={{ background: t.chip, color: t.head }}>
              Start again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ChartFindQuestion({ q, isDark, accent, rightInk, wrongInk, value, onChange, checked }: ChartQuestionProps) {
  const t = ink(isDark);
  const [hover, setHover] = useState<string | null>(null);
  const chart: ChartSpec = q.chart ?? { type: 'column' };
  const rows = (chart.data ?? []).filter(r => r.label.trim());
  const picked = splitLabels(value);
  const right = useMemo(() => new Set(splitLabels(q.correctAnswer)), [q.correctAnswer]);
  const many = !!q.multiSelect;

  const pick = (label: string) => {
    if (checked) return;
    const next = many ? (picked.includes(label) ? picked.filter(l => l !== label) : [...picked, label]) : [label];
    onChange(next.join('|||'));
  };
  const ringFor = (label: string) => {
    const gap = `0 0 0 2px ${t.card}`;
    if (checked && right.has(label)) return `${gap}, 0 0 0 5px ${rightInk}`;
    if (checked && picked.includes(label)) return `${gap}, 0 0 0 5px ${wrongInk}`;
    if (!checked && picked.includes(label)) return `${gap}, 0 0 0 4px ${accent}`;
    return undefined;
  };

  return (
    <div className="overflow-hidden rounded-2xl" style={{ background: t.card, boxShadow: t.idle }}>
      <CompareBar kind="chart" dark={isDark} name={q.chartTitle || 'Chart'}>
        <span className="text-[13px] font-medium" style={{ color: t.muted }}>
          {picked.length ? `Your answer: ${picked.join(', ')}` : many ? 'Click every bar that answers' : 'Click a bar to answer'}
        </span>
      </CompareBar>
      <div className="mx-auto max-w-[900px] px-4 pb-4 pt-7 sm:px-7">
        <Chart chart={chart} rows={rows} unit={q.chartUnit} dark={isDark} surface={t.card} hover={hover} onHover={setHover}
          onPick={pick} ringFor={ringFor} tooltips={!q.chartHideValues} />
      </div>
      {checked && right.size > 0 && <p role="status" className="sr-only">Right answer: {[...right].join(', ')}.</p>}
      {/* The same choice for keyboards and screen readers; it shows when focused. */}
      <div role="group" aria-label="Answer" className="sr-only flex-wrap gap-1.5 px-4 pb-4 focus-within:not-sr-only focus-within:flex sm:px-7">
        {rows.map(r => (
          <button key={r.label} type="button" disabled={checked} onClick={() => pick(r.label.trim())} aria-pressed={picked.includes(r.label.trim())}
            className="h-8 rounded-lg px-2.5 text-[12px] font-semibold" style={{ background: picked.includes(r.label.trim()) ? accent : t.chip, color: picked.includes(r.label.trim()) ? '#ffffff' : t.head }}>
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
