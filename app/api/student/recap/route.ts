import { NextRequest, NextResponse } from 'next/server';
import { requireStudentUser, isAuthError } from '@/lib/api-auth';
import {
  activePeriod, hasRecap, recapErrors, settingsFromRow, todayKey, RECAP_PRESETS, type RecapPeriod, type RecapPreset,
} from '@/lib/learner-recap';
import { loadRecap } from '@/lib/learner-recap-data';

export const dynamic = 'force-dynamic';

// Not cached: the address is the same for every account, so a cached answer could show one
// learner's recap to the next person on the device, or to the next Student Mode learner.
const NO_STORE = { 'Cache-Control': 'private, no-store' };

// GET /api/student/recap
// The learner's recap for the period set on the Platform page, or { recap: null } when it is off,
// outside its show dates, or the learner finished nothing in the period.
//
// GET /api/student/recap?preview=1&preset=..&from=..&to=..
// Instructors and admins: their own recap for the given period, whatever the switch and show
// dates say, so the settings can be checked before they are saved. Always the signed-in account,
// never a Student Mode learner.
//
// Service role, because the top-percentage needs every learner's XP; every other read is
// filtered to the learner.
export async function GET(req: NextRequest) {
  const auth = await requireStudentUser(req);
  if (isAuthError(auth)) return auth.error;
  const db = auth.serviceDb;
  const q = req.nextUrl.searchParams;
  const preview = q.get('preview') === '1';

  let period: RecapPeriod | null;
  if (preview) {
    const { data: me } = await db.from('students').select('role').eq('id', auth.actor.id).maybeSingle();
    if (me?.role !== 'admin' && me?.role !== 'instructor') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const preset = q.get('preset') as RecapPreset;
    const from = q.get('from') ?? '', to = q.get('to') ?? '';
    const errors = recapErrors({ from, to, showFrom: from, showUntil: to });
    if (!RECAP_PRESETS.some(p => p.id === preset) || errors.from || errors.to) {
      return NextResponse.json({ error: errors.from ?? errors.to ?? 'Choose a period.' }, { status: 400 });
    }
    period = { preset, from, to };
  } else {
    // select('*'), so a database without the recap columns yet reads as the default setting. A
    // failed read shows nothing, rather than the default, which could turn a switched-off recap on.
    const { data: row, error } = await db.from('platform_settings').select('*').eq('id', 'default').maybeSingle();
    if (error) return NextResponse.json({ recap: null }, { headers: NO_STORE });
    period = activePeriod(settingsFromRow(row), todayKey());
  }
  if (!period) return NextResponse.json({ recap: null }, { headers: NO_STORE });

  const id = preview ? auth.actor.id : auth.user.id;
  try {
    const recap = await loadRecap(db, id, period);
    return NextResponse.json({ recap: preview || hasRecap(recap) ? recap : null }, { headers: NO_STORE });
  } catch (err) {
    console.error('[learner-recap]', err);
    return NextResponse.json({ error: 'Could not load your recap.' }, { status: 500 });
  }
}
