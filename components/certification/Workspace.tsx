'use client';

/** The code editor in an exam: its name, Reset and Run, the editor, and whatever ran under it. */
import { useState, type ReactNode } from 'react';
import { ArrowCounterClockwise, CircleNotch, Database, Play } from '@phosphor-icons/react';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';

export function Workspace({ language, dark, code, starter, onChange, onRun, running, ready = true, children }: {
  language: 'sql' | 'python';
  dark: boolean;
  code: string;
  /** What Reset goes back to. */
  starter: string;
  onChange: (code: string) => void;
  onRun: () => void;
  running: boolean;
  /** False while the language is still loading. */
  ready?: boolean;
  children: ReactNode;
}) {
  // The editor keeps its own text, so a reset draws it again.
  const [round, setRound] = useState(0);
  return (
    <div className="ex-frame">
      <div className="ex-wshead">
        <span><Database size={18} aria-hidden="true" />{language === 'sql' ? 'SQL' : 'Python'} workspace</span>
        <span>
          <button type="button" className="ex-btn ex-sec" style={{ padding: '0 12px' }} aria-label="Reset the code" title="Reset" onClick={() => { onChange(starter); setRound(round + 1); }}><ArrowCounterClockwise size={16} weight="bold" /></button>
          <button type="button" className="ex-btn ex-pri" onClick={onRun} disabled={running || !ready}>{running ? <CircleNotch size={14} weight="bold" className="animate-spin" /> : <Play size={14} weight="fill" />}Run</button>
        </span>
      </div>
      <div className="ex-wsedit">
        <CodeMirrorEditor key={round} value={code} language={language} dark={dark} onChange={onChange} onRun={onRun} placeholder={language === 'sql' ? 'SELECT ...' : 'print(...)'} />
      </div>
      <div className="ex-wsout" aria-live="polite">{children}</div>
    </div>
  );
}

/** Rows of a query result or a dataset. */
export function DataRows({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
  return (
    <table className="ex-tbl">
      <thead><tr>{columns.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell == null ? 'NULL' : String(cell)}</td>)}</tr>)}</tbody>
    </table>
  );
}

/** What Python printed or returned, and its charts. */
export function PythonOutput({ text, plots }: { text: string; plots: string[] }) {
  return (
    <>
      {(text.trim() || !plots.length) && <pre className="ex-mono">{text.trim() ? text : 'The code ran and printed nothing.'}</pre>}
      {plots.map((src, i) => <img key={i} src={src} alt={`Chart ${i + 1}`} />)}
    </>
  );
}
