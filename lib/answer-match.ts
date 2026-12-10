// Short-answer checking for virtual experience questions.
//
// Answers are compared as text, except numbers with decimals: those also match when they are
// one step off in the last decimal place (91.5% for 91.6%), because rounding the same result
// can land either side depending on whether rounded figures were reused along the way.

const NUMBER = /^([-+]?)([\d,]*\.(\d+))(%?)$/;

function parse(s: string) {
  const m = s.replace(/\s+/g, '').match(NUMBER);
  if (!m) return null;
  return { value: Number(m[1] + m[2].replace(/,/g, '')), decimals: m[3].length, percent: m[4] === '%' };
}

/** True when the answer matches the expected one, allowing one step in the last decimal place. */
export function answerMatches(answer: string, expected: string): boolean {
  const normalize = (s: string) => s.replace(/<[^>]*>/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const a = normalize(answer);
  const e = normalize(expected);
  if (a === e) return true;
  const want = parse(e);
  const got = parse(a);
  if (!want || !got || want.percent !== got.percent) return false;
  return Math.abs(got.value - want.value) <= 10 ** -want.decimals + 1e-9;
}
