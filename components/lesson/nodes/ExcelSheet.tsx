'use client';

// Excel sheet: a small workbook drawn the way Excel draws it (green title bar, name box and
// formula bar, column letters, row numbers, sheet tabs). Learners click cells to read their
// formulas and switch sheets; orange numbered frames point at what to look at. In the editor
// the same sheet is filled in place: paste from Excel, type into cells, set formulas and
// styles, add frames and sheets. Data rules live in lib/excel-sheet.ts.

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { CaretDown, CaretLeft, CaretRight, Check, ClipboardText, DotsThreeVertical, Eye, FrameCorners, HighlighterCircle, MicrosoftExcelLogo, Plus, X } from '@phosphor-icons/react';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { ExcelFrameNote } from '@/components/lesson/nodes/ExcelFrameNote';
import { sanitizeFrameNote } from '@/lib/sanitize';
import {
  EXCEL_COL_WIDTH, EXCEL_MAX_COLS, EXCEL_MAX_ROWS, EXCEL_MAX_SHEETS, EXCEL_ROW_HEIGHT, badgeCell, blankSheet, cellBox, cellsIn, colIndex, colLetter,
  frameNoteText, frameRange, looksNumeric, normalizeSheets, pasteInto, rowNumber, sheetsPlainText, type ExcelCellStyle, type ExcelSheetData,
} from '@/lib/excel-sheet';

const NOTE_CARD_WIDTH = 280;

/** True inside a compare card: one row of icon tools above the sheet, always on, instead of the side panel. */
export const ExcelCompact = createContext(false);

const STYLE_OPTIONS: { value: ExcelCellStyle; label: string }[] = [
  { value: '', label: 'Text' }, { value: 'num', label: 'Number' }, { value: 'hd', label: 'Header' }, { value: 'tot', label: 'Total' },
];

function ExcelSheetView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const editable = editor.isEditable;
  const title = (node.attrs.title as string) || '';
  const sheets = normalizeSheets(node.attrs.sheets);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [anchor, setAnchor] = useState('A1');
  const [focus, setFocus] = useState('A1');
  // Nothing shows as selected until someone clicks the sheet, so it opens without a cell outline
  // or highlighted headers. Anchor and focus still default to A1 for the editing tools.
  const [picked, setPicked] = useState(false);
  const [copied, setCopied] = useState(false);
  const dragging = useRef(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState<number | null>(null);
  const [preview, setPreview] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  // The frame whose note card a learner has open, and where that card sits.
  const [noteIndex, setNoteIndex] = useState<number | null>(null);
  const [cardAt, setCardAt] = useState<{ left: number; top: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // The editing tools show only while the instructor is working on this sheet: clicking into it
  // opens them, clicking anywhere else closes them, so an unselected sheet looks as learners see it.
  const [active, setActive] = useState(false);
  const blockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!editable || !active) return;
    const close = (event: MouseEvent) => {
      if (blockRef.current?.contains(event.target as globalThis.Node)) return;
      // Blur first so a frame note being typed saves before the panel holding it unmounts.
      if (blockRef.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      setActive(false); setEditing(null); setPreview(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [editable, active]);
  const compact = useContext(ExcelCompact);
  const authoring = editable && (active || compact) && !preview;

  const index = Math.min(sheetIndex, sheets.length - 1);
  const sheet = sheets[index];
  const range = cellBox(anchor, focus);
  const selected = new Set(cellsIn(range));
  const multi = selected.size > 1;
  const rangeName = !picked ? '' : multi ? `${colLetter(range.c1)}${range.r1}:${colLetter(range.c2)}${range.r2}` : focus;
  const current = picked ? sheet.cells[focus] : undefined;

  const saveSheets = (next: ExcelSheetData[]) => updateAttributes({ sheets: next });
  const saveSheet = (next: ExcelSheetData) => saveSheets(sheets.map((s, i) => (i === index ? next : s)));
  const select = (id: string, extend = false) => { setFocus(id); if (!extend) setAnchor(id); setPicked(true); };
  const showSheet = (i: number) => { setSheetIndex(i); setAnchor('A1'); setFocus('A1'); setPicked(false); setEditing(null); setResized(null); setNoteIndex(null); };

  // Column widths and row heights, as in Excel: drag the edge of a column letter or row number,
  // double-click a column edge to fit its contents. The instructor's sizes save with the sheet;
  // a learner's last only while they look, since learners cannot change the sheet.
  type Sizes = { cols: Record<string, number>; rows: Record<string, number> };
  const [resized, setResized] = useState<(Sizes & { sheet: number }) | null>(null);
  const sizes: Sizes = resized && resized.sheet === index ? resized : { cols: sheet.colWidths || {}, rows: sheet.rowHeights || {} };
  const sized = Object.keys(sizes.cols).length > 0;
  const colWidth = (c: number) => sizes.cols[colLetter(c)] ?? (sized ? 100 : undefined);
  const applySizes = (next: Sizes, save: boolean) => {
    setResized({ ...next, sheet: index });
    if (save && authoring) saveSheet({ ...sheet, colWidths: next.cols, rowHeights: next.rows });
  };
  const clampTo = (n: number, l: { min: number; max: number }) => Math.round(Math.min(l.max, Math.max(l.min, n)));
  // Once one column has a width, every column gets its current one, so only the dragged column moves.
  const fixedCols = () => {
    const cols = { ...sizes.cols };
    gridRef.current?.querySelectorAll<HTMLElement>('thead th[data-col]').forEach((th) => { cols[th.dataset.col!] = th.offsetWidth; });
    return cols;
  };
  const startResize = (event: React.MouseEvent<HTMLElement>, kind: 'col' | 'row', key: string) => {
    event.preventDefault(); event.stopPropagation();
    const header = event.currentTarget.parentElement as HTMLElement;
    const from = kind === 'col' ? event.clientX : event.clientY;
    const base = kind === 'col' ? header.offsetWidth : header.offsetHeight;
    let next: Sizes = { cols: kind === 'col' ? fixedCols() : sizes.cols, rows: sizes.rows };
    const move = (e: MouseEvent) => {
      next = kind === 'col'
        ? { ...next, cols: { ...next.cols, [key]: clampTo(base + e.clientX - from, EXCEL_COL_WIDTH) } }
        : { ...next, rows: { ...next.rows, [key]: clampTo(base + e.clientY - from, EXCEL_ROW_HEIGHT) } };
      applySizes(next, false);
    };
    const up = () => {
      document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      applySizes(next, true);
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };
  const fitColumn = (event: React.MouseEvent, letter: string) => {
    event.preventDefault(); event.stopPropagation();
    // The widest text in the column plus the cell padding, so the column can shrink as well as grow.
    let widest = 0;
    const text = document.createRange();
    gridRef.current?.querySelectorAll<HTMLElement>(`td[data-cell^="${letter}"]`).forEach((td) => {
      if (colLetter(colIndex(td.dataset.cell!)) !== letter) return;
      text.selectNodeContents(td);
      widest = Math.max(widest, text.getBoundingClientRect().width);
    });
    applySizes({ cols: { ...fixedCols(), [letter]: clampTo(widest + 20, EXCEL_COL_WIDTH) }, rows: sizes.rows }, true);
  };
  const resetRow = (event: React.MouseEvent, key: string) => {
    event.preventDefault(); event.stopPropagation();
    const rows = { ...sizes.rows };
    delete rows[key];
    applySizes({ cols: sizes.cols, rows }, true);
  };

  const commitCell = (id: string, value: string) => {
    const cell = { ...(sheet.cells[id] || { v: '' }), v: value };
    if (!cell.s && looksNumeric(value)) cell.s = 'num';
    const cells = { ...sheet.cells };
    if (cell.v || cell.f || cell.s || cell.h) cells[id] = cell; else delete cells[id];
    saveSheet({ ...sheet, cells });
    setEditing(null);
  };
  const setFormula = (value: string) => {
    const cell = { ...(sheet.cells[focus] || { v: '' }) };
    if (value) cell.f = value; else delete cell.f;
    saveSheet({ ...sheet, cells: { ...sheet.cells, [focus]: cell } });
  };
  const setStyle = (style: ExcelCellStyle) => {
    if (!picked) return;
    const cells = { ...sheet.cells };
    for (const id of selected) {
      const cell = { ...(cells[id] || { v: '' }) };
      // A total keeps its number alignment; every other choice replaces the style.
      const next: ExcelCellStyle = style === 'tot' && (cell.s === 'num' || looksNumeric(cell.v)) ? 'num tot' : style;
      if (next) cell.s = next; else delete cell.s;
      cells[id] = cell;
    }
    saveSheet({ ...sheet, cells });
  };
  // Highlight toggles a soft yellow fill on the selection: on unless every selected cell has it.
  const allHighlighted = [...selected].every((id) => sheet.cells[id]?.h);
  const toggleHighlight = () => {
    if (!picked) return;
    const cells = { ...sheet.cells };
    for (const id of selected) {
      const cell = { ...(cells[id] || { v: '' }) };
      if (allHighlighted) delete cell.h; else cell.h = true;
      if (cell.v || cell.f || cell.s || cell.h) cells[id] = cell; else delete cells[id];
    }
    saveSheet({ ...sheet, cells });
  };
  // Clicking a column letter or row number selects the whole column or row, as in Excel;
  // shift-click extends from the current selection.
  const selectColumn = (c: number, extend: boolean) => {
    const startCol = extend ? colIndex(anchor) : c;
    setAnchor(`${colLetter(startCol)}1`); setFocus(`${colLetter(c)}${sheet.rows}`); setPicked(true); setEditing(null);
  };
  const selectRow = (r: number, extend: boolean) => {
    const startRow = extend ? rowNumber(anchor) : r;
    setAnchor(`A${startRow}`); setFocus(`${colLetter(sheet.cols - 1)}${r}`); setPicked(true); setEditing(null);
  };
  // Nothing is changed while no cell is visibly selected.
  const clearSelection = () => {
    if (!picked) return;
    const cells = { ...sheet.cells };
    for (const id of selected) delete cells[id];
    saveSheet({ ...sheet, cells });
  };
  const addFrame = () => saveSheet({ ...sheet, frames: [...sheet.frames, { a: `${colLetter(range.c1)}${range.r1}`, b: `${colLetter(range.c2)}${range.r2}`, n: sheet.frames.length + 1 }] });
  const removeFrame = (i: number) => saveSheet({ ...sheet, frames: sheet.frames.filter((_, j) => j !== i).map((f, n) => ({ ...f, n: n + 1 })) });
  const setFrameNote = (i: number, note: string) => saveSheet({ ...sheet, frames: sheet.frames.map((f, j) => (j === i ? { ...f, note } : f)) });
  const addSheet = () => {
    if (sheets.length >= EXCEL_MAX_SHEETS) return;
    saveSheets([...sheets, blankSheet(`Sheet${sheets.length + 1}`)]);
    showSheet(sheets.length);
  };
  const removeSheet = (i: number) => {
    if (sheets.length <= 1) return;
    saveSheets(sheets.filter((_, j) => j !== i));
    showSheet(0);
  };
  const renameSheet = (i: number, name: string) => {
    if (name.trim()) saveSheets(sheets.map((s, j) => (j === i ? { ...s, name: name.trim().slice(0, 40) } : s)));
    setRenaming(null);
  };
  const applyPaste = () => {
    if (pasteText.trim()) saveSheet(pasteInto(sheet, anchor, pasteText));
    setPasteOpen(false);
    setPasteText('');
  };

  // Copy puts the selected cells on the clipboard as tab-separated rows, which Excel and
  // Google Sheets paste back as cells. Learners and instructors can both copy.
  const copySelection = () => {
    const rows: string[] = [];
    for (let r = range.r1; r <= range.r2; r++) {
      const values: string[] = [];
      for (let c = range.c1; c <= range.c2; c++) values.push(sheet.cells[`${colLetter(c)}${r}`]?.v || '');
      rows.push(values.join('\t'));
    }
    navigator.clipboard?.writeText(rows.join('\n')).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }, () => {});
  };

  // Ctrl or Cmd with C copies, with A selects every cell. Typing on a selected cell starts
  // editing it, as in Excel; Delete clears the selection.
  const onGridKey = (event: React.KeyboardEvent) => {
    if (editing) return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
      const key = event.key.toLowerCase();
      if (key === 'c' && picked) { event.preventDefault(); copySelection(); return; }
      if (key === 'a') { event.preventDefault(); setAnchor('A1'); setFocus(`${colLetter(sheet.cols - 1)}${sheet.rows}`); setPicked(true); return; }
    }
    if (!authoring || !picked || editing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); clearSelection(); return; }
    if (event.key === 'Enter') { event.preventDefault(); setDraft(current?.v || ''); setEditing(focus); return; }
    if (event.key.length === 1) { event.preventDefault(); setDraft(event.key); setEditing(focus); }
  };

  // Frames are drawn over the grid as one outline each, measured from the cells they cover.
  const gridRef = useRef<HTMLTableElement>(null);
  const [frameBoxes, setFrameBoxes] = useState<{ left: number; top: number; width: number; height: number }[]>([]);
  const frameKey = JSON.stringify([sheet.frames, sheet.cols, sheet.rows, index, sizes]);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => setFrameBoxes(sheet.frames.map((f) => {
      const b = cellBox(f.a, f.b);
      const a = grid.querySelector<HTMLElement>(`td[data-cell="${colLetter(b.c1)}${b.r1}"]`);
      const z = grid.querySelector<HTMLElement>(`td[data-cell="${colLetter(b.c2)}${b.r2}"]`);
      if (!a || !z) return { left: 0, top: 0, width: 0, height: 0 };
      return { left: a.offsetLeft - 1, top: a.offsetTop - 1, width: z.offsetLeft + z.offsetWidth - a.offsetLeft + 1, height: z.offsetTop + z.offsetHeight - a.offsetTop + 1 };
    }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
    // frameKey stands in for the frames and grid size it measures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey]);

  // The cell each frame's number sits in, mapped to that frame's index.
  const badgeFrames = new Map<string, number>();
  sheet.frames.forEach((f, i) => { const at = badgeCell(sheet, f); if (at) badgeFrames.set(at, i); });

  // Frame notes: a learner clicks a frame's number to open its note beside the frame, then steps
  // through the noted frames with Back and Next. Opening a note selects the frame's top-left cell,
  // so the formula bar shows what it is about. Frames without a note keep a plain number.
  const noted = sheet.frames.map((f, i) => (frameNoteText(f.note) ? i : -1)).filter((i) => i >= 0);
  const notesOn = !authoring && noted.length > 0;
  // noteIndex checked against the frames as they are now; null when no card should show.
  const openFrame = notesOn && noteIndex !== null && noted.includes(noteIndex) ? noteIndex : null;
  const position = openFrame === null ? -1 : noted.indexOf(openFrame);
  const openNote = (i: number) => {
    const box = cellBox(sheet.frames[i].a, sheet.frames[i].b);
    setNoteIndex(i); select(`${colLetter(box.c1)}${box.r1}`);
  };
  useLayoutEffect(() => {
    const block = blockRef.current;
    const scroller = block?.querySelector<HTMLElement>('.lesson-xl__scroll');
    if (openFrame === null || !block || !scroller) { setCardAt(null); return; }
    // Beside the frame and its number when there is room, otherwise under the frame.
    const place = () => {
      const frame = block.querySelector<HTMLElement>(`[data-frame="${openFrame}"]`);
      if (!frame) return;
      const home = block.getBoundingClientRect();
      const box = frame.getBoundingClientRect();
      const badge = block.querySelector<HTMLElement>(`[data-badge="${openFrame}"]`)?.getBoundingClientRect();
      const width = Math.min(NOTE_CARD_WIDTH, home.width);
      const besideLeft = Math.max(box.right, badge?.right ?? 0) + 12 - home.left;
      setCardAt(besideLeft >= 0 && besideLeft + width <= home.width
        ? { left: besideLeft, top: box.top - home.top - 18 }
        : { left: Math.max(0, Math.min(box.left - home.left, home.width - width)), top: box.bottom - home.top + 10 });
    };
    place();
    scroller.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    return () => { scroller.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [openFrame, frameBoxes]);
  // A click outside the card or Escape closes it. A note badge's own click toggles it instead.
  useEffect(() => {
    if (openFrame === null) return;
    const away = (e: MouseEvent) => { if (!cardRef.current?.contains(e.target as globalThis.Node)) setNoteIndex(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setNoteIndex(null); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [openFrame]);
  const badgeEl = (i: number, pin: boolean) => {
    const f = sheet.frames[i];
    const cls = `lesson-xl__badge${pin ? ' lesson-xl__badge--pin' : ''}`;
    if (!notesOn || !noted.includes(i)) return <span className={cls} data-badge={i}>{f.n}</span>;
    return (
      <button type="button" className={`${cls} lesson-xl__badge--note`} data-badge={i}
        aria-label={`Open note ${f.n}`} aria-expanded={openFrame === i}
        onMouseDown={(e) => e.stopPropagation()} onClick={() => (openFrame === i ? setNoteIndex(null) : openNote(i))}>{f.n}</button>
    );
  };
  const openNoteFrame = openFrame === null ? null : sheet.frames[openFrame];

  const styleButtons = (
    <div className="lesson-xl__seg">
      {STYLE_OPTIONS.map((o) => {
        const st = current?.s || '';
        const on = o.value === 'tot' ? st.includes('tot') : o.value === 'num' ? st === 'num' : st === o.value;
        return <button key={o.label} type="button" data-on={on ? 'true' : 'false'} onClick={() => setStyle(o.value)}>{o.label}</button>;
      })}
    </div>
  );
  const frameList = sheet.frames.length > 0 && (
    <div className="lesson-xl__frames">
      {sheet.frames.map((f, i) => (
        <div key={`${f.a}-${f.b}-${f.n}`} className="lesson-xl__frame-row">
          <div className="lesson-xl__frame-head">
            <span className="lesson-xl__badge">{f.n}</span>
            <span>{frameRange(f)}</span>
            <button type="button" aria-label={`Remove frame ${f.n}`} onClick={() => removeFrame(i)}><X weight="bold" width={12} height={12} /></button>
          </div>
          <p className="lesson-xl__label">Note learners see</p>
          <ExcelFrameNote value={f.note || ''} label={`Note for frame ${f.n}`} onCommit={(html) => setFrameNote(i, html)} />
        </div>
      ))}
    </div>
  );

  return (
    <NodeViewWrapper ref={blockRef} className="lesson-xl-block" data-editing={authoring ? 'true' : 'false'} data-idle={editable && !active && !compact ? 'true' : 'false'}
      contentEditable={false} onMouseDownCapture={() => editable && setActive(true)} onFocusCapture={() => editable && setActive(true)}>
      {compact && authoring && (
        <div className="lesson-xl__strip">
          <button type="button" className="cq-ib" title="Paste from Excel" aria-label="Paste from Excel" onClick={() => setPasteOpen(true)}><ClipboardText size={18} aria-hidden="true" /></button>
          <i />
          {styleButtons}
          <i />
          <button type="button" className="cq-ib" title="Highlight cells" aria-label="Highlight cells" data-on={allHighlighted ? 'true' : 'false'} aria-pressed={allHighlighted} onClick={toggleHighlight}><HighlighterCircle size={18} aria-hidden="true" /></button>
          <button type="button" className="cq-ib" title="Add numbered frame" aria-label="Add numbered frame" disabled={sheet.frames.length >= 9} onClick={addFrame}><FrameCorners size={18} aria-hidden="true" /></button>
        </div>
      )}
      {editable && active && !compact && (
        <div className="lesson-xl__bar">
          <span className="lesson-xl__name"><MicrosoftExcelLogo weight="duotone" width={15} height={15} aria-hidden="true" /> Excel sheet</span>
          {!preview && (
            <button type="button" className="lesson-xl__tool" onClick={() => setPasteOpen(true)}>
              <ClipboardText weight="duotone" width={15} height={15} aria-hidden="true" /> Paste from Excel
            </button>
          )}
          <button type="button" className="lesson-xl__tool" data-on={preview ? 'true' : 'false'} aria-pressed={preview} onClick={() => { setPreview((p) => !p); setEditing(null); setNoteIndex(null); }}>
            <Eye weight="duotone" width={15} height={15} aria-hidden="true" /> Preview as learner
          </button>
          <span className="lesson-xl__spacer" />
          <NodeDeleteButton editor={editor} getPos={getPos} nodeSize={node.nodeSize} label="Excel sheet" />
        </div>
      )}
      <div className="lesson-xl__layout" data-panel={authoring && !compact ? 'true' : 'false'}>
        <div className="lesson-xl">
          <div className="lesson-xl__win">
            <span className="lesson-xl__dots" aria-hidden="true"><i /><i /><i /></span>
            {authoring
              ? <input className="lesson-xl__title lesson-xl__title-input" value={title} placeholder="Workbook name" aria-label="Workbook name" onChange={(e) => updateAttributes({ title: e.target.value.slice(0, 80) })} />
              : <span className="lesson-xl__title">{title || 'Workbook'}</span>}
            <span className="lesson-xl__app">Excel</span>
          </div>
          <div className="lesson-xl__fbar">
            <span className="lesson-xl__namebox"><span>{rangeName}</span><CaretDown weight="bold" width={11} height={11} aria-hidden="true" /></span>
            <span className="lesson-xl__more" aria-hidden="true"><DotsThreeVertical weight="bold" width={14} height={14} /></span>
            <span className="lesson-xl__ctl" aria-hidden="true"><X width={14} height={14} /><Check width={14} height={14} /><span className="lesson-xl__fx">fx</span></span>
            {authoring
              ? <input className="lesson-xl__formula" disabled={!picked} value={current?.f || ''} placeholder="Formula learners see for this cell, for example =C3/B3" aria-label={`Formula for ${focus}`} onChange={(e) => setFormula(e.target.value.slice(0, 300))} />
              : <span className="lesson-xl__formula" aria-live="polite">{current?.f || current?.v || ''}</span>}
          </div>
          <div className="lesson-xl__scroll">
            <table ref={gridRef} className="lesson-xl__grid" tabIndex={0} onKeyDown={onGridKey} aria-label={`${sheet.name} sheet`}
              style={sized ? { width: 36 + Array.from({ length: sheet.cols }, (_, c) => colWidth(c)!).reduce((a, b) => a + b, 0), minWidth: 0 } : undefined}>
              <colgroup>
                <col style={{ width: 36 }} />
                {Array.from({ length: sheet.cols }, (_, c) => <col key={c} style={{ width: colWidth(c) }} />)}
              </colgroup>
              <thead>
                <tr>
                  <th className="lesson-xl__corner" aria-hidden="true" />
                  {Array.from({ length: sheet.cols }, (_, c) => (
                    <th key={c} scope="col" data-col={colLetter(c)} data-on={picked && c >= range.c1 && c <= range.c2 ? 'true' : 'false'} data-pick="true" onMouseDown={(e) => { e.preventDefault(); selectColumn(c, e.shiftKey); gridRef.current?.focus(); }}>
                      {colLetter(c)}
                      <span className="lesson-xl__size lesson-xl__size--col" title="Drag to resize, double-click to fit" onMouseDown={(e) => startResize(e, 'col', colLetter(c))} onDoubleClick={(e) => fitColumn(e, colLetter(c))} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: sheet.rows }, (_, r) => r + 1).map((r) => (
                  <tr key={r} data-tall={sizes.rows[r] > EXCEL_ROW_HEIGHT.min ? 'true' : undefined}>
                    <th scope="row" style={sizes.rows[r] ? { height: sizes.rows[r] } : undefined} data-on={picked && r >= range.r1 && r <= range.r2 ? 'true' : 'false'} data-pick="true" onMouseDown={(e) => { e.preventDefault(); selectRow(r, e.shiftKey); gridRef.current?.focus(); }}>
                      {r}
                      <span className="lesson-xl__size lesson-xl__size--row" title="Drag to resize, double-click to reset" onMouseDown={(e) => startResize(e, 'row', String(r))} onDoubleClick={(e) => resetRow(e, String(r))} />
                    </th>
                    {Array.from({ length: sheet.cols }, (_, c) => {
                      const id = colLetter(c) + r;
                      const cell = sheet.cells[id];
                      const frameAt = badgeFrames.get(id);
                      return (
                        <td
                          key={id}
                          data-cell={id}
                          data-style={cell?.s || undefined}
                          data-hl={cell?.h ? 'true' : undefined}
                          data-current={picked && id === focus ? 'true' : undefined}
                          data-in-range={picked && multi && selected.has(id) ? 'true' : undefined}
                          onMouseDown={(e) => {
                            if (editing === id || e.button !== 0) return;
                            e.preventDefault(); select(id, e.shiftKey); setEditing(null); gridRef.current?.focus();
                            // Dragging across cells selects the range, as in Excel.
                            dragging.current = true;
                            document.addEventListener('mouseup', () => { dragging.current = false; }, { once: true });
                          }}
                          onMouseEnter={() => { if (dragging.current) select(id, true); }}
                          onDoubleClick={() => { if (!authoring) return; setDraft(cell?.v || ''); setEditing(id); }}
                        >
                          {editing === id ? (
                            <input
                              className="lesson-xl__cell-input"
                              autoFocus
                              value={draft}
                              aria-label={`Value of ${id}`}
                              onChange={(e) => setDraft(e.target.value)}
                              onBlur={() => commitCell(id, draft.slice(0, 300))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); commitCell(id, draft.slice(0, 300)); if (r < sheet.rows) select(colLetter(c) + (r + 1)); }
                                if (e.key === 'Escape') { e.preventDefault(); setEditing(null); }
                              }}
                            />
                          ) : (
                            <>{cell?.v}{frameAt !== undefined && badgeEl(frameAt, false)}</>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {sheet.frames.map((f, i) => frameBoxes[i] && frameBoxes[i].width > 0 && (
              <span key={`${f.a}-${f.b}-${f.n}`} className="lesson-xl__frame" style={frameBoxes[i]} data-frame={i} data-open={openFrame === i ? 'true' : undefined}>
                {!badgeCell(sheet, f) && badgeEl(i, true)}
              </span>
            ))}
          </div>
          {authoring && (
            <div className="lesson-xl__grow">
              <button type="button" className="lesson-xl__tool" disabled={sheet.rows >= EXCEL_MAX_ROWS} onClick={() => saveSheet({ ...sheet, rows: sheet.rows + 1 })}><Plus weight="bold" width={12} height={12} aria-hidden="true" /> Row</button>
              <button type="button" className="lesson-xl__tool" disabled={sheet.cols >= EXCEL_MAX_COLS} onClick={() => saveSheet({ ...sheet, cols: sheet.cols + 1 })}><Plus weight="bold" width={12} height={12} aria-hidden="true" /> Column</button>
            </div>
          )}
          <div className="lesson-xl__tabs" role="tablist" aria-label="Sheets">
            {/* Excel's sheet arrows: step to the previous or next sheet. */}
            <span className="lesson-xl__tab-nav">
              <button type="button" aria-label="Previous sheet" disabled={index === 0} onClick={() => showSheet(index - 1)}><CaretLeft weight="fill" width={11} height={11} /></button>
              <button type="button" aria-label="Next sheet" disabled={index >= sheets.length - 1} onClick={() => showSheet(index + 1)}><CaretRight weight="fill" width={11} height={11} /></button>
            </span>
            {sheets.map((s, i) => (
              <span key={i} className="lesson-xl__tab-wrap" data-on={i === index ? 'true' : 'false'}>
                {renaming === i ? (
                  <input className="lesson-xl__tab-input" autoFocus defaultValue={s.name} aria-label="Sheet name"
                    onBlur={(e) => renameSheet(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }} />
                ) : (
                  <button type="button" role="tab" aria-selected={i === index} className="lesson-xl__tab" onClick={() => showSheet(i)} onDoubleClick={() => authoring && setRenaming(i)}>{s.name}</button>
                )}
                {authoring && i === index && sheets.length > 1 && renaming !== i && (
                  <button type="button" className="lesson-xl__tab-remove" aria-label={`Remove ${s.name}`} onClick={() => removeSheet(i)}><X weight="bold" width={11} height={11} /></button>
                )}
              </span>
            ))}
            {authoring && sheets.length < EXCEL_MAX_SHEETS && (
              <button type="button" className="lesson-xl__tab-add" aria-label="Add sheet" onClick={addSheet}><Plus weight="bold" width={13} height={13} /></button>
            )}
          </div>
          {/* Excel's status bar under the sheet tabs. */}
          <div className="lesson-xl__status">
            <span>{copied ? 'Copied' : 'Ready'}</span>
            <span className="lesson-xl__hint">{authoring ? 'Double-click a tab to rename it' : `${notesOn ? 'Click a number to read its note. ' : ''}Click a cell to see its formula. Select cells and press Ctrl+C or Cmd+C to copy.`}</span>
          </div>
        </div>

        {authoring && !compact && (
          <aside className="lesson-xl__panel" aria-label="Selected cells">
            <p className="lesson-xl__panel-title">Selected <span>{rangeName}</span></p>
            <div>
              <p className="lesson-xl__label">Style</p>
              {styleButtons}
            </div>
            <div>
              <p className="lesson-xl__label">Highlight</p>
              <button type="button" className="lesson-xl__tool lesson-xl__tool--wide" data-on={allHighlighted ? 'true' : 'false'} aria-pressed={allHighlighted} onClick={toggleHighlight}>
                <HighlighterCircle weight="duotone" width={15} height={15} aria-hidden="true" /> {allHighlighted ? 'Remove highlight' : 'Highlight cells'}
              </button>
            </div>
            <div>
              <p className="lesson-xl__label">Numbered frames</p>
              <button type="button" className="lesson-xl__tool lesson-xl__tool--wide" onClick={addFrame} disabled={sheet.frames.length >= 9}>
                <FrameCorners weight="duotone" width={15} height={15} aria-hidden="true" /> Add numbered frame
              </button>
            </div>
            {frameList}
            {sheet.frames.length > 0 && <p className="lesson-xl__note">A frame with no note still shows its number.</p>}
            <p className="lesson-xl__note">Learners can click cells to see formulas and switch sheets. They cannot change anything.</p>
          </aside>
        )}
      </div>
      {compact && authoring && frameList}

      {openNoteFrame && openFrame !== null && cardAt && (
        <div ref={cardRef} className="lesson-xl__note-card" role="dialog" aria-label={`Note ${openNoteFrame.n}`} style={{ ...cardAt, width: NOTE_CARD_WIDTH }}>
          <div className="lesson-xl__note-head">
            <span className="lesson-xl__badge">{openNoteFrame.n}</span>
            <span>{frameRange(openNoteFrame)}, {position + 1} of {noted.length}</span>
            <button type="button" className="lesson-xl__note-close" aria-label="Close note" onClick={() => setNoteIndex(null)}><X weight="bold" width={13} height={13} /></button>
          </div>
          <div className="lesson-xl__note-body" dangerouslySetInnerHTML={{ __html: sanitizeFrameNote(openNoteFrame.note || '') }} />
          <div className="lesson-xl__note-actions">
            {position > 0 && <button type="button" className="lesson-xl__tool" onClick={() => openNote(noted[position - 1])}>Back</button>}
            {position < noted.length - 1
              ? <button type="button" className="lesson-xl__tool lesson-xl__tool--next" onClick={() => openNote(noted[position + 1])}>Next</button>
              : <button type="button" className="lesson-xl__tool lesson-xl__tool--next" onClick={() => setNoteIndex(null)}>Done</button>}
          </div>
        </div>
      )}

      {pasteOpen && (
        <div className="lesson-xl__modal" role="dialog" aria-modal="true" aria-label="Paste from Excel" onMouseDown={(e) => { if (e.target === e.currentTarget) setPasteOpen(false); }}>
          <div className="lesson-xl__modal-card">
            <p className="lesson-xl__modal-title">Paste from Excel</p>
            <p className="lesson-xl__note">Copy the cells in Excel, then paste here. They start at cell {anchor}.</p>
            <textarea autoFocus value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Paste here" aria-label="Cells from Excel" />
            <div className="lesson-xl__modal-actions">
              <button type="button" className="lesson-xl__tool" onClick={() => setPasteOpen(false)}>Cancel</button>
              <button type="button" className="lesson-xl__tool lesson-xl__tool--primary" onClick={applyPaste}>Add to the sheet</button>
            </div>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const ExcelSheet = Node.create({
  name: 'excelSheet',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      title: {
        default: 'Workbook',
        parseHTML: (el) => el.getAttribute('data-title') || 'Workbook',
        renderHTML: (attrs) => ({ 'data-title': attrs.title }),
      },
      sheets: {
        default: [blankSheet('Sheet1')],
        parseHTML: (el) => { try { return normalizeSheets(JSON.parse(el.getAttribute('data-sheets') || '[]')); } catch { return [blankSheet('Sheet1')]; } },
        renderHTML: (attrs) => ({ 'data-sheets': JSON.stringify(attrs.sheets) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-excel-sheet]' }];
  },

  // Legacy fallback for surfaces that only keep sanitized HTML: the workbook as plain text, so
  // its values and formulas still read. The lesson doc keeps the full interactive sheet.
  renderHTML({ node, HTMLAttributes }) {
    const sheets = normalizeSheets(node.attrs.sheets);
    return ['div', mergeAttributes(HTMLAttributes, { 'data-excel-sheet': '' }),
      ['pre', sheetsPlainText((node.attrs.title as string) || 'Workbook', sheets)]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ExcelSheetView);
  },
});

/** Inserted from the lesson insert menu: a starter sheet with a header row. */
export const EXCEL_SHEET_STARTER = {
  type: 'excelSheet',
  attrs: {
    title: 'Workbook',
    sheets: [{ ...blankSheet('Sheet1'), cells: { A1: { v: 'Item', s: 'hd' }, B1: { v: 'Value', s: 'hd' } } }],
  },
};
