import { NextRequest, NextResponse } from 'next/server';
import { requireStudentUser, isAuthError } from '@/lib/api-auth';
import { reviewYear, topPercent, hasReview, type YearInReview } from '@/lib/year-in-review';

export const dynamic = 'force-dynamic';

// GET /api/student/year-in-review
// The learner's year in review, or { review: null } outside the season or when they finished
// nothing this year. Service role, because the top-percentage needs every learner's XP; every
// other read is filtered to the learner.
export async function GET(req: NextRequest) {
  const auth = await requireStudentUser(req);
  if (isAuthError(auth)) return auth.error;

  const year = reviewYear(new Date());
  if (year === null) return NextResponse.json({ review: null });

  const db = auth.serviceDb;
  const id = auth.user.id;
  const from = `${year}-01-01T00:00:00Z`;
  const to = `${year + 1}-01-01T00:00:00Z`;

  try {
    const [courseRes, veRes, pathRes, certRes, subRes, liveRes, badgeRes, streakRes, xpRes, certAttemptRes] = await Promise.all([
      db.from('course_attempts').select('course_id, score, completed_at')
        .eq('student_id', id).eq('passed', true).gte('completed_at', from).lt('completed_at', to),
      db.from('guided_project_attempts').select('ve_id, completed_at')
        .eq('student_id', id).gte('completed_at', from).lt('completed_at', to),
      db.from('learning_path_progress').select('learning_path_id, completed_at')
        .eq('student_id', id).gte('completed_at', from).lt('completed_at', to),
      db.from('certificates').select('course_id, ve_id, learning_path_id, certification_id, issued_at')
        .eq('student_id', id).eq('revoked', false).gte('issued_at', from).lt('issued_at', to)
        .order('issued_at', { ascending: false }),
      // A group submission counts for everyone who took part in it.
      db.from('assignment_submissions').select('assignment_id, submitted_at')
        .or(`student_id.eq.${id},participants.cs.{${id}}`).in('status', ['submitted', 'graded'])
        .gte('submitted_at', from).lt('submitted_at', to),
      db.from('live_attendance').select('session_date')
        .eq('student_id', id).gte('session_date', `${year}-01-01`).lt('session_date', `${year + 1}-01-01`),
      db.from('student_badges').select('badge_id', { count: 'exact', head: true })
        .eq('student_id', id).gte('awarded_at', from).lt('awarded_at', to),
      db.from('student_streaks').select('longest_streak').eq('student_id', id).maybeSingle(),
      db.from('student_xp').select('total_xp').eq('student_id', id).maybeSingle(),
      db.from('certification_attempts').select('certification_id, score')
        .eq('student_id', id).eq('passed', true).gte('completed_at', from).lt('completed_at', to),
    ]);
    const failed = [courseRes, veRes, pathRes, certRes, subRes, liveRes, badgeRes, streakRes, xpRes, certAttemptRes].find(r => r.error);
    if (failed) throw failed.error;

    const months = Array<number>(12).fill(0);
    const tally = (iso: string | null) => { if (iso) months[new Date(iso).getUTCMonth()] += 1; };

    // One entry per course: its best score this year, dated by that attempt.
    const best = new Map<string, { score: number; at: string }>();
    for (const a of courseRes.data ?? []) {
      const prev = best.get(a.course_id);
      if (!prev || (a.score ?? 0) > prev.score) best.set(a.course_id, { score: a.score ?? 0, at: a.completed_at });
    }
    best.forEach(b => tally(b.at));
    const veIds = [...new Set((veRes.data ?? []).map(v => v.ve_id as string))];
    (veRes.data ?? []).forEach(v => tally(v.completed_at));
    const pathIds = (pathRes.data ?? []).map(p => p.learning_path_id as string);
    (pathRes.data ?? []).forEach(p => tally(p.completed_at));
    const submitted = new Map<string, string>();
    for (const s of subRes.data ?? []) if (!submitted.has(s.assignment_id)) submitted.set(s.assignment_id, s.submitted_at);
    submitted.forEach(at => tally(at));
    (liveRes.data ?? []).forEach(l => tally(`${l.session_date}T00:00:00Z`));

    const certs = certRes.data ?? [];
    const shownCerts = certs.slice(0, 3);
    const ids = (key: 'course_id' | 've_id' | 'learning_path_id' | 'certification_id') =>
      [...new Set(shownCerts.map(c => c[key]).filter(Boolean) as string[])];
    const courseIds = [...new Set([...best.keys(), ...ids('course_id')])];
    const allVeIds = [...new Set([...veIds, ...ids('ve_id')])];
    const allPathIds = [...new Set([...pathIds, ...ids('learning_path_id')])];
    const certificationIds = ids('certification_id');

    const xp = xpRes.data?.total_xp ?? 0;
    const titles = (table: string, list: string[]) => list.length
      ? db.from(table).select('id, title').in('id', list)
      : Promise.resolve({ data: [] as { id: string; title: string }[], error: null });
    const [courseT, veT, pathT, certT, aboveRes, totalRes] = await Promise.all([
      titles('courses', courseIds), titles('virtual_experiences', allVeIds),
      titles('learning_paths', allPathIds), titles('certifications', certificationIds),
      db.from('student_xp').select('student_id', { count: 'exact', head: true }).gt('total_xp', xp),
      db.from('student_xp').select('student_id', { count: 'exact', head: true }).gt('total_xp', 0),
    ]);
    const title = new Map<string, string>();
    for (const r of [courseT, veT, pathT, certT]) for (const row of r.data ?? []) title.set(row.id, row.title);

    const certScore = new Map<string, number>();
    for (const a of certAttemptRes.data ?? []) certScore.set(a.certification_id, Math.max(certScore.get(a.certification_id) ?? 0, a.score ?? 0));
    const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

    const review: YearInReview = {
      year,
      courseCount: best.size,
      topCourses: [...best.entries()]
        .sort((a, b) => b[1].score - a[1].score)
        .slice(0, 3)
        .map(([cid, b]) => ({ title: title.get(cid) ?? 'Course', score: b.score })),
      experiences: veIds.map(v => title.get(v)).filter(Boolean) as string[],
      paths: pathIds.map(p => title.get(p)).filter(Boolean) as string[],
      assignmentCount: submitted.size,
      liveCount: liveRes.data?.length ?? 0,
      certCount: certs.length,
      certificates: shownCerts.map(c => {
        if (c.certification_id) {
          const score = certScore.get(c.certification_id);
          return { kind: 'Certification', title: title.get(c.certification_id) ?? 'Certification', detail: score ? `Passed with ${score}%` : monthYear(c.issued_at) };
        }
        const [kind, cid] = c.course_id ? ['Course certificate', c.course_id]
          : c.ve_id ? ['Virtual experience', c.ve_id] : ['Learning path', c.learning_path_id];
        return { kind, title: title.get(cid) ?? kind, detail: monthYear(c.issued_at) };
      }),
      months,
      longestStreak: streakRes.data?.longest_streak ?? 0,
      xp,
      topPercent: topPercent(xp, aboveRes.count ?? 0, totalRes.count ?? 0),
      badgeCount: badgeRes.count ?? 0,
    };

    return NextResponse.json({ review: hasReview(review) ? review : null }, {
      headers: { 'Cache-Control': 'private, max-age=300' },
    });
  } catch (err) {
    console.error('[year-in-review]', err);
    return NextResponse.json({ error: 'Could not load your year in review.' }, { status: 500 });
  }
}
