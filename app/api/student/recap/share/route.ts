import { NextRequest, NextResponse } from 'next/server';
import { requireStudentUser, isAuthError, type AuthedUser } from '@/lib/api-auth';
import { activePeriod, hasRecap, settingsFromRow, todayKey } from '@/lib/learner-recap';
import { loadRecap } from '@/lib/learner-recap-data';
import { newShareCode } from '@/lib/recap-share';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

// The learner's recap as a link anyone can open (/recap/<code>), for the period now showing.
//   GET    -> { code } of their link, or { code: null }
//   POST   -> makes the link (or refreshes its copy of the recap) and returns { code }
//   DELETE ?code=.. -> turns that link off
// Only the learner themselves: Student Mode cannot publish someone's recap.

async function periodNow(db: AuthedUser['serviceDb']) {
  const { data: row, error } = await db.from('platform_settings').select('*').eq('id', 'default').maybeSingle();
  return error ? null : activePeriod(settingsFromRow(row), todayKey());
}

async function learner(req: NextRequest) {
  const auth = await requireStudentUser(req);
  if (isAuthError(auth)) return auth;
  if (auth.isStudentMode) return { error: NextResponse.json({ error: 'Only the learner can share their recap.' }, { status: 403 }) };
  return auth;
}

export async function GET(req: NextRequest) {
  const auth = await learner(req);
  if (isAuthError(auth)) return auth.error;
  const period = await periodNow(auth.serviceDb);
  if (!period) return NextResponse.json({ code: null }, { headers: NO_STORE });
  const { data } = await auth.serviceDb.from('recap_shares').select('code')
    .eq('student_id', auth.user.id).eq('period_from', period.from).eq('period_to', period.to).maybeSingle();
  return NextResponse.json({ code: data?.code ?? null }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const auth = await learner(req);
  if (isAuthError(auth)) return auth.error;
  const db = auth.serviceDb;
  const period = await periodNow(db);
  if (!period) return NextResponse.json({ error: 'Your recap is not showing right now.' }, { status: 404 });
  try {
    const [recap, me, existing] = await Promise.all([
      loadRecap(db, auth.user.id, period),
      db.from('students').select('full_name').eq('id', auth.user.id).maybeSingle(),
      db.from('recap_shares').select('code').eq('student_id', auth.user.id).eq('period_from', period.from).eq('period_to', period.to).maybeSingle(),
    ]);
    if (!hasRecap(recap)) return NextResponse.json({ error: 'There is nothing in your recap to share yet.' }, { status: 400 });
    const name = (me.data?.full_name ?? '').trim();
    if (existing.data) {
      const { error } = await db.from('recap_shares').update({ recap, learner_name: name }).eq('code', existing.data.code);
      if (error) throw error;
      return NextResponse.json({ code: existing.data.code }, { headers: NO_STORE });
    }
    const code = newShareCode(name);
    const { error } = await db.from('recap_shares').insert({ code, student_id: auth.user.id, period_from: period.from, period_to: period.to, learner_name: name, recap });
    if (error) throw error;
    return NextResponse.json({ code }, { headers: NO_STORE });
  } catch (err) {
    console.error('[recap-share]', err);
    return NextResponse.json({ error: 'Could not make your link. Please try again.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await learner(req);
  if (isAuthError(auth)) return auth.error;
  const code = req.nextUrl.searchParams.get('code') ?? '';
  const { error } = await auth.serviceDb.from('recap_shares').delete().eq('code', code).eq('student_id', auth.user.id);
  if (error) return NextResponse.json({ error: 'Could not turn the link off. Please try again.' }, { status: 500 });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
