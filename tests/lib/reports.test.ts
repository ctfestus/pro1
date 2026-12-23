import { describe, expect, it } from 'vitest';
import { axisFor, firstCompletions, inPeriod, periodName, periodStart, periodsBetween, shiftPeriod, toDay } from '@/lib/reports';

describe('report periods', () => {
  it('starts weeks on Monday, across a year end', () => {
    expect(periodStart('week', '2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(periodStart('week', '2026-12-28')).toBe('2026-12-28'); // Monday
    expect(periodStart('week', '2027-01-01')).toBe('2026-12-28');
  });

  it('moves by whole months and years', () => {
    expect(shiftPeriod('month', '2026-12-01', 1)).toBe('2027-01-01');
    expect(shiftPeriod('month', '2026-01-01', -1)).toBe('2025-12-01');
    expect(shiftPeriod('year', '2026-01-01', -1)).toBe('2025-01-01');
  });

  it('lists every period, with no gap for empty ones', () => {
    expect(periodsBetween('month', '2026-10-15', '2027-01-02')).toEqual(['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']);
  });

  it('puts each row in exactly one period', () => {
    const rows = ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'].map(day => ({ studentId: day, day }));
    expect(inPeriod(rows, '2026-12-01', '2027-01-01').map(r => r.day)).toEqual(['2026-12-01', '2026-12-31']);
  });

  it('uses UTC days and readable names', () => {
    expect(toDay('2026-12-23T23:59:59+00:00')).toBe('2026-12-23');
    expect(periodName('month', '2026-12-01')).toBe('December 2026');
  });
});

describe('firstCompletions', () => {
  it('counts a student once per course, on the earliest date', () => {
    const a = (student_id: string, course_id: string, completed_at: string) => ({ student_id, course_id, completed_at });
    expect(firstCompletions([
      a('s1', 'c1', '2026-12-05T10:00:00Z'), a('s1', 'c1', '2026-11-05T10:00:00Z'), a('s1', 'c2', '2026-12-06T10:00:00Z'), a('s2', 'c1', '2026-12-07T10:00:00Z'),
    ])).toEqual([
      { studentId: 's1', courseId: 'c1', date: '2026-11-05T10:00:00Z' },
      { studentId: 's1', courseId: 'c2', date: '2026-12-06T10:00:00Z' },
      { studentId: 's2', courseId: 'c1', date: '2026-12-07T10:00:00Z' },
    ]);
  });
});

it('gives the chart round axis steps that cover the tallest bar', () => {
  expect(axisFor(0)).toEqual({ step: 1, top: 4 });
  expect(axisFor(6)).toEqual({ step: 2, top: 6 });
  expect(axisFor(103)).toEqual({ step: 50, top: 150 });
  expect(axisFor(1266)).toEqual({ step: 500, top: 1500 });
});
