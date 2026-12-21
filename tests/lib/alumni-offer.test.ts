// The alumni offer (migration 264): a percentage off an alumnus's first subscription payment, for
// 30 days after their move to the alumni cohort, never stacked with a plan's own promotion.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALUMNI_OFFER_LABEL, alumniOfferEndsAt, loadAlumniOffer, withAlumniOffer } from '@/lib/alumni-offer';
import { effectiveSubscriptionPrice } from '@/lib/subscription-discount';
import { makeSupabaseStub } from '../helpers/supabaseStub';

const NOW = new Date('2027-01-10T06:00:00Z');
const MOVED = '2027-01-04T06:00:00Z';

function db({ percent = 20 as number | null, movedAt = MOVED as string | null, paymentsSince = 0 } = {}) {
  return makeSupabaseStub({
    payment_config: { data: { alumni_discount_percent: percent }, error: null },
    bootcamp_graduations: { data: movedAt ? { moved_at: movedAt } : null, error: null },
    subscription_payments: { data: null, count: paymentsSince, error: null },
  }) as any;
}

describe('loadAlumniOffer', () => {
  it('is open for 30 days from the move', async () => {
    expect(alumniOfferEndsAt(MOVED)).toBe('2027-02-03T06:00:00.000Z');
    expect(await loadAlumniOffer(db(), 's1', NOW)).toEqual({ percent: 20, endsAt: '2027-02-03T06:00:00.000Z' });
  });

  it('is closed with no rate set, before any move, or once the 30 days are over', async () => {
    expect(await loadAlumniOffer(db({ percent: null }), 's1', NOW)).toBeNull();
    expect(await loadAlumniOffer(db({ movedAt: null }), 's1', NOW)).toBeNull();
    expect(await loadAlumniOffer(db(), 's1', new Date('2027-02-03T06:00:00Z'))).toBeNull();
  });

  it('covers the first payment only: closed once a subscription payment is recorded after the move', async () => {
    expect(await loadAlumniOffer(db({ paymentsSince: 1 }), 's1', NOW)).toBeNull();
  });

  it('fails loudly when it cannot tell, rather than guessing a price', async () => {
    const broken = makeSupabaseStub({ payment_config: { data: null, error: { message: 'connection reset' } } }) as any;
    await expect(loadAlumniOffer(broken, 's1', NOW)).rejects.toMatchObject({ message: 'connection reset' });
  });
});

describe('withAlumniOffer', () => {
  const offer = { percent: 20, endsAt: '2027-02-03T06:00:00.000Z' };

  it('takes the offer off the list price and labels it', () => {
    const price = withAlumniOffer(effectiveSubscriptionPrice(990, null), offer, NOW);
    expect(price).toMatchObject({ amount: 792, listAmount: 990, discountType: 'percentage', discountValue: 20, discountAmount: 198, discountLabel: ALUMNI_OFFER_LABEL });
    expect((price as any).discountEndsAt).toBe(offer.endsAt);
  });

  it('gives the better of the plan promotion and the offer, never both', () => {
    const smaller = withAlumniOffer(effectiveSubscriptionPrice(99, { discount_type: 'percentage', discount_value: 5 }), offer, NOW);
    expect(smaller).toMatchObject({ amount: 79.2, discountValue: 20 });
    const larger = withAlumniOffer(effectiveSubscriptionPrice(99, { discount_type: 'percentage', discount_value: 30, discount_label: 'Black Friday' }), offer, NOW);
    expect(larger).toMatchObject({ amount: 69.3, discountValue: 30, discountLabel: 'Black Friday' });
  });

  it('leaves the price alone with no offer', () => {
    const price = effectiveSubscriptionPrice(99, null);
    expect(withAlumniOffer(price, null, NOW)).toBe(price);
  });
});

describe('migration 264', () => {
  it('stores one rate, above 0 and below 100, and is mirrored in the fresh schema', () => {
    const sql = readFileSync('migrations/264_alumni_discount.sql', 'utf8');
    const schema = readFileSync('festman-fresh-schema.sql', 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS alumni_discount_percent numeric(5,2);');
    expect(sql).toContain('CHECK (alumni_discount_percent IS NULL OR (alumni_discount_percent > 0 AND alumni_discount_percent < 100))');
    expect(schema).toContain('alumni_discount_percent numeric(5,2),');
    expect(schema).toContain('CHECK (alumni_discount_percent IS NULL OR (alumni_discount_percent > 0 AND alumni_discount_percent < 100))');
  });
});
