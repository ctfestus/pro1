'use client';

// The cards of a compare question, as learners see them: 2-4 cards side by side, each with its
// tool's colour on the header (Excel green, Claude ivory with its logo; the others are neutral).
// Clicking a card outlines it in blue; once checked, the right card gets a green outline and a wrong
// pick a red one. The outline is the only signal: no visible text says right or wrong.
//
// SQL cards run on the question's tables in the browser (lib/use-compare-sql). Excel cards use
// the Excel sheet lesson block through LessonRenderer, so learners can click cells and read
// formulas exactly as in a lesson. Chart cards are drawn by components/ChartQuestions.tsx.
// Rules and colours: lib/compare.ts. Card parts: components/CompareParts.tsx.

import { useMemo } from 'react';
import { Database } from '@phosphor-icons/react';
import type { CompareCard, CompareKind, CourseQuestion } from '@/lib/course-schema';
import type { LessonDoc } from '@/lib/lesson-doc';
import { compareCardName } from '@/lib/compare';
import { useCompareSql, type CompareSqlResult } from '@/lib/use-compare-sql';
import { LessonRenderer } from '@/components/lesson/LessonRenderer';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';
import { ChartCompareCards } from '@/components/ChartQuestions';
import { ClaudeLogo, PickCard } from '@/components/CompareParts';

/** A SQL result as a compact table. Rows in `flagged` get a soft yellow tint. */
export function CompareResultTable({ out, flagged }: { out?: CompareSqlResult; flagged?: Set<number> }) {
  // Sums arrive as text ('1250'), so a column of number-like values counts as numbers too.
  const rows = out?.result?.rows ?? [];
  const isNum = (c: number) => rows.some(r => r[c] != null) && rows.every(r => r[c] == null || /^-?\d+(\.\d+)?$/.test(String(r[c])));
  return (
    <div className="cq-res">
      <div className="cq-res-h"><Database size={14} weight="duotone" aria-hidden="true" /> Result</div>
      {!out ? <p>Running the query on the tables</p>
        : out.error ? <p data-error>{out.error}</p>
        : out.result ? (
          <div>
            <table>
              <thead><tr>{out.result.columns.map((c, i) => <th key={c} data-num={isNum(i)}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((row, r) => (
                  <tr key={r} data-flag={flagged?.has(r)}>{row.map((cell, c) => <td key={c} data-num={isNum(c)}>{cell == null ? 'NULL' : String(cell)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p>Write a query to see its result.</p>}
    </div>
  );
}

/** The workbook of an Excel card, drawn by the Excel sheet lesson block without its own title bar.
 *  Clicks stay in the sheet: reading a formula is not picking the card. */
function CompareSheet({ card, dark, accent }: { card: CompareCard; dark: boolean; accent: string }) {
  const doc = useMemo<LessonDoc>(() => ({
    type: 'doc', content: [{ type: 'excelSheet', attrs: { title: 'Workbook', sheets: card.sheets ?? [] } }],
  } as LessonDoc), [card.sheets]);
  return (
    <div className="compare-xl cq-sheet" onClick={e => e.stopPropagation()}>
      <LessonRenderer doc={doc} isDark={dark} accentColor={accent} />
    </div>
  );
}

function ClaudeChat({ card }: { card: CompareCard }) {
  return (
    <div className="cq-chat">
      <div className="cq-ask">{card.prompt}</div>
      <div className="cq-ans">
        <span><ClaudeLogo /></span>
        <div><span className="cq-sm">Claude</span><p>{card.reply}</p></div>
      </div>
    </div>
  );
}

interface CompareQuestionProps {
  q: CourseQuestion;
  isDark: boolean;
  /** The course's colour, used inside Excel sheets. */
  accent: string;
  /** The picked card's id. */
  selected: string | null;
  onSelect: (id: string) => void;
  /** True once the answer is checked: the outlines turn green and red, and picking stops. */
  checked: boolean;
  /** The tables SQL cards run on, when not just the question's own (certification shared data). */
  tables?: CourseQuestion['sqlTables'];
}

export function CompareQuestion({ q, isDark, accent, selected, onSelect, checked, tables }: CompareQuestionProps) {
  const kind: CompareKind = q.compareKind ?? 'code';
  const cards = useMemo(() => q.compareCards ?? [], [q.compareCards]);
  const isSql = kind === 'code' && (q.codeLanguage || 'sql') === 'sql';
  const codes = useMemo(() => cards.map(c => c.code ?? ''), [cards]);
  const sql = useCompareSql(tables ?? q.sqlTables, codes, isSql);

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

  return (
    <div className={`cq space-y-4 ${isDark ? 'cq-dark' : ''}`}>
      {q.compareIntro && <p className="-mt-3 text-[15px] leading-relaxed sm:-mt-5" style={{ color: isDark ? '#A8B5C2' : '#555555' }}>{q.compareIntro}</p>}
      {kind === 'chart' ? <ChartCompareCards q={q} isDark={isDark} selected={selected} onSelect={onSelect} checked={checked} /> : (
        <div className="cq-cards cq-pickers">
          {cards.map((card, i) => {
            const name = compareCardName(kind, i, q.codeLanguage);
            return (
              <PickCard key={card.id} kind={kind} dark={isDark} name={name} picked={selected === card.id} right={card.id === q.correctAnswer}
                checked={checked} onPick={() => onSelect(card.id)}>
                {kind === 'code' && (
                  <>
                    <div className="cq-code">
                      <CodeMirrorEditor value={card.code ?? ''} language={q.codeLanguage || 'sql'} dark={isDark} readOnly />
                    </div>
                    {isSql && <CompareResultTable out={sql.results[i] ?? (sql.loadError ? { error: sql.loadError } : undefined)} flagged={flags[i]} />}
                  </>
                )}
                {kind === 'excel' && <CompareSheet card={card} dark={isDark} accent={accent} />}
                {kind === 'claude' && <ClaudeChat card={card} />}
                {kind === 'image' && card.imageUrl && <img src={card.imageUrl} alt={card.imageAlt || name} className="cq-img" />}
                {kind === 'text' && <p className="cq-read">{card.text}</p>}
              </PickCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
