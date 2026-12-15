// A student's way through a "Check the AI" exercise: which step they are on, what they may see there,
// and what each action does. No database: app/api/course loads and saves the state.
//
// Students can write their own course_attempts row, so every step after the first is signed. A state
// with a bad signature starts again from step 1, which means a step cannot be skipped by editing it.

import { createHmac, timingSafeEqual } from 'crypto';
import { answerCheckExercise, checkReason, type AnswerCheckKey } from '@/lib/answer-check';
import { answerCheckVersion, checkFix, type FixCheck } from '@/lib/answer-check-server';
import { parseAnswer } from '@/lib/grade-question';
import { SANDBOX_MAX_QUERY_CHARS, SandboxTimeoutError } from '@/lib/sql-sandbox';

/** 1 decide, 2 explain, 3 fix (only when the AI is wrong), 4 reply, 5 done. */
type Step = 1 | 2 | 3 | 4 | 5;

export interface AnswerCheckState {
  step: Step;
  version: string;
  proof?: string;
  passed?: boolean;
  solutionViewed?: boolean;
  ran?: boolean;
  query?: string;                                        // last query run
  fixQuery?: string;                                     // the fix that passed
  firstDecision?: 'right' | 'wrong';                     // first answers are kept for reporting
  firstReason?: { reason: number; number: string };
  tries: { decide: number; explain: number; fix: number };
  startedAt: string;
  checkedAt?: string;
  elapsedSeconds?: number;
}

export interface AttemptContext { courseId: string; studentId: string; question: any; key: AnswerCheckKey }

export function signAnswerCheck(courseId: string, studentId: string, questionId: string, version: string, step: number): string {
  const secret = process.env.COURSE_SQL_PROOF_SECRET || process.env.COURSE_PYTHON_PROOF_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Proof secret not configured');
  const payload = JSON.stringify({ v: 1, kind: 'answer-check', courseId, studentId, questionId, version, step });
  return `v1:${createHmac('sha256', secret).update(payload).digest('hex')}`;
}

function signed(courseId: string, studentId: string, questionId: string, s: any): boolean {
  if (typeof s?.proof !== 'string') return false;
  const a = Buffer.from(s.proof), b = Buffer.from(signAnswerCheck(courseId, studentId, questionId, String(s.version), Number(s.step)));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Does this stored answer count as a pass? `version` is the exercise as it is now. */
export function answerCheckPassed(courseId: string, studentId: string, questionId: string, version: string | undefined, answer: unknown): boolean {
  const s = parseAnswer(answer);
  return !!s && s.passed === true && !s.solutionViewed && s.step === 5 && s.version === version && signed(courseId, studentId, questionId, s);
}

/**
 * The student's state. When marking has changed since they worked on it they start again, with
 * `updated` set so the screen can say why, unless the course is `finished` and never marked again.
 */
export function readAnswerCheck(ctx: AttemptContext, stored: unknown, finished: boolean): { state: AnswerCheckState; updated: boolean } {
  const version = answerCheckVersion(answerCheckExercise(ctx.question), ctx.key);
  const s = parseAnswer(stored);
  const known = !!s && typeof s === 'object' && s.version;
  const updated = !!known && s.version !== version && !finished;
  if (known && !updated && (s.step === 1 || signed(ctx.courseId, ctx.studentId, ctx.question.id, s))) return { state: s, updated };
  return {
    state: {
      step: 1, version, tries: { decide: 0, explain: 0, fix: 0 }, startedAt: new Date().toISOString(),
      ...(known && s.firstDecision ? { firstDecision: s.firstDecision } : {}),
      ...(known && s.firstReason ? { firstReason: s.firstReason } : {}),
    },
    updated,
  };
}

/** What the student may see at their step. The verdict and everything after it wait for step 1. */
export function viewAnswerCheck({ question, key }: AttemptContext, s: AnswerCheckState) {
  const step = s.step;
  return {
    step,
    ran: !!s.ran,
    query: step === 5 ? (key.aiIsRight ? question.answerCheck?.query : s.fixQuery) : s.query,
    solutionViewed: !!s.solutionViewed,
    ...(step >= 2 || s.solutionViewed ? { aiIsRight: key.aiIsRight } : {}),
    ...(step === 2 ? { reasons: key.reasons, numberLabel: key.numberLabel } : {}),
    ...(step === 3 || (step === 4 && key.aiIsRight) ? { note: key.rightReasonNote } : {}),
    ...(step === 5 ? { studentReply: key.studentReply, bossReply: key.bossReply, lesson: key.lesson } : {}),
    ...(s.solutionViewed ? {
      solution: {
        reason: key.reasons[key.rightReason], numberLabel: key.numberLabel, number: key.number,
        note: key.rightReasonNote, ...(key.aiIsRight ? {} : { query: key.correctQuery }),
      },
    } : {}),
  };
}
export type AnswerCheckView = ReturnType<typeof viewAnswerCheck>;

export interface AnswerCheckFeedback { feedback?: string; fix?: FixCheck }

/** Applies one action to `state` in place. Returns what to tell the student, or throws BadStep. */
export class BadStep extends Error {}

export async function actOnAnswerCheck(ctx: AttemptContext, state: AnswerCheckState, action: string, body: any): Promise<AnswerCheckFeedback> {
  const { key, question } = ctx;
  const at = (step: Step) => {
    if (state.solutionViewed) throw new BadStep('You have viewed the solution to this exercise.');
    if (state.step !== step) throw new BadStep('This step is not open. Refresh the page to continue.');
  };
  const advance = (step: Step) => {
    state.step = step;
    state.proof = signAnswerCheck(ctx.courseId, ctx.studentId, question.id, state.version, step);
  };

  switch (action) {
    case 'run': {
      if (state.step === 5) return {};
      state.ran = true;
      state.query = String(body.query ?? '').slice(0, SANDBOX_MAX_QUERY_CHARS);
      return {};
    }
    case 'decide': {
      at(1);
      if (typeof body.trust !== 'boolean') throw new BadStep('Choose an answer first.');
      state.tries.decide += 1;
      state.firstDecision ??= body.trust ? 'right' : 'wrong';
      if (body.trust !== key.aiIsRight) return { feedback: key.wrongDecision };
      advance(2);
      return {};
    }
    case 'explain': {
      at(2);
      if (!Number.isInteger(body.reason)) throw new BadStep('Choose an answer first.');
      const typed = String(body.number ?? '').slice(0, 40);
      state.tries.explain += 1;
      state.firstReason ??= { reason: body.reason, number: typed };
      const { reasonRight, numberRight } = checkReason(key, body.reason, typed);
      if (!reasonRight) return { feedback: key.wrongReason };
      if (!numberRight) {
        return { feedback: key.aiIsRight
          ? 'That is the right proof. The number is not right yet. Look at the rows again.'
          : 'You found the problem. The number is not right yet. Work out the correct answer, then compare it with the first answer.' };
      }
      advance(key.aiIsRight ? 4 : 3);
      return {};
    }
    case 'fix': {
      at(3);
      const query = String(body.query ?? '');
      state.tries.fix += 1;
      state.query = query.slice(0, SANDBOX_MAX_QUERY_CHARS);
      let fix: FixCheck;
      try {
        const { tables, ordered, numericTolerance } = answerCheckExercise(question);
        fix = await checkFix({ tables, key, query, ordered, numericTolerance });
      } catch (err) {
        if (!(err instanceof SandboxTimeoutError)) throw err;
        fix = { passed: false, shop: { passed: false, error: err.message } };
      }
      if (fix.passed) { state.fixQuery = state.query; advance(4); }
      return { fix };
    }
    case 'send': {
      at(4);
      advance(5);
      state.passed = true;
      state.checkedAt = new Date().toISOString();
      state.elapsedSeconds = Math.max(0, (Date.now() - Date.parse(state.startedAt)) / 1000);
      return {};
    }
    case 'solution': {
      // A right answer already given is not taken away.
      if (state.step >= 4) throw new BadStep('You have already solved this exercise.');
      state.solutionViewed = true;
      state.passed = false;
      state.checkedAt = new Date().toISOString();
      return {};
    }
    default: throw new BadStep('Unknown action');
  }
}
