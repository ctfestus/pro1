'use client';

// One chart of a chart makeover, drawn as every chart in courses is: title, legend and drawing in
// the border or background it was given, filling the box it is placed in.

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MakeoverSpec, VisualData } from '@/lib/chart-makeover';
import { PLOT_NAMES, capital, makeoverPlot } from '@/lib/plot-spec';
import { Plot } from '@/components/charts/Plot';
import { DataTable, Legend } from '@/components/charts/parts';

export function Figure({ spec: s, data, multi, dark, width, height, onPick, ring }: {
  spec: MakeoverSpec; data: VisualData; multi?: { names: string[]; vals: number[][]; stacked: boolean }; dark: boolean;
  /** Left out, the chart is as wide as its place. */
  width?: number; height: number;
  onPick?: (item: string) => void; ring?: string;
}) {
  const plot = useMemo(() => makeoverPlot(s, data, multi, dark), [s, data, multi, dark]);
  const [lit, setLit] = useState<string | null>(null), [h, setH] = useState(0), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setH(Math.floor(el.clientHeight));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [s.type]);
  const named = s.type === 'pie' || s.type === 'donut' || (plot.ends && plot.names && (s.type === 'line' || s.type === 'area'));
  const key = s.legend && !named && <Legend names={plot.names ?? [data.valueName]} colours={plot.names ? plot.cat : [plot.colour]} />, below = s.legendPos === 'bottom';
  const sub = s.subtitle ?? data.unit;
  const rows = [...data.rows].sort((a, b) => (s.sort === 'data' ? 0 : (a.v - b.v) * (s.sort === 'desc' ? -1 : 1)));
  return (
    <div className="cx-pn mk-fig" data-frame={s.frame} data-bg={s.background} data-small={height < 260} style={{ width, height }}>
      {s.title.trim() && <div className="cx-ch-h"><p className="cx-ch-t">{s.title}</p>{sub && <p className="cx-ch-s">{capital(sub)}</p>}</div>}
      {s.type === 'table' ? <DataTable rows={rows.map(r => ({ l: r.l, v: multi ? multi.vals[r.i] : [r.v] }))} names={multi?.names ?? [data.valueName]} label={data.cat} unit={data.unit} lit={lit} onLit={setLit} /> : (
        <>
          {!below && key}
          <div className="mk-fig-p" ref={box}>{h > 0 && <div><Plot spec={plot} dark={dark} height={h} lit={lit} onLit={setLit} onPick={onPick} ring={ring} label={`${s.title ? `${s.title}. ` : ''}${PLOT_NAMES[s.type]} chart.`} /></div>}</div>
          {below && key}
        </>
      )}
    </div>
  );
}
