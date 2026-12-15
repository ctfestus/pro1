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
const MAX_RESULT_BYTES = 5_000_000;
export const SANDBOX_TIMEOUT_MESSAGE = 'Your query took too long. Check your joins.';

export class SandboxTimeoutError extends Error {
  constructor() { super(SANDBOX_TIMEOUT_MESSAGE); }
}

// Plain JavaScript started from a string, so it does not depend on how the bundler emits files.
const WORKER_SOURCE = `
const { parentPort, workerData } = require('worker_threads');
const path = require('path');
const { dist, maxBytes } = workerData;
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
      const bytes = conn.useUnsafe((bindings, handle) => bindings.runQuery(handle, sql));
      if (bytes.length > maxBytes) throw new Error('Your query returned too much data.');
      parentPort.postMessage({ id, bytes });
    }
  } catch (err) {
    parentPort.postMessage({ id, error: String((err && err.message) || err) });
  }
});
`;

export interface SandboxRun { result?: SQLResult; error?: string }

// Starting DuckDB takes far longer than running a query, so it has its own limit and never uses up
// the time a student's query is given.
const START_TIMEOUT_MS = 15_000;

class SqlWorker {
  stopped: Error | null = null;
  private worker: Worker;
  private nextId = 0;
  private waiting = new Map<number, { resolve: (bytes?: Uint8Array) => void; reject: (err: Error) => void }>();

  constructor() {
    const dist = path.join(process.cwd(), 'node_modules', '@duckdb', 'duckdb-wasm', 'dist');
    // env is empty so nothing running in the worker can see the server's secrets.
    this.worker = new Worker(WORKER_SOURCE, { eval: true, env: {}, workerData: { dist, maxBytes: MAX_RESULT_BYTES } });
    this.worker.on('message', ({ id, bytes, error }: { id: number; bytes?: Uint8Array; error?: string }) => {
      const w = this.waiting.get(id);
      this.waiting.delete(id);
      if (error !== undefined) w?.reject(new Error(error));
      else w?.resolve(bytes);
    });
    this.worker.on('error', err => this.stop(err instanceof Error ? err : new Error(String(err))));
    this.worker.on('exit', () => this.stop(new Error('The SQL worker stopped.')));
  }

  /** Runs one statement; `null` opens an empty database. Stops the worker when time runs out. */
  async send(sql: string | null, limitMs: number, timeoutError: () => Error): Promise<Uint8Array | undefined> {
    if (this.stopped) throw this.stopped;
    const id = this.nextId++;
    const timer = setTimeout(() => this.stop(timeoutError()), limitMs);
    try {
      return await new Promise((resolve, reject) => {
        this.waiting.set(id, { resolve, reject });
        this.worker.postMessage({ id, sql });
      });
    } finally {
      clearTimeout(timer);
    }
  }

  stop(err: Error) {
    if (this.stopped) return;
    this.stopped = err;
    for (const w of this.waiting.values()) w.reject(err);
    this.waiting.clear();
    void this.worker.terminate();
  }

  /** An idle worker must not keep the process alive; a busy one must. */
  setIdle(idle: boolean) {
    if (idle) this.worker.unref();
    else this.worker.ref();
  }
}

// One worker is kept between checks. Checks that overlap start their own, which is stopped after.
let idleWorker: SqlWorker | null = null;

function takeWorker(): SqlWorker {
  const kept = idleWorker;
  idleWorker = null;
  if (!kept || kept.stopped) return new SqlWorker();
  kept.setIdle(false);
  return kept;
}

function returnWorker(worker: SqlWorker) {
  if (worker.stopped) return;
  if (idleWorker) { worker.stop(new Error('Not needed.')); return; }
  worker.setIdle(true);
  idleWorker = worker;
}

/**
 * Runs queries against one or more datasets, each in its own empty database.
 * A query that fails gives an `error` in its place. Throws SandboxTimeoutError when the statements
 * together run past the time limit, and a plain error when a dataset cannot be loaded. Only time
 * spent in DuckDB counts, not starting it or downloading a table's file.
 */
export async function runInSandbox(
  jobs: { tables: SQLTableConfig[]; queries: string[] }[],
  timeoutMs = SANDBOX_TIMEOUT_MS,
): Promise<SandboxRun[][]> {
  const worker = takeWorker();
  let left = timeoutMs;
  const conn = {
    query: async (sql: string) => {
      const start = performance.now();
      const bytes = await worker.send(sql, Math.max(0, left), () => new SandboxTimeoutError());
      left -= performance.now() - start;
      return tableFromIPC(bytes as Uint8Array);
    },
  };
  try {
    const out: SandboxRun[][] = [];
    for (const job of jobs) {
      await worker.send(null, START_TIMEOUT_MS, () => new Error('The SQL engine did not start in time.'));
      await loadSQLTables(conn, job.tables);
      const runs: SandboxRun[] = [];
      for (const query of job.queries) {
        try {
          if (query.length > SANDBOX_MAX_QUERY_CHARS) throw new Error('Your query is too long.');
          // Run as written: the engine's row limit wraps the query in brackets, which breaks one
          // that ends in a comment.
          const result = await executeQuery(conn, query, false, { limit: null });
          const totalRows = result.rows.length;
          runs.push({ result: { ...result, rows: result.rows.slice(0, SANDBOX_MAX_ROWS), totalRows, capped: totalRows > SANDBOX_MAX_ROWS } });
        } catch (err) {
          if (worker.stopped) throw worker.stopped;
          runs.push({ error: err instanceof Error ? err.message : String(err) });
        }
      }
      // Table details are looked up with errors ignored, so a stop during loading shows up here.
      if (worker.stopped) throw worker.stopped;
      out.push(runs);
    }
    return out;
  } finally {
    returnWorker(worker);
  }
}
