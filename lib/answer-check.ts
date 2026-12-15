// "Check the AI" exercises: the private half of an exercise and the rules that mark it.
// Pure: no database and no SQL engine. Running queries is in lib/answer-check-server.ts.

import { compareResults, type SQLResult } from '@/lib/sql-engine';

/** Everything that would give the exercise away. Stored in course_answer_keys, never in the course. */
export interface AnswerCheckKey {
  aiIsRight: boolean;
  /** Step 2. Sent to the student only after step 1, because the choices reveal the verdict. */
  reasons: string[];
  rightReason: number;         // index into `reasons`
  numberLabel: string;         // e.g. "The total is too high by GHS"
  number: number;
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
}

export interface AnswerCheckHiddenCase {
  /** Finishes the sentence "It goes wrong when ...". */
  message: string;
  /** Creates and fills every table the exercise uses. */
  seedSql: string;
}

/** Reads a typed amount: "GHS 8,500", "20%", "-20". Null when it is not one number. */
export function parseAnswerNumber(value: unknown): number | null {
  const text = String(value ?? '').replace(/gh[sc]|[\s,%$\u20b5]/gi, '');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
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
    numberRight: n !== null && Math.abs(n - key.number) <= (key.numberTolerance ?? 0) + 1e-9,
  };
}

/** Same values in the same column positions. Column names are the student's own choice. */
export function sameAnswer(
  actual: SQLResult,
  expected: SQLResult,
  options: { ordered?: boolean; numericTolerance?: number } = {},
): boolean {
  if (actual.columns.length !== expected.columns.length) return false;
  if ((actual.totalRows ?? actual.rows.length) !== (expected.totalRows ?? expected.rows.length)) return false;
  return compareResults({ ...actual, columns: expected.columns }, expected, options).passed;
}
