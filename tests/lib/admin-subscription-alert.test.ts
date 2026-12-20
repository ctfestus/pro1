// The admin hears about every online subscription, and ADMIN_ALERT_CC copies every admin alert.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { send } = vi.hoisted(() => ({ send: vi.fn(async (..._args: any[]) => ({ data: { id: 'email-1' } as any, error: null as any })) }));
vi.mock('resend', () => ({ Resend: class { emails = { send }; } }));
vi.mock('@/lib/get-tenant-settings', () => ({
  getTenantSettings: async () => ({ supportEmail: 'support@example.com', senderName: 'Team', appName: 'App', appUrl: 'https://app.example.com', logoUrl: '', emailBannerUrl: '', teamName: 'Team', brandColor: '' }),
}));

import { notifyAdminNewSubscription } from '@/lib/notify-admin-new-subscription';
import { adminAlertCc } from '@/lib/admin-alerts';

function db(payment: any) {
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: payment, error: null }) }) }) }) } as any;
}
const payment = {
  id: 'pay-1', plan_name: 'Pro', duration_months: 12, amount: 1260, currency: 'GHS', is_activating: true,
  period_end: '2027-12-20T00:00:00Z', students: { email: 'ama@example.com', full_name: 'Ama Mensah' },
};

beforeEach(() => { send.mockClear(); delete process.env.ADMIN_ALERT_CC; });
afterEach(() => { delete process.env.ADMIN_ALERT_CC; });

describe('admin alert copies', () => {
  it('reads a comma-separated list and is undefined when unset', () => {
    expect(adminAlertCc()).toBeUndefined();
    process.env.ADMIN_ALERT_CC = ' owner@example.com , , second@example.com ';
    expect(adminAlertCc()).toEqual(['owner@example.com', 'second@example.com']);
  });
});

describe('new subscription alert', () => {
  it('emails the support address once per payment, copying ADMIN_ALERT_CC', async () => {
    process.env.ADMIN_ALERT_CC = 'owner@example.com';
    await notifyAdminNewSubscription(db(payment), 'pay-1');
    expect(send).toHaveBeenCalledTimes(1);
    const [message, options] = send.mock.calls[0];
    expect(message).toMatchObject({ to: 'support@example.com', cc: ['owner@example.com'], subject: 'New subscription: Ama Mensah, Pro' });
    expect(message.html).toContain('ama@example.com');
    expect(message.html).toContain('GHS 1,260');
    expect(options).toEqual({ idempotencyKey: 'admin-new-subscription/pay-1' });
  });

  it('says renewed for an extension', async () => {
    await notifyAdminNewSubscription(db({ ...payment, is_activating: false }), 'pay-1');
    expect(send.mock.calls[0][0].subject).toBe('Subscription renewed: Ama Mensah, Pro');
    expect(send.mock.calls[0][0].cc).toBeUndefined();
  });

  it('reports a failed send to the caller', async () => {
    send.mockResolvedValueOnce({ data: null as any, error: { message: 'domain not verified' } });
    await expect(notifyAdminNewSubscription(db(payment), 'pay-1')).rejects.toThrow('domain not verified');
  });

  it('is sent from the Paystack webhook beside the learner email', async () => {
    const { readFileSync } = await import('node:fs');
    const webhook = readFileSync('lib/paystack-webhook-processing.ts', 'utf8');
    expect(webhook).toMatch(/notifySubscriptionActivated\(db, \{ paymentId: result\.paymentId \}\)[\s\S]{0,80}notifyAdminNewSubscription\(db, result\.paymentId\)/);
  });
});
