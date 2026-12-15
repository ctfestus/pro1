// "Run all checks" in the course editor: runs an exercise's queries on every dataset before it is saved.

import { NextRequest, NextResponse } from 'next/server';
import { requireRole, isAuthError } from '@/lib/api-auth';
import { cleanAnswerCheckKey } from '@/lib/answer-check-keys';
import { reportAnswerCheck } from '@/lib/answer-check-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ['instructor', 'admin']);
  if (isAuthError(auth)) return auth.error;
  const body = await req.json().catch(() => null);
  if (!body?.question || typeof body.question !== 'object') return NextResponse.json({ error: 'question required' }, { status: 400 });
  try {
    return NextResponse.json(await reportAnswerCheck({ ...body.question, answerCheckKey: cleanAnswerCheckKey(body.question.answerCheckKey) }));
  } catch (err) {
    // Bad table data or a query that runs too long: the author can fix both, so say which.
    return NextResponse.json({ error: err instanceof Error ? err.message : 'The checks could not run.' }, { status: 422 });
  }
}
