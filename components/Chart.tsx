'use client';

// A chart drawn from lib/chart's layout, for compare chart cards and the chart questions: HTML marks placed in percent of a
// 320 x 220 grid, so it scales with the card, plus an SVG for line and area paths. With 2-4 series
// (`series`) a legend sits above it and the tooltip lists every series. Hovering (or
// tapping) a mark or label reports its region through `onHover`; the parent can share it across
// charts, so the same region lights up in all of them, with its value in a tooltip. `onPick` makes
// regions clickable and `ringFor` outlines a region's marks (find-on-the-chart questions).
// Label sizes follow the chart's width (cqw), so narrow cards keep the same spacing as wide ones.

import { useMemo, type ReactNode } from 'react';
import type { ChartSpec, ChartRow } from '@/lib/course-schema';
import { CHART_H, CHART_W, chartInk, chartLayout, chartSummary, rowValues, seriesCount, type ChartLayout } from '@/lib/chart';

const px = (x: number) => `${(x / CHART_W * 100).toFixed(3)}%`;
const py = (y: number) => `${(y / CHART_H * 100).toFixed(3)}%`;
const TRANSLATE = { center: 'translate(-50%,-50%)', left: 'translate(0,-50%)', right: 'translate(-100%,-50%)' } as const;

interface ChartProps {
  chart: ChartSpec;
  rows: ChartRow[];
  /** Series names, when the chart has two or more. */
  series?: string[];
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
  /** A layout worked out elsewhere (the VE story chart), drawn instead of the chart's own, with
   *  `label` as its description for screen readers. */
  layout?: ChartLayout;
  label?: string;
  /** Drawn on top of the chart, in its box: notes and review pins. */
  overlay?: ReactNode;
  /** False keeps the other regions at full strength while one is hovered. */
  fade?: boolean;
  /** Width over height of the plot. The layout's grid is stretched to fit; the default keeps it as drawn. */
  aspect?: number;
}

export function Chart({ chart, rows, series, unit, dark, surface, hover, onHover, onPick, ringFor, tooltips = true, layout: given, label, overlay, fade = true, aspect = CHART_W / CHART_H }: ChartProps) {
  const ink = useMemo(() => chartInk(dark, surface), [dark, surface]);
  const own = useMemo(() => (given ? null : chartLayout(chart, rows, ink, hover, series)), [given, chart, rows, ink, hover, series]);
  const layout = given ?? own!;
  const summary = useMemo(() => label ?? chartSummary(chart, rows, unit, !tooltips, series), [label, chart, rows, unit, tooltips, series]);
  const dim = (region?: string) => (fade && hover && region && region !== hover ? 0.3 : 1);
  const tip = hover && tooltips ? layout.tips[hover] : undefined;
  const regionProps = (region?: string) => (region
    ? { 'data-region': region, onMouseEnter: () => onHover(region), onClick: () => { onHover(region); onPick?.(region); }, style: { cursor: 'pointer' as const } }
    : {});

  if (!layout.marks.length && !layout.paths.length) {
    return (
      <div className="flex items-center justify-center text-[13px]" style={{ aspectRatio: String(aspect), color: ink.faint }}>
        Add data to draw the chart
      </div>
    );
  }

  const unitText = unit ? ` ${unit}` : '';
  return (
    <div role="img" aria-label={summary} className="flex w-full select-none flex-col gap-3">
      {layout.legend && (
        <div aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1.5">
          {layout.legend.map(l => (
            <span key={l.name} className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: ink.text }}>
              <span className="h-2.5 w-2.5 flex-shrink-0 rounded-[3px]" style={{ background: l.color }} />{l.name}
            </span>
          ))}
        </div>
      )}
      <div className="relative w-full" style={{ aspectRatio: String(aspect), containerType: 'inline-size' }}
        onMouseLeave={() => onHover(null)}>
        {layout.paths.length > 0 && (
          <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
            {layout.paths.map((p, i) => (
              <path key={i} {...regionProps(p.region)} style={{ ...regionProps(p.region).style, opacity: dim(p.region) }} d={p.d} fill={p.fill ?? 'none'} stroke={p.stroke} strokeWidth={p.stroke ? (p.dash ? 1.2 : 2) : undefined} strokeDasharray={p.dash ? '4 4' : undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        )}
        {layout.marks.map((m, i) => {
          const rp = regionProps(m.region);
          return (
            <div key={`m${i}`} aria-hidden="true" {...rp} className="absolute transition-opacity"
              style={{ ...rp.style, left: px(m.x), top: py(m.y), width: typeof m.w === 'number' ? px(m.w) : m.w, height: typeof m.h === 'number' ? py(m.h) : m.h,
                background: m.bg, borderRadius: m.radius, boxShadow: (m.region && !m.hit && !m.part && ringFor?.(m.region)) || m.ring, opacity: dim(m.region),
                ...(m.center ? { transform: 'translate(-50%,-50%)' } : {}) }} />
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
            <div className="font-bold">{tip.title ?? hover}</div>
            {tip.rows.map((r, i) => (r.name
              ? (
                <div key={i} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 flex-shrink-0 rounded-[2px]" style={{ background: r.color }} />
                  <span className="flex-1">{r.name}</span>
                  <span className="pl-2.5 font-semibold tabular-nums">{r.value.toLocaleString('en-US')}{unitText}</span>
                </div>
              )
              : <div key={i} className="tabular-nums">{r.value.toLocaleString('en-US')}{unitText}</div>))}
            {tip.total !== undefined && (
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 flex-shrink-0" />
                <span className="flex-1">Total</span>
                <span className="pl-2.5 font-semibold tabular-nums">{tip.total.toLocaleString('en-US')}{unitText}</span>
              </div>
            )}
          </div>
        )}
        {overlay}
      </div>
    </div>
  );
}

/** The question's data as a table, for "which chart is honest" questions: one value column per
 *  series. Hovering a row lights up that region in every chart. */
export function ChartTable({ rows, series, unit, dark, hover, onHover, labelName = 'Label', valueName = 'Value' }: { rows: ChartRow[]; series?: string[]; unit?: string; dark: boolean; hover: string | null; onHover: (region: string | null) => void; labelName?: string; valueName?: string }) {
  const line = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const faint = dark ? '#94A3B8' : '#767676';
  const head = dark ? '#f8fafc' : '#111111';
  const n = seriesCount(series);
  const heads = n > 1 ? series!.map(s => (unit ? `${s} (${unit})` : s)) : [unit ? `${valueName} (${unit})` : valueName];
  return (
    <div className="inline-block max-w-full overflow-x-auto rounded-2xl px-2.5 pb-2.5 pt-1.5" style={{ background: dark ? '#1E1F26' : '#ffffff' }} onMouseLeave={() => onHover(null)}>
      <table className="border-collapse text-[14px]">
        <thead>
          <tr>
            <th className="py-2 pl-2 pr-7 text-left text-[12px] font-semibold" style={{ color: faint, borderBottom: `1px solid ${line}` }}>{labelName}</th>
            {heads.map(h => (
              <th key={h} className="px-2 py-2 text-right text-[12px] font-semibold" style={{ color: faint, borderBottom: `1px solid ${line}` }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.filter(r => r.label.trim()).map((r, i) => (
            <tr key={i} onMouseEnter={() => onHover(r.label.trim())} onClick={() => onHover(r.label.trim())} className="cursor-pointer"
              style={{ background: hover === r.label.trim() ? (dark ? 'rgba(51,140,237,0.14)' : 'rgba(37,125,224,0.10)') : 'transparent' }}>
              <td className="py-1.5 pl-2 pr-7" style={{ color: head, borderBottom: `1px solid ${line}` }}>{r.label}</td>
              {rowValues(r, n).map((v, k) => (
                <td key={k} className="px-2 py-1.5 text-right tabular-nums" style={{ color: head, borderBottom: `1px solid ${line}` }}>{v.toLocaleString('en-US')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
