// Moving finished bootcamp learners to the alumni cohort (migration 262).
//
// A bootcamp learner keeps their cohort, and so their courses, until the bootcamp has ended and its
// post-bootcamp access months have run out. Then they are told, and 14 days after that notice went
// out they move to the alumni cohort chosen in Payments settings. That cohort has no courses, so
// the bootcamp courses close; certificates, portfolio and handed-in work stay theirs, and they may
// buy a subscription plan. On the day they move they are told their plans are open.
//
// Run daily by the outstanding sweep, after it has written each enrollment's access status.
// Candidates are the learners in each ended bootcamp cohort, so a learner added by hand with no
// enrollment record is covered. A learner with any unpaid enrollment is left alone (the unpaid
// rules already restrict them), unless they are payment exempt. A learner parked in the outstanding
// cohort waits there until the access period is over, then moves to alumni with no notice, and
// what they owe is written off (migration 263): their courses were already closed.

import type { SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { bootcampAccessEndingEmail, bootcampAlumniWelcomeEmail } from './email-templates';
import { applyEmailTemplate } from './email-template-service';
import { getTenantSettings } from './get-tenant-settings';
import { fetchAllRows, fetchAllRowsByIds } from './fetch-all-rows';
import { loadAlumniOffer } from './alumni-offer';

export const ALUMNI_NOTICE_DAYS = 14;
const DEFAULT_ACCESS_MONTHS = 3;   // the default the rest of the payments code uses
const CLAIM_TTL_MS = 6 * 3600_000; // a notice claimed but never sent is retried after this
const CONCURRENCY = 8;

/** A calendar day, YYYY-MM-DD, moved by whole days or months (UTC, so no time zone shifts it). */
function shiftDay(day: string, { days = 0, months = 0 }: { days?: number; months?: number }): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  if (months) d.setUTCMonth(d.getUTCMonth() + months);
  if (days) d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const later = (a: string, b: string) => (a > b ? a : b);
const longDay = (day: string) => new Date(`${day}T00:00:00Z`)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * The day a learner moves: the day after their access ends, and never sooner than 14 days after
 * the notice went out. Before any notice, the day the notice would set if it went out `today`.
 */
export function alumniMoveDay(accessEnd: string, noticeSentOn: string | null, today: string): string {
  return later(shiftDay(accessEnd, { days: 1 }), shiftDay(noticeSentOn ?? today, { days: ALUMNI_NOTICE_DAYS }));
}

/** Whether the notice is due: within 14 days of the access end, or past it. */
export function alumniNoticeDue(accessEnd: string, today: string): boolean {
  return today >= shiftDay(accessEnd, { days: 1 - ALUMNI_NOTICE_DAYS });
}

const CONTENT_TABLES = [
  ['courses', 'courses'],
  ['learning_paths', 'learning paths'],
  ['virtual_experiences', 'virtual experiences'],
  ['certifications', 'certifications'],
] as const;

/**
 * The kinds of learning content tagged to a cohort. The alumni cohort must have none, or moving a
 * learner there would grant access rather than close it.
 */
export async function cohortContentKinds(db: SupabaseClient, cohortId: string): Promise<string[]> {
  const found = await Promise.all(CONTENT_TABLES.map(async ([table, label]): Promise<string | null> => {
    const { data, error } = await db.from(table).select('id').contains('cohort_ids', [cohortId]).limit(1);
    if (error) throw error;
    return data?.length ? label : null;
  }));
  return found.filter((label): label is string => !!label);
}

type Learner = { studentId: string; name: string; email: string; cohortId: string; cohortName: string; accessEnd: string };
type Listed = { name: string; email: string; cohort: string };
export type AlumniSweepResult = {
  configured: boolean;
  /** Why nothing was done, when the setup itself is unsafe. */
  blocked?: string;
  notices: (Listed & { moveDay: string })[];
  /** fromOutstanding: moved straight from the outstanding cohort, with no notice. */
  moves: (Listed & { fromOutstanding?: true })[];
  skipped: (Listed & { reason: string })[];
  noticesSent: number;
  noticesFailed: number;
  moved: number;
  moveFailed: number;
  welcomesSent: number;
  welcomesFailed: number;
};

async function inBatches<T>(items: T[], run: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += CONCURRENCY) await Promise.all(items.slice(i, i + CONCURRENCY).map(run));
}

const WELCOME_RETRY_DAYS = 7; // a welcome that keeps failing (a dead address) stops being retried

export async function sweepBootcampAlumni(db: SupabaseClient, { dryRun = false, standing, exclude, restoring, holding }: {
  dryRun?: boolean;
  /**
   * Each student's payment statuses on their unreleased enrollments, as the outstanding sweep
   * computed them this run, so its dry run and live run judge a learner the same way. Read from
   * the stored statuses when absent.
   */
  standing?: Map<string, string[]>;
  /** Students whose payment enforcement failed to save this run: they wait for a run that lands. */
  exclude?: Set<string>;
  /**
   * Dry run only: students the outstanding sweep would restore from the outstanding cohort this
   * run, and the cohort each returns to. The live run sees them back in that cohort, so the dry
   * run counts them there too.
   */
  restoring?: Map<string, string>;
  /**
   * Dry run only: students the outstanding sweep would move into the outstanding cohort this run,
   * and the cohort each leaves. The live run sees them held there, so the dry run does too.
   */
  holding?: Map<string, string>;
} = {}): Promise<AlumniSweepResult> {
  const result: AlumniSweepResult = { configured: false, notices: [], moves: [], skipped: [], noticesSent: 0, noticesFailed: 0, moved: 0, moveFailed: 0, welcomesSent: 0, welcomesFailed: 0 };

  const { data: config, error: configError } = await db.from('payment_config')
    .select('alumni_cohort_id, outstanding_cohort_id').eq('id', 'default').maybeSingle();
  if (configError) throw configError;
  const alumniCohortId: string | null = config?.alumni_cohort_id ?? null;
  if (!alumniCohortId) return result;
  result.configured = true;

  const content = await cohortContentKinds(db, alumniCohortId);
  if (content.length) {
    result.blocked = `The alumni cohort has ${content.join(', ')} assigned. Remove them before anyone is moved.`;
    console.error(`[bootcamp-alumni] ${result.blocked}`);
    return result;
  }

  const today = new Date().toISOString().slice(0, 10);

  // Bootcamp cohorts whose notice window has opened: end date plus access months, less 14 days.
  const [cohorts, settings] = await Promise.all([
    fetchAllRows<any>((from, to) => db.from('cohorts').select('id, name, end_date', { count: 'exact' })
      .eq('cohort_kind', 'bootcamp').not('end_date', 'is', null).order('id').range(from, to)),
    fetchAllRows<any>((from, to) => db.from('cohort_payment_settings').select('cohort_id, post_bootcamp_access_months', { count: 'exact' })
      .order('cohort_id').range(from, to)),
  ]);
  const months = new Map<string, number>(settings.map(s => [s.cohort_id, s.post_bootcamp_access_months ?? DEFAULT_ACCESS_MONTHS]));
  const ended = new Map<string, { name: string; accessEnd: string }>();
  for (const c of cohorts) {
    if (c.id === alumniCohortId || c.id === config?.outstanding_cohort_id) continue;
    const accessEnd = shiftDay(c.end_date, { months: months.get(c.id) ?? DEFAULT_ACCESS_MONTHS });
    if (alumniNoticeDue(accessEnd, today)) ended.set(c.id, { name: c.name, accessEnd });
  }
  if (!ended.size) return result;

  const columns = 'id, full_name, email, cohort_id, original_cohort_id, payment_exempt';
  const returning = [...(restoring ?? [])].filter(([, cohortId]) => ended.has(cohortId));
  const [inCohorts, restored] = await Promise.all([
    fetchAllRowsByIds<any>([...ended.keys()], (ids, from, to) => db.from('students')
      .select(columns, { count: 'exact' }).in('cohort_id', ids).eq('role', 'student').order('id').range(from, to)),
    fetchAllRowsByIds<any>(returning.map(([id]) => id), (ids, from, to) => db.from('students')
      .select(columns, { count: 'exact' }).in('id', ids).eq('role', 'student').order('id').range(from, to)),
  ]);
  const returnTo = new Map(returning);
  const students = [
    ...inCohorts.filter(s => !holding?.has(s.id)),
    ...restored.map(s => ({ ...s, cohort_id: returnTo.get(s.id), original_cohort_id: null })),
  ];
  const studentIds = students.map(s => s.id as string);
  const [enrollments, graduations] = await Promise.all([
    standing ? [] : fetchAllRowsByIds<any>(studentIds, (ids, from, to) => db.from('bootcamp_enrollments')
      .select('id, student_id, access_status', { count: 'exact' })
      .in('student_id', ids).is('released_at', null).order('id').range(from, to)),
    fetchAllRowsByIds<any>(studentIds, (ids, from, to) => db.from('bootcamp_graduations')
      .select('student_id, cohort_id, notice_sent_at', { count: 'exact' })
      .in('student_id', ids).order('student_id').range(from, to)),
  ]);
  const statuses = standing ?? new Map<string, string[]>();
  for (const e of enrollments) statuses.set(e.student_id, [...(statuses.get(e.student_id) ?? []), e.access_status]);
  const sentOnFor = new Map<string, string>(graduations.filter(g => g.notice_sent_at)
    .map(g => [`${g.student_id}:${g.cohort_id}`, String(g.notice_sent_at).slice(0, 10)]));

  const notices: Learner[] = [];
  const moves: Learner[] = [];
  for (const s of students) {
    const cohort = ended.get(s.cohort_id)!;
    const learner: Learner = {
      studentId: s.id, name: s.full_name || 'there', email: String(s.email ?? '').trim().toLowerCase(),
      cohortId: s.cohort_id, cohortName: cohort.name, accessEnd: cohort.accessEnd,
    };
    const listed: Listed = { name: learner.name, email: learner.email, cohort: cohort.name };
    if (s.original_cohort_id) { result.skipped.push({ ...listed, reason: 'held in the outstanding cohort' }); continue; }
    if (exclude?.has(s.id)) { result.skipped.push({ ...listed, reason: 'payment update failed this run' }); continue; }
    // The same standing the outstanding sweep uses: every live enrollment must be settled.
    const unsettled = (statuses.get(s.id) ?? []).filter(status => !['completed', 'waived'].includes(status));
    if (unsettled.length && !s.payment_exempt) { result.skipped.push({ ...listed, reason: `payment ${unsettled.join(', ')}` }); continue; }

    const sentOn = sentOnFor.get(`${s.id}:${s.cohort_id}`) ?? null;
    if (!sentOn) {
      if (!learner.email) { result.skipped.push({ ...listed, reason: 'no email address' }); continue; }
      notices.push(learner);
      result.notices.push({ ...listed, moveDay: alumniMoveDay(cohort.accessEnd, null, today) });
    } else if (today >= alumniMoveDay(cohort.accessEnd, sentOn, today)) {
      moves.push(learner);
      result.moves.push(listed);
    }
  }

  // Learners held in the outstanding cohort once their bootcamp's access period is over. Their
  // access was already closed while they owed, so there is nothing left to warn them about: they
  // move straight to alumni with no notice, and the database releases their enrollment (their debts
  // are written off). Anyone the outstanding sweep restores this run is counted in their cohort
  // above; anyone it moves there this run is counted here.
  const outstandingCohortId: string | null = config?.outstanding_cohort_id ?? null;
  const goingIn = [...(holding ?? [])].filter(([, cohortId]) => ended.has(cohortId));
  const [inOutstanding, movingIn] = outstandingCohortId ? await Promise.all([
    fetchAllRows<any>((from, to) => db.from('students')
      .select(columns, { count: 'exact' }).eq('cohort_id', outstandingCohortId)
      .in('original_cohort_id', [...ended.keys()]).eq('role', 'student').order('id').range(from, to)),
    fetchAllRowsByIds<any>(goingIn.map(([id]) => id), (ids, from, to) => db.from('students')
      .select(columns, { count: 'exact' }).in('id', ids).eq('role', 'student').order('id').range(from, to)),
  ]) : [[], []];
  const holdFrom = new Map(goingIn);
  const held = [...inOutstanding, ...movingIn.map(s => ({ ...s, cohort_id: outstandingCohortId, original_cohort_id: holdFrom.get(s.id) }))];
  // Only that bootcamp's debt is written off. As the database function does, a learner is left
  // for the team while they owe on another cohort's enrollment, or while a payment confirmation
  // for this bootcamp awaits review (approving it may settle the balance and restore them).
  const heldFor = new Map(held.map(s => [s.id as string, s.original_cohort_id as string]));
  const [otherEnrollments, pendingConfirmations] = await Promise.all([
    fetchAllRowsByIds<any>([...heldFor.keys()], (ids, from, to) => db.from('bootcamp_enrollments')
      .select('id, student_id, cohort_id, access_status', { count: 'exact' }).in('student_id', ids).is('released_at', null).order('id').range(from, to)),
    fetchAllRowsByIds<any>([...heldFor.keys()], (ids, from, to) => db.from('student_payment_confirmations')
      .select('id, student_id, cohort_id', { count: 'exact' }).in('student_id', ids).eq('status', 'pending').order('id').range(from, to)),
  ]);
  const owesElsewhere = new Set(otherEnrollments
    .filter(e => e.cohort_id !== heldFor.get(e.student_id) && !['completed', 'waived'].includes(e.access_status))
    .map(e => e.student_id as string));
  const awaitingReview = new Set(pendingConfirmations
    .filter(c => c.cohort_id === heldFor.get(c.student_id)).map(c => c.student_id as string));
  const fromOutstanding: Learner[] = [];
  for (const s of held) {
    const cohort = ended.get(s.original_cohort_id);
    if (!cohort || returnTo.has(s.id) || today <= cohort.accessEnd) continue;
    const learner: Learner = {
      studentId: s.id, name: s.full_name || 'there', email: String(s.email ?? '').trim().toLowerCase(),
      cohortId: s.original_cohort_id, cohortName: cohort.name, accessEnd: cohort.accessEnd,
    };
    const listed: Listed = { name: learner.name, email: learner.email, cohort: cohort.name };
    if (exclude?.has(s.id)) { result.skipped.push({ ...listed, reason: 'payment update failed this run' }); continue; }
    if (owesElsewhere.has(s.id)) { result.skipped.push({ ...listed, reason: 'owes on another cohort' }); continue; }
    if (awaitingReview.has(s.id)) { result.skipped.push({ ...listed, reason: 'payment confirmation awaiting review' }); continue; }
    fromOutstanding.push(learner);
    result.moves.push({ ...listed, fromOutstanding: true });
  }
  if (dryRun) return result;

  // Without a mail provider nothing is claimed, so nobody is told and nobody is scheduled to move.
  const canMail = !!process.env.RESEND_API_KEY;
  if (!canMail && notices.length) console.warn(`[bootcamp-alumni] RESEND_API_KEY missing -- ${notices.length} notice(s) not sent, so no one is scheduled to move`);
  const t = canMail ? await getTenantSettings() : null;
  const resend = canMail ? new Resend(process.env.RESEND_API_KEY) : null;
  const appUrl = (t?.appUrl || process.env.APP_URL || '').replace(/\/$/, '');
  const branding = t ? { logoUrl: t.logoUrl, emailBannerUrl: t.emailBannerUrl, teamName: t.teamName, appName: t.appName, brandColor: t.brandColor, appUrl: t.appUrl } : {};
  const mail = async (input: { key: 'bootcamp_access_ending' | 'bootcamp_alumni_welcome'; to: string; subject: string; html: string; variables: Record<string, string>; idempotencyKey: string }) => {
    const rendered = await applyEmailTemplate({ key: input.key, fallbackSubject: input.subject, fallbackHtml: input.html, variables: input.variables, branding });
    const { error } = await resend!.emails.send(
      { from: process.env.RESEND_FROM_EMAIL || `${t!.senderName} <${t!.supportEmail}>`, to: input.to, subject: rendered.subject, html: rendered.html },
      { idempotencyKey: input.idempotencyKey },
    );
    if (error) throw new Error(error.message);
  };

  // -- Moves --- one transaction in the database: the cohort change and the graduation record
  // land together, after a last check that the learner is still in that bootcamp cohort, was
  // told, and owes nothing. A learner moved or released by someone else since the read above
  // stays where they are.
  await inBatches(moves, async m => {
    const { data: movedNow, error } = await db.rpc('graduate_bootcamp_student', { p_student_id: m.studentId, p_cohort_id: m.cohortId });
    if (error) { result.moveFailed++; console.error('[bootcamp-alumni] move failed', m.studentId, error.message); return; }
    if (movedNow) result.moved++;
  });
  await inBatches(fromOutstanding, async m => {
    const { data: movedNow, error } = await db.rpc('graduate_outstanding_student', { p_student_id: m.studentId, p_cohort_id: m.cohortId });
    if (error) { result.moveFailed++; console.error('[bootcamp-alumni] move from outstanding failed', m.studentId, error.message); return; }
    if (movedNow) result.moved++;
  });

  // -- Welcomes --- for every learner moved in the last week whose welcome has not gone out,
  // including any whose send failed on an earlier run. The idempotency key keeps a retry from
  // sending twice while Resend remembers it; the sent stamp covers the time after.
  if (canMail) {
    const since = new Date(Date.now() - WELCOME_RETRY_DAYS * 86400_000).toISOString();
    const pending = await fetchAllRows<any>((from, to) => db.from('bootcamp_graduations')
      .select('student_id, cohort_id, moved_at, students ( full_name, email ), cohorts ( name )', { count: 'exact' })
      .not('moved_at', 'is', null).gte('moved_at', since).is('welcome_sent_at', null)
      .order('student_id').range(from, to));
    await inBatches(pending, async g => {
      const email = String(g.students?.email ?? '').trim().toLowerCase();
      if (!email) return;
      const name = g.students?.full_name || 'there';
      const cohortName = g.cohorts?.name ?? 'bootcamp';
      // The alumni offer, only while this learner can still use it: a welcome retried days late
      // must not advertise an offer they have already redeemed. A failed lookup sends the
      // welcome without it rather than holding the email back.
      const open = await loadAlumniOffer(db, g.student_id).catch(() => null);
      const offer = open
        // The offer is open while the end instant is ahead, so the last full day is the day before.
        ? { percent: open.percent, endsOn: longDay(new Date(Date.parse(open.endsAt) - 86400_000).toISOString().slice(0, 10)) }
        : null;
      try {
        await mail({
          key: 'bootcamp_alumni_welcome', to: email, subject: 'Subscription plans are now available',
          html: bootcampAlumniWelcomeEmail({ name, cohortName, plansUrl: `${appUrl}/student#payments`, offer, branding }),
          variables: { student_name: name, cohort_name: cohortName, alumni_discount: offer ? `${offer.percent}%` : '', offer_end_date: offer?.endsOn ?? '' },
          idempotencyKey: `bootcamp-alumni-welcome/${g.student_id}/${g.cohort_id}`,
        });
      } catch (err: any) {
        result.welcomesFailed++;
        console.error('[bootcamp-alumni] welcome failed', g.student_id, err?.message ?? err);
        return;
      }
      const { error } = await db.from('bootcamp_graduations').update({ welcome_sent_at: new Date().toISOString() })
        .eq('student_id', g.student_id).eq('cohort_id', g.cohort_id);
      if (error) console.error('[bootcamp-alumni] welcome stamp failed', g.student_id, error.message);
      result.welcomesSent++;
    });
  }

  // -- Notices --- claimed, sent, then marked sent. Only a sent notice starts the 14 days, so a run
  // that dies after claiming leaves the learner where they are; the claim lapses and a later run
  // sends it.
  if (!canMail) return result;
  await inBatches(notices, async n => {
    const now = new Date();
    if (!(await claimNotice(db, n, now))) return;
    const accessEndDate = longDay(alumniMoveDay(n.accessEnd, null, now.toISOString().slice(0, 10)));
    try {
      await mail({
        key: 'bootcamp_access_ending', to: n.email, subject: 'Your bootcamp access is ending',
        html: bootcampAccessEndingEmail({ name: n.name, cohortName: n.cohortName, accessEndDate, dashboardUrl: `${appUrl}/student`, branding }),
        variables: { student_name: n.name, cohort_name: n.cohortName, access_end_date: accessEndDate },
        idempotencyKey: `bootcamp-alumni-notice/${n.studentId}/${n.cohortId}`,
      });
    } catch (err: any) {
      result.noticesFailed++;
      console.error('[bootcamp-alumni] notice failed', n.studentId, err?.message ?? err);
      await db.from('bootcamp_graduations').update({ notice_claimed_at: null })
        .eq('student_id', n.studentId).eq('cohort_id', n.cohortId).is('notice_sent_at', null);
      return;
    }
    const { error } = await db.from('bootcamp_graduations').update({ notice_sent_at: now.toISOString() })
      .eq('student_id', n.studentId).eq('cohort_id', n.cohortId);
    if (error) { result.noticesFailed++; console.error('[bootcamp-alumni] sent stamp failed', n.studentId, error.message); return; }
    result.noticesSent++;
  });
  return result;
}

/** Take the notice for this learner and cohort: a new row, or an unsent one whose claim lapsed. */
async function claimNotice(db: SupabaseClient, n: Learner, now: Date): Promise<boolean> {
  const { data: inserted, error: insertError } = await db.from('bootcamp_graduations')
    .upsert({ student_id: n.studentId, cohort_id: n.cohortId, notice_claimed_at: now.toISOString() }, { onConflict: 'student_id,cohort_id', ignoreDuplicates: true })
    .select('student_id');
  if (insertError) { console.error('[bootcamp-alumni] claim failed', n.studentId, insertError.message); return false; }
  if (inserted?.length) return true;
  const lapsed = new Date(now.getTime() - CLAIM_TTL_MS).toISOString();
  const { data: reclaimed, error } = await db.from('bootcamp_graduations')
    .update({ notice_claimed_at: now.toISOString() })
    .eq('student_id', n.studentId).eq('cohort_id', n.cohortId).is('notice_sent_at', null)
    .or(`notice_claimed_at.is.null,notice_claimed_at.lt.${lapsed}`)
    .select('student_id');
  if (error) { console.error('[bootcamp-alumni] reclaim failed', n.studentId, error.message); return false; }
  return !!reclaimed?.length;
}
