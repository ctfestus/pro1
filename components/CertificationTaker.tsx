'use client';

// A certification from start to finish: its page, the exam, the review and the result. This file
// keeps the state and the rules; the screens are in components/certification/. The exam fills the
// viewport with nothing around it (not the browser's Fullscreen API). Distinct from CourseTaker:
// no points, an enforced countdown that submits by itself, and a protection layer (blocks copy, cut,
// paste and right-click, stops text selection, and records leaving the tab).

import { useState, useEffect, useRef, useCallback } from 'react';
import { X, Clock, CircleNotch, ShieldWarning } from '@phosphor-icons/react';
import { CertificationLanding, type CertificationPage } from '@/components/certification/CertificationLanding';
import { ExamDialog } from '@/components/certification/ExamDialog';
import { ExamPythonExercise } from '@/components/certification/ExamPythonExercise';
import { ExamResult, type ExamOutcome } from '@/components/certification/ExamResult';
import { ExamReview } from '@/components/certification/ExamReview';
import { QuestionView } from '@/components/certification/QuestionView';
import { ExamStyles, examTheme } from '@/components/certification/exam-style';
import { DetailPageSkeleton } from '@/components/public-page/DetailPageSkeleton';
import { setImmersive } from '@/lib/immersive';
import { toPlainText } from '@/lib/plain-text';
import { useSessionToken } from '@/lib/use-session-token';
import { submitAtTimeUp } from '@/lib/exam-time-up';
import { fetchWithFreshSession, requestFailureMessage } from '@/lib/fresh-session-fetch';
import { supabaseSession } from '@/lib/fresh-session-supabase';
import type { CourseQuestion, PlaygroundData } from '@/lib/course-schema';

type Phase = 'loading' | 'intro' | 'exam' | 'review' | 'result' | 'blocked';
type Proctor = { hidden: number; blur: number };

interface Props {
  certificationId: string;
  config: any;
  sessionToken?: string;
  isDark: boolean;
  /** The colour picked in the certification editor, for buttons, selected answers and the progress bar. */
  accentColor: string;
  /** Leaves the certification. */
  onExit: () => void;
  /** The page around it: the site's header and footer, and what the visitor may do. */
  page: CertificationPage;
}

/** Whether a question has an answer that counts. A code exercise counts once its output passed. */
function isAnswered(q: CourseQuestion, raw?: string): boolean {
  if (!raw) return false;
  if ((q as any).type !== 'python_exercise') return true;
  try { const p = JSON.parse(raw); return !!p?.passed && !p?.skipped && !p?.solutionViewed; } catch { return false; }
}

export default function CertificationTaker({ certificationId, config, sessionToken: initialSessionToken, isDark, accentColor, onExit, page }: Props) {
  const locked = page.noAccess || page.signedOut;
  // Kept current, so a session left open does not send an expired token.
  const sessionToken = useSessionToken(initialSessionToken);
  // Questions are NOT in config -- they are delivered by start-attempt (when the clock starts), so a
  // student cannot read them before the timer begins. config carries only metadata + questionCount.
  const timeLimitMin: number = Number(config?.timeLimit) || 0;
  const maxAttempts: number = Number(config?.maxAttempts) || 0;
  const retakeCooldownHours: number = Number(config?.retakeCooldownHours) || 0;
  const protect: boolean = config?.examProtection !== false;
  // Shared runnable-playground data (tables/DataFrames) reused across question playgrounds.
  const sharedPlayground: PlaygroundData = (config?.playgroundData && typeof config.playgroundData === 'object' && !Array.isArray(config.playgroundData)) ? config.playgroundData : {};

  const [phase, setPhase] = useState<Phase>('loading');
  const [questions, setQuestions] = useState<CourseQuestion[]>([]);
  const total = questions.length;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  // Practice mode: an ungraded, untimed, unprotected dry run. No attempt is recorded, no certificate
  // is issued, and no answer key is revealed -- just a score + per-skill breakdown at the end.
  const [isPractice, setIsPractice] = useState(false);
  const [canResume, setCanResume] = useState(false);
  // True when the student jumped from the review page to answer a still-unanswered question; after
  // saving they go straight back to review (they cannot wander into already-answered questions).
  const [returnToReview, setReturnToReview] = useState(false);
  const [result, setResult] = useState<ExamOutcome | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  // ISO time a fresh attempt becomes allowed again (retake cooldown); null when startable now.
  const [retakeAt, setRetakeAt] = useState<string | null>(null);
  // Set when starting is blocked because the student is enrolled in another unpassed certification;
  // confirming switches (abandons the other) and starts this one.
  const [switchPrompt, setSwitchPrompt] = useState<{ title: string } | null>(null);
  const [showNoAttempts, setShowNoAttempts] = useState(false);
  const [warning, setWarning] = useState('');
  // Only the exam fills the screen: hide global chrome (such as the PWA install prompt) for it.
  const fillsScreen = phase === 'exam' || phase === 'review' || phase === 'result';
  useEffect(() => {
    if (!fillsScreen) return;
    setImmersive(true);
    return () => setImmersive(false);
  }, [fillsScreen]);

  // Every question and screen opens at its top, however far down the one before was read.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || fillsScreen) window.scrollTo({ top: 0, behavior: 'instant' });
    opened.current = fillsScreen;
  }, [index, phase, fillsScreen]);

  const answersRef = useRef<Record<string, string>>({});
  const proctorRef = useRef<Proctor>({ hidden: 0, blur: 0 });
  const indexRef = useRef(0);
  const submittedRef = useRef(false);
  // Answers changed since the last save the server confirmed, and the saves waiting their turn.
  const unsavedRef = useRef(new Set<string>());
  // Every value this page has loaded or sent for an answer. The server replaces a recorded answer only
  // if it is one of these, so a newer one from another tab is kept.
  const knownRef = useRef<Record<string, string[]>>({});
  const attemptRef = useRef('');
  // Set once the server says this page is behind another one, or its attempt is over.
  const outdatedRef = useRef(false);
  const timeUpRef = useRef(false);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  // Why the server no longer takes answers, once it says so.
  const [closed, setClosed] = useState<'' | 'time_expired' | 'no_active_attempt' | 'newer_answer'>('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Server-computed seconds left on a resumed attempt (from started_at + time_limit). Seeds the
  // countdown so a refresh cannot regain time; null on a fresh start (uses the full limit).
  const resumeRemainingRef = useRef<number | null>(null);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { indexRef.current = index; }, [index]);

  // Retake cooldown, for the intro CTA: blocked until `retakeAt`, with a friendly local time.
  const retakeBlocked = !!retakeAt && Date.parse(retakeAt) > Date.now();
  const retakeWhen = retakeAt ? new Date(retakeAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';

  const api = useCallback((action: string, extra: Record<string, any> = {}) =>
    fetchWithFreshSession('/api/certification-attempt', { action, certification_id: certificationId, ...extra },
      supabaseSession(undefined, () => sessionToken)), [certificationId, sessionToken]);

  // -- Initial load: resume / blocked / already-passed --
  useEffect(() => {
    // A locked viewer has no attempts to resume, and get-progress would refuse them anyway.
    if (locked) { setPhase('intro'); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await api('get-progress');
        const d = await res.json();
        if (cancelled) return;
        if (d.hasPassed || d.cert?.id) {
          setResult({ score: d.passingAttempt?.score ?? 100, passed: true, certId: d.cert?.id });
          setPhase('result');
          return;
        }
        const completed = Number(d.attemptCount ?? 0);
        // An in-progress attempt means "resume" -- but the actual questions/answers/clock are loaded
        // by start-attempt when the student clicks Resume, not here.
        if (d.progress) {
          setCanResume(true);
          setAttemptsLeft(maxAttempts > 0 ? Math.max(0, maxAttempts - completed) : null);
          setPhase('intro');
          return;
        }
        if (maxAttempts > 0 && completed >= maxAttempts) {
          // Attempt eligibility does not remove access to the certification
          // overview. The start action will explain the limit when requested.
          setAttemptsLeft(0);
          setPhase('intro');
          return;
        }
        if (d.retakeAt) setRetakeAt(d.retakeAt);
        setAttemptsLeft(maxAttempts > 0 ? Math.max(0, maxAttempts - completed) : null);
        setPhase('intro');
      } catch {
        if (!cancelled) setPhase('intro');
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentQuestion = questions[index];

  // -- Submit (server re-scores) --
  const submitAnswers = useCallback(async (finalAnswers: Record<string, string>, replaces?: Record<string, string[]>) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    // Practice: grade statelessly (no attempt, no certificate); reveals only a score + skill breakdown.
    if (isPractice) {
      setSubmitting(true);
      setSubmitError('');
      try {
        const res = await api('grade-practice', { answers: answersRef.current, questionIds: questions.map(qq => qq.id) });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'Failed to grade practice.');
        setResult({ score: d.score ?? 0, passed: !!d.passed, passmark: d.passmark, correctQuestions: d.correctQuestions, totalQuestions: d.totalQuestions, skills: Array.isArray(d.skills) ? d.skills : [], review: Array.isArray(d.review) ? d.review : [], practice: true });
        setPhase('result');
      } catch (err: any) {
        submittedRef.current = false;
        setSubmitError(err?.message || 'Could not grade your practice run.');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    // Preview (owner/admin/instructor/staff) has no attempt and is never scored.
    if (isPreview) {
      setResult({ score: 0, passed: false });
      setPhase('result');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    let reason = '';
    try {
      const res = await api('complete-attempt', {
        attempt_id: attemptRef.current,
        current_question_index: total,
        final_answers: finalAnswers,
        replaces,
        proctor: proctorRef.current,
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) { reason = d.error || ''; throw new Error('submit refused'); }
      // Nothing was scored: the attempt is over, or this page is out of date. There is no result to show.
      if (d.ignored) { outdatedRef.current = true; setClosed(d.ignored); return; }
      setResult({ score: d.score ?? 0, passed: !!d.passed, certId: d.certId, passmark: d.passmark, correctQuestions: d.correctQuestions, totalQuestions: d.totalQuestions, skills: Array.isArray(d.skills) ? d.skills : [] });
      setPhase('result');
    } catch (err) {
      submittedRef.current = false;
      setSubmitError(reason || requestFailureMessage(err, 'Your exam could not be submitted.'));
    } finally {
      setSubmitting(false);
    }
  }, [api, total, isPreview, isPractice, questions]);
  // The learner's own submit sends every answer on the page.
  const submit = useCallback(() => submitAnswers(answersRef.current), [submitAnswers]);

  // -- Enforced timer --
  useEffect(() => {
    // Only answers the server does not have yet are sent, so an old page cannot replace newer ones.
    const timeUp = async () => {
      if (isPreview) { submit(); return; }
      if (timeUpRef.current) return;
      timeUpRef.current = true;
      await submitAtTimeUp({
        save: () => sendProgress(answersRef.current, indexRef.current),
        isOutdated: () => outdatedRef.current,
        submit: () => {
          const unsaved = Object.entries(answersRef.current).filter(([id]) => unsavedRef.current.has(id));
          return submitAnswers(Object.fromEntries(unsaved), Object.fromEntries(unsaved.map(([id]) => [id, knownRef.current[id] ?? []])));
        },
      });
      timeUpRef.current = false;
    };
    if ((phase !== 'exam' && phase !== 'review') || !timeLimitMin || isPractice) return;
    // Resume uses the server-computed remaining seconds; a fresh start uses the full limit.
    setTimeLeft(prev => (prev === null ? (resumeRemainingRef.current ?? timeLimitMin * 60) : prev));
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null || prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          timeUp();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLimitMin]);

  const flashWarning = useCallback((msg: string) => {
    setWarning(msg);
    if (warnTimer.current) clearTimeout(warnTimer.current);
    warnTimer.current = setTimeout(() => setWarning(''), 3200);
  }, []);

  // -- Protection layer: active only during the exam (never in practice) --
  useEffect(() => {
    if ((phase !== 'exam' && phase !== 'review') || !protect || isPractice) return;
    const block = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const onVisibility = () => { if (document.hidden) { proctorRef.current.hidden++; flashWarning('Leaving the exam is recorded.'); } };
    const onBlur = () => { proctorRef.current.blur++; };
    document.addEventListener('copy', block, true);
    document.addEventListener('cut', block, true);
    document.addEventListener('paste', block, true);
    document.addEventListener('contextmenu', block, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('copy', block, true);
      document.removeEventListener('cut', block, true);
      document.removeEventListener('paste', block, true);
      document.removeEventListener('contextmenu', block, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [phase, protect, isPractice, flashWarning]);

  // Resolves to whether the answers were recorded, and throws when the save failed. Saves go one at a
  // time, so an older one cannot land last.
  const sendProgress = useCallback((nextAnswers: Record<string, string>, nextIndex: number): Promise<boolean> => {
    const save = saveQueue.current.then(async () => {
      const changed = [...unsavedRef.current];
      const replaces = Object.fromEntries(changed.map(id => [id, knownRef.current[id] ?? []]));
      for (const id of changed) if (id in nextAnswers) knownRef.current[id] = [...replaces[id], nextAnswers[id]];
      const res = await api('save-progress', { attempt_id: attemptRef.current, current_question_index: nextIndex, answers: nextAnswers, proctor: proctorRef.current, replaces });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error('save refused');
      if (d.ignored) {
        if (d.ignored !== 'time_expired') outdatedRef.current = true;
        if (!submittedRef.current) setClosed(d.ignored);
        return false;
      }
      for (const id of changed) if (answersRef.current[id] === nextAnswers[id]) unsavedRef.current.delete(id);
      return true;
    });
    saveQueue.current = save.catch(() => {});
    return save;
  }, [api]);

  const saveProgress = useCallback((nextAnswers: Record<string, string>, nextIndex: number) => {
    if (isPractice || isPreview) return; // neither is persisted
    // A failed save stays marked as unsaved and goes again with the next one.
    sendProgress(nextAnswers, nextIndex).catch(() => {});
  }, [sendProgress, isPractice, isPreview]);

  const doStart = useCallback(async (doSwitch: boolean) => {
    setStartError('');
    if (!doSwitch && maxAttempts > 0 && attemptsLeft === 0) {
      setShowNoAttempts(true);
      return;
    }
    setStarting(true);
    try {
      // start-attempt is the ONLY place the attempt (and its started_at) is created and where the
      // questions are delivered -- so the clock starts exactly when the student gets the questions.
      const res = await api('start-attempt', doSwitch ? { switch: true } : {});
      const d = await res.json();
      if (!res.ok) {
        if (res.status === 403 && d.reason === 'no_attempts') {
          setAttemptsLeft(0);
          setShowNoAttempts(true);
          return;
        }
        if (res.status === 403) { setPhase('blocked'); return; }
        if (res.status === 409 && d.reason === 'already_passed') { setResult({ score: 100, passed: true }); setPhase('result'); return; }
        if (res.status === 429 && d.reason === 'cooldown') { setRetakeAt(d.retakeAt || null); setStartError(d.error || 'Retake is not available yet.'); return; }
        // Blocked: enrolled in another certification not yet passed. Offer to switch (abandon it).
        if (res.status === 409 && d.reason === 'other_unpassed') { setSwitchPrompt({ title: d.otherCertTitle || 'another certification' }); return; }
        setStartError(d.error || 'Could not start the exam.');
        return;
      }
      setSwitchPrompt(null);
      const loaded = Array.isArray(d.questions) ? d.questions : [];
      setQuestions(loaded);
      const savedAnswers = d.answers && typeof d.answers === 'object' ? d.answers : {};
      setAnswers(savedAnswers);
      answersRef.current = savedAnswers;
      unsavedRef.current.clear();
      knownRef.current = Object.fromEntries(Object.entries(savedAnswers).map(([id, value]) => [id, [value as string]]));
      attemptRef.current = d.attemptId || '';
      outdatedRef.current = false;
      const startIndex = Math.min(Number(d.currentIndex ?? 0), Math.max(0, loaded.length - 1));
      setIndex(startIndex);
      indexRef.current = startIndex;
      if (d.proctor && typeof d.proctor === 'object') proctorRef.current = { hidden: 0, blur: 0, ...d.proctor };
      resumeRemainingRef.current = typeof d.remainingSeconds === 'number' ? d.remainingSeconds : null;
      setIsPreview(!!d.preview);
      setTimeLeft(null); // re-seed from resumeRemainingRef in the timer effect
      submittedRef.current = false;
      setPhase('exam');
    } catch (err) {
      setStartError(requestFailureMessage(err, 'The exam could not be started.'));
    } finally {
      setStarting(false);
    }
  }, [api, attemptsLeft, maxAttempts]);
  // Buttons call this (no args); the switch-confirm modal calls doStart(true).
  const startExam = useCallback(() => doStart(false), [doStart]);

  // Leaving an exam goes back to its page, which reads the attempt again. Without the hash it opens at the top.
  const toCertification = useCallback(() => { window.location.href = window.location.pathname + window.location.search; }, []);
  const [showExit, setShowExit] = useState(false);
  const [leaving, setLeaving] = useState<'' | 'save' | 'end'>('');
  const [leaveError, setLeaveError] = useState('');
  const closeExit = useCallback(() => { setShowExit(false); setLeaveError(''); }, []);
  // Leave to resume later, with the answer on screen saved, or end the attempt: it counts as used and
  // frees the learner to start over or take a different certification.
  const leaveExam = async (how: 'save' | 'end') => {
    setLeaving(how);
    setLeaveError('');
    try {
      if (how === 'save') {
        if (!await sendProgress(answersRef.current, indexRef.current)) { setLeaving(''); setShowExit(false); return; }
      } else {
        await saveQueue.current;
        const res = await api('abandon-attempt', { attempt_id: attemptRef.current });
        if (!res.ok) throw new Error('end refused');
      }
      toCertification();
    } catch (err) {
      setLeaving('');
      setLeaveError(requestFailureMessage(err, how === 'end' ? 'The attempt could not be ended.' : 'Your answers could not be saved.'));
    }
  };

  const closeSwitch = useCallback(() => setSwitchPrompt(null), []);
  const closeNoAttempts = useCallback(() => { setShowNoAttempts(false); setPhase('intro'); }, []);

  // Practice: fetch a pooled/shuffled set (no attempt, no timer, no protection) and run it as a dry run.
  const startPractice = useCallback(async () => {
    setStartError('');
    setStarting(true);
    try {
      const res = await api('practice-questions');
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not start practice.');
      const loaded = Array.isArray(d.questions) ? d.questions : [];
      if (!loaded.length) throw new Error('No questions available to practice yet.');
      setIsPractice(true);
      setQuestions(loaded);
      setAnswers({}); answersRef.current = {};
      setIndex(0); indexRef.current = 0;
      setResult(null);
      setTimeLeft(null);
      submittedRef.current = false;
      setReturnToReview(false);
      setPhase('exam');
    } catch (err: any) {
      setStartError(err?.message || 'Could not start practice.');
    } finally {
      setStarting(false);
    }
  }, [api]);

  // Leave practice and return to the overview (practice records nothing).
  const exitPractice = useCallback(() => {
    submittedRef.current = false;
    setIsPractice(false);
    setQuestions([]);
    setAnswers({}); answersRef.current = {};
    setIndex(0); indexRef.current = 0;
    setResult(null);
    setReturnToReview(false);
    setPhase('intro');
  }, []);

  const setAnswer = useCallback((qid: string, value: string) => {
    unsavedRef.current.add(qid);
    setAnswers(prev => ({ ...prev, [qid]: value }));
  }, []);

  // Advance from a non-exercise question via the Continue button.
  const advance = useCallback(() => {
    // Fixing skipped questions from the review: move to the NEXT still-unanswered question, and only
    // go back to review once none remain (don't bounce back to review after every single one).
    if (returnToReview) {
      saveProgress(answersRef.current, indexRef.current);
      const nextUnanswered = questions.findIndex(qq =>
        !isAnswered(qq, answersRef.current[qq.id]));
      if (nextUnanswered >= 0 && nextUnanswered !== indexRef.current) { setIndex(nextUnanswered); return; }
      setReturnToReview(false);
      setPhase('review');
      return;
    }
    const next = indexRef.current + 1;
    // After the last question, go to the review/summary page (not straight to submit).
    if (next >= total) { saveProgress(answersRef.current, indexRef.current); setPhase('review'); return; }
    setIndex(next);
    saveProgress(answersRef.current, next);
  }, [total, saveProgress, returnToReview, questions]);

  // An exercise saves its result as soon as it is checked.
  const recordExercise = useCallback((qid: string, payload: any) => {
    unsavedRef.current.add(qid);
    setAnswers(prev => {
      const updated = { ...prev, [qid]: JSON.stringify(payload) };
      answersRef.current = updated;
      return updated;
    });
    saveProgress({ ...answersRef.current, [qid]: JSON.stringify(payload) }, indexRef.current);
  }, [saveProgress]);

  // --- Render ---
  if (phase === 'loading') return <DetailPageSkeleton sitePrimary={page.sitePrimary} />;

  const title: string = config?.title || 'Certification';
  const theme = examTheme(isDark);
  const site = { '--site': page.sitePrimary } as React.CSSProperties;
  const spinner = <CircleNotch size={16} weight="bold" className="animate-spin" />;

  if (phase === 'intro' || phase === 'blocked') {
    const noAttempts = showNoAttempts || phase === 'blocked';
    return (
      <CertificationLanding certificationId={certificationId} config={config} isDark={isDark} page={page} attemptsLeft={attemptsLeft} canResume={canResume}
        retakeWhen={retakeBlocked ? retakeWhen : ''} starting={starting} error={startError} onStart={startExam} onPractice={startPractice}>
        <ExamStyles accent={accentColor} />
        {switchPrompt && (
          <ExamDialog dark={isDark} title="Switch certification?" close={closeSwitch}
            action={<button type="button" className="ex-btn ex-pri" onClick={() => { setSwitchPrompt(null); doStart(true); }} disabled={starting}>{starting && spinner}Switch and start</button>}>
            <p>You are enrolled in <strong>{switchPrompt.title}</strong>, which you have not passed yet. You can work on only one certification at a time.</p>
            <p>Switching discards your progress there and starts <strong>{title}</strong> fresh.</p>
          </ExamDialog>
        )}
        {/* Attempt limits block starting the exam, not this page. */}
        {noAttempts && (
          <ExamDialog dark={isDark} title="No attempts remaining" close={closeNoAttempts} closeLabel="Return to certification">
            <p>You have used all {maxAttempts} attempt{maxAttempts === 1 ? '' : 's'} for this certification.</p>
            <p>You can still review its preparation, required learning, and exam information.</p>
          </ExamDialog>
        )}
      </CertificationLanding>
    );
  }

  if (phase === 'result' && result) {
    return (
      <div className={theme} style={site}>
        <ExamStyles accent={accentColor} />
        <div className="ex-page">
          <ExamResult result={result} title={title} passmark={result.passmark ?? config?.passmark ?? 70} isPreview={isPreview}
            attemptsLeft={attemptsLeft === null ? null : Math.max(0, attemptsLeft - 1)} maxAttempts={maxAttempts} retakeHours={retakeCooldownHours} starting={starting}
            // A finished attempt changes what can be done next, which the page reads again.
            onBackToCertification={result.practice ? exitPractice : toCertification} onPracticeAgain={startPractice} onLeave={onExit} />
        </div>
      </div>
    );
  }

  const answered = !!currentQuestion && isAnswered(currentQuestion, answers[currentQuestion.id]);
  const progress = phase === 'review' ? 100 : total > 0 ? (index / total) * 100 : 0;
  const clock = timeLeft === null ? '' : `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;
  // Practice and preview record nothing, so there is nothing to decide before leaving.
  const leave = () => { if (isPractice) exitPractice(); else if (isPreview) toCertification(); else setShowExit(true); };

  return (
    <div className={theme} style={site}>
      <ExamStyles accent={accentColor} />
      <div className={`ex-page${protect ? ' ex-lock' : ''}`}>
        <header className="ex-head">
          <div className="ex-in">
            <button type="button" className="ex-btn ex-plain" style={{ marginLeft: -10 }} onClick={leave} aria-label="Exit" title="Exit"><X size={20} weight="bold" /></button>
            <div className="ex-bar" role="progressbar" aria-label="Exam progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><div style={{ width: `${progress}%` }} /></div>
            {timeLeft !== null && <span className="ex-time" role="timer" aria-label="Time left" data-low={timeLeft <= 60}><Clock size={18} aria-hidden="true" />{clock}</span>}
          </div>
        </header>

        {warning && <div className="ex-toast" role="status"><span className="ex-up"><ShieldWarning size={18} aria-hidden="true" />{warning}</span></div>}

        {phase === 'review' ? (
          <ExamReview rows={questions.map(q => ({ id: q.id, text: toPlainText(String(q.question ?? '')).replace(/\s+/g, ' ').trim(), answered: isAnswered(q, answers[q.id]) }))}
            canAnswer={timeLeft === null || timeLeft > 0} submitting={submitting} error={closed ? '' : submitError}
            onAnswer={i => { setReturnToReview(true); setIndex(i); setPhase('exam'); }} onSubmit={submit} />
        ) : currentQuestion && (
          <>
            <main key={currentQuestion.id} className="ex-in ex-main ex-up">
              {(currentQuestion as any).type === 'python_exercise' ? (
                <ExamPythonExercise q={currentQuestion} dark={isDark} saved={answers[currentQuestion.id]} scored={!isPractice && !isPreview}
                  onAnswer={payload => recordExercise(currentQuestion.id, payload)}
                  onCheck={async output => {
                    const res = await api('check-python-answer', { question_id: currentQuestion.id, output });
                    const d = await res.json();
                    if (!res.ok) throw new Error(d.error || 'Failed to check answer.');
                    return { passed: !!d.passed, message: d.message || 'Output does not match the expected result.', proof: d.proof };
                  }} />
              ) : <QuestionView q={currentQuestion} value={answers[currentQuestion.id] ?? ''} onChange={v => setAnswer(currentQuestion.id, v)} dark={isDark} accent={accentColor} shared={sharedPlayground} />}
            </main>
            <footer className="ex-foot">
              <div className="ex-in">
                {submitError && !closed && <span role="alert" style={{ marginRight: 'auto', fontSize: 14, color: 'var(--bad)' }}>{submitError}</span>}
                {returnToReview && <button type="button" className="ex-btn ex-sec" onClick={() => { setReturnToReview(false); setPhase('review'); }}>Back to review</button>}
                {!answered && !returnToReview && <button type="button" className="ex-btn ex-sec" onClick={advance}>Skip</button>}
                {answered && <button type="button" className="ex-btn ex-pri" onClick={advance}>{returnToReview ? 'Save answer' : index >= total - 1 ? 'Review answers' : 'Continue'}</button>}
              </div>
            </footer>
          </>
        )}
      </div>

      {closed && (
        <ExamDialog dark={isDark} title={closed === 'time_expired' ? 'Time is up' : closed === 'newer_answer' ? 'This page is out of date' : 'This attempt has ended'} close={toCertification} closeLabel="Return to certification"
          action={closed === 'time_expired' && <button type="button" className="ex-btn ex-pri" onClick={submit} disabled={submitting}>{submitting && spinner}Submit exam</button>}>
          <p>{closed === 'time_expired'
            ? 'Answers saved before the time ended will be scored. Later answers do not count.'
            : closed === 'newer_answer'
              ? 'A newer answer was saved in another tab or on another device. Return to the certification and resume the exam to continue from it.'
              : 'It was submitted or ended earlier, so no more answers can be added to it.'}</p>
          {submitError && <p role="alert" style={{ color: 'var(--bad)' }}>{submitError}</p>}
        </ExamDialog>
      )}

      {showExit && !closed && (
        <ExamDialog dark={isDark} title="Leave the exam?" close={closeExit} busy={!!leaving}
          action={(
            <>
              <button type="button" className="ex-btn ex-pri ex-two" onClick={() => leaveExam('save')} disabled={!!leaving}>
                {leaving === 'save' ? spinner : 'Leave and come back later'}
                <small>{timeLimitMin > 0 ? 'Answers are saved. The timer keeps running.' : 'Answers are saved.'}</small>
              </button>
              <button type="button" className="ex-btn ex-end ex-two" onClick={() => leaveExam('end')} disabled={!!leaving}>
                {leaving === 'end' ? spinner : 'End this attempt'}
                <small>Answers are lost.{maxAttempts > 0 && ` ${attemptsLeft === 1 ? 'Your last' : 'One'} attempt is used.`}</small>
              </button>
            </>
          )}>
          {leaveError && <p role="alert" style={{ color: 'var(--bad)' }}>{leaveError}</p>}
        </ExamDialog>
      )}
    </div>
  );
}
