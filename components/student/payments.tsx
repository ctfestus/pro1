'use client';

// My plan for a bootcamp or cohort learner who pays in installments. Laid out like the
// subscriber's My plan (components/student/subscription-payments.tsx): one header card that says
// where the learner stands and what is due, the payment steps when they choose to pay, then the
// schedule and the history side by side. Payment accounts appear only while paying.

import { useState, useEffect, useCallback } from 'react';
import { ArrowClockwise, ArrowRight, Bank, CreditCard, HourglassMedium, LockSimple, Receipt, WarningCircle, X } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { LIGHT_C } from '@/lib/theme';
import { DateField } from '@/components/DatePicker';
import {
  CARD, EmptyCard, FIELD, LABEL, Notice, PaymentOptionPicker, PrimaryButton, StatusHeader, TwoSteps, Badge,
  fieldStyle, historyTone, planTokens, toneColors, type PlanTokens, type Tone,
} from '@/components/student/plan-ui';

type Colors = typeof LIGHT_C;

/** The page's money: the enrollment's currency when it has one, a bare number when not. */
function moneyIn(currency: string | null) {
  return (n: number) => `${currency ? `${currency} ` : ''}${Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
}
const day = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '--';

const INSTALLMENT: Record<string, { label: string; tone: Tone }> = {
  paid: { label: 'Paid', tone: 'ok' }, partial: { label: 'Part paid', tone: 'wait' }, unpaid: { label: 'Due', tone: 'grey' },
  overdue: { label: 'Overdue', tone: 'bad' }, waived: { label: 'Waived', tone: 'grey' },
};

export function PaymentsSection({ userId, C, readOnly = false }: { userId: string; C: Colors; readOnly?: boolean }) {
  const t = planTokens(C);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [enrollment, setEnrollment]     = useState<any>(null);
  const [installments, setInstallments] = useState<any[]>([]);
  const [payments, setPayments]         = useState<any[]>([]);
  const [confirmations, setConf]        = useState<any[]>([]);
  const [options, setOptions]           = useState<any[]>([]);
  const [paying, setPaying]             = useState(false);
  const [selectedOption, setSelectedOption] = useState('');

  const [amount, setAmount]     = useState('');
  const [paidAt, setPaidAt]     = useState(new Date().toISOString().slice(0, 10));
  const [reference, setRef]     = useState('');
  const [methodText, setMethodText] = useState('');
  const [notes, setNotes]       = useState('');
  const [receiptUrl, setReceipt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // The server found this exact payment already waiting for review and did not save it again.
  const [alreadySent, setAlreadySent] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const getToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? '';
  };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const token = await getToken();
      const res = await fetch(`/api/student-payments?studentId=${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(r => r.json());
      if (res.error) { setError(res.error); return; }
      setEnrollment(res.enrollment ?? null);
      setInstallments(res.installments ?? []);
      setPayments(res.payments ?? []);
      setConf(res.confirmations ?? []);
      setOptions(res.paymentOptions ?? []);
    } catch (e: any) {
      setError(e.message ?? 'Unable to load your payments');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const option = options.find(row => row.id === selectedOption) ?? options[0];

  const handleSubmit = async () => {
    setSubmitError(''); setAlreadySent(false);
    if (!amount || Number(amount) <= 0) { setSubmitError('Enter the amount you paid.'); return; }
    if (!paidAt) { setSubmitError('Enter the date you paid.'); return; }
    if (!enrollment?.id) { setSubmitError('No enrollment found.'); return; }
    setSubmitting(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/student-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          enrollmentId: enrollment.id,
          amount: Number(amount),
          paidAt,
          method: option?.label || methodText.trim() || undefined,
          reference: reference || undefined,
          notes: notes || undefined,
          receiptUrl: receiptUrl || undefined,
        }),
      }).then(r => r.json());
      if (res.error) { setSubmitError(res.error); return; }
      setAlreadySent(!!res.alreadySent);
      setAmount(''); setRef(''); setNotes(''); setReceipt('');
      setPaying(false);
      await load();
    } catch (e: any) {
      // A TypeError from fetch means the connection dropped before a response came back. The
      // confirmation may still have been saved, so reload the history and say to check it.
      if (e instanceof TypeError) {
        setSubmitError('Connection lost. Check your payment history before submitting again, in case your details were received.');
        load().catch(() => {});
      } else {
        setSubmitError(e.message ?? 'Unable to submit your payment details.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <InstallmentsSkeleton C={C} t={t}/>;
  if (error) return <EmptyCard C={C} t={t} icon={WarningCircle} title="Unable to load your payments" body="Check your connection and try again." action={{ label: 'Try again', onClick: load, icon: ArrowClockwise }}/>;
  if (!enrollment) {
    return <EmptyCard C={C} t={t} icon={CreditCard} title="No payment information yet" body="Your programme fee and payment details will appear here once your enrollment is confirmed."/>;
  }

  const fmt = moneyIn(enrollment.currency ?? null);
  const total = Number(enrollment.total_fee ?? 0);
  const paid = Number(enrollment.paid_total ?? 0);
  const paidPct = total ? Math.min(100, (paid / total) * 100) : 0;
  const nextIndex = installments.findIndex((i: any) => i.status === 'unpaid' || i.status === 'partial');
  const nextDue = nextIndex >= 0 ? installments[nextIndex] : null;
  const nextAmount = nextDue ? Math.max(0, Number(nextDue.amount_due) - Number(nextDue.amount_paid ?? 0)) : 0;
  const pendingReview = confirmations.filter((c: any) => c.status === 'pending');
  const latest = [...confirmations].sort((a, b) => +new Date(b.created_at ?? b.paid_at) - +new Date(a.created_at ?? a.paid_at))[0];
  // The latest answer was a no and nothing newer is waiting: the learner resubmits.
  const rejected = !pendingReview.length && latest?.status === 'rejected' ? latest : null;
  const balance = Number(enrollment.balance ?? 0);
  const accessUntil = enrollment.access_until ? day(enrollment.access_until) : null;
  const st = enrollment.access_status as string | undefined;
  const nothingToPay = st === 'waived' || st === 'completed' || balance <= 0;
  const deposit = Math.max(0, Number(enrollment.deposit_required ?? 0) - paid);
  const paidCount = installments.filter((i: any) => i.status === 'paid').length;
  // Due dates are calendar days: one is late only after its day has passed, in the learner's time zone.
  const today = new Date().toLocaleDateString('en-CA');
  const wasDue = Boolean(nextDue && String(nextDue.due_date).slice(0, 10) < today);
  const nextName = nextIndex >= 0 ? `Installment ${nextIndex + 1}` : 'A payment';

  // Where the learner stands, in words for each state of the enrollment.
  const hero: { badge: { tone: Tone; label: string }; body: string; stat: { label: string; value: string; sub: string; tone?: Tone } } =
    st === 'waived' ? {
      badge: { tone: 'grey', label: 'Fee waived' }, body: 'Your programme fee has been waived. No payment is required.',
      stat: { label: 'Access', value: accessUntil ? `Until ${accessUntil}` : 'Full access', sub: 'No payment required' },
    }
    : st === 'completed' || (balance <= 0 && st !== 'expired') ? {
      badge: { tone: 'ok', label: 'Paid in full' }, body: `Your programme fee of ${fmt(paid)} is fully paid.`,
      stat: { label: 'Access', value: accessUntil ? `Until ${accessUntil}` : 'Full access', sub: 'Fully paid' },
    }
    : st === 'expired' ? {
      badge: { tone: 'grey', label: 'Access ended' },
      body: `Your post-programme access ${accessUntil ? `ended on ${accessUntil}` : 'has ended'}. Contact your instructor to restore access.`,
      stat: balance > 0 ? { label: 'Balance', value: fmt(balance), sub: 'Still to pay' } : { label: 'Access', value: 'Ended', sub: 'Contact your instructor' },
    }
    : st === 'pending_deposit' ? {
      badge: { tone: 'wait', label: 'Deposit due' },
      body: enrollment.restricted ? 'Pay your deposit to begin the programme. Course access will be activated once it is confirmed.' : `Pay your deposit of ${fmt(deposit || nextAmount)} to begin the programme.`,
      stat: { label: 'Deposit', value: fmt(deposit || nextAmount), sub: nextDue ? `${wasDue ? 'Was due' : 'Due'} ${day(nextDue.due_date)}` : 'Due now' },
    }
    : enrollment.restricted ? {
      badge: { tone: 'bad', label: 'Access paused' },
      body: 'Your course access is paused due to an overdue payment. Access will be restored once your payment is confirmed.',
      stat: { label: 'Overdue payment', value: fmt(nextDue ? nextAmount : balance), sub: nextDue ? `Was due ${day(nextDue.due_date)}` : 'Pay your balance', tone: 'bad' },
    }
    : enrollment.grace_active || st === 'overdue' ? {
      badge: { tone: 'wait', label: 'Payment overdue' },
      body: `${nextName} is overdue. ${accessUntil && enrollment.grace_active ? `Pay by ${accessUntil} to keep your course access.` : 'Pay soon to keep your course access.'}`,
      stat: { label: 'Overdue payment', value: fmt(nextDue ? nextAmount : balance), sub: nextDue ? `Was due ${day(nextDue.due_date)}` : 'Pay your balance', tone: 'wait' },
    }
    : {
      badge: { tone: 'ok', label: 'Active' },
      body: pendingReview.length ? `${fmt(balance)} remaining, excluding the payment under review.` : `Your payments are up to date. ${fmt(balance)} remaining.`,
      stat: nextDue ? { label: 'Next payment', value: fmt(nextAmount), sub: `Due ${day(nextDue.due_date)}` } : { label: 'Balance', value: fmt(balance), sub: 'Still to pay' },
    };
  const statTone = hero.stat.tone ? toneColors(t, hero.stat.tone).fg : undefined;
  const barColor = st === 'expired' ? C.muted : nothingToPay ? t.okText : hero.badge.tone === 'bad' ? t.badText : hero.badge.label === 'Payment overdue' ? t.waitText : undefined;
  const canPay = !readOnly && !nothingToPay && st !== 'expired';
  const panelOpen = canPay && (paying || Boolean(rejected));
  const openPay = () => {
    setPaying(true);
    if (!amount) setAmount(String(st === 'pending_deposit' ? (deposit || nextAmount) : nextDue ? nextAmount : balance));
  };
  const payFor = st === 'pending_deposit' ? `Deposit of ${fmt(deposit || nextAmount)} due by ${nextDue ? day(nextDue.due_date) : 'now'}.`
    : nextDue && wasDue ? `${fmt(nextAmount)} overdue on ${nextName.toLowerCase()}.`
    : nextDue ? `${nextName} of ${fmt(nextAmount)} due by ${day(nextDue.due_date)}.` : `${fmt(balance)} remaining.`;

  const history: any[] = [
    ...payments.map((p: any) => ({ id: p.id, amount: Number(p.amount), date: p.paid_at, method: p.method, reference: p.reference, status: 'confirmed' })),
    ...confirmations.filter((c: any) => c.status !== 'approved').map((c: any) => ({
      id: c.id, amount: Number(c.amount), date: c.paid_at, method: c.method, reference: c.reference,
      receipt: c.receipt_url, adminNotes: c.admin_notes, status: c.status,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-6 pb-10">
      {enrollment.restricted && st !== 'pending_deposit' && st !== 'expired' && !nothingToPay && <Notice C={C} t={t} tone="bad" icon={LockSimple} title="Course access paused"
        body={nextDue ? `${nextName} was due on ${day(nextDue.due_date)}. Complete your payment to restore access.` : 'Complete your payment to restore access.'}/>}
      {rejected && <Notice C={C} t={t} tone="bad" icon={WarningCircle} title="Payment could not be confirmed"
        body={`Your payment confirmation of ${fmt(rejected.amount)} submitted on ${day(rejected.created_at ?? rejected.paid_at)} was not approved. Review the details and resubmit.`}
        quote={rejected.admin_notes}/>}
      {alreadySent && <Notice C={C} t={t} tone="wait" icon={HourglassMedium} title="Payment already submitted" body="This payment is already under review. You do not need to submit it again."/>}

      <StatusHeader C={C} t={t} eyebrow="Your programme" title={enrollment.cohort_name || 'Programme fee'} badge={hero.badge} body={hero.body}
        progress={st !== 'waived' && total > 0 ? {
          left: <b style={{ color: C.text }}>{fmt(paid)} of {fmt(total)} paid</b>,
          right: installments.length > 0 ? `${paidCount} of ${installments.length} installments` : '',
          rightColor: C.muted, pct: paidPct, bar: barColor,
        } : null}
        stat={{ label: hero.stat.label, value: hero.stat.value, sub: hero.stat.sub, subColor: statTone, strong: Boolean(statTone),
          children: canPay && !panelOpen ? <div className="mt-4 flex flex-col"><PrimaryButton onClick={openPay}>Make a payment<ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/></PrimaryButton></div> : null }}/>

      {pendingReview.length > 0 && <section className={`${CARD} flex items-center gap-4 p-5 sm:px-7 sm:py-6`} style={{ background: C.card }}>
        <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-full" style={{ background: t.waitBg, color: t.waitText }}><HourglassMedium className="h-6 w-6" aria-hidden="true"/></span>
        <div className="min-w-0">
          <p className="text-lg font-black" style={{ color: C.text }}>Payment under review</p>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
            Your payment confirmation of {fmt(pendingReview[0].amount)}{pendingReview[0].method ? ` via ${pendingReview[0].method}` : ''} on {day(pendingReview[0].paid_at)} is under review. Your balance will update once it is confirmed.
          </p>
        </div>
      </section>}

      {panelOpen && <section className={`${CARD} p-5 sm:p-7`} style={{ background: C.card }}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[22px] font-black" style={{ color: C.text }}>{rejected ? 'Resubmit your payment details' : 'Make a payment'}</h2>
            <p className="mt-1 text-sm" style={{ color: C.muted }}>{payFor}</p>
          </div>
          {!rejected && <button type="button" aria-label="Close" onClick={() => setPaying(false)} className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full transition-opacity hover:opacity-75" style={{ background: t.tint, color: C.text }}><X className="h-[18px] w-[18px]" aria-hidden="true"/></button>}
        </div>
        <TwoSteps C={C} t={t} firstDone={Boolean(rejected)}
          first={{
            title: rejected ? 'Confirm the account you paid' : 'Select a payment account',
            children: options.length
              ? <PaymentOptionPicker options={options} selectedId={option?.id ?? ''} onSelect={setSelectedOption} C={C} t={t}/>
              : <div className="mt-3.5 flex items-center gap-3.5 rounded-[14px] px-5 py-5" style={{ background: t.tint }}>
                <Bank className="h-6 w-6 flex-shrink-0" style={{ color: C.muted }} aria-hidden="true"/>
                <div><p className="text-[15px] font-bold" style={{ color: C.text }}>Payment accounts are not available</p><p className="mt-0.5 text-sm" style={{ color: C.muted }}>Contact your instructor for payment details.</p></div>
              </div>,
          }}
          second={{
            title: rejected ? 'Resubmit your payment details' : 'Submit your payment details',
            sub: 'Your balance will update once your payment is confirmed.',
            children: <>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                {!options.length && <label className={`${LABEL} sm:col-span-2`} style={{ color: C.muted }}>Payment method
                  <input value={methodText} onChange={e => setMethodText(e.target.value)} placeholder="For example, MTN Mobile Money" className={FIELD} style={fieldStyle(C, t)}/>
                </label>}
                <label className={LABEL} style={{ color: C.muted }}>Amount
                  <input type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder={nextDue ? String(nextAmount) : '0'} className={FIELD} style={fieldStyle(C, t)}/>
                </label>
                <div className={LABEL} style={{ color: C.muted }}>Date paid
                  <DateField className="mt-1.5" label="Date paid" value={paidAt} onChange={setPaidAt} clearable={false} C={C}/>
                </div>
                <label className={LABEL} style={{ color: C.muted }}>Transaction reference
                  <input value={reference} onChange={e => setRef(e.target.value)} placeholder="From your receipt or SMS" className={FIELD} style={fieldStyle(C, t)}/>
                </label>
                <label className={LABEL} style={{ color: C.muted }}>Receipt link <span className="font-normal">(optional)</span>
                  <input type="url" value={receiptUrl} onChange={e => setReceipt(e.target.value)} placeholder="https://" className={FIELD} style={fieldStyle(C, t)}/>
                </label>
                <label className={`${LABEL} sm:col-span-2`} style={{ color: C.muted }}>Note <span className="font-normal">(optional)</span>
                  <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional information" className={FIELD} style={fieldStyle(C, t)}/>
                </label>
              </div>
              {submitError && <p role="alert" className="mt-4 rounded-xl px-4 py-3 text-sm" style={{ background: t.badBg, color: t.badText }}>{submitError}</p>}
              <div className="mt-5"><PrimaryButton size="lg" busy={submitting} onClick={handleSubmit}>{rejected ? 'Resubmit' : 'Submit for review'}</PrimaryButton></div>
            </>,
          }}/>
      </section>}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={`${CARD} px-5 py-6 sm:px-7`} style={{ background: C.card }}>
          <h2 className="text-lg font-black" style={{ color: C.text }}>Payment schedule</h2>
          <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>{st === 'waived' ? 'No payment schedule. Your fee has been waived.' : installments.length ? 'Due dates and status for each installment.' : 'Your fee is paid in one amount.'}</p>
          {installments.length > 0 && <ol className="mt-5">
            {installments.map((i: any, idx: number) => {
              const late = i.status === 'unpaid' && String(i.due_date).slice(0, 10) < today;
              const s = INSTALLMENT[late ? 'overdue' : i.status] ?? { label: String(i.status).replaceAll('_', ' '), tone: 'grey' as Tone };
              const { fg } = toneColors(t, s.tone);
              const last = idx === installments.length - 1;
              return <li key={i.id} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-3.5">
                <div className="flex flex-col items-center">
                  <span className="mt-[3px] h-3.5 w-3.5 flex-shrink-0 rounded-full border-[3px]" style={{ borderColor: fg, background: i.status === 'paid' ? fg : C.card }}/>
                  {!last && <span aria-hidden="true" className="my-1.5 min-h-[18px] w-0 flex-1 border-l-2 border-dashed" style={{ borderColor: t.dash }}/>}
                </div>
                <div className={`flex flex-wrap items-start justify-between gap-2 ${last ? '' : 'pb-[18px]'}`}>
                  <div>
                    <p className="text-[15px] font-bold" style={{ color: C.text }}>Installment {idx + 1}, {fmt(i.amount_due)}</p>
                    <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>Due {day(i.due_date)}{Number(i.amount_paid) > 0 && i.status !== 'paid' ? `, ${fmt(i.amount_paid)} paid` : ''}</p>
                  </div>
                  <Badge tone={s.tone} t={t}>{s.label}</Badge>
                </div>
              </li>;
            })}
          </ol>}
        </section>

        <section className={`${CARD} px-5 py-6 sm:px-7`} style={{ background: C.card }}>
          <h2 className="text-lg font-black" style={{ color: C.text }}>Payment history</h2>
          <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>All payments and submitted confirmations.</p>
          {history.length === 0
            ? <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Receipt className="h-7 w-7" style={{ color: C.faint }} aria-hidden="true"/>
              <p className="text-sm font-bold" style={{ color: C.text }}>No payments yet</p>
              <p className="text-[13px]" style={{ color: C.muted }}>Payments you make and submit will appear here.</p>
            </div>
            : <ul className="mt-3.5">
              {history.map(row => {
                const s = historyTone(row.status);
                return <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3.5" style={{ borderTop: `1px solid ${C.divider}` }}>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold" style={{ color: C.text }}>{fmt(row.amount)}</p>
                    <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>{[day(row.date), row.method, row.reference && `Ref ${row.reference}`].filter(Boolean).join(', ')}</p>
                    {row.status === 'rejected' && row.adminNotes && <p className="mt-1 text-[13px]" style={{ color: t.badText }}>{row.adminNotes}</p>}
                    {row.receipt && <a href={row.receipt} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] font-bold underline" style={{ color: C.text }}>Receipt</a>}
                  </div>
                  <Badge tone={s.tone} t={t}>{s.label}</Badge>
                </li>;
              })}
            </ul>}
        </section>
      </div>
    </div>
  );
}

/** The loading state, shaped like the page it becomes. */
function InstallmentsSkeleton({ C, t }: { C: Colors; t: PlanTokens }) {
  const bar = (w: string, h: number, bg = t.sk) => <div className="rounded-md" style={{ width: w, height: h, background: bg }}/>;
  return <div aria-busy="true" aria-label="Loading your payments" className="space-y-6 motion-safe:animate-pulse">
    <div className={`${CARD} flex flex-col gap-6 p-7 lg:flex-row lg:items-center`} style={{ background: C.card }}>
      <div className="flex flex-1 flex-col gap-3">{bar('110px', 12)}{bar('300px', 26)}{bar('60%', 14)}<div className="mt-2.5">{bar('70%', 6)}</div></div>
      <div className="h-36 rounded-2xl lg:w-[280px]" style={{ background: t.tint }}/>
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      {[0, 1].map(i => <div key={i} className={`${CARD} flex flex-col gap-4 px-7 py-6`} style={{ background: C.card }}>
        {bar('160px', 18)}{bar('100%', 14, t.tint)}{bar('100%', 14, t.tint)}{bar('100%', 14, t.tint)}
      </div>)}
    </div>
  </div>;
}
