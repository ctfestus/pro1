// TEMPORARY: proves that lib/sql-sandbox runs on Vercel. Takes no input, and answers only on
// a preview behind Vercel's sign-in. Delete before merging.

import { NextResponse } from 'next/server';
import { checkFix } from '@/lib/answer-check-server';
import { runInSandbox } from '@/lib/sql-sandbox';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const seed = (rows: string) => `CREATE TABLE orders (order_date DATE, amount INTEGER); INSERT INTO orders VALUES ${rows};`;
const tables = [{ tableName: 'orders', seedSql: seed("('2026-03-05', 1000), ('2026-04-02', 90)") }];
const MARCH = "SELECT SUM(amount) AS total FROM orders WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01'";
const NO_YEAR = 'SELECT SUM(amount) FROM orders WHERE month(order_date) = 3';
const RUNAWAY = 'SELECT SUM((a.range * b.range) % 7) AS n FROM range(100000000000) a, range(1000) b';
// Eight hidden datasets, the most an exercise is expected to have. The last catches NO_YEAR.
const key = {
  correctQuery: MARCH,
  hiddenCases: Array.from({ length: 8 }, (_, i) => ({
    message: `case ${i + 1}`,
    seedSql: seed(i < 7 ? `('2026-03-0${i + 1}', ${i + 10})` : "('2025-03-05', 700), ('2026-03-31', 500)"),
  })),
};

let calls = 0;

export async function GET() {
  // Open only on the preview project that sits behind Vercel's sign-in, and on a local machine.
  const onVercel = !!process.env.VERCEL;
  const protectedPreview = process.env.VERCEL_ENV === 'preview' && (process.env.VERCEL_URL ?? '').startsWith('aiskillsafricaportal-');
  if (onVercel && !protectedPreview) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  calls += 1;
  const timed = async (name: string, run: () => Promise<unknown>) => {
    const start = Date.now();
    let ticks = 0;
    const tick = setInterval(() => { ticks += 1; }, 50);
    let outcome: unknown;
    try {
      outcome = await run();
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
    }
    clearInterval(tick);
    return { name, ms: Date.now() - start, ticks, outcome };
  };
  return NextResponse.json({
    callsOnThisInstance: calls,
    node: process.version,
    checks: [
      await timed('start', () => runInSandbox([{ tables, queries: ['SELECT 1'] }]).then(o => o[0][0].result?.rows)),
      await timed('right query, 8 hidden', () => checkFix({ tables, key, query: MARCH })),
      await timed('lucky query, 8 hidden', () => checkFix({ tables, key, query: NO_YEAR })),
      await timed('runaway', () => checkFix({ tables, key, query: RUNAWAY })),
      await timed('after runaway', () => checkFix({ tables, key, query: MARCH })),
      await timed('again', () => checkFix({ tables, key, query: MARCH })),
    ],
    memoryMb: Math.round(process.memoryUsage().rss / 1e6),
  });
}
