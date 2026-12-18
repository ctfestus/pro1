'use client';

// The course editor's table diagram: the relationships learners see, found automatically, with the
// author's corrections. The author adds one that was missed or hides one that is wrong; corrections
// are kept on the course's SQL tables (lib/sql-relationships), so they cover every SQL exercise.

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, Eye, EyeSlash, Plus, TreeStructure, Warning, X } from '@phosphor-icons/react';
import { useTheme } from '@/components/ThemeProvider';
import { LIGHT_C, DARK_C } from '@/lib/theme';
import { initSQLRuntime, type SQLRuntime } from '@/lib/sql-engine';
import { courseSqlTables } from '@/lib/use-sql-runtime';
import type { CourseQuestion } from '@/lib/course-schema';
import TableDiagram from '@/components/sql-course/TableDiagram';
import { layout, route } from '@/lib/sql-diagram-layout';
import {
  applyRelationshipFixes, findTableLinks, matchCount, relationshipFixes, sameLink,
  type RelationshipFix, type TableLink,
} from '@/lib/sql-relationships';

const BLUE = DARK_C.cta;
const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

export default function RelationshipsEditor({ questions, accentColor, onChange, onClose }: {
  questions: CourseQuestion[];
  accentColor: string;
  onChange: (fixes: RelationshipFix[]) => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const C = isDark ? DARK_C : LIGHT_C;
  const fieldBorder = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.16)';
  const rowBg = isDark ? '#23242C' : '#F7F9FC';
  const green = isDark ? '#4ade80' : '#047857';
  const amber = isDark ? '#FBBF24' : '#92400E';

  const [runtime, setRuntime] = useState<SQLRuntime | null>(null);
  const [found, setFound] = useState<TableLink[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [focusRow, setFocusRow] = useState<TableLink | null>(null);
  const [from, setFrom] = useState({ table: '', column: '' });
  const [to, setTo] = useState({ table: '', column: '' });
  const [check, setCheck] = useState<{ key: string; found: number; filled: number; unique: boolean } | null>(null);

  // The tables as they are when the panel opens, loaded the way learners get them.
  const [tables] = useState(() => courseSqlTables(questions));
  useEffect(() => {
    let cancelled = false;
    let loaded: SQLRuntime | null = null;
    initSQLRuntime(tables)
      .then(async rt => {
        loaded = rt;
        if (cancelled) { rt.close(); return; }
        setRuntime(rt);
        const links = await findTableLinks(rt);
        if (!cancelled) setFound(links);
      })
      .catch(err => { console.error('[table-diagram] could not load the course tables', err); if (!cancelled) setFailed(true); });
    return () => { cancelled = true; loaded?.close(); };
  }, [tables]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fixes = useMemo(() => relationshipFixes(questions), [questions]);
  const runtimeTables = useMemo(() => runtime?.tables ?? [], [runtime]);
  const shown = useMemo(() => applyRelationshipFixes(found ?? [], fixes, runtimeTables), [found, fixes, runtimeTables]);

  // The form starts on the first table and the next one, and keeps a choice that is still valid.
  const names = runtimeTables.map(t => t.tableName);
  const columnsOf = (table: string) => runtimeTables.find(t => t.tableName === table)?.columns.map(c => c.name) ?? [];
  const fromTable = names.includes(from.table) ? from.table : names[0] ?? '';
  const fromCol = columnsOf(fromTable).includes(from.column) ? from.column : columnsOf(fromTable)[0] ?? '';
  const toNames = names.filter(n => n !== fromTable);
  const toTable = toNames.includes(to.table) ? to.table : toNames[0] ?? '';
  const toCol = columnsOf(toTable).includes(to.column) ? to.column : columnsOf(toTable)[0] ?? '';
  const draft: TableLink | null = fromCol && toCol ? { many: { table: fromTable, column: fromCol }, one: { table: toTable, column: toCol } } : null;
  const draftKey = draft ? `${fromTable}.${fromCol}>${toTable}.${toCol}` : '';
  const exists = !!draft && shown.some(l => sameLink(l, draft));

  useEffect(() => {
    if (!runtime || !draft || exists) return;
    let cancelled = false;
    matchCount(runtime, draft)
      .then(c => { if (!cancelled) setCheck({ key: draftKey, ...c }); })
      .catch(() => { if (!cancelled) setCheck({ key: draftKey, found: 0, filled: 0, unique: false }); });
    return () => { cancelled = true; };
    // draft is rebuilt every render; its key says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, draftKey, exists]);
  const counted = check?.key === draftKey ? check : null;
  const good = !!counted && counted.unique && counted.filled > 0 && counted.found * 2 >= counted.filled;

  const rows = [
    ...(found ?? []).map(link => ({ link, auto: true, hidden: fixes.some(f => f.hidden && sameLink(f, link)) })),
    ...fixes.filter(f => !f.hidden && !(found ?? []).some(l => sameLink(l, f))).map(link => ({ link, auto: false, hidden: false })),
  ];
  const without = (link: TableLink, hidden: boolean) => fixes.filter(f => !(sameLink(f, link) && !!f.hidden === hidden));
  const add = () => {
    if (!draft || exists || !counted) return;
    // One that was found and hidden comes back by showing it again.
    if (fixes.some(f => f.hidden && sameLink(f, draft))) onChange(without(draft, true));
    else onChange([...fixes, draft]);
  };
  const focus = focusRow ? shown.findIndex(l => sameLink(l, focusRow)) : -1;
  // The diagram's box fits the drawing and its legend, so the legend sits right under the tables.
  const diagramHeight = useMemo(() => {
    if (!runtimeTables.length) return 320;
    const { cards, height } = layout(runtimeTables, shown);
    return Math.min(520, Math.max(320, height + route(shown, cards).extraHeight + 90));
  }, [runtimeTables, shown]);

  const card = 'rounded-[14px] p-5 flex flex-col gap-3';
  const cardStyle = { background: C.card, border: `1px solid ${C.cardBorder}` };
  const select = (label: string, value: string, options: string[], onPick: (v: string) => void) => (
    <label className="flex-1 min-w-0 flex flex-col gap-1.5 text-xs" style={{ color: C.muted }}>
      {label}
      <select
        value={value}
        onChange={e => onPick(e.target.value)}
        className="h-10 rounded-lg px-2.5 text-[13px] outline-none w-full"
        style={{ ...mono, background: C.card, color: C.text, border: `1px solid ${fieldBorder}` }}
      >
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );

  // On the page body, so no transformed parent in the editor can move or clip it.
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="relationships-title"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[1280px] max-h-[92vh] overflow-y-auto rounded-2xl p-6 sm:p-8 flex flex-col gap-6"
        style={{ background: C.page, color: C.text }}
      >
        <div className="flex items-start gap-4">
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <h2 id="relationships-title" className="text-[28px] font-bold leading-tight m-0">Table diagram</h2>
            <p className="text-sm m-0 max-w-[760px]" style={{ color: C.muted }}>
              Relationships are found automatically from column names and data. Add a relationship that was missed, or hide one that is wrong. Learners see the result in the diagram tab of every SQL exercise in this course.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: C.card, color: C.muted }}>
            <X weight="bold" className="w-4 h-4" />
          </button>
        </div>

        {failed ? (
          <p className="text-sm" style={{ color: C.errorText }}>The course tables did not load. Check each table&apos;s file or seed SQL, then open this again.</p>
        ) : !found ? (
          <div className="flex items-center gap-3 text-sm py-16 justify-center" style={{ color: C.muted }}>
            <span className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: `${BLUE} transparent ${BLUE} ${BLUE}` }} />
            Loading the course tables...
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <div className={`${card} flex-1 min-w-0 w-full`} style={cardStyle}>
              <div className="flex items-center gap-2 text-sm font-bold">
                <TreeStructure weight="duotone" className="w-4 h-4" style={{ color: C.muted }} />
                What learners see
              </div>
              <div className="-mx-4 -mb-4" style={{ height: diagramHeight }}>
                <TableDiagram tables={runtimeTables} links={shown} isDark={isDark} accentColor={accentColor} focus={focus >= 0 ? focus : null} hint={false} />
              </div>
            </div>

            <div className="w-full lg:w-[380px] flex-shrink-0 flex flex-col gap-4">
              <div className={card} style={cardStyle}>
                <div className="text-sm font-bold">Relationships</div>
                {rows.length === 0 && <p className="text-xs m-0" style={{ color: C.muted }}>None yet. Add one below.</p>}
                {rows.map(({ link, auto, hidden }) => {
                  const hot = !hidden && !!focusRow && sameLink(focusRow, link);
                  const name = `${link.many.table}.${link.many.column} to ${link.one.table}.${link.one.column}`;
                  return (
                    <div
                      key={`${auto}-${name}`}
                      onMouseEnter={() => setFocusRow(link)}
                      onMouseLeave={() => setFocusRow(null)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-[10px]"
                      style={{ background: hot ? `${accentColor}14` : rowBg, opacity: hidden ? 0.75 : 1 }}
                    >
                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="text-xs truncate" style={{ ...mono, textDecoration: hidden ? 'line-through' : 'none' }}>{`${link.many.table}.${link.many.column}`}</span>
                        <span className="text-xs truncate" style={{ color: C.muted }}>
                          points to <span style={{ ...mono, color: C.text, textDecoration: hidden ? 'line-through' : 'none' }}>{`${link.one.table}.${link.one.column}`}</span>
                        </span>
                        <span className="text-[11px] font-bold" style={{ color: !auto ? green : hidden ? amber : C.muted }}>
                          {!auto ? 'Added by you' : hidden ? 'Hidden from learners' : 'Found automatically'}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`${!auto ? 'Remove' : hidden ? 'Show' : 'Hide'} ${name}`}
                        onClick={() => { setFocusRow(null); onChange(!auto ? without(link, false) : hidden ? without(link, true) : [...fixes, { ...link, hidden: true }]); }}
                        className="h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-bold flex-shrink-0"
                        style={{ background: C.card, color: C.text, border: `1px solid ${fieldBorder}` }}
                      >
                        {!auto ? <X weight="bold" className="w-3.5 h-3.5" style={{ color: C.muted }} />
                          : hidden ? <Eye weight="duotone" className="w-3.5 h-3.5" style={{ color: C.muted }} />
                          : <EyeSlash weight="duotone" className="w-3.5 h-3.5" style={{ color: C.muted }} />}
                        {!auto ? 'Remove' : hidden ? 'Show' : 'Hide'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className={card} style={cardStyle}>
                <div className="text-sm font-bold">Add a relationship</div>
                <div className="text-xs font-bold">From</div>
                <div className="flex gap-2.5">
                  {select('Table', fromTable, names, v => setFrom({ table: v, column: '' }))}
                  {select('Column', fromCol, columnsOf(fromTable), v => setFrom({ table: fromTable, column: v }))}
                </div>
                <div className="text-xs font-bold">Points to</div>
                <div className="flex gap-2.5">
                  {select('Table', toTable, toNames, v => setTo({ table: v, column: '' }))}
                  {select('Column', toCol, columnsOf(toTable), v => setTo({ table: toTable, column: v }))}
                </div>
                {draft && (
                  <div className="flex gap-2 items-start text-xs leading-relaxed" style={{ color: exists || (counted && !good) ? amber : counted ? green : C.muted }}>
                    {exists || (counted && !good)
                      ? <Warning weight="duotone" className="w-4 h-4 flex-shrink-0 mt-px" />
                      : counted && <CheckCircle weight="duotone" className="w-4 h-4 flex-shrink-0 mt-px" />}
                    <span>
                      {exists ? 'This relationship is already in the diagram.'
                        : !counted ? 'Checking the data...'
                        : good ? `${counted.found} of ${counted.filled} ${fromTable}.${fromCol} values are found in ${toTable}.${toCol}.`
                        : !counted.unique ? `${toTable}.${toCol} has repeated values, so it is not a key. Joining on it can return more rows than ${fromTable} has.`
                        : `Only ${counted.found} of ${counted.filled} ${fromTable}.${fromCol} values are found in ${toTable}.${toCol}. Learners may join on it and get almost no rows.`}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={add}
                  disabled={!draft || exists || !counted}
                  className="h-11 rounded-[10px] text-sm font-bold inline-flex items-center justify-center gap-2 text-white disabled:cursor-not-allowed"
                  style={{ background: BLUE, opacity: !draft || exists || !counted ? 0.45 : 1 }}
                >
                  <Plus weight="bold" className="w-4 h-4" />
                  {!counted || good ? 'Add relationship' : 'Add anyway'}
                </button>
                <p className="text-xs leading-relaxed m-0" style={{ color: C.muted }}>
                  Saved with the course. Relationships for tables added later are still found automatically.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
