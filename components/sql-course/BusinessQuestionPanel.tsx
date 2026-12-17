'use client';

// The manager's request on an SQL exercise (question.businessQuestion). It opens once the query
// passes; the learner replies, and the AI marks the reply as a written response against the saved
// model answer and criteria. The reply is saved even when the review cannot run, so a busy AI or a
// spent daily allowance never strands a learner on the slide.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { CheckCircle, CircleNotch, PaperPlaneRight, PencilSimple, XCircle } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { sanitizeRichText } from '@/lib/sanitize';
import { reviewGate, reviewPassed } from '@/lib/review-gate';
import type { ReviewTarget } from '@/lib/review-target';
import type { BusinessQuestion } from '@/lib/course-schema';
import { businessQuestionSender } from '@/lib/business-question';
import { refreshAiReviewEntitlement } from '@/lib/use-ai-review-entitlement';
import { toPlainText } from '@/lib/plain-text';
import { textOn } from '@/lib/events/page-theme';
import type { ShortAnswerResult } from '@/components/ShortAnswerReviewResult';

const MAX_REVIEWS = 2;
const DEFAULT_MAX_WORDS = 100;
// Mirrors MAX_ANSWER_CHARS in app/api/written-review/route.ts.
const MAX_ANSWER_CHARS = 6000;

/** What `answers.__reply_<id>` holds. `count` rises on every save so the newest one wins the merge. */
export interface BusinessReply {
  count: number;
  reviews: number;
  answerText: string;
  result?: ShortAnswerResult;
  reviewError?: string;
  submittedAt: string;
}

export function parseBusinessReply(raw: string | undefined): BusinessReply | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed?.answerText === 'string' && parsed.answerText.trim() ? parsed : null;
  } catch { return null; }
}

function countWords(value: string): number {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word[0] ?? '').join('').toUpperCase() || 'M';
}

/** The review in the space a message panel has: the verdict, then each criterion as a bullet under
 *  what worked or what to change. The sender's reply comes before it, as a message in the thread. */
function ReplyReview({ result, isDark, children }: { result: ShortAnswerResult; isDark: boolean; children?: ReactNode }) {
  const grades = result.rubricGrades ?? [];
  const text  = isDark ? '#ACB8C5' : '#111111';
  const muted = isDark ? '#A8B5C2' : '#555555';
  const parts = [
    { label: 'What worked', icon: <CheckCircle weight="fill" className="h-3.5 w-3.5" style={{ color: '#16a34a' }} />,
      items: grades.filter(g => g.passed).map(g => ({ criterion: g.criterion, note: g.comment })) },
    { label: 'What to change', icon: <PencilSimple weight="fill" className="h-3.5 w-3.5" style={{ color: '#d97706' }} />,
      // The criterion itself would give the answer away, so an unmet one shows only the sender's note.
      items: grades.filter(g => !g.passed).map(g => ({ criterion: '', note: g.fix || g.comment })) },
  ].filter(part => part.items.length);
  return (
    <div className="rounded-xl px-4 py-3.5" style={{ background: isDark ? '#1E1F26' : '#ffffff' }}>
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-bold"
        style={{ background: isDark ? 'rgba(255,255,255,0.08)' : '#ffffff', boxShadow: isDark ? undefined : 'inset 0 0 0 1px rgba(15,23,42,0.08)', color: result.passed ? '#16a34a' : '#b45309' }}>
        {result.passed ? <CheckCircle weight="fill" className="h-3.5 w-3.5" /> : <XCircle weight="fill" className="h-3.5 w-3.5" />}
        {result.passed ? 'Passed' : 'Not passed yet'}
      </span>
      {parts.map(part => (
        <div key={part.label}>
          <p className="mb-1.5 mt-3.5 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide" style={{ color: muted }}>
            {part.icon} {part.label}
          </p>
          <ul className="flex flex-col gap-2">
            {part.items.map((item, i) => (
              <li key={i} className="relative pl-3.5 text-[13px] leading-relaxed">
                <span className="absolute left-0.5 top-2 h-[5px] w-[5px] rounded-full" style={{ background: '#9aa4b2' }} aria-hidden="true" />
                {item.criterion && <strong className="block font-semibold" style={{ color: text }}>{item.criterion}</strong>}
                {item.note && <span className="block" style={{ color: item.criterion ? muted : text }}>{item.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {children}
    </div>
  );
}

/** The pulsing green dot that marks an unanswered request. */
export function RequestDot() {
  return (
    <span className="relative inline-flex h-2 w-2 flex-shrink-0" aria-hidden="true">
      <span className="absolute inset-0 rounded-full animate-ping" style={{ background: '#22c55e', opacity: 0.7 }} />
      <span className="relative h-2 w-2 rounded-full" style={{ background: '#22c55e' }} />
    </span>
  );
}

export default function BusinessQuestionPanel({ question, saved, reviewTarget, draft, onDraftChange: setDraft, sending, onSendingChange: setSending, isDark, accentColor, onSave, animateIn, onAnimated }: {
  question: BusinessQuestion;
  saved: BusinessReply | null;
  reviewTarget?: ReviewTarget;
  draft: string;
  onDraftChange: (draft: string) => void;
  /** Held by the player with the draft, so switching tabs mid-review cannot send twice. */
  sending: boolean;
  onSendingChange: (sending: boolean) => void;
  isDark: boolean;
  accentColor: string;
  /** Absent on a completed course: the saved reply is shown, nothing can be sent. */
  onSave?: (reply: BusinessReply) => void;
  /** Play the arrival (the card rises, a short typing pause, then the message) the first time it opens. */
  animateIn?: boolean;
  onAnimated?: () => void;
}) {
  // A saved reply that did not pass, or whose review never ran, can be sent again while tries remain.
  const [editing, setEditing] = useState(false);
  // Only a request still waiting for its first reply arrives with motion, and not for learners who
  // asked their device for less motion.
  const [intro] = useState(() => !!animateIn && !saved
    && !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const [typing, setTyping] = useState(intro);
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => { setTyping(false); onAnimated?.(); }, 1000);
    return () => clearTimeout(t);
    // Runs once, for the arrival this panel opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shell  = isDark ? 'rgba(62,147,255,0.10)' : '#EEF5FF';
  const card   = isDark ? '#1E1F26' : '#ffffff';
  const text   = isDark ? '#ACB8C5' : '#111111';
  const muted  = isDark ? '#A8B5C2' : '#555555';
  const limit  = question.maxWords && question.maxWords > 0 ? question.maxWords : DEFAULT_MAX_WORDS;
  const words  = countWords(draft);
  const reviews = saved?.reviews ?? 0;
  const triesLeft = Math.max(0, MAX_REVIEWS - reviews);
  const passed = !!saved?.result?.passed;
  const showComposer = !!onSave && !sending && !typing && (!saved || editing);
  // Soft tints of the course colour, with plain text, read on any accent; a solid fill does not.
  const soft   = `${accentColor}${isDark ? '42' : '33'}`;
  const softFg = isDark ? '#E3E8EE' : '#111111';
  const fade   = intro ? 'motion-safe:animate-[bq-fade_0.3s_ease_both]' : '';

  async function send() {
    const answerText = draft.trim().slice(0, MAX_ANSWER_CHARS);
    if (!onSave || !answerText || words > limit || sending) return;
    setSending(true);
    setEditing(false);
    const base = { count: (saved?.count ?? 0) + 1, answerText, submittedAt: new Date().toISOString() };
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/written-review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          depth: 'full',
          // Used only for a staff preview of unsaved content; a saved slide is marked on its stored settings.
          question: toPlainText(question.message),
          rubric: question.rubric,
          expectedAnswer: question.modelAnswer,
          minScore: question.minScore,
          maxWords: limit,
          replyAs: businessQuestionSender(question),
          studentAnswer: answerText,
          ...(reviewTarget ? { reviewTarget } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      refreshAiReviewEntitlement();
      if (!res.ok || json?.error) throw new Error(json?.error || 'The AI review is not available right now.');
      const criteria = Array.isArray(json.rubricGrades) ? json.rubricGrades.length : 0;
      const result: ShortAnswerResult = {
        passed: reviewPassed(json, json.minScore, criteria),
        score: reviewGate(json, criteria).score,
        ...(typeof json.minScore === 'number' ? { minScore: json.minScore } : {}),
        feedback: String(json.executiveSummary ?? ''),
        ...(criteria ? { rubricGrades: json.rubricGrades } : {}),
      };
      onSave({ ...base, reviews: reviews + 1, result });
    } catch (err: any) {
      onSave({ ...base, reviews, reviewError: err?.message || 'The AI review is not available right now.' });
    } finally {
      setDraft('');
      setSending(false);
    }
  }

  function tryAgain() {
    // Keep an edit already under way (the panel may have been closed and reopened since).
    if (!draft.trim()) setDraft(saved?.answerText ?? '');
    setEditing(true);
  }

  return (
    <div className={`flex flex-col gap-3 rounded-2xl p-4 ${intro ? 'motion-safe:animate-[bq-rise_0.32s_cubic-bezier(.2,.8,.2,1)_both]' : ''}`} style={{ background: shell }}>
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-[12.5px] font-bold" style={{ background: soft, color: softFg }}>
          {initials(question.from || '')}
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold leading-tight" style={{ color: text }}>{question.from}</p>
          {question.role && <p className="text-[11.5px] leading-tight" style={{ color: muted }}>{question.role}</p>}
        </div>
        {!saved && (
          <span className="ml-auto inline-flex items-center" role="img" aria-label="New request">
            <RequestDot />
          </span>
        )}
      </div>

      {typing && (
        <div className="flex w-16 gap-1 rounded-[4px_12px_12px_12px] px-3.5 py-3" style={{ background: card }} aria-hidden="true">
          {[0, 150, 300].map(delay => (
            <span key={delay} className="h-1.5 w-1.5 rounded-full animate-[bq-blink_1s_infinite]" style={{ background: '#9aa4b2', animationDelay: `${delay}ms` }} />
          ))}
        </div>
      )}

      {/* The message is rich text from the editor. */}
      {!typing && <div className={`${fade} rounded-[4px_12px_12px_12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed [&_p]:my-0 [&_p+p]:mt-2 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline [&_strong]:font-semibold [&_table]:my-1.5 [&_td]:pr-3 [&_th]:pr-3 [&_th]:text-left`}
        style={{ background: card, color: text }}
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(question.message) }} />}

      {saved && !editing && (
        <div className="max-w-[92%] self-end whitespace-pre-wrap rounded-[12px_4px_12px_12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed" style={{ background: soft, color: softFg }}>
          {saved.answerText}
        </div>
      )}

      {sending && (
        <div className="flex items-center gap-2 text-[12.5px]" style={{ color: muted }}>
          <CircleNotch weight="bold" className="h-3.5 w-3.5 animate-spin" style={{ color: accentColor }} />
          Reviewing your reply
        </div>
      )}

      {saved && !editing && !sending && (
        <>
          {saved.result?.feedback && (
            <div className="max-w-[92%] whitespace-pre-wrap rounded-[4px_12px_12px_12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed" style={{ background: card, color: text }}>
              {saved.result.feedback}
            </div>
          )}
          {saved.result && (
            <ReplyReview result={saved.result} isDark={isDark}>
              {onSave && !passed && triesLeft > 0 && (
                <div className="mt-3.5">
                  <button type="button" onClick={tryAgain} className="text-[12.5px] font-semibold" style={{ color: accentColor }}>
                    Try again
                  </button>
                  <p className="mt-1 text-[12px]" style={{ color: muted }}>You can send it {triesLeft} more {triesLeft === 1 ? 'time' : 'times'}.</p>
                </div>
              )}
              {!passed && triesLeft === 0 && (
                <p className="mt-3.5 text-[12px]" style={{ color: muted }}>No tries left. Your reply is saved and you can continue.</p>
              )}
            </ReplyReview>
          )}
          {saved.reviewError && (
            <p className="text-[12.5px] leading-relaxed" style={{ color: muted }}>
              Your reply is saved, so you can continue. {saved.reviewError}
            </p>
          )}
          {saved.reviewError && onSave && !passed && triesLeft > 0 && (
            <button type="button" onClick={tryAgain} className="self-start text-[12.5px] font-semibold" style={{ color: accentColor }}>
              Try again
            </button>
          )}
        </>
      )}

      {showComposer && (
        <>
          {/* The rounded card carries the focus ring; the box inside drops the square site-wide one. */}
          <div className={`${fade} rounded-xl px-3 py-2 transition-shadow focus-within:shadow-[0_0_0_2px_var(--bq-ring)]`}
            style={{ background: card, '--bq-ring': accentColor } as CSSProperties}>
            <textarea
              value={draft}
              onChange={e => setDraft(e.target.value)}
              maxLength={MAX_ANSWER_CHARS}
              placeholder="Reply in 2 to 3 sentences. Use the numbers in your result."
              className="h-24 w-full resize-none bg-transparent text-[13.5px] leading-relaxed outline-none focus-visible:outline-none!"
              style={{ color: text, fontFamily: 'inherit' }}
            />
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[11.5px] tabular-nums" style={{ color: words > limit ? '#ef4444' : muted }}>
                {words} of {limit} words
              </span>
              <button
                type="button"
                onClick={send}
                disabled={words < 1 || words > limit}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold transition-opacity disabled:opacity-45"
                style={{ background: accentColor, color: textOn(accentColor) }}
              >
                <PaperPlaneRight weight="fill" className="h-3.5 w-3.5" /> Send
              </button>
            </div>
          </div>
          <p className={`${fade} text-[11.5px]`} style={{ color: muted }}>
            Your reply is marked by AI. You can send it {triesLeft} {triesLeft === 1 ? 'more time' : 'times'}.
          </p>
        </>
      )}
    </div>
  );
}
