'use client';

/**
 * The product page's price and actions, in the card beside its title, and the bar that repeats
 * them once they have scrolled away.
 *   signed out, for sale -> Buy now with only an email (GuestBuy), or sign in
 *   signed out, free     -> Get it free with a name and email (the link is emailed), or sign in
 *   owns it             -> Download, and a link to My Books
 *   signed in, for sale -> Buy, through /api/books/checkout and Paystack
 *   free book           -> Download once signed in
 * The free sample opens for everyone, signed in or not (/api/books/[id]/sample).
 *
 * Checked in the browser, never rendered on the server: the page is cached and shared.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowSquareOut, CheckCircle, CircleNotch, DownloadSimple, Eye, Package } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { signInHref } from '@/lib/auth-redirect';
import { MenuSelect } from '@/components/MenuSelect';
import { useTheme } from '@/components/ThemeProvider';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import { downloadBook } from '@/lib/books/open-preview';
import { clearBookPage, rememberBookPage } from '@/lib/books/pending-return';
import { formatMoney, getItLabel, opensInBrowser } from '@/lib/books/format';
import { BuyBar } from '@/components/books/store/BuyBar';
import { OfferPrice, SampleNote } from '@/components/books/store/OfferPrice';
import { GuestBuy } from '@/components/books/store/GuestBuy';
import { GuestReturn } from '@/components/books/store/GuestReturn';
import { FreeClaim } from '@/components/books/store/FreeClaim';
import { PRICE_CHANGED_EVENT, useCurrentPrices } from '@/lib/books/use-current-prices';

export interface BuyPanelBook {
  id: string;
  slug: string;
  title: string;
  format: string;
  free: boolean;
  /** As shown now: the sale price while a sale is on, with the regular price as `original`. */
  prices: { currency: string; amount: number; original?: number; saleEndsAt?: string }[];
  hasSample: boolean;
}

// No token is kept here: Supabase refreshes the session while the page is open, so every request
// asks for the current one (currentToken) instead of reusing the one the page opened with.
type Viewer = { phase: 'loading' } | { phase: 'signedOut' } | { phase: 'signedIn'; owned: boolean };

async function currentToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export function BuyPanel({ book }: { book: BuyPanelBook }) {
  const C = useTheme().theme === 'dark' ? DARK_C : LIGHT_C;
  const [viewer, setViewer] = useState<Viewer>({ phase: 'loading' });
  const [currency, setCurrency] = useState(book.prices[0]?.currency ?? '');
  const [busy, setBusy] = useState<null | 'buy' | 'download' | 'sample'>(null);
  const [error, setError] = useState('');
  // The form a visitor without an account fills in, opened by the button or by the bar.
  const [formOpen, setFormOpen] = useState(false);
  const [note, setNote] = useState('');
  // Paystack sent a guest buyer back here (lib/paystack.ts paystackGuestBookCallbackUrl).
  const [guestReference, setGuestReference] = useState<string | null>(null);
  const [retryAllowed, setRetryAllowed] = useState(false);
  const allowRetry = useCallback(() => setRetryAllowed(true), []);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('guest_reference');
    if (ref && ref.startsWith('book-') && ref.length <= 100) setGuestReference(ref);
  }, []);

  const checkOwned = useCallback(async (token: string) => {
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.id)}/access`, { headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json().catch(() => ({}));
      setViewer({ phase: 'signedIn', owned: res.ok && d.owned === true });
    } catch {
      setViewer({ phase: 'signedIn', owned: false });
    }
  }, [book.id]);

  // Follows the session for as long as the page is open: signing in or out in another tab, or the
  // session ending, updates the buttons. A token refresh changes nothing visible, so it is ignored.
  useEffect(() => {
    let cancelled = false;
    const apply = (token: string | null) => {
      if (cancelled) return;
      if (!token) { setViewer({ phase: 'signedOut' }); return; }
      clearBookPage(); // they made it back to the book: nothing left to restore after sign-up
      void checkOwned(token);
    };
    currentToken().then(apply);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') apply(session?.access_token ?? null);
    });
    return () => { cancelled = true; subscription.unsubscribe(); };
  }, [checkOwned]);

  // Prices as shown now (lib/books/use-current-prices.ts).
  const prices = useCurrentPrices(book.prices);
  const price = prices.find(p => p.currency === currency) ?? prices[0];
  const backHere = `/products/${book.slug}`;

  async function buy() {
    if (viewer.phase !== 'signedIn' || !price) return;
    setError(''); setNote(''); setBusy('buy');
    try {
      const token = await currentToken();
      if (!token) { setViewer({ phase: 'signedOut' }); setError('Your session ended. Sign in again to buy.'); return; }
      const res = await fetch('/api/books/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bookId: book.id, currency: price.currency, expectedAmount: price.amount }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.authorizationUrl) { window.location.href = d.authorizationUrl; return; }
      if (res.ok && d.status === 'paid') { setViewer({ phase: 'signedIn', owned: true }); setNote('You already paid for this product. It is in My Products.'); return; }
      if (res.ok && d.status) { setNote('A payment for this product is already being checked. See My Products for its status.'); return; }
      if (res.status === 409 && d.priceChanged && d.price && typeof d.price.amount === 'number') {
        window.dispatchEvent(new CustomEvent(PRICE_CHANGED_EVENT, { detail: d.price }));
        setNote('The price has changed. Check the new price and press Buy again.');
        return;
      }
      if (res.status === 409 && /already have/i.test(d.error ?? '')) { setViewer({ phase: 'signedIn', owned: true }); return; }
      if (res.status === 401) { setViewer({ phase: 'signedOut' }); throw new Error('Your session ended. Sign in again to buy.'); }
      throw new Error(d.error || 'Could not start the checkout.');
    } catch (e: any) {
      setError(e?.message || 'Could not start the checkout.');
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    setError(''); setBusy('download');
    try {
      await downloadBook(book.id, book.format);
    } catch (e: any) {
      setError(e?.message || 'Could not download the product.');
    } finally {
      setBusy(null);
    }
  }

  async function openSample() {
    setError(''); setBusy('sample');
    // PDF and HTML open in a new tab, opened inside the click so a popup blocker allows it; other
    // formats download.
    const tab = opensInBrowser(book.format) ? window.open('', '_blank') : null;
    if (tab) tab.opener = null;
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.id)}/sample`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.url) throw new Error(d.error || 'Could not open the sample.');
      if (tab) tab.location.href = d.url;
      else window.location.href = d.url;
    } catch (e: any) {
      tab?.close();
      setError(e?.message || 'Could not open the sample.');
    } finally {
      setBusy(null);
    }
  }

  const signedOut = viewer.phase === 'signedOut';
  const owned = viewer.phase === 'signedIn' && viewer.owned;
  // Free for everyone signed in; the access check says otherwise only if it failed.
  const ready = owned || (viewer.phase === 'signedIn' && book.free);
  // Back from Paystack: the return message handles it; no second Buy while it confirms.
  const returning = signedOut && !book.free && !!guestReference && !retryAllowed;
  const onSale = book.free || !!price;
  const GetIcon = book.format === 'link' ? ArrowSquareOut : DownloadSimple;
  const spinner = <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />;

  const act = () => { if (ready) void download(); else if (signedOut) setFormOpen(true); else void buy(); };
  const fromBar = () => {
    document.getElementById('buy')?.scrollIntoView({ block: 'center' });
    act();
  };
  const ticks = ready ? []
    : signedOut || viewer.phase === 'loading' ? [book.format === 'link' ? 'Link sent to your email' : 'Download link sent to your email', 'No account needed', 'Yours to keep']
    : ['Saved in My Products', 'Yours to keep'];

  return (
    <>
      {guestReference && <GuestReturn reference={guestReference} primaryColor="#3E93FF" onRetryAllowed={allowRetry} />}
      {owned && !book.free ? <p className="st-price" style={{ fontSize: 22, lineHeight: '28px' }}>You own this product</p> : (
        <OfferPrice free={book.free} price={price}>
          {prices.length > 1 && (
            <MenuSelect label="Currency" C={C} className="!rounded-lg" value={currency} onChange={setCurrency}
              options={prices.map(p => ({ value: p.currency, label: p.currency }))} />
          )}
        </OfferPrice>
      )}

      <div id="buy" className="grid gap-2.5 empty:hidden">
        {viewer.phase === 'loading' ? (
          <button type="button" disabled aria-label="Loading" className="dp-second">{spinner}</button>
        ) : returning || !onSale && !owned ? null : ready ? (
          <>
            <button type="button" onClick={download} disabled={busy === 'download'} className="dp-cta" style={{ gap: 8 }}>
              {busy === 'download' ? spinner : <GetIcon size={18} weight="bold" aria-hidden="true" />}{getItLabel(book.format)}
            </button>
            {owned && <Link href="/student#products" className="dp-second"><Package size={18} aria-hidden="true" />Open My Products</Link>}
          </>
        ) : signedOut && formOpen ? (
          // No account needed: the link is emailed, so only the owner of the address gets it.
          book.free ? <FreeClaim bookId={book.id} /> : <GuestBuy bookId={book.id} price={price} />
        ) : (
          <button type="button" onClick={act} disabled={busy === 'buy'} className="dp-cta" style={{ gap: 8 }}>
            {busy === 'buy' && spinner}{book.free ? 'Get it free' : 'Buy now'}
          </button>
        )}
        {book.hasSample && !owned && !formOpen && (
          <button type="button" onClick={openSample} disabled={busy === 'sample'} className="dp-second">
            {busy === 'sample' ? spinner : opensInBrowser(book.format) ? <Eye size={18} aria-hidden="true" /> : <DownloadSimple size={18} aria-hidden="true" />}
            {opensInBrowser(book.format) ? 'Read free sample' : 'Download free sample'}
          </button>
        )}
      </div>

      {note && <p className="st-note" role="status">{note}</p>}
      {error && <p className="st-error" role="alert">{error}</p>}
      {signedOut && onSale && !returning && (
        // For buyers who would rather keep it in My Products.
        <p className="st-note">
          Have an account? <Link href={signInHref(backHere)} onClick={() => rememberBookPage(book.slug)}>Sign in</Link>{book.free ? ' to download it now.' : ''}
        </p>
      )}
      {book.hasSample && !owned && <SampleNote format={book.format} />}
      {ticks.length > 0 && <Ticks lines={ticks} />}

      {viewer.phase !== 'loading' && !returning && (onSale || owned) && (
        <BuyBar title={book.title} label={ready ? getItLabel(book.format) : book.free ? 'Get it free' : 'Buy now'} onClick={fromBar}
          price={owned && !book.free ? 'You own this product' : book.free ? 'Free' : formatMoney(price.amount, price.currency)} />
      )}
    </>
  );
}

export function Ticks({ lines }: { lines: string[] }) {
  return (
    <ul className="dp-ticks">
      {lines.map(line => <li key={line}><CheckCircle weight="fill" size={20} color="#16A34A" style={{ flex: 'none' }} aria-hidden="true" />{line}</li>)}
    </ul>
  );
}
