'use client';

/**
 * A Python exercise in a certification exam: the task and its data beside the workspace. Submit
 * runs the code and asks the server whether the output is right; an exam has no hints or solution.
 */
import { useEffect, useRef, useState } from 'react';
import { Table } from '@phosphor-icons/react';
import { QuestionText } from '@/components/certification/QuestionView';
import { DataRows, PythonOutput, Workspace } from '@/components/certification/Workspace';
import { initPythonRuntime, loadPythonDatasets, runPython, type PythonDatasetPreview, type PythonRuntime } from '@/lib/python-engine';

export interface ExerciseCheck { passed: boolean; message: string; proof?: string }
export interface ExerciseAnswer { code: string; output: string; passed: boolean; attempts: number; feedback?: ExerciseCheck; proof?: string }

function readAnswer(raw?: string): Partial<ExerciseAnswer> {
  try { return JSON.parse(raw ?? '') ?? {}; } catch { return {}; }
}

/** The code runs on a fresh copy of the data every time. */
async function prepare(q: any, previewRows: number): Promise<{ runtime: PythonRuntime; previews: Record<string, PythonDatasetPreview> }> {
  const runtime = await initPythonRuntime(q.pythonSetupCode?.trim() || undefined);
  const datasets = (q.pythonDatasets ?? []).filter((d: any) => d.variableName?.trim() && (d.csvUrl || d.fileUrl));
  return { runtime, previews: datasets.length ? await loadPythonDatasets(runtime, datasets, previewRows) : {} };
}

export function ExamPythonExercise({ q, dark, saved, scored, onCheck, onAnswer }: {
  q: any;
  dark: boolean;
  /** The stored answer, so a resumed exam shows the code again. */
  saved?: string;
  /** In a scored attempt a pass needs the server's proof, which it checks again at the end. */
  scored: boolean;
  onCheck: (output: string) => Promise<ExerciseCheck>;
  onAnswer: (answer: ExerciseAnswer) => void;
}) {
  const starter = String(q.pythonStarterCode ?? '# Write your Python code here').trimEnd();
  const [before] = useState(() => readAnswer(saved));
  const [code, setCode] = useState(before.code || starter);
  const [output, setOutput] = useState<{ text: string; plots: string[] } | null>(before.output ? { text: before.output, plots: [] } : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'run' | 'submit'>('');
  const [message, setMessage] = useState('');
  // An accepted answer is final: other code can still run, but it is not submitted.
  const [accepted, setAccepted] = useState(!!before.passed);
  const [previews, setPreviews] = useState<Record<string, PythonDatasetPreview> | null>(null);
  const attempts = useRef(before.attempts ?? 0);

  useEffect(() => {
    let live = true;
    prepare(q, 10)
      .then(({ previews: data }) => { if (live) setPreviews(data); })
      .catch(e => { if (live) setError(e?.message || 'Python could not load. Refresh the page to try again.'); });
    return () => { live = false; };
  // The question does not change while it is on screen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

  /** Runs the code and shows what it printed. Null when it failed. */
  const run = async (): Promise<string | null> => {
    setError(''); setMessage('');
    const { runtime } = await prepare(q, 0);
    const result = await runPython(runtime, code);
    if (result.error) { setOutput(null); setError(result.error); return null; }
    const text = result.stdout + (result.returnValue !== null && !result.stdout.trim() ? `Out: ${result.returnValue}` : '');
    setOutput({ text, plots: result.plots ?? [] });
    return text;
  };
  const guarded = async (kind: 'run' | 'submit', work: () => Promise<void>) => {
    setBusy(kind);
    try { await work(); } catch (e: any) { setError(e?.message || 'The code could not run. Try again.'); } finally { setBusy(''); }
  };
  const submit = () => guarded('submit', async () => {
    const text = await run();
    if (text === null) { attempts.current += 1; onAnswer({ code, output: '', passed: false, attempts: attempts.current }); return; }
    const check = await onCheck(text);
    if (scored && check.passed && !check.proof) { setMessage('Your answer could not be confirmed. Check your connection and submit again.'); return; }
    if (!check.passed) attempts.current += 1;
    if (check.passed) setAccepted(true); else setMessage(check.message);
    onAnswer({ code, output: text, passed: check.passed, attempts: attempts.current, feedback: check, proof: check.proof });
  });

  const checkable = !!q.pythonHasExpectedOutput || !!q.pythonExpectedOutput?.trim();
  return (
    <div className="ex-col ex-split" data-wide="true">
      <div style={{ minWidth: 0 }}>
        <QuestionText q={q} />
        {Object.entries(previews ?? {}).map(([name, data]) => (
          <div key={name} style={{ marginTop: 20 }}>
            <p style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}><Table size={18} aria-hidden="true" />{name}</p>
            <div className="ex-frame" style={{ borderRadius: 8 }}><div style={{ overflow: 'auto', maxHeight: 268 }}><DataRows columns={data.columns} rows={data.rows} /></div></div>
          </div>
        ))}
      </div>
      <div style={{ minWidth: 0 }}>
        <Workspace language="python" dark={dark} code={code} starter={starter} onChange={setCode} onRun={() => { if (previews && !busy) guarded('run', async () => { await run(); }); }} running={!!busy} ready={!!previews}>
          {error ? <pre className="ex-mono" style={{ color: 'var(--bad)' }}>{error}</pre>
            : output ? <PythonOutput text={output.text} plots={output.plots} />
            : <p>{busy ? 'Running' : previews ? 'Run your code to see the result.' : 'Loading Python. The first time takes a moment.'}</p>}
        </Workspace>
        <div className="ex-submit">
          <span role="status" style={{ color: accepted ? 'var(--ok)' : 'var(--bad)' }}>{accepted ? 'Answer accepted.' : message}</span>
          {checkable && !accepted && <button type="button" className="ex-btn ex-sec" onClick={submit} disabled={!previews || !!busy}>{busy === 'submit' ? 'Checking' : 'Submit answer'}</button>}
        </div>
      </div>
    </div>
  );
}
