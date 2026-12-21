import { NextRequest, NextResponse, after } from 'next/server';
import { requireUser, isAuthError } from '@/lib/api-auth';
import { computeAccess } from '@/lib/enrollment-access';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { paymentConfirmationAcknowledgedEmail, adminPaymentConfirmationEmail } from '@/lib/email-templates';
import { applyEmailTemplate } from '@/lib/email-template-service';
import { adminAlertCc } from '@/lib/admin-alerts';

const resend = new Resend(process.env.RESEND_API_KEY);

export const dynamic = 'force-dynamic';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) throw new Error('Supabase service role key not configured');
  return createClient(url, key);
}

async function getSessionStudent(req: NextRequest): Promise<{ id: string; email: string } | null> {
  const auth = await requireUser(req);
  if (isAuthError(auth) || !auth.user.email) return null;
  return { id: auth.user.id, email: auth.user.email.trim().toLowerCase() };
}

// GET -- return enrollment, installments, payments, confirmations, payment options
export async function GET(req: NextRequest) {
  const caller = await getSessionStudent(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = adminClient();

  // Allow admins/instructors to view any student's payments via ?studentId=
  const requestedId = req.nextUrl.searchParams.get('studentId');
  let targetStudentId = caller.id;

  if (requestedId && requestedId !== caller.id) {
    const { data: callerRecord } = await db
      .from('students')
      .select('role')
      .eq('id', caller.id)
      .maybeSingle();
    if (!callerRecord || !['admin', 'instructor'].includes(callerRecord.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    targetStudentId = requestedId;
  }

  try {
    const [enrollRes, optionsRes] = await Promise.all([
      db
        .from('bootcamp_enrollments')
        .select(`
          id, cohort_id, total_fee, currency, payment_plan,
          deposit_required, paid_total, access_status, access_until,
          bootcamp_starts_at, bootcamp_ends_at,
          cohort:cohorts ( name ),
          payment_installments ( id, due_date, amount_due, amount_paid, status )
        `)
        .eq('student_id', targetStudentId)
        // A released enrollment (migration 171) is history, not the student's current one.
        .is('released_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('payment_options')
        .select('id, label, type, instructions, bank_name, account_name, account_number, branch, country, mobile_money_number, network, payment_link, platform, logo_url, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
    ]);

    if (!enrollRes.data) {
      return NextResponse.json({
        enrollment: null,
        installments: [],
        payments: [],
        confirmations: [],
        paymentOptions: optionsRes.data ?? [],
      });
    }

    const enrollment = enrollRes.data;
    const enrollmentId = enrollment.id;

    // The live access state, worked out the way the dashboard banners and the nightly sweep do,
    // rather than the stored status, which only changes when something writes it.
    const [paymentsRes, confirmationsRes, settingsRes, studentRes] = await Promise.all([
      db
        .from('payments')
        .select('id, amount, paid_at, method, reference, notes, created_at')
        .eq('enrollment_id', enrollmentId)
        .order('paid_at', { ascending: false }),
      db
        .from('student_payment_confirmations')
        .select('id, amount, paid_at, method, reference, notes, receipt_url, status, admin_notes, created_at')
        .eq('enrollment_id', enrollmentId)
        .order('created_at', { ascending: false }),
      db.from('cohort_payment_settings').select('post_bootcamp_access_months, grace_period_days').eq('cohort_id', enrollment.cohort_id).maybeSingle(),
      db.from('students').select('payment_exempt, original_cohort_id').eq('id', targetStudentId).maybeSingle(),
    ]);

    const installments = (enrollment.payment_installments ?? [])
      .slice()
      .sort((a: any, b: any) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
    const live = computeAccess({
      payment_plan:                enrollment.payment_plan as any,
      total_fee:                   Number(enrollment.total_fee),
      deposit_required:            Number(enrollment.deposit_required),
      paid_total:                  Number(enrollment.paid_total),
      bootcamp_ends_at:            enrollment.bootcamp_ends_at ? new Date(enrollment.bootcamp_ends_at) : null,
      post_bootcamp_access_months: settingsRes.data?.post_bootcamp_access_months ?? 3,
      grace_period_days:           settingsRes.data?.grace_period_days ?? null,
      installments:                installments.map((i: any) => ({ due_date: new Date(i.due_date), status: i.status })),
    });
    // An older row can still hold 'expired', which computeAccess no longer produces; keep it.
    const accessStatus = enrollment.access_status === 'expired' ? 'expired' : live.access_status;
    const exempt = !!studentRes.data?.payment_exempt;

    return NextResponse.json({
      enrollment: {
        id:              enrollment.id,
        cohort_id:       enrollment.cohort_id,
        total_fee:       Number(enrollment.total_fee),
        // No currency stored: the page shows bare amounts rather than guessing one.
        currency:        enrollment.currency ?? null,
        cohort_name:     (enrollment as any).cohort?.name ?? null,
        payment_plan:    enrollment.payment_plan,
        deposit_required: Number(enrollment.deposit_required),
        paid_total:      Number(enrollment.paid_total),
        balance:         Math.max(0, Number(enrollment.total_fee) - Number(enrollment.paid_total)),
        access_status:   accessStatus,
        access_until:    accessStatus === 'expired' ? enrollment.access_until : live.access_until ? live.access_until.toISOString().slice(0, 10) : null,
        grace_active:    live.grace_active,
        // Course access is paused (the same rule as the dashboard's outstanding banner).
        restricted:      !!studentRes.data?.original_cohort_id || (!exempt && ['pending_deposit', 'overdue', 'expired'].includes(accessStatus)),
        bootcamp_starts_at: enrollment.bootcamp_starts_at,
        bootcamp_ends_at:   enrollment.bootcamp_ends_at,
      },
      installments,
      payments:          paymentsRes.data ?? [],
      confirmations:     confirmationsRes.data ?? [],
      paymentOptions:    optionsRes.data ?? [],
    });
  } catch (err: any) {
    console.error('[student-payments/GET]', err);
    return NextResponse.json({ error: err.message ?? 'Failed to load payment data' }, { status: 500 });
  }
}

// POST -- submit payment confirmation
export async function POST(req: NextRequest) {
  const student = await getSessionStudent(req);
  if (!student) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { enrollmentId, amount, paidAt, method, reference, notes, receiptUrl } = body;

  if (!enrollmentId || !amount || !paidAt) {
    return NextResponse.json({ error: 'enrollmentId, amount, and paidAt are required' }, { status: 400 });
  }
  if (Number(amount) <= 0) {
    return NextResponse.json({ error: 'amount must be greater than 0' }, { status: 400 });
  }
  if (receiptUrl != null && receiptUrl !== '') {
    try {
      const parsed = new URL(receiptUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return NextResponse.json({ error: 'receiptUrl must be an https:// or http:// URL' }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: 'receiptUrl is not a valid URL' }, { status: 400 });
    }
  }

  const db = adminClient();

  try {
    // Verify enrollment belongs to this student
    const { data: enrollment } = await db
      .from('bootcamp_enrollments')
      .select('id, cohort_id')
      .eq('id', enrollmentId)
      .eq('student_id', student.id)
      .is('released_at', null) // a released enrollment takes no further payments
      .maybeSingle();

    if (!enrollment) {
      return NextResponse.json({ error: 'Enrollment not found' }, { status: 404 });
    }

    // The same payment sent again (the connection dropped after it saved, or the student was not
    // sure it went through) must not become a second confirmation: approving both would count the
    // payment twice. An exact repeat of one still waiting for review is acknowledged, not saved.
    const ref = typeof reference === 'string' && reference.trim() ? reference.trim() : null;
    const repeatQuery = db
      .from('student_payment_confirmations')
      .select('id')
      .eq('enrollment_id', enrollmentId)
      .eq('student_id', student.id)
      .eq('status', 'pending')
      .eq('amount', Math.round(Number(amount) * 100) / 100)
      .eq('paid_at', paidAt);
    const { data: repeat, error: repeatErr } = await (ref ? repeatQuery.eq('reference', ref) : repeatQuery.is('reference', null))
      .limit(1).maybeSingle();
    if (repeatErr) throw repeatErr;
    if (repeat) return NextResponse.json({ ok: true, alreadySent: true });

    const { error: insertErr } = await db
      .from('student_payment_confirmations')
      .insert({
        enrollment_id: enrollmentId,
        student_id:    student.id,
        cohort_id:     enrollment.cohort_id,
        amount:        Number(amount),
        paid_at:       paidAt,
        method:        method ?? null,
        reference:     ref,
        notes:         notes ?? null,
        receipt_url:   receiptUrl ?? null,
        status:        'pending',
      });

    if (insertErr) throw insertErr;

    // Acknowledge the student and notify the admin. after() runs once the response is
    // sent and is not cut off by the serverless freeze that drops a bare fire-and-forget
    // promise (which is why the admin notice stopped arriving).
    if (process.env.RESEND_API_KEY) {
      after(async () => {
        try {
          const [{ data: studentRow }, { data: enroll }, t] = await Promise.all([
            db.from('students').select('full_name').eq('id', student.id).maybeSingle(),
            db.from('bootcamp_enrollments').select('currency').eq('id', enrollmentId).maybeSingle(),
            getTenantSettings(),
          ]);
          const FROM        = process.env.RESEND_FROM_EMAIL || `${t.senderName} <${t.supportEmail}>`;
          const dashboardUrl = `${(t.appUrl || process.env.APP_URL || '').replace(/\/$/, '')}/student#payments`;
          const branding    = { logoUrl: t.logoUrl, emailBannerUrl: t.emailBannerUrl, teamName: t.teamName, appName: t.appName, brandColor: t.brandColor, appUrl: t.appUrl };
          const studentName = studentRow?.full_name || 'there';
          const currency    = enroll?.currency ?? 'GHS';
          const adminUrl    = `${t.appUrl || process.env.APP_URL || ''}/dashboard#payments`;

          const fallbackSubject = 'We received your payment confirmation';
          const fallbackHtml = paymentConfirmationAcknowledgedEmail({ name: studentName, amount: Number(amount), currency, dashboardUrl, branding });
          const learnerEmail = await applyEmailTemplate({ key: 'payment_confirmation_received', fallbackSubject, fallbackHtml, variables: { student_name: studentName, amount: Number(amount).toFixed(2), currency }, branding });
          const { error: sendErr } = await resend.batch.send([
            { from: FROM, to: student.email, subject: learnerEmail.subject, html: learnerEmail.html },
            {
              from:    FROM,
              to:      t.supportEmail || process.env.RESEND_FROM_EMAIL || FROM,
              cc:      adminAlertCc(),
              subject: `New payment confirmation from ${studentName}`,
              html:    adminPaymentConfirmationEmail({ studentName, studentEmail: student.email, amount: Number(amount), currency, adminUrl, branding }),
            },
          ]);
          if (sendErr) console.error('[student-payments/POST] notification email failed', sendErr);
        } catch (notifyErr) {
          // Notification failures do not roll back the submitted confirmation.
          console.error('[student-payments/POST] notification email failed', notifyErr);
        }
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[student-payments/POST]', err);
    return NextResponse.json({ error: err.message ?? 'Failed to submit confirmation' }, { status: 500 });
  }
}
