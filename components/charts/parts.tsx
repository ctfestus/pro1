'use client';

// Small pieces the course charts share: the styled root every chart screen sits in, the switch
// between views, chart type buttons, on/off switches, legends and the data table.

import './charts.css';
import { useEffect, useState } from 'react';
import type React from 'react';
import { Check, X } from '@phosphor-icons/react';
import { PLOT_NAMES, type PlotType } from '@/lib/plot-spec';
import { ChartIcon } from '@/components/charts/ChartIcon';

/** The root of a chart screen: its colours and fonts, and the width its layout follows. */
export function ChartScope({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  return <div className={dark ? 'cx cx-dark' : 'cx'}><div className="cx-in">{children}</div></div>;
}

export function Seg<K extends string>({ items, at, set, label }: { items: readonly (readonly [K, React.ReactNode])[]; at: K; set: (k: K) => void; label: string }) {
  return (
    <div className="cx-seg" role="group" aria-label={label}>
      {items.map(([k, name]) => <button key={k} type="button" aria-pressed={at === k} onClick={() => set(k)}>{name}</button>)}
    </div>
  );
}

export function Switch({ label, hint, on, off, set }: { label: string; hint?: string; on: boolean; off?: boolean; set: (on: boolean) => void }) {
  return (
    <button type="button" className="cx-es" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}>
      <span>{label}{hint && <small>{hint}</small>}</span>
      <i data-on={on} />
    </button>
  );
}

/** Chart types as icon buttons. `at` is one type, or the list picked when several can be. */
export function TypeButtons<T extends PlotType | 'table'>({ types, at, set, isOff, offNote, small }: {
  types: readonly T[]; at: T | readonly T[]; set: (t: T) => void; isOff?: (t: T) => boolean; offNote?: string;
  /** Four in a row, for the settings panel. */
  small?: boolean;
}) {
  return (
    <div className={small ? 'cx-ty cx-e4' : 'cx-ty'} role="group" aria-label="Chart type">
      {types.map(t => {
        const off = isOff?.(t) ?? false;
        return (
          <button key={t} type="button" aria-pressed={typeof at === 'string' ? at === t : at.includes(t)} disabled={off} title={off ? offNote : undefined} onClick={() => set(t)}>
            <ChartIcon type={t} size={small ? 24 : 26} />
            {PLOT_NAMES[t]}
          </button>
        );
      })}
    </div>
  );
}

export const Mark = ({ ok }: { ok: boolean }) => (
  <span className="cx-mk" data-ok={ok} role="img" aria-label={ok ? 'Right' : 'Wrong'}>{ok ? <Check size={13} weight="bold" /> : <X size={13} weight="bold" />}</span>
);

export const Legend = ({ names, colours }: { names: string[]; colours: string[] }) => (
  <div className="cx-lg">{names.map((n, i) => <span key={i}><i style={{ background: colours[i] }} />{n}</span>)}</div>
);

/** The numbers behind a chart. A row under the pointer lights its marks, and back. */
export function DataTable({ rows, names, label, unit, lit, onLit }: {
  rows: { l: string; v: number[] }[]; names: string[]; label: string; unit?: string; lit: string | null; onLit: (l: string | null) => void;
}) {
  return (
    <div className="cx-dt" onMouseLeave={() => onLit(null)}>
      <table>
        <thead><tr><th>{label}</th>{names.map((n, i) => <th key={i}>{n}{unit && unit.toLowerCase() !== n.toLowerCase() ? ` (${unit})` : ''}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} data-lit={lit === r.l} onMouseEnter={() => onLit(r.l)} onClick={() => onLit(r.l)}>
              <td>{r.l}</td>
              {r.v.map((v, j) => <td key={j}>{v.toLocaleString('en-US')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Whether an element is narrower than `px`, the same width the stylesheet stacks its columns at. */
export function useNarrow(ref: React.RefObject<HTMLElement | null>, px: number) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < px));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, px]);
  return narrow;
}
