import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkReason, parseAnswerNumber, sameAnswer, type AnswerCheckKey } from '@/lib/answer-check';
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

  it('does not mark a result too long to compare in full', async () => {
    // The first 5,000 rows match and the rest do not.
    const long = { correctQuery: 'SELECT range AS n FROM range(6000)', hiddenCases: [] };
    await expect(checkFix({ tables, key: long, query: 'SELECT CASE WHEN range < 5000 THEN range ELSE 0 END FROM range(6000)' })).rejects.toThrow(/too many rows to mark/);
    const short = { correctQuery: 'SELECT range AS n FROM range(5000)', hiddenCases: [] };
    expect((await checkFix({ tables, key: short, query: 'SELECT range FROM range(6000)' })).passed).toBe(false);
  });

  it('does not accept 0 for a total of NULL', async () => {
    const none = { correctQuery: "SELECT SUM(amount) FROM sales WHERE sold_on > '2030-01-01'", hiddenCases: [] };
    expect((await checkFix({ tables, key: none, query: 'SELECT 0', numericTolerance: 1 })).passed).toBe(false);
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

describe('sameAnswer', () => {
  const res = (...rows: unknown[][]) => ({ columns: rows[0].map((_, i) => `c${i}`), rows });

  it('applies the tolerance the same way with and without row order', () => {
    const want = res(['a', 10], ['b', 20]);
    for (const ordered of [true, false]) {
      expect(sameAnswer(res(['a', 10.4], ['b', 19.6]), want, { ordered, numericTolerance: 0.5 })).toBe(true);
      expect(sameAnswer(res(['a', 10.6], ['b', 20]), want, { ordered, numericTolerance: 0.5 })).toBe(false);
      expect(sameAnswer(res(['a', 10.4], ['b', 20]), want, { ordered })).toBe(false);
      expect(sameAnswer(res(['a', 0.1 + 0.2]), res(['a', 0.3]), { ordered })).toBe(true);
    }
    expect(sameAnswer(res(['b', 19.6], ['a', 10.4]), want, { numericTolerance: 0.5 })).toBe(true);
    expect(sameAnswer(res(['b', 19.6], ['a', 10.4]), want, { numericTolerance: 0.5, ordered: true })).toBe(false);
  });

  it('pairs each row once, even when a row is close to several', () => {
    const tol = { numericTolerance: 1 };
    expect(sameAnswer(res([1], [0]), res([1], [2]), tol)).toBe(true);
    expect(sameAnswer(res([2], [1], [0]), res([3], [2], [1]), tol)).toBe(true);
    expect(sameAnswer(res([1], [1]), res([1], [3]), tol)).toBe(false);
  });

  it('keeps NULL apart from zero, empty text and the word null', () => {
    for (const ordered of [true, false]) for (const numericTolerance of [0, 1]) {
      const o = { ordered, numericTolerance };
      for (const other of [0, '', '0', 'null', false]) {
        expect(sameAnswer(res([null]), res([other]), o)).toBe(false);
        expect(sameAnswer(res([other]), res([null]), o)).toBe(false);
      }
      expect(sameAnswer(res([null]), res([null]), o)).toBe(true);
      expect(sameAnswer(res(['']), res([0]), o)).toBe(false);
    }
  });

  it('keeps NULL, NaN and Infinity apart, and from ordinary numbers', () => {
    const values = [null, NaN, Infinity, -Infinity, 5];
    for (const ordered of [true, false]) for (const numericTolerance of [0, 1]) {
      for (const a of values) for (const b of values) {
        expect([a, b, sameAnswer(res([a]), res([b]), { ordered, numericTolerance })]).toEqual([a, b, Object.is(a, b)]);
      }
    }
  });

  it('never passes part of a result', () => {
    const cut = { ...res([1], [2]), totalRows: 9, capped: true };
    expect(sameAnswer(cut, cut)).toBe(false);
    expect(sameAnswer(res([1], [2]), cut)).toBe(false);
    expect(sameAnswer(cut, res([1], [2]))).toBe(false);
  });
});

describe('step 2', () => {
  it('reads amounts as people type them', () => {
    expect(['8500', '8,500', 'GHS 8,500', 'ghc8500', '20%', ' 20 ', '-20', '2.5'].map(parseAnswerNumber)).toEqual([8500, 8500, 8500, 8500, 20, 20, -20, 2.5]);
    expect(['', 'abc', '20 or 30', '1-2', '--5', null].map(parseAnswerNumber)).toEqual([null, null, null, null, null, null]);
  });

  it('rejects symbols and separators in the wrong place', () => {
    for (const bad of ['2%0', '%20', '8,5,00', '85,00', '8,,500', 'G8500', '8GHS500', '$%20', '+-2', '1.2.3', '20%%', '1e3', '2 0']) {
      expect([bad, parseAnswerNumber(bad)]).toEqual([bad, null]);
    }
    expect(['8 500', '1,234,567.5', '-GHS 8,500', 'GHS -8500', '8500 GHS', '\u20b5500'].map(parseAnswerNumber)).toEqual([8500, 1234567.5, -8500, -8500, 8500, 500]);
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
