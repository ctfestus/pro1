import 'server-only';
import { createHash } from 'crypto';
import { Resend } from 'resend';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { announcementAudience } from '@/lib/books/announce';
import { learnerRecapEmail } from '@/lib/email-templates';
import { applyEmailTemplate, formatEmailDate } from '@/lib/email-template-service';
import { addDays, recapWording, type RecapPeriod } from '@/lib/learner-recap';
import { recapHref } from '@/lib/pending-recap';

/**
 * The year in review email: one email to every admitted, active learner who has a recap for the
 * period, with their course and certificate counts and a button that opens their story.
 */

export interface RecapRecipient { id: string; email: string; name: string; courses: number; certificates: number }

/**
 * Who has a recap: the same records the recap counts (courses passed, virtual experiences, paths,
 * certificates, submitted assignments), so nobody is sent to a recap that would not show.
 */
export async function recapAudience(db: SupabaseClient, period: RecapPeriod): Promise<RecapRecipient[]> {
  const from = `${period.from}T00:00:00Z`;
  const to = `${addDays(period.to, 1)}T00:00:00Z`;
  const all = <T>(table: string, cols: string, at: string, extra: (q: any) => any = q => q) =>
    fetchAllRows<T>((a, b) => extra(db.from(table).select(cols, { count: 'exact' })).gte(at, from).lt(at, to).order(at).range(a, b));
  const [{ recipients }, courses, ves, paths, certs, subs] = await Promise.all([
    announcementAudience(db),
    all<{ student_id: string; course_id: string }>('course_attempts', 'student_id, course_id', 'completed_at', q => q.eq('passed', true)),
    all<{ student_id: string }>('guided_project_attempts', 'student_id', 'completed_at'),
    all<{ student_id: string }>('learning_path_progress', 'student_id', 'completed_at'),
    all<{ student_id: string }>('certificates', 'student_id', 'issued_at', q => q.eq('revoked', false)),
    all<{ student_id: string; participants: string[] | null }>('assignment_submissions', 'student_id, participants', 'submitted_at', q => q.in('status', ['submitted', 'graded'])),
  ]);

  const courseSets = new Map<string, Set<string>>();
  for (const c of courses) {
    if (!courseSets.has(c.student_id)) courseSets.set(c.student_id, new Set());
    courseSets.get(c.student_id)!.add(c.course_id);
  }
  const certCount = new Map<string, number>();
  for (const c of certs) certCount.set(c.student_id, (certCount.get(c.student_id) ?? 0) + 1);
  const active = new Set<string>([
    ...courseSets.keys(), ...certCount.keys(), ...ves.map(v => v.student_id), ...paths.map(p => p.student_id),
    ...subs.flatMap(s => [s.student_id, ...(s.participants ?? [])]),
  ]);
  return recipients.filter(r => active.has(r.id))
    .map(r => ({ ...r, courses: courseSets.get(r.id)?.size ?? 0, certificates: certCount.get(r.id) ?? 0 }));
}

/**
 * Sends the email to each recipient, 100 to a batch. Each batch's idempotency key is a hash of the
 * period and exactly who is in it, so a repeat of the same send inside the provider's 24 hours
 * does not deliver twice. Returns how many were accepted.
 */
export async function sendRecapEmails(recipients: RecapRecipient[], period: RecapPeriod, showUntil: string): Promise<number> {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured.');
  const resend = new Resend(process.env.RESEND_API_KEY);
  const tenant = await getTenantSettings();
  const appUrl = (tenant.appUrl || process.env.APP_URL || '').replace(/\/$/, '');
  if (!appUrl) throw new Error('Platform App URL is not configured.');
  const branding = {
    appName: tenant.appName, appUrl: tenant.appUrl, logoUrl: tenant.logoUrl,
    emailBannerUrl: tenant.emailBannerUrl, teamName: tenant.teamName, brandColor: tenant.brandColor,
  };
  const fromAddress = process.env.RESEND_FROM_EMAIL || `${tenant.senderName} <${tenant.supportEmail}>`;
  const availableUntil = formatEmailDate(showUntil);

  let sent = 0;
  for (let i = 0; i < recipients.length; i += 100) {
    const batch = recipients.slice(i, i + 100);
    const emails = await Promise.all(batch.map(async r => {
      const first = r.name.split(/\s+/)[0] || 'there';
      const w = recapWording(period, first);
      const rendered = await applyEmailTemplate({
        key: 'learner_recap',
        fallbackSubject: `${first}, your ${w.short.charAt(0).toLowerCase()}${w.short.slice(1)} is ready`,
        fallbackHtml: learnerRecapEmail({
          name: first, label: w.label, heading: w.heading, courseCount: r.courses, certificateCount: r.certificates,
          availableUntil, recapUrl: recapHref(appUrl), branding,
        }),
        variables: {
          student_name: r.name || first, recap_title: w.short, course_count: r.courses,
          certificate_count: r.certificates, available_until: availableUntil, app_name: tenant.appName,
        },
        branding,
      });
      return { from: fromAddress, to: r.email, subject: rendered.subject, html: rendered.html };
    }));
    const key = createHash('sha256').update(`learner-recap|${period.from}|${period.to}|${batch.map(r => r.email).join(',')}`).digest('hex');
    const { data, error } = await resend.batch.send(emails, { idempotencyKey: key, batchValidation: 'permissive' });
    if (error) throw new Error(error.message);
    sent += data?.data?.length ?? 0;
  }
  return sent;
}
