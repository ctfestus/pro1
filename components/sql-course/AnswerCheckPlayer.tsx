'use client';

// "Check the AI": a boss asks a question, Claude replies once with a query, and the student decides
// whether to trust it, proves the decision, fixes the query if it is wrong, and replies.
//
// The server holds the student's step and sends only what that step may show, so nothing here knows
// whether the AI is right until the student has decided (lib/answer-check-attempt).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowCounterClockwise, CaretRight, Check, CheckCircle, CircleNotch, PaperPlaneTilt, Play, User, XCircle } from '@phosphor-icons/react';
import { ClaudeLogo } from '@/components/CompareQuestion';
import { CodeMirrorEditor, DataGrid, formatCell, quoteIdent } from '@/components/sql-course/sql-workspace';
import type { AnswerCheckStory } from '@/lib/answer-check';
import type { AnswerCheckFeedback, AnswerCheckView } from '@/lib/answer-check-attempt';
import type { CourseQuestion } from '@/lib/course-schema';
import { executeQuery, STUDENT_RESULT_LIMIT, type SQLResult } from '@/lib/sql-engine';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import { useSqlRuntime } from '@/lib/use-sql-runtime';

const BLUE = '#3E93FF';
export type AnswerCheckAction = 'load' | 'run' | 'decide' | 'explain' | 'fix' | 'send' | 'solution';
export type AnswerCheckResponse = AnswerCheckFeedback & { view: AnswerCheckView; answer: string; updated?: boolean };

interface Props {
  question: CourseQuestion;
  isDark: boolean;
  topOffset?: number;
  leftOffset?: number;
  hintPenalty?: number;
  solutionPenalty?: number;
  isLastQuestion?: boolean;
  post: (action: AnswerCheckAction, body?: Record<string, unknown>) => Promise<AnswerCheckResponse>;
  /** The saved answer after each action, for the course outline and score. */
  onAnswer: (answer: string) => void;
  onHintUsed: () => void;
  onNext: () => void;
}

type Pane = 'task' | 'editor' | 'results';
type LeftTab = 'task' | 'data' | 'hints';

const message = (e: unknown) => (e instanceof Error && e.message) || 'Something went wrong. Please try again.';
/** Thousands separators for amounts, but not for ids, codes or dates. A SUM arrives as text. */
const showValue = (v: unknown, column = '') => {
  const text = formatCell(v);
  return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && !/id$|year|month|code|phone|number/i.test(column)
    ? Number(text).toLocaleString('en-US', { maximumFractionDigits: 6 }) : text;
};
const cap = (r: SQLResult): SQLResult => ({
  ...r, rows: r.rows.slice(0, STUDENT_RESULT_LIMIT), totalRows: r.rows.length, capped: r.rows.length > STUDENT_RESULT_LIMIT,
});

export default function AnswerCheckPlayer({
  question, isDark, topOffset = 0, leftOffset = 0, hintPenalty, solutionPenalty, isLastQuestion, post, onAnswer, onHintUsed, onNext,
}: Props) {
  const story = question.answerCheck as AnswerCheckStory;
  // This exercise's tables only, in a database of its own: two exercises may both have an `orders`.
  // Kept from the first render, because the engine does not start again for a new list.
  const [own] = useState(() => [{ ...question, type: 'sql_exercise' }]);
  const { sqlRuntime: runtime, sqlPrepareError } = useSqlRuntime(own, true);

  const [view, setView] = useState<AnswerCheckView | null>(null);
  const [loadError, setLoadError] = useState('');
  const [updated, setUpdated] = useState(false);
  const [pane, setPane] = useState<Pane>('task');
  const [leftTab, setLeftTab] = useState<LeftTab>('task');
  const [rightTab, setRightTab] = useState('result');
  const [samples, setSamples] = useState<Record<string, SQLResult>>({});
  const [query, setQuery] = useState(story.query);
  const [editorKey, setEditorKey] = useState(0);
  const [result, setResult] = useState<SQLResult | null>(null);
  const [error, setError] = useState('');
  const [tests, setTests] = useState<NonNullable<AnswerCheckFeedback['fix']> | null>(null);
  const [testedQuery, setTestedQuery] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<AnswerCheckAction | ''>('');
  const [pick, setPick] = useState(-1);
  const [amount, setAmount] = useState('');
  const [hints, setHints] = useState(0);
  const [askSolution, setAskSolution] = useState(false);

  const T = isDark ? DARK_C : LIGHT_C;
  const card = isDark ? '#1E1F26' : '#ffffff';
  const page = isDark ? '#17181E' : '#F2F5FA';
  const soft = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)';
  const line = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.12)';
  const good = isDark ? '#4ade80' : '#15803d';
  const bad = isDark ? '#f87171' : '#dc2626';
  const goodBg = isDark ? 'rgba(52,211,153,0.09)' : '#f0fdf4';
  const badBg = isDark ? 'rgba(239,68,68,0.09)' : '#fff5f5';

  const tables = useMemo(() => runtime?.tables ?? [], [runtime]);
  const schema = useMemo(() => Object.fromEntries(tables.map(t => [t.tableName, t.columns.map(c => c.name)])), [tables]);

  // One request at a time, in order: every action writes the same saved answer.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ post, onAnswer });
  useEffect(() => { latest.current = { post, onAnswer }; });
  const send = useCallback((action: AnswerCheckAction, body?: Record<string, unknown>) => {
    const next = queue.current.catch(() => {}).then(async () => {
      const r = await latest.current.post(action, body);
      latest.current.onAnswer(r.answer);
      return r;
    });
    queue.current = next;
    return next;
  }, []);

  const putInEditor = useCallback((sql: string) => { setQuery(sql); setEditorKey(k => k + 1); }, []);

  const show = useCallback((v: AnswerCheckView) => {
    setView(v);
    const final = v.solution && 'query' in v.solution ? v.solution.query : v.step === 5 ? v.query : undefined;
    if (final) putInEditor(final);
  }, [putInEditor]);

  const load = useCallback(() => {
    setLoadError('');
    send('load').then(r => {
      setUpdated(!!r.updated);
      if (r.view.query) putInEditor(r.view.query);
      show(r.view);
    }).catch(e => setLoadError(message(e)));
  }, [send, show, putInEditor]);
   
  useEffect(load, [load]);

  const finished = view?.step === 5 || !!view?.solutionViewed;

  // The result on screen at the end belongs to the query the reply is based on.
  const finalQuery = finished ? (view?.solution && 'query' in view.solution ? view.solution.query : view?.step === 5 ? view.query : undefined) : undefined;
  useEffect(() => {
    if (!runtime || !finalQuery) return;
    let gone = false;
    executeQuery(runtime.conn, finalQuery, false, { limit: null })
      .then(r => { if (!gone) { setResult(cap(r)); setError(''); setTests(null); setRightTab('result'); } })
      .catch(() => {});
    return () => { gone = true; };
  }, [runtime, finalQuery]);

  async function runLocal(sql: string): Promise<SQLResult | null> {
    setRightTab('result'); setError(''); setTests(null); setPane('results');
    if (!runtime) { setError('The tables are still loading. Please try again in a moment.'); return null; }
    try {
      const r = cap(await executeQuery(runtime.conn, sql, false, { limit: null }));
      setResult(r);
      return r;
    } catch (e) {
      setResult(null);
      setError(message(e));
      return null;
    }
  }

  async function run(sql = query) {
    setBusy('run');
    const ok = await runLocal(sql);
    setBusy('');
    if (!ok || finished) return;
    setView(v => v && { ...v, ran: true });
    // Saving the query is a convenience, so a failure here is not worth interrupting the student.
    send('run', { query: sql }).catch(() => {});
  }

  async function act(action: AnswerCheckAction, body?: Record<string, unknown>) {
    setBusy(action); setNote('');
    try {
      const r = await send(action, body);
      setNote(r.feedback ?? '');
      setUpdated(false);
      if (!r.feedback && !r.fix) { setPick(-1); setAmount(''); }
      show(r.view);
      return r;
    } catch (e) {
      setNote(message(e));
      return null;
    } finally { setBusy(''); }
  }

  async function submitFix() {
    setBusy('fix');
    if (!await runLocal(query)) { setBusy(''); return; }
    const r = await act('fix', { query });
    if (!r?.fix) { setPane('task'); return; }
    setTests(r.fix); setTestedQuery(query);
    if (!r.fix.passed) {
      setNote(r.fix.shop.passed
        ? 'Right on this data, but not on the hidden data. Read the test results and try again.'
        : 'The answer is not right yet. Read the test results and try again.');
    }
  }

  async function openTable(name: string) {
    setRightTab(name);
    if (!runtime || samples[name]) return;
    try {
      const r = await executeQuery(runtime.conn, `SELECT * FROM ${quoteIdent(name)} LIMIT 100`);
      setSamples(s => ({ ...s, [name]: r }));
    } catch (e) { setError(message(e)); }
  }

  // ---- Small pieces ----
  const Btn = ({ main, children, ...p }: { main?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...p}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] px-4 text-[14px] font-bold transition-opacity hover:opacity-80 disabled:cursor-default disabled:opacity-40 md:min-h-[38px]"
      style={{ background: main ? BLUE : soft, color: main ? '#ffffff' : T.text }}>{children}</button>
  );
  const Tabs = ({ items, value, onPick, label }: { items: [string, string][]; value: string; onPick: (v: string) => void; label: string }) => (
    <div role="group" aria-label={label} className="m-2 flex h-12 flex-none items-center gap-1 overflow-x-auto rounded-xl px-2" style={{ background: page }}>
      {items.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}
          className="h-9 flex-none whitespace-nowrap rounded-[9px] px-3 text-[13px] font-bold md:h-8"
          style={{ background: value === id ? soft : 'transparent', color: value === id ? T.text : T.muted }}>{text}</button>
      ))}
    </div>
  );
  const Said = ({ who, role, avatar, children }: { who: string; role?: string; avatar: ReactNode; children: ReactNode }) => (
    <div className="flex gap-[11px]">
      <div className="grid h-9 w-9 flex-none place-items-center rounded-full text-[14px] font-bold"
        style={role !== undefined ? { background: '#fde6c8', color: '#7c3f00' } : { background: soft, color: T.text }}>{avatar}</div>
      <div className="min-w-0">
        <p className="text-[13px]" style={{ color: T.muted }}><b style={{ color: T.text }}>{who}</b>{role ? `, ${role}` : ''}</p>
        <div className="mt-[3px] whitespace-pre-wrap px-[14px] py-[10px]" style={{ background: page, color: T.text, borderRadius: '4px 14px 14px 14px' }}>{children}</div>
      </div>
    </div>
  );
  const boss = (text: string) => Said({ who: story.bossName, role: story.bossRole, avatar: story.bossName.slice(0, 2).toUpperCase(), children: text });
  const noteBox = (text: string, ok = false) => (
    <div role="status" className="mt-3 whitespace-pre-wrap rounded-[11px] px-[14px] py-[11px]" style={{ background: ok ? goodBg : badBg, color: T.text }}>{text}</div>
  );
  const heading = (text: string) => <h2 className="mb-[3px] text-[18px] font-bold leading-[1.3]" style={{ color: T.text }}>{text}</h2>;

  // ---- The steps, under the conversation ----
  function dock(v: AnswerCheckView) {
    const right = v.aiIsRight;
    // Later steps stay neutral until the student decides, so they do not give the answer away.
    const steps: [number, string][] = right === undefined
      ? [[1, 'Can you trust this answer?'], [2, 'Prove your decision'], [4, 'Reply to your boss']]
      : [[1, 'Can you trust this answer?'], [2, right ? 'Prove it' : 'Say what is wrong'], ...(right ? [] : [[3, 'Fix the query'] as [number, string]]), [4, 'Reply to your boss']];
    const name = steps.find(([n]) => n === v.step)?.[1] ?? '';

    const progress = (
      <ol aria-label="Steps" className="mb-[11px] flex items-center">
        {steps.map(([n, text], i) => {
          const done = v.step > n, now = v.step === n && !v.solutionViewed;
          return (
            <li key={n} aria-label={`${text}${done ? ', done' : ''}`} aria-current={now ? 'step' : undefined} title={text} className="flex items-center">
              {i > 0 && <span aria-hidden="true" className="mx-[5px] w-[24px]" style={{ borderTop: `2px dashed ${line}` }} />}
              <span className="grid h-6 w-6 place-items-center rounded-full text-[13px] font-bold"
                style={{ background: done ? '#16a34a' : now ? BLUE : soft, color: done || now ? '#ffffff' : T.text }}>
                {done ? <Check weight="bold" className="h-3.5 w-3.5" /> : i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    );
    const next = (
      <div className="mt-3 flex flex-wrap gap-2">
        {Btn({ main: true, onClick: onNext, children: <>{isLastQuestion ? 'Finish Course' : 'Continue'}<CaretRight weight="bold" className="h-4 w-4" /></> })}
      </div>
    );
    const waiting = (a: AnswerCheckAction) => busy === a && <CircleNotch weight="bold" className="h-4 w-4 animate-spin" />;

    let body: ReactNode;
    if (v.solution) {
      const s = v.solution;
      body = (
        <>
          {heading(right ? "Claude's answer is correct" : "Claude's answer is wrong")}
          <p>{s.reason}</p>
          <p className="mt-1">{s.numberLabel} <b style={{ color: T.text }}>{s.number?.toLocaleString('en-US')}</b></p>
          {noteBox(s.note.replace(/^Correct\. /, ''), true)}
          <p className="mt-3">{right ? '' : 'A correct query is in the editor. '}This exercise is marked as not passed, but you can continue.</p>
          {next}
        </>
      );
    } else if (askSolution) {
      body = (
        <>
          {heading('View the solution?')}
          <p>This exercise will be marked as not passed{solutionPenalty ? `, and you will lose ${solutionPenalty} XP` : ''}. You cannot undo this.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Btn({ onClick: () => setAskSolution(false), children: 'Keep trying' })}
            {Btn({ onClick: () => { setAskSolution(false); void act('solution'); }, disabled: !!busy, children: 'View solution' })}
          </div>
        </>
      );
    } else if (v.step === 5) {
      body = (
        <>
          {heading('Exercise complete')}
          <div className="mt-[10px] space-y-[10px]">
            {Said({ who: 'You', avatar: <User weight="bold" className="h-4 w-4" />, children: v.studentReply })}
            {boss(v.bossReply ?? '')}
          </div>
          {noteBox(v.lesson ?? '', true)}
          {next}
        </>
      );
    } else if (v.step === 1 && !v.ran) {
      body = <>{heading('Run the query')}<p>Choose Run code to see the answer to {story.bossName}&apos;s question.</p></>;
    } else if (v.step === 1) {
      body = (
        <>
          {heading(name)}
          <p>Check the tables and run your own queries, then decide.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Btn({ onClick: () => act('decide', { trust: true }), disabled: !!busy, children: 'I think it is correct' })}
            {Btn({ onClick: () => act('decide', { trust: false }), disabled: !!busy, children: 'I found a problem' })}
          </div>
          {note && noteBox(note)}
        </>
      );
    } else if (v.step === 2) {
      body = (
        <form onSubmit={e => { e.preventDefault(); if (pick < 0) setNote('Choose an answer first.'); else void act('explain', { reason: pick, number: amount }); }}>
          {heading(name)}
          <p id="ac-why">{right ? 'How do you know the answer is right?' : 'What is the problem with this answer?'}</p>
          <div role="radiogroup" aria-labelledby="ac-why">
            {(v.reasons ?? []).map((text, i) => (
              <label key={i} className="mt-[6px] flex cursor-pointer items-start gap-[10px] rounded-[10px] px-3 py-2"
                style={{ background: page, color: T.text, boxShadow: pick === i ? `inset 0 0 0 2px ${BLUE}` : undefined }}>
                <input type="radio" name="ac-reason" checked={pick === i} onChange={() => setPick(i)} className="mt-1 h-4 w-4 flex-none" style={{ accentColor: BLUE }} />
                <span>{text}</span>
              </label>
            ))}
          </div>
          <div className="mt-[14px] flex flex-wrap items-center gap-2">
            <label htmlFor="ac-number">{v.numberLabel}</label>
            <input id="ac-number" inputMode="text" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)}
              className="h-[42px] w-[130px] rounded-[9px] px-3 text-[16px] font-bold outline-none focus:border-[#3E93FF]"
              style={{ border: `1px solid ${line}`, background: card, color: T.text }} />
            {Btn({ main: true, type: 'submit', disabled: !!busy, children: <>{waiting('explain')}Check my answer</> })}
          </div>
          {note && noteBox(note)}
        </form>
      );
    } else if (v.step === 3) {
      body = (
        <>
          {heading(name)}
          <p>Change the query so the answer is right, then choose Submit fix. <b style={{ color: T.text }}>{story.resultFormat}</b></p>
          <p className="mt-1">We will also test your query on different data to make sure it works in other situations.</p>
          {note ? noteBox(note) : v.note && noteBox(v.note, true)}
        </>
      );
    } else {
      body = (
        <>
          {heading(name)}
          {!v.note && <p>Your fix passed every test. Send the corrected answer.</p>}
          {note ? noteBox(note) : v.note && noteBox(v.note, true)}
          <div className="mt-3">{Btn({ main: true, onClick: () => act('send'), disabled: !!busy, children: <><PaperPlaneTilt weight="bold" className="h-4 w-4" />Send my reply</> })}</div>
        </>
      );
    }
    return <>{progress}{body}</>;
  }

  // ---- What happened when the fix was submitted ----
  function testResults(t: NonNullable<typeof tests>) {
    const answer = result?.rows.length === 1 && result.columns.length === 1 ? showValue(result.rows[0][0], result.columns[0]) || 'NULL' : '';
    const readsTables = /\bfrom\s+["\w]/i.test(testedQuery);
    const items: { ok: boolean; name: string; text: string; list?: string[] }[] = [{
      ok: t.shop.passed,
      name: "This shop's data",
      text: t.shop.passed
        ? (answer ? `Your answer is ${answer}. That is correct.` : 'Your result is correct.')
        : t.shop.error ?? (t.shop.wrongShape ? story.resultFormat : answer ? `Your answer is ${answer}. That is not correct yet.` : 'Your result is not correct yet.'),
    }];
    if (t.hidden) {
      items.push(t.hidden.passed
        ? { ok: true, name: 'Hidden data', text: 'Your query also gives the right answer on data you have not seen. The fix is real, not luck.' }
        : {
            ok: false, name: 'Hidden data',
            text: 'Your answer was right this time, but only because of what is in this data. It goes wrong when:',
            list: readsTables ? t.hidden.failures : ['the data changes, because your query does not read the tables'],
          });
    }
    return items.map(i => (
      <div key={i.name} className="mb-[9px] flex gap-3 rounded-xl px-[15px] py-[13px]" style={{ background: i.ok ? goodBg : badBg, color: T.text }}>
        {i.ok ? <CheckCircle weight="bold" className="mt-0.5 h-5 w-5 flex-none" style={{ color: good }} /> : <XCircle weight="bold" className="mt-0.5 h-5 w-5 flex-none" style={{ color: bad }} />}
        <div className="min-w-0"><b>{i.name}</b><p>{i.text}</p>
          {i.list && <ul className="mt-[7px] list-disc pl-[19px]">{i.list.map(l => <li key={l} className="mt-1">{l}</li>)}</ul>}
        </div>
      </div>
    ));
  }

  const fixing = view?.step === 3 && !view.solutionViewed;
  const allHints = question.sqlHints ?? [];
  const hasHints = allHints.length > 0 || !!story.checkQuery?.trim();
  const openLeft = (t: string) => {
    setLeftTab(t as LeftTab);
    if (t === 'hints' && !hints) { setHints(1); if (!finished) onHintUsed(); }
  };
  const paneClass = (p: Pane) => (pane === p ? 'flex' : 'hidden');

  return (
    <div className="fixed bottom-0 right-0 z-40 flex flex-col overflow-hidden text-[15px] leading-[1.55]"
      style={{ top: topOffset, left: leftOffset, transition: 'left 300ms ease', background: page, color: T.text }}>
      <div role="group" aria-label="View" className="flex flex-none gap-1.5 px-2.5 pt-2.5 md:hidden">
        {([['task', 'Task'], ['editor', 'Editor'], ['results', 'Results']] as const).map(([id, text]) => (
          <button key={id} type="button" aria-pressed={pane === id} onClick={() => setPane(id)} className="h-11 flex-1 rounded-[9px] text-[14px] font-bold"
            style={{ background: pane === id ? card : 'transparent', color: pane === id ? T.text : T.muted }}>{text}</button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 gap-2 p-2.5 md:p-3">
        {/* ---- Task ---- */}
        <section aria-label="Task" className={`${paneClass('task')} min-h-0 w-full flex-none flex-col overflow-y-auto rounded-2xl md:flex md:w-[min(45%,560px)] md:overflow-hidden`} style={{ background: card }}>
          {Tabs({ label: 'Task sections', value: leftTab, onPick: openLeft, items: [['task', 'Task'], ['data', 'About the data'], ...(hasHints ? [['hints', `Hints${hintPenalty && !hints && !finished ? ` (-${hintPenalty} XP)` : ''}`] as [string, string]] : [])] })}
          <div className="px-[15px] pb-[18px] pt-2 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-5">
            {leftTab === 'task' && (
              <>
                {updated && <div className="mb-4">{noteBox('This exercise was updated. Please do it again.')}</div>}
                {boss(story.bossMessage)}
                <p className="mb-[3px] mt-[18px] text-right text-[13px]" style={{ color: T.muted }}>You asked Claude</p>
                <div className="mb-5 ml-auto w-fit max-w-[86%] whitespace-pre-wrap px-[14px] py-[10px]" style={{ background: page, borderRadius: '14px 14px 4px 14px' }}>{story.prompt}</div>
                <div className="mb-[18px] flex gap-[11px]">
                  <span className="mx-[5px]"><ClaudeLogo size={26} /></span>
                  <div className="min-w-0">
                    <p className="whitespace-pre-wrap">{story.reply}</p>
                    <p className="mt-2">I have written it for you in the editor. Run it to see the result.</p>
                  </div>
                </div>
                <p className="text-[13px]" style={{ color: T.muted }}>Sample reply, written for this exercise.</p>
              </>
            )}
            {leftTab === 'data' && (
              <ul className="list-disc space-y-[3px] rounded-xl py-3 pl-[34px] pr-[15px]" style={{ background: page, color: T.muted }}>
                {story.dataNotes.map(t => <li key={t}>{t}</li>)}
              </ul>
            )}
            {leftTab === 'hints' && (
              <>
                {allHints.slice(0, hints).map(t => <p key={t} className="mb-[10px] rounded-xl px-[15px] py-[13px]" style={{ background: page }}>{t}</p>)}
                {story.checkQuery && hints > allHints.length && (
                  <div className="mb-[10px] rounded-xl px-[15px] py-[13px]" style={{ background: page }}>
                    <p>Here is a check you can run.</p>
                    <pre className="my-[10px] whitespace-pre-wrap font-mono text-[13px] leading-[1.5]">{story.checkQuery}</pre>
                    {Btn({ onClick: () => { putInEditor(story.checkQuery!); void run(story.checkQuery!); }, children: 'Put this in the editor' })}
                  </div>
                )}
                {hints < allHints.length + (story.checkQuery ? 1 : 0)
                  && Btn({ onClick: () => setHints(h => h + 1), children: hints < allHints.length ? 'Show another hint' : 'Show a check I can run' })}
              </>
            )}
          </div>
          <div aria-live="polite" className="flex-none px-[15px] pb-[18px] pt-[15px] md:max-h-[62%] md:flex-initial md:overflow-y-auto md:px-5" style={{ borderTop: `1px solid ${soft}`, color: T.muted }}>
            {view ? dock(view)
              : loadError ? <>{noteBox(loadError)}<div className="mt-3">{Btn({ onClick: load, children: 'Try again' })}</div></>
              : <p className="flex items-center gap-2"><CircleNotch weight="bold" className="h-4 w-4 animate-spin" />Loading your progress</p>}
          </div>
        </section>

        <div className={`${pane === 'task' ? 'hidden' : 'flex'} min-h-0 min-w-0 flex-1 flex-col gap-2 md:flex`}>
          {/* ---- Editor ---- */}
          <section aria-label="Editor" className={`${paneClass('editor')} min-h-0 flex-1 flex-col overflow-hidden rounded-2xl md:flex md:flex-[1_1_46%]`} style={{ background: card }}>
            <div className="m-2 flex h-12 flex-none items-center rounded-xl pl-3 pr-2" style={{ background: page }}>
              <b className="flex-1 font-mono text-[13px] font-semibold">query.sql</b>
              {!finished && (
                <button type="button" onClick={() => putInEditor(story.query)} aria-label="Put the first query back" title="Put the first query back"
                  className="grid h-9 w-9 place-items-center rounded-[9px] hover:opacity-80 md:h-8 md:w-8" style={{ background: soft }}>
                  <ArrowCounterClockwise weight="bold" className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1">
              <CodeMirrorEditor key={`${editorKey}:${isDark}:${tables.length}`} value={query} onChange={setQuery} isDark={isDark} bg={card} accentColor={BLUE} schema={schema} />
            </div>
            <div className="flex flex-none flex-wrap justify-end gap-[9px] px-[14px] pb-[13px] pt-[10px]">
              {view?.ran && view.step < 4 && !finished && (
                <span className="mr-auto">{Btn({ onClick: () => { setAskSolution(true); setPane('task'); }, disabled: !!busy, children: 'View solution' })}</span>
              )}
              {Btn({ main: !fixing, onClick: () => run(), disabled: !runtime || !view || !!busy, children: <>{busy === 'run' ? <CircleNotch weight="bold" className="h-4 w-4 animate-spin" /> : <Play weight="bold" className="h-4 w-4" />}Run code</> })}
              {!finished && Btn({ main: fixing, onClick: submitFix, disabled: !fixing || !runtime || !!busy, title: fixing ? undefined : 'Finish the steps on the left first', children: <>{busy === 'fix' && <CircleNotch weight="bold" className="h-4 w-4 animate-spin" />}Submit fix</> })}
            </div>
          </section>

          {/* ---- Results ---- */}
          <section aria-label="Results" className={`${paneClass('results')} min-h-0 flex-1 flex-col overflow-hidden rounded-2xl md:flex md:flex-[1_1_54%]`} style={{ background: card }}>
            {Tabs({ label: 'Results', value: rightTab, onPick: t => (t === 'result' ? setRightTab(t) : void openTable(t)), items: [['result', tests ? 'test results' : 'query result'], ...tables.map(t => [t.tableName, t.tableName] as [string, string])] })}
            <div aria-live="polite" className="min-h-0 flex-1 overflow-auto px-[14px] pb-[14px] pt-[2px]">
              {sqlPrepareError ? noteBox(`The tables could not be loaded. ${sqlPrepareError}`)
                : !runtime ? <p className="flex items-center gap-2" style={{ color: T.muted }}><CircleNotch weight="bold" className="h-4 w-4 animate-spin" />Loading the tables</p>
                : rightTab !== 'result' ? <DataGrid result={samples[rightTab] ?? null} isDark={isDark} emptyMessage="Loading rows" format={showValue} />
                : error ? <pre className="whitespace-pre-wrap rounded-[11px] p-[13px] font-mono text-[13px] leading-[1.5]" style={{ background: badBg, color: bad }}>{error}</pre>
                : tests ? testResults(tests)
                : <DataGrid result={result} isDark={isDark} emptyMessage={result ? 'The query ran, but no rows came back.' : 'Run the query to see the result.'} format={showValue} />}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
