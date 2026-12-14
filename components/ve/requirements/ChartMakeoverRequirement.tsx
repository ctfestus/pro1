'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChartBar } from '@phosphor-icons/react';
import { firstNameOf } from '@/components/ve/workplace';
import { LearnerFlow } from '@/components/ve/makeover/LearnerFlow';
import { MakeoverThumbs } from '@/components/ve/makeover/Workspace';
import { HEAD_FONT, btn, makeoverTheme } from '@/components/ve/makeover/shared';
import { normalizeLearnerVersion, normalizeMakeover, type MakeoverAttempt, type MakeoverWork } from '@/lib/chart-makeover';
import { AiReviewDailyLimitNotice } from '@/components/AiReviewUpgradePrompt';
import { refreshAiReviewEntitlement } from '@/lib/use-ai-review-entitlement';
import { onAccent } from '@/lib/ve-accent';
import type { RequirementProps, VeRequirementContext } from './types';
import { TaskHeader, taskTheme } from './TaskCard';

/** What the makeover task reads from its player; the assignment player builds just these. */
export type ChartMakeoverContext = Pick<VeRequirementContext,
  'isDark' | 'accentColor' | 'manager' | 'formId' | 'authHeader' | 'reviewMode' | 'previewMode'
  | 'progress' | 'setProgress' | 'saveProgress' | 'currentModId' | 'currentLesId' | 'entitlement'>;

/** A saved attempt, if the progress entry holds one. */
function savedAttempt(v: unknown): MakeoverAttempt | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, any>;
  if (typeof a.score !== 'number' || !Array.isArray(a.checks)) return null;
  return {
    version: normalizeLearnerVersion(a.version), pick: typeof a.pick === 'number' ? a.pick : -1, write: typeof a.write === 'string' ? a.write : '',
    score: a.score, passed: a.passed === true,
    checks: a.checks.filter((c: any) => c && typeof c.text === 'string').map((c: any) => ({ text: c.text, pass: c.pass === true, ...(typeof c.key === 'string' ? { key: c.key.slice(0, 80) } : {}) })),
    ...(typeof a.headlineFeedback === 'string' ? { headlineFeedback: a.headlineFeedback } : {}),
  };
}

/** Work in progress, if the progress entry holds some. */
function savedWork(v: unknown): MakeoverWork | null {
  if (!v || typeof v !== 'object') return null;
  const w = v as Record<string, any>;
  return { version: normalizeLearnerVersion(w.version), pick: typeof w.pick === 'number' ? w.pick : -1, write: typeof w.write === 'string' ? w.write : '' };
}

/** Chart makeover: the manager sends a chart or dashboard that does not work; the learner fixes it
 *  in the workspace, full screen; the checklist shows only after they submit. */
export function ChartMakeoverRequirement({ req, rowStyle, ctx }: Omit<RequirementProps, 'ctx' | 'qi'> & { ctx: ChartMakeoverContext }) {
  const { isDark, accentColor, manager, formId, authHeader, reviewMode, previewMode, progress, setProgress, saveProgress, currentModId, currentLesId, entitlement } = ctx;
  const m = useMemo(() => normalizeMakeover(req.makeover), [req.makeover]);
  const entry = progress[req.id] as (typeof progress)[string] & { makeover?: unknown; makeoverWork?: unknown } | undefined;
  const saved = useMemo(() => savedAttempt(entry?.makeover), [entry?.makeover]);
  const work = useMemo(() => savedWork(entry?.makeoverWork), [entry?.makeoverWork]);
  const [open, setOpen] = useState(false);
  const T = makeoverTheme(isDark, true);
  const first = firstNameOf(manager.name) || manager.name;
  const passMark = req.minScore === undefined || req.minScore === null || !Number.isFinite(Number(req.minScore)) ? 70 : Number(req.minScore);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Work in progress is saved a second after the last change, and at once when the learner leaves
  // the workspace. Submitting clears it.
  const pending = useRef<MakeoverWork | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const writeWork = (w: MakeoverWork) => setProgress(prev => {
    const next = { ...prev, [req.id]: { ...prev[req.id], completed: !!prev[req.id]?.completed, makeoverWork: w } };
    saveProgress(next, currentModId, currentLesId);
    return next;
  });
  const saveWork = (w: MakeoverWork) => {
    pending.current = w;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { pending.current = null; writeWork(w); }, 1000);
  };
  const close = () => {
    clearTimeout(timer.current);
    if (pending.current) { const w = pending.current; pending.current = null; writeWork(w); }
    setOpen(false);
  };

  const submit = (a: MakeoverAttempt) => {
    if (reviewMode) return;
    clearTimeout(timer.current);
    pending.current = null;
    setProgress(prev => {
      // A task once passed stays done: a weaker later attempt is kept as the latest, but never reopens
      // the lesson (and the server would refuse to un-complete it anyway).
      const next = { ...prev, [req.id]: { ...prev[req.id], completed: !!prev[req.id]?.completed || a.passed, notes: `Score ${a.score}%`, makeover: a, makeoverWork: null } };
      saveProgress(next, currentModId, currentLesId);
      return next;
    });
  };

  async function reviewHeadline(text: string) {
    if (!formId) throw new Error('Save this experience before the headline can be reviewed.');
    // As the other AI reviews do: a spent daily limit stops the submit (the limit working), while any
    // other fault lets it through with the headline left unmarked, so a flaky reviewer never traps a learner.
    const skipped = { pass: false, skipped: true, feedback: 'The headline review could not run, so your headline was not marked this time.' };
    let res: Response;
    try {
      res = await fetch('/api/ve-answer-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ veId: formId, reqId: req.id, studentAnswer: text }),
      });
    } catch { return skipped; }
    const json = await res.json().catch(() => ({}));
    refreshAiReviewEntitlement();
    if (!res.ok && json?.code === 'daily_limit_reached') throw new Error(json.error || 'You have used your AI reviews for today. Try again tomorrow.');
    if (!res.ok) return skipped;
    return { pass: json.passed === true, feedback: [json.feedback, json.improvement].filter((s: unknown) => typeof s === 'string' && s).join(' ') };
  }

  // A task once passed stays complete, even when a later, weaker attempt is the one shown.
  const completed = !!entry?.completed;
  const doneText = saved ? (completed ? `Completed, latest attempt ${saved.score}%` : `Not passed yet, ${saved.score}%`) : null;
  const description = `Fix the ${m.mode === 'dash' ? 'dashboard' : 'chart'} ${first} sent, so it answers the question at a glance.`;

  const overlay = open && typeof document !== 'undefined' ? createPortal(
    <div role="dialog" aria-modal="true" aria-label={req.label || 'Chart makeover'} style={{ position: 'fixed', inset: 0, zIndex: 80, overflowY: 'auto', background: T.page }}>
      <div style={{ minHeight: '100vh', boxSizing: 'border-box', padding: '28px 20px 48px', fontFamily: 'var(--platform-body-font, Inter), system-ui, sans-serif', color: T.text }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 13, color: T.faint, marginBottom: 4 }}>Chart makeover for {first}</div>
              <h1 style={{ margin: 0, fontFamily: HEAD_FONT, fontSize: 28, lineHeight: '36px', fontWeight: 900, color: T.head }}>{req.label || 'Chart makeover'}</h1>
            </div>
            <button type="button" onClick={close} style={{ ...btn, minHeight: 44, padding: '0 18px', background: accentColor, color: onAccent(accentColor) }}>Back to the mission</button>
          </div>
          {m.headline === 'write' && !reviewMode && !entitlement.locked && entitlement.exhausted && (
            <AiReviewDailyLimitNotice accentColor={accentColor} isDark={isDark} resetsInSeconds={entitlement.resetsInSeconds} priceLabel={entitlement.priceLabel} limit={entitlement.limit} canUpgrade={entitlement.canUpgrade} upgradeUrl={entitlement.upgradeUrl} />
          )}
          <LearnerFlow m={m} dark={isDark} accent={accentColor} passMark={passMark} saved={saved} work={reviewMode ? null : work} onWork={reviewMode ? undefined : saveWork}
            brief={{ from: manager.name, role: [manager.title, manager.company].filter(Boolean).join(' at '), msg: req.description, done: m.done }}
            onSubmit={reviewMode ? undefined : submit} reviewHeadline={previewMode && !formId ? undefined : reviewHeadline}
            preview={reviewMode} readOnly={reviewMode} onExit={close} exitLabel="Back to the mission" />
        </div>
      </div>
    </div>,
    document.body,
  ) : null;

  return (
    <div style={rowStyle} className="px-4 sm:px-8 py-5">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <TaskHeader t={taskTheme(isDark, accentColor)} icon={<ChartBar weight="duotone" className="w-3.5 h-3.5" />} label={`Chart makeover - for ${first}`}
          title={req.label} description={description} done={doneText} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16, borderRadius: 16, background: T.card, border: `1px solid ${T.line}` }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: T.faint }}>Message from {manager.name}</div>
          <div style={{ fontSize: 14, lineHeight: '21px', color: T.text, whiteSpace: 'pre-line' }}>{req.description}</div>
          <div style={{ maxWidth: m.mode === 'one' ? 340 : 520, border: `1px solid ${T.line}`, borderRadius: 10, padding: 10, overflow: 'hidden' }}>
            <MakeoverThumbs m={m} which={work || saved ? 'learn' : 'bad'} lv={work?.version ?? saved?.version} dark={isDark} hideRemoved={!!(work || saved)} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 12.5, color: T.faint }}>{work ? 'Your changes are saved. Pick up where you left off.' : saved ? `Your version scored ${saved.score}%. The pass mark is ${passMark}%.` : 'It opens full screen, with the tools you need.'}</span>
            <button type="button" onClick={() => setOpen(true)}
              style={{ ...btn, height: 44, padding: '0 20px', borderRadius: 12, background: accentColor, color: onAccent(accentColor), fontSize: 14, fontWeight: 700 }}>
              {work && !reviewMode ? 'Carry on fixing' : saved ? (reviewMode ? 'Open the result' : 'Open your version') : `Fix the ${m.mode === 'dash' ? 'dashboard' : 'chart'}`}
            </button>
          </div>
        </div>
      </div>
      {overlay}
    </div>
  );
}
