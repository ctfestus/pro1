// Where the private half of a "Check the AI" exercise lives: course_answer_keys.
// It travels on the question as `answerCheckKey` between the editor and the save routes, which take
// it off here before the course is written (normalizeQuestions also drops it, as a second guard).

import type { SupabaseClient } from '@supabase/supabase-js';
import { emptyAnswerCheckKey, MAX_HIDDEN_CASES, type AnswerCheckKey } from '@/lib/answer-check';

type Keys = Map<string, AnswerCheckKey>;

const text = (v: unknown) => String(v ?? '').slice(0, 60_000);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** Drafts may be incomplete, so this settles types only; reportAnswerCheck (lib/answer-check-server) says what is missing. */
export function cleanAnswerCheckKey(raw: any): AnswerCheckKey {
  const aiIsRight = raw?.aiIsRight === true;
  const tolerance = Number(raw?.numberTolerance) || 0;
  return {
    ...emptyAnswerCheckKey(),
    ...Object.fromEntries(['numberLabel', 'wrongDecision', 'wrongReason', 'rightReasonNote', 'studentReply', 'bossReply', 'lesson'].map(k => [k, text(raw?.[k])])),
    aiIsRight,
    reasons: list(raw?.reasons).slice(0, 8).map(text),
    rightReason: Number.isInteger(raw?.rightReason) ? raw.rightReason : -1,
    number: typeof raw?.number === 'number' && Number.isFinite(raw.number) ? raw.number : null,
    ...(tolerance > 0 ? { numberTolerance: tolerance } : {}),
    correctQuery: aiIsRight ? '' : text(raw?.correctQuery),
    hiddenCases: list(raw?.hiddenCases).slice(0, MAX_HIDDEN_CASES + 1).map(c => ({ message: text(c?.message), seedSql: text(c?.seedSql) })),
    testQueries: list(raw?.testQueries).slice(0, 20).map(t => ({ query: text(t?.query), shouldPass: t?.shouldPass === true })),
  };
}

const isCheck = (q: any) => q?.type === 'answer_check' && !!q.id;

/** The keys sent with a course's questions. A question without one keeps the key it already has. */
export function sentAnswerKeys(questions: unknown): Keys {
  return new Map(list(questions).filter(q => isCheck(q) && q.answerCheckKey).map(q => [String(q.id), cleanAnswerCheckKey(q.answerCheckKey)]));
}

export async function loadAnswerKeys(db: SupabaseClient, courseId: string, questions: unknown): Promise<Keys> {
  if (!list(questions).some(isCheck)) return new Map();
  const { data, error } = await db.from('course_answer_keys').select('question_id, key').eq('course_id', courseId);
  if (error) throw new Error(`Could not read the private answers: ${error.message}`);
  return new Map((data ?? []).map((r: any) => [String(r.question_id), r.key as AnswerCheckKey]));
}

export async function saveAnswerKeys(db: SupabaseClient, courseId: string, keys: Keys): Promise<void> {
  if (!keys.size) return;
  const { error } = await db.from('course_answer_keys')
    .upsert([...keys].map(([question_id, key]) => ({ course_id: courseId, question_id, key })), { onConflict: 'course_id,question_id' });
  if (error) throw new Error(`Could not save the private answers: ${error.message}`);
}

/**
 * Saves private answers and then the course. When the course is not saved, the answers go back as they were,
 * so students never get one version of a question marked by another. Returns the course's error.
 */
export async function saveWithAnswerKeys<E>(
  db: SupabaseClient, courseId: string, keys: Keys, saveCourse: () => PromiseLike<{ error: E | null }>,
): Promise<E | null> {
  const before = await loadAnswerKeys(db, courseId, [...keys.keys()].map(id => ({ id, type: 'answer_check' })));
  await saveAnswerKeys(db, courseId, keys);
  let saved = false;
  try {
    const { error } = await saveCourse();
    saved = !error;
    return error;
  } finally {
    if (!saved) {
      await saveAnswerKeys(db, courseId, before);
      const added = [...keys.keys()].filter(id => !before.has(id));
      if (added.length) {
        const { error } = await db.from('course_answer_keys').delete().eq('course_id', courseId).in('question_id', added);
        if (error) console.error('[answer-check] could not remove unsaved answers:', error.message);
      }
    }
  }
}

/** Puts each key back on its question, for checking or exporting. Never send the result to a student. */
export const withAnswerKeys = (questions: unknown, keys: Keys): any[] =>
  list(questions).map(q => (isCheck(q) && keys.has(String(q.id)) ? { ...q, answerCheckKey: keys.get(String(q.id)) } : q));
