import type { CSSProperties, ReactNode } from 'react';
import { Database, FileCsv, GearSix, Table, type Icon } from '@phosphor-icons/react';

/**
 * The drawn covers of the three career cards, shown until an admin uploads an image: a report, a
 * forecast and a data pipeline. Shared by the home page and the Site settings upload field.
 */
const SHADOW = '0 14px 28px -10px rgba(16,24,40,.22)';

const Panel = ({ style, children }: { style: CSSProperties; children: ReactNode }) => (
  <span className="hp-cvp absolute rounded-[10px] bg-white" style={{ boxShadow: SHADOW, ...style }}>{children}</span>
);
const Drawing = ({ box, children }: { box: string; children: ReactNode }) => (
  <svg viewBox={box} className="block h-full w-full">{children}</svg>
);

const HISTORY = [[34, 116], [48, 98], [62, 110], [74, 88], [88, 98], [104, 74], [118, 84], [134, 58], [150, 68]];
const FORECAST = [[196, 40], [224, 26]];
const NODES: [number, number, Icon, string][] = [
  [18, 28, FileCsv, '#475467'], [18, 72, Table, '#475467'], [50, 50, GearSix, '#0B7A48'], [82, 50, Database, '#0B7A48'],
];

const COVERS: { bg: string; art: ReactNode }[] = [
  { bg: '#DCEBFF', art: <>
    <Panel style={{ left: '8%', top: '17%', width: '53%', height: '66%' }}>
      <Drawing box="0 0 200 130">
        <path d="M14 113H190" stroke="#D5DEE9" strokeWidth="2" />
        {[34, 48, 42, 62, 86].map((h, i) => <rect key={h} x={18 + i * 34} y={112 - h} width="22" height={h} rx="3" fill={i === 4 ? '#3E93FF' : '#C9DEF8'} />)}
      </Drawing>
    </Panel>
    <Panel style={{ right: '8%', top: '28%', width: '27%', height: '46%' }}>
      <Drawing box="0 0 100 100">
        <circle cx="50" cy="50" r="28" fill="none" stroke="#DCEBFF" strokeWidth="15" />
        <circle cx="50" cy="50" r="28" fill="none" stroke="#1D6FD8" strokeWidth="15" pathLength="100" strokeDasharray="64 100" transform="rotate(-90 50 50)" />
      </Drawing>
    </Panel>
  </> },
  { bg: '#FBE7A6', art:
    <Panel style={{ left: '12%', top: '13%', width: '76%', height: '74%' }}>
      <Drawing box="0 0 260 150">
        <path d="M18 12V134H246" fill="none" stroke="#D5DEE9" strokeWidth="2" />
        <path d="M172 52L244 14V58L172 58Z" fill="#FDF0C4" />
        <path d="M28 122C80 104 120 82 168 54" fill="none" stroke="#101828" strokeWidth="3" strokeLinecap="round" />
        <path d="M168 54L240 20" fill="none" stroke="#101828" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 7" />
        {HISTORY.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5.5" fill="#F2B705" />)}
        {FORECAST.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#FFFFFF" stroke="#101828" strokeWidth="2.5" />)}
      </Drawing>
    </Panel> },
  { bg: '#CDF1DD', art: <>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
      <path className="hp-flow" d="M18 28C34 28 34 50 50 50M18 72C34 72 34 50 50 50M50 50H82" fill="none" stroke="#0F9F5F" strokeWidth="2.5" strokeDasharray="7 7" vectorEffect="non-scaling-stroke" />
    </svg>
    {NODES.map(([left, top, NodeIcon, color]) => (
      <span key={`${left}-${top}`} className="hp-cvp absolute grid h-[60px] w-[60px] place-items-center rounded-[10px] bg-white"
        style={{ left: `${left}%`, top: `${top}%`, transform: 'translate(-50%, -50%)', boxShadow: SHADOW, color }}><NodeIcon size={32} weight="duotone" /></span>
    ))}
  </> },
];

/** Card `n`, 1 to 3. Fills its parent, which sets the shape. */
export function CareerCover({ n }: { n: number }) {
  const { bg, art } = COVERS[n - 1];
  return <span aria-hidden="true" className="absolute inset-0 overflow-hidden" style={{ background: bg }}>{art}</span>;
}
