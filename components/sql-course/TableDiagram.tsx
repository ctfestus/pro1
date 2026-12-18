'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Key, LinkSimple, Table } from '@phosphor-icons/react';
import type { SQLRuntime } from '@/lib/sql-engine';
import type { TableLink } from '@/lib/sql-relationships';
import { HEAD, ROW, layout, route } from '@/lib/sql-diagram-layout';

type RuntimeTable = SQLRuntime['tables'][number];

export default function TableDiagram({ tables, links, isDark, accentColor, focus = null, hint = true }: {
  tables: RuntimeTable[];
  links: TableLink[];
  isDark: boolean;
  accentColor: string;
  /** A relationship to light up from outside, such as the course editor's list. */
  focus?: number | null;
  /** The line telling learners how to use the diagram. */
  hint?: boolean;
}) {
  const [hoverTable, setHoverTable] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [hoverLink, setHoverLink] = useState<number | null>(null);
  const [hoverColumn, setHoverColumn] = useState<string | null>(null);

  const { cards, width, height } = useMemo(() => layout(tables, links), [tables, links]);
  const { lines, extraWidth, extraHeight } = useMemo(() => route(links, cards), [links, cards]);
  const fullWidth = width + extraWidth;
  const fullHeight = height + extraHeight;

  // Shrink the drawing to fit the space it has, so the whole diagram shows in the results pane.
  // Never below half size, where the column names stop being readable: past that it scrolls.
  // It sits at the top left, where learners look first, not centred in a tall pane.
  // In a short pane the hint and legend would leave the drawing no room, so they show only
  // when there is space for them; the expanded view always has it.
  const rootRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [roomy, setRoomy] = useState(true);
  useEffect(() => {
    const root = rootRef.current;
    const el = areaRef.current;
    if (!root || !el) return;
    const observer = new ResizeObserver(() => {
      setRoomy(root.clientHeight >= 320);
      setArea({ w: el.clientWidth, h: el.clientHeight });
    });
    observer.observe(root);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const scale = area ? Math.max(0.5, Math.min(1, area.w / fullWidth, area.h / fullHeight)) : 1;

  const text = isDark ? '#ACB8C5' : '#111111';
  const muted = isDark ? '#A8B5C2' : '#555555';
  const typeColor = isDark ? '#8592A0' : '#6b7280';
  const card = isDark ? '#17181E' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.12)';
  const head = isDark ? '#23242C' : '#F2F5FA';
  const line = isDark ? '#5b6573' : '#94a3b8';
  const faint = isDark ? '#30333d' : '#d5dbe3';
  const keyColor = isDark ? '#F59E0B' : '#B45309';

  const table = hoverTable ?? pinned;
  const touches = (l: TableLink, t: string, c: string) => (l.many.table === t && l.many.column === c) || (l.one.table === t && l.one.column === c);
  const traced = hoverLink ?? focus;
  const active = new Set(links.flatMap((l, i) => {
    if (traced != null) return i === traced ? [i] : [];
    if (hoverColumn) {
      const dot = hoverColumn.indexOf('.');
      return touches(l, hoverColumn.slice(0, dot), hoverColumn.slice(dot + 1)) ? [i] : [];
    }
    return table && (l.many.table === table || l.one.table === table) ? [i] : [];
  }));
  const focused = active.size > 0 || !!table;
  const activeLinks = links.filter((_, i) => active.has(i));
  const isHot = (t: string, c: string) => activeLinks.some(l => touches(l, t, c));
  const involved = (t: string) => t === table || activeLinks.some(l => l.many.table === t || l.one.table === t);
  const isKey = (t: string, c: string) => links.some(l => l.one.table === t && l.one.column === c);

  const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

  return (
    <div ref={rootRef} className="h-full px-4 pt-3 pb-4 flex flex-col gap-3" style={{ color: text }}>
      {((roomy && hint) || !links.length) && (
        <p className="text-[12px] flex-shrink-0" style={{ color: muted }}>
          {links.length
            ? 'Lines join the columns you match in ON. Hover a line, a table or a related column to trace it.'
            : 'No relationships were detected automatically.'}
        </p>
      )}
      <ul className="sr-only">
        {links.map((l, i) => (
          <li key={i}>{`${l.many.table}.${l.many.column} points to ${l.one.table}.${l.one.column}`}</li>
        ))}
      </ul>
      <div ref={areaRef} className="flex-1 min-h-0 overflow-auto flex">
      <div className="flex-shrink-0" style={{ width: fullWidth * scale, height: fullHeight * scale }}>
      <div className="relative" style={{ width: fullWidth, height: fullHeight, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <svg aria-hidden="true" width={fullWidth} height={fullHeight} className="absolute inset-0" style={{ overflow: 'visible', pointerEvents: 'none' }}>
          {lines.map(ln => {
            const on = active.has(ln.index);
            const stroke = on ? accentColor : focused ? faint : line;
            return (
              <g key={ln.index}>
                <path d={ln.d} fill="none" stroke={stroke} strokeWidth={on ? 2.5 : 1.5} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={ln.ax} cy={ln.ay} r={ln.dot.a} fill={stroke} />
                <circle cx={ln.bx} cy={ln.by} r={ln.dot.b} fill={stroke} />
                {ln.manyLabel && <text x={ln.manyLabel.x} y={ln.manyLabel.y} textAnchor={ln.manyLabel.anchor} fontSize={12} fontWeight={700} fill={on ? accentColor : muted}>*</text>}
                {ln.oneLabel && <text x={ln.oneLabel.x} y={ln.oneLabel.y} textAnchor={ln.oneLabel.anchor} fontSize={12} fontWeight={700} fill={on ? accentColor : muted}>1</text>}
                <path
                  d={ln.d} fill="none" stroke="transparent" strokeWidth={14} strokeLinejoin="round"
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onMouseEnter={() => setHoverLink(ln.index)}
                  onMouseLeave={() => setHoverLink(null)}
                />
              </g>
            );
          })}
        </svg>
        {[...cards.values()].map(c => {
          const name = c.table.tableName;
          const on = focused && involved(name);
          return (
            <div
              key={name}
              onMouseEnter={() => setHoverTable(name)}
              onMouseLeave={() => setHoverTable(null)}
              className="absolute overflow-hidden"
              style={{
                left: c.x, top: c.y, width: c.w, boxSizing: 'border-box',
                border: `1px solid ${on ? accentColor : border}`, borderRadius: 10, background: card,
                opacity: focused && !involved(name) ? 0.45 : 1, transition: 'opacity 150ms, border-color 150ms',
              }}
            >
              <button
                type="button"
                aria-pressed={pinned === name}
                onClick={() => setPinned(p => (p === name ? null : name))}
                className="w-full flex items-center gap-2 px-3 text-left text-[13px] font-bold"
                style={{ height: HEAD, background: head, color: text }}
              >
                <Table weight="duotone" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: muted }} />
                <span className="truncate">{name}</span>
              </button>
              {c.table.columns.map(col => {
                const hot = isHot(name, col.name);
                const linked = links.some(l => touches(l, name, col.name));
                const key = isKey(name, col.name);
                return (
                  <div
                    key={col.name}
                    onMouseEnter={linked ? () => setHoverColumn(`${name}.${col.name}`) : undefined}
                    onMouseLeave={linked ? () => setHoverColumn(null) : undefined}
                    className="flex items-center gap-1.5 px-3"
                    style={{ height: ROW, background: hot ? `${accentColor}1F` : 'transparent', transition: 'background 150ms' }}
                  >
                    <span className="w-3.5 h-3.5 flex-shrink-0 inline-flex">
                      {key
                        ? <Key weight="duotone" className="w-3.5 h-3.5" style={{ color: keyColor }} aria-label="Key column" />
                        : linked && <LinkSimple weight="duotone" className="w-3.5 h-3.5" style={{ color: muted }} aria-label="Links to another table" />}
                    </span>
                    <span className="flex-1 min-w-0 truncate text-[12px]" style={{ ...mono, color: hot ? accentColor : text, fontWeight: hot ? 600 : 400 }}>{col.name}</span>
                    <span className="text-[11px] flex-shrink-0" style={{ ...mono, color: typeColor }}>{col.type.toLowerCase()}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      </div>
      </div>
      {roomy && links.length > 0 && (
        <div className="flex-shrink-0 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[12px]" style={{ color: muted }}>
          <span className="inline-flex items-center gap-1.5"><Key weight="duotone" className="w-3.5 h-3.5" style={{ color: keyColor }} />Key: every value is different</span>
          <span className="inline-flex items-center gap-1.5"><LinkSimple weight="duotone" className="w-3.5 h-3.5" />Points to a key in another table</span>
          <span><b style={{ color: text }}>1</b> and <b style={{ color: text }}>*</b>: one row on the 1 side can match many rows on the * side</span>
        </div>
      )}
    </div>
  );
}
