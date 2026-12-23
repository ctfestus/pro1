// GET: the items this learner has only through a free promotion, with each one's last free day.
// The cards tag them "Free until ..." and the players show when the access ends.
import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '@/lib/admin-client';
import { isAuthError, requireStudentUser } from '@/lib/api-auth';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { freeOnlyAccess, type FreePathRow, type FreeRow } from '@/lib/free-access';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireStudentUser(req);
  if (isAuthError(auth)) return auth.error;
  const db = adminClient();

  try {
    const { data: student, error } = await db.from('students').select('role, cohort_id').eq('id', auth.user.id).maybeSingle();
    if (error) throw error;
    // Staff open everything through their role, so nothing ends for them.
    if (student?.role !== 'student') return NextResponse.json({ items: {} });

    const rows = (table: 'courses' | 'virtual_experiences' | 'certifications') =>
      fetchAllRows<FreeRow>((from, to) => db.from(table)
        .select('id, cohort_ids, available_to_everyone, free_until', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to));
    const [paths, courses, ves, certifications] = await Promise.all([
      fetchAllRows<FreePathRow>((from, to) => db.from('learning_paths')
        .select('id, cohort_ids, available_to_everyone, free_until, item_ids', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to)),
      rows('courses'),
      rows('virtual_experiences'),
      rows('certifications'),
    ]);
    return NextResponse.json({ items: freeOnlyAccess(paths, [...courses, ...ves, ...certifications], student.cohort_id ?? null) });
  } catch (err: any) {
    console.error('[student/free-access]', err?.message ?? err);
    return NextResponse.json({ error: 'Could not load free access.' }, { status: 500 });
  }
}
