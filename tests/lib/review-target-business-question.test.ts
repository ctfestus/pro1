// The reply to an SQL exercise's business question is marked as a written response, on the
// settings saved on the slide.
import { describe, expect, it } from 'vitest';
import { findReviewItem } from '@/lib/review-target';

const target = { source: 'course', contentId: 'course1', itemId: 'q1' } as any;
const stored = {
  questions: [{
    id: 'q1',
    type: 'sql_exercise',
    question: '<p>Return status and at_risk_amount.</p>',
    sqlExpectedResult: { columns: ['status', 'at_risk_amount'], rows: [['Failed', 2992.81]] },
    businessQuestion: {
      from: 'Kofi Mensah', role: 'Head of Mobile Money', message: 'Which one should we fix first?',
      modelAnswer: 'Send Money.', rubric: ['Names one type'], maxWords: 100,
    },
  }],
};

describe('findReviewItem: business question replies', () => {
  it('marks the reply on the saved request, model answer and criteria', () => {
    const item = findReviewItem(target, stored, 'written_response');
    expect(item).toMatchObject({
      question: 'Which one should we fix first?',
      expectedAnswer: 'Send Money.',
      rubric: ['Names one type'],
      writtenMaxWords: 100,
      minScore: 60,
    });
  });

  it('gives the reviewer the sender, the task and the result to check numbers against', () => {
    const item = findReviewItem(target, stored, 'written_response');
    expect(item.context).toContain('Kofi Mensah, Head of Mobile Money');
    expect(item.context).toContain('Return status and at_risk_amount.');
    expect(item.context).toContain('Failed | 2992.81');
  });

  it('finds nothing on an SQL exercise without a request, or for another review type', () => {
    const plain = { questions: [{ id: 'q1', type: 'sql_exercise' }] };
    expect(findReviewItem(target, plain, 'written_response')).toBeNull();
    expect(findReviewItem(target, stored, 'code_review')).toBeNull();
  });
});
