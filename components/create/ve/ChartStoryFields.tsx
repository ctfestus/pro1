'use client';

// The settings of an "AI review: chart" task (chart_story): where the chart's data comes from, the
// table itself (the data, or the correct result of an earlier task), what the manager should take
// away, which topics the review checks, and the pass mark.

import React, { useState } from 'react';
import { ChartBar, FileText, Plus, X } from '@phosphor-icons/react';
import type { ChartRow } from '@/lib/course-schema';
import { MAX_CHART_ROWS, parseChartTable, reshapeSeries, rowValues, withRowValue } from '@/lib/chart';
import { READ_WEIGHT, REVIEW_TOPICS, type ReviewTopic } from '@/lib/chart-story';
import { DARK_C, type ThemeColors } from '@/lib/theme';
import { btnSmClass, btnStyle, palette } from '@/components/dashboard/subscriptions/ui';
import { MenuSelect } from '@/components/MenuSelect';
import { ValueInput } from '@/components/create/ChartKit';
import { PassMarkField } from '@/components/create/ve/parts';
import type { Requirement } from '@/components/create/ve/model';

/** A task that comes before this one in the experience, for the "Use the result of" picker. */
export interface EarlierTask { id: string; label: string; typeName: string }

const SOURCES: { value: NonNullable<Requirement['chartSource']>; label: string }[] = [
  { value: 'task', label: 'Their result from an earlier task' },
  { value: 'file', label: 'A file you attach' },
];

// A CSV file, as the tab-separated text parseChartTable reads (it splits commas only for two columns).
const csvToTabs = (text: string) => text.split(/\r?\n/)
  .map(line => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(c => c.trim().replace(/^"(.*)"$/, '$1')).join('\t'))
  .join('\n');

// Chart values are zero or more, as the learner's sheet allows.
const NEGATIVE = 'Use values of zero or more.';
const hasNegative = (list: ChartRow[]) => list.some(r => (r.values ?? [r.value]).some(v => v < 0));

export function ChartStoryFields({ req, C, inp, update, earlierTasks = [], managerName }: {
  req: Requirement;
  C: ThemeColors;
  inp: React.CSSProperties;
  update: (updates: Partial<Requirement>) => void;
  earlierTasks?: EarlierTask[];
  managerName?: string;
}) {
  const P = palette(C);
  const dark = C.page === DARK_C.page;
  const [importError, setImportError] = useState('');
  const source = req.chartSource ?? 'task';
  const fromTask = source === 'task';
  const series = req.chartSeries?.length ? req.chartSeries : ['Value'];
  const n = series.length >= 2 ? 2 : 1;
  const rows = req.chartRows ?? [];
  const checks = req.chartChecks ?? REVIEW_TOPICS.map(t => t.value);
  const manager = managerName?.trim().split(/\s+/)[0] || '';
  const who = manager || 'the manager';
  const Who = manager || 'The manager';
  const rowNoun = req.chartLabel?.trim() && req.chartLabel.trim() !== 'Label' ? req.chartLabel.trim().toLowerCase() : 'row';

  const label = 'block mb-2 text-xs font-semibold';
  const hint = 'mt-1.5 text-[12px] leading-relaxed';
  const cell = 'h-[34px] w-full min-w-0 rounded-[10px] px-2.5 text-[13.5px] outline-none';
  const cellStyle = { background: C.input, color: C.text, border: 0 };
  const cols = n > 1 ? 'minmax(0, 1fr) 160px 160px 44px' : 'minmax(0, 1fr) 160px 44px';

  const setRows = (chartRows: ChartRow[]) => update({ chartRows });
  // A table from Excel or a CSV fills the table: up to two value columns, named by its header.
  // One with a negative number is refused.
  const fill = (text: string): 'filled' | 'negative' | null => {
    const parsed = parseChartTable(text);
    if (!parsed.rows.length) return null;
    if (hasNegative(parsed.rows)) { setImportError(NEGATIVE); return 'negative'; }
    setImportError('');
    const k = parsed.series ? 2 : 1;
    update({
      chartRows: parsed.rows.map(r => (k > 1 ? { label: r.label, value: rowValues(r, 2)[0], values: rowValues(r, 2) } : { label: r.label, value: r.value })),
      chartSeries: k > 1 ? parsed.series!.slice(0, 2) : [series[0]],
    });
    return 'filled';
  };
  const paste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text');
    if (!/[\t\n]/.test(text)) return;
    if (fill(text)) e.preventDefault();
  };
  const importFile = async (file: File) => {
    setImportError('');
    const text = await file.text();
    const result = fill(text.includes('\t') ? text : csvToTabs(text));
    if (result === 'filled') update({ chartFileName: file.name });
    else if (!result) setImportError('No rows with a label and a number were found in that file.');
  };
  const flipCheck = (topic: ReviewTopic) => {
    const on = checks.includes(topic);
    // The review needs at least one topic, so the last one stays on.
    if (on && checks.length === 1) return;
    update({ chartChecks: REVIEW_TOPICS.map(t => t.value).filter(v => (v === topic ? !on : checks.includes(v))) });
  };

  return (
    <>
      <div className="flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-[12.5px]" style={{ background: C.page, color: C.muted }}>
        <ChartBar className="h-3.5 w-3.5 flex-shrink-0" />
        Students build one chart from the data in the chart tool and send it with a note. {Who} reads it for 5 seconds, then the review pins numbered comments on the chart.
      </div>

      <div>
        <span className={label} style={{ color: C.muted }}>Data for the chart</span>
        <div className="mb-2.5 inline-flex flex-wrap gap-1 rounded-[10px] p-[3px]" style={{ background: C.input }}>
          {SOURCES.map(s => (
            <button key={s.value} type="button" aria-pressed={source === s.value} onClick={() => update({ chartSource: s.value })}
              className="h-8 rounded-lg px-3.5 text-[12.5px] font-semibold"
              style={source === s.value ? { background: P.sel, color: P.onSel } : { background: 'transparent', color: C.text }}>
              {s.label}
            </button>
          ))}
        </div>

        {fromTask ? (
          <>
            <span className="mb-1.5 block text-xs" style={{ color: C.muted }}>Use the result of</span>
            <MenuSelect field label="Use the result of" C={C} value={req.chartSourceTaskId ?? ''}
              placeholder={earlierTasks.length ? 'Select a task' : 'No earlier tasks in this experience yet'}
              options={earlierTasks.map(t => ({ value: t.id, label: t.label, tag: t.typeName }))}
              onChange={chartSourceTaskId => update({ chartSourceTaskId })} />
            <p className={hint} style={{ color: C.faint }}>
              The chart tool opens with the {rowNoun} names and empty number cells. Each learner types or pastes the numbers they worked out in that task. The table below is the correct result, so the review can tell a chart problem from a number that was wrong in the earlier task.
            </p>
          </>
        ) : (
          <div className="flex items-center gap-2.5 rounded-[10px] px-3 py-2.5" style={{ background: C.input }}>
            <FileText className="h-4 w-4 flex-shrink-0" style={{ color: C.muted }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold" style={{ color: C.text }}>{req.chartFileName || 'No file yet'}</span>
              <span className="block truncate text-xs" style={{ color: C.muted }}>
                {req.chartFileName
                  ? `${series.filter(s => s.trim()).join(' and ') || 'Values'} by ${req.chartLabel?.trim() || 'label'}${req.chartUnit?.trim() ? `, ${req.chartUnit.trim()}` : ''}`
                  : 'A CSV with a label column and one or two number columns'}
              </span>
            </span>
            <label className={`${btnSmClass} cursor-pointer`} style={btnStyle('sec', C)}>
              {req.chartFileName ? 'Replace file' : 'Attach file'}
              <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void importFile(file);
              }} />
            </label>
          </div>
        )}
        {importError && <p role="alert" className={hint} style={{ color: P.bad }}>{importError}</p>}

        <div className="mt-2 overflow-hidden rounded-[10px]" style={{ boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
          <div className="grid items-start gap-2 px-3 py-2" style={{ gridTemplateColumns: cols, borderBottom: `1px solid ${C.divider}` }}>
            <input aria-label="Label column name" value={req.chartLabel ?? ''} onPaste={paste} placeholder="Label"
              onChange={e => update({ chartLabel: e.target.value })}
              className={`${cell} font-semibold`} style={{ ...cellStyle, fontSize: 12, color: C.muted }} />
            {series.slice(0, n).map((name, k) => (
              <div key={k} className="min-w-0">
                <div className="flex items-center gap-1">
                  <input aria-label={`Value column ${k + 1} name`} value={name} onPaste={paste} placeholder="Column name"
                    onChange={e => update({ chartSeries: series.slice(0, n).map((x, i) => (i === k ? e.target.value : x)) })}
                    className={`${cell} font-semibold`} style={{ ...cellStyle, fontSize: 12, color: C.muted }} />
                  {n > 1 && (
                    <button type="button" aria-label={`Remove column ${name || k + 1}`} title="Remove this column"
                      onClick={() => update({ chartSeries: series.filter((_, i) => i !== k), chartRows: reshapeSeries(rows, 2, k) })}
                      className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-lg" style={{ color: C.faint }}>
                      <X className="h-3.5 w-3.5" weight="bold" />
                    </button>
                  )}
                </div>
                {fromTask && <span className="mt-1 block px-1 text-[11px]" style={{ color: C.faint }}>Correct result</span>}
              </div>
            ))}
            <span />
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid items-center gap-2 px-3 py-1.5" style={{ gridTemplateColumns: cols, borderBottom: `1px solid ${C.divider}` }}>
              <input aria-label={`${req.chartLabel?.trim() || 'Label'}, row ${i + 1}`} value={r.label} onPaste={paste}
                onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                placeholder={`Label ${i + 1}`} className={cell} style={cellStyle} />
              {rowValues(r, n).map((v, k) => (
                <ValueInput key={k} label={`${series[k] || `Column ${k + 1}`}, row ${i + 1}`} value={v}
                  onChange={nv => setRows(rows.map((x, j) => (j === i ? withRowValue(x, n, k, nv) : x)))}
                  className={`${cell} tabular-nums`} style={cellStyle} />
              ))}
              <button type="button" aria-label={`Remove ${r.label.trim() || `row ${i + 1}`}`} disabled={rows.length <= 2}
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                className="grid h-8 w-8 place-items-center rounded-lg disabled:opacity-35" style={{ color: C.faint }}>
                <X className="h-3.5 w-3.5" weight="bold" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
            <button type="button" disabled={rows.length >= MAX_CHART_ROWS} className={btnSmClass} style={btnStyle('sec', C)}
              onClick={() => setRows([...rows, n > 1 ? { label: '', value: 0, values: [0, 0] } : { label: '', value: 0 }])}>
              <Plus className="h-3.5 w-3.5" weight="bold" /> Add row
            </button>
            {n < 2 && (
              <button type="button" className={btnSmClass} style={btnStyle('sec', C)}
                onClick={() => update({ chartSeries: [series[0], 'Series 2'], chartRows: reshapeSeries(rows, 1, 1) })}>
                <Plus className="h-3.5 w-3.5" weight="bold" /> Add a second column
              </button>
            )}
            <span className="flex-1" />
            <label className="flex items-center gap-2 text-xs font-semibold" style={{ color: C.muted }}>
              Unit
              <input value={req.chartUnit ?? ''} onChange={e => update({ chartUnit: e.target.value })} placeholder="e.g. GHS thousands"
                className="h-8 w-40 rounded-[10px] px-2.5 text-[12px] font-normal outline-none" style={cellStyle} />
            </label>
          </div>
        </div>
        {hasNegative(rows) && <p role="alert" className={hint} style={{ color: P.bad }}>{NEGATIVE}</p>}
        {fromTask && rows.length > 0 && rows.every(r => rowValues(r, n).every(v => v === 0)) && (
          <p className={hint} style={{ color: C.muted }}>Enter the correct result so the review can spot a wrong number.</p>
        )}
        <p className={hint} style={{ color: C.faint }}>
          Up to twelve rows. Paste a block copied from Excel into any cell to fill the table.
        </p>
      </div>

      <div>
        <label htmlFor={`chart-msg-${req.id}`} className={label} style={{ color: C.muted }}>What {who} should take away</label>
        <input id={`chart-msg-${req.id}`} value={req.chartMessage ?? ''} onChange={e => update({ chartMessage: e.target.value })}
          placeholder="e.g. Northern jumped after the training while the other regions stayed flat."
          style={{ ...inp, background: C.input }} />
        <p className={hint} style={{ color: C.faint }}>
          {Who} gives the chart 5 seconds and says what they took from it. The message lands when that read matches this.
        </p>
      </div>

      <div>
        <span className={label} style={{ color: C.muted }}>What the review checks</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {REVIEW_TOPICS.map(t => {
            const on = checks.includes(t.value);
            const locked = on && checks.length === 1;
            return (
              <button key={t.value} type="button" role="switch" aria-checked={on} aria-disabled={locked} onClick={() => flipCheck(t.value)}
                title={locked ? 'The review needs at least one check.' : undefined}
                className="flex items-start gap-3 rounded-xl p-3.5 text-left transition-opacity"
                style={{ background: C.input, opacity: on ? 1 : 0.6, cursor: locked ? 'default' : 'pointer' }}>
                <span className="mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: t.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold" style={{ color: C.text }}>{t.label}</span>
                  <span className="mt-1 block text-[12.5px] leading-normal" style={{ color: C.muted }}>{t.hint}</span>
                </span>
                <span className="relative h-5 w-9 flex-shrink-0 rounded-full transition-colors" style={{ background: on ? P.sel : dark ? '#3a3c47' : '#cbd2dc' }}>
                  <span className="absolute top-0.5 h-4 w-4 rounded-full transition-all"
                    style={{ left: on ? 18 : 2, background: '#FFFFFF', boxShadow: '0 1px 2px rgba(0,0,0,0.25)' }} />
                </span>
              </button>
            );
          })}
        </div>
        <p className={hint} style={{ color: C.faint }}>
          Each comment sits on the part of the chart it is about, numbered in one sequence across the topics.
        </p>
      </div>

      <PassMarkField C={C} value={req.minScore} placeholder="70"
        hint={`${Who} reading the message right counts for ${READ_WEIGHT} points; the review comments marked Good share the other ${100 - READ_WEIGHT}. Learners can revise and resend until they pass.`}
        onChange={minScore => update({ minScore })} />
    </>
  );
}
