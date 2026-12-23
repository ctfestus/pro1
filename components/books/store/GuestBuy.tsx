'use client';

/**
 * Buying a product without an account (signed-out visitors). The buyer gives their full name and
 * email, pays on Paystack and comes back to this product's page, where GuestReturn collects the download.
 * The return code for the checkout stays in this browser (lib/books/guest-checkout-store.ts).
 */
import { useState } from 'react';
import { CircleNotch } from '@phosphor-icons/react';
import { formatMoney, isEmail } from '@/lib/books/format';
import { focusOnOpen } from '@/components/books/store/OfferPrice';
import { latestGuestCheckout, rememberGuestCheckout } from '@/lib/books/guest-checkout-store';
import { PRICE_CHANGED_EVENT } from '@/lib/books/use-current-prices';

export function GuestBuy({ bookId, price }: { bookId: string; price: { currency: string; amount: number } }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setNote('');
    const fullName = name.replace(/\s+/g, ' ').trim();
    const clean = email.trim().toLowerCase();
    if (!fullName) { setError('Enter your full name.'); return; }
    if (!isEmail(clean)) { setError('Enter a valid email address.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/books/guest-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId, name: fullName, email: clean, currency: price.currency, expectedAmount: price.amount,
          resume: latestGuestCheckout(bookId, clean),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.reference && d.returnCode) {
        rememberGuestCheckout(d.reference, { code: d.returnCode, bookId, email: clean });
        if (d.authorizationUrl) { window.location.href = d.authorizationUrl; return; }
        // Already paid on an earlier attempt from this browser: collect it here.
        window.location.href = `${window.location.pathname}?guest_reference=${encodeURIComponent(d.reference)}`;
        return;
      }
      if (res.status === 409 && d.priceChanged && d.price && typeof d.price.amount === 'number') {
        window.dispatchEvent(new CustomEvent(PRICE_CHANGED_EVENT, { detail: d.price }));
        setNote('The price has changed. Check the new price and press Pay again.');
        return;
      }
      throw new Error(d.error || 'Could not start the checkout.');
    } catch (err: any) {
      setError(err?.message || 'Could not start the checkout.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={pay} noValidate className="st-form">
      <label>Full name<input ref={focusOnOpen} type="text" autoComplete="name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      {note && <p className="st-note" role="status">{note}</p>}
      {error && <p className="st-error" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="dp-cta" style={{ gap: 8 }}>
        {busy && <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />}Pay {formatMoney(price.amount, price.currency)}
      </button>
    </form>
  );
}
