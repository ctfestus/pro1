'use client';

// Course editor pieces for chart cards of a compare question (components/create/CompareEditor.tsx
// places them), built from the shared chart controls in ChartKit. ChartDataEditor holds the question's data, its unit and the "each card has its own
// data" switch; ChartCardEditor is one card: a live preview, the chart type and its switches, and
// the card's own values when it has them. Every preview redraws as the author types.

import type { CompareCard, ChartSpec, ChartRow, CourseQuestion } from '@/lib/course-schema';
import { chartRows, isRound, rowValues, seriesCount, withRowValue } from '@/lib/chart';
import { useC } from '@/lib/theme';
import { Chart } from '@/components/Chart';
import { ChartDataTable, ChartSwitches, ChartTypeChips, Toggle, ValueInput, dataTableBasis, type RowEdit } from '@/components/create/ChartKit';

interface DataProps {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
  hover: string | null;
  onHover: (region: string | null) => void;
}

export function ChartDataEditor({ q, onUpdate, hover, onHover }: DataProps) {
  const C = useC();
  const rows = q.compareChartData ?? [];
  const cards = q.compareCards ?? [];
  const own = !!q.compareChartOwnData;
  const field = 'w-full rounded-lg px-3 py-3 text-sm outline-none';

  // Label, add, remove and paste edits reach each card's own copy too, so its values stay lined
  // up with the labels.
  const setRows = (next: ChartRow[], edit?: RowEdit) => onUpdate({
    compareChartData: next,
    ...(own && edit ? { compareCards: cards.map(c => (c.chart ? { ...c, chart: { ...c.chart, data: edit(c.chart.data ?? rows) } } : c)) } : {}),
  });
  // Series reach every card: their own copies reshape the same way, and two or more series turn
  // pie and donut cards into columns.
  const setSeries = (names: string[] | undefined, edit: RowEdit) => onUpdate({
    chartSeries: names,
    compareChartData: edit(rows),
    compareCards: cards.map(c => {
      if (!c.chart) return c;
      const chart = { ...c.chart, ...(own && c.chart.data ? { data: edit(c.chart.data) } : {}) };
      if (names && isRound(chart.type)) chart.type = 'column';
      if (!names) delete chart.stacked;
      return { ...c, chart };
    }),
  });
  const toggleOwn = (on: boolean) => onUpdate({
    compareChartOwnData: on,
    compareCards: cards.map(c => {
      if (!c.chart) return c;
      const { data: _drop, ...rest } = c.chart;
      return { ...c, chart: on ? { ...rest, data: rows.map(r => ({ ...r })) } : rest };
    }),
  });

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="min-w-0 flex-[0_1_auto]" style={{ flexBasis: dataTableBasis(q.chartSeries) }}>
        <ChartDataTable rows={rows} series={q.chartSeries} onChange={setRows} onSeries={setSeries} hover={hover} onHover={onHover} />
      </div>

      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
        <div>
          <label className="mb-2 block text-xs font-semibold" style={{ color: C.faint }} htmlFor={`cmp-unit-${q.id}`}>Unit <span style={{ fontWeight: 500 }}>(optional, shown with values)</span></label>
          <input id={`cmp-unit-${q.id}`} type="text" value={q.compareChartUnit ?? ''} onChange={e => onUpdate({ compareChartUnit: e.target.value })}
            placeholder="GHS" className={field} style={{ background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text }} />
        </div>
        <div className="rounded-xl p-4" style={{ background: C.page }}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold" style={{ color: C.text }}>Each card has its own data</p>
              <p className="mt-0.5 text-xs" style={{ color: C.muted }}>{own
                ? 'Each card keeps its own copy of the values. Change one to build a chart that does not match, for questions like which chart is honest. Learners see this table above the charts.'
                : 'Every card draws this table, so only the chart differs. Use it for questions like which chart fits best.'}</p>
            </div>
            <Toggle on={own} onChange={toggleOwn} label="Each card has its own data" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface CardProps {
  q: CourseQuestion;
  card: CompareCard;
  dark: boolean;
  onChange: (chart: ChartSpec) => void;
  hover: string | null;
  onHover: (region: string | null) => void;
}

export function ChartCardEditor({ q, card, dark, onChange, hover, onHover }: CardProps) {
  const C = useC();
  const chart: ChartSpec = card.chart ?? { type: 'column' };
  const rows = chartRows(q, chart);
  const truth = q.compareChartData ?? [];
  const set = (patch: Partial<ChartSpec>) => onChange({ ...chart, ...patch });
  const n = seriesCount(q.chartSeries);

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg px-3 pb-2 pt-5" style={{ background: C.card }}>
        <Chart chart={chart} rows={rows} series={q.chartSeries} unit={q.compareChartUnit} dark={dark} surface={C.card} hover={hover} onHover={onHover} />
      </div>

      <div>
        <span className="mb-2 block text-xs font-semibold" style={{ color: C.faint }}>Chart type</span>
        <ChartTypeChips value={chart.type} onChange={type => set({ type })} surface={C.card} multi={n > 1} />
      </div>

      <ChartSwitches chart={chart} onChange={set} surface={C.card} multi={n > 1} />

      {q.compareChartOwnData && (
        <div className="rounded-lg px-3 py-2.5" style={{ background: C.card }} onMouseLeave={() => onHover(null)}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold" style={{ color: C.faint }}>This card&apos;s values</span>
            <button type="button" onClick={() => set({ data: truth.map(r => ({ ...r })) })}
              className="h-7 rounded-md px-2.5 text-[12px] font-semibold" style={{ background: C.pill, color: C.text }}>
              Copy from table
            </button>
          </div>
          {rows.map((r, i) => {
            const truthVals = truth[i] ? rowValues(truth[i], n) : undefined;
            return (
              <div key={i} className="flex items-center gap-2 rounded-md py-0.5" onMouseEnter={() => onHover(r.label.trim() || null)}
                style={{ background: hover && hover === r.label.trim() ? 'rgba(62,147,255,0.10)' : 'transparent' }}>
                <span className="min-w-0 flex-1 truncate pl-1 text-[13px]" style={{ color: C.text }}>{r.label || `Row ${i + 1}`}</span>
                {rowValues(r, n).map((v, s) => {
                  const differs = truthVals !== undefined && truthVals[s] !== v;
                  return (
                    <ValueInput key={s} label={`${r.label || `Row ${i + 1}`}${n > 1 ? `, ${q.chartSeries![s]}` : ''}, this card`} value={v}
                      onChange={nv => set({ data: rows.map((x, k) => (k === i ? withRowValue(x, n, s, nv) : x)) })}
                      className={`${n > 1 ? 'w-20' : 'w-28'} rounded-md px-2 py-1 text-right text-[13px] tabular-nums outline-none`}
                      style={{ background: differs ? (dark ? 'rgba(244,114,48,0.14)' : '#fff4ec') : C.input, border: `1px solid ${differs ? '#f47230' : C.inputBorder}`, color: C.text }} />
                  );
                })}
              </div>
            );
          })}
          <p className="mt-1.5 text-[11.5px]" style={{ color: C.faint }}>Values that differ from the table have an orange outline.</p>
        </div>
      )}
    </div>
  );
}
