'use client';

// Runs each SQL card of a compare question on the question's tables, in the browser, so every
// card shows its real result. One DuckDB runtime per set of tables, closed on unmount. Queries
// run read-only (validated by executeQuery), the same as a learner's SQL.

import { useEffect, useRef, useState } from 'react';
import { initSQLRuntime, executeQuery, type SQLResult, type SQLRuntime } from '@/lib/sql-engine';

type Tables = Parameters<typeof initSQLRuntime>[0];
export interface CompareSqlResult { result?: SQLResult; error?: string }

const ROW_LIMIT = 50;

export function useCompareSql(tables: Tables | undefined, codes: string[], enabled: boolean, delayMs = 0) {
  const [runtime, setRuntime] = useState<SQLRuntime | null>(null);
  const [loadError, setLoadError] = useState('');
  const [results, setResults] = useState<CompareSqlResult[]>([]);
  const tablesRef = useRef(tables ?? []);
  const codesRef = useRef(codes);
  const tablesKey = JSON.stringify(tables ?? []);
  const codesKey = JSON.stringify(codes);
  // Keyed by content, not identity: the editor passes new arrays on every keystroke.
  useEffect(() => { tablesRef.current = tables ?? []; codesRef.current = codes; });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let rt: SQLRuntime | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears an old error and results as a new load starts
    setLoadError('');
    setResults([]);
    // Waits for the tables to settle: the editor changes them on every keystroke of the seed SQL.
    const timer = setTimeout(() => {
      initSQLRuntime(tablesRef.current)
        .then(r => { if (cancelled) { r.close(); return; } rt = r; setRuntime(r); })
        .catch(e => { if (!cancelled) setLoadError(e instanceof Error ? e.message : 'The tables could not be loaded'); });
    }, delayMs);
    return () => { cancelled = true; clearTimeout(timer); setRuntime(null); rt?.close(); };
  }, [enabled, tablesKey, delayMs]);

  useEffect(() => {
    if (!runtime) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const out: CompareSqlResult[] = [];
      for (const code of codesRef.current) {
        if (!code.trim()) { out.push({}); continue; }
        try { out.push({ result: await executeQuery(runtime.conn, code, false, { limit: ROW_LIMIT }) }); }
        catch (e) { out.push({ error: e instanceof Error ? e.message : 'The query failed' }); }
      }
      if (!cancelled) setResults(out);
    }, delayMs);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [runtime, codesKey, delayMs]);

  return { results, loading: enabled && !runtime && !loadError, loadError };
}
