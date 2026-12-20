// Moving finished bootcamp learners to the alumni cohort (migration 262).
//
// A bootcamp learner keeps their cohort, and so their courses, until the bootcamp has ended and its
// post-bootcamp access months have run out. Then they are told, and 14 days after that notice they
// move to the alumni cohort chosen in Payments settings. That cohort has no courses, so the
// bootcamp courses close; certificates, portfolio and handed-in work stay theirs, and they may buy
// a subscription plan.
//
// Run daily by the outstanding sweep, after it has written each enrollment's access status, so a
// learner who is overdue is never moved here: only enrollments that are paid up (completed),
// sponsored or waived, or whose learner is payment exempt. A learner parked in the outstanding
// cohort is not in their bootcamp cohort, so they are left alone until they are restored.

import type { SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { bootcampAccessEndingEmail } from './email-templates';
import { applyEmailTemplate } from './email-template-service';
import { getTenantSettings } from './get-tenant-settings';
import { fetchAllRows } from './fetch-all-rows';

export const ALUMNI_NOTICE_DAYS = 14;
const DEFAULT_ACCESS_MONTHS = 3; // the default the rest of the payments code uses

/** A calendar day, YYYY-MM-DD, moved by whole days or months (UTC, so no time zone shifts it). */
function shiftDay(day: string, { days = 0, months = 0 }: { days?: number; months?: number }): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  if (months) d.setUTCMonth(d.getUTCMonth() + months);
  if (days) d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const later = (a: string, b: string) => (a > b ? a : b);

export type AlumniCandidate = {
  enrollmentId: string;
  studentId: string;
  cohortId: string;
  /** Last day of course access: the bootcamp's end plus its post-bootcamp access months. */
  accessEnd: string;
  noticeSentOn: string | null;
};

/**
 * The day a learner moves: the day after their access ends, and never sooner than 14 days after
 * they were told. Before any notice, the day the notice would set if it went out `today`.
 */
export function alumniMoveDay(candidate: Pick<AlumniCandidate, 'accessEnd' | 'noticeSentOn'>, today: string): string {
  return later(shiftDay(candidate.accessEnd, { days: 1 }), shiftDay(candidate.noticeSentOn ?? today, { days: ALUMNI_NOTICE_DAYS }));
}

/** Whether the notice is due: within 14 days of the access end, or past it. */
export function alumniNoticeDue(candidate: Pick<AlumniCandidate, 'accessEnd' | 'noticeSentOn'>, today: string): boolean {
  return !candidate.noticeSentOn && today >= shiftDay(candidate.accessEnd, { days: 1 - ALUMNI_NOTICE_DAYS });
}

export type AlumniSweepResult = {
  configured: boolean;
  noticesDue: number;
  noticesSent: number;
  noticesFailed: number;
  movesDue: number;
  moved: number;
  moveFailed: number;
};

export async function sweepBootcampAlumni(db: SupabaseClient, { dryRun = false } = {}): Promise<AlumniSweepResult> {
  const result: AlumniSweepResult = { configured: false, noticesDue: 0, noticesSent: 0, noticesFailed: 0, movesDue: 0, moved: 0, moveFailed: 0 };

  const { data: config, error: configError } = await db.from('payment_config').select('alumni_cohort_id').eq('id', 'default').maybeSingle();
  if (configError) throw configError;
  const alumniCohortId: string | null = config?.alumni_cohort_id ?? null;
  if (!alumniCohortId) return result;
  result.configured = true;

  const [enrollments, settings, cohorts] = await Promise.all([
    fetchAllRows<any>((from, to) => db
      .from('bootcamp_enrollments')
      .select('id, student_id, cohort_id, access_status, payment_plan, bootcamp_ends_at, alumni_notice_sent_at, students ( full_name, email, role, cohort_id, original_cohort_id, payment_exempt )', { count: 'exact' })
      .not('student_id', 'is', null)
      .is('released_at', null)
      .neq('cohort_id', alumniCohortId)
      .order('id').range(from, to)),
    fetchAllRows<any>((from, to) => db
      .from('cohort_payment_settings').select('cohort_id, post_bootcamp_access_months', { count: 'exact' })
      .order('cohort_id').range(from, to)),
    fetchAllRows<any>((from, to) => db
      .from('cohorts').select('id, name, end_date', { count: 'exact' }).eq('cohort_kind', 'bootcamp')
      .order('id').range(from, to)),
  ]);
  const monthsByCohort = new Map<string, number>(settings.map(s => [s.cohort_id, s.post_bootcamp_access_months ?? DEFAULT_ACCESS_MONTHS]));
  const cohortById = new Map<string, any>(cohorts.map(c => [c.id, c]));

  const today = new Date().toISOString().slice(0, 10);
  const notices: (AlumniCandidate & { name: string; email: string; cohortName: string })[] = [];
  const moves: AlumniCandidate[] = [];

  for (const e of enrollments) {
    const student = e.students;
    if (!student || student.role !== 'student') continue;
    // Still in this bootcamp's cohort, and not parked in the outstanding cohort.
    if (student.cohort_id !== e.cohort_id || student.original_cohort_id) continue;
    const settled = ['completed', 'waived'].includes(e.access_status) || student.payment_exempt;
    if (!settled) continue;
    const cohort = cohortById.get(e.cohort_id);
    const ends: string | null = e.bootcamp_ends_at ?? cohort?.end_date ?? null;
    if (!ends) continue;

    const candidate: AlumniCandidate = {
      enrollmentId: e.id,
      studentId:    e.student_id,
      cohortId:     e.cohort_id,
      accessEnd:    shiftDay(ends, { months: monthsByCohort.get(e.cohort_id) ?? DEFAULT_ACCESS_MONTHS }),
      noticeSentOn: e.alumni_notice_sent_at ? String(e.alumni_notice_sent_at).slice(0, 10) : null,
    };
    if (alumniNoticeDue(candidate, today)) {
      const email = String(student.email ?? '').trim().toLowerCase();
      if (email) notices.push({ ...candidate, name: student.full_name || 'there', email, cohortName: cohort?.name ?? 'bootcamp' });
    } else if (candidate.noticeSentOn && today >= alumniMoveDay(candidate, today)) {
      moves.push(candidate);
    }
  }
  result.noticesDue = notices.length;
  result.movesDue = moves.length;
  if (dryRun) return result;

  // -- Moves --- guarded on the cohort the learner is leaving, so a learner moved or released by
  // someone else since the read above is left where they are.
  for (const m of moves) {
    const { error } = await db.from('students')
      .update({ cohort_id: alumniCohortId })
      .eq('id', m.studentId).eq('cohort_id', m.cohortId).is('original_cohort_id', null);
    if (error) { result.moveFailed++; console.error('[bootcamp-alumni] move failed', m.studentId, error.message); }
    else result.moved++;
  }

  // -- Notices --- no notice, no move: without a mail provider nobody is stamped, so nobody moves.
  if (!notices.length) return result;
  if (!process.env.RESEND_API_KEY) {
    console.warn(`[bootcamp-alumni] RESEND_API_KEY missing -- ${notices.length} notice(s) not sent, so no one is scheduled to move`);
    return result;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const t = await getTenantSettings();
  const from = process.env.RESEND_FROM_EMAIL || `${t.senderName} <${t.supportEmail}>`;
  const branding = { logoUrl: t.logoUrl, emailBannerUrl: t.emailBannerUrl, teamName: t.teamName, appName: t.appName, brandColor: t.brandColor, appUrl: t.appUrl };
  const dashboardUrl = `${(t.appUrl || process.env.APP_URL || '').replace(/\/$/, '')}/student#payments`;

  for (const n of notices) {
    // The stamp is the claim: only the run that sets it sends, and a failed send clears it so
    // tomorrow's run tries again (and the move waits 14 days from the notice that did go out).
    const { data: claimed, error: claimError } = await db.from('bootcamp_enrollments')
      .update({ alumni_notice_sent_at: new Date().toISOString() })
      .eq('id', n.enrollmentId).is('alumni_notice_sent_at', null)
      .select('id');
    if (claimError) { result.noticesFailed++; console.error('[bootcamp-alumni] claim failed', n.enrollmentId, claimError.message); continue; }
    if (!claimed?.length) continue;

    const accessEndDate = new Date(`${alumniMoveDay(n, today)}T00:00:00Z`)
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    try {
      const fallbackHtml = bootcampAccessEndingEmail({ name: n.name, cohortName: n.cohortName, accessEndDate, dashboardUrl, branding });
      const rendered = await applyEmailTemplate({
        key: 'bootcamp_access_ending',
        fallbackSubject: 'Your bootcamp access is ending',
        fallbackHtml,
        variables: { student_name: n.name, cohort_name: n.cohortName, access_end_date: accessEndDate },
        branding,
      });
      const { error } = await resend.emails.send(
        { from, to: n.email, subject: rendered.subject, html: rendered.html },
        { idempotencyKey: `bootcamp-alumni-notice/${n.enrollmentId}` },
      );
      if (error) throw new Error(error.message);
      result.noticesSent++;
    } catch (err: any) {
      result.noticesFailed++;
      console.error('[bootcamp-alumni] notice failed', n.enrollmentId, err?.message ?? err);
      await db.from('bootcamp_enrollments').update({ alumni_notice_sent_at: null }).eq('id', n.enrollmentId);
    }
  }
  return result;
}
