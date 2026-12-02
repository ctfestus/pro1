import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '@/lib/admin-client';
import { requireRole, isAuthError } from '@/lib/api-auth';
import { activePeriod, effectiveDates, settingsFromRow, todayKey } from '@/lib/learner-recap';
import { recapAudience, sendRecapEmails } from '@/lib/learner-recap-email';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// A second send inside this window is refused, so a double click or two admins at once send once.
const GUARD_MS = 10 * 60 * 1000;

async function load() {
  const db = adminClient();
  const { data: row, error } = await db.from('platform_settings').select('*').eq('id', 'default').maybeSingle();
  if (error) throw error;
  const today = todayKey();
  const settings = settingsFromRow(row);
  return { db, period: activePeriod(settings, today), showUntil: effectiveDates(settings, today).showUntil, sentAt: (row?.recap_email_sent_at as string | null) ?? null };
}

// GET /api/recap-email
// Whether the recap is showing now, how many learners the year in review email would go to, and
// when it was last sent.
export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ['admin', 'instructor']);
  if (isAuthError(auth)) return auth.error;
  try {
    const { db, period, sentAt } = await load();
    if (!period) return NextResponse.json({ live: false, count: 0, sentAt });
    const audience = await recapAudience(db, period);
    return NextResponse.json({ live: true, count: audience.length, sentAt });
  } catch (err) {
    console.error('[recap-email]', err);
    return NextResponse.json({ error: 'Could not count the learners.' }, { status: 500 });
  }
}

// POST /api/recap-email
// Sends the year in review email to every learner who has a recap. Only while the recap is
// showing, since the button in the email opens it.
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ['admin', 'instructor']);
  if (isAuthError(auth)) return auth.error;
  let claimed: { db: ReturnType<typeof adminClient>; before: string | null } | null = null;
  try {
    const { db, period, showUntil, sentAt } = await load();
    if (!period) return NextResponse.json({ error: 'The recap is not showing to learners right now, so there is nothing to open.' }, { status: 400 });

    // Claim the send: only one request moves the time forward.
    const now = new Date();
    let claim = db.from('platform_settings').update({ recap_email_sent_at: now.toISOString() }).eq('id', 'default');
    claim = sentAt ? claim.eq('recap_email_sent_at', sentAt) : claim.is('recap_email_sent_at', null);
    if (sentAt && now.getTime() - Date.parse(sentAt) < GUARD_MS) {
      return NextResponse.json({ error: 'It was sent a few minutes ago.' }, { status: 409 });
    }
    const { data: won, error: claimError } = await claim.select('id');
    if (claimError) throw claimError;
    if (!won?.length) return NextResponse.json({ error: 'It is already being sent.' }, { status: 409 });
    claimed = { db, before: sentAt };

    const audience = await recapAudience(db, period);
    const sent = await sendRecapEmails(audience, period, showUntil);
    return NextResponse.json({ sent, sentAt: now.toISOString() });
  } catch (err) {
    console.error('[recap-email]', err);
    // Nothing went out, or not all of it: put the last-sent time back so it can be tried again.
    if (claimed) await claimed.db.from('platform_settings').update({ recap_email_sent_at: claimed.before }).eq('id', 'default');
    return NextResponse.json({ error: err instanceof Error && /configured/.test(err.message) ? err.message : 'Could not send the email. Please try again.' }, { status: 500 });
  }
}
