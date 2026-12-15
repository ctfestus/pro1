'use client';

// Build the chart, as learners see it in a certification exam: the same Data and Design steps,
// report canvas and Visualizations pane as the virtual experience chart task, with two titles to
// pick from instead of a typed one. The data comes with the question and is read-only.
// The answer is the chart as JSON; exams strip the rules, so nothing here says right or wrong.
// Rules and marking: lib/chart-build.ts.

import { useEffect, useMemo, useState } from 'react';
import type { CourseQuestion } from '@/lib/course-schema';
import { buildSeries, parseBuildAnswer, startChart } from '@/lib/chart-build';
import { nextSelection, storyInk, type StoryChart } from '@/lib/chart-story';
import { DataTab, type Cells } from '@/components/ve/chart-story/DataTab';
import { DataCard, ReportFrame, StepTabs } from '@/components/ve/chart-story/VizPane';
import { StoryChartView } from '@/components/ve/chart-story/StoryChartView';
import { PICK, storyTheme } from '@/components/ve/chart-story/shared';

const cellText = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

export function ChartBuildQuestion({ q, isDark, accent, value, onChange }: {
  q: CourseQuestion;
  isDark: boolean;
  accent: string;
  /** The stored answer: the chart as JSON, or empty before the learner changes anything. */
  value: string | null;
  onChange: (answer: string) => void;
}) {
  const t = storyTheme(isDark, accent);
  const ink = useMemo(() => storyInk(isDark, t.surface), [isDark, t.surface]);
  const series = useMemo(() => buildSeries(q), [q]);
  const n = series.length;
  const rows = useMemo(() => q.chart?.data ?? [], [q.chart?.data]);
  const cells: Cells = useMemo(() => rows.map(r => [r.label, ...series.map((_, k) => cellText(n > 1 ? r.values?.[k] ?? (k ? undefined : r.value) : r.value))]), [rows, series, n]);
  const chart = useMemo(() => parseBuildAnswer(value, n) ?? startChart(n), [value, n]);
  const setChart = (patch: Partial<StoryChart>) => onChange(JSON.stringify({ ...chart, ...patch }));
  const titles = (q.options ?? []).filter(o => o.trim());
  // The exam opens on the chart; Data shows the question's numbers.
  const [step, setStep] = useState<'data' | 'design'>('design');
  const [sel, setSel] = useState<string | null>(null);

  // As in Excel, a click on anything but a mark drops the selection; the ribbon and the chart's own
  // panels (data-keep-sel) act on it, so clicks there keep it.
  useEffect(() => {
    if (!sel) return;
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-region], [data-keep-sel]')) setSel(null); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [sel]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* data-keep-sel: a row picked in the sheet stays selected on the chart when the step changes. */}
      <div data-keep-sel><StepTabs t={t} step={step} setStep={setStep} label="Build the chart" /></div>

      {step === 'data' ? (
        <DataCard t={t} title="Data">
          <DataTab t={t} cells={cells} series={series} labelName={q.chartLabel?.trim() || 'Label'} setSel={setSel} />
        </DataCard>
      ) : (
        <ReportFrame t={t} ink={ink} chart={chart} setChart={setChart} sel={sel} labels={rows.map(r => r.label)} series={series} building
          onData={() => setStep('data')} dataLabel="View data" titleHint="Pick the title for your chart under the chart.">
          <StoryChartView t={t} ink={ink} chart={chart} rows={rows} series={series} hasData={rows.length > 0} sel={sel}
            onPick={r => setSel(s => nextSelection(s, r))} sent={false} done={false} passed={false} points={[]} pin={0} setPin={() => {}} cursors={[]}
            labelName={q.chartLabel} unit={q.chartUnit} onBlank={() => setSel(null)} />
        </ReportFrame>
      )}

      {titles.length > 0 && (
        <div style={{ padding: 16, borderRadius: 16, background: t.subtle }}>
          <span id={`build-title-${q.id}`} style={{ display: 'block', marginBottom: 10, fontSize: 13, fontWeight: 600, color: t.muted }}>Pick the title for your chart</span>
          <div role="radiogroup" aria-labelledby={`build-title-${q.id}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
            {titles.map(title => {
              const on = chart.title === title;
              return (
                <button key={title} type="button" role="radio" aria-checked={on} onClick={() => setChart({ title, showTitle: true })}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '12px 16px', borderRadius: 12, border: 0, background: t.surface, boxShadow: on ? `0 0 0 2px ${PICK}` : 'none', color: t.text, fontSize: 15, fontWeight: 500, textAlign: 'left', cursor: 'pointer' }}>
                  <span aria-hidden="true" style={{ width: 20, height: 20, flex: 'none', boxSizing: 'border-box', borderRadius: '50%', border: on ? `6px solid ${PICK}` : `2px solid ${t.muted}`, background: on ? '#ffffff' : 'transparent' }} />
                  {title}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
