'use client';

// The price of a locked certification, in its side column: the same offer the course, path and
// experience pages show (components/public-page/offer), in a card of its own.

import { DetailStyles } from '@/components/public-page/style';
import { planOffer } from '@/components/public-page/offer';
import type { UnlockInfo } from '@/lib/unlock-pricing';

export function CertificationPriceCard({ itemId, unlock, paystackEnabled, dark }: {
  itemId: string;
  unlock: UnlockInfo;
  paystackEnabled: boolean;
  dark: boolean;
}) {
  const offer = planOffer({ kind: 'certification', itemId, unlock, paystackEnabled });
  if (!offer) return null;
  return (
    <div className={`dp${dark ? ' dp-dark' : ''}`} style={{ background: 'var(--card)', boxShadow: 'var(--shadow)', borderRadius: 12, overflow: 'hidden' }}>
      <DetailStyles />
      {offer.ribbon && <span className="dp-ribbon" style={{ display: 'inline-block', marginTop: 16 }}>{offer.ribbon}</span>}
      <div className="dp-offer" style={{ paddingBottom: 24 }}>{offer.body}</div>
    </div>
  );
}
