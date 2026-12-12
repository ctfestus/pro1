import { describe, it, expect } from 'vitest';

import { itemNamesFor, projectNamesFor, quizRunsFor } from '@/lib/course-quizzes';

const S = (id: string) => ({ id, isSection: true });
const L = (id: string) => ({ id, lessonOnly: true });
const Q = (id: string, type = 'multiple_choice') => ({ id, type });
const P = (id: string) => ({ id, type: 'written_response' });

describe('course quizzes', () => {
  it('groups questions next to each other in a module into one quiz', () => {
    const qs = [S('s1'), L('l1'), Q('a'), Q('b', 'fill_blank'), Q('c', 'compare'), L('l2'), Q('d')];
    const runs = quizRunsFor(qs);
    expect(runs[2]?.members).toEqual([2, 3, 4]);
    expect(runs[3]).toBe(runs[2]);
    expect(runs[6]?.members).toEqual([6]);
    expect(runs.map(r => r?.name ?? '')).toEqual(['', '', 'Quiz 1', 'Quiz 1', 'Quiz 1', '', 'Quiz 2']);
  });

  it('starts a new quiz at each module, and leaves projects, labs and lessons out', () => {
    const qs = [S('s1'), Q('a'), S('s2'), Q('b'), P('p'), Q('c', 'sql_exercise'), Q('d')];
    const runs = quizRunsFor(qs);
    expect(runs[1]).not.toBe(runs[3]);
    expect(runs.map(r => r?.name ?? '')).toEqual(['', 'Quiz', '', 'Quiz 1', '', '', 'Quiz 2']);
  });

  it('numbers projects in course order only when there are several', () => {
    expect(projectNamesFor([S('s'), P('a'), Q('q'), P('b')])).toEqual(['', 'Project 1', '', 'Project 2']);
    expect(projectNamesFor([P('a'), Q('q')])).toEqual(['Project', '']);
  });

  it('names graded items for messages by quiz, project or lab', () => {
    const qs = [S('s1'), Q('a'), Q('b'), L('l'), Q('c'), P('p'), Q('x', 'python_exercise')];
    expect(itemNamesFor(qs)).toEqual(['', 'Quiz 1, Q1', 'Quiz 1, Q2', '', 'Quiz 2 question', 'Project', 'A lab']);
  });
});
