// One icon set for chart types: flat, rounded shapes without outlines. One part is
// blue and the rest is a tint of the text colour, so the set reads in light, dark and on a blue button.
import type React from 'react';

const B = 'var(--cx-ic, #3E93FF)',
  G = { fill: 'currentColor', fillOpacity: 0.3 },
  GS = { stroke: 'currentColor', strokeOpacity: 0.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const BS = { stroke: B, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const R = ({ a, r = 1.5, b }: { a: [number, number, number, number]; r?: number; b?: boolean }) => (
  <rect x={a[0]} y={a[1]} width={a[2]} height={a[3]} rx={r} {...(b ? { fill: B } : G)} />
);
const D = ({ x, y, r, b }: { x: number; y: number; r: number; b?: boolean }) => <circle cx={x} cy={y} r={r} {...(b ? { fill: B } : G)} />;
const SHAPES: Record<string, React.ReactNode> = {
  bar: (
    <>
      <R b a={[3, 4, 22, 5.4]} />
      <R a={[3, 11.3, 15, 5.4]} />
      <R a={[3, 18.6, 9, 5.4]} />
    </>
  ),
  column: (
    <>
      <R a={[4, 15, 5.4, 10]} />
      <R b a={[11.3, 3, 5.4, 22]} />
      <R a={[18.6, 9.5, 5.4, 15.5]} />
    </>
  ),
  cbar: (
    <>
      <R b a={[3, 3.5, 21, 4.4]} />
      <R a={[3, 8.7, 14, 4.4]} />
      <R b a={[3, 15.7, 12, 4.4]} />
      <R a={[3, 20.9, 18, 4.4]} />
    </>
  ),
  ccol: (
    <>
      <R b a={[3.5, 11, 4.4, 14]} />
      <R a={[8.7, 4, 4.4, 21]} />
      <R b a={[15.7, 7, 4.4, 18]} />
      <R a={[20.9, 14, 4.4, 11]} />
    </>
  ),
  sbar: (
    <>
      <R b a={[3, 4, 12, 5.4]} />
      <R a={[16, 4, 9, 5.4]} />
      <R b a={[3, 11.3, 7, 5.4]} />
      <R a={[11, 11.3, 9, 5.4]} />
      <R b a={[3, 18.6, 5, 5.4]} />
      <R a={[9, 18.6, 5, 5.4]} />
    </>
  ),
  scol: (
    <>
      <R b a={[4, 18, 5.4, 7]} />
      <R a={[4, 12, 5.4, 5]} />
      <R b a={[11.3, 13, 5.4, 12]} />
      <R a={[11.3, 3, 5.4, 9]} />
      <R b a={[18.6, 16, 5.4, 9]} />
      <R a={[18.6, 8, 5.4, 7]} />
    </>
  ),
  line: (
    <>
      <path d="M4 12.5l6.5 4 6.5-3 7 5.5" {...GS} strokeWidth={2.6} />
      <path d="M4 21.5l6.5-8 6 4L23 7" {...BS} strokeWidth={2.8} />
      <D b x={23} y={7} r={2.8} />
    </>
  ),
  area: (
    <>
      <path d="M3.5 23.5V13.2l6-6.2 6 5L24.5 4v19.5z" {...G} stroke="none" />
      <path d="M4.5 23.5v-4.8l6-4 5.5 3 7.5-5v10.8z" fill={B} stroke={B} strokeWidth={2} strokeLinejoin="round" />
    </>
  ),
  waterfall: (
    <>
      <R b a={[3, 16, 4.6, 9]} />
      <R a={[8.8, 9.5, 4.6, 6.5]} />
      <R a={[14.6, 3, 4.6, 6.5]} />
      <R b a={[20.4, 3, 4.6, 22]} />
    </>
  ),
  funnel: (
    <>
      <R b a={[3, 3.5, 22, 4.8]} />
      <R b a={[6, 9.6, 16, 4.8]} />
      <R a={[9, 15.7, 10, 4.8]} />
      <R a={[11.5, 21.8, 5, 3.4]} />
    </>
  ),
  scatter: (
    <>
      <D x={6} y={21} r={2.5} />
      <D b x={10.5} y={13.5} r={3.1} />
      <D x={16.5} y={19} r={2.5} />
      <D b x={21.5} y={7} r={3.6} />
      <D x={12.5} y={5.5} r={2} />
      <D b x={22.5} y={15.8} r={2.2} />
    </>
  ),
  pie: (
    <>
      <path d="M12.6 15.4V4.6a10.4 10.4 0 1 0 10.8 10.8z" {...G} />
      <path d="M15.4 12.6V3.4a1 1 0 0 1 1.1-1 10.4 10.4 0 0 1 9.1 9.1 1 1 0 0 1-1 1.1z" fill={B} />
    </>
  ),
  donut: (
    <>
      <path d="M20.8 18.6A8.2 8.2 0 1 1 11.6 6.2" {...GS} strokeWidth={5} strokeLinecap="butt" />
      <path d="M14 5.8a8.2 8.2 0 0 1 7.8 10.6" {...BS} strokeWidth={5} strokeLinecap="butt" />
    </>
  ),
  treemap: (
    <>
      <R b a={[3, 3, 11.5, 22]} r={2} />
      <R a={[16, 3, 9, 10]} r={2} />
      <R a={[16, 14.5, 9, 10.5]} r={2} />
    </>
  ),
  table: (
    <>
      <R b a={[3, 4, 22, 5]} r={1.8} />
      <R a={[3, 10.5, 10.2, 4]} r={1} />
      <R a={[14.8, 10.5, 10.2, 4]} r={1} />
      <R a={[3, 16, 10.2, 4]} r={1} />
      <R a={[14.8, 16, 10.2, 4]} r={1} />
      <R a={[3, 21.5, 10.2, 3]} r={1} />
      <R a={[14.8, 21.5, 10.2, 3]} r={1} />
    </>
  ),
};
export const ChartIcon = ({ type, size = 30 }: { type: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden focusable="false" className="cx-ci">
    {SHAPES[type]}
  </svg>
);
