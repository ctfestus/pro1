import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '@/lib/admin-client';
import { requireUser, isAuthError } from '@/lib/api-auth';
import { SOLUTION_BUCKET } from '@/lib/assignment-solutions';
import { passMarkOf } from '@/lib/assignment-scenarios';

// GET /api/assignments/solution-file?id=<assignment_solutions.id>
//
// The only way to read a solution file. The bucket is private and has no storage policy, so the
// object is unreachable without this route. Release is re-checked here with the service role
// rather than trusted from RLS alone: a grader may always read it, a student only once their own
// submission -- or their group's -- is graded. Returns a 60s signed URL that downloads under the
// original file name; the caller navigates to it (auth here is Bearer, so a plain anchor cannot
// hit this route directly).
export const dynamic = 'force-dynamic';

const SIGNED_URL_TTL = 60; // seconds

export async function GET(req: NextRequest) {
  const authRes = await requireUser(req);
  if (isAuthError(authRes)) return authRes.error;
  const { user } = authRes;

  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const supabase = adminClient();

  const { data: solution } = await supabase.from('assignment_solutions')
    .select('id, assignment_id, name, kind, storage_path').eq('id', id).maybeSingle();
  if (!solution) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (solution.kind !== 'file' || !solution.storage_path) {
    return NextResponse.json({ error: 'This solution is a link, not a file.' }, { status: 400 });
  }

  const { data: me } = await supabase.from('students').select('role').eq('id', user.id).single();
  const isGrader = !!me && ['admin', 'instructor', 'staff'].includes(me.role);

  if (!isGrader) {
    // Release only once the student's work is FINAL: graded AND at/above this assignment's passing
    // score (a failing grade can still be reset to draft and resubmitted, so releasing then would
    // hand over the model answer mid-attempt). The pass mark is the assignment's configured value,
    // defaulting to DEFAULT_PASS_MARK -- the same rule the RLS release policy applies.
    const { data: assignment } = await supabase.from('assignments')
      .select('config').eq('id', solution.assignment_id).maybeSingle();
    const passMark = passMarkOf(assignment?.config);

    // Released to this student? Their own graded+passed submission, or a group submission they are
    // credited on as a participant -- whether or not they are still in that group, since leaving
    // the bootcamp removes group membership. Mirrors the "assignment_solutions: released select"
    // RLS policy (migration 262).
    const { data: passed } = await supabase.from('assignment_submissions')
      .select('id').eq('assignment_id', solution.assignment_id)
      .or(`student_id.eq.${user.id},and(group_id.not.is.null,participants.cs.{${user.id}})`)
      .eq('status', 'graded').gte('score', passMark).limit(1);
    const released = (passed ?? []).length > 0;
    if (!released) {
      return NextResponse.json({ error: 'The solution is released once your submission passes.' }, { status: 403 });
    }
  }

  // The download name ends up in the object's Content-Disposition, so keep it to plain filename
  // characters rather than passing instructor-typed text straight through.
  const downloadName = (solution.name || '').replace(/[^a-zA-Z0-9._ -]/g, '_').trim();

  const { data: signed, error } = await supabase.storage.from(SOLUTION_BUCKET)
    .createSignedUrl(solution.storage_path, SIGNED_URL_TTL, { download: downloadName || true });
  if (error || !signed?.signedUrl) {
    console.error('[solution-file]', error);
    return NextResponse.json({ error: 'Could not prepare the download.' }, { status: 502 });
  }

  return NextResponse.json({ url: signed.signedUrl, name: solution.name }, { headers: { 'Cache-Control': 'no-store' } });
}
