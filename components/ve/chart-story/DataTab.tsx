'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type React from 'react';
import { CaretDown, LinkSimple, LockSimple } from '@phosphor-icons/react';
import { MAX_CHART_ROWS, parseChartTable } from '@/lib/chart';
import { PICK, type StoryTheme } from './shared';

/** The sheet as typed: one row per label, the label then one text cell per series. Cells stay
 *  text so a number not entered yet reads as empty, not 0. */
export type Cells = string[][];

const COLS = 'ABCDE';
const numText = (v: number) => (Number.isFinite(v) ? String(v) : '');

/** The sheet with empty rows added up to the most a chart takes, so there is always room to type. */
export const padCells = (cells: Cells, n: number): Cells =>
  [...cells, ...Array.from({ length: Math.max(0, MAX_CHART_ROWS - cells.length) }, () => Array.from({ length: n + 1 }, () => ''))];

/** A table (pasted or read from a file) as sheet rows with `n` value columns. */
export function cellsFromTable(text: string, n: number): Cells | null {
  const { rows } = parseChartTable(text);
  if (!rows.length) return null;
  return padCells(rows.slice(0, MAX_CHART_ROWS).map(r => {
    const vals = r.values ?? [r.value];
    return [r.label, ...Array.from({ length: n }, (_, k) => (vals[k] === undefined ? '' : numText(vals[k])))];
  }), n);
}

export function DataTab({ t, cells, setCells, series, labelName, setSel, source, uploaded = false, setUploaded, onUpload, uploadError = '', onHeader, lockedBy, corner }: {
  t: StoryTheme;
  cells: Cells;
  /** Left out, the sheet is read-only: the data comes with the question (certification exams). */
  setCells?: (c: Cells) => void;
  series: string[];
  labelName: string;
  /** The row picked in the sheet is the mark picked on the chart. */
  setSel: (s: string | null) => void;
  /** The menu's first item: the data the task starts from. */
  source?: { label: string; menuLabel: string; sub: string; reset: () => void };
  /** The sheet holds the learner's own file instead of the starting data. */
  uploaded?: boolean;
  setUploaded?: (v: boolean) => void;
  onUpload?: (file: File) => Promise<boolean>;
  uploadError?: string;
  /** Row 1 can be typed in (the lesson Chart block): column 0 is the label column's name, then each series. */
  onHeader?: (j: number, name: string) => void;
  /** Row 1 comes with the task: a lock says who set the columns. */
  lockedBy?: string;
  /** Pinned to the bottom right of the last row with data, as Excel's Quick Analysis button is. */
  corner?: React.ReactNode;
}) {
  const n = series.length;
  const readOnly = !setCells;
  // A sheet as in Excel: a click selects (drag or Shift for a range), typing replaces the active
  // cell, a double-click or F2 edits it. `anchor` is where a range starts, `cell` the active one.
  const [cell, setCell] = useState<[number, number]>([0, 0]);
  const [anchor, setAnchor] = useState<[number, number]>([0, 0]);
  const [edit, setEdit] = useState<{ i: number; j: number; v: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const [srcOpen, setSrcOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [negative, setNegative] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const idBase = useId();
  const grid = `44px minmax(0, 1.4fr) ${Array.from({ length: n }, () => 'minmax(0, 1fr)').join(' ')}`;
  const [ci, cj] = cell;
  const r0 = Math.min(anchor[0], ci), r1 = Math.max(anchor[0], ci), c0 = Math.min(anchor[1], cj), c1 = Math.max(anchor[1], cj);
  const inRange = (i: number, j: number) => i >= r0 && i <= r1 && j >= c0 && j <= c1;
  const last = cells.length - 1;

  // A drag ends wherever the pointer is let go.
  useEffect(() => {
    if (!drag) return;
    const up = () => setDrag(false);
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [drag]);

  // Chart values are zero or more: a negative number is not taken into the sheet.
  const isNeg = (v: string) => v.trim().startsWith('-');
  const clean = (j: number, v: string) => (j === 0 ? v.trim() : v.replace(/[^0-9.]/g, ''));
  const write = (base: Cells, i: number, j: number, v: string): boolean => {
    if (j > 0 && isNeg(v)) return false;
    if (base[i]) base[i][j] = clean(j, v);
    return true;
  };
  /** `src` is the sheet as it will be, when a label was just changed. */
  const select = (i: number, j: number, extend = false, src: Cells = cells) => {
    const at: [number, number] = [Math.max(0, Math.min(last, i)), Math.max(0, Math.min(n, j))];
    setCell(at);
    if (!extend) setAnchor(at);
    setSel(src[at[0]]?.[0]?.trim() || null);
  };
  // One step back (Ctrl or Cmd and Z) for the sheet's own changes: a cleared range, a paste, an edit.
  const undo = useRef<Cells | null>(null);
  const change = (next: Cells) => { if (!setCells) return; undo.current = cells; setCells(next); };
  // Read-only: cells can be selected and copied, never opened for typing.
  const open = (e: { i: number; j: number; v: string }) => { if (!readOnly) setEdit(e); };
  // The last pointer was a finger: tapping the active cell again opens it, as there is no keyboard to type on.
  const touch = useRef(false);
  // Set before the sheet takes focus back, so the closing cell's blur does not save it twice.
  const closing = useRef(false);
  const focusGrid = () => { closing.current = true; gridRef.current?.focus(); closing.current = false; };
  /** Saves the open cell. Enter, Tab and Escape bring focus back to the sheet; a blur (the learner
   *  clicked elsewhere on the page) must not, or it would take focus from where they clicked. */
  const commit = (move: [number, number] | null, refocus = true) => {
    if (!edit || closing.current) return;
    const next = cells.map(r => [...r]);
    const ok = write(next, edit.i, edit.j, edit.v);
    setNegative(!ok);
    if (ok && next[edit.i]?.[edit.j] !== cells[edit.i]?.[edit.j]) change(next);
    setEdit(null);
    if (move) select(edit.i + move[0], edit.j + move[1], false, ok ? next : cells);
    if (refocus) focusGrid();
  };

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (edit) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') {
      e.preventDefault();
      if (undo.current && setCells) { setCells(undo.current); undo.current = null; }
      return;
    }
    let mv = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [1, 0], Tab: [0, 1] } as Record<string, [number, number]>)[k];
    if (mv && e.shiftKey && (k === 'Enter' || k === 'Tab')) mv = [-mv[0], -mv[1]];
    // Tab past the first or last column leaves the sheet, so keyboard users can reach the reply and Send.
    if (k === 'Tab' && (cj + mv[1] < 0 || cj + mv[1] > n)) return;
    if (mv) { e.preventDefault(); select(ci + mv[0], cj + mv[1], e.shiftKey && k.startsWith('Arrow')); return; }
    if (k === 'F2') { e.preventDefault(); setAnchor(cell); open({ i: ci, j: cj, v: cells[ci]?.[cj] ?? '' }); return; }
    if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      change(cells.map((r, i) => (i >= r0 && i <= r1 ? r.map((x, j) => (j >= c0 && j <= c1 ? '' : x)) : r)));
      return;
    }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setAnchor(cell); open({ i: ci, j: cj, v: k }); }
  };

  // A block copied from Excel: a whole table (from column A) replaces the sheet; numbers pasted
  // into a value cell fill down and across from the selection's corner, as Excel does.
  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (edit || readOnly) return;
    e.preventDefault();
    pasteAt(e.clipboardData.getData('text/plain'), r0, c0);
  };
  const pasteAt = (text: string, r0: number, c0: number) => {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t'));
    if (!lines.length) return;
    if (c0 === 0 && lines.some(l => l.length > 1)) {
      const next = cellsFromTable(lines.map(l => l.join('\t')).join('\n'), n);
      if (next) { change(next); setNegative(false); setAnchor([0, 0]); setCell([Math.max(0, next.filter(r => r[0]).length - 1), n]); return; }
    }
    const next = cells.map(r => [...r]);
    let neg = false;
    lines.forEach((l, di) => l.forEach((v, dj) => { if (r0 + di <= last && c0 + dj <= n && !write(next, r0 + di, c0 + dj, v)) neg = true; }));
    setNegative(neg);
    change(next);
    setAnchor([r0, c0]);
    setCell([Math.min(last, r0 + lines.length - 1), Math.min(n, c0 + Math.max(...lines.map(l => l.length)) - 1)]);
  };
  const onCopy = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (edit) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', cells.slice(r0, r1 + 1).map(r => r.slice(c0, c1 + 1).join('\t')).join('\n'));
  };

  const pickFile = async (f: File | undefined) => {
    if (!f || !onUpload || !setUploaded) return;
    if (await onUpload(f)) { setUploaded(true); setUploading(false); }
  };

  // Gridlines as strong as Excel's: the card hairline is too faint to read as cells on white.
  const line = `1px solid ${t.isDark ? 'rgba(255,255,255,0.14)' : '#E1E4E8'}`;
  const tint = 'rgba(62,147,255,0.10)';
  const headBg = (on: boolean) => (on ? 'rgba(62,147,255,0.18)' : t.subtle);
  const srcItems = !source || !setUploaded ? [] : [
    { key: 'start' as const, label: source.menuLabel, sub: source.sub, pick: () => { if (uploaded) source.reset(); setUploaded(false); setUploading(false); } },
    { key: 'upload' as const, label: 'Upload a file', sub: 'CSV or Excel', pick: () => setUploading(true) },
  ];
  const current = uploading || uploaded ? 'upload' : 'start';
  const shownValue = edit && edit.i === ci && edit.j === cj ? edit.v : cells[ci]?.[cj] ?? '';
  const lastRow = cells.reduce((at, r, i) => (r.some(v => v?.trim()) ? i : at), -1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 560 }}>
      {readOnly ? (
        <>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: t.text }}>
            Each {labelName.toLowerCase()} is in column A, with {n > 1 ? `${series.slice(0, -1).join(', ')} and ${series[n - 1]} in columns B ${n > 2 ? 'to' : 'and'} ${COLS[n]}` : `${series[0]} in column B`}.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320, height: 34, boxSizing: 'border-box', padding: '0 10px', borderRadius: 8, border: `1px solid ${t.fieldLine}`, background: t.surface, color: t.text, fontSize: 12.5, fontWeight: 600 }}>
            <LockSimple weight="bold" size={14} color={PICK} aria-hidden style={{ flex: 'none' }} />
            <span style={{ flex: 1 }}>Data from the question</span>
            <span style={{ fontSize: 11.5, fontWeight: 400, color: t.muted }}>Read only</span>
          </div>
        </>
      ) : (<>
      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: t.text }}>
        Put each {labelName.toLowerCase()} in column A and {n > 1 ? `${series.slice(0, -1).join(', ')} and ${series[n - 1]} in columns B ${n > 2 ? 'to' : 'and'} ${COLS[n]}` : `${series[0]} in column B`}. Type, paste from Excel or Google Sheets, or upload a CSV or Excel file.
      </p>
      <div style={{ position: 'relative', maxWidth: 320 }}>
        <button type="button" onClick={() => setSrcOpen(o => !o)} aria-expanded={srcOpen} aria-haspopup="menu"
          style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', height: 34, padding: '0 10px', borderRadius: 8, border: `1px solid ${t.fieldLine}`, background: t.surface, color: t.text, fontSize: 12.5, fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>
          <LinkSimple weight="bold" size={14} color={PICK} aria-hidden style={{ flex: 'none' }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{uploaded ? 'Your own file' : source?.label}</span>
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
      </>)}

      <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: t.surface, border: `1px solid ${t.fieldLine}` }}>
        <div style={{ display: 'flex', alignItems: 'center', height: 30, borderBottom: line, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>
          <span style={{ width: 44, flex: 'none', textAlign: 'center', color: t.muted, borderRight: line, lineHeight: '30px' }}>{COLS[cj]}{ci + 2}</span>
          <span style={{ flex: 1, minWidth: 0, padding: '0 10px', color: t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shownValue}</span>
        </div>
        <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: grid, fontSize: 11, color: t.muted, textAlign: 'center', lineHeight: '22px' }}>
          <span style={{ background: t.subtle, borderRight: line }} />
          {Array.from({ length: n + 1 }, (_, j) => <span key={j} style={{ background: headBg(j >= c0 && j <= c1), ...(j < n ? { borderRight: line } : {}) }}>{COLS[j]}</span>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: grid, minHeight: 34, borderTop: line, fontSize: 12, fontWeight: 700, lineHeight: 1.25, color: t.text }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: t.subtle, borderRight: line, color: t.muted, fontSize: 11, fontWeight: 400 }}
            {...(lockedBy ? { title: `Columns set by ${lockedBy}` } : {})}>
            {lockedBy ? <LockSimple weight="bold" size={12} aria-label={`Row 1, columns set by ${lockedBy}`} /> : '1'}
          </span>
          {[labelName, ...series].map((name, j) => {
            const cellStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: j ? 'flex-end' : 'flex-start', padding: j ? '4px 8px' : '0 8px', textAlign: j ? 'right' : 'left', ...(j < n ? { borderRight: line } : {}) };
            return onHeader
              ? <input key={j} className="ve-story-cell" aria-label={`${COLS[j]}1, ${j ? `series ${j} name` : 'label column name'}`} value={name} onChange={e => onHeader(j, e.target.value.slice(0, 60))}
                  style={{ ...cellStyle, minWidth: 0, border: 0, borderRadius: 0, background: t.surface, color: t.text, font: 'inherit', fontWeight: 700, outline: 'none' }} />
              : <span key={j} style={cellStyle}>{name}</span>;
          })}
        </div>
        <div ref={gridRef} tabIndex={0} role="grid" aria-label="Data sheet" aria-activedescendant={edit ? undefined : `${idBase}-${ci}-${cj}`} onKeyDown={onKey} onPaste={onPaste} onCopy={onCopy}
          style={{ outline: 'none', userSelect: 'none' }}>
          {cells.map((r, i) => (
            <div key={i} role="row" style={{ position: 'relative', display: 'grid', gridTemplateColumns: grid, height: 31, borderTop: line, ...(corner && i === lastRow ? { zIndex: 2 } : {}) }}>
              <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: line, background: headBg(i >= r0 && i <= r1), color: t.muted, fontSize: 11 }}>{i + 2}</span>
              {Array.from({ length: n + 1 }, (_, j) => {
                const name = `${COLS[j]}${i + 2}, ${j ? series[j - 1] : labelName}${j && r[0] ? `, ${r[0]}` : ''}`;
                const said = `${name}, ${r[j]?.trim() || 'empty'}`;
                const border = j < n ? { borderRight: line } : {};
                const active = i === ci && j === cj;
                const align = j ? 'right' as const : 'left' as const;
                if (edit && edit.i === i && edit.j === j) {
                  return (
                    <input key={j} className="ve-story-cell" autoFocus aria-label={name} value={edit.v} inputMode={j ? 'decimal' : undefined}
                      onFocus={e => { const k = e.target.value.length; e.target.setSelectionRange(k, k); }}
                      onChange={e => setEdit({ i, j, v: e.target.value })}
                      onKeyDown={e => {
                        e.stopPropagation();
                        if (e.key === 'Enter') { e.preventDefault(); commit([e.shiftKey ? -1 : 1, 0]); }
                        else if (e.key === 'Tab') {
                          const to = j + (e.shiftKey ? -1 : 1);
                          // At the sheet's edge Tab saves and moves on to the page's next control.
                          if (to < 0 || to > n) commit(null, false); else { e.preventDefault(); commit([0, to - j]); }
                        }
                        else if (e.key === 'Escape') { e.preventDefault(); setEdit(null); focusGrid(); }
                      }}
                      onPaste={e => {
                        // A block copied from Excel fills the sheet from this cell, not this one cell.
                        const text = e.clipboardData.getData('text/plain');
                        if (!/[\t\n]/.test(text.trim())) return;
                        e.preventDefault(); e.stopPropagation();
                        setEdit(null); pasteAt(text, i, j); focusGrid();
                      }}
                      onBlur={() => commit(null, false)}
                      style={{ minWidth: 0, height: '100%', boxSizing: 'border-box', padding: '0 8px', border: 0, borderRadius: 0, background: t.surface, color: t.text, fontSize: 13, textAlign: align, fontVariantNumeric: 'tabular-nums', ...border }} />
                  );
                }
                return (
                  <button key={j} id={`${idBase}-${i}-${j}`} type="button" tabIndex={-1} role="gridcell" aria-label={said} aria-selected={inRange(i, j)}
                    onPointerDown={e => { touch.current = e.pointerType === 'touch'; }}
                    onMouseDown={e => {
                      e.preventDefault();
                      if (edit) commit(null);
                      if (touch.current && active && !e.shiftKey && !readOnly) { setAnchor([i, j]); setEdit({ i, j, v: r[j] ?? '' }); return; }
                      select(i, j, e.shiftKey);
                      setDrag(true);
                      focusGrid();
                    }}
                    onMouseEnter={() => { if (drag) select(i, j, true); }}
                    onDoubleClick={() => { setAnchor([i, j]); setCell([i, j]); open({ i, j, v: r[j] ?? '' }); }}
                    style={{ minWidth: 0, height: '100%', padding: '0 8px', border: 0, borderRadius: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', cursor: 'cell',
                      background: active ? t.surface : inRange(i, j) ? tint : t.surface, boxShadow: active ? `inset 0 0 0 2px ${PICK}` : 'none',
                      color: t.text, fontSize: 13, textAlign: align, fontVariantNumeric: 'tabular-nums', ...border }}>
                    {r[j] ?? ''}
                  </button>
                );
              })}
              {corner && i === lastRow && !uploading && (
                <span style={{ position: 'absolute', right: 6, top: i === cells.length - 1 ? 1 : 'calc(100% - 8px)', zIndex: 3 }}>{corner}</span>
              )}
            </div>
          ))}
        </div>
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
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: t.muted }}>
        {readOnly ? 'The data comes with the question and cannot be changed. Click a row to select its marks on the chart.'
          : `${lockedBy ? `Columns set by ${lockedBy}. ` : ''}Click a cell or drag across a range. Type to replace, or double-click to edit (on a phone, tap the cell again).`}
      </p>
    </div>
  );
}
