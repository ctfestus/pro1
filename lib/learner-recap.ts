// Learner recap: a learner's progress over a period an admin chooses (a year, a half year or
// custom dates), summed from records the platform already keeps (finished courses and
// experiences, certificates, submissions, attendance, XP). Time spent learning is not recorded,
// so it is not part of the recap. Dates are "YYYY-MM-DD", inclusive, in UTC.

export type RecapPreset = 'year' | 'first' | 'second' | 'custom';
export const RECAP_PRESETS: { id: RecapPreset; label: string }[] = [
  { id: 'year', label: 'Full year' },
  { id: 'first', label: 'First half' },
  { id: 'second', label: 'Second half' },
  { id: 'custom', label: 'Custom' },
];

export interface RecapPeriod { preset: RecapPreset; from: string; to: string }
interface RecapDates extends RecapPeriod { showFrom: string; showUntil: string }

/** The platform setting. Null dates mean it was never saved: the full year, every year. */
export interface RecapSettings {
  enabled: boolean;
  preset: RecapPreset;
  from: string | null; to: string | null; showFrom: string | null; showUntil: string | null;
}

/** What a catalogue card shows: cover, title, level, tags and tools. */
export interface CatalogueCard { title: string; image: string; level: string; tags: string[]; tools: string[] }

/** What a learning path's card shows: cover, title, a short description, item count, tools and skills. */
export interface PathCard { title: string; image: string; description: string; items: number; tools: string[]; tags: string[] }

export interface Recap {
  period: RecapPeriod;
  /** Courses passed in the period. */
  courseCount: number;
  /** Up to nine of them, best score first, with what their catalogue card shows. */
  courses: (CatalogueCard & { score: number })[];
  /** Virtual experiences finished in the period, in the order they were finished. */
  experiences: (CatalogueCard & { industry: string })[];
  /** Learning paths finished in the period, as their catalogue cards show them. */
  paths: PathCard[];
  assignmentCount: number;
  liveCount: number;
  certCount: number;
  /** Up to three, newest first. */
  certificates: { kind: string; title: string; detail: string }[];
  /** Courses, experiences, paths, assignments and live sessions finished, per month of the period. */
  months: { month: string; count: number }[];
  /** All-time figures (they are not stored per period), so only on a full-year recap; 0 and null otherwise. */
  longestStreak: number;
  xp: number;
  /** Rank by XP as a top percentage, only when it is 25 or better. */
  topPercent: number | null;
  badgeCount: number;
  /** The learner's profile photo, or null to show their initials. */
  avatarUrl: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toKey = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (key: string) => new Date(`${key}T00:00:00Z`);
const isKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && toKey(parse(v)) === v;

export function addDays(key: string, days: number): string {
  const d = parse(key);
  d.setUTCDate(d.getUTCDate() + days);
  return toKey(d);
}
/** Same day n months on, held to the month's last day (31 Jan + 1 month = 28 Feb). */
function addMonths(key: string, months: number): string {
  const d = parse(key);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0)).getUTCDate();
  return toKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, Math.min(d.getUTCDate(), last))));
}

/** Today as "YYYY-MM-DD" in UTC. */
export const todayKey = () => toKey(new Date());

/** When the banner should show for a period: around the year end for the full year and the second
 *  half, July for the first half, and the month after a custom period. */
export function suggestedShow(preset: RecapPreset, to: string): { showFrom: string; showUntil: string } {
  const y = Number(to.slice(0, 4));
  if (preset === 'year' || preset === 'second') return { showFrom: `${y}-12-01`, showUntil: `${y + 1}-01-31` };
  if (preset === 'first') return { showFrom: `${y}-07-01`, showUntil: `${y}-07-31` };
  const start = addDays(to, 1);
  return { showFrom: start, showUntil: addDays(addMonths(start, 1), -1) };
}

/** A preset's period and suggested show dates for a year. */
export function presetDates(preset: Exclude<RecapPreset, 'custom'>, year: number): RecapDates {
  const [from, to] = preset === 'year' ? [`${year}-01-01`, `${year}-12-31`]
    : preset === 'first' ? [`${year}-01-01`, `${year}-06-30`] : [`${year}-07-01`, `${year}-12-31`];
  return { preset, from, to, ...suggestedShow(preset, to) };
}

/** The year the default full-year recap is about: last year while it shows in January. */
const seasonYear = (today: string) => Number(today.slice(0, 4)) - (today.slice(5, 7) === '01' ? 1 : 0);

/** The dates in force: the saved ones, or the full year when nothing was saved. */
export function effectiveDates(s: RecapSettings, today: string): RecapDates {
  if (s.from && s.to && s.showFrom && s.showUntil) return { preset: s.preset, from: s.from, to: s.to, showFrom: s.showFrom, showUntil: s.showUntil };
  return presetDates('year', seasonYear(today));
}

export function recapStatus(s: RecapSettings, today: string): 'off' | 'scheduled' | 'live' | 'ended' {
  if (!s.enabled) return 'off';
  const d = effectiveDates(s, today);
  return today < d.showFrom ? 'scheduled' : today > d.showUntil ? 'ended' : 'live';
}

/** What to store when the setting is saved: nulls for the default full year, so it keeps
 *  repeating every year, and the dates as given for anything else. */
export function datesToStore(d: RecapDates, today: string): RecapDates | null {
  const auto = presetDates('year', seasonYear(today));
  const same = d.preset === 'year' && d.from === auto.from && d.to === auto.to && d.showFrom === auto.showFrom && d.showUntil === auto.showUntil;
  return same ? null : d;
}

/** The period learners see today, or null when the recap is off or outside its show dates. */
export function activePeriod(s: RecapSettings, today: string): RecapPeriod | null {
  if (recapStatus(s, today) !== 'live') return null;
  const { preset, from, to } = effectiveDates(s, today);
  return { preset, from, to };
}

/** What is wrong with a set of dates, by field; empty when they can be saved. */
export function recapErrors(d: Partial<RecapDates>): Partial<Record<'from' | 'to' | 'showFrom' | 'showUntil', string>> {
  const e: Partial<Record<'from' | 'to' | 'showFrom' | 'showUntil', string>> = {};
  if (!isKey(d.from)) e.from = 'Choose a start date.';
  if (!isKey(d.to)) e.to = 'Choose an end date.';
  else if (isKey(d.from) && d.to < d.from) e.to = 'The period must end after it starts.';
  else if (isKey(d.from) && d.to > addDays(addMonths(d.from, 12), -1)) e.to = 'The period can be 12 months at most.';
  if (!isKey(d.showFrom)) e.showFrom = 'Choose a date.';
  if (!isKey(d.showUntil)) e.showUntil = 'Choose a date.';
  else if (isKey(d.showFrom) && d.showUntil < d.showFrom) e.showUntil = 'Show until must be after Show from.';
  return e;
}

/** Reads the setting from a platform_settings row; a row from before the columns existed reads as the default. */
export function settingsFromRow(row: Record<string, unknown> | null | undefined): RecapSettings {
  const preset = RECAP_PRESETS.some(p => p.id === row?.recap_preset) ? row!.recap_preset as RecapPreset : 'year';
  const date = (v: unknown) => (isKey(v) ? v : null);
  return {
    enabled: row?.recap_enabled !== false,
    preset,
    from: date(row?.recap_period_start), to: date(row?.recap_period_end),
    showFrom: date(row?.recap_show_from), showUntil: date(row?.recap_show_until),
  };
}

/** Each month of the period, "YYYY-MM", first to last. */
export function periodMonths(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = `${from.slice(0, 7)}-01`; m <= to; m = addMonths(m, 1)) out.push(m.slice(0, 7));
  return out;
}

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = LONG.map(m => m.slice(0, 3));

/** How the recap names its period, everywhere it is shown. */
interface RecapWording {
  /** Banner eyebrow and dialog name: "Your 2026 in learning". */
  label: string;
  /** Banner heading: "Your year in review is ready". */
  heading: string;
  /** Welcome slide heading. */
  hello: string;
  /** End of the welcome line: "in 2026", "from January to June 2026". */
  when: string;
  /** After "9 courses": "this year", "from January to June". */
  courses: string;
  /** Card title: "My 2026 in learning". */
  card: string;
  /** Slide footer, story top bar and file name: "2026 in review", "First half of 2026". */
  short: string;
}

export function recapWording(p: RecapPeriod, first: string): RecapWording {
  const y1 = p.from.slice(0, 4), y2 = p.to.slice(0, 4);
  const m1 = Number(p.from.slice(5, 7)) - 1, m2 = Number(p.to.slice(5, 7)) - 1;
  const hello = (line: string) => (first ? `${first}, ${line.charAt(0).toLowerCase()}${line.slice(1)}` : line);
  if (p.preset === 'year') {
    return { label: `Your ${y1} in learning`, heading: 'Your year in review is ready', hello: hello('What a year it has been.'),
      when: `in ${y1}`, courses: 'this year', card: `My ${y1} in learning`, short: `${y1} in review` };
  }
  if (p.preset === 'first' || p.preset === 'second') {
    const half = p.preset === 'first' ? 'first' : 'second';
    const range = p.preset === 'first' ? 'January to June' : 'July to December';
    return { label: `Your ${half} half of ${y1}`, heading: 'Your half-year recap is ready', hello: hello('Look how far you have come.'),
      when: `from ${range} ${y1}`, courses: `from ${range}`, card: `My ${half} half of ${y1}`, short: `${half === 'first' ? 'First' : 'Second'} half of ${y1}` };
  }
  const oneMonth = y1 === y2 && m1 === m2;
  const span = oneMonth ? `${SHORT[m1]} ${y1}` : y1 === y2 ? `${SHORT[m1]} to ${SHORT[m2]} ${y1}` : `${SHORT[m1]} ${y1} to ${SHORT[m2]} ${y2}`;
  return { label: `Your learning, ${span}`, heading: 'Your recap is ready', hello: hello('Look how far you have come.'),
    when: `${oneMonth ? 'in' : 'from'} ${span}`, courses: oneMonth ? `in ${SHORT[m1]}` : `from ${SHORT[m1]} to ${SHORT[m2]}`,
    card: `My learning, ${span}`, short: span };
}

/** The month's full name, for "August was your biggest month". */
export const monthName = (month: string) => LONG[Number(month.slice(5, 7)) - 1];

/** Top percentage for a learner with `above` learners ahead of them out of `total`; null past 25. */
export function topPercent(xp: number, above: number, total: number): number | null {
  if (xp <= 0 || total <= 0) return null;
  const pct = Math.max(1, Math.ceil(((above + 1) / total) * 100));
  return pct <= 25 ? pct : null;
}

export type LearnerType = 'skill' | 'hands' | 'cert' | 'streak' | 'live';

/** The learner's type: the part of the period that carried most of their learning. Each finished
 *  course counts 2, each virtual experience 4 and each assignment 1, each certificate 3, each live
 *  session 1, and a streak of two weeks or more a third of its days. Ties go to the earlier type.
 *  Finished courses, experiences and paths issue certificates of their own, so only the certificates
 *  beyond those count; otherwise nearly every learner would be a certificate collector. */
export function learnerType(r: Pick<Recap, 'courseCount' | 'experiences' | 'paths' | 'assignmentCount' | 'certCount' | 'longestStreak' | 'liveCount'>): LearnerType {
  const extraCerts = Math.max(0, r.certCount - r.courseCount - r.experiences.length - r.paths.length);
  const weights: [LearnerType, number][] = [
    ['skill', r.courseCount * 2],
    ['hands', r.experiences.length * 4 + r.assignmentCount],
    ['cert', extraCerts * 3],
    ['streak', r.longestStreak >= 14 ? r.longestStreak / 3 : 0],
    ['live', r.liveCount],
  ];
  return weights.reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** Whether there is enough to make a recap: something finished, earned or submitted in the period. */
export function hasRecap(r: Pick<Recap, 'courseCount' | 'experiences' | 'paths' | 'certCount' | 'assignmentCount'>): boolean {
  return r.courseCount + r.experiences.length + r.paths.length + r.certCount + r.assignmentCount > 0;
}
