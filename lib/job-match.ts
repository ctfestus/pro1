// How a student's learning on the platform matches the skills a job asks for.
//
// A skill counts as shown when something the student finished names it: a passed certification
// (its title or a skill area), a completed virtual experience, learning path or passed course
// (title, tags, tools, skills). A skill not shown points to a course that teaches it, the one
// they have started first. Matching is by name, ignoring case and punctuation, so "Excel" matches
// a course tagged "Microsoft Excel"; words shorter than three letters ("R", "AI") must match whole.

export type MatchKind = 'certification' | 'virtual_experience' | 'learning_path' | 'course';

/** Something the student finished, with the names it can match on. */
export interface Finished {
  kind: MatchKind;
  title: string;
  href: string;
  labels: string[];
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
  shown?: { kind: MatchKind; title: string; href: string; score?: number };
  learn?: { title: string; href: string; progress: number | null };
}

export type MatchLevel = 'strong' | 'medium' | 'early';

export interface JobMatch {
  level: MatchLevel;
  skills: SkillMatch[];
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

const shows = (skill: string, item: { title: string; labels: string[] }) =>
  titleNames(skill, item.title) || item.labels.some(label => namesSkill(skill, label));

const STRENGTH: MatchKind[] = ['certification', 'virtual_experience', 'learning_path', 'course'];

export function matchJob(skills: string[], finished: Finished[], teaching: Teaching[]): JobMatch {
  // The strongest evidence first: an exam passed says more than a course completed.
  const evidence = [...finished].sort((x, y) => STRENGTH.indexOf(x.kind) - STRENGTH.indexOf(y.kind));
  const started = teaching.filter(t => t.progress !== null);
  const rest = teaching.filter(t => t.progress === null);

  const rows = skills.map((skill): SkillMatch => {
    const hit = evidence.find(item => shows(skill, item));
    if (hit) return { skill, shown: { kind: hit.kind, title: hit.title, href: hit.href, ...(hit.score !== undefined ? { score: hit.score } : {}) } };
    const course = started.find(t => shows(skill, t)) ?? rest.find(t => shows(skill, t));
    return course ? { skill, learn: { title: course.title, href: course.href, progress: course.progress } } : { skill };
  });

  const share = skills.length ? rows.filter(r => r.shown).length / skills.length : 0;
  return { level: share >= 0.6 ? 'strong' : share > 0 ? 'medium' : 'early', skills: rows };
}
