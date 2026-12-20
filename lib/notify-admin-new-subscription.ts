import type { SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { adminNewSubscriptionEmail } from '@/lib/email-templates';
import { adminAlertCc } from '@/lib/admin-alerts';

const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Tells the admin that a learner paid for a plan online. Sent from the Paystack webhook, which
 * claims each event once, beside the learner's own activation email. The per-payment Resend key
 * absorbs a retry after a crash between sending and finishing the event.
 */
export async function notifyAdminNewSubscription(db: SupabaseClient, paymentId: string) {
  if (!process.env.RESEND_API_KEY) return;
  const { data: payment, error } = await db.from('subscription_payments')
    .select('id, plan_name, duration_months, amount, currency, is_activating, period_end, students!subscription_payments_student_id_fkey ( email, full_name )')
    .eq('id', paymentId).maybeSingle();
  if (error) throw error;
  if (!payment) return;

  const tenant = await getTenantSettings();
  if (!tenant.supportEmail) return;
  const student = (payment as any).students as { email?: string; full_name?: string } | null;
  const name = student?.full_name || student?.email || 'A learner';
  const isRenewal = payment.is_activating !== true;
  const appUrl = (tenant.appUrl || process.env.APP_URL || '').replace(/\/$/, '');

  const { error: sendError } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL || `${tenant.senderName} <${tenant.supportEmail}>`,
    to: tenant.supportEmail,
    cc: adminAlertCc(),
    subject: `${isRenewal ? 'Subscription renewed' : 'New subscription'}: ${name}, ${payment.plan_name}`,
    html: adminNewSubscriptionEmail({
      studentName: name, studentEmail: student?.email ?? '', planName: payment.plan_name,
      durationMonths: payment.duration_months, amount: Number(payment.amount), currency: payment.currency,
      isRenewal, periodEnd: payment.period_end, adminUrl: `${appUrl}/dashboard#subscriptions`,
      branding: { appName: tenant.appName, appUrl: tenant.appUrl, logoUrl: tenant.logoUrl, emailBannerUrl: tenant.emailBannerUrl, teamName: tenant.teamName, brandColor: tenant.brandColor },
    }),
  }, { idempotencyKey: `admin-new-subscription/${payment.id}` });
  if (sendError) throw new Error(sendError.message);
}
