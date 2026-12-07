import { describe, expect, it } from 'vitest';
import { itemIssues } from '@/lib/course-validation';
import { isAnswerRight } from '@/lib/answer-rules';
import { compareAnswerName, compareCardFilled, compareTables, newCompareCard, newCompareQuestion } from '@/lib/compare';
import type { ExcelSheetData } from '@/lib/excel-sheet';
import type { CompareKind, CourseQuestion } from '@/lib/course-schema';

const question = (over: Record<string, unknown> = {}) => ({
  compareKind: 'code' as CompareKind,
  id: 'q1', type: 'compare', question: 'Which query returns the top customer in each region?',
  codeLanguage: 'sql', options: [], correctAnswer: 'a',
  compareCards: [{ id: 'a', code: 'SELECT 1' }, { id: 'b', code: 'SELECT 2' }],
  ...over,
});

describe('compare questions', () => {
  it('is right only for the marked card', () => {
    expect(isAnswerRight(question(), 'a')).toBe(true);
    expect(isAnswerRight(question(), 'b')).toBe(false);
  });

  it('names cards by kind and position', () => {
    expect(compareAnswerName(question(), 'b')).toBe('Query 2');
    expect(compareAnswerName(question({ compareKind: 'excel' }), 'a')).toBe('Sheet 1');
    expect(compareAnswerName(question({ compareKind: 'claude' }), 'b')).toBe('Prompt 2');
  });

  it('is ready to publish with two filled cards and a marked answer', () => {
    expect(itemIssues(question(), 1)).toEqual([]);
  });

  it('flags a missing answer, too few cards and empty cards', () => {
    expect(itemIssues(question({ correctAnswer: 'z' }), 1)[0].flag).toBe('No correct answer');
    expect(itemIssues(question({ compareCards: [{ id: 'a', code: 'SELECT 1' }] }), 1).map(i => i.flag)).toContain('Needs two cards');
    expect(itemIssues(question({ compareCards: [{ id: 'a', code: 'SELECT 1' }, { id: 'b', code: ' ' }] }), 1)[0].flag).toBe('Empty card');
  });

  it('counts a Claude card as filled only with both prompt and reply', () => {
    expect(compareCardFilled('claude', { id: 'a', prompt: 'Summarise this' })).toBe(false);
    expect(compareCardFilled('claude', { id: 'a', prompt: 'Summarise this', reply: 'Q3 revenue rose.' })).toBe(true);
  });

  it('counts a new Excel card as empty, and reads numbers in imported cells', () => {
    expect(compareCardFilled('excel', newCompareCard('excel'))).toBe(false);
    const sheet = { name: 'S', cols: 2, rows: 2, cells: { A1: { v: 42 } }, frames: [] } as unknown as ExcelSheetData;
    expect(compareCardFilled('excel', { id: 'a', sheets: [sheet] })).toBe(true);
  });

  it('starts new questions with two SQL cards, the first marked right', () => {
    const q = newCompareQuestion();
    expect(q.compareCards).toHaveLength(2);
    expect(q.correctAnswer).toBe(q.compareCards?.[0].id);
  });

  it('adds a certification\'s shared tables and setup unless turned off', () => {
    const q = { id: 'q', type: 'compare', question: '', options: [], correctAnswer: '', sqlTables: [{ tableName: 'own', seedSql: 'CREATE TABLE own(x INT);' }] } as CourseQuestion;
    const shared = { sqlTables: [{ tableName: 'sales', csvUrl: 'https://example.com/sales.csv' }], setupSql: 'CREATE VIEW v AS SELECT 1;' };
    expect(compareTables(q, shared).map(t => t.tableName)).toEqual(['sales', 'own', 'setup']);
    expect(compareTables({ ...q, compareSharedData: false }, shared).map(t => t.tableName)).toEqual(['own']);
    expect(compareTables(q).map(t => t.tableName)).toEqual(['own']);
  });
});
