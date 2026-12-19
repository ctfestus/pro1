// Opportunities for the student dashboard: published jobs whose deadline has not passed.
//
// GET ?type=&mode=&location=&q=&page=   a page of open jobs, newest first, and the locations
//                                       of every open job for the location filter.
// GET ?id=                              one job, open or not, so details opened from a list
//                                       loaded earlier can say the job has since closed. A
//                                       closed job comes without its link or email. A
//                                       signed-in caller also gets `match`: how their learning
//                                       shows the job's skills (lib/job-match).
//
// Anyone may read, so the public /job-board page and shared links show the jobs. Applying needs an
// account: only a signed-in caller gets a job's link or email; everyone else gets them as null
// and `signedIn: false`, which the page turns into "Sign in to apply".
//
// Filters, search (on search_text) and paging run in the database; the locations come from a
// second, narrow query so the location filter always lists every open job's location whatever
// else is chosen.

import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '@/lib/admin-client';
import { requireStudentUser, isAuthError } from '@/lib/api-auth';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { courseProgressPct } from '@/lib/course-progress';
import { matchJob, type EducationEntry, type EducationRank, type Finished, type JobMatch, type Teaching } from '@/lib/job-match';
import { JOB_FIELDS, isJobOpen, todayUtc, type Job } from '@/lib/opportunities';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A job without where to apply, for a visitor who has not signed in or a job that has closed. */
const withoutDestination = (job: Job): Job => ({ ...job, application_url: null, application_email: null });

const detailHref = (kind: string, row: { id: string; slug?: string | null }) =>
  `/${encodeURIComponent(kind === 'learning_path' ? row.id : row.slug || row.id)}?catalogueType=${kind}`;
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

type CourseRow = { id: string; title: string | null; slug: string | null; tags: string[] | null; tools: string[] | null };

type Entry = Record<string, unknown>;
const entries = (value: unknown): Entry[] => (Array.isArray(value) ? value.filter((v): v is Entry => !!v && typeof v === 'object') : []);
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The roles, projects and listed skills on the student's profile (app/settings), as evidence. */
function fromProfile(row: { skills?: unknown; work_experience?: unknown; portfolio_items?: unknown } | null): Finished[] {
  if (!row) return [];
  const projects = entries(row.portfolio_items).filter(p => str(p.title)).map(p => ({
    kind: 'project' as const,
    title: str(p.title),
    // Saved only as https links (app/settings), checked again here before it becomes a link.
    ...(str(p.url).startsWith('https://') ? { href: str(p.url) } : {}),
    labels: strings(p.tools),
    text: [str(p.description)],
  }));
  const roles = entries(row.work_experience).filter(w => str(w.title)).map(w => ({
    kind: 'work' as const,
    title: str(w.title),
    ...(str(w.company) ? { place: str(w.company) } : {}),
    labels: [],
    text: [str(w.description)],
  }));
  const listed = strings(row.skills);
  return [...projects, ...roles, ...(listed.length ? [{ kind: 'profile' as const, title: '', labels: listed }] : [])];
}

/** What the student has finished, started or put on their profile that could show the job's skills and education. */
async function loadMatch(db: ReturnType<typeof adminClient>, userId: string, job: Job): Promise<JobMatch> {
  const skills = job.skills;
  const required = job.min_education && job.min_education !== 'none' ? job.min_education as EducationRank : null;
  const profileOf = (data: { skills?: unknown; work_experience?: unknown; portfolio_items?: unknown; education?: unknown } | null) => ({
    required,
    education: entries(data?.education).map((e): EducationEntry => ({
      school: str(e.school), degree: str(e.degree), field: str(e.field), current: e.current === true,
    })),
    empty: !fromProfile(data).length,
  });

  // A job with no skills compares education only: nothing else to read.
  if (!skills.length) {
    const { data, error } = await db.from('students').select('skills, work_experience, portfolio_items, education').eq('id', userId).maybeSingle();
    if (error) throw error;
    return matchJob([], [], [], profileOf(data));
  }

  const [courses, passedCourses, openCourses, doneVes, donePaths, passedCerts, profile] = await Promise.all([
    fetchAllRows<CourseRow>((from, to) => db.from('courses').select('id, title, slug, tags, tools', { count: 'exact' })
      .eq('status', 'published').order('id').range(from, to)),
    db.from('course_attempts').select('course_id').eq('student_id', userId).eq('passed', true).not('completed_at', 'is', null),
    // Which courses are started; their answers are read below only for a course the match suggests.
    db.from('course_attempts').select('course_id').eq('student_id', userId).is('completed_at', null),
    db.from('guided_project_attempts').select('ve_id').eq('student_id', userId).not('completed_at', 'is', null),
    db.from('learning_path_progress').select('learning_path_id').eq('student_id', userId).not('completed_at', 'is', null),
    db.from('certification_attempts').select('certification_id, score').eq('student_id', userId).eq('passed', true).order('score', { ascending: false }),
    db.from('students').select('skills, work_experience, portfolio_items, education').eq('id', userId).maybeSingle(),
  ]);
  for (const r of [passedCourses, openCourses, doneVes, donePaths, passedCerts, profile]) if (r.error) throw r.error;

  const veIds = [...new Set((doneVes.data ?? []).map(r => r.ve_id as string))];
  const pathIds = [...new Set((donePaths.data ?? []).map(r => r.learning_path_id as string))];
  const bestScore = new Map<string, number>();
  for (const r of passedCerts.data ?? []) if (!bestScore.has(r.certification_id)) bestScore.set(r.certification_id, r.score);
  const certIds = [...bestScore.keys()];
  const started = new Set((openCourses.data ?? []).map(r => r.course_id as string));
  const none = Promise.resolve({ data: [], error: null });

  const [ves, paths, certs, certificates] = await Promise.all([
    veIds.length ? db.from('virtual_experiences').select('id, title, slug, tags, tools').in('id', veIds).eq('status', 'published') : none,
    pathIds.length ? db.from('learning_paths').select('id, title, skills, tools').in('id', pathIds).eq('status', 'published') : none,
    certIds.length ? db.from('certifications').select('id, title, slug, skill_areas').in('id', certIds).eq('status', 'published') : none,
    certIds.length ? db.from('certificates').select('id, certification_id').eq('student_id', userId).eq('revoked', false).in('certification_id', certIds) : none,
  ]);
  for (const r of [ves, paths, certs, certificates]) if (r.error) throw r.error;

  const certificateOf = new Map<string, string>((certificates.data ?? []).map((r: { id: string; certification_id: string }) => [r.certification_id, r.id]));
  const passed = new Set((passedCourses.data ?? []).map(r => r.course_id as string));
  const finished: Finished[] = [
    ...(certs.data ?? []).map((r: { id: string; title: string | null; slug: string | null; skill_areas: unknown }) => ({
      kind: 'certification' as const,
      title: r.title ?? 'Untitled',
      href: certificateOf.has(r.id) ? `/certificate/${certificateOf.get(r.id)}` : detailHref('certification', r),
      labels: (Array.isArray(r.skill_areas) ? r.skill_areas : []).map((a: { name?: unknown }) => (typeof a?.name === 'string' ? a.name : '')).filter(Boolean),
      score: bestScore.get(r.id),
    })),
    ...(ves.data ?? []).map((r: CourseRow) => ({ kind: 'virtual_experience' as const, title: r.title ?? 'Untitled', href: detailHref('virtual_experience', r), labels: [...strings(r.tags), ...strings(r.tools)] })),
    ...(paths.data ?? []).map((r: { id: string; title: string | null; skills: unknown; tools: unknown }) => ({ kind: 'learning_path' as const, title: r.title ?? 'Untitled', href: detailHref('learning_path', r), labels: [...strings(r.skills), ...strings(r.tools)] })),
    ...courses.filter(c => passed.has(c.id)).map(c => ({ kind: 'course' as const, title: c.title ?? 'Untitled', href: detailHref('course', c), labels: [...strings(c.tags), ...strings(c.tools)] })),
  ];
  const fromProfileRows = fromProfile(profile.data);
  const courseOf = new Map<string, string>();
  const teaching: Teaching[] = courses.filter(c => !passed.has(c.id)).map(c => {
    const href = detailHref('course', c);
    courseOf.set(href, c.id);
    // Started courses are preferred; 0 marks one until its real progress is read below.
    return { title: c.title ?? 'Untitled', href, labels: [...strings(c.tags), ...strings(c.tools)], progress: started.has(c.id) ? 0 : null };
  });
  const match = matchJob(skills, [...finished, ...fromProfileRows], teaching, profileOf(profile.data));

  // Progress only for the started courses the match suggests: their latest attempt and content.
  const suggested = [...new Set(match.skills.filter(r => r.learn?.progress != null).map(r => courseOf.get(r.learn!.href)!))];
  if (suggested.length) {
    const [attempts, content] = await Promise.all([
      db.from('course_attempts').select('course_id, answers, updated_at').eq('student_id', userId).is('completed_at', null)
        .in('course_id', suggested).order('updated_at', { ascending: false }),
      db.from('courses').select('id, questions').in('id', suggested).eq('status', 'published'),
    ]);
    if (attempts.error) throw attempts.error;
    if (content.error) throw content.error;
    const answersOf = new Map<string, Record<string, unknown>>();
    for (const r of attempts.data ?? []) if (!answersOf.has(r.course_id)) answersOf.set(r.course_id, r.answers ?? {});
    const questionsOf = new Map<string, unknown[]>((content.data ?? []).map((r: { id: string; questions: unknown }) => [r.id, Array.isArray(r.questions) ? r.questions : []]));
    for (const row of match.skills) {
      if (row.learn?.progress == null) continue;
      const id = courseOf.get(row.learn.href)!;
      row.learn.progress = courseProgressPct(questionsOf.get(id) ?? [], answersOf.get(id) ?? {});
    }
  }
  return match;
}

export async function GET(req: NextRequest) {
  // A staff member viewing as a student (Student Mode) gets that student's match, not their own.
  const auth = req.headers.get('authorization') ? await requireStudentUser(req) : null;
  const user = auth && !isAuthError(auth) ? auth.user : null;
  const signedIn = !!user;
  const params = req.nextUrl.searchParams;
  const today = todayUtc();
  const db = adminClient();

  const id = params.get('id');
  if (id) {
    if (!UUID.test(id)) return NextResponse.json({ error: 'This opportunity no longer exists.' }, { status: 404 });
    const { data, error } = await db.from('job_opportunities').select(JOB_FIELDS).eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: 'Could not load this opportunity.' }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'This opportunity no longer exists.' }, { status: 404 });
    const job = data as unknown as Job;
    const open = isJobOpen(job, today);
    // The match is extra: if it cannot be worked out, the job still opens without it.
    let match: JobMatch | null = null;
    if (user && (job.skills.length || (job.min_education && job.min_education !== 'none'))) {
      try { match = await loadMatch(db, user.id, job); } catch (e) { console.error('[opportunities] match failed', e); }
    }
    return NextResponse.json({ job: open && signedIn ? job : withoutDestination(job), open, signedIn, match });
  }

  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0);
  const type = params.get('type');
  const mode = params.get('mode');
  const location = params.get('location');
  // Wildcards and the escape character are dropped rather than escaped: no job search needs them.
  const term = (params.get('q') ?? '').trim().toLowerCase().replace(/[%_*\\]/g, '');

  let list = db.from('job_opportunities').select(JOB_FIELDS)
    .eq('status', 'published')
    .gte('deadline', today);
  if (type) list = list.eq('employment_type', type);
  if (mode) list = list.eq('work_mode', mode);
  if (location) list = list.eq('location', location);
  if (term) list = list.ilike('search_text', `%${term}%`);
  // One row past the page says whether there is another page.
  const from = page * PAGE_SIZE;
  const [listed, places] = await Promise.all([
    list.order('created_at', { ascending: false }).order('id').range(from, from + PAGE_SIZE),
    db.from('job_opportunities').select('location').eq('status', 'published').gte('deadline', today),
  ]);
  if (listed.error || places.error) return NextResponse.json({ error: 'Could not load jobs.' }, { status: 500 });

  const rows = (listed.data ?? []) as unknown as Job[];
  const locations = [...new Set((places.data ?? []).map(row => row.location as string))].sort((a, b) => a.localeCompare(b));
  const jobs = rows.slice(0, PAGE_SIZE).map(job => (signedIn ? job : withoutDestination(job)));
  return NextResponse.json({ jobs, hasMore: rows.length > PAGE_SIZE, locations, signedIn });
}
