'use client';

/**
 * The price and the main button again, in a bar at the bottom, while the card's own are out of
 * reach (useOfferBar). It is drawn in the slot StoreShell leaves at the end of the page: inside the
 * sticky card it would sit under the sections that follow.
 */
import { createPortal } from 'react-dom';
import { useOfferBar } from '@/components/public-page/SectionTabs';

export const BAR_SLOT = 'store-bar';

export function BuyBar({ title, price, label, onClick }: { title: string; price: string; label: string; onClick?: () => void }) {
  const shown = useOfferBar('buy');
  const slot = shown ? document.getElementById(BAR_SLOT) : null;
  return slot && createPortal(
    <>
      {/* Room for the last lines of the footer above the bar. */}
      <div aria-hidden="true" style={{ height: 72, background: 'var(--foot)' }} />
      <div className="dp-bottombar">
        <div className="dp-wrap">
          <span style={{ minWidth: 0 }}>
            <span className="block truncate" style={{ fontSize: 17, lineHeight: '22px', fontWeight: 700 }}>{price}</span>
            <span className="block truncate" style={{ fontSize: 14, lineHeight: '20px', color: 'var(--muted)' }}>{title}</span>
          </span>
          <button type="button" className="dp-cta" aria-disabled={!onClick} onClick={onClick}>{label}</button>
        </div>
      </div>
    </>, slot);
}
