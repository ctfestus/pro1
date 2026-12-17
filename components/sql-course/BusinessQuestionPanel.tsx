'use client';

// The manager's request on an SQL exercise (question.businessQuestion). It opens once the query
// passes; the learner replies, and the AI marks the reply as a written response against the saved
// model answer and criteria. The reply is saved even when the review cannot run, so a busy AI or a
// spent daily allowance never strands a learner on the slide.

import { useState } from 'react';
import { CheckCircle, CircleNotch, PaperPlaneRight, XCircle } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { sanitizeRichText } from '@/lib/sanitize';
import { reviewGate, reviewPassed } from '@/lib/review-gate';
import type { ReviewTarget } from '@/lib/review-target';
import type { BusinessQuestion } from '@/lib/course-schema';
import { refreshAiReviewEntitlement } from '@/lib/use-ai-review-entitlement';
import { toPlainText } from '@/lib/plain-text';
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

/** The review in the space a message panel has: the verdict, then what worked and what to change. */
function ReplyReview({ result, isDark }: { result: ShortAnswerResult; isDark: boolean }) {
  const grades = result.rubricGrades ?? [];
  const worked = grades.filter(g => g.passed).map(g => g.comment).filter(Boolean);
  const change = grades.filter(g => !g.passed).map(g => g.fix || g.comment).filter(Boolean);
  if (!grades.length && result.feedback) (result.passed ? worked : change).push(result.feedback);
  const text  = isDark ? '#ACB8C5' : '#111111';
  const muted = isDark ? '#A8B5C2' : '#555555';
  const parts = [
    { label: 'What worked', items: worked },
    { label: 'What to change', items: change },
  ].filter(part => part.items.length);
  return (
    <div className="rounded-xl p-3.5" style={{ background: isDark ? '#1E1F26' : '#ffffff' }}>
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-bold"
        style={{ background: isDark ? 'rgba(255,255,255,0.08)' : '#ffffff', boxShadow: isDark ? undefined : 'inset 0 0 0 1px rgba(15,23,42,0.08)', color: result.passed ? '#16a34a' : '#b45309' }}>
        {result.passed ? <CheckCircle weight="fill" className="h-3.5 w-3.5" /> : <XCircle weight="fill" className="h-3.5 w-3.5" />}
        {result.passed ? 'Passed' : 'Not passed yet'}
      </span>
      {parts.map(part => (
        <div key={part.label} className="mt-2.5">
          <p className="text-[12px] font-bold" style={{ color: text }}>{part.label}</p>
          {part.items.map((item, i) => (
            <p key={i} className="mt-0.5 text-[12.5px] leading-relaxed" style={{ color: muted }}>{item}</p>
          ))}
        </div>
      ))}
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

export default function BusinessQuestionPanel({ question, saved, reviewTarget, draft, onDraftChange: setDraft, sending, onSendingChange: setSending, isDark, accentColor, onSave }: {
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
}) {
  // A saved reply that did not pass, or whose review never ran, can be sent again while tries remain.
  const [editing, setEditing] = useState(false);

  const shell  = isDark ? 'rgba(62,147,255,0.10)' : '#EEF5FF';
  const card   = isDark ? '#1E1F26' : '#ffffff';
  const text   = isDark ? '#ACB8C5' : '#111111';
  const muted  = isDark ? '#A8B5C2' : '#555555';
  const limit  = question.maxWords && question.maxWords > 0 ? question.maxWords : DEFAULT_MAX_WORDS;
  const words  = countWords(draft);
  const reviews = saved?.reviews ?? 0;
  const triesLeft = Math.max(0, MAX_REVIEWS - reviews);
  const passed = !!saved?.result?.passed;
  const showComposer = !!onSave && !sending && (!saved || editing);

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
    <div className="flex flex-col gap-3 rounded-2xl p-4" style={{ background: shell }}>
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-[12.5px] font-bold text-white" style={{ background: accentColor }}>
          {initials(question.from || '')}
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold leading-tight" style={{ color: text }}>{question.from}</p>
          {question.role && <p className="text-[11.5px] leading-tight" style={{ color: muted }}>{question.role}</p>}
        </div>
        {!saved && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider" style={{ color: muted }}>
            <RequestDot /> New request
          </span>
        )}
      </div>

      {/* The message is rich text from the editor. */}
      <div className="rounded-[4px_12px_12px_12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed [&_p]:my-0 [&_p+p]:mt-2 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline [&_strong]:font-semibold [&_table]:my-1.5 [&_td]:pr-3 [&_th]:pr-3 [&_th]:text-left"
        style={{ background: card, color: text }}
        dangerouslySetInnerHTML={{ __html: sanitizeRichText(question.message) }} />

      {saved && !editing && (
        <div className="max-w-[92%] self-end whitespace-pre-wrap rounded-[12px_4px_12px_12px] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white" style={{ background: accentColor }}>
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
          {saved.result && <ReplyReview result={saved.result} isDark={isDark} />}
          {saved.reviewError && (
            <p className="text-[12.5px] leading-relaxed" style={{ color: muted }}>
              Your reply is saved, so you can continue. {saved.reviewError}
            </p>
          )}
          {onSave && !passed && triesLeft > 0 && (
            <button type="button" onClick={tryAgain} className="self-start text-[12.5px] font-semibold" style={{ color: accentColor }}>
              Try again
            </button>
          )}
          {!passed && triesLeft === 0 && saved.result && (
            <p className="text-[11.5px]" style={{ color: muted }}>No tries left. Your reply is saved and you can continue.</p>
          )}
        </>
      )}

      {showComposer && (
        <>
          <div className="rounded-xl px-3 py-2" style={{ background: card }}>
            <textarea
              value={draft}
              onChange={e => setDraft(e.target.value)}
              maxLength={MAX_ANSWER_CHARS}
              placeholder="Reply in 2 to 3 sentences. Use the numbers in your result."
              className="h-24 w-full resize-none bg-transparent text-[13.5px] leading-relaxed outline-none"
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-white transition-opacity disabled:opacity-45"
                style={{ background: accentColor }}
              >
                <PaperPlaneRight weight="fill" className="h-3.5 w-3.5" /> Send
              </button>
            </div>
          </div>
          <p className="text-[11.5px]" style={{ color: muted }}>
            Your reply is marked by AI. You can send it {triesLeft} {triesLeft === 1 ? 'more time' : 'times'}.
          </p>
        </>
      )}
    </div>
  );
}
