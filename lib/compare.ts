// Compare questions: learners pick the better of 2-4 cards that show the same kind of thing
// (code, Excel sheets, Claude chats, charts, images or writing). Pure rules shared by the course editor,
// the course player and the publish checks. The cards' view is components/CompareQuestion.tsx.

import type { CompareCard, CompareKind, CourseQuestion, PlaygroundData } from '@/lib/course-schema';
import { blankSheet } from '@/lib/excel-sheet';

export const MAX_COMPARE_CARDS = 4;

export const COMPARE_KINDS: CompareKind[] = ['code', 'excel', 'claude', 'chart', 'image', 'text'];

export const COMPARE_KIND_LABEL: Record<CompareKind, string> = {
  code: 'Code', excel: 'Excel sheet', claude: 'Claude', chart: 'Chart', image: 'Image', text: 'Text',
};

/** Claude's brand clay, used for the Claude logo. */
export const CLAUDE_CLAY = '#D97757';

/** Excel and Claude cards take their tool's colour on the title bar; code, image and text cards
 *  share a neutral bar. */
export function compareBar(kind: CompareKind, dark: boolean): { bg: string; ink: string; dot: string; line: boolean } {
  if (kind === 'excel') return { bg: '#217346', ink: '#ffffff', dot: 'rgba(255,255,255,0.55)', line: false };  // Excel green
  if (kind === 'claude') {
    return dark
      ? { bg: '#262624', ink: '#FAF9F5', dot: 'rgba(250,249,245,0.3)', line: true }
      : { bg: '#FAF9F5', ink: '#141413', dot: 'rgba(20,20,19,0.22)', line: true };
  }
  return dark
    ? { bg: '#1b1b1f', ink: '#f8fafc', dot: '#33353f', line: true }
    : { bg: '#f8fafc', ink: '#111111', dot: '#d9dde3', line: true };
}

/** What a card is called: "Query 2", "Sheet 1", "Prompt 1" ... */
export function compareCardName(kind: CompareKind, index: number, codeLanguage?: string): string {
  const noun = kind === 'code' ? ((codeLanguage || 'sql') === 'sql' ? 'Query' : 'Code')
    : kind === 'excel' ? 'Sheet'
    : kind === 'claude' ? 'Prompt'
    : kind === 'chart' ? 'Chart'
    : kind === 'image' ? 'Image'
    : 'Option';
  return `${noun} ${index + 1}`;
}

export function newCompareCard(kind: CompareKind): CompareCard {
  const id = Math.random().toString(36).slice(2, 10);
  if (kind === 'excel') return { id, sheets: [blankSheet('Sheet1')] };
  if (kind === 'chart') return { id, chart: { type: 'column' } };
  return { id };
}

/** A card has what learners need to judge it. */
export function compareCardFilled(kind: CompareKind, card: CompareCard): boolean {
  if (kind === 'code') return !!card.code?.trim();
  if (kind === 'excel') return (card.sheets ?? []).some(s => Object.values(s.cells ?? {}).some(c => String(c?.v ?? '').trim()));
  if (kind === 'claude') return !!card.prompt?.trim() && !!card.reply?.trim();
  if (kind === 'chart') return !!card.chart?.type;
  if (kind === 'image') return !!card.imageUrl?.trim();
  return !!card.text?.trim();
}

/** A card id written out for learners, e.g. "Query 2", in answer reviews. */
export function compareAnswerName(q: { compareKind?: CompareKind; compareCards?: CompareCard[]; codeLanguage?: string }, cardId: string): string {
  const i = (q.compareCards ?? []).findIndex(c => c.id === cardId);
  return i >= 0 ? compareCardName(q.compareKind ?? 'code', i, q.codeLanguage) : cardId;
}

/** The tables a compare question's SQL cards run on: its own, plus a certification's shared tables
 *  and setup SQL unless the author turned them off (the same merge as the certification playground). */
export function compareTables(q: CourseQuestion, shared?: PlaygroundData): NonNullable<CourseQuestion['sqlTables']> {
  const own = q.sqlTables ?? [];
  if (!shared || q.compareSharedData === false) return own;
  return [
    ...(shared.sqlTables ?? []),
    ...own,
    ...(shared.setupSql?.trim() ? [{ tableName: 'setup', seedSql: shared.setupSql }] : []),
  ];
}

/** A new compare question: two SQL query cards, the first marked right until the author picks. */
export function newCompareQuestion(): Partial<CourseQuestion> {
  const cards = [newCompareCard('code'), newCompareCard('code')];
  return { options: [], correctAnswer: cards[0].id, compareKind: 'code', codeLanguage: 'sql', compareCards: cards, sqlTables: [] };
}
