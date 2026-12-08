'use client';

import { useRef, useState } from 'react';
import type React from 'react';
import { CaretDown, LinkSimple } from '@phosphor-icons/react';
import { isRoundStory, type StoryChart } from '@/lib/chart-story';
import { MAX_CHART_ROWS, parseChartTable } from '@/lib/chart';
import { PICK, markNoun, type StoryTheme } from './shared';

/** The sheet as typed: one row per label, the label then one text cell per series. Cells stay
 *  text so a number not entered yet reads as empty, not 0. */
export type Cells = string[][];

const COLS = 'ABCDE';
const numText = (v: number) => (Number.isFinite(v) ? String(v) : '');

/** A table (pasted or read from a file) as sheet rows with `n` value columns. */
export function cellsFromTable(text: string, n: number): Cells | null {
  const { rows } = parseChartTable(text);
  if (!rows.length) return null;
  return rows.slice(0, MAX_CHART_ROWS).map(r => {
    const vals = r.values ?? [r.value];
    return [r.label, ...Array.from({ length: n }, (_, k) => (vals[k] === undefined ? '' : numText(vals[k])))];
  });
}

export function DataTab({ t, cells, setCells, series, labelName, chart, setChart, sel, setSel, source, uploaded, setUploaded, onUpload, uploadError }: {
  t: StoryTheme;
  cells: Cells;
  setCells: (c: Cells) => void;
  series: string[];
  labelName: string;
  chart: StoryChart;
  setChart: (patch: Partial<StoryChart>) => void;
  sel: string | null;
  setSel: (s: string | null) => void;
  /** The menu's first item: the data the task starts from. */
  source: { label: string; menuLabel: string; sub: string; reset: () => void };
  /** The sheet holds the learner's own file instead of the starting data. */
  uploaded: boolean;
  setUploaded: (v: boolean) => void;
  onUpload: (file: File) => Promise<boolean>;
  uploadError: string;
}) {
  const n = series.length;
  const [cell, setCell] = useState<[number, number]>([Math.max(0, cells.length - 1), n]);
  const [srcOpen, setSrcOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [negative, setNegative] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const grid = `28px 1fr ${Array.from({ length: n }, () => '66px').join(' ')}`;
  const [ci, cj] = cell;

  // Chart values are zero or more: a negative number is not taken into the sheet.
  const isNeg = (v: string) => v.trim().startsWith('-');
  const put = (i: number, j: number, v: string) => {
    const neg = j > 0 && isNeg(v);
    setNegative(neg);
    if (!neg) setCells(cells.map((r, k) => (k === i ? r.map((x, m) => (m === j ? v : x)) : r)));
  };
  const focus = (i: number, j: number) => { setCell([i, j]); setSel(cells[i]?.[0]?.trim() || null); };

  // A block copied from Excel: a whole table (from column A) replaces the sheet; numbers pasted
  // into a value cell fill down and across from it, as Excel does.
  const onPaste = (i: number, j: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t'));
    if (j === 0 && lines.some(l => l.length > 1)) {
      const next = cellsFromTable(lines.map(l => l.join('\t')).join('\n'), n);
      if (next) { setCells(next); return; }
    }
    const next = cells.map(r => [...r]);
    let neg = false;
    lines.forEach((l, di) => l.forEach((v, dj) => {
      const r = next[i + di], c = j + dj;
      if (!r || c > n) return;
      if (c > 0 && isNeg(v)) { neg = true; return; }
      r[c] = c === 0 ? v.trim() : v.replace(/[^0-9.]/g, '');
    }));
    setNegative(neg);
    setCells(next);
  };

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    if (await onUpload(f)) { setUploaded(true); setUploading(false); }
  };

  const shown = chart.show;
  const flip = (k: number) => {
    const on = shown.includes(k);
    setChart({ show: on ? (shown.length > 1 ? shown.filter(x => x !== k) : shown) : [...shown, k].sort((a, b) => a - b) });
  };
  const lastCol = COLS[(shown[shown.length - 1] ?? 0) + 1];
  const fixedText = chart.type === 'scatter'
    ? (n > 1 ? `${COLS[shown[0] + 1]} across, ${COLS[(shown[1] ?? shown[0]) + 1]} up` : 'B across and up')
    : `${lastCol}, ${series[shown[shown.length - 1] ?? 0] ?? ''}. A ${chart.type} shows one series.`;
  const seriesPick = n > 1 && !isRoundStory(chart.type) && chart.type !== 'scatter';

  const cellStyle: React.CSSProperties = { minWidth: 0, height: 30, padding: '0 8px', border: 0, background: 'transparent', color: t.text, fontSize: 13 };
  const srcItems = [
    { key: 'start' as const, label: source.menuLabel, sub: source.sub, pick: () => { if (uploaded) source.reset(); setUploaded(false); setUploading(false); } },
    { key: 'upload' as const, label: 'Upload a file', sub: 'CSV or Excel', pick: () => setUploading(true) },
  ];
  const current = uploading || uploaded ? 'upload' : 'start';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ position: 'relative' }}>
        <button type="button" onClick={() => setSrcOpen(o => !o)} aria-expanded={srcOpen} aria-haspopup="menu"
          style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: 34, padding: '0 10px', borderRadius: 8, border: 0, background: t.surface, color: t.text, fontSize: 12.5, fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>
          <LinkSimple weight="bold" size={14} color={PICK} aria-hidden style={{ flex: 'none' }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{uploaded ? 'Your own file' : source.label}</span>
          <CaretDown weight="bold" size={12} color={t.muted} aria-hidden style={{ flex: 'none' }} />
        </button>
        {srcOpen && (
          <div role="menu" style={{ position: 'absolute', left: 0, right: 0, top: 38, zIndex: 8, padding: 4, borderRadius: 10, background: t.surface, boxShadow: '0 10px 28px rgba(0,0,0,.18)' }}>
            {srcItems.map(si => (
              <button key={si.key} type="button" role="menuitem" onClick={() => { si.pick(); setSrcOpen(false); }}
                style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', padding: '8px 10px', borderRadius: 8, border: 0, background: current === si.key ? t.subtle : 'transparent', color: t.text, fontSize: 13, fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>
                {si.label}<span style={{ fontSize: 11.5, fontWeight: 400, color: t.muted }}>{si.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: t.surface, boxShadow: `inset 0 0 0 1px ${t.line}` }}>
        <div style={{ display: 'flex', alignItems: 'center', height: 30, borderBottom: `1px solid ${t.line}`, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>
          <span style={{ width: 44, flex: 'none', textAlign: 'center', color: t.muted, borderRight: `1px solid ${t.line}`, lineHeight: '30px' }}>{COLS[cj]}{ci + 2}</span>
          <span style={{ flex: 1, minWidth: 0, padding: '0 10px', color: t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cells[ci]?.[cj] ?? ''}</span>
        </div>
        <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: grid, fontSize: 11, color: t.muted, background: t.subtle, textAlign: 'center', lineHeight: '22px' }}>
          <span style={{ borderRight: `1px solid ${t.line}` }} />
          {Array.from({ length: n + 1 }, (_, j) => <span key={j} style={j < n ? { borderRight: `1px solid ${t.line}` } : undefined}>{COLS[j]}</span>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: grid, minHeight: 38, borderTop: `1px solid ${t.line}`, fontSize: 11.5, fontWeight: 700, lineHeight: 1.25, color: t.text }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: t.subtle, borderRight: `1px solid ${t.line}`, color: t.muted, fontSize: 11, fontWeight: 400 }}>1</span>
          <span style={{ display: 'flex', alignItems: 'center', padding: '0 8px', borderRight: `1px solid ${t.line}` }}>{labelName}</span>
          {series.map((s, k) => (
            <span key={k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '4px 8px', textAlign: 'right', ...(k < n - 1 ? { borderRight: `1px solid ${t.line}` } : {}) }}>{s}</span>
          ))}
        </div>
        {cells.map((r, i) => {
          const label = r[0]?.trim() || '';
          const on = !!label && sel === label;
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: grid, height: 30, borderTop: `1px solid ${t.line}`, background: on ? 'rgba(62,147,255,0.10)' : 'transparent' }}>
              <button type="button" onClick={() => { setSel(on ? null : label || null); setCell([i, 1]); }} aria-label={`Select row ${i + 2}, ${label}`}
                style={{ padding: 0, border: 0, borderRight: `1px solid ${t.line}`, background: on ? PICK : t.subtle, color: on ? '#ffffff' : t.muted, fontSize: 11, cursor: 'pointer' }}>
                {i + 2}
              </button>
              <input className="ve-story-cell" aria-label={`A${i + 2}, ${labelName}`} value={r[0] ?? ''} onFocus={() => focus(i, 0)} onPaste={onPaste(i, 0)}
                onChange={e => put(i, 0, e.target.value)} style={{ ...cellStyle, borderRight: `1px solid ${t.line}` }} />
              {series.map((s, k) => (
                <input key={k} className="ve-story-cell" aria-label={`${COLS[k + 1]}${i + 2}, ${s}, ${label}`} type="number" min="0" step="0.1" inputMode="decimal"
                  value={r[k + 1] ?? ''} onFocus={() => focus(i, k + 1)} onPaste={onPaste(i, k + 1)} onChange={e => put(i, k + 1, e.target.value)}
                  style={{ ...cellStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums', ...(k < n - 1 ? { borderRight: `1px solid ${t.line}` } : {}) }} />
              ))}
            </div>
          );
        })}
        {uploading && (
          <button type="button" onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); void pickFile(e.dataTransfer.files[0]); }}
            style={{ position: 'absolute', inset: '30px 0 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, border: 0, background: t.surface, color: t.text, fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>
            <span style={{ width: 'calc(100% - 24px)', height: 'calc(100% - 24px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, border: `1.5px dashed ${PICK}`, background: dragging ? 'rgba(62,147,255,0.08)' : 'transparent', padding: 12, textAlign: 'center' }}>
              Drop a CSV or Excel file
              <span style={{ fontSize: 12, fontWeight: 400, color: t.muted }}>
                or click to choose one. Labels in column A, numbers in {n > 1 ? `columns B${n > 2 ? ' to ' : ' and '}${COLS[n]}` : 'column B'}.
              </span>
              {uploadError && <span role="alert" style={{ fontSize: 12, fontWeight: 600, color: t.bad }}>{uploadError}</span>}
            </span>
          </button>
        )}
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden onChange={e => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      {negative && <p role="alert" style={{ margin: 0, fontSize: 12, fontWeight: 600, color: t.bad }}>Use values of zero or more.</p>}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: t.muted }}>On the chart</span>
        {seriesPick ? series.map((s, k) => (
          <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 26, fontSize: 13, color: t.text, cursor: 'pointer' }}>
            <input type="checkbox" checked={shown.includes(k)} onChange={() => flip(k)} style={{ width: 15, height: 15, accentColor: PICK }} />
            <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 11, color: t.muted }}>{COLS[k + 1]}</span>{s}
          </label>
        )) : <span style={{ fontSize: 12.5, color: t.text }}>{fixedText}</span>}
      </div>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: t.muted }}>
        Click a row number to find its {markNoun(chart.type)}. You can also paste straight from Excel.
      </p>
    </div>
  );
}
