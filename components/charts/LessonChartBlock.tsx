'use client';

// The Chart block as learners see it in a lesson: one chart, or two versions of one. Two versions
// open side by side, with a switch to either alone; hovering one lights the other. On phones, where
// two would stack (see .cx-ch-2 in charts.css), they open on the first.

import { useMemo, useState, useSyncExternalStore } from 'react';
import { Columns, Table } from '@phosphor-icons/react';
import { CHART_HEIGHT, type LessonChartData } from '@/lib/lesson-chart';
import { PLOT_NAMES, capital, lessonLegend, lessonPlot } from '@/lib/plot-spec';
import { Plot } from '@/components/charts/Plot';
import { DataTable, Legend, Seg } from '@/components/charts/parts';

/** One chart of the block: its title, legend and drawing, in the border or background the author gave it. */
export function LessonChartPanelView({ d, i, dark, accent, height, lit, onLit, asTable, onPick, ring, head = true }: {
  d: LessonChartData; i: number; dark: boolean; accent: string; height: number; lit: string | null; onLit: (l: string | null) => void;
  /** The numbers instead of the drawing. */
  asTable?: boolean;
  /** While editing: an item clicked on the chart, and the one outlined. */
  onPick?: (l: string) => void; ring?: string;
  /** Off while editing, where the title and subtitle are fields. */
  head?: boolean;
}) {
  const plot = useMemo(() => lessonPlot(d, i, accent), [d, i, accent]);
  const panel = d.charts[i], s = panel.spec, columns = d.table.columns, unit = columns[0]?.unit ?? '', sub = panel.subtitle ?? unit;
  const legend = lessonLegend(d, i, plot), key = legend && <Legend names={legend.names} colours={legend.colours} />;
  const rows = useMemo(() => {
    const by = (r: { values: number[] }) => r.values[0] ?? 0, all = [...d.table.rows];
    if (s.sort !== 'data') all.sort((a, b) => (by(a) - by(b)) * (s.sort === 'desc' ? -1 : 1));
    return all.map(r => ({ l: r.label, v: r.values }));
  }, [d.table.rows, s.sort]);
  return (
    <div className="cx-pn" data-frame={s.frame} data-bg={s.background}>
      {head && s.title.trim() && (
        <div className="cx-ch-h">
          <p className="cx-ch-t">{s.title}</p>
          {sub && !s.title.includes(`(${sub})`) && <p className="cx-ch-s">{capital(sub)}</p>}
        </div>
      )}
      {asTable || s.type === 'table'
        ? <DataTable rows={rows} names={columns.map(c => c.name)} label={d.table.cat || 'Label'} unit={unit} lit={lit} onLit={onLit} />
        : (
          <>
            {!legend?.below && key}
            <Plot spec={plot} dark={dark} height={height} lit={lit} onLit={onLit} onPick={onPick} ring={ring} label={`${s.title ? `${s.title}. ` : ''}${PLOT_NAMES[plot.type]} chart.`} />
            {legend?.below && <div className="cx-lg-b">{key}</div>}
          </>
        )}
    </div>
  );
}

const PHONE = '(max-width: 767px)';
const onPhoneChange = (changed: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener('change', changed);
  return () => m.removeEventListener('change', changed);
};

export function LessonChartBlock({ d, dark, accent }: { d: LessonChartData; dark: boolean; accent: string }) {
  const two = d.layout === 'two';
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const [picked, setAt] = useState<'0' | '1' | 'both' | null>(null), at = picked ?? (phone ? '0' : 'both');
  const [lit, setLit] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);
  const both = two && at === 'both', cur = two && at === '1' ? 1 : 0;
  const height = Math.max(170, (d.height ?? CHART_HEIGHT[d.layout]) - 50);
  const name = (i: number) => d.charts[i].caption || `Chart ${i + 1}`;
  const share = { d, dark, accent, height, lit, onLit: setLit, asTable };
  // A table block already shows its numbers.
  const hasChart = (both ? [0, 1] : [cur]).some(i => d.charts[i].spec.type !== 'table');
  return (
    <section className="cx-ch" data-solo={!two && !d.charts[0].caption} style={!two && d.width ? { maxWidth: `max(${d.width}%, min(100%, 340px))` } : undefined}>
      <div className="cx-ch-bar">
        {two
          ? <Seg label="Version of the chart" at={at} set={setAt}
              items={[['0', name(0)], ['1', name(1)], ['both', <><Columns size={16} weight="bold" aria-label="Side by side" /> <span className="cx-wide" aria-hidden="true">Side by side</span></>]]} />
          : <span className="cx-ch-c">{d.charts[0].caption}</span>}
        {hasChart && (
          <button type="button" className="cx-ib" aria-pressed={asTable} aria-label="Show the data" title="Show the data" onClick={() => setAsTable(v => !v)}>
            <Table size={18} weight={asTable ? 'fill' : 'regular'} />
          </button>
        )}
      </div>
      {both
        ? <div className="cx-ch-2">{[0, 1].map(i => <div key={i}><p className="cx-ch-c">{name(i)}</p><LessonChartPanelView {...share} i={i} /></div>)}</div>
        : <LessonChartPanelView {...share} i={cur} />}
      {d.takeaway && <p className="cx-ch-k">{d.takeaway}</p>}
    </section>
  );
}
