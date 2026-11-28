// Year in review: a learner's year on the platform, summed from records the platform already
// keeps (finished courses and experiences, certificates, submissions, attendance, XP). Time spent
// learning is not recorded, so it is not part of the review.

export interface YearInReview {
  year: number;
  /** Courses passed this year. */
  courseCount: number;
  /** The best three of them by score. */
  topCourses: { title: string; score: number }[];
  experiences: string[];
  paths: string[];
  assignmentCount: number;
  liveCount: number;
  certCount: number;
  /** Up to three, newest first. */
  certificates: { kind: string; title: string; detail: string }[];
  /** Courses, experiences, paths, assignments and live sessions finished in each month, January first. */
  months: number[];
  /** The learner's all-time longest streak: streaks are not stored per year. */
  longestStreak: number;
  xp: number;
  /** Rank by XP as a top percentage, only when it is 25 or better. */
  topPercent: number | null;
  badgeCount: number;
}

/** The year a review covers, or null outside the season (1 December to 31 January, UTC). */
export function reviewYear(now: Date): number | null {
  const month = now.getUTCMonth();
  if (month === 11) return now.getUTCFullYear();
  if (month === 0) return now.getUTCFullYear() - 1;
  return null;
}

/** Top percentage for a learner with `above` learners ahead of them out of `total`; null past 25. */
export function topPercent(xp: number, above: number, total: number): number | null {
  if (xp <= 0 || total <= 0) return null;
  const pct = Math.max(1, Math.ceil(((above + 1) / total) * 100));
  return pct <= 25 ? pct : null;
}

/** Whether there is enough to make a review: something finished, earned or submitted this year. */
export function hasReview(r: Pick<YearInReview, 'courseCount' | 'experiences' | 'paths' | 'certCount' | 'assignmentCount'>): boolean {
  return r.courseCount + r.experiences.length + r.paths.length + r.certCount + r.assignmentCount > 0;
}
