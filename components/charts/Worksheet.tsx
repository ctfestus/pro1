'use client';

// A chart's data as an open worksheet: cells run edge to edge and carry on past the data, and a
// selection can be copied or summed as in Excel. Read-only, unless `edit` lets the learner type,
// paste and clear the numbers under a fixed heading row.

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { LockSimple } from '@phosphor-icons/react';

export interface SheetEdit {
  /** Saves the rows under the heading, as typed. */
  set: (cells: string[][]) => void;
  /** Rows that can be filled in. */
  max: number;
  /** What the status bar says, such as who set the columns. */
  note: string;
  /** A file dropped on the sheet. */
  onFile?: (f: File) => void;
}
const COLS = 14,
  ROWS = 40,
  L = (c: number) => String.fromCharCode(65 + c),
  fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function Worksheet({ rows, onRow, edit }: { rows: (string | number)[][]; onRow: (label: string | null) => void; edit?: SheetEdit }) {
  const [typing, setTyping] = useState<{ r: number; c: number; v: string } | null>(null),
    [bad, setBad] = useState(false),
    [over, setOver] = useState(false),
    before = useRef<string[][] | null>(null),
    wide = rows[0].length,
    can = (r: number, c: number) => !!edit && r > 0 && r <= edit.max && c < wide,
    cells = () => Array.from({ length: edit?.max ?? 0 }, (_, r) => Array.from({ length: wide }, (_, c) => String(rows[r + 1]?.[c] ?? ''))),
    save = (next: string[][]) => {
      before.current = cells();
      edit?.set(next);
    };
  /** Puts values in from a cell on. Chart values are zero or more, so a minus is refused. */
  const fill = (r: number, c: number, block: string[][]) => {
    const next = cells();
    let no = false;
    block.forEach((line, i) =>
      line.forEach((v, j) => {
        if (!can(r + i, c + j)) return;
        if (c + j > 0 && v.trim().startsWith('-')) no = true;
        else next[r + i - 1][c + j] = c + j ? v.replace(/[^0-9.]/g, '') : v.trim();
      }),
    );
    setBad(no);
    save(next);
  };
  const [a, setA] = useState<[number, number]>([0, 0]),
    [b, setB] = useState<[number, number]>([0, 0]),
    drag = useRef(false),
    box = useRef<HTMLDivElement>(null);
  const r0 = Math.min(a[0], b[0]),
    r1 = Math.max(a[0], b[0]),
    c0 = Math.min(a[1], b[1]),
    c1 = Math.max(a[1], b[1]),
    one = r0 === r1 && c0 === c1,
    val = (r: number, c: number) => rows[r]?.[c] ?? '';
  const nums: number[] = [];
  let filled = 0;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const raw = val(r, c),
        v = edit && r && c && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw;
      if (v !== '') filled++;
      if (typeof v === 'number') nums.push(v);
    }
  const go = (r: number, c: number, more = false) => {
    const p: [number, number] = [Math.max(0, Math.min(ROWS - 1, r)), Math.max(0, Math.min(COLS - 1, c))];
    setB(p);
    if (!more) {
      setA(p);
      onRow(p[0] > 0 && rows[p[0]] ? String(rows[p[0]][0]) : null);
    }
  };
  useEffect(() => {
    const up = () => {
      drag.current = false;
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);
  // Keeps the moving end of the selection in view, clear of the fixed headings.
  useEffect(() => {
    const w = box.current,
      e = w?.querySelector<HTMLElement>(`[data-at="${b[0]},${b[1]}"]`);
    if (!w || !e || drag.current) return;
    const top = e.offsetTop - 28,
      left = e.offsetLeft - 44;
    if (top < w.scrollTop) w.scrollTop = top;
    else if (e.offsetTop + e.offsetHeight > w.scrollTop + w.clientHeight) w.scrollTop = e.offsetTop + e.offsetHeight - w.clientHeight;
    if (left < w.scrollLeft) w.scrollLeft = left;
    else if (e.offsetLeft + e.offsetWidth > w.scrollLeft + w.clientWidth) w.scrollLeft = e.offsetLeft + e.offsetWidth - w.clientWidth;
  }, [b]);
  const start = (r: number, c: number, v = String(val(r, c))) => {
    if (can(r, c)) setTyping({ r, c, v });
  };
  const end = (dr: number, dc: number, focus = true) => {
    if (!typing) return;
    if (typing.v !== String(val(typing.r, typing.c))) fill(typing.r, typing.c, [[typing.v]]);
    setTyping(null);
    if (dr || dc) go(typing.r + dr, typing.c + dc);
    if (focus) box.current?.focus();
  };
  const key = (e: React.KeyboardEvent) => {
    if (typing) return;
    if (edit) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (before.current) edit.set(before.current);
        before.current = null;
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        fill(r0, c0, Array.from({ length: r1 - r0 + 1 }, () => Array.from({ length: c1 - c0 + 1 }, () => '')));
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        start(a[0], a[1]);
        return;
      }
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && can(a[0], a[1])) {
        e.preventDefault();
        start(a[0], a[1], e.key);
        return;
      }
      const to = a[1] + (e.shiftKey ? -1 : 1);
      if (e.key === 'Tab' && to >= 0 && to < wide) {
        e.preventDefault();
        go(a[0], to);
        return;
      }
    }
    const m = e.metaKey || e.ctrlKey,
      d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [e.shiftKey ? -1 : 1, 0] } as Record<string, [number, number]>)[e.key];
    if (d) {
      e.preventDefault();
      const from = e.shiftKey && e.key !== 'Enter' ? b : a,
        last = [rows.length - 1, rows[0].length - 1];
      go(
        m && d[0] ? (d[0] > 0 ? last[0] : 0) : from[0] + d[0],
        m && d[1] ? (d[1] > 0 ? last[1] : 0) : from[1] + d[1],
        e.shiftKey && e.key !== 'Enter',
      );
    } else if (m && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setA([0, 0]);
      setB([rows.length - 1, rows[0].length - 1]);
    }
  };
  // A whole table copied from Excel, headings and all, lands under the fixed headings.
  const paste = (text: string, r: number, c: number) => {
    let block = text.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t'));
    if (block.length > 1 && block[0].length > 1 && !block[0].slice(1).some(v => /\d/.test(v))) block = block.slice(1);
    if (block.length) fill(Math.max(1, r), c, block);
  };
  const copy = (e: React.ClipboardEvent) => {
    if (typing) return;
    e.preventDefault();
    e.clipboardData.setData(
      'text/plain',
      Array.from({ length: r1 - r0 + 1 }, (_, i) => Array.from({ length: c1 - c0 + 1 }, (_, j) => val(r0 + i, c0 + j)).join('\t')).join('\n'),
    );
  };
  return (
    <div className="cx-xs">
      <div className="cx-xs-f">
        <span className="cx-xs-n">
          {L(a[1])}
          {a[0] + 1}
        </span>
        <i>fx</i>
        <span className="cx-xs-v">{typing ? typing.v : val(a[0], a[1])}</span>
      </div>
      <div
        className="cx-xs-g"
        ref={box}
        tabIndex={0}
        role="grid"
        aria-label="Data. Use the arrow keys to move."
        aria-readonly={!edit}
        data-over={over}
        onKeyDown={key}
        onCopy={copy}
        onPaste={e => {
          if (!edit || typing) return;
          e.preventDefault();
          paste(e.clipboardData.getData('text/plain'), r0, c0);
        }}
        onDragOver={e => {
          if (!edit?.onFile) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={e => {
          if (!edit?.onFile) return;
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files[0]) edit.onFile(e.dataTransfer.files[0]);
        }}
      >
        <table>
          <thead>
            <tr>
              <th
                className="cx-xs-0"
                aria-label="Select all"
                onClick={() => {
                  setA([0, 0]);
                  setB([ROWS - 1, COLS - 1]);
                  onRow(null);
                }}
              />
              {Array.from({ length: COLS }, (_, c) => (
                <th
                  key={c}
                  data-on={c >= c0 && c <= c1}
                  onClick={() => {
                    setA([0, c]);
                    setB([ROWS - 1, c]);
                    onRow(null);
                  }}
                >
                  {L(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: ROWS }, (_, r) => (
              <tr key={r}>
                <th
                  data-on={r >= r0 && r <= r1}
                  onClick={() => {
                    go(r, 0);
                    setB([r, COLS - 1]);
                  }}
                >
                  {r + 1}
                </th>
                {Array.from({ length: COLS }, (_, c) => {
                  const raw = val(r, c),
                    v = edit && r && c && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw,
                    open = typing?.r === r && typing.c === c,
                    on = r >= r0 && r <= r1 && c >= c0 && c <= c1,
                    edge = on
                      ? [
                          r === r0 && 'inset 0 2px 0 var(--cx-b)',
                          r === r1 && 'inset 0 -2px 0 var(--cx-b)',
                          c === c0 && 'inset 2px 0 0 var(--cx-b)',
                          c === c1 && 'inset -2px 0 0 var(--cx-b)',
                        ]
                          .filter(Boolean)
                          .join(',')
                      : undefined;
                  return (
                    <td
                      key={c}
                      data-at={`${r},${c}`}
                      role="gridcell"
                      aria-selected={on}
                      data-in={on && !(r === a[0] && c === a[1])}
                      data-h={!r && v !== ''}
                      data-r={typeof v === 'number' || (!r && c > 0)}
                      style={{ boxShadow: edge }}
                      onPointerDown={e => {
                        if (e.button || open) return;
                        // A finger has no keyboard to start typing with, so a second tap opens the cell.
                        if (e.pointerType === 'touch' && r === a[0] && c === a[1]) {
                          start(r, c);
                          return;
                        }
                        if (typing) end(0, 0, false);
                        if (e.pointerType === 'mouse') drag.current = true;
                        go(r, c, e.shiftKey);
                      }}
                      onDoubleClick={() => start(r, c)}
                      onPointerEnter={() => {
                        if (drag.current) setB([r, c]);
                      }}
                    >
                      {open ? (
                        <input
                          autoFocus
                          aria-label={`${L(c)}${r + 1}`}
                          inputMode={c ? 'decimal' : undefined}
                          value={typing.v}
                          onChange={e => setTyping({ r, c, v: e.target.value })}
                          onBlur={() => end(0, 0, false)}
                          onKeyDown={e => {
                            e.stopPropagation();
                            if (e.key === 'Enter') end(e.shiftKey ? -1 : 1, 0);
                            else if (e.key === 'Tab') {
                              e.preventDefault();
                              end(0, e.shiftKey ? -1 : 1);
                            } else if (e.key === 'Escape') {
                              setTyping(null);
                              box.current?.focus();
                            }
                          }}
                        />
                      ) : (
                        v
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cx-xs-s">
        <span>
          {bad ? <span role="alert" className="cx-xs-bad">Use values of zero or more</span> : <><LockSimple size={14} aria-hidden /> <span className="cx-xs-ro">{edit ? edit.note : 'Read only'}</span></>}
        </span>
        <span aria-live="polite">
          {!one && filled > 1 && (
            <>
              {nums.length > 0 && (
                <>
                  Average: <b>{fmt(nums.reduce((x, y) => x + y, 0) / nums.length)}</b>
                </>
              )}{' '}
              Count: <b>{filled}</b>{' '}
              {nums.length > 0 && (
                <>
                  Sum: <b>{fmt(nums.reduce((x, y) => x + y, 0))}</b>
                </>
              )}
            </>
          )}
        </span>
      </div>
    </div>
  );
}
