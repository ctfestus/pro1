'use client';

/**
 * The author's preview of a product's page (app/products/preview/[id]): the same layout buyers get
 * (ProductPageView), for the last saved version in any status, with a bar saying whether the page is
 * live and, if not, what keeps it off the store. Loaded with the author's session from
 * /api/books/[id]/page-preview, which only the owning instructor or an admin may read.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CircleNotch, Eye } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { signInHref } from '@/lib/auth-redirect';
import { ProductPageView } from '@/components/books/store/ProductPageView';
import type { StoreBook, StoreBookDetail } from '@/lib/books/store';

type State =
  | { phase: 'loading' }
  | { phase: 'signedOut' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; book: StoreBookDetail; blockers: string[] };

export function ProductPreview({ id, more, appName }: {
  id: string;
  more: StoreBook[];
  appName: string;
}) {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { if (!cancelled) setState({ phase: 'signedOut' }); return; }
      try {
        const res = await fetch(`/api/books/${encodeURIComponent(id)}/page-preview`, {
          headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && json?.book) setState({ phase: 'ready', book: json.book, blockers: Array.isArray(json.blockers) ? json.blockers : [] });
        else setState({
          phase: 'error',
          message: res.status === 403 ? 'Only the product\'s creator or an admin can preview this page.'
            : res.status === 404 ? 'This product does not exist.'
            : json?.error || 'Could not load the preview.',
        });
      } catch {
        if (!cancelled) setState({ phase: 'error', message: 'Could not load the preview.' });
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  if (state.phase === 'loading') {
    return <div className="py-32 flex justify-center"><CircleNotch className="w-6 h-6 animate-spin" style={{ color: '#94a3b8' }} /></div>;
  }
  if (state.phase === 'signedOut' || state.phase === 'error') {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <p className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
          {state.phase === 'signedOut' ? 'Sign in to preview this page.' : state.message}
        </p>
        {state.phase === 'signedOut' && (
          <Link href={signInHref(`/products/preview/${id}`)} className="dp-cta mt-5" style={{ width: 'fit-content', marginInline: 'auto' }}>Sign in</Link>
        )}
      </div>
    );
  }

  const { book, blockers } = state;
  const live = blockers.length === 0;
  return (
    <>
      <div className="dp-wrap py-4">
        <div className="rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-sm"
          style={{ background: 'var(--tint)' }}>
          <p className="inline-flex items-center gap-2 font-semibold shrink-0" style={{ color: 'var(--ink)' }}>
            <Eye className="w-4 h-4" style={{ color: 'var(--muted)' }} /> Preview
          </p>
          <div className="min-w-0 flex-1" style={{ color: 'var(--body)' }}>
            {live ? (
              <p>This page is live. Buttons are off in the preview.</p>
            ) : (
              <>
                <p>Buyers cannot see this page yet. Buttons are off in the preview.</p>
                <ul className="mt-1 grid gap-0.5">
                  {blockers.map(b => <li key={b}>{b}</li>)}
                </ul>
              </>
            )}
          </div>
          {live && (
            <Link href={`/products/${encodeURIComponent(book.slug)}`} target="_blank" rel="noopener noreferrer"
              className="shrink-0 font-semibold" style={{ color: 'var(--ink)' }}>Open the live page</Link>
          )}
        </div>
      </div>
      <ProductPageView book={book} more={more.filter(b => b.id !== book.id).slice(0, 4)}
        appName={appName} shareUrl="" preview />
    </>
  );
}
