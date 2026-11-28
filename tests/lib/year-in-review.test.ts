import { describe, it, expect } from 'vitest';
import { reviewYear, topPercent, hasReview } from '@/lib/year-in-review';

describe('reviewYear', () => {
  it('covers the current year in December', () => {
    expect(reviewYear(new Date('2026-12-01T00:00:00Z'))).toBe(2026);
    expect(reviewYear(new Date('2026-12-31T23:59:59Z'))).toBe(2026);
  });
  it('covers the year just ended in January', () => {
    expect(reviewYear(new Date('2027-01-31T12:00:00Z'))).toBe(2026);
  });
  it('is off the rest of the year', () => {
    expect(reviewYear(new Date('2026-11-30T23:59:59Z'))).toBeNull();
    expect(reviewYear(new Date('2027-02-01T00:00:00Z'))).toBeNull();
  });
});

describe('topPercent', () => {
  it('ranks the learner among everyone with XP', () => {
    expect(topPercent(8450, 7, 100)).toBe(8);
    expect(topPercent(9000, 0, 500)).toBe(1);
  });
  it('is left out past the top quarter, or with no XP', () => {
    expect(topPercent(100, 30, 100)).toBeNull();
    expect(topPercent(0, 0, 100)).toBeNull();
    expect(topPercent(50, 0, 0)).toBeNull();
  });
});

describe('hasReview', () => {
  const none = { courseCount: 0, experiences: [], paths: [], certCount: 0, assignmentCount: 0 };
  it('needs something finished, earned or submitted', () => {
    expect(hasReview(none)).toBe(false);
    expect(hasReview({ ...none, assignmentCount: 1 })).toBe(true);
    expect(hasReview({ ...none, experiences: ['Fintech Virtual Experience'] })).toBe(true);
  });
});
