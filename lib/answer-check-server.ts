// Server side of "Check the AI" exercises: marks a student's fix and versions an exercise.

import { createHash } from 'crypto';
import {
  answerCheckExercise, answerCheckGaps, isPartial, markingText, sameAnswer, type AnswerCheckExercise, type AnswerCheckKey,
} from '@/lib/answer-check';
import type { SQLTableConfig } from '@/lib/sql-engine';
import { runInSandbox } from '@/lib/sql-sandbox';

export interface FixCheck {
  passed: boolean;
  /** On the tables the student can see. `error` is the database's own message. */
  shop: { passed: boolean; error?: string; wrongShape?: boolean };
  /** Only when the visible tables pass. Holds the author's messages, never the hidden data. */
  hidden?: { passed: boolean; failures: string[] };
}

interface FixArgs {
  tables: SQLTableConfig[];
  key: Pick<AnswerCheckKey, 'correctQuery' | 'hiddenCases'>;
  query: string;
  ordered?: boolean;
  numericTolerance?: number;
}

/**
 * Runs the student's query beside the author's on the visible tables and on every hidden dataset.
 * Throws SandboxTimeoutError for a query that runs too long, and a plain error when the exercise
 * itself is broken, so an author's mistake is never reported as the student's.
 */
export async function checkFix({ tables, key, query, ordered, numericTolerance }: FixArgs): Promise<FixCheck> {
  const { correctQuery } = key;
  if (!correctQuery) throw new Error('This exercise has no correct query.');
  const datasets = [tables, ...key.hiddenCases.map(c => [{ tableName: 'hidden', seedSql: c.seedSql }])];
  const runs = await runInSandbox(datasets.map(t => ({ tables: t, queries: [correctQuery, query] })));

  const passes = runs.map(([expected, actual], i) => {
    if (!expected.result) throw new Error(`The correct query fails on dataset ${i + 1}: ${expected.error}`);
    if (isPartial(expected.result)) throw new Error(`The correct query returns too many rows to mark on dataset ${i + 1}.`);
    return !!actual.result && sameAnswer(actual.result, expected.result, { ordered, numericTolerance });
  });

  if (!passes[0]) {
    const [{ result: want }, { result: got, error }] = runs[0];
    const wrongShape = !!want && !!got && (want.columns.length !== got.columns.length || want.rows.length !== got.rows.length);
    return { passed: false, shop: { passed: false, ...(error ? { error } : {}), ...(wrongShape ? { wrongShape } : {}) } };
  }
  const failures = key.hiddenCases.filter((_, i) => !passes[i + 1]).map(c => c.message);
  return { passed: !failures.length, shop: { passed: true }, hidden: { passed: !failures.length, failures } };
}

/**
 * Changes when anything that affects marking changes, and not when wording does. Proofs carry it,
 * so a pass earned before such a change is not accepted after it.
 */
export function answerCheckVersion(exercise: AnswerCheckExercise, key: AnswerCheckKey): string {
  return createHash('sha256').update(markingText(exercise, key)).digest('hex').slice(0, 16);
}

export interface AnswerCheckReport {
  /** Finish the sentence "This exercise ...". Empty when it is ready to publish. */
  problems: string[];
  datasets: string[];
  rows: { name: string; cells: { passed: boolean; error?: string }[]; asExpected: boolean }[];
}

// Every query on every dataset, which is many more statements than a student's check.
const REPORT_TIMEOUT_MS = 20_000;

/** Runs every query of an exercise on every dataset, the way a student's fix is marked. */
export async function reportAnswerCheck(q: any): Promise<AnswerCheckReport> {
  const problems = answerCheckGaps(q);
  const key = q?.answerCheckKey as AnswerCheckKey | undefined;
  const { tables, aiQuery, ordered, numericTolerance } = answerCheckExercise(q);
  const correct = key?.aiIsRight ? aiQuery : key?.correctQuery;
  if (!key || !correct?.trim() || !aiQuery.trim() || !tables.length) return { problems, datasets: [], rows: [] };

  const cases = key.hiddenCases.filter(c => c.seedSql.trim());
  const queries = [
    { name: "Claude's query", sql: aiQuery, want: key.aiIsRight },
    ...(key.aiIsRight ? [] : [{ name: 'Correct query', sql: correct, want: true }]),
    ...(key.testQueries ?? []).filter(t => t.query.trim()).map((t, i) => ({ name: `Test ${i + 1}`, sql: t.query, want: t.shouldPass })),
  ];
  const runs = await runInSandbox(
    [tables, ...cases.map(c => [{ tableName: 'hidden', seedSql: c.seedSql }])].map(t => ({ tables: t, queries: [correct, ...queries.map(x => x.sql)] })),
    REPORT_TIMEOUT_MS,
  );
  const datasets = ['Student data', ...cases.map((_, i) => `Hidden ${i + 1}`)];
  runs.forEach(([expected], i) => {
    if (expected.result && isPartial(expected.result)) problems.push(`has a correct result that is too long to mark on: ${datasets[i]}`);
  });
  const rows = queries.map((x, n) => {
    const cells = runs.map(([expected, ...rest]) => {
      const { result, error } = rest[n];
      return { passed: !!result && !!expected.result && sameAnswer(result, expected.result, { ordered, numericTolerance }), ...(error ? { error } : {}) };
    });
    const failed = cells.findIndex(c => c.error);
    if (failed >= 0 && (n === 0 || x.sql === correct)) problems.push(`has a problem: ${x.name} does not run on ${datasets[failed]} (${cells[failed].error})`);
    const asExpected = cells.every(c => c.passed) === x.want && (failed < 0 || !x.want);
    if (n === 0 && !key.aiIsRight && cells.every(c => c.passed)) problems.push("says Claude is wrong, but Claude's query passes every check");
    if (x.name.startsWith('Test') && !asExpected) problems.push(`has a test that should ${x.want ? 'pass but fails' : 'fail but passes'}: ${x.name}`);
    return { name: x.name, cells, asExpected };
  });
  return { problems, datasets, rows };
}

/** Why a course cannot be published because of these exercises, or null when it can. */
export async function answerCheckBlock(questions: any[]): Promise<string | null> {
  for (const q of questions.filter(q => q?.type === 'answer_check')) {
    let problem: string | undefined;
    try { [problem] = (await reportAnswerCheck(q)).problems; }
    catch (err) { problem = `could not be checked: ${err instanceof Error ? err.message : String(err)}`; }
    if (problem) return `"${String(q.question || 'Check the AI').slice(0, 80)}" ${problem}.`;
  }
  return null;
}
