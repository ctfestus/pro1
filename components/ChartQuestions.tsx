'use client';

// The two chart question types as learners see them (course player and certification exams).
// Fix the chart: learners change a misleading chart's type and switches until it is fair; their
// answer is the chart as they leave it. Find on the chart: learners click the bar or point that
// answers the question. As with compare cards, outlines are the only right and wrong signal: once
// checked, the chart and each ruled control turn green or red, and the player's result line names
// the right answer. Both sit in two halves from md up:
// the chart, and beside it the controls (fix) or the answer list (find). With two or more series
// (`chartSeries`), pie and donut are off, fix gains a Stack the series switch, and find picks a
// whole category. Rules: lib/chart-questions.ts.

import { useMemo, useState } from 'react';
import type { ChartSpec, CourseQuestion } from '@/lib/course-schema';
import { CHART_TYPES, isRound, seriesCount } from '@/lib/chart';
import { CHART_SWITCH_LABEL, chartSettings, chartSwitches, fixChecks, fixPasses, fixedSettings, parseFixRules, parseSettings, settingsAnswer, splitLabels, type ChartSwitch } from '@/lib/chart-questions';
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
  stacked: 'One bar per category, split by series', zero: 'Bar lengths match the values', sorted: 'Sorts the categories by value', labels: 'Shows each value on the chart',
};

export function ChartFixQuestion({ q, isDark, accent, rightInk, wrongInk, value, onChange, checked }: ChartQuestionProps) {
  const t = ink(isDark);
  const [hover, setHover] = useState<string | null>(null);
  const start: ChartSpec = q.chart ?? { type: 'column' };
  const settings = parseSettings(value) ?? chartSettings(start);
  const [showFixed, setShowFixed] = useState(false);
  const rules = useMemo(() => parseFixRules(q.correctAnswer), [q.correctAnswer]);
  const mine = fixChecks(rules, settings);
  const pass = fixPasses(rules, settings);
  // After a wrong answer learners can flip between their chart and one that meets the rules; the
  // controls follow whichever chart is showing.
  const fixed = checked && !pass && showFixed && rules.types.length > 0;
  const shown = fixed ? fixedSettings(rules, settings) : settings;
  const checks = fixed ? fixChecks(rules, shown) : mine;
  const chart: ChartSpec = { ...start, ...shown };
  const ring = (ruled: boolean, ok: boolean) => (checked && ruled ? `0 0 0 3px ${ok ? rightInk : wrongInk}` : 'none');
  const set = (patch: Partial<typeof settings>) => { if (!checked) onChange(settingsAnswer(chartSettings({ ...settings, ...patch }))); };
  const round = isRound(chart.type);
  const n = seriesCount(q.chartSeries);
  // A switch that does not apply to the chart showing: the axis on a pie, stacking on a line.
  const offNote = (k: ChartSwitch) => (k === 'zero' && round ? 'Not used by pie charts' : k === 'stacked' && chart.type === 'line' ? 'Lines are never stacked' : null);

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="min-w-0 overflow-hidden rounded-2xl transition-shadow"
          style={{ background: t.card, boxShadow: checked ? `0 0 0 3px ${pass || fixed ? rightInk : wrongInk}` : t.idle }}>
          <CompareBar kind="chart" dark={isDark} name={fixed ? 'The fixed chart' : q.chartTitle || 'Your chart'} />
          <div className="px-4 pb-3 pt-6 sm:px-6">
            <Chart chart={chart} rows={start.data ?? []} series={q.chartSeries} unit={q.chartUnit} dark={isDark} surface={t.card} hover={hover} onHover={setHover} />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4 rounded-2xl p-4" style={{ background: t.card }}>
          <div>
            <span className="mb-2 block text-[13px] font-semibold" style={{ color: t.muted }}>Chart type</span>
            <div role="group" aria-label="Chart type" className="flex flex-wrap gap-1.5 rounded-xl p-0.5" style={{ boxShadow: ring(rules.types.length > 0, checks.type) }}>
              {CHART_TYPES.map(ct => {
                const on = shown.type === ct.value;
                const one = n > 1 && isRound(ct.value);  // a pie shows one series only
                return (
                  <button key={ct.value} type="button" disabled={checked || one} onClick={() => set({ type: ct.value })} aria-pressed={on}
                    className="h-9 rounded-lg px-3 text-[13px] font-semibold disabled:cursor-default" style={{ background: on ? accent : t.chip, color: on ? '#ffffff' : t.head, opacity: one ? 0.4 : 1 }}>
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            {chartSwitches(n).map(k => {
              const note = offNote(k);
              const off = !!note;
              const on = !off && shown[k];
              return (
                <button key={k} type="button" role="switch" aria-checked={on} disabled={checked || off} onClick={() => set({ [k]: !settings[k] })}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left disabled:cursor-default"
                  style={{ background: isDark ? '#17181E' : '#F2F5FA', boxShadow: ring(rules[k] !== 'any' && !off, checks[k]) }}>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-medium" style={{ color: t.head }}>{CHART_SWITCH_LABEL[k]}</span>
                    <span className="text-[12px]" style={{ color: t.faint }}>{note ?? SWITCH_HELP[k]}</span>
                  </span>
                  <span className="relative h-[22px] w-9 flex-shrink-0 rounded-full transition-colors" style={{ background: on ? accent : (isDark ? '#4a5060' : '#c4cad3'), opacity: off ? 0.4 : 1 }}>
                    <span className="absolute top-[3px] h-4 w-4 rounded-full bg-white transition-[left]" style={{ left: on ? 17 : 3 }} />
                  </span>
                </button>
              );
            })}
          </div>
          {checked && !pass && rules.types.length > 0 && (
            <button type="button" onClick={() => setShowFixed(v => !v)} aria-pressed={showFixed}
              className="self-start rounded-lg px-3 py-2 text-[13px] font-semibold" style={{ background: t.chip, color: t.head }}>
              {showFixed ? 'Show my chart' : 'Show the fixed chart'}
            </button>
          )}
          {!checked && value && (
            <button type="button" onClick={() => onChange(settingsAnswer(chartSettings(start)))}
              className="self-start rounded-lg px-3 py-2 text-[13px] font-semibold" style={{ background: t.chip, color: t.head }}>
              Start again
            </button>
          )}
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

  const chipRing = (label: string) => {
    if (checked && right.has(label)) return `0 0 0 3px ${rightInk}`;
    if (checked && picked.includes(label)) return `0 0 0 3px ${wrongInk}`;
    return 'none';
  };

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="min-w-0 overflow-hidden rounded-2xl" style={{ background: t.card, boxShadow: t.idle }}>
        <CompareBar kind="chart" dark={isDark} name={q.chartTitle || 'Chart'} />
        <div className="px-4 pb-3 pt-6 sm:px-6">
          <Chart chart={chart} rows={rows} series={q.chartSeries} unit={q.chartUnit} dark={isDark} surface={t.card} hover={hover} onHover={setHover}
            onPick={pick} ringFor={ringFor} tooltips={!q.chartHideValues} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 rounded-2xl p-4" style={{ background: t.card }}>
        <div>
          <span className="block text-[13px] font-semibold" style={{ color: t.muted }}>Your answer</span>
          <span className="mt-0.5 block text-[12px]" style={{ color: t.faint }}>
            {many ? 'Pick every one that answers, on the chart or here.' : 'Click it on the chart, or pick it here.'}
          </span>
        </div>
        <div role="group" aria-label="Answer" className="flex flex-wrap gap-1.5">
          {rows.map(r => {
            const label = r.label.trim();
            const on = picked.includes(label);
            return (
              <button key={r.label} type="button" disabled={checked} onClick={() => pick(label)} aria-pressed={on}
                onMouseEnter={() => setHover(label)} onMouseLeave={() => setHover(null)}
                className="h-9 rounded-lg px-3 text-[13px] font-semibold disabled:cursor-default"
                style={{ background: on ? accent : t.chip, color: on ? '#ffffff' : t.head, boxShadow: chipRing(label) }}>
                {r.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
