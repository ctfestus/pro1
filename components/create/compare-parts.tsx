'use client';

// Parts of the compare question editor that the other cards (CompareEditor.tsx) and the chart cards
// (ChartQuestionEditor.tsx) share. Styles: components/compare.css.

import { Check, Plus, Trash } from '@phosphor-icons/react';
import type { CompareKind } from '@/lib/course-schema';
import { CLAUDE_CLAY, COMPARE_KIND_LABEL, MAX_COMPARE_CARDS } from '@/lib/compare';
import { CLAUDE_PATH, CompareBar, CompareName } from '@/components/CompareParts';

type Bar = [x: number, y: number, w: number, h: number, fill: string, r?: number, opacity?: number];
const INK = 'var(--cq-ink)', BLUE = '#3E93FF', GREEN = '#217346';
const CELLS = [0, 1, 2].flatMap(i => [0, 1, 2].map((j): Bar => [26 + 27.3 * i, 31 + 12 * j, 25.3, 10, GREEN, 2, i === 2 && j === 1 ? 0.75 : 0.22]));
const LINES: Record<CompareKind, Bar[]> = {
  code: [[26, 16, 24, 7, BLUE], [55, 16, 40, 7, INK, 3, 0.6], [36, 29, 46, 7, INK, 3, 0.6], [26, 42, 18, 7, BLUE], [49, 42, 30, 7, INK, 3, 0.6], [84, 42, 16, 7, '#e58a4b'], [26, 55, 34, 7, INK, 3, 0.6]],
  excel: [[26, 14, 80, 14, GREEN], ...CELLS],
  claude: [[60, 13, 48, 17, INK, 8, 0.45], [54, 38, 54, 6, INK, 3, 0.6], [54, 49, 38, 6, INK, 3, 0.6]],
  chart: [[34, 40, 13, 22, BLUE, 3, 0.45], [52, 28, 13, 34, BLUE, 3, 0.45], [70, 14, 13, 48, BLUE], [88, 34, 13, 28, BLUE, 3, 0.45]],
  image: [[30, 13, 72, 50, 'var(--cq-card)', 6]],
  text: [[30, 16, 44, 8, 'var(--cq-text)', 3, 0.7], [30, 31, 72, 5, INK, 2.5, 0.65], [30, 41, 66, 5, INK, 2.5, 0.65], [30, 51, 48, 5, INK, 2.5, 0.65]],
};

/** One choice of what the cards show, with a small drawing of it. */
export function KindTile({ kind, on, onPick }: { kind: CompareKind; on: boolean; onPick: () => void }) {
  return (
    <button type="button" className="cq-kd" aria-pressed={on} onClick={onPick}>
      <span style={{ background: `var(--cq-t-${kind})` }}>
        <svg viewBox="0 0 132 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {LINES[kind].map(([x, y, width, height, fill, rx = 3, opacity = 1]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx={rx} fill={fill} opacity={opacity} />)}
          {kind === 'claude' && <path d={CLAUDE_PATH} fill={CLAUDE_CLAY} transform="translate(24 36) scale(.95)" />}
          {kind === 'image' && <><circle cx="84" cy="27" r="6" fill="#f5b041" /><path d="M34 59 L54 34 L69 51 L79 41 L98 59 Z" fill="#2f9aa0" /></>}
        </svg>
        {on && <span className="cq-tick"><Check size={11} weight="bold" aria-hidden="true" /></span>}
      </span>
      {COMPARE_KIND_LABEL[kind]}
    </button>
  );
}

/** The line above the cards: what still needs doing, and the control that belongs to all of them. */
export function CardsHead({ need, children }: { need?: string | false; children?: React.ReactNode }) {
  return (
    <div className="cq-row" style={{ justifyContent: 'space-between', minHeight: 38, marginBottom: 12 }}>
      <div className="cq-row"><span className="cq-lb">Cards</span>{need && <p className="cq-need" role="status">{need}</p>}</div>
      {children}
    </div>
  );
}

/** One card in the editor: its header marks it as the answer and, past two cards, removes it. */
export function EditCard({ kind, dark, name, right, active, onMark, onRemove, onClick, children }: {
  kind: CompareKind; dark: boolean; name: string; right: boolean; active?: boolean; onMark: () => void; onRemove?: () => void; onClick?: () => void; children: React.ReactNode;
}) {
  return (
    <div className="cq-c" data-right={right} onClick={onClick}>
      <CompareBar kind={kind} dark={dark} active={active}>
        <CompareName kind={kind} name={name} />
        <button type="button" className="cq-mk" aria-pressed={right} aria-label={`${name}: correct answer`} onClick={onMark}>
          <span>{right && <Check size={10} weight="bold" aria-hidden="true" />}</span>{right ? 'Correct answer' : 'Mark as correct'}
        </button>
        {onRemove && <button type="button" className="cq-ib" aria-label={`Remove ${name}`} title="Remove" onClick={e => { e.stopPropagation(); onRemove(); }}><Trash size={17} /></button>}
      </CompareBar>
      {children}
    </div>
  );
}

/** The last cell of the card grid, across the full row when the row is empty. */
export function AddCard({ count, onAdd }: { count: number; onAdd: () => void }) {
  if (count >= MAX_COMPARE_CARDS) return null;
  return <button type="button" className="cq-add" data-full={count % 2 === 0} onClick={onAdd}><Plus size={15} weight="bold" aria-hidden="true" /> Add card</button>;
}
