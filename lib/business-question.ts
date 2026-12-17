// The business question on an SQL exercise (CourseQuestion.businessQuestion): one check for
// whether a slide has one, where the learner's reply is saved, and what a new one starts with.

import type { BusinessQuestion } from '@/lib/course-schema';
import { toPlainText } from '@/lib/plain-text';

/** True when an SQL exercise carries a request with a message (the editor's empty box does not count). */
export function hasBusinessQuestion(question: any): boolean {
  return question?.type === 'sql_exercise' && !!toPlainText(question.businessQuestion?.message);
}

/** The `answers` key that holds the learner's reply to a slide's business question. */
export function businessReplyKey(questionId: string): string {
  return `__reply_${questionId}`;
}

/** True when the slide's request is still waiting for the learner's reply. */
export function awaitsBusinessReply(question: any, answers: Record<string, unknown>): boolean {
  return hasBusinessQuestion(question) && !answers[businessReplyKey(question.id)];
}

/** Who the review of a reply is written as: the sender's name and role, or "your manager" when both are blank. */
export function businessQuestionSender(question: Pick<BusinessQuestion, 'from' | 'role'>): string {
  return [question.from, question.role].map(part => (part ?? '').trim()).filter(Boolean).join(', ') || 'your manager';
}

/** What the editor fills in when an instructor turns the business question on. */
export const NEW_BUSINESS_QUESTION: BusinessQuestion = {
  from: '', role: '', message: '', modelAnswer: '', minScore: 60, maxWords: 100,
  rubric: ['Answers the request directly', 'Uses the numbers from the query result', 'Explains why it matters to the business'],
};
