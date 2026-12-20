/**
 * POST /api/assignments/resubmit
 * Resets a failed graded submission back to draft so the student can resubmit.
 * Uses the admin client so student RLS is not widened.
 */
import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '@/lib/admin-client';
import { requireUser, isAuthError } from '@/lib/api-auth';
import { passMarkOf } from '@/lib/assignment-scenarios';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isAuthError(auth)) return auth.error;
  const { user } = auth;

  let body: { submissionId?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { submissionId } = body;
  if (!submissionId) return NextResponse.json({ error: 'submissionId required' }, { status: 400 });

  const db = adminClient();

  // Fetch the submission
  const { data: submission, error: fetchErr } = await db
    .from('assignment_submissions')
    .select('id, student_id, group_id, status, score, assignment:assignments!assignment_id(config, cohort_ids, group_ids, status)')
    .eq('id', submissionId)
    .maybeSingle();

  if (fetchErr || !submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  // Must be the original submitter, or the current leader of a group submission
  if (submission.student_id !== user.id) {
    if (submission.group_id) {
      const { data: membership } = await db
        .from('group_members')
        .select('is_leader')
        .eq('group_id', submission.group_id)
        .eq('student_id', user.id)
        .maybeSingle();
      if (!membership?.is_leader) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  // The assignment must still be open and assigned to the caller, through their bootcamp cohort or
  // one of their groups. Work on a closed assignment, or handed in before leaving the bootcamp
  // (alumni), is read-only.
  const assignment: any = Array.isArray(submission.assignment) ? submission.assignment[0] : submission.assignment;
  if (assignment?.status !== 'published') {
    return NextResponse.json({ error: 'This assignment is closed.' }, { status: 403 });
  }
  const [{ data: inCohort, error: cohortErr }, { data: groupRows, error: groupErr }] = await Promise.all([
    db.rpc('is_bootcamp_cohort_member_for_student', { p_student_id: user.id, p_cohort_ids: assignment?.cohort_ids ?? [] }),
    db.from('group_members').select('group_id').eq('student_id', user.id),
  ]);
  if (cohortErr || groupErr) {
    console.error('[resubmit] assignment check', cohortErr ?? groupErr);
    return NextResponse.json({ error: 'Failed to check the assignment' }, { status: 500 });
  }
  const assignedGroups: string[] = assignment?.group_ids ?? [];
  const inGroup = (groupRows ?? []).some((g: any) => assignedGroups.includes(g.group_id));
  if (!inCohort && !inGroup) {
    return NextResponse.json({ error: 'This assignment is closed.' }, { status: 403 });
  }

  // Must be graded and failed
  if (submission.status !== 'graded') {
    return NextResponse.json({ error: 'Submission is not graded' }, { status: 400 });
  }
  const passMark = passMarkOf(assignment?.config);
  if (submission.score !== null && submission.score >= passMark) {
    return NextResponse.json({ error: 'Submission already passed' }, { status: 400 });
  }

  // Reset -- admin client bypasses RLS so student RLS stays strict
  const { error: updateErr } = await db
    .from('assignment_submissions')
    .update({
      status:      'draft',
      score:       null,
      feedback:    null,
      task_grades: null,   // per-task scores/comments belong to the graded attempt
      graded_by:   null,
      graded_at:   null,
    })
    .eq('id', submissionId);

  if (updateErr) {
    console.error('[resubmit]', updateErr);
    return NextResponse.json({ error: 'Failed to reset submission' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
