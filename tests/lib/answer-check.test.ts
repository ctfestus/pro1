import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkReason, parseAnswerNumber, type AnswerCheckKey } from '@/lib/answer-check';
import { answerCheckVersion, checkFix } from '@/lib/answer-check-server';

// Example data only. Real exercises stay out of the repository, which is public.
const seed = (sales: string, refunds = '') => `CREATE TABLE sales (id INTEGER, sold_on DATE, amount INTEGER);
CREATE TABLE refunds (sale_id INTEGER, amount INTEGER);
INSERT INTO sales VALUES ${sales};${refunds ? `\nINSERT INTO refunds VALUES ${refunds};` : ''}`;

const tables = [{ tableName: 'sales', seedSql: seed("(1, '2026-03-04', 300), (2, '2026-03-20', 200), (3, '2026-04-02', 90)", '(2, 200)') }];
const key = {
  correctQuery: `SELECT SUM(s.amount - COALESCE(r.amount, 0)) AS total FROM sales s LEFT JOIN refunds r ON r.sale_id = s.id
    WHERE s.sold_on >= '2026-03-01' AND s.sold_on < '2026-04-01'`,
  hiddenCases: [
    { message: 'part of a sale is refunded', seedSql: seed("(1, '2026-03-04', 300)", '(1, 100)') },
    { message: 'there are March sales from another year', seedSql: seed("(1, '2025-03-04', 70), (2, '2026-03-09', 50)") },
  ],
};
const fix = (query: string) => checkFix({ tables, key, query });

describe('checkFix', () => {
  it('passes another correct query, whatever the column is called', async () => {
    expect(await fix(`SELECT SUM(amount) - (SELECT COALESCE(SUM(r.amount), 0) FROM refunds r JOIN sales x ON x.id = r.sale_id WHERE x.sold_on BETWEEN '2026-03-01' AND '2026-03-31') AS my_answer
      FROM sales WHERE sold_on BETWEEN '2026-03-01' AND '2026-03-31'`))
      .toEqual({ passed: true, shop: { passed: true }, hidden: { passed: true, failures: [] } });
  });

  it('fails a wrong total on the visible tables and says nothing about hidden data', async () => {
    expect(await fix("SELECT SUM(amount) FROM sales WHERE sold_on >= '2026-03-01' AND sold_on < '2026-04-01'"))
      .toEqual({ passed: false, shop: { passed: false, error: undefined } });
  });

  it('catches a lucky fix and gives the author message for it', async () => {
    const out = await fix(`SELECT SUM(s.amount) FROM sales s LEFT JOIN refunds r ON r.sale_id = s.id
      WHERE r.sale_id IS NULL AND s.sold_on >= '2026-03-01' AND s.sold_on < '2026-04-01'`);
    expect(out).toEqual({ passed: false, shop: { passed: true }, hidden: { passed: false, failures: ['part of a sale is refunded'] } });
  });

  it('catches a filter that forgets the year', async () => {
    const out = await fix('SELECT SUM(s.amount - COALESCE(r.amount, 0)) FROM sales s LEFT JOIN refunds r ON r.sale_id = s.id WHERE month(s.sold_on) = 3');
    expect(out.hidden?.failures).toEqual(['there are March sales from another year']);
  });

  it('catches a typed-in answer', async () => {
    expect((await fix('SELECT 300')).hidden?.failures).toHaveLength(2);
  });

  it('passes on the database message for a query that does not run', async () => {
    expect((await fix('SELECT SUM(amout) FROM sales')).shop.error).toMatch(/amout/);
  });

  it('blames the exercise, not the student, when the correct query is broken', async () => {
    await expect(checkFix({ tables, key: { ...key, correctQuery: 'SELECT nope FROM sales' }, query: 'SELECT 300' })).rejects.toThrow(/correct query fails/);
  });

  describe('a result with a row for each month', () => {
    const byMonth = { correctQuery: 'SELECT month(sold_on) AS month_number, SUM(amount) AS total FROM sales GROUP BY 1 ORDER BY 1', hiddenCases: [] };
    const run = (query: string, ordered = false) => checkFix({ tables, key: byMonth, query, ordered }).then(r => r.passed);
    it('accepts rows in another order, unless order is part of the question', async () => {
      const reversed = 'SELECT month(sold_on), SUM(amount) FROM sales GROUP BY 1 ORDER BY 1 DESC';
      expect(await run(reversed)).toBe(true);
      expect(await run(reversed, true)).toBe(false);
    });
    it('rejects swapped labels, swapped columns and a missing row', async () => {
      expect(await run('SELECT 7 - month(sold_on), SUM(amount) FROM sales GROUP BY 1')).toBe(false);
      expect(await run('SELECT SUM(amount), month(sold_on) FROM sales GROUP BY 2')).toBe(false);
      expect(await run('SELECT month(sold_on), SUM(amount) FROM sales WHERE month(sold_on) = 3 GROUP BY 1')).toBe(false);
    });
  });
});

describe('step 2', () => {
  it('reads amounts as people type them', () => {
    expect(['8500', '8,500', 'GHS 8,500', 'ghc8500', '20%', ' 20 ', '-20', '2.5'].map(parseAnswerNumber)).toEqual([8500, 8500, 8500, 8500, 20, 20, -20, 2.5]);
    expect(['', 'abc', '20 or 30', '1-2', '--5', null].map(parseAnswerNumber)).toEqual([null, null, null, null, null, null]);
  });

  it('checks the choice and the number separately, and keeps the sign', () => {
    const k = { rightReason: 2, number: 20 };
    expect(checkReason(k, 2, '20%')).toEqual({ reasonRight: true, numberRight: true });
    expect(checkReason(k, 2, '-20')).toEqual({ reasonRight: true, numberRight: false });
    expect(checkReason(k, 1, '20')).toEqual({ reasonRight: false, numberRight: true });
    expect(checkReason(k, undefined, '')).toEqual({ reasonRight: false, numberRight: false });
    expect(checkReason({ ...k, numberTolerance: 0.5 }, 2, '20.4').numberRight).toBe(true);
  });
});

describe('answerCheckVersion', () => {
  const full: AnswerCheckKey = {
    ...key, aiIsRight: false, reasons: ['a', 'b'], rightReason: 0, numberLabel: 'Too high by', number: 200,
    wrongDecision: 'd', wrongReason: 'r', rightReasonNote: 'n', studentReply: 's', bossReply: 'b', lesson: 'l',
  };
  const exercise = { tables, aiQuery: 'SELECT SUM(amount) FROM sales' };
  const base = answerCheckVersion(exercise, full);
  it('stays the same when only wording changes', () => {
    expect(answerCheckVersion(exercise, { ...full, lesson: 'x', wrongReason: 'y', bossReply: 'z', numberLabel: 'q', hiddenCases: full.hiddenCases.map(c => ({ ...c, message: 'm' })) })).toBe(base);
  });
  it('changes when marking changes', () => {
    const others = [
      answerCheckVersion(exercise, { ...full, aiIsRight: true }),
      answerCheckVersion(exercise, { ...full, number: 201 }),
      answerCheckVersion(exercise, { ...full, rightReason: 1 }),
      answerCheckVersion(exercise, { ...full, correctQuery: 'SELECT 1' }),
      answerCheckVersion(exercise, { ...full, hiddenCases: full.hiddenCases.slice(1) }),
      answerCheckVersion({ ...exercise, aiQuery: 'SELECT 2' }, full),
      answerCheckVersion({ ...exercise, tables: [{ tableName: 'sales', seedSql: seed("(1, '2026-03-04', 1)") }] }, full),
    ];
    expect(new Set([base, ...others]).size).toBe(others.length + 1);
  });
});

// The harness does not run Postgres, so this pins the table's contract in both places.
describe('course_answer_keys', () => {
  const compact = (path: string) => readFileSync(join(process.cwd(), path), 'utf8').replace(/--[^\n]*/g, '').replace(/\s+/g, ' ');
  const policy = (sql: string) => sql.match(/CREATE POLICY "course_answer_keys: [^;]*;/g);
  const migration = compact('migrations/260_course_answer_keys.sql');
  const schema = compact('festman-fresh-schema.sql');
  it('has row security on and one policy, for the course owner, in both the migration and the schema', () => {
    for (const sql of [migration, schema]) {
      expect(sql).toMatch(/ALTER TABLE public\.course_answer_keys ENABLE ROW LEVEL SECURITY/);
      expect(policy(sql)).toHaveLength(1);
      expect(policy(sql)![0]).toContain('public.is_instructor_or_admin()');
    }
    expect(policy(schema)).toEqual(policy(migration));
  });
});
