'use client';

// The in-browser SQL engine for SQL exercises, shared by the course and certification players.
// It loads every table the exercises use (each table once), only when the learner first reaches
// a SQL exercise or runs a lesson block that uses the course tables (`load`), and closes when
// the player unmounts or `release` turns true.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { initSQLRuntime, type SQLRuntime } from '@/lib/sql-engine';

/** Every table a course's SQL exercises use, each once: they all load into one shared engine. */
export function courseSqlTables(questions: any[]) {
  const byKey = new Map<string, any>();
  for (const q of questions) {
    if (q?.type !== 'sql_exercise') continue;
    for (const table of (q.sqlTables ?? [])) {
      const key = `${table.tableName}|${table.fileUrl || table.csvUrl || table.seedSql || ''}`;
      if (table.tableName && !byKey.has(key)) byKey.set(key, table);
    }
  }
  return Array.from(byKey.values());
}

export function useSqlRuntime(questions: any[], active: boolean, release = false) {
  const [sqlRuntime, setSqlRuntime] = useState<SQLRuntime | null>(null);
  const [sqlPreparing, setSqlPreparing] = useState(false);
  const [sqlPrepareError, setSqlPrepareError] = useState('');
  const loading = useRef<Promise<SQLRuntime> | null>(null);

  const sqlTables = useMemo(() => courseSqlTables(questions), [questions]);

  // Starts the engine once; later calls share the same load. A failed load is retried on the next call.
  const load = useCallback(() => {
    if (!loading.current) {
      const promise = initSQLRuntime(sqlTables);
      loading.current = promise;
      setSqlPreparing(true);
      setSqlPrepareError('');
      promise
        .then(rt => { if (loading.current === promise) setSqlRuntime(rt); })
        .catch(err => {
          if (loading.current !== promise) return;
          loading.current = null;
          setSqlPrepareError(err?.message || 'Could not prepare the SQL environment.');
        })
        .finally(() => setSqlPreparing(false));
    }
    return loading.current;
  }, [sqlTables]);

  const close = useCallback(() => {
    loading.current?.then(rt => rt.close()).catch(() => {});
    loading.current = null;
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows "preparing" as the async load starts
    if (active && sqlTables.length > 0) load().catch(() => {});
  }, [active, sqlTables.length, load]);

  // Free the engine once the player is done with it (the course's results screen).
  useEffect(() => {
    if (!release) return;
    close();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- drops the closed engine so nothing uses it
    setSqlRuntime(null);
  }, [release, close]);

  useEffect(() => close, [close]);

  return { sqlRuntime, sqlPreparing, sqlPrepareError, hasTables: sqlTables.length > 0, load };
}
