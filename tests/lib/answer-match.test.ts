// Short answers with decimals accept one step either way in the last decimal place, so a
// learner whose rounding lands on 91.5% for 91.6% is not marked wrong.
import { describe, expect, it } from 'vitest';
import { answerMatches } from '../../lib/answer-match';

describe('answerMatches', () => {
  it('accepts the exact answer, ignoring case and spaces', () => {
    expect(answerMatches(' 91.6% ', '91.6%')).toBe(true);
    expect(answerMatches('Yes', 'yes')).toBe(true);
  });

  it('accepts 0.1 either way for a one-decimal answer', () => {
    expect(answerMatches('91.5%', '91.6%')).toBe(true);
    expect(answerMatches('91.7%', '91.6%')).toBe(true);
    expect(answerMatches('6.1%', '6.0%')).toBe(true);
  });

  it('rejects anything further off', () => {
    expect(answerMatches('91.4%', '91.6%')).toBe(false);
    expect(answerMatches('92%', '91.6%')).toBe(false);
  });

  it('keeps the % sign and whole-number answers strict', () => {
    expect(answerMatches('91.6', '91.6%')).toBe(false);
    expect(answerMatches('0.916', '91.6%')).toBe(false);
    expect(answerMatches('6', '5')).toBe(false);
  });

  it('scales the step to the decimals in the expected answer', () => {
    expect(answerMatches('10.44', '10.45')).toBe(true);
    expect(answerMatches('10.35', '10.45')).toBe(false);
    expect(answerMatches('1,234.6', '1,234.5')).toBe(true);
  });
});
