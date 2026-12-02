// Learner recap figures, summed for one learner over one period. Used by the recap route and when a
// learner shares their recap as a link. Service role: the top-percentage needs every learner's XP;
// every other read is filtered to the learner.

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { addDays, periodMonths, topPercent, type CatalogueCard, type Recap, type RecapPeriod } from '@/lib/learner-recap';

type PathRow = { id: string; title: string; tools: string[] | null };
type PathItemRow = { path_id: string; id: string; title: string; cover_image: string | null; type: string };
type CardRow = { id: string; title: string; cover_image: string | null; difficulty: string | null; tags: string[] | null; tools: string[] | null; industry?: string | null };

export async function loadRecap(db: SupabaseClient, id: string, period: RecapPeriod): Promise<Recap> {
  // Streak and XP are all-time figures, so only a full-year recap shows them.
  const allTime = period.preset === 'year';
  const from = `${period.from}T00:00:00Z`;
  const to = `${addDays(period.to, 1)}T00:00:00Z`;

  const [courseRes, veRes, pathRes, certRes, subRes, liveRes, badgeRes, streakRes, xpRes, certAttemptRes, meRes] = await Promise.all([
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
      .eq('student_id', id).gte('session_date', period.from).lte('session_date', period.to),
    db.from('student_badges').select('badge_id', { count: 'exact', head: true })
      .eq('student_id', id).gte('awarded_at', from).lt('awarded_at', to),
    allTime ? db.from('student_streaks').select('longest_streak').eq('student_id', id).maybeSingle() : { data: null, error: null },
    allTime ? db.from('student_xp').select('total_xp').eq('student_id', id).maybeSingle() : { data: null, error: null },
    db.from('certification_attempts').select('certification_id, score')
      .eq('student_id', id).eq('passed', true).gte('completed_at', from).lt('completed_at', to),
    db.from('students').select('avatar_url').eq('id', id).maybeSingle(),
  ]);
  const failed = [courseRes, veRes, pathRes, certRes, subRes, liveRes, badgeRes, streakRes, xpRes, certAttemptRes, meRes].find(r => r.error);
  if (failed) throw failed.error;

  const monthKeys = periodMonths(period.from, period.to);
  const counts = new Map(monthKeys.map(m => [m, 0]));
  const tally = (iso: string | null) => {
    const m = iso?.slice(0, 7);
    if (m && counts.has(m)) counts.set(m, counts.get(m)! + 1);
  };

  // One entry per course: its best score in the period, dated by that attempt.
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
  (liveRes.data ?? []).forEach(l => tally(l.session_date));

  const certs = certRes.data ?? [];
  const shownCerts = certs.slice(0, 3);
  const ids = (key: 'course_id' | 've_id' | 'learning_path_id' | 'certification_id') =>
    [...new Set(shownCerts.map(c => c[key]).filter(Boolean) as string[])];
  const courseIds = [...new Set([...best.keys(), ...ids('course_id')])];
  const allVeIds = [...new Set([...veIds, ...ids('ve_id')])];
  const allPathIds = [...new Set([...pathIds, ...ids('learning_path_id')])];
  const certificationIds = ids('certification_id');

  const xp = xpRes.data?.total_xp ?? 0;
  const titles = (table: string, list: string[], cols = 'id, title') => list.length
    ? db.from(table).select(cols).in('id', list).returns<{ id: string; title: string }[]>()
    : Promise.resolve({ data: [] as { id: string; title: string }[], error: null });
  const rank = (q: PromiseLike<{ count: number | null }>) => (xp > 0 ? q : { count: 0 });
  const [courseT, veT, pathT, certT, aboveRes, totalRes, pathItemsRes] = await Promise.all([
    titles('courses', courseIds, 'id, title, cover_image, difficulty, tags, tools'), titles('virtual_experiences', allVeIds, 'id, title, cover_image, difficulty, tags, tools, industry'),
    titles('learning_paths', allPathIds, 'id, title, tools'), titles('certifications', certificationIds),
    rank(db.from('student_xp').select('student_id', { count: 'exact', head: true }).gt('total_xp', xp)),
    rank(db.from('student_xp').select('student_id', { count: 'exact', head: true }).gt('total_xp', 0)),
    // What each finished path holds, in order, as its card lists them.
    pathIds.length
      ? db.from('published_path_items').select('path_id, id, title, cover_image, type, position').in('path_id', pathIds).order('position')
      : Promise.resolve({ data: [] as PathItemRow[], error: null }),
  ]);
  if (pathItemsRes.error) throw pathItemsRes.error;
  const itemRows = (pathItemsRes.data ?? []) as PathItemRow[];
  // Each item's level, tags and tools, for its card.
  const idsOf = (type: string) => itemRows.filter(i => i.type === type).map(i => i.id);
  const [itemCourses, itemVes] = await Promise.all([
    titles('courses', idsOf('course'), 'id, title, difficulty, tags, tools'),
    titles('virtual_experiences', idsOf('ve'), 'id, title, difficulty, tags, tools'),
  ]);
  if (itemCourses.error || itemVes.error) throw itemCourses.error ?? itemVes.error;
  const itemFacts = new Map([...(itemCourses.data ?? []), ...(itemVes.data ?? [])].map(c => [c.id, c as CardRow]));
  const pathItems = new Map<string, CatalogueCard[]>();
  for (const it of itemRows) {
    const f = itemFacts.get(it.id);
    if (!pathItems.has(it.path_id)) pathItems.set(it.path_id, []);
    pathItems.get(it.path_id)!.push({
      title: it.title, image: resolveCoverUrl(it.cover_image, 'f_auto,q_auto,w_600,c_limit'),
      level: f?.difficulty ? f.difficulty.charAt(0).toUpperCase() + f.difficulty.slice(1) : '', tags: f?.tags ?? [], tools: f?.tools ?? [],
    });
  }
  const title = new Map<string, string>();
  for (const r of [courseT, veT, pathT, certT]) for (const row of r.data ?? []) title.set(row.id, row.title);
  // Each course's and experience's cover, level, tags and tools, as the catalogue cards show them.
  const card = new Map([...(courseT.data ?? []), ...(veT.data ?? [])].map(c => [c.id, c as CardRow]));
  const pathCard = new Map((pathT.data as PathRow[] | null ?? []).map(p => [p.id, p]));
  const cardOf = (id: string, fallback: string): CatalogueCard => {
    const c = card.get(id);
    return {
      title: c?.title ?? fallback, image: resolveCoverUrl(c?.cover_image, 'f_auto,q_auto,w_600,c_limit'),
      level: c?.difficulty ? c.difficulty.charAt(0).toUpperCase() + c.difficulty.slice(1) : '', tags: c?.tags ?? [], tools: c?.tools ?? [],
    };
  };

  const certScore = new Map<string, number>();
  for (const a of certAttemptRes.data ?? []) certScore.set(a.certification_id, Math.max(certScore.get(a.certification_id) ?? 0, a.score ?? 0));
  const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  const recap: Recap = {
    period,
    courseCount: best.size,
    courses: [...best.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 9)
      .map(([cid, b]) => ({ ...cardOf(cid, 'Course'), score: b.score })),
    experiences: veIds.filter(v => card.has(v)).map(v => ({ ...cardOf(v, 'Virtual experience'), industry: card.get(v)?.industry ?? '' })),
    paths: pathIds.filter(id => pathCard.has(id)).map(id => {
      const p = pathCard.get(id)!;
      return { title: p.title, tools: p.tools ?? [], items: pathItems.get(id) ?? [] };
    }),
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
    months: monthKeys.map(month => ({ month, count: counts.get(month)! })),
    longestStreak: streakRes.data?.longest_streak ?? 0,
    xp,
    topPercent: topPercent(xp, aboveRes.count ?? 0, totalRes.count ?? 0),
    badgeCount: badgeRes.count ?? 0,
    avatarUrl: meRes.data?.avatar_url || null,
  };
  return recap;
}
