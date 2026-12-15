import { describe, expect, it } from 'vitest';
import { runInSandbox, SandboxTimeoutError } from '@/lib/sql-sandbox';

const orders = (rows: string) => [{ tableName: 'orders', seedSql: `CREATE TABLE orders (order_id INTEGER, order_date DATE, amount INTEGER); INSERT INTO orders VALUES ${rows};` }];
const MARCH = "SELECT SUM(amount) AS total FROM orders WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01'";
// Little memory and almost endless work, so only the timer can stop it.
const RUNAWAY = 'SELECT SUM((a.range * b.range) % 7) AS n FROM range(100000000000) a, range(1000) b';
const MEMORY_HOG = 'SELECT COUNT(*) AS n FROM range(100000000) a, range(100000000) b WHERE (a.range * b.range) % 7 = 3';

describe('runInSandbox', () => {
  it('runs each query on each dataset, with the same table name in both', async () => {
    const out = await runInSandbox([
      { tables: orders("(1, '2026-03-05', 1000), (2, '2026-04-02', 50)"), queries: [MARCH, 'SELECT COUNT(*) AS n FROM orders'] },
      { tables: orders("(1, '2025-03-05', 700), (2, '2026-03-31', 500)"), queries: [MARCH] },
    ]);
    expect(out[0].map(r => r.result?.rows)).toEqual([[[1000]], [[2]]]);
    expect(out[1][0].result?.rows).toEqual([[500]]);
  });

  it('reports a broken query and carries on', async () => {
    const [[bad, good]] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: ['SELECT amout FROM orders', MARCH] }]);
    expect(bad.error).toMatch(/amout/);
    expect(good.result?.rows).toEqual([[10]]);
  });

  it('refuses changes, files and settings', async () => {
    const [runs] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: [
      'DROP TABLE orders', "SELECT * FROM read_text('/etc/hosts')", "SELECT * FROM '/etc/hosts.csv'", 'SET memory_limit = 1', MARCH,
    ] }]);
    expect(runs.slice(0, 4).every(r => !!r.error && !r.result)).toBe(true);
    expect(runs[4].result?.rows).toEqual([[10]]);
  });

  it('stops a runaway query without holding up the server, and the next check works', async () => {
    let ticks = 0;
    const tick = setInterval(() => { ticks += 1; }, 50);
    const job = (q: string) => runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: [q] }], 2000);
    await expect(job(RUNAWAY)).rejects.toBeInstanceOf(SandboxTimeoutError);
    clearInterval(tick);
    expect(ticks).toBeGreaterThan(20);
    expect((await job(MARCH))[0][0].result?.rows).toEqual([[10]]);
  }, 15_000);

  it('refuses a query that needs too much memory', async () => {
    const [runs] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: [MEMORY_HOG, MARCH] }]);
    expect(runs[0].error).toMatch(/memory/i);
    expect(runs[1].result?.rows).toEqual([[10]]);
  });

  it('caps a very large result', async () => {
    const [[run]] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: ['SELECT range AS n FROM range(200000)'] }]);
    expect(run.result?.rows).toHaveLength(5000);
    expect(run.result?.totalRows).toBe(200000);
  });

  it('refuses a result that is far too big', async () => {
    const [[run]] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: ['SELECT range AS n FROM range(3000000)'] }]);
    expect(run.error).toBe('Your query returned too much data.');
  });

  it('accepts a query that ends in a comment', async () => {
    const [runs] = await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: [`${MARCH} -- March only`, `${MARCH}; -- done`] }]);
    expect(runs.map(x => x.result?.rows)).toEqual([[[10]], [[10]]]);
  });

  it('runs overlapping checks separately', async () => {
    const out = await Promise.all([1, 2, 3].map(n => runInSandbox([{ tables: orders(`(1, '2026-03-05', ${n})`), queries: [MARCH] }])));
    expect(out.map(o => o[0][0].result?.rows)).toEqual([[[1]], [[2]], [[3]]]);
  });

  it('leaves nothing behind for the next check', async () => {
    await runInSandbox([{ tables: orders("(1, '2026-03-05', 10)"), queries: [MARCH] }]);
    const [[run]] = await runInSandbox([{ tables: [{ tableName: 'other', seedSql: 'CREATE TABLE other (n INTEGER);' }], queries: ['SELECT * FROM orders'] }]);
    expect(run.error).toMatch(/orders/);
  });
});
