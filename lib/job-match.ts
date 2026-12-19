// How a student's learning on the platform, and what they have put on their profile, matches a
// job: the skills it asks for and its minimum education.
//
// A skill counts as shown when something names it: a passed certification (its title or a skill
// area), a completed virtual experience, learning path or passed course (title, tags, tools,
// skills), or, from the profile, a portfolio project (title, tools, description), a role (title,
// description) or the student's own skills list. A skill not shown points to a course that teaches
// it, the one they have started first. Matching is by name, ignoring case and punctuation, so
// "Excel" matches a course tagged "Microsoft Excel"; words shorter than three letters ("R", "AI")
// must match whole. No AI: the same profile and job always give the same answer.
//
// Education is compared by level only (diploma, bachelor's, master's), read from common degree
// names such as BSc, HND or MBA. A degree it cannot place is reported as such, never guessed. It
// does not change the level, which stays about skills.

export type MatchKind = 'certification' | 'virtual_experience' | 'learning_path' | 'course' | 'project' | 'work' | 'profile';

/** Something the student finished or listed, with what it can match on. */
export interface Finished {
  kind: MatchKind;
  title: string;
  /** Where the title links: a course, a certificate, a project. None for a role or the skills list. */
  href?: string;
  /** A role's company. */
  place?: string;
  /** Names that match a skill by name: tags, tools, skill areas, listed skills. */
  labels: string[];
  /** Free text that shows a skill by containing it, like a title: a role's or project's description. */
  text?: string[];
  /** A certification's score. */
  score?: number;
}

/** A published course that could teach a skill; `progress` is set when the student has started it. */
export interface Teaching {
  title: string;
  href: string;
  labels: string[];
  progress: number | null;
}

export interface SkillMatch {
  skill: string;
  shown?: { kind: MatchKind; title: string; href?: string; place?: string; score?: number };
  learn?: { title: string; href: string; progress: number | null };
}

export type MatchLevel = 'strong' | 'medium' | 'low';

export type EducationRank = 'diploma' | 'bachelor' | 'master';

/** One education entry from the student's profile (components/settings/shared EducationEntry). */
export interface EducationEntry {
  school?: string;
  degree?: string;
  field?: string;
  current?: boolean;
}

export interface EducationMatch {
  required: EducationRank;
  /**
   * met: a finished degree at or above the level. studying: only one still in progress is.
   * below: their highest degree is lower. unclear: degrees it cannot place. missing: none listed.
   */
  status: 'met' | 'studying' | 'below' | 'unclear' | 'missing';
  /** The entry the status is about, as "BSc Economics, University of Ghana". */
  entry?: string;
}

export interface JobMatch {
  level: MatchLevel;
  skills: SkillMatch[];
  education: EducationMatch | null;
  /** No skills, roles or projects on their profile: the card asks them to add some. */
  profileEmpty: boolean;
}

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim()} `;

/** Whether a name a piece of learning carries stands for the skill. */
export function namesSkill(skill: string, label: string): boolean {
  const a = norm(skill);
  const b = norm(label);
  if (!a.trim() || !b.trim()) return false;
  if (a === b) return true;
  if (Math.min(a.trim().length, b.trim().length) < 3) return false;
  return b.includes(a) || a.includes(b);
}

/** A title names the skill only by containing it: "Excel Fundamentals" shows Excel, not the reverse. */
const titleNames = (skill: string, title: string) => norm(skill).trim().length >= 3 && norm(title).includes(norm(skill));

const shows = (skill: string, item: { title: string; labels: string[]; text?: string[] }) =>
  titleNames(skill, item.title)
  || (item.text ?? []).some(text => titleNames(skill, text))
  || item.labels.some(label => namesSkill(skill, label));

// What the platform checked comes before what the student wrote about themselves.
const STRENGTH: MatchKind[] = ['certification', 'virtual_experience', 'learning_path', 'course', 'project', 'work', 'profile'];

const RANK: Record<EducationRank | 'doctorate', number> = { diploma: 1, bachelor: 2, master: 3, doctorate: 4 };

/** The level of a degree from its name, or null when the name does not say. */
export function degreeRank(degree: string): number | null {
  const d = ` ${degree.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  if (/ (phd|dphil|doctorate|doctor of) /.test(d)) return RANK.doctorate;
  if (/ (master|masters|msc|ma|mba|mphil|meng|mres|llm|med|mcom|mpa|mph) /.test(d)) return RANK.master;
  if (/ (bachelor|bachelors|bsc|ba|beng|bed|bcom|bba|llb|btech|bfa|first degree|undergraduate degree) /.test(d)) return RANK.bachelor;
  if (/ (hnd|diploma|associate|ond|higher national) /.test(d)) return RANK.diploma;
  return null;
}

const entryText = (e: EducationEntry) =>
  [[e.degree, e.field].map(part => part?.trim()).filter(Boolean).join(' '), e.school?.trim()].filter(Boolean).join(', ');

export function matchEducation(required: EducationRank, entries: EducationEntry[]): EducationMatch {
  const listed = entries.filter(e => e.degree?.trim() || e.school?.trim());
  if (!listed.length) return { required, status: 'missing' };
  const placed = listed.map(e => ({ e, rank: degreeRank(`${e.degree ?? ''}`) })).filter(x => x.rank !== null) as { e: EducationEntry; rank: number }[];
  if (!placed.length) return { required, status: 'unclear', entry: entryText(listed[0]) };
  const best = (xs: typeof placed) => xs.reduce<typeof placed[number] | null>((top, x) => (!top || x.rank > top.rank ? x : top), null);
  const done = best(placed.filter(x => !x.e.current));
  if (done && done.rank >= RANK[required]) return { required, status: 'met', entry: entryText(done.e) };
  const studying = best(placed.filter(x => x.e.current));
  if (studying && studying.rank >= RANK[required]) return { required, status: 'studying', entry: entryText(studying.e) };
  const highest = best(placed)!;
  return { required, status: 'below', entry: entryText(highest.e) };
}

export function matchJob(
  skills: string[], finished: Finished[], teaching: Teaching[],
  profile: { education: EducationEntry[]; required: EducationRank | null; empty: boolean } = { education: [], required: null, empty: false },
): JobMatch {
  // The strongest evidence first: an exam passed says more than a course completed.
  const evidence = [...finished].sort((x, y) => STRENGTH.indexOf(x.kind) - STRENGTH.indexOf(y.kind));
  const started = teaching.filter(t => t.progress !== null);
  const rest = teaching.filter(t => t.progress === null);

  const rows = skills.map((skill): SkillMatch => {
    const hit = evidence.find(item => shows(skill, item));
    if (hit) {
      return { skill, shown: {
        kind: hit.kind, title: hit.title,
        ...(hit.href ? { href: hit.href } : {}), ...(hit.place ? { place: hit.place } : {}), ...(hit.score !== undefined ? { score: hit.score } : {}),
      } };
    }
    const course = started.find(t => shows(skill, t)) ?? rest.find(t => shows(skill, t));
    return course ? { skill, learn: { title: course.title, href: course.href, progress: course.progress } } : { skill };
  });

  const share = skills.length ? rows.filter(r => r.shown).length / skills.length : 0;
  return {
    level: share >= 0.6 ? 'strong' : share > 0 ? 'medium' : 'low',
    skills: rows,
    education: profile.required ? matchEducation(profile.required, profile.education) : null,
    profileEmpty: profile.empty,
  };
}
