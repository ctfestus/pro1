'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  HEADLINE_KEY, emptyLearnerVersion, fixChecks, managerReply, scoreOf,
  type ChartMakeover, type LearnerVersion, type MakeoverAttempt, type MakeoverCheck, type MakeoverWork,
} from '@/lib/chart-makeover';
import { ChartScope } from '@/components/charts/parts';
import { MakeoverThumbs, Workspace } from './Workspace';
import { onAccent } from '@/lib/ve-accent';
import { HEAD_FONT, Tick, btn, makeoverTheme, type MakeoverTheme } from './shared';

// The learner's side of a chart makeover: fix the chart or dashboard in the workspace from the
// brief alone (a toast confirms each change that meets a check, as it is made), say the point in a
// headline, then submit for a score and the checklist. The editor's
// "Preview as a learner" shows the same, with nothing saved.

type Step = 'fix' | 'head' | 'done';
export interface Brief { from: string; role: string; msg: string; done: string }

export function CheckRow({ x, T, dark }: { x: MakeoverCheck; T: MakeoverTheme; dark: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderTop: `1px solid ${T.line}` }}>
      <span style={{ width: 20, height: 20, borderRadius: '50%', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', ...(x.pass ? { background: dark ? '#22c55e' : '#16a34a' } : { border: `2px solid ${dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.22)'}` }) }}>
        {x.pass && <Tick color="#ffffff" />}
      </span>
      <span style={{ fontSize: 14, lineHeight: '20px', color: x.pass ? T.head : T.text }}>{x.text}</span>
    </div>
  );
}

/** The bad version beside the learner's own (or the good version), as the editor and the result show it. */
export function BeforeAfter({ m, dark, after, lv, beforeLabel, afterLabel }: {
  m: ChartMakeover; dark: boolean; after: 'good' | 'learn'; lv?: LearnerVersion; beforeLabel: string; afterLabel: string;
}) {
  return (
    <ChartScope dark={dark}>
      <div className="cx-ch-2">
        <div><p className="cx-ch-c">{beforeLabel}</p><MakeoverThumbs m={m} which="bad" dark={dark} height={340} /></div>
        <div><p className="cx-ch-c">{afterLabel}</p><MakeoverThumbs m={m} which={after} lv={lv} dark={dark} height={340} hideRemoved /></div>
      </div>
    </ChartScope>
  );
}

export function LearnerFlow({ m, dark, accent, brief, passMark, preview, readOnly, saved, work, onWork, onSubmit, reviewHeadline, onExit, exitLabel }: {
  m: ChartMakeover;
  dark: boolean;
  /** The virtual experience's accent: the learner's side then takes the player's colours. */
  accent?: string;
  brief: Brief;
  passMark: number;
  /** The editor's preview: nothing is saved and any written headline counts. */
  preview?: boolean;
  /** Reviewing a submitted attempt: no preview note and no way to start over. */
  readOnly?: boolean;
  saved?: MakeoverAttempt | null;
  /** Work in progress from an earlier visit: it reopens on the fix step. */
  work?: MakeoverWork | null;
  /** Called as the learner works, so the player can save it. */
  onWork?: (w: MakeoverWork) => void;
  onSubmit?: (a: MakeoverAttempt) => void;
  /** The AI review of a written headline; resolves to whether it makes the point, with feedback. */
  /** The AI review of a written headline. `skipped` when the reviewer could not run: the headline is then left out of the
   *  score, so a reviewer fault never traps a learner. A spent daily limit throws instead (the limit working). */
  reviewHeadline?: (text: string) => Promise<{ pass: boolean; feedback: string; skipped?: boolean }>;
  onExit: () => void;
  exitLabel: string;
}) {
  const T = makeoverTheme(dark, !!accent);
  const [lv, setLv] = useState<LearnerVersion>(() => work?.version ?? saved?.version ?? emptyLearnerVersion());
  const [pick, setPick] = useState(work?.pick ?? saved?.pick ?? -1);
  const [write, setWrite] = useState(work?.write ?? saved?.write ?? '');
  const [step, setStep] = useState<Step>(saved && !work ? 'done' : 'fix');

  // Save the work as it changes; not on opening, when nothing has changed yet.
  const workKey = JSON.stringify([lv, pick, write]);
  const savedKey = useRef(workKey);
  useEffect(() => {
    if (!onWork || workKey === savedKey.current) return;
    savedKey.current = workKey;
    onWork({ version: lv, pick, write });
  }, [workKey, onWork, lv, pick, write]);
  const [result, setResult] = useState<MakeoverAttempt | null>(saved ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);

  const what = m.mode === 'dash' ? 'dashboard' : 'chart';
  const checks = fixChecks(m, lv);

  // A check newly met shows a short "Good fix" toast. Worked out while rendering, not in an effect:
  // React's pattern for state that follows other state.
  const passKey = checks.map(c => (c.pass ? '1' : '0')).join('');
  const [seenKey, setSeenKey] = useState(passKey);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  if (passKey !== seenKey) {
    const newly = checks.filter((c, i) => c.pass && seenKey[i] !== '1');
    setSeenKey(passKey);
    if (newly.length && step === 'fix') setToast(t => ({ id: (t?.id ?? 0) + 1, text: newly[newly.length - 1].text }));
  }
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  const headTitle = m.headline === 'pick' ? 'Choose the headline' : 'Write the headline';
  const stepDefs: [Step, string][] = [['fix', m.mode === 'one' ? 'Fix the chart' : 'Fix the dashboard'], ...(m.headline !== 'off' ? [['head', headTitle] as [Step, string]] : []), ['done', 'Result']];
  const idx = Math.max(0, stepDefs.findIndex(d => d[0] === step));

  async function submit() {
    // A submitted attempt is only looked at: nothing typed here may produce a new score.
    if (busy || readOnly) return;
    setError('');
    let head: MakeoverCheck[] = [], feedback: string | undefined;
    if (m.headline === 'pick') head = [{ text: 'Picked the right headline', pass: pick === m.right, key: HEADLINE_KEY }];
    if (m.headline === 'write') {
      if (preview || !reviewHeadline) head = [{ text: 'Headline makes the point (AI review; in this preview any headline counts)', pass: write.trim().length > 0, key: HEADLINE_KEY }];
      else {
        setBusy(true);
        try {
          const r = await reviewHeadline(write.trim());
          head = r.skipped ? [] : [{ text: 'Headline makes the point (AI review)', pass: r.pass, key: HEADLINE_KEY }];
          feedback = r.feedback;
        } catch (e) {
          setBusy(false);
          setError(e instanceof Error && e.message ? e.message : 'The headline review could not run. Please try again in a moment.');
          return;
        }
        setBusy(false);
      }
    }
    const all = [...checks, ...head];
    // With the headline the only check, a review that could not run leaves nothing to mark: an empty
    // score would read as 100%. Stay on the headline so the learner can try again.
    if (!all.length) {
      setError('The headline review could not run, so there is nothing to mark yet. Please try again in a moment.');
      return;
    }
    const score = scoreOf(all);
    const attempt: MakeoverAttempt = { version: lv, pick, write: write.trim(), score, passed: score >= passMark, checks: all, ...(feedback ? { headlineFeedback: feedback } : {}) };
    setResult(attempt);
    setToast(null);
    setStep('done');
    if (!preview) onSubmit?.(attempt);
  }

  // Try again after a review: back to fixing, from the learner's own version, with the headline kept.
  const tryAgain = () => { setToast(null); setResult(null); setStep('fix'); setError(''); };
  const reset = () => { setToast(null); setLv(emptyLearnerVersion()); setPick(-1); setWrite(''); setResult(null); setStep('fix'); setError(''); setRound(r => r + 1); };

  const card: React.CSSProperties = { background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 };
  const h2: React.CSSProperties = { fontFamily: HEAD_FONT, fontSize: 19, fontWeight: 900, color: T.head, marginBottom: 4 };
  const body: React.CSSProperties = { fontSize: 14, lineHeight: '21px', color: T.text, maxWidth: 760 };
  const hint: React.CSSProperties = { fontSize: 12.5, lineHeight: '18px', color: T.faint };
  const acc = accent || '#3E93FF';
  const primary: React.CSSProperties = { ...btn, minHeight: 44, padding: '0 18px', background: acc, color: onAccent(acc) };
  const secondaryBtn: React.CSSProperties = { ...btn, minHeight: 40, padding: '0 14px', fontSize: 13, background: T.input, color: T.head };
  const footRow: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 };
  const note: React.CSSProperties = { fontSize: 13.5, lineHeight: '20px', color: T.text, background: T.input, borderRadius: 12, padding: '12px 14px' };
  const stepOn = acc;
  const passedN = result ? result.checks.filter(x => x.pass).length : 0;
  const reply = result ? managerReply(m, result) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div role="status" aria-live="polite" style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 120, pointerEvents: 'none' }}>
        {toast && step === 'fix' && (
          <div key={toast.id} style={{ display: 'flex', alignItems: 'center', gap: 12, maxWidth: 'min(440px, calc(100vw - 32px))', background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '12px 16px', boxShadow: `0 8px 24px rgba(0,0,0,${dark ? 0.5 : 0.14})` }}>
            <span style={{ flex: 'none', width: 28, height: 28, borderRadius: '50%', background: dark ? 'rgba(74,222,128,0.16)' : '#DCFCE7', color: T.green, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Tick size={14} width={28} /></span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: T.head }}>Good fix</span>
              <span style={{ fontSize: 13, lineHeight: '18px', color: T.text }}>{toast.text}</span>
            </div>
          </div>
        )}
      </div>
      {preview && !readOnly && <div style={{ fontSize: 13.5, lineHeight: '20px', color: T.text, background: T.soft, borderRadius: 12, padding: '12px 14px' }}>You are seeing this task as a learner will. It uses the bad version, good version, checks and brief you set, and nothing you do here changes the task.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {stepDefs.map(([id, label], i) => {
          const now = i === idx, done = i < idx;
          // Submit is reached by submitting, never by clicking ahead.
          const can = id !== 'done' || !!result;
          return (
            <button key={id} type="button" onClick={() => { if (can) setStep(id); }} aria-current={now ? 'step' : undefined}
              style={{ display: 'flex', alignItems: 'center', textAlign: 'left', background: 'transparent', border: 0, borderTop: `2px dashed ${i <= idx ? stepOn : (dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)')}`, borderRadius: 0, padding: '12px 0', cursor: can ? 'pointer' : 'default', fontFamily: 'inherit' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, background: now ? stepOn : done ? (dark ? '#22c55e' : '#16a34a') : T.input, color: now ? onAccent(stepOn) : done ? '#ffffff' : T.faint }}>{i + 1}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: now ? T.head : T.text }}>{label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {step === 'fix' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: brief.done ? 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' : undefined, gap: '14px 40px' }}>
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 600, color: T.faint }}>Message from {[brief.from, brief.role].filter(Boolean).join(', ')}</p>
              <p style={{ ...body, margin: 0, fontSize: 15, lineHeight: '23px', whiteSpace: 'pre-line' }}>{brief.msg}</p>
            </div>
            {brief.done && <div>
              <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 600, color: T.faint }}>You are done when</p>
              <p style={{ ...body, margin: 0, fontSize: 15, lineHeight: '23px' }}>{brief.done}</p>
            </div>}
          </div>
          <Workspace key={round} m={m} surface="learn" dark={dark} accent={accent} lv={lv} setLv={f => setLv(f)}
            onReset={readOnly ? undefined : () => { if (window.confirm(`Start again from the ${what} you were sent? Your changes will be lost.`)) reset(); }} />
          <div style={footRow}>
            <span style={hint}>{[m.mode === 'dash' && !readOnly && 'Drag visuals to arrange them, and remove the ones that do not help.', onWork && 'Your changes save as you go.'].filter(Boolean).join(' ')}</span>
            {m.headline === 'off'
              ? (readOnly ? <span /> : <button type="button" data-tour="next" onClick={submit} disabled={busy} style={primary}>Submit</button>)
              : <button type="button" data-tour="next" onClick={() => setStep('head')} style={primary}>Next: the headline</button>}
          </div>
        </>
      )}

      {step === 'head' && m.headline !== 'off' && (
        <div style={card}>
          <div style={h2}>{headTitle}</div>
          <div style={body}>{m.headline === 'pick' ? `Pick the headline that best says what your ${what} shows.` : `Write one sentence that says what your ${what} shows.`}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: '20px 36px', alignItems: 'center', marginTop: 8 }}>
          <div><MakeoverThumbs m={m} which="learn" lv={lv} dark={dark} hideRemoved height={330} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {m.headline === 'pick' && (
            <div role="radiogroup" aria-label="Headlines" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {m.heads.map((text, i) => {
                const on = pick === i;
                return (
                  <button key={i} type="button" role="radio" aria-checked={on} disabled={readOnly} onClick={() => setPick(i)}
                    style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', background: T.card, border: 0, boxShadow: on ? `inset 0 0 0 2px ${stepOn}` : `inset 0 0 0 1px ${T.line}`, borderRadius: 8, padding: '14px 14px', cursor: readOnly ? 'default' : 'pointer', fontSize: 15, fontWeight: 600, color: T.head, fontFamily: 'inherit' }}>
                    <span style={{ width: 20, height: 20, borderRadius: '50%', border: `2px solid ${on ? stepOn : T.faint}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxSizing: 'border-box' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: on ? stepOn : 'transparent' }} />
                    </span>
                    <span>{text}</span>
                  </button>
                );
              })}
            </div>
          )}
          {m.headline === 'write' && (
            <>
              <label style={{ fontSize: 13, fontWeight: 700, color: T.head }} htmlFor="mk-head">Your headline</label>
              <textarea id="mk-head" rows={2} value={write} maxLength={300} readOnly={readOnly} onChange={e => setWrite(e.target.value)} placeholder="Say the one thing the chart shows"
                style={{ borderRadius: 8, border: `1px solid ${T.line}`, background: T.input, color: T.head, fontSize: 14, lineHeight: '21px', padding: '10px 12px', resize: 'vertical', fontFamily: 'inherit' }} />
              {!readOnly && <div style={hint}>The AI review compares your headline with the point the manager wants made.</div>}
            </>
          )}
          </div>
          </div>
          {error && <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: dark ? '#f1707b' : '#C4314B' }}>{error}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={() => setStep('fix')} style={secondaryBtn}>Back</button>
            {!readOnly && <button type="button" onClick={submit} disabled={busy || (m.headline === 'pick' ? pick < 0 : !write.trim())}
              style={{ ...primary, opacity: busy || (m.headline === 'pick' ? pick < 0 : !write.trim()) ? 0.5 : 1 }}>{busy ? 'Checking your headline' : 'Submit'}</button>}
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div style={card}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
            <div style={{ fontFamily: HEAD_FONT, fontSize: 52, lineHeight: 1, fontWeight: 900, color: T.head }}>{result.score}%</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: result.passed ? T.green : T.head }}>{result.passed ? 'Passed' : 'Not passed yet'}</span>
              <span style={hint}>{passedN} of {result.checks.length} checks met. The pass mark is {passMark}%.</span>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '8px 40px', alignItems: 'start', margin: '14px 0 6px' }}>
          <div>{result.checks.map((x, i) => <CheckRow key={i} x={x} T={T} dark={dark} />)}</div>
          {reply && (
            <div role="article" aria-label={`Reply from ${brief.from || 'your manager'}`} style={{ background: T.input, borderRadius: 12, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: T.faint }}>Reply from {[brief.from, brief.role].filter(Boolean).join(', ')}</div>
              <div style={body}>{reply.opening}{reply.headline ? ` ${reply.headline}` : ''}</div>
              {reply.works && <div style={body}>{reply.works}</div>}
              {reply.close && <div style={body}>{reply.close}</div>}
              <div style={body}>Best,</div>
            </div>
          )}
          </div>
          {result.headlineFeedback && <div style={note}>{result.headlineFeedback}</div>}
          <div style={{ marginTop: 14, paddingTop: 20, borderTop: `1px solid ${T.line}` }}>
            <BeforeAfter m={m} dark={dark} after="learn" lv={result.version} beforeLabel="What you were sent" afterLabel="Your version" />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            {!readOnly && <button type="button" onClick={tryAgain} style={result.passed ? secondaryBtn : primary}>Try again</button>}
            <button type="button" onClick={onExit} style={result.passed || readOnly ? primary : secondaryBtn}>{exitLabel}</button>
          </div>
        </div>
      )}
    </div>
  );
}
