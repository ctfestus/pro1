// Runs student SQL on the server without letting it hold the server up.
//
// DuckDB runs in blocking mode in Node, so a slow query cannot be interrupted from the same thread.
// Here DuckDB lives in a worker thread that is stopped when its time is up. The worker only runs
// SQL and returns Arrow bytes; loading tables, checking the query and reading results all reuse
// lib/sql-engine through a connection that forwards each statement to the worker.

import path from 'path';
import { Worker } from 'worker_threads';
import { tableFromIPC } from 'apache-arrow';
import { executeQuery, loadSQLTables, type SQLResult, type SQLTableConfig } from '@/lib/sql-engine';

export const SANDBOX_TIMEOUT_MS = 5_000;
export const SANDBOX_MAX_QUERY_CHARS = 20_000;
export const SANDBOX_MAX_ROWS = 5_000;
export const SANDBOX_TIMEOUT_MESSAGE = 'Your query took too long. Check your joins.';

export class SandboxTimeoutError extends Error {
  constructor() { super(SANDBOX_TIMEOUT_MESSAGE); }
}

// Plain JavaScript started from a string, so it does not depend on how the bundler emits files.
const WORKER_SOURCE = `
const { parentPort, workerData } = require('worker_threads');
const path = require('path');
const { dist } = workerData;
const duckdb = require(path.join(dist, 'duckdb-node-blocking.cjs'));
const ready = (async () => {
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm') },
    eh: { mainModule: path.join(dist, 'duckdb-eh.wasm') },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  return db;
})();
let conn = null;
parentPort.on('message', async ({ id, sql }) => {
  try {
    const db = await ready;
    if (sql === null) {
      // A fresh database for the next dataset.
      if (conn) conn.close();
      db.reset();
      // SUM returns HUGEINT, which Arrow gives as raw words; as doubles, totals compare as numbers.
      db.open({ query: { castBigIntToDouble: true, castDecimalToDouble: true } });
      conn = db.connect();
      conn.query("SET enable_external_access = false");
      conn.query("SET memory_limit = '256MB'");
      conn.query("SET lock_configuration = true");
      parentPort.postMessage({ id });
    } else {
      parentPort.postMessage({ id, bytes: conn.useUnsafe((bindings, handle) => bindings.runQuery(handle, sql)) });
    }
  } catch (err) {
    parentPort.postMessage({ id, error: String((err && err.message) || err) });
  }
});
`;

export interface SandboxRun { result?: SQLResult; error?: string }

/**
 * Runs queries against one or more datasets, each in its own empty database.
 * A query that fails gives an `error` in its place. Throws SandboxTimeoutError when the whole job
 * runs past the time limit, and a plain error when a dataset cannot be loaded.
 */
export async function runInSandbox(
  jobs: { tables: SQLTableConfig[]; queries: string[] }[],
  timeoutMs = SANDBOX_TIMEOUT_MS,
): Promise<SandboxRun[][]> {
  const dist = path.join(process.cwd(), 'node_modules', '@duckdb', 'duckdb-wasm', 'dist');
  // env is empty so nothing running in the worker can see the server's secrets.
  const worker = new Worker(WORKER_SOURCE, { eval: true, env: {}, workerData: { dist } });

  let nextId = 0;
  const waiting = new Map<number, { resolve: (bytes?: Uint8Array) => void; reject: (err: Error) => void }>();
  let stopped: Error | null = null;
  const stop = (err: Error) => {
    stopped = err;
    for (const w of waiting.values()) w.reject(err);
    waiting.clear();
  };
  worker.on('message', ({ id, bytes, error }: { id: number; bytes?: Uint8Array; error?: string }) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (error !== undefined) w?.reject(new Error(error));
    else w?.resolve(bytes);
  });
  worker.on('error', err => stop(err instanceof Error ? err : new Error(String(err))));
  worker.on('exit', () => stop(stopped ?? new Error('The SQL worker stopped.')));

  const send = (sql: string | null) => new Promise<Uint8Array | undefined>((resolve, reject) => {
    if (stopped) { reject(stopped); return; }
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, sql });
  });
  const conn = { query: async (sql: string) => tableFromIPC(await send(sql) as Uint8Array) };

  const timer = setTimeout(() => stop(new SandboxTimeoutError()), timeoutMs);
  try {
    const out: SandboxRun[][] = [];
    for (const job of jobs) {
      await send(null);
      await loadSQLTables(conn, job.tables);
      const runs: SandboxRun[] = [];
      for (const query of job.queries) {
        try {
          if (query.length > SANDBOX_MAX_QUERY_CHARS) throw new Error('Your query is too long.');
          runs.push({ result: await executeQuery(conn, query, false, { limit: SANDBOX_MAX_ROWS }) });
        } catch (err) {
          if (stopped) throw stopped;
          runs.push({ error: err instanceof Error ? err.message : String(err) });
        }
      }
      out.push(runs);
    }
    return out;
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}
