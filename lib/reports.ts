// Dates and grouping for the dashboard Reports page. Days are UTC, and a period is named by its
// first day ('2026-12-01' is December when grouping by month). Weeks start on Monday.

export type Grouping = 'day' | 'week' | 'month' | 'year';

export type ReportData = {
  students: { id: string; name: string; date: string }[];
  completions: { studentId: string; courseId: string; date: string }[];
  courses: { id: string; title: string }[];
};

/** One sign-up or completion, on a UTC day. */
export type ReportRow = { studentId: string; courseId?: string; day: string };

const DAY_MS = 86_400_000;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const toDay = (value: string | number | Date) => new Date(value).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => toDay(time(day) + n * DAY_MS);

export function periodStart(by: Grouping, day: string) {
  if (by === 'day') return day;
  if (by === 'week') return addDays(day, -((new Date(time(day)).getUTCDay() + 6) % 7));
  return by === 'month' ? `${day.slice(0, 7)}-01` : `${day.slice(0, 4)}-01-01`;
}

/** The first day of the period `n` after (or, when negative, before) the one starting at `start`. */
export function shiftPeriod(by: Grouping, start: string, n: number) {
  if (by === 'day') return addDays(start, n);
  if (by === 'week') return addDays(start, 7 * n);
  const year = Number(start.slice(0, 4));
  const month = Number(start.slice(5, 7)) - 1;
  return toDay(by === 'month' ? Date.UTC(year, month + n, 1) : Date.UTC(year + n, 0, 1));
}

/** Every period start from the one holding `from` to the one holding `to`. */
export function periodsBetween(by: Grouping, from: string, to: string) {
  const out: string[] = [];
  for (let p = periodStart(by, from); p <= to; p = shiftPeriod(by, p, 1)) out.push(p);
  return out;
}

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(time(day)).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
export const longDay = (day: string) => format(day, { day: 'numeric', month: 'short', year: 'numeric' });

export function periodName(by: Grouping, start: string) {
  if (by === 'day') return format(start, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (by === 'week') return `${longDay(start)} to ${longDay(addDays(start, 6))}`;
  return by === 'month' ? format(start, { month: 'long', year: 'numeric' }) : start.slice(0, 4);
}

export function periodTick(by: Grouping, start: string) {
  if (by === 'month') return format(start, { month: 'short' });
  return by === 'year' ? start.slice(0, 4) : format(start, { day: 'numeric', month: 'short' });
}

export const inPeriod = (rows: ReportRow[], from: string, before: string) => rows.filter(r => r.day >= from && r.day < before);
export const countStudents = (rows: ReportRow[]) => new Set(rows.map(r => r.studentId)).size;

/** Retakes do not count again: each student's earliest completion of each course. */
export function firstCompletions(attempts: { student_id: string; course_id: string; completed_at: string }[]): ReportData['completions'] {
  const first = new Map<string, ReportData['completions'][number]>();
  for (const a of attempts) {
    const key = `${a.student_id}|${a.course_id}`;
    const seen = first.get(key);
    if (!seen || Date.parse(a.completed_at) < Date.parse(seen.date)) first.set(key, { studentId: a.student_id, courseId: a.course_id, date: a.completed_at });
  }
  return [...first.values()];
}

/** A round axis for a chart whose tallest bar is `max`: the gap between lines, and the top line. */
export function axisFor(max: number) {
  const tallest = Math.max(4, max);
  let step = 1;
  for (let scale = 1; tallest / step > 5; scale *= 10) {
    step = [1, 2, 5, 10].map(n => n * scale).find(n => tallest / n <= 5) ?? 10 * scale;
  }
  return { step, top: Math.ceil(tallest / step) * step };
}
