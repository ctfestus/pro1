'use client';

// Non-graded runnable code scratchpad attached to a certification question. The student runs SQL
// (DuckDB-wasm) or Python (Pyodide) to work out the answer, then answers the question normally.
// It carries no expected output / solution, so nothing here is graded or leaks an answer key.
// Reuses the same engines + editor as the lesson runnable-code block.

import { useCallback, useEffect, useRef, useState } from 'react';
import { DataRows, PythonOutput, Workspace } from '@/components/certification/Workspace';
import { initSQLRuntime, executeQuery, type SQLResult, type SQLRuntime } from '@/lib/sql-engine';
import { initPythonRuntime, runPython, loadPythonDatasets, type PythonResult, type PythonRuntime } from '@/lib/python-engine';

const MAX_ROWS = 50;

export type PlaygroundConfig = {
  language?: 'sql' | 'python';
  setupSql?: string;
  setupPython?: string;
  starterCode?: string;
  sqlTables?: { tableName: string; fileUrl?: string; csvUrl?: string; seedSql?: string }[];
  pythonDatasets?: { id?: string; variableName: string; fileUrl?: string; csvUrl?: string }[];
};

export function CertificationPlayground({ playground, isDark }: { playground: PlaygroundConfig; isDark: boolean }) {
  const isSql = (playground.language ?? 'sql') === 'sql';
  const [code, setCode] = useState(playground.starterCode ?? '');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SQLResult | null>(null);
  const [pyResult, setPyResult] = useState<PythonResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sqlRef = useRef<SQLRuntime | null>(null);
  const pyRef = useRef<PythonRuntime | null>(null);

  useEffect(() => () => { sqlRef.current?.close?.().catch(() => {}); }, []);

  const run = useCallback(async () => {
    setRunning(true); setError(null); setResult(null); setPyResult(null);
    try {
      if (isSql) {
        if (!sqlRef.current) {
          const tables = [
            ...((playground.sqlTables ?? []).filter(t => t.tableName && (t.fileUrl || t.csvUrl || t.seedSql))),
            ...(playground.setupSql?.trim() ? [{ tableName: 'setup', seedSql: playground.setupSql }] : []),
          ];
          sqlRef.current = await initSQLRuntime(tables);
        }
        setResult(await executeQuery(sqlRef.current.conn, code));   // read-only validated by default
      } else {
        if (!pyRef.current) {
          pyRef.current = await initPythonRuntime(playground.setupPython?.trim() || undefined);
          if (playground.pythonDatasets?.length) await loadPythonDatasets(pyRef.current, playground.pythonDatasets);
        }
        const out = await runPython(pyRef.current, code);
        if (out.error) setError(out.error); else setPyResult(out);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Run failed');
    } finally {
      setRunning(false);
    }
  }, [code, isSql, playground.setupSql, playground.setupPython, playground.sqlTables, playground.pythonDatasets]);

  const rows = result?.rows.slice(0, MAX_ROWS) ?? [], total = result?.totalRows ?? rows.length;
  return (
    <Workspace language={isSql ? 'sql' : 'python'} dark={isDark} code={code} starter={playground.starterCode ?? ''} onChange={setCode} onRun={run} running={running}>
      {error ? <pre className="ex-mono" style={{ color: 'var(--bad)' }}>{error}</pre>
        : result ? (
          <>
            {result.columns.length ? <DataRows columns={result.columns} rows={rows} /> : <p>The query ran and returned no rows.</p>}
            {total > rows.length && <p>Showing {rows.length} of {total} rows</p>}
          </>
        )
        : pyResult ? <PythonOutput text={pyResult.stdout.trim() ? pyResult.stdout : pyResult.returnValue != null ? `Out: ${pyResult.returnValue}` : ''} plots={pyResult.plots ?? []} />
        : <p>{running ? 'Running' : `Run your ${isSql ? 'query' : 'code'} to see the result.`}</p>}
    </Workspace>
  );
}
