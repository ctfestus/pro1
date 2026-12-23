'use client';

/**
 * The buy area as a visitor without an account sees it (BuyPanel's signed-out view), for the
 * author's page preview: the same price, buttons and sign-in line, but nothing can be clicked
 * through, so a preview never starts a checkout, a free claim or a sample download.
 */
import { DownloadSimple, Eye } from '@phosphor-icons/react';
import { BuyBar } from '@/components/books/store/BuyBar';
import { Ticks } from '@/components/books/store/BuyPanel';
import { OfferPrice, SampleNote } from '@/components/books/store/OfferPrice';
import { formatMoney, opensInBrowser } from '@/lib/books/format';
import type { StoreBook } from '@/lib/books/store';

const OFF = { type: 'button', 'aria-disabled': true, title: 'Buttons do not work in the preview.', style: { cursor: 'default' } } as const;

export function PreviewBuyPanel({ book }: { book: StoreBook }) {
  const price = book.prices[0];
  const label = book.free ? 'Get it free' : 'Buy now';
  const SampleIcon = opensInBrowser(book.format) ? Eye : DownloadSimple;
  if (!book.free && !price) return null;
  return (
    <>
      <OfferPrice free={book.free} price={price}>
        {book.prices.length > 1 && <span className="dp-tag">{price.currency}</span>}
      </OfferPrice>
      <div id="buy" className="grid gap-2.5">
        <button {...OFF} className="dp-cta">{label}</button>
        {book.hasSample && (
          <button {...OFF} className="dp-second"><SampleIcon size={18} aria-hidden="true" />{opensInBrowser(book.format) ? 'Read free sample' : 'Download free sample'}</button>
        )}
      </div>
      <p className="st-note">Have an account? <b style={{ color: 'var(--ink)' }}>Sign in</b>{book.free ? ' to download it now.' : ''}</p>
      {book.hasSample && <SampleNote format={book.format} />}
      <Ticks lines={[book.format === 'link' ? 'Link sent to your email' : 'Download link sent to your email', 'No account needed', 'Yours to keep']} />
      <BuyBar title={book.title} price={book.free ? 'Free' : formatMoney(price.amount, price.currency)} label={label} />
    </>
  );
}
