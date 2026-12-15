// Server side of "Check the AI" exercises: marks a student's fix and versions an exercise.

import { createHash } from 'crypto';
import { sameAnswer, type AnswerCheckKey } from '@/lib/answer-check';
import type { SQLTableConfig } from '@/lib/sql-engine';
import { runInSandbox } from '@/lib/sql-sandbox';

export interface FixCheck {
  passed: boolean;
  /** On the tables the student can see. `error` is the database's own message. */
  shop: { passed: boolean; error?: string };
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
    return !!actual.result && sameAnswer(actual.result, expected.result, { ordered, numericTolerance });
  });

  if (!passes[0]) return { passed: false, shop: { passed: false, error: runs[0][1].error } };
  const failures = key.hiddenCases.filter((_, i) => !passes[i + 1]).map(c => c.message);
  return { passed: !failures.length, shop: { passed: true }, hidden: { passed: !failures.length, failures } };
}

/**
 * Changes when anything that affects marking changes, and not when wording does. Proofs carry it,
 * so a pass earned before such a change is not accepted after it.
 */
export function answerCheckVersion(
  exercise: { tables: SQLTableConfig[]; aiQuery: string; ordered?: boolean; numericTolerance?: number },
  key: AnswerCheckKey,
): string {
  const marking = [
    exercise.tables.map(t => [t.tableName, t.fileUrl ?? '', t.csvUrl ?? '', t.seedSql ?? '']),
    exercise.aiQuery, !!exercise.ordered, exercise.numericTolerance ?? 0,
    key.aiIsRight, key.reasons, key.rightReason, key.number, key.numberTolerance ?? 0,
    key.correctQuery ?? '', key.hiddenCases.map(c => c.seedSql),
  ];
  return createHash('sha256').update(JSON.stringify(marking)).digest('hex').slice(0, 16);
}
