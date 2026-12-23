import { NextRequest, NextResponse } from 'next/server';
import { requireRole, isAuthError } from '@/lib/api-auth';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { firstCompletions, type ReportData } from '@/lib/reports';

export const dynamic = 'force-dynamic';

/** Every student sign-up and first course completion, for the dashboard Reports page. */
export async function GET(req: NextRequest) {
  // Org-wide, like students-stats: instructors and admins see everyone, staff never see it.
  const auth = await requireRole(req, ['admin', 'instructor']);
  if (isAuthError(auth)) return auth.error;
  const { serviceDb: supabase } = auth;

  try {
    // Paged: a truncated read would look like fewer sign-ups, not like an error.
    const [students, attempts, courses] = await Promise.all([
      fetchAllRows<{ id: string; full_name: string | null; email: string; created_at: string }>((from, to) => supabase
        .from('students').select('id, full_name, email, created_at', { count: 'exact' })
        .eq('role', 'student').order('id').range(from, to)),
      fetchAllRows<{ student_id: string; course_id: string; completed_at: string }>((from, to) => supabase
        // A finished attempt with passed = false is a fail, not a completion.
        .from('course_attempts').select('student_id, course_id, completed_at', { count: 'exact' })
        .not('completed_at', 'is', null).or('passed.is.null,passed.eq.true').order('id').range(from, to)),
      fetchAllRows<{ id: string; title: string }>((from, to) => supabase
        .from('courses').select('id, title', { count: 'exact' }).order('id').range(from, to)),
    ]);
    const studentIds = new Set(students.map(s => s.id));
    const body: ReportData = {
      students: students.map(s => ({ id: s.id, name: s.full_name || s.email, date: s.created_at })),
      completions: firstCompletions(attempts.filter(a => studentIds.has(a.student_id))),
      courses,
    };
    return NextResponse.json(body);
  } catch (err) {
    console.error('[admin/reports]', err);
    return NextResponse.json({ error: 'Could not load the reports.' }, { status: 500 });
  }
}
