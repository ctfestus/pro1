'use client';

/** What an exam, a practice run or a preview ends on. */
import type { ReactNode } from 'react';
import { ChartBar, CheckCircle, CircleNotch, Medal, PlayCircle, Target, Timer, WarningCircle, XCircle } from '@phosphor-icons/react';
import { CredentialCard } from '@/components/certification/CredentialCard';
import { SkillBars } from '@/components/certification/SkillBars';
import { ScoreGauge } from '@/components/ScoreGauge';

export interface ExamOutcome {
  score: number;
  passed: boolean;
  certId?: string;
  passmark?: number;
  correctQuestions?: number;
  totalQuestions?: number;
  skills?: { id: string; name: string; correct: number; total: number; pct: number }[];
  practice?: boolean;
  /** Practice only: every question with its answer. */
  review?: { id: string; question: string; correct: boolean; correctAnswer: string; explanation: string; checks?: { name: string; ok: boolean; why: string }[] }[];
}

const Verdict = ({ ok }: { ok: boolean }) => (ok
  ? <CheckCircle size={18} weight="fill" color="#16A34A" aria-label="Correct" />
  : <XCircle size={18} weight="fill" color="#D93025" aria-label="Incorrect" />);

export function ExamResult({ result, title, passmark, isPreview, attemptsLeft, maxAttempts, retakeHours, starting, onBackToCertification, onPracticeAgain, onLeave }: {
  result: ExamOutcome;
  title: string;
  passmark: number;
  isPreview: boolean;
  /** After this attempt; null when unlimited. */
  attemptsLeft: number | null;
  maxAttempts: number;
  retakeHours: number;
  starting: boolean;
  onBackToCertification: () => void;
  onPracticeAgain: () => void;
  /** Leaves the certification for the learner's dashboard. */
  onLeave: () => void;
}) {
  const skills = result.skills ?? [];
  const strengths = skills.filter(skill => skill.pct >= passmark), gaps = skills.filter(skill => skill.pct < passmark);
  const passed = result.passed && !result.practice;
  const review = result.practice ? result.review ?? [] : [];

  if (isPreview) {
    return (
      <Frame>
        <div className="ex-up" style={{ width: '100%', maxWidth: 480, padding: 36, boxSizing: 'border-box', textAlign: 'center', borderRadius: 12, background: 'var(--card)', boxShadow: 'var(--shadow)' }}>
          <CheckCircle size={52} weight="fill" color="#16A34A" style={{ margin: '0 auto' }} />
          <h1 style={{ marginTop: 14, fontSize: 26, lineHeight: '32px', letterSpacing: '-0.02em' }}>Preview complete</h1>
          <p style={{ marginTop: 8, marginBottom: 24, color: 'var(--body)' }}>This was a preview. Attempts taken here are not scored or recorded.</p>
          <button type="button" className="ex-btn ex-pri" onClick={onBackToCertification}>Back to certification</button>
        </div>
      </Frame>
    );
  }

  const panel = passed ? (
    <>
      <div style={{ marginBottom: 28, borderRadius: 10, overflow: 'hidden', color: 'var(--ink)', boxShadow: '0 0 0 1px rgba(255,255,255,.25),0 18px 40px rgba(0,0,0,.25)' }}><CredentialCard line="Certified in" title={title} soft /></div>
      <h1>Certification passed</h1>
      <p>{result.certId ? `Your certificate for ${title} is ready.` : `You have passed ${title}.`}</p>
      {result.certId && (
        <div className="ex-actions">
          <a className="ex-btn" href={`/certificate/${result.certId}`} target="_blank" rel="noreferrer" style={{ background: '#FFFFFF', color: '#101828' }}><Medal size={20} aria-hidden="true" />View certificate</a>
          <a className="ex-btn" href={`/cert-report/${result.certId}`} target="_blank" rel="noreferrer" style={{ background: 'rgba(255,255,255,.16)', color: '#FFFFFF' }}><ChartBar size={20} aria-hidden="true" />View report</a>
        </div>
      )}
    </>
  ) : result.practice ? (
    <>
      <span className="ex-tile"><PlayCircle size={32} aria-hidden="true" /></span>
      <h1>Practice complete</h1>
      <p style={{ color: 'var(--body)' }}>Practice run. Not graded, no certificate issued.</p>
      <div className="ex-actions">
        <button type="button" className="ex-btn ex-pri" onClick={onPracticeAgain} disabled={starting}>{starting && <CircleNotch size={16} weight="bold" className="animate-spin" />}Practice again</button>
        <button type="button" className="ex-btn" style={{ background: 'var(--card)', color: 'var(--ink)' }} onClick={onBackToCertification}>Back to overview</button>
      </div>
    </>
  ) : (
    <>
      <span className="ex-tile"><Target size={32} aria-hidden="true" /></span>
      <h1>Not passed yet</h1>
      <p style={{ color: 'var(--body)' }}>You scored {result.score}% and the pass mark is {passmark}%.{gaps.length > 0 && attemptsLeft !== 0 && ' Work on the areas marked for improvement before you try again.'}</p>
      {attemptsLeft === 0
        ? <Line icon={<WarningCircle size={20} aria-hidden="true" />}>You have used {maxAttempts === 1 ? 'the only attempt' : `all ${maxAttempts} attempts`} for this certification.</Line>
        : retakeHours > 0 && <Line icon={<Timer size={20} aria-hidden="true" />}>You can retake this certification after {retakeHours} hour{retakeHours === 1 ? '' : 's'}.</Line>}
      <div className="ex-actions"><button type="button" className="ex-btn ex-pri" onClick={onBackToCertification}>Back to certification</button></div>
    </>
  );

  return (
    <Frame>
      <div className="ex-res ex-up">
        <div className="ex-panel" data-passed={passed}>{panel}</div>
        <div className="ex-scores">
          <div style={{ display: 'grid', justifyItems: 'center', textAlign: 'center' }}>
            <ScoreGauge score={result.score} passmark={passmark} passed={result.passed} track="var(--track)" scoreColor="var(--ink)" mutedColor="var(--muted)" tickColor="var(--ink)" width={220} />
            <p style={{ marginTop: 12, fontSize: 15, lineHeight: '23px', color: 'var(--muted)' }}>
              {result.correctQuestions != null && result.totalQuestions != null && <>Scored <strong style={{ color: 'var(--ink)' }}>{result.correctQuestions} of {result.totalQuestions}</strong> correct. </>}Pass mark {passmark}%.
            </p>
          </div>
          {strengths.length > 0 && <><h2>Strengths</h2><SkillBars skills={strengths} passmark={passmark} /></>}
          {gaps.length > 0 && <><h2>Areas to improve</h2><SkillBars skills={gaps} passmark={passmark} /></>}
          {!result.practice && <button type="button" onClick={onLeave} style={{ display: 'block', minHeight: 44, marginTop: 28, padding: 0, border: 0, background: 'none', font: 'inherit', fontSize: 15, fontWeight: 700, color: 'inherit', cursor: 'pointer' }}>Back to certifications</button>}
        </div>
        {review.length > 0 && (
          <div className="ex-notes">
            <h2 style={{ marginBottom: 6, fontSize: 19, lineHeight: '26px' }}>Review</h2>
            {review.map((item, i) => (
              <div key={item.id} className="ex-note">
                <Verdict ok={item.correct} />
                <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <strong>{i + 1}. {item.question}</strong>
                  {item.checks
                    // Build the chart: each check with its reason.
                    ? item.checks.map(check => <div key={check.name} className="ex-check"><Verdict ok={check.ok} /><span><strong>{check.name}.</strong> {check.why}</span></div>)
                    : !item.correct && item.correctAnswer && <p style={{ marginTop: 4 }}><span style={{ color: 'var(--muted)' }}>Correct answer:</span> {item.correctAnswer}</p>}
                  {item.explanation && <p style={{ marginTop: 4, color: 'var(--muted)' }}>{item.explanation}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Frame>
  );
}

const Frame = ({ children }: { children: ReactNode }) => <main style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '40px 16px' }}>{children}</main>;

const Line = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <p style={{ marginTop: 24, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 500 }}>{icon}<span>{children}</span></p>
);
