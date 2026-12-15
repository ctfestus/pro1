// TEMPORARY: proves that lib/sql-sandbox runs on Vercel. Takes no input, and answers only on
// a preview behind Vercel's sign-in. Delete before merging.

import { NextResponse } from 'next/server';
import { runInSandbox } from '@/lib/sql-sandbox';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const tables = (rows: string) => [{ tableName: 'orders', seedSql: `CREATE TABLE orders (order_date DATE, amount INTEGER); INSERT INTO orders VALUES ${rows};` }];
const MARCH = "SELECT SUM(amount) AS total FROM orders WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01'";
const RUNAWAY = 'SELECT SUM((a.range * b.range) % 7) AS n FROM range(100000000000) a, range(1000) b';

let calls = 0;

export async function GET() {
  // Open only on the preview project that sits behind Vercel's sign-in, and on a local machine.
  const onVercel = !!process.env.VERCEL;
  const protectedPreview = process.env.VERCEL_ENV === 'preview' && (process.env.VERCEL_URL ?? '').startsWith('aiskillsafricaportal-');
  if (onVercel && !protectedPreview) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  calls += 1;
  const timed = async (name: string, query: string) => {
    const start = Date.now();
    let ticks = 0;
    const tick = setInterval(() => { ticks += 1; }, 50);
    let outcome: unknown;
    try {
      const jobs = [tables("('2026-03-05', 1000)"), tables("('2025-03-05', 700), ('2026-03-31', 500)")];
      const out = await runInSandbox(jobs.map(t => ({ tables: t, queries: [query] })));
      outcome = out.map(([r]) => r.error ?? r.result?.rows);
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
    }
    clearInterval(tick);
    return { name, ms: Date.now() - start, ticks, outcome };
  };
  return NextResponse.json({
    callsOnThisInstance: calls,
    node: process.version,
    checks: [await timed('first', MARCH), await timed('second', MARCH), await timed('runaway', RUNAWAY), await timed('after runaway', MARCH)],
    memoryMb: Math.round(process.memoryUsage().rss / 1e6),
  });
}
