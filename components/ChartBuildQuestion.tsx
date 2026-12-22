'use client';

// Build the chart, as learners see it in a certification exam. The title is picked on the chart from
// the question's options and the data is a read-only sheet. The answer is the chart as JSON; exams
// strip the rules, so nothing here says right or wrong. Rules and marking: lib/chart-build.ts.

import { useMemo } from 'react';
import type { CourseQuestion } from '@/lib/course-schema';
import { rowValues } from '@/lib/chart';
import { buildSeries, parseBuildAnswer, startChart } from '@/lib/chart-build';
import { ChartStudio } from '@/components/charts/ChartStudio';
import { Worksheet } from '@/components/charts/Worksheet';

export function ChartBuildQuestion({ q, isDark, value, onChange }: {
  q: CourseQuestion;
  isDark: boolean;
  /** The stored answer: the chart as JSON, or empty before the learner changes anything. */
  value: string | null;
  onChange: (answer: string) => void;
}) {
  const series = useMemo(() => buildSeries(q), [q]), n = series.length;
  const rows = useMemo(() => q.chart?.data ?? [], [q.chart?.data]);
  const chart = useMemo(() => parseBuildAnswer(value, n) ?? startChart(n), [value, n]);
  return (
    <ChartStudio dark={isDark} chart={chart} value={value} onChange={onChange} rows={rows} series={series} label={q.chartLabel} unit={q.chartUnit}
      titles={(q.options ?? []).filter(o => o.trim())}
      sheet={onRow => <Worksheet rows={[[q.chartLabel?.trim() || 'Label', ...series], ...rows.map(r => [r.label, ...rowValues(r, n)])]} onRow={onRow} />} />
  );
}
