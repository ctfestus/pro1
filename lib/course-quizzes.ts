// How a course's graded items are named for learners and instructors. Questions next to each other
// in a module form one quiz: the player lists it once and steps through it, and the editor draws it
// as one block. Projects are named by number. Nothing here is saved: it is all read from the order
// of the slides, so every course, however it was made, groups the same way.

import { REVIEW_TYPES } from '@/lib/answer-rules';

/** A question that belongs in a quiz: graded, and not a project or a lab. */
export function isQuizQuestion(q: any): boolean {
  if (!q || q.isSection || q.lessonOnly || q.isDownloads || q.isLinkedInShare) return false;
  const type = q.type ?? 'multiple_choice';
  return !REVIEW_TYPES.includes(type) && type !== 'sql_exercise' && type !== 'python_exercise' && type !== 'answer_check';
}

/** A project: an AI-reviewed submission. */
export function isProject(q: any): boolean {
  return !!q && !q.isSection && !q.lessonOnly && REVIEW_TYPES.includes(q.type);
}

export interface QuizRun {
  /** Slide indexes of the quiz's questions, in order. */
  members: number[];
  /** "Quiz", or "Quiz 1", "Quiz 2" when its module has more than one. */
  name: string;
}

/** The quiz each slide belongs to (null for slides outside a quiz). */
export function quizRunsFor(questions: any[]): (QuizRun | null)[] {
  const at: (QuizRun | null)[] = (questions ?? []).map(() => null);
  let inModule: QuizRun[] = [];
  const nameModule = () => inModule.forEach((r, i) => { r.name = inModule.length > 1 ? `Quiz ${i + 1}` : 'Quiz'; });
  let run: QuizRun | null = null;
  (questions ?? []).forEach((q, idx) => {
    if (q?.isSection) { nameModule(); inModule = []; run = null; return; }
    if (!isQuizQuestion(q)) { run = null; return; }
    if (!run) { run = { members: [], name: 'Quiz' }; inModule.push(run); }
    run.members.push(idx);
    at[idx] = run;
  });
  nameModule();
  return at;
}

/** "Project", or "Project 1", "Project 2" in course order when there are several; '' for the rest. */
export function projectNamesFor(questions: any[]): string[] {
  const total = (questions ?? []).filter(isProject).length;
  let n = 0;
  return (questions ?? []).map(q => (!isProject(q) ? '' : total > 1 ? `Project ${++n}` : 'Project'));
}

/**
 * What to call each graded item in a sentence, such as "Quiz 1, Q2 has no correct answer": its quiz
 * and place in it, its project name, or "A lab". '' for items that are not graded.
 */
export function itemNamesFor(questions: any[]): string[] {
  const runs = quizRunsFor(questions);
  const projects = projectNamesFor(questions);
  return (questions ?? []).map((q, idx) => {
    const run = runs[idx];
    if (run) return run.members.length > 1 ? `${run.name}, Q${run.members.indexOf(idx) + 1}` : `${run.name} question`;
    if (projects[idx]) return projects[idx];
    if (q && !q.isSection && !q.lessonOnly && !q.isDownloads && !q.isLinkedInShare) return 'A lab';
    return '';
  });
}
