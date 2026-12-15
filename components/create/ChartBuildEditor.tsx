'use client';

// Certification editor panel for Build the chart: the data learners chart (read-only to them), a
// preview of a full-marks chart, what gets marked, the two title options and the pass mark.
// Learner view: components/ChartBuildQuestion.tsx; rules: lib/chart-build.ts.

import { useMemo, useState } from 'react';
import type { ChartRow, ChartSpec, CourseQuestion } from '@/lib/course-schema';
import { STORY_CHART_TYPES, storyInk } from '@/lib/chart-story';
import { BUILD_CHECKS, buildPasses, buildRulesAnswer, buildSeries, countedChecks, fullMarksChart, parseBuildRules, startChart, type BuildCheck, type ChartBuildRules } from '@/lib/chart-build';
import { useC } from '@/lib/theme';
import { useTheme } from '@/components/ThemeProvider';
import { BLUE, ChartDataTable, dataTableBasis, type RowEdit } from '@/components/create/ChartKit';
import { StoryChartView } from '@/components/ve/chart-story/StoryChartView';
import { storyTheme } from '@/components/ve/chart-story/shared';

interface Props {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
}

const CHECK_LABEL: Record<BuildCheck, { name: string; needs?: string }> = {
  type: { name: 'Chart type', needs: 'Pick at least one chart type' },
  axis: { name: 'Axis starts at zero' },
  focus: { name: 'Focus on the label', needs: 'Pick a label to highlight' },
  note: { name: 'Note on the label', needs: 'Pick a label for the note' },
  clutter: { name: 'No clutter' },
  sort: { name: 'Sort order', needs: 'Pick a sort order' },
  title: { name: 'Title', needs: 'Mark the right title' },
};

export function ChartBuildEditor({ q, onUpdate }: Props) {
  const C = useC();
  const { theme } = useTheme();
  const dark = theme === 'dark';
  const [hover, setHover] = useState<string | null>(null);
  const chart: ChartSpec = q.chart ?? { type: 'column' };
  const rows = chart.data ?? [];
  const rules = parseBuildRules(q.correctAnswer);
  const series = buildSeries(q);
  const titles = [q.options?.[0] ?? '', q.options?.[1] ?? ''];
  // Which option is marked right, kept here too so clearing its text and typing again keeps the mark.
  const [rightAt, setRightAt] = useState(() => (rules.title ? titles.findIndex(x => x === rules.title) : -1));
  const right = rules.title ? titles.findIndex(x => x === rules.title) : rightAt;
  const labels = rows.map(r => r.label.trim()).filter(Boolean);
  const counted = countedChecks(rules);

  const setRules = (patch: Partial<ChartBuildRules>, more?: Partial<CourseQuestion>) => onUpdate({ correctAnswer: buildRulesAnswer({ ...rules, ...patch }), ...more });
  // Renaming the row a rule points at keeps the rule on it; a rule on a removed row is dropped.
  const setRows = (data: ChartRow[], more?: Partial<CourseQuestion>) => {
    const changed = data.length === rows.length ? data.flatMap((r, i) => (r.label !== rows[i].label ? [i] : [])) : [];
    const keep = (l: string) => {
      if (!l) return '';
      if (changed.length === 1 && rows[changed[0]].label.trim() === l) return data[changed[0]].label.trim();
      return data.some(r => r.label.trim() === l) ? l : '';
    };
    setRules({ focus: keep(rules.focus), note: keep(rules.note) }, { chart: { ...chart, data }, ...more });
  };
  const setSeries = (names: string[] | undefined, edit: RowEdit) => setRows(edit(rows), { chartSeries: names });
  const setTitle = (i: number, text: string) => {
    const options = [...titles];
    options[i] = text;
    setRules(i === right ? { title: text.trim() ? text : '' } : {}, { options });
  };
  const markRight = (i: number) => { setRightAt(i); setRules({ title: titles[i] }); };

  const t = storyTheme(dark, BLUE);
  const ink = useMemo(() => storyInk(dark, t.surface), [dark, t.surface]);
  const preview = fullMarksChart(rules, rows, series.length);
  const field = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  const problem = labels.length < 2 ? 'Add at least two labelled rows.'
    : new Set(labels).size !== labels.length ? 'Give every row a different label.'
    : !titles.every(x => x.trim()) ? 'Write both title options.'
    : !counted.length ? 'Pick at least one check that counts.'
    : rules.pass <= 0 ? 'Set a pass mark above 0, or every chart counts as correct.'
    // The plain starting chart with only the right title picked must not be correct.
    : buildPasses(rules, { ...startChart(series.length), title: rules.title, showTitle: !!rules.title }, rows, series)
      ? 'A learner who only picks the right title already passes. Add a rule, such as a label to highlight or a sort order, or raise the pass mark.' : '';

  const row = (title: string, hint: string, body: React.ReactNode, last = false) => (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3" style={{ borderBottom: last ? 'none' : `1px solid ${C.divider}` }}>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold" style={{ color: C.text }}>{title}</span>
        <span className="text-xs" style={{ color: C.faint }}>{hint}</span>
      </span>
      {body}
    </div>
  );
  const labelSelect = (value: string, set: (v: string) => void, aria: string) => (
    <select aria-label={aria} value={labels.includes(value) ? value : ''} onChange={e => set(e.target.value)}
      className="h-9 min-w-[180px] rounded-lg px-3 text-[13px] outline-none" style={{ ...field, background: C.card }}>
      <option value="">None</option>
      {labels.map(l => <option key={l} value={l}>{l}</option>)}
    </select>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[1_1_200px]">
          <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`cb-label-${q.id}`}>Label column</label>
          <input id={`cb-label-${q.id}`} type="text" value={q.chartLabel ?? ''} onChange={e => onUpdate({ chartLabel: e.target.value })}
            placeholder="Region" className="w-full rounded-lg px-4 py-3 text-sm outline-none" style={field} />
        </div>
        <div className="min-w-0 flex-[1_1_140px]">
          <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`cb-unit-${q.id}`}>Unit <span style={{ fontWeight: 500 }}>(optional)</span></label>
          <input id={`cb-unit-${q.id}`} type="text" value={q.chartUnit ?? ''} onChange={e => onUpdate({ chartUnit: e.target.value })}
            placeholder="GHS thousands" className="w-full rounded-lg px-4 py-3 text-sm outline-none" style={field} />
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[0_1_auto]" style={{ flexBasis: dataTableBasis(q.chartSeries) }}>
          <ChartDataTable rows={rows} series={q.chartSeries} onChange={data => setRows(data)} onSeries={setSeries} hover={hover} onHover={setHover} />
          <p className="mt-2 text-xs" style={{ color: C.faint }}>Learners see this data in a read-only sheet. They chart one or two value columns at a time.</p>
        </div>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
          <span className="text-xs font-semibold" style={{ color: C.faint }}>A full-marks chart</span>
          <div className="rounded-xl p-3" style={{ background: C.page }}>
            <StoryChartView t={t} ink={ink} chart={preview} rows={rows} series={series} hasData={labels.length > 0} sel={null}
              sent={false} done={false} passed={false} points={[]} pin={0} setPin={() => {}} cursors={[]}
              labelName={q.chartLabel} unit={q.chartUnit} />
          </div>
          <p className="text-xs" style={{ color: C.faint }}>Drawn from your settings below. Learners start from a plain column chart and build their own.</p>
        </div>
      </div>

      <div>
        <span className="mb-2 block text-xs font-semibold" style={{ color: C.faint }}>What gets marked</span>
        <div className="rounded-xl px-4 py-1" style={{ background: C.page }}>
          {row('Allowed chart types', 'Any of the ones you pick passes', (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Allowed chart types">
              {STORY_CHART_TYPES.map(ct => {
                const on = rules.types.includes(ct.value);
                return (
                  <button key={ct.value} type="button" role="checkbox" aria-checked={on}
                    onClick={() => setRules({ types: on ? rules.types.filter(x => x !== ct.value) : [...rules.types, ct.value] })}
                    className="h-8 rounded-lg px-2.5 text-[12px] font-semibold" style={{ background: on ? BLUE : C.card, color: on ? '#ffffff' : C.text }}>
                    {ct.label}
                  </button>
                );
              })}
            </div>
          ))}
          {row('Label to highlight', 'The only label in colour; every other mark grey', labelSelect(rules.focus, v => setRules({ focus: v }), 'Label to highlight'))}
          {row('Note on a label', 'Learners add a note on this label', labelSelect(rules.note, v => setRules({ note: v }), 'Note on a label'))}
          {row('Sort order', 'Pick an order only when the question asks for one', (
            <div role="radiogroup" aria-label="Sort order" className="flex gap-1 rounded-lg p-0.5" style={{ background: C.pill }}>
              {([['', 'Any'], ['desc', 'Largest first'], ['asc', 'Smallest first']] as const).map(([v, label]) => {
                const on = rules.sort === v;
                return (
                  <button key={v || 'any'} type="button" role="radio" aria-checked={on} onClick={() => setRules({ sort: v })}
                    className="h-8 rounded-md px-2.5 text-[12px] font-semibold"
                    style={{ background: on ? C.card : 'transparent', color: on ? C.text : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,0.12)' : 'none' }}>
                    {label}
                  </button>
                );
              })}
            </div>
          ), true)}
        </div>
      </div>

      <div>
        <span className="mb-1 block text-xs font-semibold" style={{ color: C.faint }}>Title options</span>
        <p className="mb-2 text-xs" style={{ color: C.faint }}>Learners pick one of the two. Mark the one that states the point.</p>
        <div className="flex flex-col gap-2">
          {titles.map((text, i) => (
            <div key={i} className="flex items-center gap-3">
              <input type="text" value={text} onChange={e => setTitle(i, e.target.value)} aria-label={`Title option ${i + 1}`}
                placeholder={i ? 'Northern sales jumped after the training' : 'Sales by region'} className="min-w-0 flex-1 rounded-lg px-4 py-3 text-sm outline-none" style={field} />
              <label className="flex flex-none items-center gap-2 text-[13px] font-medium" style={{ color: C.text }}>
                <input type="radio" name={`cb-right-${q.id}`} checked={right === i} disabled={!text.trim()} onChange={() => markRight(i)} style={{ accentColor: BLUE }} />
                Right answer
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[1_1_320px]">
          <span className="mb-2 block text-xs font-semibold" style={{ color: C.faint }}>Which checks count</span>
          <div className="grid gap-1 rounded-xl px-4 py-2" style={{ background: C.page, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {BUILD_CHECKS.map(k => {
              const on = rules.checks.includes(k), live = counted.includes(k);
              return (
                <label key={k} className="flex items-start gap-2 py-1.5 text-[13px]" style={{ color: C.text }}>
                  <input type="checkbox" checked={on} onChange={() => setRules({ checks: on ? rules.checks.filter(x => x !== k) : [...rules.checks, k] })} style={{ accentColor: BLUE, marginTop: 3 }} />
                  <span className="flex flex-col">
                    {CHECK_LABEL[k].name}
                    {on && !live && <span className="text-[11.5px]" style={{ color: C.faint }}>{CHECK_LABEL[k].needs}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
        <div className="flex-[0_0_200px]">
          <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`cb-pass-${q.id}`}>Counts as correct at</label>
          <div className="flex items-center gap-2">
            <input id={`cb-pass-${q.id}`} type="number" min={0} max={100} value={rules.pass} onChange={e => setRules({ pass: Number(e.target.value) || 0 })}
              className="w-24 rounded-lg px-3 py-2.5 text-sm outline-none" style={field} />
            <span className="text-[13px]" style={{ color: C.muted }}>% of the checks that count</span>
          </div>
        </div>
      </div>

      <p role="status" className="text-xs" style={{ color: problem ? '#b45309' : C.faint }}>
        {problem || `A chart is correct when it passes ${rules.pass}% or more of the checks that count.`}
      </p>
    </div>
  );
}
