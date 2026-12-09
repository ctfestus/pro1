'use client';

// Build the chart, as learners see it in a certification exam: the virtual experience chart task's
// tools (chart, + and filter panels, the sheet) with the ribbon in a panel beside the chart, and two
// titles to pick from instead of a typed one. The data comes with the question and is read-only.
// The answer is the chart as JSON; exams strip the rules, so nothing here says right or wrong.
// Rules and marking: lib/chart-build.ts.

import { useEffect, useMemo, useState } from 'react';
import type { CourseQuestion } from '@/lib/course-schema';
import { buildSeries, parseBuildAnswer, startChart } from '@/lib/chart-build';
import { nextSelection, storyInk, type StoryChart } from '@/lib/chart-story';
import { DataTab, type Cells } from '@/components/ve/chart-story/DataTab';
import { ChartRibbon } from '@/components/ve/chart-story/ChartRibbon';
import { ChartTools } from '@/components/ve/chart-story/ChartTools';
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
  const [tab, setTab] = useState<'chart' | 'data'>('chart');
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
      {/* data-keep-sel: a row picked in the sheet stays selected on the chart when the tab changes. */}
      <div role="tablist" aria-label="Build the chart" data-keep-sel style={{ display: 'flex', gap: 22 }}>
        {(['chart', 'data'] as const).map(k => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            style={{ height: 34, padding: 0, border: 0, borderBottom: `3px solid ${tab === k ? PICK : 'transparent'}`, background: 'none', color: tab === k ? t.text : t.muted, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            {k === 'chart' ? 'Chart' : 'Data'}
          </button>
        ))}
      </div>

      {tab === 'data' ? (
        <DataTab t={t} cells={cells} series={series} labelName={q.chartLabel?.trim() || 'Label'} setSel={setSel} />
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ flex: '1 1 480px', minWidth: 0 }}>
            <StoryChartView t={t} ink={ink} chart={chart} rows={rows} series={series} hasData={rows.length > 0} sel={sel}
              onPick={r => setSel(s => nextSelection(s, r))} sent={false} done={false} passed={false} points={[]} pin={0} setPin={() => {}} cursors={[]}
              tools={<ChartTools idSuffix={q.id} t={t} chart={chart} setChart={setChart} sel={sel} series={series} />} />
          </div>
          <div style={{ flex: '0 0 236px', maxWidth: '100%' }}>
            <ChartRibbon vertical t={t} ink={ink} chart={chart} setChart={setChart} sel={sel} labels={rows.map(r => r.label)} series={series} />
          </div>
        </div>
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
