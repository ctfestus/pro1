// "Check the AI" exercises: the private half of an exercise and the rules that mark it.
// Pure: no database and no SQL engine. Running queries is in lib/answer-check-server.ts.

import type { SQLResult, SQLTableConfig } from '@/lib/sql-engine';

/** What the student reads. Nothing here may say whether the AI is right. */
export interface AnswerCheckStory {
  bossName: string;
  bossRole: string;
  bossMessage: string;
  prompt: string;              // what the student asked Claude
  reply: string;               // what Claude said
  query: string;               // the query Claude wrote
  dataNotes: string[];
  resultFormat: string;        // e.g. "Return one number."
  checkQuery?: string;         // a check the student can run, offered after the last hint
}

/** Everything that would give the exercise away. Stored in course_answer_keys, never in the course. */
export interface AnswerCheckKey {
  aiIsRight: boolean;
  /** Step 2. Sent to the student only after step 1, because the choices reveal the verdict. */
  reasons: string[];
  rightReason: number;         // index into `reasons`
  numberLabel: string;         // e.g. "The total is too high by GHS"
  number: number | null;
  numberTolerance?: number;
  /** Set only when the AI is wrong. */
  correctQuery?: string;
  hiddenCases: AnswerCheckHiddenCase[];
  wrongDecision: string;       // shown when step 1 is wrong
  wrongReason: string;         // shown when step 2's choice is wrong
  rightReasonNote: string;     // shown when step 2 is right
  studentReply: string;
  bossReply: string;
  lesson: string;
  /** The author's own tests: other right ways, and fixes that are right only by luck. */
  testQueries?: AnswerCheckTestQuery[];
}

export interface AnswerCheckTestQuery { query: string; shouldPass: boolean }

export interface AnswerCheckHiddenCase {
  /** Finishes the sentence "It goes wrong when ...". */
  message: string;
  /** Creates and fills every table the exercise uses. */
  seedSql: string;
}

const TYPED_NUMBER = /^([+-]?)\s*(?:(?:gh[sc]|\$|₵)\s*)?([+-]?)\s*(\d{1,3}(?:[, ]\d{3})+(?:\.\d+)?|\d+\.?\d*|\.\d+)\s*(?:%|gh[sc])?$/i;

export const MAX_HIDDEN_CASES = 8;
export const MAX_HIDDEN_CASE_CHARS = 50_000;

/** The parts of an exercise that decide how it is marked, besides its key. */
export interface AnswerCheckExercise {
  tables: SQLTableConfig[];
  aiQuery: string;
  ordered?: boolean;
  numericTolerance?: number;
}

export const answerCheckExercise = (q: any): AnswerCheckExercise => ({
  tables: q?.sqlTables ?? [],
  aiQuery: q?.answerCheck?.query ?? '',
  ordered: !!q?.sqlResultOrdered,
  numericTolerance: Number(q?.sqlNumericTolerance) || 0,
});

export const emptyAnswerCheck = (): AnswerCheckStory => ({
  bossName: '', bossRole: '', bossMessage: '', prompt: '', reply: '', query: '', dataNotes: [], resultFormat: '', checkQuery: '',
});

export const emptyAnswerCheckKey = (): AnswerCheckKey => ({
  aiIsRight: false, reasons: ['', '', '', ''], rightReason: -1, numberLabel: '', number: null, correctQuery: '',
  hiddenCases: [{ message: '', seedSql: '' }, { message: '', seedSql: '' }],
  wrongDecision: '', wrongReason: '', rightReasonNote: '', studentReply: '', bossReply: '', lesson: '', testQueries: [],
});

/**
 * Everything that affects marking, as text, and no wording. When it changes, work done before the
 * change no longer counts.
 */
export function markingText(exercise: AnswerCheckExercise, key: AnswerCheckKey): string {
  return JSON.stringify([
    exercise.tables.map(t => [t.tableName, t.fileUrl ?? '', t.csvUrl ?? '', t.seedSql ?? '']),
    exercise.aiQuery, !!exercise.ordered, exercise.numericTolerance ?? 0,
    key.aiIsRight, key.reasons, key.rightReason, key.number, key.numberTolerance ?? 0,
    key.correctQuery ?? '', key.hiddenCases.map(c => c.seedSql),
  ]);
}

/** What is missing, before any query is run. */
export function answerCheckGaps(q: any): string[] {
  const story: Partial<AnswerCheckStory> = q?.answerCheck ?? {};
  const key = q?.answerCheckKey as AnswerCheckKey | undefined;
  const blank = (v: unknown) => typeof v !== 'string' || !v.trim();
  const out: string[] = [];
  const need = (missing: boolean, what: string) => { if (missing) out.push(what); };
  need(blank(story.bossName) || blank(story.bossMessage), 'needs a boss and their question');
  need(blank(story.prompt) || blank(story.reply), "needs the message to Claude and Claude's reply");
  need(blank(story.query), "needs Claude's query");
  need(!(q?.sqlTables ?? []).some((t: any) => t?.seedSql?.trim() || t?.fileUrl || t?.csvUrl), 'needs at least one table');
  need(blank(story.resultFormat), 'does not say what the result should look like');
  if (!key) return [...out, 'has no saved answer'];
  need(key.reasons.filter(r => !blank(r)).length < 2 || key.reasons.some(blank), 'needs at least two reasons, with none left empty');
  need(blank(key.reasons[key.rightReason]), 'has no right reason chosen');
  need(blank(key.numberLabel) || key.number === null, 'needs the number that proves it');
  need(blank(key.wrongDecision) || blank(key.wrongReason) || blank(key.rightReasonNote), 'needs feedback for each step');
  need(blank(key.studentReply) || blank(key.bossReply) || blank(key.lesson), 'needs both replies and what it teaches');
  if (key.aiIsRight) {
    need(!blank(key.correctQuery), 'says Claude is right but has a correct query');
  } else {
    need(blank(key.correctQuery), 'needs the correct query');
    need(key.hiddenCases.length < 2, 'needs at least two sets of hidden data');
  }
  need(key.hiddenCases.some(c => blank(c.message) || blank(c.seedSql)), 'has hidden data with no message or no data');
  need(key.hiddenCases.length > MAX_HIDDEN_CASES, `has more than ${MAX_HIDDEN_CASES} sets of hidden data`);
  need(key.hiddenCases.some(c => c.seedSql.length > MAX_HIDDEN_CASE_CHARS), 'has a set of hidden data that is too large');
  need((key.testQueries ?? []).some(t => blank(t.query)), 'has an empty test query');
  return out;
}

/** True once the exercise is finished with: passed, or given up for the solution. */
export function answerCheckDone(answer: unknown): boolean {
  try {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    return !!a && (!!a.solutionViewed || (a.passed === true && !!a.proof));
  } catch { return false; }
}

/** Reads a typed amount: "GHS 8,500", "20%", "-20". Null when it is not one well-formed number. */
export function parseAnswerNumber(value: unknown): number | null {
  const m = TYPED_NUMBER.exec(String(value ?? '').trim());
  if (!m || (m[1] && m[2])) return null;
  const n = Number(m[3].replace(/[, ]/g, ''));
  return m[1] === '-' || m[2] === '-' ? -n : n;
}

export function checkReason(
  key: Pick<AnswerCheckKey, 'rightReason' | 'number' | 'numberTolerance'>,
  reason: unknown,
  typed: unknown,
): { reasonRight: boolean; numberRight: boolean } {
  const n = parseAnswerNumber(typed);
  return {
    reasonRight: reason === key.rightReason,
    // The small margin only covers decimals such as 0.1 + 0.2.
    numberRight: n !== null && key.number !== null && Math.abs(n - key.number) <= (key.numberTolerance ?? 0) + 1e-9,
  };
}

/**
 * Same values in the same column positions. Column names are the student's own choice. Stricter than
 * compareResults, which also marks older SQL exercises: NULL only equals NULL, and the tolerance
 * works the same way whether or not row order matters.
 */
export function sameAnswer(
  actual: SQLResult,
  expected: SQLResult,
  options: { ordered?: boolean; numericTolerance?: number } = {},
): boolean {
  // Part of a result cannot show that the whole of it is right.
  if (isPartial(actual) || isPartial(expected)) return false;
  if (actual.columns.length !== expected.columns.length || actual.rows.length !== expected.rows.length) return false;
  const tolerance = options.numericTolerance ?? 0;
  const same = (a: unknown[], b: unknown[]) => a.every((v, i) => sameValue(v, b[i], tolerance));
  if (options.ordered) return actual.rows.every((row, i) => same(row, expected.rows[i]));
  return pairsUp(actual.rows, expected.rows, same);
}

export const isPartial = (r: SQLResult) => !!r.capped || (r.totalRows ?? r.rows.length) !== r.rows.length;

const asNumber = (v: unknown) =>
  typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null;

function sameValue(a: unknown, b: unknown, tolerance: number): boolean {
  if (a == null || b == null) return a == null && b == null;
  // A number can arrive as text from a DECIMAL column. Two texts are compared as text.
  if (typeof a === 'number' || typeof b === 'number') {
    const x = asNumber(a), y = asNumber(b);
    if (x === null || y === null) return false;
    // NaN and Infinity match only themselves: no distance from them means anything.
    if (!Number.isFinite(x) || !Number.isFinite(y)) return Object.is(x, y);
    // The small margin only covers decimals such as 0.1 + 0.2.
    return Math.abs(x - y) <= tolerance + Math.max(1e-9, Math.abs(y) * 1e-12);
  }
  return String(a) === String(b);
}

/**
 * True when every row can be paired with its own equal row. With a tolerance a row can match more
 * than one other, so a pair already made is moved when that frees a row for this one.
 */
function pairsUp(actual: unknown[][], expected: unknown[][], same: (a: unknown[], b: unknown[]) => boolean): boolean {
  const partner = new Array<number>(expected.length).fill(-1); // index into `actual`
  // Identical rows pair first, which is nearly always all of them.
  // Not JSON of the row itself, which writes NaN and Infinity as null.
  const keyOf = (row: unknown[]) => JSON.stringify(row.map(v => [typeof v, String(v)]));
  const identical = new Map<string, number[]>();
  expected.forEach((row, e) => {
    const k = keyOf(row);
    const list = identical.get(k);
    if (list) list.push(e);
    else identical.set(k, [e]);
  });
  const waiting = actual.flatMap((row, a) => {
    const e = identical.get(keyOf(row))?.pop();
    if (e === undefined) return [a];
    partner[e] = a;
    return [];
  });
  return waiting.every(start => {
    const cameFrom = new Map<number, number>(); // expected row -> the actual row that reached it
    const queue = [start];
    for (const a of queue) {
      for (let e = 0; e < expected.length; e++) {
        if (cameFrom.has(e) || !same(actual[a], expected[e])) continue;
        cameFrom.set(e, a);
        if (partner[e] !== -1) { queue.push(partner[e]); continue; }
        // A free row: move each pair along the way back to `start`.
        for (let free = e; ;) {
          const mover = cameFrom.get(free)!;
          const left = partner.indexOf(mover);
          partner[free] = mover;
          if (mover === start) return true;
          free = left;
        }
      }
    }
    return false;
  });
}
