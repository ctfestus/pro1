import { describe, expect, it } from 'vitest';
import { compareResults, describeSqlMismatch, type SQLResult } from '@/lib/sql-engine';

const r = (columns: string[], rows: unknown[][]): SQLResult => ({ columns, rows } as SQLResult);
const expected = r(['product', 'total_ghs'], [['Merchant Pay', 2700], ['Send Money', 2000], ['Bill Pay', 950]]);

// Every case here fails the real check first, as in the route.
function describe_(actual: SQLResult, exp: SQLResult, options = {}) {
  expect(compareResults(actual, exp, options).passed).toBe(false);
  return describeSqlMismatch(actual, exp, options);
}

describe('describeSqlMismatch', () => {
  it('reports a wrong column count', () => {
    expect(describe_(r(['product'], [['Merchant Pay']]), expected)).toBe('The question requires 2 columns. Your result has 1.');
  });

  it('names the columns to rename when only the names are wrong', () => {
    expect(describe_(r(['product', 'amount'], expected.rows), expected)).toBe('Your results are correct. Rename amount to total_ghs.');
  });

  it('asks to check names and order when the names and the values are wrong', () => {
    expect(describe_(r(['product', 'amount'], [['Merchant Pay', 1], ['Send Money', 2], ['Bill Pay', 3]]), expected))
      .toBe('Check your column names and their order against the question.');
  });

  it('says there are more or fewer rows, without the counts', () => {
    const more = describe_(r(expected.columns, [...expected.rows, ['Airtime', 350]]), expected);
    const fewer = describe_(r(expected.columns, expected.rows.slice(0, 2)), expected);
    expect(more).toBe('Your result has more rows than expected. Check your filters, joins or grouping.');
    expect(fewer).toBe('Your result has fewer rows than expected. Check your filters and join conditions.');
    expect(more + fewer).not.toMatch(/\d/);
  });

  it('reports an empty result as fewer rows', () => {
    expect(describe_(r(expected.columns, []), expected)).toMatch(/fewer rows/);
  });

  it('reports the right rows in the wrong order', () => {
    expect(describe_(r(expected.columns, [...expected.rows].reverse()), expected, { ordered: true }))
      .toBe('Your results are correct but in the wrong order. Check your ORDER BY clause.');
  });

  it('names the columns whose values are off, without the values', () => {
    const msg = describe_(r(expected.columns, [['Merchant Pay', 2700], ['Send Money', 2100], ['Bill Pay', 950]]), expected);
    expect(msg).toBe('The values in total_ghs do not match. Check your calculation.');
    expect(msg).not.toContain('2000');
  });

  it('reports values paired up wrongly', () => {
    expect(describe_(r(expected.columns, [['Merchant Pay', 2000], ['Send Money', 2700], ['Bill Pay', 950]]), expected))
      .toBe('The individual column values are correct, but they are grouped together incorrectly. Check your JOIN or GROUP BY.');
  });

  it('treats duplicate rows with different frequencies as values that are off', () => {
    const exp = r(['region'], [['Northern'], ['Northern'], ['Ashanti']]);
    expect(describe_(r(['region'], [['Northern'], ['Ashanti'], ['Ashanti']]), exp)).toBe('The values in region do not match. Check your calculation.');
  });

  it('compares NULL as a value of its own', () => {
    const exp = r(['region', 'n'], [['Northern', null], ['Ashanti', 2]]);
    expect(describe_(r(['region', 'n'], [['Northern', 0], ['Ashanti', 2]]), exp)).toBe('The values in n do not match. Check your calculation.');
  });

  it('does not call a value within the tolerance off, ordered or not', () => {
    const exp = r(['product', 'total_ghs'], [['A', 100], ['B', 200]]);
    // Ordered grading accepts 100.004 within 0.01, so only the order is wrong.
    expect(describe_(r(exp.columns, [['B', 200], ['A', 100.004]]), exp, { ordered: true, numericTolerance: 0.01 }))
      .toBe('Your results are correct but in the wrong order. Check your ORDER BY clause.');
    // Unordered grading compares exactly, so it fails; the value is still not reported as off.
    expect(describe_(r(exp.columns, [['A', 100.004], ['B', 200]]), exp, { numericTolerance: 0.01 }))
      .not.toMatch(/values in total_ghs/);
  });
});
