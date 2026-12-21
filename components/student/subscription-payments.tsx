'use client';

// My plan for a subscriber. Three rules shape it:
//  1. An unfinished payment owns the page. While a checkout is paused, a payment is due or under
//     review, or details need resubmitting, the page shows only what finishes it, plus history.
//  2. Show the least that answers "where do I stand and what do I do next". Someone on a plan sees
//     their plan and one button; the lengths and the payment method open in a pop-up.
//  3. Never hide a reason to buy more. A live offer rides on that button and in the pop-up, and a
//     learner on a lower plan sees one small card for the recommended plan.
// Payment methods are chosen at checkout, never shown up front.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise, ArrowRight, Bank, CheckCircle, CreditCard, Eye, HourglassMedium, Info,
  LockSimple, MonitorPlay, ShieldCheck, Storefront, Tag, WarningCircle, X, type Icon,
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { LIGHT_C } from '@/lib/theme';
import { PaymentsSection } from '@/components/student/payments';
import { comparePlanPrice } from '@/lib/plan-price-comparison';
import { promotionHeading } from '@/lib/subscription-discount';
import { purchaseItem } from '@/lib/pending-purchase';
import { offerEndsAt } from '@/lib/pricing-offer';
import { useNow } from '@/lib/use-now';
import { DateField } from '@/components/DatePicker';
import { useTenant } from '@/components/TenantProvider';
import {
  BLUE, CARD, EmptyCard, FIELD, LABEL, Notice, PaymentOptionPicker, PrimaryButton, QuietButton,
  StatusHeader, TwoSteps, Badge, fieldStyle, historyTone, planTokens, radioKeys, type PlanTokens, type Tone,
} from '@/components/student/plan-ui';

type Colors = typeof LIGHT_C;
const PAYSTACK_RETURN_REFERENCE_KEY = 'paystack:return-reference';
/** Days left at which an active plan reads as ending soon. */
const ENDING_SOON_DAYS = 14;
/** How many of a plan's items the card names before "+ N more". */
const PLAN_ITEMS_SHOWN = 4;
const BEST_VALUE_GOLD = '#F5D77A';

function fmtDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '--';
}

function money(currency: string, amount: number | string) {
  return `${currency || 'GHS'} ${Number(amount || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
}

function durationLabel(months: number) {
  if (months === 12) return '1 year';
  return `${months} month${months === 1 ? '' : 's'}`;
}

/** The name of a length on a plan card. */
function lengthName(months: number) {
  return months === 1 ? 'Monthly' : months === 3 ? 'Quarterly' : months === 12 ? 'Yearly' : durationLabel(months);
}

/** The plan length picked on the pricing page, carried here so it is not chosen twice. */
function chosenPriceId(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('priceId') ?? '';
}

function contentTarget() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const contentTable = params.get('contentTable');
  const contentId = params.get('contentId');
  return contentTable && contentId ? { contentTable, contentId } : null;
}

const hasOffer = (price: any) => Boolean(price && price.listAmount && price.listAmount > price.amount);
// One offer on one price. A price can carry offers in turn (a plan promotion, then the alumni
// offer), and each ending needs its own refresh.
const offerKey = (price: any) => `${price.id}:${price.discountEndsAt}`;

function savingText(price: any) {
  return price.discountType === 'percentage' ? `${price.discountValue}% off` : `${money(price.currency, price.discountAmount)} off`;
}

function countdown(end: number, now: number) {
  const left = Math.max(0, end - now);
  return `${Math.floor(left / 86_400_000)}d ${String(Math.floor(left / 3_600_000) % 24).padStart(2, '0')}h ${String(Math.floor(left / 60_000) % 60).padStart(2, '0')}m`;
}

/** The plan's best running offer, for the line under a plan holder's button and the pop-up. */
function planOffer(plan: any, now: number | null) {
  const price = [...(plan?.prices ?? [])].filter(hasOffer).sort((a, b) => b.durationMonths - a.durationMonths)[0];
  if (!price) return null;
  const end = offerEndsAt(price, now);
  return { price, end, text: `${savingText(price)} ${plan.name}${end && now !== null ? `, ends in ${countdown(end, now)}` : ''}` };
}

/** The length a plan opens on: the one picked on the pricing page, else its best value. */
function defaultPrice(plan: any, chosen: string) {
  const prices: any[] = plan?.prices ?? [];
  const picked = prices.find(price => price.id === chosen);
  if (picked) return picked;
  // Lowest price actually paid per month, so a running discount counts; ties go to the longer one.
  return prices.reduce((top: any, price: any) => {
    if (!top) return price;
    const rate = comparePlanPrice(price, prices).perMonth;
    const topRate = comparePlanPrice(top, prices).perMonth;
    return rate < topRate || (rate === topRate && price.durationMonths > top.durationMonths) ? price : top;
  }, null);
}

type Say = { tone: Tone; icon: Icon; title: string; body?: string; retry?: boolean } | null;
type Checkout = { planId: string; priceId?: string; mode: 'buy' | 'extend' | 'renew' | 'reactivate' } | null;

export function StudentPaymentsSection({ userId, C, readOnly = false }: { userId: string; C: Colors; readOnly?: boolean }) {
  const t = planTokens(C);
  const { supportEmail } = useTenant();
  const now = useNow();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [failureEnrollmentModel, setFailureEnrollmentModel] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [selectedOption, setSelectedOption] = useState('');
  const [form, setForm] = useState({ paidAt: new Date().toISOString().slice(0, 10), method: '', reference: '', notes: '', receiptUrl: '' });
  const [busy, setBusy] = useState(false);
  const [paystackBusy, setPaystackBusy] = useState(false);
  const [planBusyId, setPlanBusyId] = useState('');
  const [cartBusy, setCartBusy] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const [say, setSay] = useState<Say>(null);
  const [checkout, setCheckout] = useState<Checkout>(null);
  const returnVerificationStarted = useRef(false);

  // `quiet` refreshes the data in place: no skeleton, so an open checkout keeps its choices.
  // Resolves true once fresh data is on screen.
  const load = useCallback(async (quiet = false): Promise<boolean> => {
    if (!quiet) { setLoading(true); setError(''); setFailureEnrollmentModel(null); }
    let enrollmentModel: string | null = null;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data: student, error: studentError } = await supabase
        .from('students').select('enrollment_model').eq('id', userId).maybeSingle();
      if (studentError) throw studentError;
      enrollmentModel = student?.enrollment_model ?? null;
      const target = contentTarget();
      const targetQuery = target
        ? `&contentTable=${encodeURIComponent(target.contentTable)}&contentId=${encodeURIComponent(target.contentId)}`
        : '';
      const res = await fetch(`/api/student-subscriptions?studentId=${encodeURIComponent(userId)}${targetQuery}`, { headers: { Authorization: `Bearer ${session?.access_token}` } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Unable to load your plan');
      setData(body);
      return true;
    } catch (err: any) {
      if (!quiet) { setFailureEnrollmentModel(enrollmentModel); setError(err.message); }
      return false;
    } finally { if (!quiet) setLoading(false); }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // An offer that ends while the page is open: refresh in place, so every price on screen is the
  // one charged. The ended offers stay listed so an open checkout can say its price has changed.
  const [endedOffers, setEndedOffers] = useState<string[]>([]);
  // Until the refresh lands, the prices on screen may be the expired ones: checkout waits for it.
  const [priceCheck, setPriceCheck] = useState<'idle' | 'checking' | 'failed'>('idle');
  const refreshPrices = useCallback(async () => {
    setPriceCheck('checking');
    setPriceCheck(await load(true) ? 'idle' : 'failed');
  }, [load]);
  useEffect(() => {
    if (now === null) return;
    const ended = (data?.plans ?? []).flatMap((plan: any) => plan.prices ?? []).filter((price: any) =>
      hasOffer(price) && price.discountEndsAt && Date.parse(price.discountEndsAt) <= now && !endedOffers.includes(offerKey(price)));
    if (!ended.length) return;
    setEndedOffers(keys => [...keys, ...ended.map(offerKey)]);
    refreshPrices();
  }, [now, data?.plans, endedOffers, refreshPrices]);

  // Kept in state rather than only in the URL. Stripping the reference on the way out meant a
  // learner whose verification timed out, or whose payment was still settling after four checks,
  // had no way to ask again -- their only route was contacting support about money they had
  // already paid. The reference survives for payment states that are actually settling. An open
  // checkout session is handled by the cart instead, so it is removed from this retry loop.
  const [returnReference, setReturnReference] = useState('');
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnResolved, setReturnResolved] = useState(false);
  // Only a real activation, not a rejection or a review -- this is what earns the moment below.
  const [justPurchased, setJustPurchased] = useState(false);

  const verifyReturn = useCallback(async (reference: string, poll: boolean) => {
    if (!reference) return;
    setReturnBusy(true);
    setSay({ tone: 'info', icon: HourglassMedium, title: 'Confirming your payment', body: 'This usually takes a few seconds.' });
    const inFlight = new Set(['pending', 'processing', 'queued', 'initialized']);
    try {
      const attempts = poll ? 4 : 1;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 10_000));
        const { data: { session } } = await supabase.auth.getSession();
        const response = await fetch('/api/student-subscriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
          body: JSON.stringify({ action: 'verify-paystack-return', reference }),
        });
        const result = await response.json();
        if (response.status === 400 || response.status === 404) {
          window.sessionStorage.removeItem(PAYSTACK_RETURN_REFERENCE_KEY);
          setSay({ tone: 'bad', icon: WarningCircle, title: 'Payment not found', body: 'This payment reference does not match a payment on your account. Choose a plan to start a new payment.' });
          setReturnResolved(true);
          return;
        }
        if (!response.ok) throw new Error(result.error || 'Payment verification is temporarily unavailable');
        if (result.status === 'success') {
          window.sessionStorage.removeItem(PAYSTACK_RETURN_REFERENCE_KEY);
          setSay(null);
          setReturnResolved(true);
          setJustPurchased(true);
          await load();
          return;
        }
        if (result.status === 'needs_review') {
          window.sessionStorage.removeItem(PAYSTACK_RETURN_REFERENCE_KEY);
          setSay({ tone: 'wait', icon: HourglassMedium, title: 'Payment received', body: 'Your payment is being reviewed by the learning team. You do not need to pay again.' });
          setReturnResolved(true);
          await load();
          return;
        }
        if (result.status === 'ongoing') {
          // `ongoing` describes an open checkout session, not money being settled. The cart owns
          // this state and gives the learner Continue and Remove actions.
          window.sessionStorage.removeItem(PAYSTACK_RETURN_REFERENCE_KEY);
          setSay({ tone: 'info', icon: Info, title: 'Checkout not completed', body: 'Your Paystack checkout is still open. Continue below to complete it, or remove it.' });
          setReturnResolved(true);
          await load();
          return;
        }
        if (!inFlight.has(result.status)) {
          window.sessionStorage.removeItem(PAYSTACK_RETURN_REFERENCE_KEY);
          setSay({ tone: 'bad', icon: WarningCircle, title: 'Payment not completed', body: `Paystack reported this payment as ${String(result.status || 'not completed').replaceAll('_', ' ')}.` });
          setReturnResolved(true);
          await load();
          return;
        }
      }
      // Still settling. Bank transfer and mobile money can take a while, so this is not a failure.
      setSay({ tone: 'wait', icon: HourglassMedium, title: 'Payment still processing', body: 'Bank and mobile money payments can take a few minutes. Check the status again shortly. You do not need to pay again.', retry: true });
    } catch (err: any) {
      setSay({ tone: 'bad', icon: WarningCircle, title: 'Unable to confirm your payment', retry: true,
        body: err instanceof TypeError ? 'Check your connection, then check the payment status again.' : err.message });
      // A failed check keeps its retry button but must not hide the plans and every other way to pay.
      setReturnResolved(true);
    } finally {
      setReturnBusy(false);
    }
  }, [load]);

  useEffect(() => {
    if (returnVerificationStarted.current || readOnly) return;
    const returnParams = new URLSearchParams(window.location.search);
    const reference = returnParams.get('paystack_reference')
      || returnParams.get('reference')
      || returnParams.get('trxref')
      || window.sessionStorage.getItem(PAYSTACK_RETURN_REFERENCE_KEY);
    if (!reference) return;
    returnVerificationStarted.current = true;
    setReturnReference(reference);
    window.sessionStorage.setItem(PAYSTACK_RETURN_REFERENCE_KEY, reference);
    // The reference leaves the address bar so a refresh or a shared link does not replay it, but
    // it stays in state so the learner can still ask again.
    const url = new URL(window.location.href);
    url.searchParams.delete('paystack_reference');
    url.searchParams.delete('reference');
    url.searchParams.delete('trxref');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    void verifyReturn(reference, true);
  }, [readOnly, verifyReturn]);

  const requests = useMemo(() => data?.requests ?? [], [data?.requests]);
  const subscription = data?.subscription;
  const openRequest = requests.find((request: any) => ['pending', 'confirmation_submitted'].includes(request.status));
  const confirmations: any[] = useMemo(() => [...(openRequest?.subscription_payment_confirmations ?? [])]
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)), [openRequest]);
  const pendingConfirmation = confirmations.find(row => row.status === 'pending');
  // The latest answer on this request was a no: the learner resubmits rather than starting over.
  const rejected = !pendingConfirmation && confirmations[0]?.status === 'rejected' ? confirmations[0] : null;
  // The learner's own unpaid invoice, raised when they chose a manual transfer, rather than one
  // assigned by the learning team. Only that one is theirs to withdraw, and only while nothing has
  // been submitted against it.
  const ownRequest = openRequest && openRequest.status === 'pending' && openRequest.created_by === userId ? openRequest : null;
  const options: any[] = useMemo(() => data?.paymentOptions ?? [], [data?.paymentOptions]);
  const option = options.find(row => row.id === selectedOption) ?? options[0];
  const plan = subscription?.subscription_plans;
  const planName = plan?.name ?? openRequest?.plan_name ?? 'Your plan';
  const overdue = Boolean(openRequest && new Date(`${openRequest.due_date}T23:59:59`).getTime() < Date.now());
  const hasActiveAccess = subscription?.status === 'active' && new Date(subscription.current_period_end).getTime() > Date.now();
  const daysLeft = hasActiveAccess ? Math.max(0, Math.ceil((new Date(subscription.current_period_end).getTime() - Date.now()) / 86_400_000)) : null;
  const periodDays = subscription ? Math.max(1, Math.ceil((new Date(subscription.current_period_end).getTime() - new Date(subscription.current_period_start).getTime()) / 86_400_000)) : 1;
  const accessProgress = daysLeft === null ? 0 : ((periodDays - daysLeft) / periodDays) * 100;
  const endingSoon = daysLeft !== null && daysLeft <= ENDING_SOON_DAYS;
  // A learner may hold one plan at a time, and the server refuses a different one, so once they
  // have a subscription the only plan on offer is their own. Moving plan is a conversation with
  // the learning team.
  const purchasablePlans = useMemo(() => {
    const all = data?.plans ?? [];
    return subscription?.plan_id ? all.filter((row: any) => row.id === subscription.plan_id) : all;
  }, [data?.plans, subscription?.plan_id]);
  const ownPlan = subscription ? purchasablePlans[0] ?? null : null;
  // Another plan worth naming to a plan holder: the one that covers the content they came for,
  // else the recommended one.
  const otherPlan = useMemo(() => {
    const others = subscription ? (data?.plans ?? []).filter((row: any) => row.id !== subscription.plan_id) : [];
    return data?.purchaseTarget ? others[0] ?? null : others.find((row: any) => row.recommended) ?? null;
  }, [data?.plans, data?.purchaseTarget, subscription]);
  const timeline = useMemo(() => [
    ...(data?.payments ?? []).map((row: any) => ({ ...row, method: row.payment_method, displayStatus: 'paid', date: row.paid_at })),
    ...requests.flatMap((request: any) => (request.subscription_payment_confirmations ?? [])
      .filter((row: any) => row.status !== 'approved')
      .map((row: any) => ({ ...row, plan_name: request.plan_name, duration_months: request.duration_months, currency: request.currency, displayStatus: row.status, date: row.paid_at }))),
  ].sort((a: any, b: any) => +new Date(b.date) - +new Date(a.date)), [data?.payments, requests]);

  if (loading) return <PlanSkeleton C={C} t={t}/>;
  // Only an actual bootcamp learner gets the installment screen. Testing for "not individual" sent
  // every learner with no model set -- which is every new account -- to a payments page for a
  // bootcamp they never joined, and hid the request failure that caused it.
  if (error && failureEnrollmentModel === 'bootcamp') return <PaymentsSection userId={userId} C={C} readOnly={readOnly}/>;
  if (error) return <EmptyCard C={C} t={t} icon={WarningCircle} title="Unable to load your plan" body="Check your connection and try again." action={{ label: 'Try again', onClick: () => load(), icon: ArrowClockwise }}/>;
  if (data?.subscriptionEligible === false) return <PaymentsSection userId={userId} C={C} readOnly={readOnly}/>;
  if (data?.purchaseTarget && !data?.plans?.length && !subscription && requests.length === 0) {
    return <EmptyCard C={C} t={t} icon={LockSimple} title="No plan includes this content" body="This content is not part of any plan on sale. Contact your learning team about access."/>;
  }
  // The bootcamp payments screen is for learners who actually owe installments. It used to appear
  // whenever no plans were on sale, so an admin forgetting to price a plan showed every learner an
  // installment page for a bootcamp they had never joined.
  if (!subscription && requests.length === 0 && !data?.plans?.length) {
    if (data?.hasBootcampPayments) return <PaymentsSection userId={userId} C={C} readOnly={readOnly}/>;
    return <EmptyCard C={C} t={t} icon={Storefront} title="No plans available" body="Plans will appear here once they are available. Your free courses remain accessible."/>;
  }

  const post = async (payload: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch('/api/student-subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify(payload),
    });
    return { res, body: await res.json() };
  };
  const failed = (err: any, fallback: string) => setSay({ tone: 'bad', icon: WarningCircle, title: 'Action could not be completed', body: err?.message || fallback });
  const settled = (state: string) => setSay(state === 'success'
    ? { tone: 'ok', icon: CheckCircle, title: 'Payment already completed', body: 'Your access is up to date.' }
    : { tone: 'wait', icon: HourglassMedium, title: 'Payment already received', body: 'The learning team is confirming it. Your access will update once it is confirmed.' });

  async function submit() {
    if (!openRequest || pendingConfirmation) return;
    setBusy(true); setSay(null);
    try {
      const { res, body } = await post({
        action: 'submit-confirmation', requestId: openRequest.id, amount: Number(openRequest.amount), ...form,
        method: option?.label ?? form.method.trim(),
      });
      if (!res.ok) throw new Error(body.error || 'Unable to submit your payment details');
      setForm({ paidAt: new Date().toISOString().slice(0, 10), method: '', reference: '', notes: '', receiptUrl: '' });
      await load();
    } catch (err: any) {
      // A TypeError from fetch is a dropped connection. The confirmation may have been saved, so
      // reload to show it if it was.
      if (err instanceof TypeError) {
        setSay({ tone: 'bad', icon: WarningCircle, title: 'Connection lost', body: 'Check your payment history before submitting again, in case your details were received.' });
        load().catch(() => {});
      } else {
        failed(err, 'Unable to submit your payment details');
      }
    } finally { setBusy(false); }
  }

  async function startPaystackCheckout() {
    if (!openRequest || pendingConfirmation) return;
    setPaystackBusy(true); setSay(null);
    try {
      const { res, body } = await post({ action: 'start-paystack-checkout', requestId: openRequest.id });
      if (!res.ok) throw new Error(body.error || 'Unable to start online payment');
      if (!body.authorizationUrl) throw new Error('Paystack did not return a checkout link');
      window.location.assign(body.authorizationUrl);
    } catch (err: any) {
      failed(err, 'Unable to start online payment');
      setPaystackBusy(false);
    }
  }

  async function resumeCart(reference: string) {
    setCartBusy(true); setSay(null);
    try {
      const cart = data?.cart;
      const { res, body } = await post({ action: 'resume-cart', reference, quotedAmount: cart?.amount });
      if (res.status === 409 && body.code === 'price_changed' && cart) {
        const amount = Number(body.amount);
        setData((d: any) => d?.cart ? { ...d, cart: { ...d.cart, amount } } : d);
        setSay({ tone: 'info', icon: Info, title: amount > Number(cart.amount) ? 'This offer has ended' : 'The price has changed',
          body: `The price of this checkout is now ${money(cart.currency, amount)}. Select Continue to payment to pay the new price.` });
        return;
      }
      if (!res.ok) throw new Error(body.error || 'Unable to reopen that checkout');
      if (body.checkout?.authorizationUrl) { window.location.assign(body.checkout.authorizationUrl); return; }
      if (body.settled) settled(body.settled);
      await load();
    } catch (err: any) {
      failed(err, 'Unable to reopen that checkout');
    } finally { setCartBusy(false); }
  }

  async function dismissCart(reference: string) {
    setCartBusy(true); setSay(null);
    try {
      const { res, body } = await post({ action: 'dismiss-cart', reference });
      if (!res.ok) throw new Error(body.error || 'Unable to remove that checkout');
      await load();
    } catch (err: any) {
      failed(err, 'Unable to remove that checkout');
    } finally { setCartBusy(false); }
  }

  // Withdrawing an invoice the learner raised for themselves. Choosing a manual transfer blocks
  // every other way of paying until the request closes, so the way out has to be on the screen.
  // The server re-checks whose it is and asks Paystack whether anything was collected.
  async function cancelOwnRequest(requestId: string) {
    if (!window.confirm('Cancel this payment request? You can choose a plan again afterwards.')) return;
    setRequestBusy(true); setSay(null);
    try {
      const { res, body } = await post({ action: 'cancel-my-request', requestId });
      if (!res.ok) throw new Error(body.error || 'Unable to cancel that payment request');
      await load();
    } catch (err: any) {
      failed(err, 'Unable to cancel that payment request');
    } finally { setRequestBusy(false); }
  }

  async function purchasePlan(price: any, manual: boolean) {
    setPlanBusyId(price.id); setSay(null);
    try {
      const target = contentTarget();
      const { res, body } = await post({
        action: 'purchase-plan', priceId: price.id, quotedAmount: price.amount, quotedCurrency: price.currency,
        paystack: data?.paystackEnabled === true && !manual, ...(target ?? {}),
      });
      if (!res.ok) {
        if (body.code === 'price_changed') await load();
        throw new Error(body.error || 'Unable to start your purchase');
      }
      if (body.checkout?.authorizationUrl) { window.location.assign(body.checkout.authorizationUrl); return; }
      // A checkout that could not be resumed turned out to be already paid. Reload so they see the
      // access they bought, rather than an error that would have them pay twice.
      if (body.settled) settled(body.settled);
      setCheckout(null);
      await load();
    } catch (err: any) {
      setCheckout(null);
      failed(err, 'Unable to start your purchase');
    } finally {
      setPlanBusyId('');
    }
  }

  const choosingPlan = !subscription && !openRequest;
  const cart = !openRequest && !readOnly ? data?.cart ?? null : null;
  const verifying = Boolean(returnReference && !returnResolved);
  // Rule 1: anything unfinished takes the page.
  const unfinished = Boolean(cart || openRequest || verifying);
  const contactHref = supportEmail ? `mailto:${supportEmail}?subject=${encodeURIComponent('My plan')}` : undefined;
  const holderAction = ownPlan && !unfinished
    ? (hasActiveAccess ? { label: 'Extend your plan', mode: 'extend' as const }
      : subscription?.status === 'cancelled' ? { label: 'Reactivate your plan', mode: 'reactivate' as const }
      : { label: 'Renew your plan', mode: 'renew' as const })
    : null;
  const ownOffer = ownPlan ? planOffer(ownPlan, now) : null;
  const checkoutPlan = checkout ? (data?.plans ?? []).find((row: any) => row.id === checkout.planId) : null;

  // The header: where the learner stands.
  const header = (() => {
    if (choosingPlan) {
      if (cart || verifying) return null;
      return <StatusHeader C={C} t={t} eyebrow="Your access" title="Free starter access"
        body="You have access to free courses and experiences. Choose a plan below to access more content."/>;
    }
    const renewal = hasActiveAccess && openRequest;
    if (openRequest && !renewal) {
      const badge = pendingConfirmation ? { tone: 'wait' as Tone, label: 'Under review' }
        : overdue ? { tone: 'bad' as Tone, label: 'Payment overdue' } : { tone: 'wait' as Tone, label: 'Awaiting payment' };
      const body = pendingConfirmation ? 'Your plan will be activated once your payment is confirmed.'
        : overdue ? `This payment was due on ${fmtDate(openRequest.due_date)}. You can still complete it below. Your plan will be activated once your payment is confirmed.`
        : !ownRequest ? 'This plan was assigned by your learning team. It will be activated once your payment is confirmed.'
        : 'Your plan will be activated once your payment is confirmed.';
      return <StatusHeader C={C} t={t} eyebrow="Your plan" title={openRequest.plan_name || planName} badge={badge} body={body}
        stat={pendingConfirmation
          ? { label: 'Payment sent', value: money(pendingConfirmation.currency ?? openRequest.currency, pendingConfirmation.amount), sub: `On ${fmtDate(pendingConfirmation.paid_at)}` }
          : { label: 'Payment due', value: money(openRequest.currency, openRequest.amount), sub: overdue ? `Was due ${fmtDate(openRequest.due_date)}` : `By ${fmtDate(openRequest.due_date)}`, subColor: overdue ? t.badText : undefined, strong: overdue }}/>;
    }
    const until = fmtDate(subscription.current_period_end);
    const action = holderAction && <>
      <div className="mt-4 flex flex-col">
        {readOnly
          ? <button type="button" disabled className="inline-flex min-h-[46px] cursor-not-allowed items-center justify-center gap-2 rounded-xl text-[15px] font-bold" style={{ background: C.card, color: C.muted }}><Eye className="h-[18px] w-[18px]" aria-hidden="true"/>Preview only</button>
          : <PrimaryButton onClick={() => setCheckout({ planId: ownPlan.id, mode: holderAction.mode })}>{holderAction.label}<ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/></PrimaryButton>}
      </div>
      {ownOffer && !readOnly && <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[13px] font-bold" style={{ color: t.offer }}><Tag className="h-[15px] w-[15px]" aria-hidden="true"/>{ownOffer.text}</p>}
    </>;
    if (hasActiveAccess) {
      return <StatusHeader C={C} t={t} eyebrow="Your plan" title={planName}
        badge={endingSoon ? { tone: 'wait', label: 'Ends soon' } : { tone: 'ok', label: 'Active' }}
        // The end date and days left are named once, in the box on the right.
        body={renewal ? 'Your renewal will be applied once your payment is confirmed.'
          : endingSoon ? 'Your plan ends soon. Extend it now to keep uninterrupted access.'
          : 'This is a one-time payment and will not renew automatically.'}
        progress={{ left: `Started ${fmtDate(subscription.current_period_start)}`, pct: accessProgress, bar: endingSoon ? t.waitText : BLUE }}
        stat={{ label: 'Access until', value: until, sub: `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`, subColor: endingSoon ? t.waitText : undefined, strong: endingSoon, children: action }}/>;
    }
    const cancelled = subscription.status === 'cancelled';
    return <StatusHeader C={C} t={t} eyebrow="Your plan" title={planName}
      badge={cancelled ? { tone: 'bad', label: 'Cancelled' } : { tone: 'grey', label: 'Ended' }}
      body={cancelled ? 'Your plan was cancelled. Contact your learning team if you believe this is an error.'
        : 'Your access has ended. Your progress has been saved.'}
      stat={cancelled ? { label: 'Access', value: 'Cancelled', sub: 'Reactivate to continue', children: action }
        : { label: 'Access ended', value: until, sub: 'Renew to continue', children: action }}/>;
  })();

  return <div className="space-y-6 pb-12">
    {justPurchased && <PurchaseSuccess planName={planName} until={subscription?.current_period_end} contents={data?.content ?? []} C={C} t={t}/>}

    {say && !justPurchased && <Notice C={C} t={t} tone={say.tone} icon={say.icon} title={say.title} body={say.body}
      action={say.retry && returnReference && !readOnly ? { label: 'Check payment status', icon: ArrowClockwise, busy: returnBusy, onClick: () => verifyReturn(returnReference, false) } : null}/>}

    {rejected && <Notice C={C} t={t} tone="bad" icon={WarningCircle} title="Payment could not be confirmed"
      body={`Your payment confirmation of ${money(openRequest.currency, rejected.amount)} submitted on ${fmtDate(rejected.created_at)} was not approved. Review the details and resubmit below.`}/>}

    {header}

    {/* A plan holder whose plan cannot be bought again here: the content they came for is in
        another plan, or their plan is no longer offered. Moving plan goes through the team. */}
    {subscription && !ownPlan && !unfinished && (data?.purchaseTarget
      ? <Notice C={C} t={t} tone="info" icon={LockSimple}
        title={otherPlan ? `This content requires the ${otherPlan.name} plan` : 'This content requires a different plan'}
        body={`Your ${planName} plan does not include it. Contact your learning team to move to ${otherPlan ? otherPlan.name : 'another plan'}.`}
        action={contactHref ? { label: 'Contact the learning team', href: contactHref } : null}/>
      : <Notice C={C} t={t} tone="grey" icon={Info} title="No renewal available"
        body={`Your ${planName} plan is not available to renew right now. Contact your learning team for help.`}
        action={contactHref ? { label: 'Contact the learning team', href: contactHref } : null}/>)}

    {/* Rule 3: the recommended plan, named once, for a learner on another plan. */}
    {subscription && ownPlan && otherPlan && !data?.purchaseTarget && !unfinished && !readOnly && <UpgradeCard plan={otherPlan} now={now} contactHref={contactHref} C={C} t={t}/>}

    {data?.cart && !openRequest && !readOnly && <section className={`${CARD} p-5 sm:p-7`} style={{ background: C.card }}>
      <h2 className="text-[22px] font-black" style={{ color: C.text }}>{hasActiveAccess ? `Complete your ${data.cart.plan_name} renewal` : `Complete your ${data.cart.plan_name} purchase`}</h2>
      <p className="mt-1 text-sm" style={{ color: C.muted }}>Your checkout was not completed. You can continue where you left off.</p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4" style={{ background: t.tint }}>
        <div><p className="text-base font-bold" style={{ color: C.text }}>{data.cart.plan_name}, {durationLabel(Number(data.cart.duration_months))}</p><p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>One-time payment. Does not renew automatically.</p></div>
        <p className="text-[22px] font-black" style={{ color: C.text }}>{money(data.cart.currency, data.cart.amount)}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <PrimaryButton size="lg" busy={cartBusy} onClick={() => resumeCart(data.cart.reference)}>Continue to payment<ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/></PrimaryButton>
        <QuietButton C={C} t={t} filled={false} disabled={cartBusy} onClick={() => dismissCart(data.cart.reference)}>{subscription ? 'Remove' : 'Remove and choose another plan'}</QuietButton>
      </div>
    </section>}

    {openRequest && !pendingConfirmation && <section className={`${CARD} p-5 sm:p-7`} style={{ background: C.card }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[22px] font-black" style={{ color: C.text }}>{rejected ? 'Resubmit your payment details' : hasActiveAccess ? 'Complete your renewal' : 'Complete your payment'}</h2>
          <p className="mt-1 text-sm" style={{ color: C.muted }}>
            {openRequest.plan_name}, {durationLabel(Number(openRequest.duration_months))}. {overdue
              ? `${money(openRequest.currency, openRequest.amount)} was due on ${fmtDate(openRequest.due_date)}. Complete your payment, then submit your payment details.`
              : `Pay ${money(openRequest.currency, openRequest.amount)} by ${fmtDate(openRequest.due_date)}, then submit your payment details for confirmation.`}
          </p>
          {!ownRequest && <p className="mt-2.5 flex items-center gap-2 text-[13px]" style={{ color: C.muted }}><LockSimple className="h-4 w-4" aria-hidden="true"/>The amount and due date were set by your learning team.</p>}
        </div>
        {!readOnly && <div className="flex flex-wrap gap-2">
          {data?.paystackEnabled && <QuietButton C={C} t={t} disabled={paystackBusy} onClick={startPaystackCheckout}><CreditCard className="h-[18px] w-[18px]" aria-hidden="true"/>{paystackBusy ? 'Opening Paystack' : 'Pay online instead'}</QuietButton>}
          {ownRequest && <QuietButton C={C} t={t} filled={false} disabled={requestBusy} onClick={() => cancelOwnRequest(ownRequest.id)}>{requestBusy ? 'Cancelling' : 'Cancel request'}</QuietButton>}
        </div>}
      </div>
      <TwoSteps C={C} t={t} firstDone={Boolean(rejected)}
        first={{
          title: rejected ? 'Confirm the account you paid' : options.length ? `Pay ${money(openRequest.currency, openRequest.amount)} to one of these accounts` : `Pay ${money(openRequest.currency, openRequest.amount)}`,
          children: options.length
            ? <PaymentOptionPicker options={options} selectedId={option?.id ?? ''} onSelect={setSelectedOption} C={C} t={t} note="Use your full name as the payment reference."/>
            : <div className="mt-3.5 flex items-center gap-3.5 rounded-[14px] px-5 py-5" style={{ background: t.tint }}>
              <Bank className="h-6 w-6 flex-shrink-0" style={{ color: C.muted }} aria-hidden="true"/>
              <div><p className="text-[15px] font-bold" style={{ color: C.text }}>Payment accounts are not available</p><p className="mt-0.5 text-sm" style={{ color: C.muted }}>{data?.paystackEnabled ? 'Pay online instead, or contact your learning team for payment details.' : 'Contact your learning team for payment details.'}</p></div>
            </div>,
        }}
        second={{
          title: rejected ? 'Resubmit your payment details' : 'Submit your payment details',
          sub: hasActiveAccess ? 'Your renewal will be applied once the learning team confirms your payment.' : 'Your plan will be activated once the learning team confirms your payment.',
          children: <>
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
              {!options.length && <label className={`${LABEL} sm:col-span-2`} style={{ color: C.muted }}>Payment method
                  <input value={form.method} onChange={e => setForm(v => ({ ...v, method: e.target.value }))} placeholder="For example, MTN Mobile Money" className={FIELD} style={fieldStyle(C, t)}/>
                </label>}
              <div className={LABEL} style={{ color: C.muted }}>Date paid
                <DateField className="mt-1.5" label="Date paid" value={form.paidAt} max={new Date().toISOString().slice(0, 10)} onChange={paidAt => setForm(v => ({ ...v, paidAt }))} clearable={false} C={C}/>
              </div>
              <label className={LABEL} style={{ color: C.muted }}>Transaction reference
                <input value={form.reference} onChange={e => setForm(v => ({ ...v, reference: e.target.value }))} placeholder="From your receipt or SMS" className={FIELD} style={fieldStyle(C, t)}/>
              </label>
              <label className={LABEL} style={{ color: C.muted }}>Receipt link <span className="font-normal">(optional)</span>
                <input type="url" value={form.receiptUrl} onChange={e => setForm(v => ({ ...v, receiptUrl: e.target.value }))} placeholder="https://" className={FIELD} style={fieldStyle(C, t)}/>
              </label>
              <label className={LABEL} style={{ color: C.muted }}>Note <span className="font-normal">(optional)</span>
                <input value={form.notes} onChange={e => setForm(v => ({ ...v, notes: e.target.value }))} placeholder="Additional information" className={FIELD} style={fieldStyle(C, t)}/>
              </label>
            </div>
            <div className="mt-5">
              {readOnly
                ? <button type="button" disabled className="inline-flex min-h-[50px] cursor-not-allowed items-center gap-2 rounded-xl px-6 text-[15px] font-bold" style={{ background: t.tint, color: C.muted }}><Eye className="h-[18px] w-[18px]" aria-hidden="true"/>Preview only</button>
                : <PrimaryButton size="lg" busy={busy} disabled={!form.paidAt || !form.reference.trim()} onClick={submit}>{rejected ? 'Resubmit' : 'Submit for review'}</PrimaryButton>}
            </div>
          </>,
        }}/>
    </section>}

    {pendingConfirmation && <section className={`${CARD} flex items-center gap-4 p-5 sm:px-7 sm:py-6`} style={{ background: C.card }}>
      <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-full" style={{ background: t.waitBg, color: t.waitText }}><HourglassMedium className="h-6 w-6" aria-hidden="true"/></span>
      <div className="min-w-0">
        <p className="text-lg font-black" style={{ color: C.text }}>Payment under review</p>
        <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
          Your payment confirmation of {money(openRequest.currency, pendingConfirmation.amount)}{pendingConfirmation.method ? ` via ${pendingConfirmation.method}` : ''} on {fmtDate(pendingConfirmation.paid_at)} is under review. {hasActiveAccess ? 'Your renewal will be applied once it is confirmed.' : 'Your plan will be activated once it is confirmed.'}
        </p>
      </div>
    </section>}

    {/* Rule 2: only a learner still choosing sees the plans themselves. */}
    {!subscription && !unfinished && purchasablePlans.length > 0 && <PlanChooser plans={purchasablePlans} now={now} readOnly={readOnly} C={C} t={t}
      onChoose={(planId, priceId) => setCheckout({ planId, priceId, mode: 'buy' })}/>}

    {timeline.length > 0 && <PaymentHistory timeline={timeline} C={C} t={t}/>}

    {checkout && checkoutPlan && <CheckoutDialog plan={checkoutPlan} mode={checkout.mode} initialPriceId={checkout.priceId} endedOffers={endedOffers} priceCheck={priceCheck} onRetryPrice={refreshPrices} now={now}
      activeUntil={hasActiveAccess ? subscription.current_period_end : null}
      paystackEnabled={data?.paystackEnabled === true} manualAvailable={options.length > 0 || data?.paystackEnabled !== true} hasAccounts={options.length > 0} busy={Boolean(planBusyId)}
      onPay={purchasePlan} onClose={() => setCheckout(null)} C={C} t={t}/>}
  </div>;
}

/** The plans, for a learner still choosing: an offer bar, then a card per plan. */
function PlanChooser({ plans, now, readOnly, onChoose, C, t }: {
  plans: any[]; now: number | null; readOnly: boolean; onChoose: (planId: string, priceId: string) => void; C: Colors; t: PlanTokens;
}) {
  const chosen = chosenPriceId();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const priceFor = (plan: any) => (plan.prices ?? []).find((row: any) => row.id === picked[plan.id]) ?? defaultPrice(plan, chosen);
  // The offer bar follows the recommended plan, else the first plan with an offer.
  const offerPlan = [...plans].sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended)).find(plan => planOffer(plan, now));
  const offer = offerPlan ? planOffer(offerPlan, now) : null;

  return <section aria-labelledby="choose-plan" className="space-y-4">
    <div>
      <h2 id="choose-plan" className="text-[22px] font-black" style={{ color: C.text }}>Choose your plan</h2>
      <p className="mt-1 text-sm" style={{ color: C.muted }}>Select a plan and duration. One-time payment, no automatic renewal.</p>
    </div>
    {offer && <OfferBar plan={offerPlan} price={offer.price} end={offer.end} now={now} C={C} t={t}/>}
    <div className={`grid items-start gap-4 ${plans.length > 1 ? 'md:grid-cols-2' : 'max-w-[560px]'} ${plans.length > 2 ? 'xl:grid-cols-3' : ''}`}>
      {plans.map(plan => {
        const price = priceFor(plan);
        const items: any[] = plan.contents ?? [];
        const more = Math.max(plan.contentCount ?? 0, items.length) - Math.min(items.length, PLAN_ITEMS_SHOWN);
        return <article key={plan.id} id={`plan-${plan.id}`} className={`${CARD} relative scroll-mt-24 p-6 sm:p-7`} style={{ background: C.card, boxShadow: plan.recommended ? `inset 0 0 0 2px ${BEST_VALUE_GOLD}` : 'none' }}>
          {plan.recommended && <span className="absolute -top-3 left-7 rounded-full px-3 py-1 text-[11px] font-black tracking-[0.06em]" style={{ background: BEST_VALUE_GOLD, color: '#3d2e00' }}>BEST VALUE</span>}
          <h3 className="text-[22px] font-black" style={{ color: C.text }}>{plan.name}</h3>
          {plan.description && <p className="mt-1.5 text-sm leading-relaxed" style={{ color: C.muted }}>{plan.description}</p>}
          <LengthPicker plan={plan} selectedId={price?.id ?? ''} onSelect={id => setPicked(v => ({ ...v, [plan.id]: id }))} C={C} t={t}/>
          <div className="mt-[18px]">
            {readOnly
              ? <button type="button" disabled className="inline-flex min-h-[52px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-[14px] text-base font-bold" style={{ background: t.tint, color: C.muted }}><Eye className="h-[18px] w-[18px]" aria-hidden="true"/>Preview only</button>
              : <PrimaryButton size="lg" wide disabled={!price} onClick={() => price && onChoose(plan.id, price.id)}>Continue with {plan.name}<ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/></PrimaryButton>}
          </div>
          <p className="mt-2.5 text-center text-[13px]" style={{ color: C.muted }}>{readOnly ? 'Payment actions are disabled in this view.' : 'Choose your payment method at checkout.'}</p>
          {items.length > 0 && <div className="mt-[22px] border-t pt-5" style={{ borderColor: C.divider }}>
            <p className="mb-3 text-[13px] font-bold" style={{ color: C.muted }}>Includes</p>
            <ul className="space-y-2.5">
              {items.slice(0, PLAN_ITEMS_SHOWN).map(item => <li key={`${item.contentTable}:${item.contentId}`} className="flex items-start gap-2.5 text-sm" style={{ color: C.text }}>
                <CheckCircle className="mt-px h-[18px] w-[18px] flex-shrink-0" style={{ color: t.okText }} aria-hidden="true"/><span className="min-w-0">{item.title}</span>
              </li>)}
              {more > 0 && <li className="pl-7 text-sm font-bold" style={{ color: C.muted }}>+ {more} more</li>}
            </ul>
          </div>}
        </article>;
      })}
    </div>
  </section>;
}

/** A plan's lengths as radio rows: price per month, the full amount, and any saving. */
function LengthPicker({ plan, selectedId, onSelect, C, t }: { plan: any; selectedId: string; onSelect: (id: string) => void; C: Colors; t: PlanTokens }) {
  const prices: any[] = [...(plan.prices ?? [])].sort((a, b) => b.durationMonths - a.durationMonths);
  return <>
    <p className="mb-2.5 mt-[22px] text-[13px] font-bold" style={{ color: C.muted }}>Select duration</p>
    <div role="radiogroup" aria-label={`${plan.name} duration`} onKeyDown={radioKeys} className="flex flex-col gap-2">
      {prices.map(price => {
        const on = price.id === selectedId;
        // A running offer is the saving that matters on its row; otherwise the length saving.
        const saving = hasOffer(price) ? savingText(price).toUpperCase() : comparePlanPrice(price, prices).savingPercent > 0 ? `SAVE ${comparePlanPrice(price, prices).savingPercent}%` : '';
        return <button key={price.id} type="button" role="radio" aria-checked={on} tabIndex={on || !prices.some(row => row.id === selectedId) ? 0 : -1} onClick={() => onSelect(price.id)}
          className="flex items-center gap-3.5 rounded-[14px] px-4 py-3.5 text-left transition-shadow"
          style={{ background: on ? t.selBg : C.card, boxShadow: on ? `inset 0 0 0 2px ${BLUE}` : t.idle }}>
          <span aria-hidden="true" className="grid h-5 w-5 flex-shrink-0 place-items-center rounded-full border-2" style={{ borderColor: on ? BLUE : t.dot }}><span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? BLUE : 'transparent' }}/></span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 text-[15px] font-bold" style={{ color: C.text }}>{lengthName(price.durationMonths)}
              {saving && <span className="rounded-full px-2 py-0.5 text-[11px] font-black tracking-[0.04em]" style={{ background: t.okBg, color: t.okText }}>{saving}</span>}
            </span>
            <span className="text-[13px]" style={{ color: C.muted }}>{money(price.currency, price.amount)}, one-time payment</span>
          </span>
          <span className="flex flex-col items-end">
            {hasOffer(price) && <span className="text-xs line-through" style={{ color: C.muted }}>{money(price.currency, price.listAmount / price.durationMonths)}</span>}
            <span className="whitespace-nowrap text-lg font-black" style={{ color: C.text }}>{money(price.currency, price.amount / price.durationMonths)}<span className="ml-0.5 text-xs font-bold" style={{ color: C.muted }}>/mo</span></span>
          </span>
        </button>;
      })}
    </div>
  </>;
}

function OfferBar({ plan, price, end, now, C, t }: { plan: any; price: any; end: number | null; now: number | null; C: Colors; t: PlanTokens }) {
  const left = end !== null && now !== null ? Math.max(0, end - now) : 0;
  const parts = [
    { value: Math.floor(left / 86_400_000), unit: 'days' },
    { value: Math.floor(left / 3_600_000) % 24, unit: 'hrs' },
    { value: Math.floor(left / 60_000) % 60, unit: 'min' },
    { value: Math.floor(left / 1000) % 60, unit: 'sec' },
  ];
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4" style={{ background: C.card }}>
    <p className="flex items-center gap-2 text-[15px] font-bold" style={{ color: t.offer }}>
      <Tag className="h-[18px] w-[18px]" aria-hidden="true"/>{promotionHeading(price.discountLabel, 'Limited offer')}: {savingText(price)} {plan.name}
    </p>
    {end !== null && <div role="timer" aria-label={`Offer ends in ${parts[0].value} days ${parts[1].value} hours`} className="flex items-center gap-1.5">
      <span className="mr-1 text-[13px] font-bold" style={{ color: C.muted }}>Ends in</span>
      {parts.map(part => <span key={part.unit} className="min-w-11 rounded-lg px-1.5 py-1 text-center" style={{ background: t.tint }}>
        <span className="block text-[17px] font-black tabular-nums" style={{ color: C.text }}>{String(part.value).padStart(2, '0')}</span>
        <span className="block text-[11px]" style={{ color: C.muted }}>{part.unit}</span>
      </span>)}
    </div>}
  </div>;
}

/** One small card naming the recommended plan to someone on another plan. */
function UpgradeCard({ plan, now, contactHref, C, t }: { plan: any; now: number | null; contactHref?: string; C: Colors; t: PlanTokens }) {
  const offer = planOffer(plan, now);
  return <section className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:px-6`} style={{ background: C.card }}>
    <span className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl" style={{ background: t.infoBg, color: t.infoText }}><MonitorPlay className="h-[22px] w-[22px]" aria-hidden="true"/></span>
    <div className="min-w-0 flex-1">
      <p className="text-base font-bold" style={{ color: C.text }}>Upgrade to {plan.name}</p>
      <p className="mt-0.5 text-sm" style={{ color: C.muted }}>
        {plan.description || `Access everything in ${plan.name}.`} {offer && <span className="font-bold" style={{ color: t.offer }}>{offer.text}.</span>} Contact your learning team to move to {plan.name}.
      </p>
    </div>
    {contactHref && <PrimaryButton href={contactHref}>Contact the learning team</PrimaryButton>}
  </section>;
}

/** Checkout: the summary or the lengths, then the payment method. */
function CheckoutDialog({ plan, mode, initialPriceId, endedOffers, priceCheck, onRetryPrice, now, activeUntil, paystackEnabled, manualAvailable, hasAccounts, busy, onPay, onClose, C, t }: {
  plan: any; mode: 'buy' | 'extend' | 'renew' | 'reactivate'; initialPriceId?: string; endedOffers: string[]; priceCheck: 'idle' | 'checking' | 'failed'; onRetryPrice: () => void;
  now: number | null; activeUntil: string | null; manualAvailable: boolean; hasAccounts: boolean;
  paystackEnabled: boolean; busy: boolean; onPay: (price: any, manual: boolean) => void; onClose: () => void; C: Colors; t: PlanTokens;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [priceId, setPriceId] = useState(() => initialPriceId ?? defaultPrice(plan, chosenPriceId())?.id ?? '');
  const [manual, setManual] = useState(!paystackEnabled);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.focus();
    return () => dialog.close();
  }, []);
  const price = (plan.prices ?? []).find((row: any) => row.id === priceId);
  const offerEnded = Boolean(price && endedOffers.some(key => key.startsWith(`${price.id}:`)));
  const priceUnsure = offerEnded && priceCheck !== 'idle';
  const picking = mode !== 'buy';
  const offer = planOffer(plan, now);
  const title = mode === 'buy' ? 'Checkout' : mode === 'extend' ? `Extend ${plan.name}` : mode === 'renew' ? `Renew ${plan.name}` : `Reactivate ${plan.name}`;
  const sub = mode === 'extend' && price
    ? `Adds ${durationLabel(price.durationMonths)}${activeUntil ? ` from ${fmtDate(activeUntil)}` : ''}. One-time payment, no automatic renewal.`
    : 'Starts today. One-time payment, no automatic renewal. Your progress has been saved.';
  const methods: { manual: boolean; title: string; text: string; icon: Icon }[] = [
    ...(paystackEnabled ? [{ manual: false, title: 'Pay online', text: 'Card, mobile money or bank via Paystack. Access is activated immediately.', icon: CreditCard }] : []),
    // With no account to pay into, the learning team sends payment instructions for the invoice.
    ...(manualAvailable ? [hasAccounts
      ? { manual: true, title: 'Manual transfer', text: 'Bank transfer or mobile money. Access is activated once your payment is confirmed.', icon: Bank }
      : { manual: true, title: 'Request a manual invoice', text: 'Contact your learning team for payment instructions. Your plan will be activated once payment is confirmed.', icon: Bank }] : []),
  ];

  return <dialog ref={ref} tabIndex={-1} aria-labelledby="plan-checkout-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}
    className="m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[520px] overflow-y-auto rounded-3xl p-0 outline-none backdrop:bg-slate-900/60"
    style={{ background: C.card, color: C.text }}>
    <div className="relative p-6 sm:p-7">
      <button type="button" aria-label="Close" onClick={onClose} disabled={busy} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full transition-opacity hover:opacity-75" style={{ background: t.tint, color: C.text }}><X className="h-[18px] w-[18px]" aria-hidden="true"/></button>
      <h2 id="plan-checkout-title" className="pr-12 text-[22px] font-black" style={{ color: C.text }}>{title}</h2>

      {picking ? <>
        <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>{sub}</p>
        {offer && <p className="mt-3.5 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold" style={{ background: t.tint, color: t.offer }}><Tag className="h-4 w-4" aria-hidden="true"/>{promotionHeading(offer.price.discountLabel, 'Limited offer')}: {offer.text}</p>}
        <LengthPicker plan={plan} selectedId={priceId} onSelect={setPriceId} C={C} t={t}/>
      </> : price && <div className="mt-[18px] flex items-center justify-between gap-4 rounded-2xl px-5 py-4" style={{ background: t.tint }}>
        <div className="min-w-0"><p className="text-base font-bold" style={{ color: C.text }}>{plan.name}, {durationLabel(price.durationMonths)}</p><p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>One-time payment. Does not renew automatically.</p></div>
        <div className="text-right">
          {hasOffer(price) && <p className="text-[13px] line-through" style={{ color: C.muted }}>{money(price.currency, price.listAmount)}</p>}
          <p className="whitespace-nowrap text-[22px] font-black" style={{ color: C.text }}>{money(price.currency, price.amount)}</p>
        </div>
      </div>}

      <p className="mb-2.5 mt-[22px] text-[13px] font-bold" style={{ color: C.muted }}>Payment method</p>
      <div role="radiogroup" aria-label="Payment method" onKeyDown={radioKeys} className="flex flex-col gap-2.5">
        {methods.map(method => {
          const on = method.manual === manual;
          return <button key={method.title} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => setManual(method.manual)}
            className="flex items-start gap-3.5 rounded-[14px] p-4 text-left transition-shadow" style={{ background: on ? t.selBg : C.card, boxShadow: on ? `inset 0 0 0 2px ${BLUE}` : t.idle }}>
            <span aria-hidden="true" className="mt-0.5 grid h-5 w-5 flex-shrink-0 place-items-center rounded-full border-2" style={{ borderColor: on ? BLUE : t.dot }}><span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? BLUE : 'transparent' }}/></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold" style={{ color: C.text }}>{method.title}</span><span className="mt-1 block text-[13px] leading-snug" style={{ color: C.muted }}>{method.text}</span></span>
            <method.icon className="h-[22px] w-[22px] flex-shrink-0" style={{ color: C.muted }} aria-hidden="true"/>
          </button>;
        })}
      </div>

      {offerEnded && <div role="status" className="mt-5 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm" style={{ background: priceCheck === 'failed' ? t.badBg : t.waitBg, color: priceCheck === 'failed' ? t.badText : t.waitText }}>
        <Info className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true"/>
        <span className="min-w-0 flex-1">{priceCheck === 'checking' ? 'The offer has ended. Updating the price.'
          : priceCheck === 'failed' ? 'The offer has ended and the current price could not be loaded. Check your connection and try again.'
          : 'The offer has ended. The amount below is the current price.'}</span>
        {priceCheck === 'failed' && <button type="button" onClick={onRetryPrice} className="flex-shrink-0 font-bold underline underline-offset-2">Try again</button>}
      </div>}
      <div className="mt-5">
        <PrimaryButton size="lg" wide busy={busy} disabled={!price || priceUnsure} onClick={() => price && !priceUnsure && onPay(price, manual)}>
          {manual ? (hasAccounts ? 'Continue' : 'Generate invoice') : price ? `Pay ${money(price.currency, price.amount)}` : 'Pay'}{!busy && <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/>}
        </PrimaryButton>
      </div>
      <p className="mt-3 text-center text-[13px] leading-relaxed" style={{ color: C.muted }}>
        <ShieldCheck className="mr-1.5 inline-block h-4 w-4 align-[-3px]" aria-hidden="true"/>{manual ? (hasAccounts ? 'Payment details will be shown on the next step.' : 'Your invoice will be shown on this page.') : 'Payments are securely processed by Paystack.'}
      </p>
    </div>
  </dialog>;
}

function PaymentHistory({ timeline, C, t }: { timeline: any[]; C: Colors; t: PlanTokens }) {
  const status = (row: any) => historyTone(row.displayStatus);
  return <section className={`${CARD} overflow-hidden`} style={{ background: C.card }}>
    <div className="px-5 py-5 sm:px-7" style={{ borderBottom: `1px solid ${C.divider}` }}>
      <h2 className="text-lg font-black" style={{ color: C.text }}>Payment history</h2>
      <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>All payments and submitted confirmations.</p>
    </div>
    <ul className="sm:hidden">
      {timeline.map(row => <li key={row.id} className="flex items-start justify-between gap-3 px-5 py-4" style={{ borderTop: `1px solid ${C.divider}` }}>
        <div className="min-w-0">
          <p className="text-[15px] font-bold" style={{ color: C.text }}>{money(row.currency, row.amount)}</p>
          <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>{[fmtDate(row.date), row.plan_name, row.duration_months ? durationLabel(Number(row.duration_months)) : null, row.method].filter(Boolean).join(', ')}</p>
        </div>
        <Badge tone={status(row).tone} t={t}>{status(row).label}</Badge>
      </li>)}
    </ul>
    <div className="hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead><tr>
          {['Date', 'Plan', 'Length', 'Paid with', 'Amount', 'Status'].map((label, i) => <th key={label} scope="col" className={`py-3 text-xs font-bold ${i === 0 ? 'pl-7 pr-4' : i === 5 ? 'pl-4 pr-7' : 'px-4'}`} style={{ color: C.muted }}>{label}</th>)}
        </tr></thead>
        <tbody>
          {timeline.map(row => <tr key={row.id} style={{ borderTop: `1px solid ${C.divider}` }}>
            <td className="whitespace-nowrap py-4 pl-7 pr-4 text-sm" style={{ color: C.muted }}>{fmtDate(row.date)}</td>
            <td className="px-4 py-4 text-sm font-bold" style={{ color: C.text }}>{row.plan_name || 'Plan'}</td>
            <td className="whitespace-nowrap px-4 py-4 text-sm" style={{ color: C.muted }}>{row.duration_months ? durationLabel(Number(row.duration_months)) : '--'}</td>
            <td className="px-4 py-4 text-sm" style={{ color: C.muted }}>{row.method || '--'}</td>
            <td className="whitespace-nowrap px-4 py-4 text-sm font-bold" style={{ color: C.text }}>{money(row.currency, row.amount)}</td>
            <td className="py-4 pl-4 pr-7"><Badge tone={status(row).tone} t={t}>{status(row).label}</Badge></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}

// The moment someone has just paid is the highest-intent point in the journey: confirm what they
// bought and take them straight into it.
function PurchaseSuccess({ planName, until, contents, C, t }: {
  planName: string; until?: string | null; contents: any[]; C: Colors; t: PlanTokens;
}) {
  // Every type, learning paths included, has a detail page; the button opens the first item bought.
  const CATALOGUE_TYPE: Record<string, string> = {
    courses: 'course', virtual_experiences: 'virtual_experience', certifications: 'certification',
    learning_paths: 'learning_path',
  };
  // The item they bought the plan for, when it is in the plan; otherwise the plan's first item.
  const cameFor = purchaseItem();
  const wanted = cameFor && contents.find(row => row.contentTable === cameFor.contentTable && row.contentId === cameFor.contentId);
  const openable = wanted || contents.find(row => CATALOGUE_TYPE[row.contentTable]);
  const startHref = openable
    ? `/${openable.contentId}?catalogueType=${CATALOGUE_TYPE[openable.contentTable]}`
    : '/student#learning_paths';
  const shown = contents.slice(0, 3).map(row => row.title);

  return <section className={`${CARD} flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:px-7`} style={{ background: C.card }}>
    <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-full" style={{ background: t.okBg, color: t.okText }}><CheckCircle className="h-[26px] w-[26px]" aria-hidden="true"/></span>
    <div className="min-w-0 flex-1">
      <p className="text-xl font-black" style={{ color: C.text }}>Payment confirmed. Your {planName} plan is active{until ? ` until ${fmtDate(until)}` : ''}.</p>
      <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
        {shown.length ? `You now have access to ${shown.join(', ')}${contents.length > shown.length ? ' and the rest of the plan' : ''}.` : 'You now have access to everything in your plan.'}
      </p>
    </div>
    <PrimaryButton size="lg" href={startHref}>{wanted ? `Start ${wanted.title}` : 'Start learning'}<ArrowRight className="h-[18px] w-[18px]" aria-hidden="true"/></PrimaryButton>
  </section>;
}

/** The loading state, shaped like the page it becomes. */
function PlanSkeleton({ C, t }: { C: Colors; t: PlanTokens }) {
  const bar = (w: string, h: number, bg = t.sk) => <div className="rounded-md" style={{ width: w, height: h, background: bg }}/>;
  return <div aria-busy="true" aria-label="Loading your plan" className="space-y-6 motion-safe:animate-pulse">
    <div className={`${CARD} flex flex-col gap-6 p-7 lg:flex-row lg:items-center`} style={{ background: C.card }}>
      <div className="flex flex-1 flex-col gap-3">{bar('90px', 12)}{bar('220px', 26)}{bar('70%', 14)}<div className="mt-2.5">{bar('70%', 6)}</div></div>
      <div className="h-28 rounded-2xl lg:w-[280px]" style={{ background: t.tint }}/>
    </div>
    {bar('200px', 22)}
    <div className="grid gap-4 md:grid-cols-2">
      {[0, 1].map(i => <div key={i} className={`${CARD} flex flex-col gap-3 p-7`} style={{ background: C.card }}>
        {bar('120px', 22)}{bar('80%', 14)}
        <div className="mt-2.5 h-14 rounded-[14px]" style={{ background: t.tint }}/><div className="h-14 rounded-[14px]" style={{ background: t.tint }}/>
        <div className="mt-1.5 h-[52px] rounded-[14px]" style={{ background: t.sk }}/>
      </div>)}
    </div>
    <div className={`${CARD} flex flex-col gap-4 px-7 py-6`} style={{ background: C.card }}>{bar('160px', 18)}{bar('100%', 14, t.tint)}{bar('100%', 14, t.tint)}</div>
  </div>;
}
