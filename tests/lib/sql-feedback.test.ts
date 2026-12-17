import { describe, expect, it } from 'vitest';
import { compareResults, describeSqlMismatch, type SQLResult } from '@/lib/sql-engine';

const r = (columns: string[], rows: unknown[][]): SQLResult => ({ columns, rows } as SQLResult);
const expected = r(['product', 'total_ghs'], [['Merchant Pay', 2700], ['Send Money', 2000], ['Bill Pay', 950]]);

// Every case here fails the real check first, as in the route.
function describe_(actual: SQLResult, exp: SQLResult, options = {}, query = '', solution = '') {
  expect(compareResults(actual, exp, options).passed).toBe(false);
  return describeSqlMismatch(actual, exp, options, query, solution);
}

describe('describeSqlMismatch', () => {
  it('reports a wrong column count', () => {
    expect(describe_(r(['product'], [['Merchant Pay']]), expected)).toBe('The question requires 2 columns. Your result has 1.');
  });

  it('names the columns to rename when only the names are wrong', () => {
    expect(describe_(r(['product', 'amount'], expected.rows), expected)).toBe('Your values are correct. Rename amount to total_ghs.');
  });

  it('asks to check names and order when the names and the values are wrong', () => {
    expect(describe_(r(['product', 'amount'], [['Merchant Pay', 1], ['Send Money', 2], ['Bill Pay', 3]]), expected))
      .toBe('Check your column names and their order against the question.');
  });

  it('says there are more or fewer rows, without the counts, naming only clauses the query uses', () => {
    const more = describe_(r(expected.columns, [...expected.rows, ['Airtime', 350]]), expected, {},
      "SELECT product, SUM(amount_ghs) AS total_ghs FROM transactions WHERE status = 'success' GROUP BY product, region");
    const fewer = describe_(r(expected.columns, expected.rows.slice(0, 2)), expected, {},
      "SELECT product, SUM(amount_ghs) AS total_ghs FROM transactions WHERE status = 'success' GROUP BY product HAVING SUM(amount_ghs) > 900");
    expect(more).toBe('Your result has more rows than expected. Check your WHERE filter and what you group by.');
    expect(fewer).toBe('Your result has fewer rows than expected. Check your WHERE filter and your HAVING condition.');
    expect(more + fewer).not.toMatch(/\d/);
  });

  it('does not mention clauses the query does not have', () => {
    const more = describe_(r(expected.columns, [...expected.rows, ['Airtime', 350]]), expected, {}, 'SELECT product, amount_ghs AS total_ghs FROM transactions');
    const fewer = describe_(r(expected.columns, expected.rows.slice(0, 2)), expected, {}, "SELECT 'join where' AS product -- JOIN in a comment");
    expect(more).toBe('Your result has more rows than expected. Check which records the question asks you to return.');
    expect(fewer).toBe('Your result has fewer rows than expected. Check that your query returns every row the question asks for.');
  });

  it('for too many rows, suggests only clauses the query or the saved solution uses', () => {
    const exp = r(['region'], [['Northern'], ['Ashanti']]);
    const all = r(['region'], [['Northern'], ['Ashanti'], ['Northern']]);
    // Forgot DISTINCT: no WHERE suggestion, as the exercise needs no filter.
    expect(describe_(all, exp, {}, 'SELECT region FROM sales', 'SELECT DISTINCT region FROM sales'))
      .toBe('Your result has more rows than expected. Check whether you need DISTINCT.');
    // Wrong LIMIT: points at the learner's own LIMIT.
    expect(describe_(all, exp, {}, 'SELECT region FROM sales LIMIT 3', 'SELECT region FROM sales LIMIT 2'))
      .toBe('Your result has more rows than expected. Check your LIMIT.');
    // Groups the solution filters with HAVING.
    expect(describe_(all, exp, {}, 'SELECT region FROM sales GROUP BY region', 'SELECT region FROM sales GROUP BY region HAVING COUNT(*) > 1'))
      .toBe('Your result has more rows than expected. Check what you group by and whether you need a HAVING condition.');
  });

  it('reports an empty result as fewer rows', () => {
    expect(describe_(r(expected.columns, []), expected)).toMatch(/fewer rows/);
  });

  it('reports the right rows in the wrong order', () => {
    expect(describe_(r(expected.columns, [...expected.rows].reverse()), expected, { ordered: true }))
      .toBe('Your rows are correct but in the wrong order. Check your ORDER BY clause.');
  });

  it('names the columns whose values are off, without the values', () => {
    const msg = describe_(r(expected.columns, [['Merchant Pay', 2700], ['Send Money', 2100], ['Bill Pay', 950]]), expected);
    expect(msg).toBe('The values in total_ghs do not match. Check your calculation.');
    expect(msg).not.toContain('2000');
  });

  it('reports values paired up wrongly, pointing at the JOIN when there is one', () => {
    const swapped = r(expected.columns, [['Merchant Pay', 2000], ['Send Money', 2700], ['Bill Pay', 950]]);
    expect(describe_(swapped, expected, {}, 'SELECT p.product, s.total_ghs FROM p JOIN s ON s.rn = p.rn'))
      .toBe('The individual column values are correct, but they are grouped together incorrectly. Check your JOIN.');
    expect(describe_(swapped, expected))
      .toBe('The individual column values are correct, but they are grouped together incorrectly. Check how each row is built.');
  });

  it('treats duplicate rows with different frequencies as values that are off', () => {
    const exp = r(['region'], [['Northern'], ['Northern'], ['Ashanti']]);
    expect(describe_(r(['region'], [['Northern'], ['Ashanti'], ['Ashanti']]), exp)).toBe('The values in region do not match. Check your calculation.');
  });

  it('compares NULL as a value of its own', () => {
    const exp = r(['region', 'n'], [['Northern', null], ['Ashanti', 2]]);
    expect(describe_(r(['region', 'n'], [['Northern', 0], ['Ashanti', 2]]), exp)).toBe('The values in n do not match. Check your calculation.');
  });

  it.each([100.006, 100.009])('reports wrong order, not a calculation, for %s against 100 within a 0.01 tolerance', (value) => {
    const exp = r(['product', 'total_ghs'], [['A', 100], ['B', 200]]);
    expect(describe_(r(exp.columns, [['B', 200], ['A', value]]), exp, { ordered: true, numericTolerance: 0.01 }))
      .toBe('Your rows are correct but in the wrong order. Check your ORDER BY clause.');
  });

  it('leaves the grading message for a column name mismatch as it was', () => {
    expect(compareResults(r(['product', 'amount'], expected.rows), expected).message)
      .toBe('Column names or order do not match the expected result.');
  });

  it('does not call a value within the tolerance off, ordered or not', () => {
    const exp = r(['product', 'total_ghs'], [['A', 100], ['B', 200]]);
    // Ordered grading accepts 100.004 within 0.01, so only the order is wrong.
    expect(describe_(r(exp.columns, [['B', 200], ['A', 100.004]]), exp, { ordered: true, numericTolerance: 0.01 }))
      .toBe('Your rows are correct but in the wrong order. Check your ORDER BY clause.');
    // Unordered grading compares exactly, so it fails; the value is still not reported as off.
    expect(describe_(r(exp.columns, [['A', 100.004], ['B', 200]]), exp, { numericTolerance: 0.01 }))
      .not.toMatch(/values in total_ghs/);
  });
});
