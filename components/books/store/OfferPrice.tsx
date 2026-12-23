/** Pieces of the price card shared by the live buy panel, its forms and the author's preview. */
import type { ReactNode } from 'react';
import { formatMoney, longDate } from '@/lib/books/format';
import type { ClientPrice } from '@/lib/books/pricing';

/** Free or the price now, with the currency choice beside it and, during a sale, what it saves. */
export function OfferPrice({ free, price, children }: { free: boolean; price?: ClientPrice; children?: ReactNode }) {
  if (!free && !price) return null;
  const saleEnds = longDate(price?.saleEndsAt);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="st-price" style={{ fontSize: 32, lineHeight: '40px' }}>{free || !price ? 'Free' : formatMoney(price.amount, price.currency)}</span>
        {children}
      </div>
      {!free && price?.original !== undefined && (
        <p className="st-note" style={{ marginTop: 4 }}>
          Usually <s>{formatMoney(price.original, price.currency)}</s>{' '}
          <b style={{ color: 'var(--ok)' }}>Save {formatMoney(price.original - price.amount, price.currency)}</b>{saleEnds ? ` until ${saleEnds}` : ''}
        </p>
      )}
    </div>
  );
}

export function SampleNote({ format }: { format: string }) {
  return format === 'epub' ? <p className="st-note" style={{ fontSize: 14 }}>Open the sample in an ebook app such as Apple Books or Google Play Books.</p> : null;
}

/** Puts the cursor in a form's first field as it opens, without moving the page. */
export const focusOnOpen = (el: HTMLInputElement | null) => el?.focus({ preventScroll: true });
