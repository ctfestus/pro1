// @vitest-environment happy-dom
//
// Renders the real My plan page and drives it like a learner. The source-text checks elsewhere
// could not see that the checkout pop-up opened on its own default length, so a learner who
// picked Monthly was shown and charged the yearly amount.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { enrollment_model: 'subscription' }, error: null }) }) }) }),
  },
}));
vi.mock('@/components/TenantProvider', () => ({ useTenant: () => ({ supportEmail: 'team@example.com' }) }));

import { StudentPaymentsSection } from '@/components/student/subscription-payments';
import { LIGHT_C } from '@/lib/theme';

const later = new Date(Date.now() + 3 * 86_400_000).toISOString();
const plan = {
  id: 'pro', name: 'Pro', recommended: true, contents: [], contentCount: 0,
  prices: [
    { id: 'p12', durationMonths: 12, amount: 1620, listAmount: 2040, currency: 'GHS', discountType: 'percentage', discountValue: 20, discountAmount: 420, discountEndsAt: later },
    { id: 'p1', durationMonths: 1, amount: 170, currency: 'GHS' },
  ],
};
const page = { plans: [plan], paymentOptions: [], paystackEnabled: true, subscriptionEligible: true, payments: [], requests: [], subscription: null, cart: null, content: [] };

let root: Root;
let host: HTMLDivElement;
let posts: any[];
let loads: number;

async function mount(data: any, verify?: { status: number; body: any }) {
  posts = [];
  loads = 0;
  (HTMLDialogElement.prototype as any).showModal = function () { this.open = true; };
  (HTMLDialogElement.prototype as any).close = function () { this.open = false; };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      posts.push(body);
      if (body.action === 'verify-paystack-return' && verify) return new Response(JSON.stringify(verify.body), { status: verify.status });
      return new Response(JSON.stringify({ error: 'stop here' }), { status: 400 });
    }
    loads += 1;
    // A list of responses answers each load in turn, the last one repeating.
    const next = Array.isArray(data) ? data[Math.min(loads, data.length) - 1] : data;
    if (next === 'fail') return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    return new Response(JSON.stringify(next), { status: 200 });
  }));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(createElement(StudentPaymentsSection, { userId: 'u1', C: LIGHT_C })); });
  await settle();
}

const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/student');
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const buttons = () => Array.from(document.querySelectorAll('button'));
const byText = (text: string) => buttons().find(button => button.textContent?.includes(text));

describe('My plan checkout', () => {
  it('charges the length the learner picked on the plan card', async () => {
    await mount(page);
    // The yearly offer is the default; the learner switches to Monthly.
    const monthly = buttons().find(button => button.getAttribute('role') === 'radio' && button.textContent?.includes('Monthly'));
    expect(monthly).toBeTruthy();
    await act(async () => { monthly!.click(); });
    await act(async () => { byText('Continue with Pro')!.click(); });

    const dialog = document.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Pro, 1 month');
    expect(dialog.textContent).toContain('GHS 170');
    expect(dialog.textContent).not.toContain('GHS 1,620');

    await act(async () => { byText('Pay GHS 170')!.click(); });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ action: 'purchase-plan', priceId: 'p1', quotedAmount: 170 });
  });

  it('offers manual transfer only when there is an account to pay into', async () => {
    await mount(page);
    await act(async () => { byText('Continue with Pro')!.click(); });
    const dialog = document.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Pay online');
    expect(dialog.textContent).not.toContain('Manual transfer');
  });

  it.each([
    [404, { error: 'Payment could not be found.' }, 'Payment not found'],
    [409, { error: 'Paystack has not returned a recognizable payment status yet. Try again shortly.' }, 'recognizable payment status'],
  ])('keeps the plans available when a payment check fails with %i', async (status, body, shown) => {
    window.history.replaceState({}, '', '/student?reference=stale-ref');
    await mount(page, { status, body });
    await settle();
    expect(posts[0]).toMatchObject({ action: 'verify-paystack-return', reference: 'stale-ref' });
    expect(document.body.textContent).toContain(shown);
    expect(document.body.textContent).toContain('Choose your plan');
  });

  function offerEnding() {
    const soon = new Date(Date.now() + 1200).toISOString();
    const holder = {
      ...page,
      paymentOptions: [{ id: 'momo', label: 'MTN Mobile Money', type: 'mobile_money', mobile_money_number: '024 000 0000' }],
      subscription: { id: 's1', plan_id: 'pro', status: 'active', current_period_start: new Date(Date.now() - 30 * 86_400_000).toISOString(), current_period_end: new Date(Date.now() + 90 * 86_400_000).toISOString() },
      plans: [{ ...plan, prices: [
        { id: 'p12', durationMonths: 12, amount: 1260, listAmount: 1800, currency: 'GHS', discountType: 'percentage', discountValue: 30, discountAmount: 540, discountEndsAt: soon },
        { id: 'p1', durationMonths: 1, amount: 119, listAmount: 170, currency: 'GHS', discountType: 'percentage', discountValue: 30, discountAmount: 51, discountEndsAt: soon },
      ] }],
    };
    const ended = { ...holder, plans: [{ ...plan, prices: [
      { id: 'p12', durationMonths: 12, amount: 1800, currency: 'GHS' },
      { id: 'p1', durationMonths: 1, amount: 170, currency: 'GHS' },
    ] }] };
    return { holder, ended };
  }

  it('keeps the learner\'s choices when an offer ends with the pop-up open', async () => {
    const { holder, ended } = offerEnding();
    await mount([holder, ended]);
    await act(async () => { byText('Extend your plan')!.click(); });
    const radio = (text: string) => Array.from(document.querySelectorAll('dialog [role="radio"]')).find(el => el.textContent?.includes(text)) as HTMLElement;
    await act(async () => { radio('Monthly').click(); });
    await act(async () => { radio('Manual transfer').click(); });

    await act(async () => { await new Promise(resolve => setTimeout(resolve, 2300)); });

    expect(loads).toBe(2);
    const dialog = document.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(radio('Monthly').getAttribute('aria-checked')).toBe('true');
    expect(radio('Manual transfer').getAttribute('aria-checked')).toBe('true');
    expect(dialog.textContent).toContain('The offer has ended');
    expect(dialog.textContent).toContain('GHS 170, one-time payment');

    await act(async () => { byText('Continue')!.click(); });
    expect(posts.at(-1)).toMatchObject({ action: 'purchase-plan', priceId: 'p1', quotedAmount: 170, paystack: false });
  });

  it('blocks payment until the price refresh succeeds', async () => {
    const { holder, ended } = offerEnding();
    await mount([holder, 'fail', ended]);
    await act(async () => { byText('Extend your plan')!.click(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 2300)); });

    const dialog = document.querySelector('dialog')!;
    expect(dialog.textContent).toContain('the current price could not be loaded');
    const pay = Array.from(dialog.querySelectorAll('button')).find(button => button.textContent?.startsWith('Pay GHS'))!;
    expect(pay.disabled).toBe(true);

    await act(async () => { byText('Try again')!.click(); });
    await settle();
    expect(dialog.textContent).toContain('The amount below is the current price');
    const payNow = Array.from(dialog.querySelectorAll('button')).find(button => button.textContent?.startsWith('Pay GHS'))!;
    expect(payNow.disabled).toBe(false);
    expect(payNow.textContent).toContain('GHS 1,800');
  });

  it('words manual payment as an invoice when there is no account to pay into', async () => {
    await mount({ ...page, paystackEnabled: false });
    await act(async () => { byText('Continue with Pro')!.click(); });
    const dialog = document.querySelector('dialog')!;
    expect(dialog.textContent).toContain('Request a manual invoice');
    expect(dialog.textContent).toContain('Contact your learning team for payment instructions.');
    expect(byText('Generate invoice')).toBeTruthy();
    expect(dialog.textContent).not.toContain('Payment details will be shown');
  });

  it('clears the error screen when Try again succeeds', async () => {
    await mount(['fail', page]);
    expect(document.body.textContent).toContain('Unable to load your plan');
    await act(async () => { byText('Try again')!.click(); });
    await settle();
    expect(document.body.textContent).not.toContain('Unable to load your plan');
    expect(document.body.textContent).toContain('Choose your plan');
  });

  it('reloads once when an offer on screen has ended', async () => {
    const ended = structuredClone(page);
    ended.plans[0].prices[0].discountEndsAt = new Date(Date.now() - 1000).toISOString();
    await mount(ended);
    await settle();
    expect(loads).toBe(2);
  });
});
