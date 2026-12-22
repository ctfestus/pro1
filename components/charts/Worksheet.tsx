'use client';

// The question's data as an open, read-only worksheet: cells run edge to edge and carry on past
// the data, and a selection can be copied or summed as in Excel.

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { LockSimple } from '@phosphor-icons/react';
const COLS = 14,
  ROWS = 40,
  L = (c: number) => String.fromCharCode(65 + c),
  fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function Worksheet({ rows, onRow }: { rows: (string | number)[][]; onRow: (label: string | null) => void }) {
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
      const v = val(r, c);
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
  const key = (e: React.KeyboardEvent) => {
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
  const copy = (e: React.ClipboardEvent) => {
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
        <span className="cx-xs-v">{val(a[0], a[1])}</span>
      </div>
      <div
        className="cx-xs-g"
        ref={box}
        tabIndex={0}
        role="grid"
        aria-label="Data. Use the arrow keys to move."
        aria-readonly
        onKeyDown={key}
        onCopy={copy}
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
                  const v = val(r, c),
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
                        if (e.button) return;
                        if (e.pointerType === 'mouse') drag.current = true;
                        go(r, c, e.shiftKey);
                      }}
                      onPointerEnter={() => {
                        if (drag.current) setB([r, c]);
                      }}
                    >
                      {v}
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
          <LockSimple size={14} aria-hidden /> <span className="cx-xs-ro">Read only</span>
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
