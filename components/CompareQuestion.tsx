'use client';

// The cards of a compare question, as learners see them: 2-4 cards side by side, each with its
// tool's colour on the title bar (Excel green, Claude ivory with its logo; code cards are neutral). Picking a
// card outlines it in the accent; once checked, the right card gets a green outline and a wrong
// pick a red one. The outline is the only signal: no text says right or wrong.
//
// SQL cards run on the question's tables in the browser (lib/use-compare-sql). Excel cards use
// the Excel sheet lesson block through LessonRenderer, so learners can click cells and read
// formulas exactly as in a lesson. Chart cards draw the question's data (or each card's own copy)
// and share one hover, so a region lights up in every chart at once. Rules and colours:
// lib/compare.ts and lib/chart.ts.

import { useMemo, useState } from 'react';
import { Database } from '@phosphor-icons/react';
import type { CompareCard, CompareKind, CourseQuestion } from '@/lib/course-schema';
import type { LessonDoc } from '@/lib/lesson-doc';
import { CLAUDE_CLAY, compareBar, compareCardName } from '@/lib/compare';
import { useCompareSql, type CompareSqlResult } from '@/lib/use-compare-sql';
import { LessonRenderer } from '@/components/lesson/LessonRenderer';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';
import { Chart, ChartTable } from '@/components/Chart';
import { chartRows } from '@/lib/chart';

const CLAUDE_PATH = 'm4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z';

/** The Claude mark, in Claude's clay unless a colour is given. */
export function ClaudeLogo({ size = 18, color = CLAUDE_CLAY }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ color, flexShrink: 0 }}>
      <path d={CLAUDE_PATH} fill="currentColor" />
    </svg>
  );
}

/** The window title bar every card shares: dots, the card's name, and its tool colour. */
export function CompareBar({ kind, dark, name, children }: { kind: CompareKind; dark: boolean; name: string; children?: React.ReactNode }) {
  const bar = compareBar(kind, dark);
  return (
    <span className="flex w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-semibold"
      style={{ background: bar.bg, color: bar.ink, borderBottom: bar.line ? `1px solid ${dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'}` : 'none' }}>
      <span className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2].map(i => <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ background: bar.dot }} />)}
      </span>
      {kind === 'claude' && <ClaudeLogo />}
      <span className="flex-1 truncate">{name}</span>
      {children}
    </span>
  );
}

/** A SQL result as a compact table. Rows in `flagged` get a soft yellow tint. */
export function CompareResultTable({ out, loading, dark, flagged }: { out?: CompareSqlResult; loading?: boolean; dark: boolean; flagged?: Set<number> }) {
  const muted = dark ? '#94A3B8' : '#767676';
  const line = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  return (
    <div style={{ borderTop: `1px solid ${line}` }}>
      <div className="flex items-center gap-2 px-4 pt-2.5 pb-1.5 text-[12px] font-semibold" style={{ color: muted }}>
        <Database weight="duotone" className="h-3.5 w-3.5" /> Result
      </div>
      {loading && !out ? (
        <p className="px-4 pb-3 text-[13px]" style={{ color: muted }}>Running the query on the tables</p>
      ) : out?.error ? (
        <p className="px-4 pb-3 text-[13px]" style={{ color: dark ? '#f87171' : '#dc2626' }}>{out.error}</p>
      ) : out?.result ? (
        <div className="max-h-72 overflow-auto px-2 pb-3">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>{out.result.columns.map((c, ci) => (
                <th key={c} className="px-2 py-2 text-[12px] font-semibold" style={{ color: muted, borderBottom: `1px solid ${line}`, fontFamily: 'JetBrains Mono, ui-monospace, monospace', textAlign: typeof out.result?.rows[0]?.[ci] === 'number' ? 'right' : 'left' }}>{c}</th>
              ))}</tr>
            </thead>
            <tbody>
              {out.result.rows.map((row, r) => (
                <tr key={r} style={{ background: flagged?.has(r) ? (dark ? 'rgba(245,158,11,0.16)' : '#fff4dc') : 'transparent' }}>
                  {row.map((cell, c) => (
                    <td key={c} className="px-2 py-2 whitespace-nowrap tabular-nums" style={{ color: dark ? '#ACB8C5' : '#333', borderBottom: `1px solid ${line}`, textAlign: typeof cell === 'number' ? 'right' : 'left' }}>
                      {cell == null ? 'NULL' : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

// The card's own bar names the sheet, so the block's title bar goes; and the grid fits the card
// (cells cut off with an ellipsis) instead of its 480px minimum. !important: the block's rules
// have the same specificity and load later.
export const COMPARE_SHEET_CSS = '.compare-xl .lesson-xl-block{margin:0!important}'
  + '.compare-xl .lesson-xl{border-radius:0!important}'
  + '.compare-xl .lesson-xl__win{display:none!important}'
  + '.compare-xl .lesson-xl__grid{min-width:0!important}'
  + '.compare-xl .lesson-xl__status{overflow:hidden;white-space:nowrap}';

/** The workbook of an Excel card, drawn by the Excel sheet lesson block without its own title bar. */
export function CompareSheet({ card, dark, accent }: { card: CompareCard; dark: boolean; accent: string }) {
  const doc = useMemo<LessonDoc>(() => ({
    type: 'doc', content: [{ type: 'excelSheet', attrs: { title: 'Workbook', sheets: card.sheets ?? [] } }],
  } as LessonDoc), [card.sheets]);
  return (
    <div className="compare-xl">
      <style>{COMPARE_SHEET_CSS}</style>
      <LessonRenderer doc={doc} isDark={dark} accentColor={accent} />
    </div>
  );
}

export function ClaudeChat({ card, dark }: { card: CompareCard; dark: boolean }) {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="self-end max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-md px-3.5 py-2.5 text-[14px] leading-relaxed"
        style={{ background: dark ? '#2a2b34' : '#EEF1F5', color: dark ? '#f8fafc' : '#111' }}>
        {card.prompt}
      </div>
      <div className="flex items-start gap-2.5">
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg" style={{ background: dark ? '#2a2b34' : '#FBEFE9' }}>
          <ClaudeLogo size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[12px] font-semibold" style={{ color: dark ? '#94A3B8' : '#767676' }}>Claude</p>
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed" style={{ color: dark ? '#ACB8C5' : '#222' }}>{card.reply}</p>
        </div>
      </div>
    </div>
  );
}

interface CompareQuestionProps {
  q: CourseQuestion;
  isDark: boolean;
  accent: string;
  rightInk: string;
  wrongInk: string;
  /** The picked card's id. */
  selected: string | null;
  onSelect: (id: string) => void;
  /** True once the answer is checked: the outlines turn green and red, and picking stops. */
  checked: boolean;
  /** The tables SQL cards run on, when not just the question's own (certification shared data). */
  tables?: CourseQuestion['sqlTables'];
}

export function CompareQuestion({ q, isDark, accent, rightInk, wrongInk, selected, onSelect, checked, tables }: CompareQuestionProps) {
  const kind: CompareKind = q.compareKind ?? 'code';
  const cards = useMemo(() => q.compareCards ?? [], [q.compareCards]);
  const isSql = kind === 'code' && (q.codeLanguage || 'sql') === 'sql';
  const codes = useMemo(() => cards.map(c => c.code ?? ''), [cards]);
  const sql = useCompareSql(tables ?? q.sqlTables, codes, isSql);
  const [hover, setHover] = useState<string | null>(null);

  // Once checked, tint the rows of each wrong card that the right card's result does not have.
  const flags = useMemo(() => {
    const right = cards.findIndex(c => c.id === q.correctAnswer);
    const rightRows = new Set((sql.results[right]?.result?.rows ?? []).map(r => JSON.stringify(r)));
    return cards.map((c, i) => {
      if (!checked || i === right) return undefined;
      const rows = sql.results[i]?.result?.rows ?? [];
      return new Set(rows.flatMap((r, ri) => (rightRows.has(JSON.stringify(r)) ? [] : [ri])));
    });
  }, [cards, checked, q.correctAnswer, sql.results]);

  const idle = `0 0 0 1px ${isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)'}`;
  const cardBg = isDark ? '#1E1F26' : '#ffffff';

  return (
    <div className="space-y-4">
      {q.compareIntro && <p className="-mt-3 text-[15px] leading-relaxed sm:-mt-5" style={{ color: isDark ? '#A8B5C2' : '#555555' }}>{q.compareIntro}</p>}
      {kind === 'chart' && q.compareChartOwnData && (
        <ChartTable rows={q.compareChartData ?? []} series={q.chartSeries} unit={q.compareChartUnit} dark={isDark} hover={hover} onHover={setHover} />
      )}
      <div className={`grid grid-cols-1 gap-4 ${cards.length > 1 ? 'md:grid-cols-2' : ''} ${kind === 'chart' && cards.length === 3 ? 'lg:grid-cols-3' : ''}`}>
        {cards.map((card, i) => {
          const picked = selected === card.id;
          const isRight = card.id === q.correctAnswer;
          const ring = checked && isRight ? `0 0 0 3px ${rightInk}`
            : checked && picked ? `0 0 0 3px ${wrongInk}`
            : picked ? `0 0 0 2px ${accent}` : idle;
          const bar = compareBar(kind, isDark);
          const name = compareCardName(kind, i, q.codeLanguage);
          return (
            <div key={card.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl transition-shadow" style={{ background: cardBg, boxShadow: ring }}>
              <button type="button" disabled={checked} onClick={() => onSelect(card.id)} aria-pressed={picked}
                aria-label={`Choose ${name}`} className="block w-full disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset">
                <CompareBar kind={kind} dark={isDark} name={name}>
                  <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full" style={{ border: `2px solid ${picked ? bar.ink : bar.dot}` }}>
                    {picked && <span className="h-2.5 w-2.5 rounded-full" style={{ background: bar.ink }} />}
                  </span>
                </CompareBar>
              </button>
              {kind === 'code' && (
                <>
                  <div className="overflow-hidden text-[13px]">
                    <CodeMirrorEditor value={card.code ?? ''} language={q.codeLanguage || 'sql'} dark={isDark} readOnly />
                  </div>
                  {isSql && <CompareResultTable out={sql.results[i] ?? (sql.loadError ? { error: sql.loadError } : undefined)} loading={sql.loading} dark={isDark} flagged={flags[i]} />}
                </>
              )}
              {kind === 'excel' && <CompareSheet card={card} dark={isDark} accent={accent} />}
              {kind === 'claude' && <ClaudeChat card={card} dark={isDark} />}
              {kind === 'chart' && card.chart && (
                <div className="px-4 pb-3 pt-6 sm:px-5">
                  <Chart chart={card.chart} rows={chartRows(q, card.chart)} series={q.chartSeries} unit={q.compareChartUnit} dark={isDark}
                    surface={cardBg} hover={hover} onHover={setHover} />
                </div>
              )}
              {kind === 'image' && card.imageUrl && (
                <img src={card.imageUrl} alt={card.imageAlt || name} className="block h-auto w-full" />
              )}
              {kind === 'text' && (
                <p className="whitespace-pre-wrap p-4 text-[15px] leading-relaxed sm:p-5" style={{ color: isDark ? '#ACB8C5' : '#333' }}>{card.text}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
