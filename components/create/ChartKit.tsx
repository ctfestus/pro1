'use client';

// Editor controls every chart question shares: the data table (with paste from Excel), the chart
// type chips and the chart's switches. Compare chart cards (CompareChartEditor) and the fix and
// find questions (ChartQuestionEditor) build from these, so a chart is authored the same way
// everywhere.

import { useState } from 'react';
import { Plus, X } from '@phosphor-icons/react';
import type { ChartRow, ChartSpec, ChartType } from '@/lib/course-schema';
import { CHART_TYPES, MAX_CHART_ROWS, isRound, parseChartRows } from '@/lib/chart';
import { useC } from '@/lib/theme';

export const BLUE = '#3E93FF';

/** An on/off switch in the shared control blue. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  const C = useC();
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className="relative h-6 w-10 flex-shrink-0 rounded-full transition-colors"
      style={{ background: on ? BLUE : C.pill, boxShadow: on ? 'none' : `inset 0 0 0 1px ${C.divider}` }}>
      <span className="absolute left-1 top-1 h-4 w-4 rounded-full transition-transform"
        style={{ background: '#FFFFFF', transform: on ? 'translateX(16px)' : 'none', boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }} />
    </button>
  );
}

/** A number field that lets the author type freely ("12,4") and stores the number. Charts here
 *  draw from zero up, so values are never negative. */
export function ValueInput({ value, onChange, label, className, style }: { value: number; onChange: (v: number) => void; label: string; className: string; style: React.CSSProperties }) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  return (
    <input type="text" inputMode="decimal" aria-label={label} value={focused ? draft : value.toLocaleString('en-US')}
      onFocus={() => { setFocused(true); setDraft(String(value)); }} onBlur={() => setFocused(false)}
      onChange={e => { setDraft(e.target.value); onChange(Number(e.target.value.replace(/[^0-9.]/g, '')) || 0); }}
      className={className} style={style} />
  );
}

/** How a row change applies to another copy of the rows (a compare card's own data). */
export type RowEdit = (rows: ChartRow[]) => ChartRow[];

/** The label and value table. `onChange` gets the new rows, and for label, add, remove and paste
 *  edits the same edit as a function, so copies of the rows can follow. */
export function ChartDataTable({ rows, onChange, hover, onHover }: {
  rows: ChartRow[]; onChange: (next: ChartRow[], edit?: RowEdit) => void; hover: string | null; onHover: (region: string | null) => void;
}) {
  const C = useC();
  const field = 'w-full rounded-lg px-3 py-2 text-sm outline-none';
  const fieldStyle = { background: C.card, border: `1px solid ${C.inputBorder}`, color: C.text };
  const apply = (edit: RowEdit) => onChange(edit(rows), edit);
  const paste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text');
    if (!/[\t\n]/.test(text)) return;
    const pasted = parseChartRows(text);
    if (!pasted.length) return;
    e.preventDefault();
    apply(() => pasted.map(r => ({ ...r })));
  };
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold" style={{ color: C.faint }}>Data</span>
        <button type="button" onClick={() => apply(d => [...d, { label: '', value: 0 }])} disabled={rows.length >= MAX_CHART_ROWS}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold disabled:opacity-45" style={{ background: C.pill, color: C.text }}>
          <Plus className="h-3.5 w-3.5" weight="bold" /> Add row
        </button>
      </div>
      <div className="rounded-xl p-2.5" style={{ background: C.page }} onMouseLeave={() => onHover(null)}>
        <div className="grid grid-cols-[1fr_1fr_32px] gap-x-2 gap-y-1.5">
          <span className="px-1 text-[12px] font-semibold" style={{ color: C.faint }}>Label</span>
          <span className="px-1 text-[12px] font-semibold" style={{ color: C.faint }}>Value</span>
          <span />
          {rows.map((r, i) => {
            const ring = hover && hover === r.label.trim() ? '0 0 0 2px rgba(62,147,255,0.45)' : 'none';
            return (
              <div key={i} className="contents" onMouseEnter={() => onHover(r.label.trim() || null)}>
                <input type="text" aria-label={`Label, row ${i + 1}`} value={r.label} onPaste={paste}
                  onChange={e => { const label = e.target.value; apply(d => d.map((x, j) => (j === i ? { ...x, label } : x))); }}
                  placeholder={`Label ${i + 1}`} className={field} style={{ ...fieldStyle, boxShadow: ring }} />
                <ValueInput label={`Value, row ${i + 1}`} value={r.value} onChange={v => onChange(rows.map((x, j) => (j === i ? { ...x, value: v } : x)))}
                  className={`${field} text-right tabular-nums`} style={{ ...fieldStyle, boxShadow: ring }} />
                <button type="button" onClick={() => apply(d => d.filter((_, j) => j !== i))} disabled={rows.length <= 2} aria-label={`Remove row ${i + 1}`}
                  className="flex h-9 w-8 items-center justify-center rounded-lg disabled:opacity-35" style={{ color: C.faint }}>
                  <X className="h-3.5 w-3.5" weight="bold" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs" style={{ color: C.faint }}>Up to twelve rows. Paste two columns from Excel into a label to fill the table.</p>
      {rows.some(r => r.value < 0) && (
        <p role="status" className="mt-1 text-xs" style={{ color: '#b45309' }}>Charts here start from zero, so negative values cannot be drawn. Change them to zero or more.</p>
      )}
    </div>
  );
}

/** Chart type chips. `types` limits the choice; `surface` is the chips' resting colour. */
export function ChartTypeChips({ value, onChange, types = CHART_TYPES.map(t => t.value), surface }: {
  value: ChartType; onChange: (t: ChartType) => void; types?: ChartType[]; surface: string;
}) {
  const C = useC();
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chart type">
      {CHART_TYPES.filter(t => types.includes(t.value)).map(t => {
        const on = value === t.value;
        return (
          <button key={t.value} type="button" onClick={() => onChange(t.value)} aria-pressed={on}
            className="h-8 rounded-lg px-2.5 text-[12px] font-semibold" style={{ background: on ? BLUE : surface, color: on ? '#ffffff' : C.text }}>
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** The chart's switches: largest first, axis from zero (not for pie or donut), value labels. */
export function ChartSwitches({ chart, onChange, surface }: { chart: ChartSpec; onChange: (patch: Partial<ChartSpec>) => void; surface: string }) {
  const C = useC();
  const round = isRound(chart.type);
  const rows: { label: string; on: boolean; off?: boolean; patch: (v: boolean) => Partial<ChartSpec> }[] = [
    { label: 'Largest first', on: !!chart.sorted, patch: v => ({ sorted: v || undefined }) },
    { label: round ? 'Axis starts at zero (not for pie or donut)' : 'Axis starts at zero', on: !round && chart.zero !== false, off: round, patch: v => ({ zero: v }) },
    { label: 'Value labels', on: !!chart.labels, patch: v => ({ labels: v || undefined }) },
  ];
  return (
    <div className="rounded-lg px-3 py-1" style={{ background: surface }}>
      {rows.map(r => (
        <div key={r.label} className="flex items-center justify-between gap-3 py-2 text-[13px] font-medium" style={{ color: r.off ? C.faint : C.text, opacity: r.off ? 0.7 : 1 }}>
          {r.label}
          {r.off ? <span className="text-[12px]" style={{ color: C.faint }}>Off</span>
            : <Toggle on={r.on} label={r.label} onChange={v => onChange(r.patch(v))} />}
        </div>
      ))}
    </div>
  );
}
