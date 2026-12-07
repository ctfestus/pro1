'use client';

// A chart drawn from lib/chart's layout, for compare chart cards and the chart questions: HTML marks placed in percent of a
// 320 x 220 grid, so it scales with the card, plus an SVG for line and area paths. Hovering (or
// tapping) a mark or label reports its region through `onHover`; the parent can share it across
// charts, so the same region lights up in all of them, with its value in a tooltip. `onPick` makes
// regions clickable and `ringFor` outlines a region's marks (find-on-the-chart questions).
// Label sizes follow the chart's width (cqw), so narrow cards keep the same spacing as wide ones.

import { useMemo } from 'react';
import type { ChartSpec, ChartRow } from '@/lib/course-schema';
import { CHART_H, CHART_W, chartInk, chartLayout, chartSummary } from '@/lib/chart';

const px = (x: number) => `${(x / CHART_W * 100).toFixed(3)}%`;
const py = (y: number) => `${(y / CHART_H * 100).toFixed(3)}%`;
const TRANSLATE = { center: 'translate(-50%,-50%)', left: 'translate(0,-50%)', right: 'translate(-100%,-50%)' } as const;

interface ChartProps {
  chart: ChartSpec;
  rows: ChartRow[];
  unit?: string;
  dark: boolean;
  /** The surface the chart sits on, used for slice gaps and point rings. */
  surface: string;
  hover: string | null;
  onHover: (region: string | null) => void;
  /** False hides the value tooltip, so learners read the axis. */
  tooltips?: boolean;
  /** Makes regions clickable: called with the clicked region. */
  onPick?: (region: string) => void;
  /** An outline for a region's marks, e.g. the picked bar. */
  ringFor?: (region: string) => string | undefined;
}

export function Chart({ chart, rows, unit, dark, surface, hover, onHover, onPick, ringFor, tooltips = true }: ChartProps) {
  const ink = useMemo(() => chartInk(dark, surface), [dark, surface]);
  const layout = useMemo(() => chartLayout(chart, rows, ink, hover), [chart, rows, ink, hover]);
  const summary = useMemo(() => chartSummary(chart, rows, unit, !tooltips), [chart, rows, unit, tooltips]);
  const dim = (region?: string) => (hover && region && region !== hover ? 0.3 : 1);
  const tip = hover && tooltips ? layout.tips[hover] : undefined;
  const regionProps = (region?: string) => (region
    ? { onMouseEnter: () => onHover(region), onClick: () => { onHover(region); onPick?.(region); }, style: { cursor: 'pointer' as const } }
    : {});

  if (!layout.marks.length) {
    return (
      <div className="flex items-center justify-center text-[13px]" style={{ aspectRatio: `${CHART_W} / ${CHART_H}`, color: ink.faint }}>
        Add data to draw the chart
      </div>
    );
  }

  return (
    <div role="img" aria-label={summary} className="relative w-full select-none" style={{ aspectRatio: `${CHART_W} / ${CHART_H}`, containerType: 'inline-size' }}
      onMouseLeave={() => onHover(null)}>
      {layout.line && (
        <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
          {layout.area && <path d={layout.area} fill={ink.areaFill} />}
          <path d={layout.line} fill="none" stroke={ink.series} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {layout.marks.map((m, i) => {
        const rp = regionProps(m.region);
        return (
          <div key={`m${i}`} aria-hidden="true" {...rp} className="absolute transition-opacity"
            style={{ ...rp.style, left: px(m.x), top: py(m.y), width: typeof m.w === 'number' ? px(m.w) : m.w, height: typeof m.h === 'number' ? py(m.h) : m.h,
              background: m.bg, borderRadius: m.radius, boxShadow: (m.region && !m.hit && ringFor?.(m.region)) || m.ring, opacity: dim(m.region) }} />
        );
      })}
      {layout.texts.map((t, i) => {
        const rp = regionProps(t.region);
        return (
          <span key={`t${i}`} aria-hidden="true" {...rp} className="absolute whitespace-nowrap leading-none tabular-nums transition-opacity"
            style={{ ...rp.style, left: px(t.x), top: py(t.y), transform: TRANSLATE[t.anchor], color: t.color, fontSize: `clamp(8px, ${(t.size / CHART_W * 100).toFixed(2)}cqw, ${t.size * 1.2}px)`, fontWeight: t.bold ? 600 : 400, opacity: dim(t.region),
              ...(t.w ? { maxWidth: px(t.w), overflow: 'hidden', textOverflow: 'ellipsis' } : {}) }}>
            {t.s}
          </span>
        );
      })}
      {tip && (
        <div aria-hidden="true" className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] leading-snug"
          style={{ left: px(tip.x), top: py(tip.y), transform: 'translate(-50%, calc(-100% - 8px))', background: dark ? '#f8fafc' : '#111111', color: dark ? '#111111' : '#ffffff', boxShadow: '0 4px 14px rgba(0,0,0,0.18)' }}>
          <div className="font-bold">{hover}</div>
          <div className="tabular-nums">{tip.value.toLocaleString('en-US')}{unit ? ` ${unit}` : ''}</div>
        </div>
      )}
    </div>
  );
}

/** The question's data as a table, for "which chart is honest" questions. Hovering a row lights up
 *  that region in every chart. */
export function ChartTable({ rows, unit, dark, hover, onHover }: { rows: ChartRow[]; unit?: string; dark: boolean; hover: string | null; onHover: (region: string | null) => void }) {
  const line = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const faint = dark ? '#94A3B8' : '#767676';
  const head = dark ? '#f8fafc' : '#111111';
  return (
    <div className="inline-block max-w-full overflow-x-auto rounded-2xl px-2.5 pb-2.5 pt-1.5" style={{ background: dark ? '#1E1F26' : '#ffffff' }} onMouseLeave={() => onHover(null)}>
      <table className="border-collapse text-[14px]">
        <thead>
          <tr>
            <th className="py-2 pl-2 pr-7 text-left text-[12px] font-semibold" style={{ color: faint, borderBottom: `1px solid ${line}` }}>Label</th>
            <th className="px-2 py-2 text-right text-[12px] font-semibold" style={{ color: faint, borderBottom: `1px solid ${line}` }}>{unit ? `Value (${unit})` : 'Value'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.filter(r => r.label.trim()).map((r, i) => (
            <tr key={i} onMouseEnter={() => onHover(r.label.trim())} onClick={() => onHover(r.label.trim())} className="cursor-pointer"
              style={{ background: hover === r.label.trim() ? (dark ? 'rgba(51,140,237,0.14)' : 'rgba(37,125,224,0.10)') : 'transparent' }}>
              <td className="py-1.5 pl-2 pr-7" style={{ color: head, borderBottom: `1px solid ${line}` }}>{r.label}</td>
              <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: head, borderBottom: `1px solid ${line}` }}>{r.value.toLocaleString('en-US')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
