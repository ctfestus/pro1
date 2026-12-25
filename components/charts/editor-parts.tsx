'use client';

// Fields the chart editors share: the chart block in lessons and the chart questions.

import { useEffect, useRef } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from '@phosphor-icons/react';
import { THEME_ACCENT_COLORS } from '@/lib/theme-types';
import { capital } from '@/lib/plot-spec';
import { DataTab, type Cells } from '@/components/ve/chart-story/DataTab';
import { storyTheme } from '@/components/ve/chart-story/shared';

export const NO_ROWS = 'No rows with a label and a number were found in that file.';
export const UNREADABLE = 'That file could not be read. Try a CSV or an .xlsx file.';

const BLUE = '#3E93FF';

export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="cx-ef"><span>{label}</span>{children}</label>;
export const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="cx-eg"><p className="cx-eg-t">{title}</p>{children}</div>;

export function Tabs<K extends string>({ items, at, set }: { items: readonly (readonly [K, string])[]; at: K; set: (k: K) => void }) {
  return <div className="cx-tabs" role="tablist">{items.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={at === k} onClick={() => set(k)}>{name}</button>)}</div>;
}

export interface Swatch { value: string; name: string; paint: string }
const COURSE_COLOURS: Swatch[] = Object.entries(THEME_ACCENT_COLORS).map(([k, v]) => ({ value: v, name: capital(k), paint: v }));

/** The course colours, with any extra choices around them and a picker for any other colour. */
export function Swatches({ label, at, set, first, extra = [], choices }: {
  label: string; at: string; set: (v: string) => void; first?: Swatch; extra?: Swatch[];
  /** In place of the course colours, with no other colour to pick. */
  choices?: Swatch[];
}) {
  const all = [...(first ? [first] : []), ...(choices ?? COURSE_COLOURS), ...extra], same = (a: string) => a.toLowerCase() === at.toLowerCase(), custom = !all.some(s => same(s.value));
  return (
    <div className="cx-sws" role="group" aria-label={label}>
      {all.map(s => <button key={s.name} type="button" title={s.name} aria-label={s.name} aria-pressed={same(s.value)} style={{ background: s.paint }} onClick={() => set(s.value)} />)}
      {!choices && <label title="Any colour" data-on={custom} style={{ background: custom ? at : 'conic-gradient(#f43f5e,#f59e0b,#a3e635,#10b981,#06b6d4,#3b82f6,#ec4899,#f43f5e)' }}>
        <Plus size={11} weight="bold" />
        <input type="color" aria-label={`${label}: any colour`} value={at.startsWith('#') ? at : BLUE} onChange={e => set(e.target.value)} />
      </label>}
    </div>
  );
}

/** The chart's numbers in the platform's data sheet, in a window over the editor. It takes the focus
 *  while it is open and gives it back to the button that opened it. */
export function DataDialog({ dark, cells, setCells, names, label, onHeader, onPaste, upload, close, children }: {
  dark: boolean; cells: Cells; setCells: (c: Cells) => void; names: string[]; label: string; close: () => void;
  onHeader?: (j: number, name: string) => void;
  /** Sees a paste first; true when it took it. */
  onPaste?: (text: string) => boolean;
  upload: { done: boolean; setDone: (v: boolean) => void; take: (f: File) => Promise<boolean>; error: string };
  /** The row under the sheet: series and unit. */
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[role="grid"]')?.focus();
    return () => back?.focus();
  }, []);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab' || !ref.current) return;
    const all = [...ref.current.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]')].filter(el => !el.hasAttribute('disabled') && el.offsetParent);
    const first = all[0], last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return createPortal(
    <div className={dark ? 'cx cx-dark' : 'cx'}>
      <div className="cx-md" onMouseDown={e => { if (e.target === e.currentTarget) close(); }} onKeyDown={key}
        onPasteCapture={e => {
          if (e.target instanceof HTMLInputElement || !onPaste?.(e.clipboardData.getData('text/plain'))) return;
          e.preventDefault(); e.stopPropagation();
        }}>
        <div ref={ref} className="cx-md-c" role="dialog" aria-modal="true" aria-label="Chart data">
          <div className="cx-md-h"><h3>Chart data</h3><button type="button" className="cx-ib" aria-label="Close" onClick={close}><X size={18} weight="bold" /></button></div>
          <DataTab t={storyTheme(dark, BLUE)} cells={cells} setCells={setCells} series={names} labelName={label} setSel={() => {}} onHeader={onHeader}
            source={{ label: 'Type or paste', menuLabel: 'Type or paste', sub: 'Into the sheet', reset: () => {} }} uploaded={upload.done} setUploaded={upload.setDone} onUpload={upload.take} uploadError={upload.error} />
          <div className="cx-md-f">{children}<button type="button" className="cx-bt" onClick={close}>Done</button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
