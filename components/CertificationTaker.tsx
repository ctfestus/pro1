'use client';

// Chromeless, anti-copy-protected exam player for the `certifications` content type. "Full screen"
// here means the platform UI fills the viewport with no nav/sidebar/outline -- NOT the browser's
// Fullscreen API. Distinct from CourseTaker: no points/gamification, an enforced countdown that
// auto-submits, and a document-level protection layer (block copy/cut/paste/right-click + text
// selection, log tab-switch / blur). Reuses the CourseQuestion shape and the SQL/Python players.

import { CoverVideoHero } from '@/components/CoverVideoPlayer';
import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Clock, CircleNotch, CheckCircle, XCircle, ShieldWarning, Medal, Warning, Circle, Check, ListChecks, Sparkle, CaretRight, FileText, ArrowSquareOut, ChartBar, ImageSquare, Exam, Play, SignOut, Briefcase, Cpu, SealCheck, ArrowRight, ArrowsClockwise, Timer, ShieldCheck, PlayCircle, MonitorPlay, Target, Path, Eye } from '@phosphor-icons/react';
import { useSqlRuntime } from '@/lib/use-sql-runtime';
import SQLExercisePlayer from '@/components/sql-course/SQLExercisePlayer';
import PythonExercisePlayer from '@/components/sql-course/PythonExercisePlayer';
import { CertificationPlayground } from '@/components/CertificationPlayground';
import { CompareQuestion } from '@/components/CompareQuestion';
import { ChartFindQuestion, ChartFixQuestion } from '@/components/ChartQuestions';
import { ChartBuildQuestion } from '@/components/ChartBuildQuestion';
import { compareTables } from '@/lib/compare';
import { ScoreGauge } from '@/components/ScoreGauge';
import { DetailSkeleton } from '@/components/DetailSkeleton';
import { HoverPreviewCard } from '@/components/student/shared';
import { useHoverPreview } from '@/lib/use-hover-preview';
import Link from 'next/link';
import { useTenant } from '@/components/TenantProvider';
import { supabase } from '@/lib/supabase';
import { useSessionToken } from '@/lib/use-session-token';
import { resolveCoverUrl, heroSrcSet } from '@/lib/cloudinary-url';
import { ChartFixSample, ResultSample, ShareScene, SHARE_SCENE_CSS } from '@/components/certification/LandingSamples';
import { sanitizeQuestionContent, sanitizeRichText } from '@/lib/sanitize';
import { toPlainText } from '@/lib/plain-text';
import { setImmersive } from '@/lib/immersive';
import type { CourseQuestion, CertificationPrepItem, PlaygroundData } from '@/lib/course-schema';

// The code font the editor uses (JetBrains Mono, loaded in app/layout).
// Cover chips, as on the course page.
const HERO_CHIP: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 7, padding: '6px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.14)', backdropFilter: 'blur(6px)', color: '#fff', fontSize: 13, fontWeight: 600 };

const MONO = 'var(--font-mono),"JetBrains Mono","Fira Code",ui-monospace,monospace';

type Phase = 'loading' | 'intro' | 'exam' | 'review' | 'result' | 'blocked';
type Proctor = { hidden: number; blur: number };

interface Props {
  certificationId: string;
  slug?: string;
  config: any;
  studentName: string;
  studentEmail: string;
  sessionToken?: string;
  isDark: boolean;
  accentColor: string;
  logoUrl?: string;
  logoDarkUrl?: string;
  onExit: () => void;
  /** Viewer has no access yet: show the overview, but sell it instead of starting it. */
  locked?: boolean;
  /** CTA wording for a locked viewer, e.g. "Enroll with Basic". */
  unlockLabel?: string;
  /** Where that CTA goes: pricing for content they cannot open, sign-in for content they can. */
  unlockHref?: string;
  /** Rendered under the overview, e.g. more certifications to explore. */
  more?: React.ReactNode;
  /** A locked certification with plans on sale: the price card, which then holds the button. */
  priceCard?: React.ReactNode;
}

const isExerciseType = (t?: string) => t === 'sql_exercise' || t === 'python_exercise';

// Plain-text, truncated question text for the review summary list.
function shortText(html: string): string {
  const txt = String(html ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return txt.length > 90 ? `${txt.slice(0, 90)}...` : txt;
}

// A code exercise counts as answered only when its stored payload says it passed.
function exercisePassed(raw?: string): boolean {
  if (!raw) return false;
  try { const p = JSON.parse(raw); return !!p?.passed && !p?.skipped && !p?.solutionViewed; } catch { return false; }
}

export function CertificationResultSummary({ result, passmark, isPreview = false, theme, accentColor }: {
  result: { score: number; passed: boolean; passmark?: number; correctQuestions?: number; totalQuestions?: number; skills?: { id: string; name: string; correct: number; total: number; pct: number }[]; practice?: boolean };
  passmark: number;
  isPreview?: boolean;
  theme: { card: string; border: string; text: string; muted: string; track: string };
  accentColor: string;
}) {
  const skills = result.skills ?? [];
  const strengths = skills.filter(s => s.pct >= passmark);
  const gaps = skills.filter(s => s.pct < passmark);
  const hasBreakdown = !isPreview && skills.length > 0;
  const SkillBar = (s: { id: string; name: string; correct: number; total: number; pct: number }) => (
    <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
      <span style={{ flex: '0 0 130px', fontSize: 13, color: theme.text, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
      <div style={{ flex: 1, maxWidth: 240, position: 'relative', height: 7, borderRadius: 999, background: theme.track }}>
        <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${s.pct}%`, minWidth: s.pct > 0 ? 7 : 0, background: '#16a34a', borderRadius: 999 }} />
        <div title={`Pass mark ${passmark}%`} style={{ position: 'absolute', left: `${passmark}%`, top: -3, bottom: -3, width: 2, marginLeft: -1, background: theme.text, borderRadius: 2 }} />
      </div>
      <span style={{ flex: '0 0 auto', fontSize: 12.5, color: theme.muted, fontVariantNumeric: 'tabular-nums' }}>{s.pct}%</span>
    </div>
  );

  return (
    <>
      {result.passed || isPreview
        ? <CheckCircle weight="fill" className="w-14 h-14 mx-auto mb-4" style={{ color: accentColor }} />
        : <XCircle weight="fill" className="w-14 h-14 mx-auto mb-4" style={{ color: '#f43f5e' }} />}
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 6 }}>{isPreview ? 'Preview complete' : result.practice ? 'Practice complete' : result.passed ? 'Certification passed' : 'Not passed yet'}</h1>
      {result.practice && <p style={{ fontSize: 13, color: theme.muted, marginBottom: 10 }}>Practice run. Not graded, no certificate issued.</p>}
      {isPreview ? (
        <p style={{ fontSize: 15, color: theme.muted, marginBottom: 24 }}>This was a preview. Attempts taken here are not scored or recorded.</p>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
            <ScoreGauge score={result.score} passmark={passmark} passed={result.passed} track={theme.track} scoreColor={theme.text} mutedColor={theme.muted} tickColor={theme.text} width={200} />
          </div>
          <p style={{ fontSize: 14, color: theme.muted, marginTop: 4, marginBottom: hasBreakdown ? 20 : 24 }}>
            {result.correctQuestions != null && result.totalQuestions != null
              ? <>Scored <span style={{ color: theme.text, fontWeight: 700 }}>{result.correctQuestions} of {result.totalQuestions}</span> correct. Pass mark {passmark}%.</>
              : <>Your score: <span style={{ color: theme.text, fontWeight: 700 }}>{result.score}%</span> (pass mark {passmark}%)</>}
          </p>
        </>
      )}
      {hasBreakdown && (
        <div style={{ textAlign: 'left', marginBottom: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 24 }}>
          {strengths.length > 0 && <div><div style={{ fontSize: 13, fontWeight: 800, marginBottom: 12 }}>Strengths</div>{strengths.map(SkillBar)}</div>}
          {gaps.length > 0 && <div><div style={{ fontSize: 13, fontWeight: 800, marginBottom: 12 }}>Areas to improve</div>{gaps.map(SkillBar)}</div>}
        </div>
      )}
    </>
  );
}

export default function CertificationTaker({
  certificationId, slug, config, studentName, studentEmail, sessionToken: initialSessionToken,
  isDark, accentColor, logoUrl, logoDarkUrl, onExit, locked = false, unlockLabel = 'Enroll', unlockHref = '/pricing', more, priceCard,
}: Props) {
  // Kept current, so a session left open does not send an expired token.
  const sessionToken = useSessionToken(initialSessionToken);
  // Platform branding colours: the primary colours the cover-video banner and the exam's
  // confirmation borders (falling back to the brand colour, then the content accent).
  const { brandColor: tenantBrand, primaryColor: tenantPrimary } = useTenant();
  // This is a chromeless full-screen surface -- hide global chrome (e.g. the PWA
  // install prompt) for as long as the taker is mounted.
  useEffect(() => {
    setImmersive(true);
    return () => setImmersive(false);
  }, []);
  // Primary tenant colour for confirmation-popup borders (falls back to the content accent).
  const dialogBorder = tenantPrimary || tenantBrand || accentColor;
  // Questions are NOT in config -- they are delivered by start-attempt (when the clock starts), so a
  // student cannot read them before the timer begins. config carries only metadata + questionCount.
  const questionCount: number = Number(config?.questionCount) || 0;
  const practiceCount: number = Number(config?.practiceCount) || 0;
  const timeLimitMin: number = Number(config?.timeLimit) || 0;
  const maxAttempts: number = Number(config?.maxAttempts) || 0;
  const retakeCooldownHours: number = Number(config?.retakeCooldownHours) || 0;
  const protect: boolean = config?.examProtection !== false;
  // Foundation assets shown on the intro screen.
  const skillAreas: { id: string; name: string }[] = Array.isArray(config?.skillAreas) ? config.skillAreas : [];
  const studyGuide: { url: string; name: string } | null = config?.studyGuide?.url ? config.studyGuide : null;
  const posterUrl: string = config?.poster || '';
  const practiceTestUrl: string = config?.practiceTestUrl || '';
  const prepItems: CertificationPrepItem[] = Array.isArray(config?.prepItems) ? config.prepItems : [];
  // Shared runnable-playground data (tables/DataFrames) reused across question playgrounds.
  const sharedPlayground: PlaygroundData = (config?.playgroundData && typeof config.playgroundData === 'object' && !Array.isArray(config.playgroundData)) ? config.playgroundData : {};
  const sections: string[] = Array.isArray(config?.sections) ? config.sections : [];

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
  const [result, setResult] = useState<{ score: number; passed: boolean; certId?: string; passmark?: number; correctQuestions?: number; totalQuestions?: number; skills?: { id: string; name: string; correct: number; total: number; pct: number }[]; practice?: boolean; review?: { id: string; question: string; correct: boolean; correctAnswer: string; explanation: string; checks?: { name: string; ok: boolean; why: string }[] }[] } | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  // ISO time a fresh attempt becomes allowed again (retake cooldown); null when startable now.
  const [retakeAt, setRetakeAt] = useState<string | null>(null);
  // Set when starting is blocked because the student is enrolled in another unpassed certification;
  // confirming switches (abandons the other) and starts this one.
  const [switchPrompt, setSwitchPrompt] = useState<{ title: string } | null>(null);
  const [showNoAttempts, setShowNoAttempts] = useState(false);
  const [warning, setWarning] = useState('');
  // How many required-preparation items are published, so "See what to prepare" only shows
  // when there is something to scroll to.
  const [prepShown, setPrepShown] = useState(0);
  // On phones the How it works examples start folded, so the page is not mostly samples.
  const [openSamples, setOpenSamples] = useState<string[]>([]);

  // Escape closes the switch-certification dialog, as Cancel does.
  useEffect(() => {
    if (!switchPrompt) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSwitchPrompt(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [switchPrompt]);

  // Mobile layout switch. The component is styled inline, so responsive tweaks use this flag
  // instead of CSS breakpoints (640px matches Tailwind's sm).
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const answersRef = useRef<Record<string, string>>({});
  const proctorRef = useRef<Proctor>({ hidden: 0, blur: 0 });
  const indexRef = useRef(0);
  const submittedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Measured horizontal bounds of the progress bar track, so the question content can line up exactly
  // with the bar (which is inset by the exit button + timer).
  const barRef = useRef<HTMLDivElement>(null);
  const [contentPad, setContentPad] = useState<{ left: number; right: number }>({ left: 56, right: 56 });
  // Server-computed seconds left on a resumed attempt (from started_at + time_limit). Seeds the
  // countdown so a refresh cannot regain time; null on a fresh start (uses the full limit).
  const resumeRemainingRef = useRef<number | null>(null);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { indexRef.current = index; }, [index]);

  const t = isDark
    ? { dark: true, bg: '#17181E', card: '#1E1F26', cardHover: '#23242c', border: 'rgba(255,255,255,0.10)', text: '#f0f0f0', muted: '#8a8a93', track: 'rgba(255,255,255,0.08)', inlineCode: 'rgba(255,255,255,0.08)', warn: '#f59e0b', codeBg: '#0c0d12', codeBorder: 'rgba(255,255,255,0.10)', codeInk: '#e4e4e7', blankBg: 'rgba(255,255,255,0.06)', blankBorder: 'rgba(255,255,255,0.14)' }
    : { dark: false, bg: '#F2F5FA', card: '#ffffff', cardHover: '#f8fafc', border: 'rgba(15,23,42,0.09)', text: '#111827', muted: '#667085', track: '#e3e8ef', inlineCode: 'rgba(15,23,42,0.06)', warn: '#b45309', codeBg: '#f6f8fa', codeBorder: '#d0d7de', codeInk: '#1f2328', blankBg: '#ffffff', blankBorder: '#d0d7de' };
  // The exam follows the learner's theme, like the course and virtual experience players, code
  // panels included (light code uses the lesson editor's colours).

  // Retake cooldown, for the intro CTA: blocked until `retakeAt`, with a friendly local time.
  const retakeBlocked = !!retakeAt && Date.parse(retakeAt) > Date.now();
  const retakeWhen = retakeAt ? new Date(retakeAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';

  const api = useCallback((action: string, extra: Record<string, any> = {}) =>
    fetch('/api/certification-attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}) },
      body: JSON.stringify({ action, certification_id: certificationId, ...extra }),
    }), [certificationId, sessionToken]);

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
  const qType = (currentQuestion as any)?.type ?? 'multiple_choice';

  // The in-browser SQL engine (shared with the course player), loaded at the first SQL exercise.
  const { sqlRuntime, sqlPreparing, sqlPrepareError } = useSqlRuntime(questions, phase === 'exam' && qType === 'sql_exercise');

  // -- Submit (server re-scores) --
  const submit = useCallback(async () => {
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
    try {
      const res = await api('complete-attempt', {
        current_question_index: total,
        final_answers: answersRef.current,
        proctor: proctorRef.current,
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to submit.');
      setResult({ score: d.score ?? 0, passed: !!d.passed, certId: d.certId, passmark: d.passmark, correctQuestions: d.correctQuestions, totalQuestions: d.totalQuestions, skills: Array.isArray(d.skills) ? d.skills : [] });
      setPhase('result');
    } catch (err: any) {
      submittedRef.current = false;
      setSubmitError(err?.message || 'Could not submit your exam. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }, [api, total, isPreview, isPractice, questions]);

  // -- Enforced timer --
  useEffect(() => {
    if ((phase !== 'exam' && phase !== 'review') || !timeLimitMin || isPractice) return;
    // Resume uses the server-computed remaining seconds; a fresh start uses the full limit.
    setTimeLeft(prev => (prev === null ? (resumeRemainingRef.current ?? timeLimitMin * 60) : prev));
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null || prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          submit();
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

  const timerMounted = timeLeft !== null;

  // Match the question content's left/right to the progress bar track. The timer mounts just after the
  // exam starts, so observe the bar instead of relying only on the phase transition measurement.
  useEffect(() => {
    if (phase !== 'exam' && phase !== 'review') return;
    const measure = () => {
      // Use clientWidth (excludes the vertical scrollbar) so the right edge lines up with the bar,
      // which as a fixed element is laid out against the scrollbar-excluded viewport.
      const viewportWidth = document.documentElement.clientWidth;
      // On phones the bar is squeezed between the exit/timer/quit controls; aligning content to it
      // would leave a sliver of usable width. Use a plain fixed gutter instead.
      if (viewportWidth <= 640) { setContentPad({ left: 20, right: 20 }); return; }
      const r = barRef.current?.getBoundingClientRect();
      if (r) {
        const contentWidth = Math.min(r.width, 1000);
        const left = r.left + (r.width - contentWidth) / 2;
        setContentPad({ left: Math.round(left), right: Math.round(viewportWidth - left - contentWidth) });
      }
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const observer = typeof ResizeObserver !== 'undefined' && barRef.current ? new ResizeObserver(measure) : null;
    if (barRef.current) observer?.observe(barRef.current);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [phase, timerMounted]);

  const saveProgress = useCallback((nextAnswers: Record<string, string>, nextIndex: number) => {
    if (isPractice) return; // practice is not persisted
    api('save-progress', { current_question_index: nextIndex, answers: nextAnswers, proctor: proctorRef.current })
      .catch(() => {});
  }, [api, isPractice]);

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
      const startIndex = Math.min(Number(d.currentIndex ?? 0), Math.max(0, loaded.length - 1));
      setIndex(startIndex);
      indexRef.current = startIndex;
      if (d.proctor && typeof d.proctor === 'object') proctorRef.current = { hidden: 0, blur: 0, ...d.proctor };
      resumeRemainingRef.current = typeof d.remainingSeconds === 'number' ? d.remainingSeconds : null;
      setIsPreview(!!d.preview);
      setTimeLeft(null); // re-seed from resumeRemainingRef in the timer effect
      submittedRef.current = false;
      setPhase('exam');
    } catch {
      setStartError('Could not start the exam. Check your connection and try again.');
    } finally {
      setStarting(false);
    }
  }, [api, attemptsLeft, maxAttempts]);
  // Buttons call this (no args); the switch-confirm modal calls doStart(true).
  const startExam = useCallback(() => doStart(false), [doStart]);

  // Quit an in-progress exam: costs one attempt and discards progress (confirmed via the modal below),
  // then leave. Frees the student to start over or take a different certification.
  const [showQuit, setShowQuit] = useState(false);
  const [showExit, setShowExit] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const abandonExam = useCallback(async () => {
    setQuitting(true);
    try { await api('abandon-attempt'); } catch { /* leave regardless */ }
    onExit();
  }, [api, onExit]);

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
    setAnswers(prev => ({ ...prev, [qid]: value }));
  }, []);

  // Advance from a non-exercise question via the Continue button.
  const advance = useCallback(() => {
    // Fixing skipped questions from the review: move to the NEXT still-unanswered question, and only
    // go back to review once none remain (don't bounce back to review after every single one).
    if (returnToReview) {
      saveProgress(answersRef.current, indexRef.current);
      const nextUnanswered = questions.findIndex(qq =>
        !(isExerciseType((qq as any).type) ? exercisePassed(answersRef.current[qq.id]) : !!answersRef.current[qq.id]));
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

  // Exercise players record their own result then drive navigation through onNext.
  const recordExercise = useCallback((qid: string, payload: any) => {
    setAnswers(prev => {
      const updated = { ...prev, [qid]: JSON.stringify(payload) };
      answersRef.current = updated;
      return updated;
    });
    saveProgress({ ...answersRef.current, [qid]: JSON.stringify(payload) }, indexRef.current);
  }, [saveProgress]);

  // --- Render ---

  if (phase === 'loading') return <DetailSkeleton />;

  const protectStyle = protect ? (
    <style>{`.cert-noselect{user-select:none;-webkit-user-select:none;}
.cert-noselect input,.cert-noselect textarea,.cert-noselect [contenteditable],.cert-noselect .cm-editor,.cert-noselect .cm-content{user-select:text;-webkit-user-select:text;}`}</style>
  ) : null;

  if (phase === 'blocked') {
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ maxWidth: 460, width: '100%', textAlign: 'center', background: t.card, borderRadius: 24, padding: 32, border: `1px solid ${t.border}`, boxShadow: '0 24px 70px rgba(0,0,0,0.16)' }}>
          <Warning weight="duotone" className="w-12 h-12 mx-auto mb-4" style={{ color: '#f59e0b' }} />
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>No attempts remaining</h1>
          <p style={{ fontSize: 14, color: t.muted, marginBottom: 20 }}>You have used all {maxAttempts} attempt{maxAttempts === 1 ? '' : 's'} for this certification.</p>
          <button onClick={onExit} style={{ background: accentColor, color: '#ffffff', fontWeight: 600, fontSize: 14, padding: '10px 22px', borderRadius: 10 }}>Back</button>
        </div>
      </div>
    );
  }

  if (phase === 'result' && result) {
    const certUrl = result.certId ? `/certificate/${result.certId}` : null;
    const reportUrl = result.certId ? `/cert-report/${result.certId}` : null;
    const pm = result.passmark ?? config?.passmark ?? 70;
    const skills = result.skills ?? [];
    const hasBreakdown = !isPreview && skills.length > 0;
    return (
      <div style={{ minHeight: '100vh', background: t.bg, color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={{ maxWidth: hasBreakdown || (result.practice && (result.review?.length ?? 0) > 0) ? 720 : 520, width: '100%', textAlign: 'center', background: t.card, borderRadius: 28, padding: 'clamp(24px, 5vw, 44px)', border: `1px solid ${t.border}`, boxShadow: '0 28px 80px rgba(0,0,0,0.18)' }}>
          <CertificationResultSummary result={result} passmark={pm} isPreview={isPreview} theme={t} accentColor={accentColor} />

          {result.passed && certUrl && (
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <a href={certUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: accentColor, color: '#ffffff', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10 }}>
                <Medal weight="duotone" className="w-4 h-4" /> View certificate
              </a>
              {reportUrl && (
                <a href={reportUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: t.card, color: t.text, fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, border: `1px solid ${t.border}` }}>
                  <ChartBar weight="duotone" className="w-4 h-4" /> View report
                </a>
              )}
            </div>
          )}
          {result.practice && (result.review?.length ?? 0) > 0 && (
            <div style={{ textAlign: 'left', marginTop: 8, marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 12 }}>Review</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {result.review!.map((r, i) => (
                  <div key={r.id} style={{ background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      {r.correct
                        ? <CheckCircle weight="fill" className="w-4 h-4 flex-shrink-0" style={{ color: '#16a34a', marginTop: 2 }} />
                        : <XCircle weight="fill" className="w-4 h-4 flex-shrink-0" style={{ color: '#f43f5e', marginTop: 2 }} />}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: t.text }}>{i + 1}. {r.question}</div>
                        {r.checks ? (
                          // Build the chart: each fixed check, passed or not, with its reason.
                          <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {r.checks.map(c => (
                              <li key={c.name} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12.5, lineHeight: 1.45 }}>
                                {c.ok
                                  ? <CheckCircle weight="bold" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#16a34a', marginTop: 2 }} />
                                  : <XCircle weight="bold" className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#f43f5e', marginTop: 2 }} />}
                                <span><span style={{ fontWeight: 600, color: t.text }}>{c.name}.</span> <span style={{ color: t.muted }}>{c.why}</span></span>
                              </li>
                            ))}
                          </ul>
                        ) : !r.correct && r.correctAnswer && <div style={{ fontSize: 12.5, color: t.muted, marginTop: 4 }}>Correct answer: <span style={{ color: t.text }}>{r.correctAnswer}</span></div>}
                        {r.explanation && <div style={{ fontSize: 12.5, color: t.muted, marginTop: 4, lineHeight: 1.5 }}>{r.explanation}</div>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.practice ? (
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
              <button onClick={startPractice} disabled={starting} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: accentColor, color: '#ffffff', fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10 }}>
                {starting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />} Practice again
              </button>
              <button onClick={exitPractice} style={{ background: t.card, color: t.text, fontWeight: 700, fontSize: 14, padding: '11px 24px', borderRadius: 10, border: `1px solid ${t.border}` }}>Back to overview</button>
            </div>
          ) : (
            <div>
              <button onClick={onExit} style={{ marginTop: 12, color: t.muted, fontSize: 13, textDecoration: 'underline' }}>Back to certifications</button>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  if (phase === 'intro') {
    // The overview follows the course page: a cover banner, sections on the left and a sticky
    // card on the right, in the learner's theme with the certification accent for actions.
    const L = isDark
      ? { dark: true, bg: '#141414', card: '#1e1e1e', title: '#f0f0f0', body: '#bbbbbb', muted: '#8f8f8f', subtle: '#242424', divider: 'rgba(255,255,255,0.06)', nav: 'rgba(13,13,13,0.88)', navLine: 'rgba(255,255,255,0.08)', shadow: '0 0 0 1px rgba(255,255,255,0.06)', dash: 'rgba(255,255,255,0.18)', track: 'rgba(255,255,255,0.08)', warn: '#f59e0b', optLine: 'rgba(255,255,255,0.10)', barMuted: 'rgba(255,255,255,0.16)', scene: 'linear-gradient(135deg, #17202e, #1b2536)', sceneBlob: 'rgba(62,147,255,0.10)' }
      : { dark: false, bg: '#F8FAFC', card: '#ffffff', title: '#111111', body: '#333333', muted: '#666666', subtle: '#F6F8FB', divider: 'rgba(0,0,0,0.06)', nav: 'rgba(255,255,255,0.98)', navLine: 'rgba(0,0,0,0.07)', shadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px rgba(15,23,42,0.06)', dash: 'rgba(15,23,42,0.18)', track: '#e3e8ef', warn: '#b45309', optLine: 'rgba(15,23,42,0.09)', barMuted: '#d5dde8', scene: 'linear-gradient(135deg, #EEF5FF, #F7FAFF)', sceneBlob: 'rgba(62,147,255,0.10)' };
    const stepBg = `color-mix(in srgb, ${accentColor} 12%, transparent)`;
    const logo = isDark ? (logoDarkUrl || logoUrl) : (logoUrl || logoDarkUrl);
    const title = config?.title || 'Certification';
    const passmark = Number(config?.passmark ?? 70);
    const ctaLabel = retakeBlocked ? 'Retake not available yet' : canResume ? 'Resume exam' : 'Start exam';
    // The banner says the same as the side card, except a fresh start keeps the friendlier wording.
    const heroLabel = retakeBlocked || canResume ? ctaLabel : 'Get started';
    const cover = resolveCoverUrl(config?.coverImage);
    const isCareer = config?.certType === 'career';
    const showPractice = !locked && (practiceCount > 0 || !!practiceTestUrl);
    const showPrep = prepShown > 0 || showPractice;
    const overview: string = typeof config?.overview === 'string' && toPlainText(config.overview).trim() ? config.overview : '';
    const resources = [
      studyGuide ? { icon: FileText, title: 'Study guide', desc: 'View or download the PDF.', href: studyGuide.url } : null,
      practiceTestUrl ? { icon: ArrowSquareOut, title: 'Practice test', desc: 'Warm up before the real exam.', href: practiceTestUrl } : null,
      posterUrl ? { icon: ImageSquare, title: 'Poster', desc: 'View the certification poster.', href: posterUrl } : null,
    ].filter(Boolean) as { icon: any; title: string; desc: string; href: string }[];
    const sampleTheme = { dark: isDark, card: L.card, title: L.title, muted: L.muted, subtle: L.subtle, track: L.track, optLine: L.optLine, barMuted: L.barMuted, scene: L.scene, sceneBlob: L.sceneBlob };

    const section = { background: L.card, borderRadius: 14, padding: 24, boxShadow: L.shadow };
    const h2 = { margin: 0, fontSize: 22, lineHeight: '28px', fontWeight: 700 as const };
    const stepIcon = (Icon: any, last = false) => (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <span style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: stepBg, color: accentColor }}><Icon weight="duotone" style={{ width: 20, height: 20 }} /></span>
        {!last && <span style={{ flex: 1, width: 0, borderLeft: `2px dashed ${L.dash}`, margin: '6px 0' }} />}
      </div>
    );
    const sample = (key: string, node: React.ReactNode) => (!isMobile || openSamples.includes(key) ? node : (
      <button type="button" onClick={() => setOpenSamples(open => [...open, key])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, fontSize: 13.5, fontWeight: 600, color: accentColor }}>
        <Eye weight="duotone" style={{ width: 16, height: 16 }} /> See an example
      </button>
    ));
    const stepText = (heading: string, text: string) => (
      <>
        <h3 style={{ margin: '8px 0 4px', fontSize: 16, fontWeight: 700 }}>{heading}</h3>
        <p style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.55, color: L.muted }}>{text}</p>
      </>
    );
    const primaryBtn = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, padding: '0 22px', border: 0, borderRadius: 10, background: accentColor, color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', textDecoration: 'none' } as const;
    const softBtn = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, padding: '0 18px', border: 0, borderRadius: 10, background: L.subtle, color: L.title, fontSize: 14, fontWeight: 600, cursor: 'pointer', textDecoration: 'none' } as const;
    const startDisabled = starting || retakeBlocked;
    const heroText = (
      <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <span style={HERO_CHIP}>{isCareer ? <Briefcase weight="duotone" style={{ width: 16, height: 16 }} /> : <Cpu weight="duotone" style={{ width: 16, height: 16 }} />}{isCareer ? 'Career' : 'Technology'}</span>
          <span style={HERO_CHIP}><SealCheck weight="duotone" style={{ width: 16, height: 16 }} />Professional credential</span>
        </div>
        <div style={{ maxWidth: 680 }}>
          <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(28px,4vw,36px)', lineHeight: 1.2, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em', textWrap: 'balance' }}>{title}</h1>
          {config?.description && <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: 'rgba(255,255,255,0.82)' }}>{config.description}</p>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', marginTop: 18, color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: 600 }}>
          {questionCount > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ListChecks weight="duotone" style={{ width: 16, height: 16 }} />{questionCount} question{questionCount === 1 ? '' : 's'}</span>}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Clock weight="duotone" style={{ width: 16, height: 16 }} />{timeLimitMin ? `${timeLimitMin} min` : 'Untimed'}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Medal weight="duotone" style={{ width: 16, height: 16 }} />{passmark}% to pass</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 24 }}>
          {locked
            ? <Link href={unlockHref} className="cert-cta" style={primaryBtn}>{unlockLabel} <ArrowRight weight="bold" style={{ width: 15, height: 15 }} /></Link>
            : <button type="button" onClick={startExam} disabled={startDisabled} className="cert-cta" style={{ ...primaryBtn, opacity: startDisabled ? 0.6 : 1, cursor: startDisabled ? 'not-allowed' : 'pointer' }}>{starting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />}{heroLabel} <ArrowRight weight="bold" style={{ width: 15, height: 15 }} /></button>}
          <Link href="/certifications" style={{ ...primaryBtn, padding: '0 20px', background: 'rgba(255,255,255,0.14)', fontWeight: 600 }}>Explore all certifications</Link>
        </div>
        {!locked && retakeBlocked && <p style={{ margin: '12px 0 0', fontSize: 14, color: 'rgba(255,255,255,0.85)' }}>You can retake this certification on {retakeWhen}.</p>}
      </>
    );

    return (
      <div style={{ minHeight: '100vh', background: L.bg, color: L.title, fontSize: 14 }}>
        {protectStyle}
        <style>{`
          .cert-lift { transition: transform .18s ease; }
          .cert-lift:hover { transform: translateY(-3px); }
          .cert-cta { transition: transform .16s ease; }
          .cert-cta:hover:not(:disabled) { transform: translateY(-1px); }
          .cert-overview h1, .cert-overview h2 { margin: 18px 0 6px; font-size: 18px; line-height: 1.35; font-weight: 700; color: ${L.title}; }
          .cert-overview h3, .cert-overview h4 { margin: 16px 0 4px; font-size: 16px; line-height: 1.4; font-weight: 700; color: ${L.title}; }
          .cert-overview > :first-child { margin-top: 0; }
          .cert-overview blockquote { margin: 12px 0; padding: 4px 0 4px 14px; border-left: 3px solid ${L.dash}; color: ${L.muted}; }
          .cert-overview img { max-width: 100%; height: auto; border-radius: 10px; }
          .cert-overview.rich-preview a, .cert-overview.rich-preview a:hover { color: ${accentColor}; }
          @media (max-width: 900px) { .cert-side { order: -1; position: static !important; } }
          @media (prefers-reduced-motion: reduce) { .cert-lift, .cert-cta { transition: none; } .cert-lift:hover, .cert-cta:hover:not(:disabled) { transform: none; } }
          ${SHARE_SCENE_CSS}
        `}</style>

        <nav style={{ position: 'sticky', top: 0, zIndex: 30, height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '0 16px', background: L.nav, borderBottom: `1px solid ${L.navLine}`, backdropFilter: 'blur(14px)' }}>
          {logo ? <img src={logo} alt="" style={{ height: 28, maxWidth: '40vw', objectFit: 'contain' }} /> : <span style={{ fontWeight: 800, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>}
          <button type="button" onClick={onExit} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 44, padding: '0 12px', borderRadius: 8, color: L.muted, fontSize: 13 }}><X weight="bold" style={{ width: 14, height: 14 }} /> Exit</button>
        </nav>

        {config?.coverVideo ? (
          <CoverVideoHero video={config.coverVideo} poster={cover} color={tenantPrimary || accentColor}>{heroText}</CoverVideoHero>
        ) : (
          <header style={{ position: 'relative', overflow: 'hidden', background: '#0a0a0a', minHeight: 340, display: 'flex', alignItems: 'flex-end' }}>
            {cover
              ? <img src={cover} srcSet={heroSrcSet(config?.coverImage)} sizes="100vw" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', opacity: 0.55 }} />
              : <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 33%, transparent) 0%, #0a0a0a 70%)` }} />}
            <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.3) 55%, transparent 100%)' }} />
            <div style={{ position: 'relative', boxSizing: 'border-box', width: '100%', maxWidth: 1140, margin: '0 auto', padding: '40px 16px' }}>{heroText}</div>
          </header>
        )}

        <main style={{ maxWidth: 1140, margin: '0 auto', padding: '24px 16px 56px', display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {overview && (
              <section style={section}>
                <h2 style={{ ...h2, marginBottom: 10 }}>Overview</h2>
                <div className="rich-preview cert-overview" style={{ fontSize: 15, lineHeight: 1.65, color: L.body, overflowWrap: 'anywhere' }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(overview) }} />
              </section>
            )}

            <section style={section}>
              <h2 style={{ ...h2, marginBottom: 10 }}>What to expect</h2>
              <p style={{ margin: '0 0 10px', fontSize: 15, lineHeight: 1.65, color: L.body }}>
                {timeLimitMin ? `A ${timeLimitMin}-minute timed exam` : 'An untimed exam'} of {questionCount} question{questionCount === 1 ? '' : 's'}. You need {passmark}% to pass{maxAttempts > 0 ? `, with ${maxAttempts} attempt${maxAttempts === 1 ? '' : 's'} allowed.` : '.'}
                {retakeCooldownHours > 0 && maxAttempts !== 1 ? ` If you do not pass, you can retake after ${retakeCooldownHours} hour${retakeCooldownHours === 1 ? '' : 's'}.` : ''}
              </p>
              {sections.length > 0 && (
                <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.65, color: L.body }}>
                  {sections.length === 2 ? 'It has two sections: a Technical section and a Practical / Case study section.' : sections[0] === 'practical' ? 'This is a Practical / Case study exam.' : 'This is a Technical exam.'}
                </p>
              )}
              {protect && (
                <div style={{ display: 'flex', gap: 12, padding: '14px 16px', borderRadius: 12, background: 'rgba(245,158,11,0.12)', color: L.warn }}>
                  <ShieldWarning weight="duotone" style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: L.body }}>Protected exam: copying, pasting and right-click are disabled, leaving the tab is recorded, and the timer cannot be paused.</p>
                </div>
              )}
            </section>

            <section style={section}>
              <h2 style={{ ...h2, marginBottom: 4 }}>How it works</h2>
              <p style={{ margin: '0 0 22px', fontSize: 14, color: L.muted }}>From preparation to credential in four steps.</p>
              <div style={{ display: 'grid', gridTemplateColumns: '40px minmax(0, 1fr)', columnGap: 16 }}>
                {stepIcon(MonitorPlay)}
                <div style={{ paddingBottom: 26 }}>
                  {stepText('Prepare with confidence', 'Use the study resources, courses, learning paths, and practice questions provided for your certification.')}
                  {showPrep && (
                    <button type="button" onClick={() => document.getElementById('cert-prepare')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: -4, fontSize: 13.5, fontWeight: 600, color: accentColor }}>
                      See what to prepare <ArrowRight weight="bold" style={{ width: 14, height: 14 }} />
                    </button>
                  )}
                </div>
                {stepIcon(Exam)}
                <div style={{ paddingBottom: 26, minWidth: 0 }}>
                  {stepText('Pass the assessment', 'Complete the practical exam and meet the required pass mark within the available attempts. Here is a sample chart question.')}
                  {sample('chart', <ChartFixSample t={sampleTheme} accent={accentColor} />)}
                </div>
                {stepIcon(Target)}
                <div style={{ paddingBottom: 26, minWidth: 0 }}>
                  {stepText('Get your result', 'See your score and how you did on each skill against the pass mark.')}
                  {sample('result', <ResultSample t={sampleTheme} passmark={passmark} />)}
                </div>
                {stepIcon(Medal, true)}
                <div style={{ minWidth: 0 }}>
                  {stepText('Earn an industry credential', 'Pass to earn a verified certificate. Add it to your LinkedIn profile and share it with your network in one click.')}
                  {sample('share', <ShareScene t={sampleTheme} title={title} />)}
                </div>
              </div>
            </section>

            {skillAreas.length > 0 && (
              <section style={section}>
                <h2 style={{ ...h2, marginBottom: 4 }}>Skills you will prove</h2>
                <p style={{ margin: '0 0 18px', fontSize: 14, color: L.muted }}>This certification assesses your ability across the following areas.</p>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(220px, 1fr))', gap: isMobile ? 8 : 12 }}>
                  {skillAreas.map(s => (
                    <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 12, padding: isMobile ? 12 : 16, borderRadius: 12, background: L.subtle, fontSize: isMobile ? 14 : 15, fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>
                      <CheckCircle weight="fill" style={{ width: isMobile ? 18 : 20, height: isMobile ? 18 : 20, flexShrink: 0, color: '#00bf63' }} />{s.name}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {prepItems.length > 0 && <CertPrepCourses prepItems={prepItems} accent={accentColor} L={L} sectionStyle={section} onResolved={setPrepShown} />}

            {showPractice && (
              <section id={prepShown > 0 ? undefined : 'cert-prepare'} style={{ ...section, scrollMarginTop: 72 }}>
                <h2 style={{ ...h2, marginBottom: 4 }}>Practice</h2>
                <p style={{ margin: '0 0 16px', fontSize: 14, color: L.muted }}>A practice run uses its own questions and never counts as an attempt.</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {practiceCount > 0 && <button type="button" onClick={startPractice} disabled={starting} style={softBtn}><PlayCircle weight="duotone" style={{ width: 18, height: 18 }} /> Practice run</button>}
                  {practiceTestUrl && <a href={practiceTestUrl} target="_blank" rel="noreferrer" style={softBtn}><ArrowSquareOut weight="duotone" style={{ width: 18, height: 18 }} /> Practice test</a>}
                </div>
              </section>
            )}

            {!locked && resources.length > 0 && (
              <section style={section}>
                <h2 style={{ ...h2, marginBottom: 18 }}>Exam resources</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  {resources.map(r => (
                    <a key={r.title} href={r.href} target="_blank" rel="noreferrer" className="cert-lift" style={{ display: 'flex', gap: 12, padding: 16, borderRadius: 12, background: L.subtle, color: L.title, textDecoration: 'none' }}>
                      <span style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 10, display: 'grid', placeItems: 'center', background: stepBg, color: accentColor }}><r.icon weight="duotone" style={{ width: 20, height: 20 }} /></span>
                      <span><span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{r.title}</span><span style={{ display: 'block', marginTop: 2, fontSize: 13, color: L.muted }}>{r.desc}</span></span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* With the price card the column outgrows a laptop screen, so it scrolls with the page to keep its button reachable. */}
          <aside className="cert-side" style={{ flex: '1 1 300px', maxWidth: '100%', position: locked && priceCard ? 'static' : 'sticky', top: 72, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ ...section, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <p style={{ margin: '0 0 12px', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: L.muted }}>This exam includes</p>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14 }}>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}><ArrowsClockwise weight="duotone" style={{ width: 16, height: 16, color: L.muted }} />{maxAttempts > 0 ? `${attemptsLeft ?? maxAttempts} of ${maxAttempts} attempts left` : 'Unlimited attempts'}</li>
                  {retakeCooldownHours > 0 && maxAttempts !== 1 && <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Timer weight="duotone" style={{ width: 16, height: 16, color: L.muted }} />{retakeCooldownHours}-hour wait before a retake</li>}
                  {protect && <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}><ShieldCheck weight="duotone" style={{ width: 16, height: 16, color: L.muted }} />Protected exam</li>}
                </ul>
              </div>
              {locked
                ? !priceCard && <Link href={unlockHref} className="cert-cta" style={{ ...primaryBtn, width: '100%', fontSize: 14 }}>{unlockLabel} <ArrowRight weight="bold" style={{ width: 15, height: 15 }} /></Link>
                : <button type="button" onClick={startExam} disabled={startDisabled} className="cert-cta" style={{ ...primaryBtn, width: '100%', fontSize: 14, opacity: startDisabled ? 0.6 : 1, cursor: startDisabled ? 'not-allowed' : 'pointer' }}>{starting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />}{ctaLabel} <ArrowRight weight="bold" style={{ width: 15, height: 15 }} /></button>}
              {(startError || retakeBlocked) && <p style={{ margin: '-6px 0 0', fontSize: 13, lineHeight: 1.5, color: '#ef4444' }}>{startError || `You can retake this certification on ${retakeWhen}.`}</p>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 14, borderTop: `1px solid ${L.divider}`, fontSize: 13, color: L.body }}>
                {['Official credential', 'Shareable certificate', 'Publicly verifiable'].map(label => (
                  <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><CheckCircle weight="fill" style={{ width: 15, height: 15, color: '#00bf63' }} />{label}</span>
                ))}
              </div>
            </div>
            {locked && priceCard}
          </aside>
        </main>

        {more}

        {switchPrompt && (
          <div role="dialog" aria-modal="true" aria-labelledby="cert-switch-title" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div style={{ background: L.card, color: L.title, maxWidth: 440, width: '100%', borderRadius: 20, padding: 28, boxShadow: '0 24px 70px rgba(0,0,0,0.28)' }}>
              <h3 id="cert-switch-title" style={{ margin: '0 0 10px', fontSize: 19, fontWeight: 700 }}>Switch certification?</h3>
              <p style={{ margin: '0 0 22px', fontSize: 14.5, lineHeight: 1.6, color: L.muted }}>
                You are enrolled in <strong style={{ color: L.title }}>{switchPrompt.title}</strong>, which you have not passed yet. You can work on only one certification at a time. Switching discards your progress there and starts <strong style={{ color: L.title }}>{title}</strong> fresh.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button type="button" autoFocus onClick={() => setSwitchPrompt(null)} style={softBtn}>Cancel</button>
                <button type="button" onClick={() => { setSwitchPrompt(null); doStart(true); }} disabled={starting} style={{ ...primaryBtn, height: 44, fontSize: 14 }}>{starting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />}Switch and start</button>
              </div>
            </div>
          </div>
        )}

        {/* Attempt limits block starting the exam, not access to this overview. */}
        {showNoAttempts && (
          <div role="dialog" aria-modal="true" aria-labelledby="no-attempts-title" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div style={{ background: L.card, color: L.title, maxWidth: 440, width: '100%', borderRadius: 20, padding: 30, textAlign: 'center', boxShadow: '0 24px 70px rgba(0,0,0,0.28)' }}>
              <span style={{ width: 58, height: 58, margin: '0 auto 18px', borderRadius: 17, display: 'grid', placeItems: 'center', background: 'rgba(245,158,11,0.12)', color: '#f59e0b' }}><Warning weight="duotone" style={{ width: 29, height: 29 }} /></span>
              <h3 id="no-attempts-title" style={{ margin: '0 0 9px', fontSize: 20, fontWeight: 700 }}>No attempts remaining</h3>
              <p style={{ margin: '0 0 22px', fontSize: 14.5, lineHeight: 1.6, color: L.muted }}>You have used all {maxAttempts} attempt{maxAttempts === 1 ? '' : 's'} for this certification. You can still review its preparation, required learning, and exam information.</p>
              <button type="button" autoFocus onClick={() => setShowNoAttempts(false)} style={{ ...primaryBtn, height: 44, fontSize: 14 }}>Return to certification</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // -- Exam / review phase --
  const answeredCount = questions.filter(qq => isExerciseType((qq as any).type) ? exercisePassed(answers[qq.id]) : !!answers[qq.id]).length;
  const progress = phase === 'review' ? 100 : total > 0 ? (index / total) * 100 : 0;
  const timeWarn = timeLeft !== null && timeLeft <= 60;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const answered = currentQuestion ? (isExerciseType(qType) ? exercisePassed(answers[currentQuestion.id]) : !!answers[currentQuestion.id]) : false;

  return (
    <div className={protect ? 'cert-noselect' : undefined} style={{ minHeight: '100vh', background: t.bg, color: t.text }}>
      {protectStyle}

      {/* Top bar */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 56, zIndex: 60, display: 'flex', alignItems: 'center', gap: isMobile ? 14 : 28, padding: isMobile ? '0 16px' : '0 56px', background: t.bg }}>
        <button onClick={() => { if (isPractice) { exitPractice(); } else if (!isPreview && timeLimitMin > 0) { setShowExit(true); } else { onExit(); } }} title={isPractice ? 'Exit practice' : 'Exit (progress saved, resume later)'} style={{ color: t.muted }}><X weight="bold" className="w-5 h-5" /></button>
        <div ref={barRef} style={{ flex: '1 1 0%', width: '100%', maxWidth: 1200, minWidth: 0, margin: '0 auto', height: 9, borderRadius: 999, background: t.track }}>
          <div style={{ height: '100%', width: `${progress}%`, minWidth: progress > 0 ? 9 : 0, background: accentColor, borderRadius: 999, transition: 'width 240ms ease' }} />
        </div>
        {timeLeft !== null && (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minWidth: isMobile ? 56 : 70, flexShrink: 0, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: timeWarn ? '#f43f5e' : t.muted }}>
            <Clock weight="duotone" className="w-4 h-4" /> {fmt(timeLeft)}
          </span>
        )}
        {!isPractice && !isPreview && (
          <button onClick={() => setShowQuit(true)} title="Quit exam" style={{ color: t.muted, display: 'inline-flex', flexShrink: 0 }}><SignOut weight="bold" className="w-5 h-5" /></button>
        )}
      </div>

      {/* Exit warning: the timer keeps running while away */}
      {showExit && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ background: t.card, color: t.text, maxWidth: 420, width: '100%', borderRadius: 16, padding: 28, border: `2px solid ${dialogBorder}`, boxShadow: '0 24px 64px rgba(0,0,0,0.45)' }}>
            <h3 style={{ fontSize: 19, fontWeight: 800, marginBottom: 10 }}>Exit exam?</h3>
            <p style={{ fontSize: 14.5, color: t.muted, lineHeight: 1.6, marginBottom: 22 }}>The timer keeps running while you are away and cannot be paused. It will continue until the time is up. You can resume before it ends, but any time that passes counts against you.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={() => setShowExit(false)} style={{ background: t.cardHover, color: t.text, fontWeight: 600, fontSize: 14, padding: '10px 18px', borderRadius: 10 }}>Cancel</button>
              <button onClick={onExit} style={{ background: accentColor, color: '#ffffff', fontWeight: 700, fontSize: 14, padding: '10px 20px', borderRadius: 10 }}>Exit exam</button>
            </div>
          </div>
        </div>
      )}

      {/* Quit confirmation */}
      {showQuit && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ background: t.card, color: t.text, maxWidth: 420, width: '100%', borderRadius: 16, padding: 28, border: `2px solid ${dialogBorder}`, boxShadow: '0 24px 64px rgba(0,0,0,0.45)' }}>
            <h3 style={{ fontSize: 19, fontWeight: 800, marginBottom: 10 }}>Quit Exam?</h3>
            <p style={{ fontSize: 14.5, color: t.muted, lineHeight: 1.6, marginBottom: 22 }}>Are you sure you want to quit the exam? You will lose one attempt and progress.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={() => setShowQuit(false)} disabled={quitting} style={{ background: t.cardHover, color: t.text, fontWeight: 600, fontSize: 14, padding: '10px 18px', borderRadius: 10 }}>Cancel</button>
              <button onClick={abandonExam} disabled={quitting} style={{ background: '#f43f5e', color: '#ffffff', fontWeight: 700, fontSize: 14, padding: '10px 20px', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 8 }}>{quitting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />}Quit exam</button>
            </div>
          </div>
        </div>
      )}

      {/* Recorded-action warning */}
      <AnimatePresence>
        {warning && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            style={{ position: 'fixed', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 70, maxWidth: 'calc(100vw - 24px)', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.3)', color: t.warn, fontSize: 12.5, fontWeight: 600 }}>
            <ShieldWarning weight="duotone" className="w-4 h-4" /> {warning}
          </motion.div>
        )}
      </AnimatePresence>

      {/* SQL / Python exercises render as their own full-screen overlay below the top bar */}
      {phase === 'exam' && currentQuestion && qType === 'sql_exercise' && (
        <SQLExercisePlayer
          key={currentQuestion.id}
          question={currentQuestion}
          runtime={sqlRuntime}
          isPreparing={sqlPreparing}
          prepareError={sqlPrepareError}
          isDark={isDark}
          accentColor={accentColor}
          savedAnswer={answers[currentQuestion.id]}
          completed={exercisePassed(answers[currentQuestion.id])}
          topOffset={56}
          leftOffset={0}
          sessionToken={sessionToken}
          examMode
          onComplete={(payload) => recordExercise(currentQuestion.id, payload)}
          onHintUsed={() => {}}
          onNext={advance}
          isLastQuestion={index >= total - 1}
        />
      )}
      {phase === 'exam' && currentQuestion && qType === 'python_exercise' && (
        <PythonExercisePlayer
          key={currentQuestion.id}
          question={currentQuestion}
          isDark={isDark}
          accentColor={accentColor}
          savedAnswer={answers[currentQuestion.id]}
          completed={exercisePassed(answers[currentQuestion.id])}
          topOffset={56}
          leftOffset={contentPad.left}
          rightOffset={contentPad.right}
          sessionToken={sessionToken}
          examMode
          onComplete={(payload) => recordExercise(currentQuestion.id, payload)}
          onHintUsed={() => {}}
          onCheckAnswer={async (questionId, _code, output) => {
            const res = await api('check-python-answer', { question_id: questionId, output });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Failed to check answer.');
            return { passed: !!d.passed, message: d.message || (d.passed ? 'Output matches.' : 'Output does not match the expected result.'), proof: d.proof };
          }}
          onNext={advance}
          isLastQuestion={index >= total - 1}
        />
      )}

      {/* Non-exercise questions -- content left/right match the progress bar track exactly */}
      {phase === 'exam' && currentQuestion && !isExerciseType(qType) && (
        <div style={{ paddingTop: 96, paddingBottom: 140, paddingLeft: contentPad.left, paddingRight: contentPad.right }}>
          <AnimatePresence mode="wait">
            <motion.div key={currentQuestion.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
              <CertificationQuestionView q={currentQuestion} qType={qType} value={answers[currentQuestion.id] ?? ''} onChange={(v) => setAnswer(currentQuestion.id, v)} t={t} accentColor={accentColor} sharedPlayground={sharedPlayground} />
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* Continue (non-exercise only; exercises navigate via their own Next) */}
      {phase === 'exam' && currentQuestion && !isExerciseType(qType) && (
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: 88, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: isMobile ? '0 16px' : '0 28px', background: `linear-gradient(to top, ${t.bg}, transparent)` }}>
          {returnToReview
            ? <button onClick={() => { setReturnToReview(false); setPhase('review'); }} style={{ color: t.muted, fontSize: 13, fontWeight: 600, background: 'transparent' }}>Back to review</button>
            : <span />}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {submitError && <span style={{ color: '#f43f5e', fontSize: 12.5 }}>{submitError}</span>}
            <button
              onClick={advance}
              disabled={returnToReview && !answered}
              style={{ background: answered ? accentColor : t.card, color: answered ? '#ffffff' : t.muted, fontWeight: 700, fontSize: 14, padding: '11px 30px', borderRadius: 12, cursor: (returnToReview && !answered) ? 'not-allowed' : 'pointer', opacity: (returnToReview && !answered) ? 0.5 : 1, display: 'flex', alignItems: 'center', gap: 8 }}
            >
              {returnToReview ? 'Continue' : answered ? (index >= total - 1 ? 'Review answers' : 'Continue') : 'Skip'}
            </button>
          </div>
        </div>
      )}

      {/* Final review / summary page -- reached after the last question; the bar is full here. */}
      {phase === 'review' && (
        <div style={{ maxWidth: 720, margin: '0 auto', padding: isMobile ? '76px 16px 56px' : '80px 24px 64px' }}>
          {/* Animated checkmark with a burst of star sparkles */}
          <div style={{ position: 'relative', width: 132, height: 132, margin: '0 auto 16px' }}>
            <motion.div
              initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              style={{ position: 'absolute', inset: 22, borderRadius: '50%', background: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 320, damping: 16 }}>
                <Check weight="bold" className="w-11 h-11" style={{ color: '#fff' }} />
              </motion.span>
            </motion.div>
            {[
              { top: 6, left: 30, size: 16 }, { top: 14, right: 20, size: 22 },
              { bottom: 10, left: 24, size: 20 }, { bottom: 18, right: 30, size: 15 },
              { top: '46%', left: -2, size: 13 },
            ].map((s, i) => (
              <motion.span key={i}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: [0.75, 1.2, 0.75], opacity: [0.45, 1, 0.45], rotate: [0, 25, 0] }}
                transition={{ duration: 1.8, delay: 0.3 + i * 0.16, repeat: Infinity, ease: 'easeInOut' }}
                style={{ position: 'absolute', top: s.top as any, left: s.left as any, right: s.right as any, bottom: s.bottom as any, lineHeight: 0 }}>
                <Sparkle weight="fill" style={{ width: s.size, height: s.size, color: '#fbbf24' }} />
              </motion.span>
            ))}
          </div>
          <h2 style={{ fontSize: 26, fontWeight: 800, textAlign: 'center', marginBottom: 6 }}>Review your answers</h2>
          <p style={{ textAlign: 'center', fontSize: 14.5, color: t.muted, marginBottom: 28 }}>Answered questions are final. You can still answer the ones you skipped, then submit.</p>

          {/* Summary */}
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: isMobile ? 24 : 44, marginBottom: 30 }}>
            <Stat t={t} Icon={ListChecks} label="Questions" value={total} color={t.muted} />
            <Stat t={t} Icon={CheckCircle} label="Answered" value={answeredCount} color={accentColor} />
            <Stat t={t} Icon={Circle} label="Not answered" value={total - answeredCount} color={total - answeredCount > 0 ? '#f43f5e' : t.muted} />
          </div>

          {/* minmax(0,1fr) pins the track to the container; a plain auto track sizes to the widest
              row's max-content and overflows on long question text (worst on phones). */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
            {questions.map((qq, i) => {
              const ok = isExerciseType((qq as any).type) ? exercisePassed(answers[qq.id]) : !!answers[qq.id];
              // Unanswered questions stay editable while time remains; answered ones are final.
              const canAnswerThis = !ok && (timeLeft === null || timeLeft > 0);
              const rowStyle = { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderRadius: 12, background: t.card, color: t.text } as const;
              const inner = (
                <>
                  {ok
                    ? <CheckCircle weight="fill" className="w-5 h-5 flex-shrink-0" style={{ color: accentColor }} />
                    : <Circle weight="bold" className="w-5 h-5 flex-shrink-0" style={{ color: t.muted }} />}
                  <span style={{ color: t.muted, fontWeight: 700, fontSize: 13, width: 22, flexShrink: 0 }}>{i + 1}</span>
                  <span className="truncate" style={{ fontSize: 14, flex: 1, minWidth: 0, color: ok ? t.text : t.muted }}>
                    {shortText((qq as any).question) || `Question ${i + 1}`}
                  </span>
                  {canAnswerThis && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, fontSize: 12, fontWeight: 600, color: accentColor }}>
                      Answer <CaretRight weight="bold" className="w-4 h-4" />
                    </span>
                  )}
                </>
              );
              return canAnswerThis
                ? <button key={qq.id} onClick={() => { setReturnToReview(true); setIndex(i); setPhase('exam'); }} style={{ ...rowStyle, textAlign: 'left', cursor: 'pointer' }}>{inner}</button>
                : <div key={qq.id} style={rowStyle}>{inner}</div>;
            })}
          </div>

          {submitError && <p style={{ color: '#f43f5e', fontSize: 13, textAlign: 'center', marginTop: 16 }}>{submitError}</p>}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
            <button onClick={submit} disabled={submitting}
              style={{ background: accentColor, color: '#ffffff', fontWeight: 700, fontSize: 14, padding: '11px 36px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 8, opacity: submitting ? 0.7 : 1 }}>
              {submitting && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />} Submit exam
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ t, Icon, label, value, color }: { t: any; Icon: any; label: string; value: number; color: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Icon weight="duotone" className="w-5 h-5" style={{ color }} />
        <span style={{ fontSize: 24, fontWeight: 800, color: t.text, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      </div>
      <div style={{ fontSize: 12, color: t.muted, marginTop: 4 }}>{label}</div>
    </div>
  );
}

// Merge the certification's shared playground data into a question's playground, so a dataset defined
// once is available in every question. Shared tables/datasets load first, then any question-specific
// ones; skipped when the question opts out (useSharedData === false).
function mergeSharedPlayground(pg: NonNullable<CourseQuestion['playground']>, shared: PlaygroundData) {
  if (pg.useSharedData === false) return pg;
  const joinSetup = (a?: string, b?: string) => [a, b].map(s => (s ?? '').trim()).filter(Boolean).join('\n') || undefined;
  if ((pg.language ?? 'sql') === 'sql') {
    return { ...pg, sqlTables: [...(shared.sqlTables ?? []), ...(pg.sqlTables ?? [])], setupSql: joinSetup(shared.setupSql, pg.setupSql) };
  }
  return { ...pg, pythonDatasets: [...(shared.pythonDatasets ?? []), ...(pg.pythonDatasets ?? [])], setupPython: joinSetup(shared.setupPython, pg.setupPython) };
}

// One non-exercise question (multiple_choice | image | code | fill_blank | arrange), optionally with
// a non-graded runnable playground the student uses to work out the answer.
export function CertificationQuestionView({ q, qType, value, onChange, t, accentColor, sharedPlayground }: {
  q: any; qType: string; value: string; onChange: (v: string) => void; t: any; accentColor: string; sharedPlayground: PlaygroundData;
}) {
  const options: string[] = Array.isArray(q.options) ? q.options : [];
  const [hovered, setHovered] = useState<number | null>(null);
  const hoverProps = (i: number) => ({ onMouseEnter: () => setHovered(i), onMouseLeave: () => setHovered(null) });

  // The answer body for this question type (no title -- the title renders once on top).
  let body: React.ReactNode;

  if (qType === 'compare') {
    // Exams never reveal the key, so the cards only ever show the pick. The exam chrome is dark in
    // both themes, so the cards are too.
    body = <CompareQuestion q={q} isDark={t.dark} accent={accentColor} rightInk={accentColor} wrongInk={accentColor}
      selected={value} onSelect={onChange} checked={false} tables={compareTables(q, sharedPlayground)} />;
  } else if (qType === 'chart_fix' || qType === 'chart_find') {
    // Like compare: the key is stripped from exams, so the chart only ever shows the learner's answer.
    const ChartQ = qType === 'chart_fix' ? ChartFixQuestion : ChartFindQuestion;
    body = <ChartQ q={q} isDark={t.dark} accent={accentColor} rightInk={accentColor} wrongInk={accentColor} value={value || null} onChange={onChange} checked={false} />;
  } else if (qType === 'chart_build') {
    body = <ChartBuildQuestion q={q} isDark={t.dark} accent={accentColor} value={value || null} onChange={onChange} />;
  } else if (qType === 'image') {
    const images: string[] = Array.isArray(q.optionImages) ? q.optionImages : [];
    body = (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        {options.map((opt, i) => {
          const selected = value === String(i);
          const hover = hovered === i && !selected;
          // The image is the answer; only show a label if the instructor set a real one (hide the
          // auto-seeded "Option 1"/"Option 2" placeholders).
          const showLabel = !!opt && !/^option\s*\d+$/i.test(opt.trim());
          return (
            <button key={i} onClick={() => onChange(String(i))} {...hoverProps(i)}
              style={{ background: '#fff', borderRadius: 16, padding: 18, border: `2px solid ${selected ? accentColor : hover ? `${accentColor}80` : 'transparent'}`, boxShadow: selected ? `0 0 0 4px ${accentColor}33` : hover ? '0 6px 18px rgba(0,0,0,0.4)' : '0 1px 3px rgba(0,0,0,0.3)', transform: hover ? 'translateY(-2px)' : 'none', transition: 'all 140ms ease', textAlign: 'center', cursor: 'pointer' }}>
              {images[i] && <img src={images[i]} alt="" style={{ width: '100%', height: 300, objectFit: 'contain', marginBottom: showLabel ? 10 : 0 }} />}
              {showLabel && <span style={{ color: '#111', fontSize: 14, fontWeight: 600 }}>{opt}</span>}
            </button>
          );
        })}
      </div>
    );
  } else if (qType === 'multiple_choice' || qType === 'code' || qType === 'image_choice') {
    // Multiple-answer mode: the value is the selected option texts '|||'-joined (in option order).
    const multi = !!q.multiSelect;
    const selectedList = value ? value.split('|||') : [];
    const isSel = (opt: string) => multi ? selectedList.includes(opt) : value === opt;
    const choose = (opt: string) => {
      if (!multi) { onChange(opt); return; }
      const set = new Set(selectedList);
      set.has(opt) ? set.delete(opt) : set.add(opt);
      onChange(options.filter(o => set.has(o)).join('|||'));
    };
    body = (
      <>
        {qType === 'code' && q.codeSnippet && (
          <pre style={{ background: t.codeBg, border: `1px solid ${t.codeBorder}`, borderRadius: 12, padding: 16, width: '100%', margin: '0 0 22px', overflowX: 'auto', fontFamily: MONO, fontSize: 13, lineHeight: 1.6, color: t.codeInk }}><code>{q.codeSnippet}</code></pre>
        )}
        {multi && <p style={{ fontSize: 13, color: t.muted, margin: '0 0 14px' }}>Select all that apply.</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
          {options.map((opt, i) => {
            const selected = isSel(opt);
            const hover = hovered === i && !selected;
            return (
              <button key={i} onClick={() => choose(opt)} {...hoverProps(i)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, textAlign: 'left', padding: '18px 22px', borderRadius: 14, background: selected ? `${accentColor}1f` : hover ? t.cardHover : t.card, border: `1.5px solid ${selected ? accentColor : hover ? `${accentColor}80` : t.border}`, color: t.text, fontSize: 15.5, transform: hover ? 'translateY(-1px)' : 'none', transition: 'all 130ms ease', cursor: 'pointer' }}>
                <span>{opt}</span>
                {multi
                  ? <span style={{ width: 22, height: 22, borderRadius: 6, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1.5px solid ${selected ? accentColor : t.muted}`, background: selected ? accentColor : 'transparent' }}>{selected && <Check weight="bold" className="w-3.5 h-3.5" style={{ color: '#ffffff' }} />}</span>
                  : <span style={{ fontSize: 13, color: selected || hover ? accentColor : t.muted, fontWeight: 600 }}>{i + 1}</span>}
              </button>
            );
          })}
        </div>
      </>
    );
  } else if (qType === 'fill_blank') {
    const snippet: string = q.codeSnippet ?? '';
    const segments = snippet.split(/_{3,}/);          // '___' (3+ underscores) marks each blank
    const blankCount = segments.length - 1;
    if (blankCount >= 1) {
      const vals = value ? value.split('|||') : [];
      const setBlank = (i: number, v: string) => {
        const next = Array.from({ length: blankCount }, (_, k) => (k === i ? v : (vals[k] ?? '')));
        onChange(next.join('|||'));
      };
      body = (
        <>
          <style>{`.cert-blank:focus{border-color:${accentColor};box-shadow:0 0 0 2px ${accentColor}40;}`}</style>
          <div style={{ width: '100%', background: t.codeBg, border: `1px solid ${t.codeBorder}`, borderRadius: 12, padding: 18, overflowX: 'auto', fontFamily: MONO, fontSize: 14, lineHeight: 2.1, color: t.codeInk, whiteSpace: 'pre-wrap' }}>
            {segments.map((seg, i) => (
              <span key={i}>
                {seg}
                {i < blankCount && (
                  <input
                    className="cert-blank"
                    value={vals[i] ?? ''}
                    onChange={(e) => setBlank(i, e.target.value)}
                    placeholder="write code here"
                    spellCheck={false}
                    autoComplete="off"
                    size={Math.max(12, (vals[i] ?? '').length + 2)}
                    style={{ display: 'inline-block', margin: '0 4px', padding: '2px 10px', background: t.blankBg, border: `1px solid ${t.blankBorder}`, borderRadius: 6, color: t.codeInk, fontFamily: 'inherit', fontSize: 'inherit', outline: 'none', transition: 'border-color 120ms ease, box-shadow 120ms ease' }}
                  />
                )}
              </span>
            ))}
          </div>
        </>
      );
    } else {
      body = (
        <>
          {snippet && (
            <pre style={{ background: t.codeBg, border: `1px solid ${t.codeBorder}`, borderRadius: 12, padding: 16, width: '100%', margin: '0 0 18px', overflowX: 'auto', fontFamily: MONO, fontSize: 13, lineHeight: 1.6, color: t.codeInk }}><code>{snippet}</code></pre>
          )}
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type your answer"
            spellCheck={false}
            autoComplete="off"
            style={{ width: '100%', display: 'block', background: t.card, border: `1.5px solid ${t.border}`, borderRadius: 12, padding: '14px 18px', color: t.text, fontSize: 16, fontFamily: snippet ? MONO : undefined }}
          />
        </>
      );
    }
  } else if (qType === 'arrange') {
    const order = value ? value.split('|||') : [];
    const toggle = (opt: string) => {
      const next = order.includes(opt) ? order.filter(o => o !== opt) : [...order, opt];
      onChange(next.join('|||'));
    };
    body = (
      <>
        <p style={{ textAlign: 'center', fontSize: 13, color: t.muted, marginBottom: 18 }}>Click the options in the correct order.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, width: '100%' }}>
          {options.map((opt, i) => {
            const pos = order.indexOf(opt);
            const selected = pos >= 0;
            const hover = hovered === i && !selected;
            return (
              <button key={i} onClick={() => toggle(opt)} {...hoverProps(i)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, textAlign: 'left', padding: '16px 20px', borderRadius: 12, background: selected ? `${accentColor}1f` : hover ? t.cardHover : t.card, border: `1.5px solid ${selected ? accentColor : hover ? `${accentColor}80` : t.border}`, color: t.text, fontSize: 15, transform: hover ? 'translateY(-1px)' : 'none', transition: 'all 130ms ease', cursor: 'pointer' }}>
                <span>{opt}</span>
                {selected && <span style={{ width: 24, height: 24, borderRadius: 999, background: accentColor, color: '#ffffff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{pos + 1}</span>}
              </button>
            );
          })}
        </div>
      </>
    );
  } else {
    body = <p style={{ textAlign: 'center', color: t.muted }}>Unsupported question type.</p>;
  }

  const pg = q.playground;
  const playground = pg ? mergeSharedPlayground(pg, sharedPlayground) : null;
  const hasPlayground = !!playground && !!((playground.starterCode ?? '').trim() || (playground.setupSql ?? '').trim() || (playground.setupPython ?? '').trim() || playground.sqlTables?.length || playground.pythonDatasets?.length || playground.language);
  // Left panel (rendered beside the answer): a runnable playground, or an image-question's prompt image.
  const leftPanel = hasPlayground
    ? <CertificationPlayground playground={playground!} accentColor={accentColor} isDark={t.dark} />
    : (qType === 'image_choice' && q.imageUrl)
      ? <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
          <img src={q.imageUrl} alt="" style={{ maxWidth: '100%', maxHeight: 440, borderRadius: 12, objectFit: 'contain' }} />
        </div>
      : null;
  // Rich-text questions (authored via the rich editor) carry HTML -- render them sanitized and
  // left-aligned with proper typography. Plain legacy questions keep the centered heading.
  const isRich = /<[a-z][\s\S]*>/i.test(String(q.question ?? ''));
  const heading = isRich ? (
    <>
      <style>{`
        .cert-q-rich { font-size: 18px; line-height: 1.65; text-align: left; }
        .cert-q-rich > :first-child { margin-top: 0; }
        .cert-q-rich p { margin: 0 0 12px; }
        .cert-q-rich strong { font-weight: 700; }
        .cert-q-rich ul, .cert-q-rich ol { margin: 0 0 12px; padding-left: 22px; }
        .cert-q-rich li { margin: 4px 0; }
        .cert-q-rich a { color: ${accentColor}; text-decoration: underline; }
        .cert-q-rich code { background: ${t.inlineCode}; padding: 2px 6px; border-radius: 5px; font-family: ${MONO}; font-size: 0.92em; }
        .cert-q-rich pre { font-family: ${MONO}; background: ${t.codeBg}; color: ${t.codeInk}; border: 1px solid ${t.codeBorder}; border-radius: 10px; padding: 14px; overflow-x: auto; margin: 0 0 12px; }
        .cert-q-rich pre code { background: none; padding: 0; }
        .cert-q-rich img { max-width: 100%; border-radius: 10px; margin: 6px 0; }
        .cert-q-rich table { border-collapse: collapse; width: 100%; margin: 0 0 12px; }
        .cert-q-rich th, .cert-q-rich td { border: 1px solid ${t.border}; padding: 8px 10px; text-align: left; }
        .cert-q-rich h2, .cert-q-rich h3 { font-weight: 700; margin: 0 0 10px; }
      `}</style>
      <div className="cert-q-rich" style={{ marginBottom: leftPanel ? 20 : 26, color: t.text }} dangerouslySetInnerHTML={{ __html: sanitizeQuestionContent(q.question) }} />
    </>
  ) : (
    <h2 style={{ fontSize: 22, fontWeight: 700, textAlign: 'center', marginBottom: leftPanel ? 22 : 28, lineHeight: 1.4, color: t.text }}>{q.question}</h2>
  );
  const sectionName = q.section === 'practical' ? 'Practical / Case study' : q.section === 'technical' ? 'Technical' : '';
  const Title = (
    <>
      {sectionName && <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: accentColor, marginBottom: 8, textAlign: isRich ? 'left' : 'center' }}>{sectionName} section</div>}
      {heading}
    </>
  );

  // Case-study stimulus, delivered inline on the question when it belongs to a scenario. Shown above
  // the question so several questions can build on one shared context.
  const scenario = q.scenario as { title?: string; content?: string } | undefined;
  const Scenario = scenario && (scenario.title || scenario.content) ? (
    <div style={{ background: t.card, borderRadius: 12, padding: '16px 20px', marginBottom: 20, textAlign: 'left' }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: accentColor, marginBottom: 6 }}>Case study</div>
      {scenario.title && <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8, color: t.text }}>{scenario.title}</div>}
      {scenario.content && (
        <>
          <style>{`
            .cert-scenario-rich { font-size: 14.5px; line-height: 1.65; color: ${t.muted}; }
            .cert-scenario-rich > :first-child { margin-top: 0; }
            .cert-scenario-rich > :last-child { margin-bottom: 0; }
            .cert-scenario-rich p { margin: 0 0 10px; }
            .cert-scenario-rich strong { font-weight: 700; color: ${t.text}; }
            .cert-scenario-rich ul, .cert-scenario-rich ol { margin: 0 0 10px; padding-left: 22px; }
            .cert-scenario-rich li { margin: 4px 0; }
            .cert-scenario-rich a { color: ${accentColor}; text-decoration: underline; }
            .cert-scenario-rich blockquote { margin: 0 0 10px; padding: 6px 16px; border-left: 3px solid ${accentColor}; color: ${t.text}; }
            .cert-scenario-rich code { background: ${t.inlineCode}; padding: 2px 6px; border-radius: 5px; font-family: ${MONO}; font-size: 0.92em; }
            .cert-scenario-rich pre { font-family: ${MONO}; background: ${t.codeBg}; color: ${t.codeInk}; border: 1px solid ${t.codeBorder}; border-radius: 10px; padding: 14px; overflow-x: auto; margin: 0 0 10px; }
            .cert-scenario-rich pre code { background: none; padding: 0; }
            .cert-scenario-rich img { max-width: 100%; border-radius: 10px; margin: 6px 0; }
            .cert-scenario-rich table { border-collapse: collapse; width: 100%; margin: 0 0 10px; }
            .cert-scenario-rich th, .cert-scenario-rich td { border: 1px solid ${t.border}; padding: 8px 10px; text-align: left; }
            .cert-scenario-rich h2, .cert-scenario-rich h3 { font-weight: 700; margin: 0 0 8px; color: ${t.text}; }
          `}</style>
          <div className="cert-scenario-rich" dangerouslySetInnerHTML={{ __html: sanitizeQuestionContent(scenario.content) }} />
        </>
      )}
    </div>
  ) : null;

  if (leftPanel) {
    // Question on top, image/playground on the left, the answer options on the right.
    return (
      <div>
        {Scenario}
        {Title}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24, alignItems: 'start' }}>
          {leftPanel}
          <div>{body}</div>
        </div>
      </div>
    );
  }
  return <div>{Scenario}{Title}{body}</div>;
}

// --- Overview "Required preparation" cards ---
//
// The courses / learning paths a learner should finish before the exam. Resolved fresh from the
// public published_* views (the same source the marketing landing page reads) and shown as
// cards with a grow-on-hover preview, in the overview's theme.
type PrepDetail = {
  id: string; type: 'course' | 'path'; title: string; description: string; imageUrl: string; slug: string;
  pathCourses?: { id: string; title: string; imageUrl: string }[];
};
type PrepTheme = { dark: boolean; card: string; title: string; muted: string; subtle: string; track: string };

// Courses open at their public slug; a learning path opens in the student dashboard.
const prepHref = (item: PrepDetail) => (item.type === 'course' ? `/${item.slug}` : '/student');
const plainText = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function CertPrepCourses({ prepItems, accent, L, sectionStyle, onResolved }: {
  prepItems: CertificationPrepItem[];
  accent: string;
  L: PrepTheme;
  sectionStyle: React.CSSProperties;
  /** How many items are published and shown. */
  onResolved: (count: number) => void;
}) {
  const [details, setDetails] = useState<PrepDetail[]>([]);
  const { hover, open: openPreview, scheduleClose, cancelClose } = useHoverPreview<PrepDetail>();

  useEffect(() => {
    let cancelled = false;
    const courseIds = prepItems.filter(p => p.type === 'course').map(p => p.id);
    const pathIds = prepItems.filter(p => p.type === 'path').map(p => p.id);
    (async () => {
      try {
        const [cRes, pRes] = await Promise.all([
          courseIds.length ? supabase.from('published_courses').select('id,title,description,cover_image,slug').in('id', courseIds) : Promise.resolve({ data: [] as any[], error: null }),
          pathIds.length ? supabase.from('published_learning_paths').select('id,title,description,cover_image').in('id', pathIds) : Promise.resolve({ data: [] as any[], error: null }),
        ]);
        if (cRes.error || pRes.error) console.warn('[certification] required preparation unavailable:', (cRes.error || pRes.error)?.message);
        const pathItemMap: Record<string, { id: string; title: string; imageUrl: string }[]> = {};
        if (pathIds.length) {
          const { data: pi, error: piError } = await supabase.from('published_path_items').select('path_id,id,title,cover_image,position').in('path_id', pathIds).order('position');
          if (piError) console.warn('[certification] learning path contents unavailable:', piError.message);
          (pi ?? []).forEach((r: any) => { (pathItemMap[r.path_id] ||= []).push({ id: r.id, title: r.title, imageUrl: resolveCoverUrl(r.cover_image) }); });
        }
        const courseMap: Record<string, PrepDetail> = {};
        (cRes.data ?? []).forEach((r: any) => { courseMap[r.id] = { id: r.id, type: 'course', title: r.title, description: r.description ?? '', imageUrl: resolveCoverUrl(r.cover_image), slug: r.slug }; });
        const pathMap: Record<string, PrepDetail> = {};
        (pRes.data ?? []).forEach((r: any) => { pathMap[r.id] = { id: r.id, type: 'path', title: r.title, description: r.description ?? '', imageUrl: resolveCoverUrl(r.cover_image), slug: '', pathCourses: pathItemMap[r.id] ?? [] }; });
        // Keep the instructor's chosen order; drop any id that is no longer published.
        const ordered = prepItems.map(p => (p.type === 'course' ? courseMap[p.id] : pathMap[p.id])).filter(Boolean) as PrepDetail[];
        if (!cancelled) { setDetails(ordered); onResolved(ordered.length); }
      } catch (err) {
        console.warn('[certification] required preparation unavailable:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [prepItems, onResolved]);

  if (details.length === 0) return null;

  // Path previews widen with the path's contents so their thumbnails lay out in rows.
  const openHover = (item: PrepDetail, el: HTMLElement) => openPreview(item, el, {
    width: item.type === 'path' ? Math.min(640, Math.max(360, (item.pathCourses?.length ?? 0) * 120 + 32)) : 320,
    height: 460,
  });

  return (
    <section id="cert-prepare" style={{ ...sectionStyle, scrollMarginTop: 72 }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 22, lineHeight: '28px', fontWeight: 700 }}>Required preparation</h2>
      <p style={{ margin: '0 0 18px', fontSize: 14, color: L.muted }}>Complete these before starting the assessment.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
        {details.map(item => (
          <a key={`${item.type}:${item.id}`} href={prepHref(item)} className="cert-lift" onMouseEnter={e => openHover(item, e.currentTarget)} onMouseLeave={scheduleClose}
            style={{ display: 'block', textDecoration: 'none', color: L.title, borderRadius: 14, overflow: 'hidden', background: L.subtle }}>
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: L.track, display: 'grid', placeItems: 'center' }}>
              {item.imageUrl
                ? <img src={item.imageUrl} alt="" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 22%, transparent), color-mix(in srgb, ${accent} 6%, transparent))`, color: accent }}>
                    {item.type === 'path' ? <Path weight="duotone" style={{ width: 44, height: 44 }} /> : <MonitorPlay weight="duotone" style={{ width: 44, height: 44 }} />}
                  </span>}
            </div>
            <div style={{ padding: '12px 14px 14px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: accent }}>
                {item.type === 'path' ? <Path weight="duotone" style={{ width: 14, height: 14 }} /> : <MonitorPlay weight="duotone" style={{ width: 14, height: 14 }} />}
                {item.type === 'path' ? 'Learning path' : 'Course'}
              </span>
              <p style={{ margin: '6px 0 4px', fontSize: 15, fontWeight: 700, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.title}</p>
              {item.description && <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: L.muted, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{plainText(item.description)}</p>}
            </div>
          </a>
        ))}
      </div>
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {hover && (
            <HoverPreviewCard key={`${hover.item.type}:${hover.item.id}`} left={hover.left} top={hover.top} originX={hover.originX} originY={hover.originY} width={hover.width} onEnter={cancelClose} onLeave={scheduleClose}>
              <PrepPreview item={hover.item} accent={accent} L={L} />
            </HoverPreviewCard>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </section>
  );
}

// Hover popup content -- mirrors the landing page's course/path preview in the active theme.
function PrepPreview({ item, accent, L }: { item: PrepDetail; accent: string; L: PrepTheme }) {
  const desc = plainText(item.description);
  const href = prepHref(item);
  const clamp = (lines: number) => ({ display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' });
  const cta = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, padding: '10px 16px', borderRadius: 12, background: accent, color: 'white', textDecoration: 'none' };
  const shadow = L.dark ? '0 18px 55px rgba(0,0,0,0.38)' : '0 4px 24px rgba(0,0,0,0.10), 0 1px 4px rgba(0,0,0,0.05)';
  const label = (text: string) => <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: accent, marginBottom: 6 }}>{text === 'Course' ? <MonitorPlay weight="duotone" style={{ width: 14, height: 14 }} /> : <Path weight="duotone" style={{ width: 14, height: 14 }} />}{text}</span>;

  if (item.type === 'path') {
    const courses = item.pathCourses ?? [];
    const popupW = Math.min(640, Math.max(360, courses.length * 120 + 32));
    return (
      <div style={{ width: popupW, borderRadius: 16, overflow: 'hidden', background: L.card, boxShadow: shadow }}>
        <div style={{ padding: '16px 16px 0' }}>
          {label('Learning path')}
          <h3 style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3, marginBottom: 6, color: L.title, ...clamp(2) }}>{item.title}</h3>
          {desc && <p style={{ fontSize: 14, lineHeight: 1.5, color: L.muted, ...clamp(2) }}>{desc}</p>}
        </div>
        <div style={{ padding: 16 }}>
          {courses.length > 0 && (
            <>
              <p style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12, color: L.muted }}>In this path</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {courses.map(c => (
                  <div key={c.id} style={{ flexShrink: 0, width: 110 }}>
                    <div style={{ borderRadius: 8, overflow: 'hidden', marginBottom: 6, aspectRatio: '16/9', background: L.track, display: 'grid', placeItems: 'center' }}>
                      {c.imageUrl
                        ? <img src={c.imageUrl} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <MonitorPlay weight="duotone" style={{ width: 18, height: 18, color: L.muted }} />}
                    </div>
                    <p style={{ fontSize: 11, fontWeight: 500, lineHeight: 1.3, color: L.title, ...clamp(2) }}>{c.title}</p>
                  </div>
                ))}
              </div>
            </>
          )}
          <a href={href} target="_blank" rel="noopener noreferrer" style={{ ...cta, marginTop: courses.length > 0 ? 16 : 0 }}><Play weight="fill" style={{ width: 14, height: 14 }} /> Start path</a>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: 320, borderRadius: 16, overflow: 'hidden', background: L.card, boxShadow: shadow }}>
      <div style={{ width: '100%', aspectRatio: '16/9', background: L.track, display: 'grid', placeItems: 'center' }}>
        {item.imageUrl
          ? <img src={item.imageUrl} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <MonitorPlay weight="duotone" style={{ width: 40, height: 40, color: L.muted }} />}
      </div>
      <div style={{ padding: 20 }}>
        {label('Course')}
        <h3 style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.3, marginBottom: 8, color: L.title, ...clamp(2) }}>{item.title}</h3>
        {desc && <p style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 12, color: L.muted, ...clamp(3) }}>{desc}</p>}
        <a href={href} target="_blank" rel="noopener noreferrer" style={cta}><Play weight="fill" style={{ width: 14, height: 14 }} /> Start learning</a>
      </div>
    </div>
  );
}
