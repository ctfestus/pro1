'use client';

/**
 * Welcome card for visitors redirected from the old platform's domain. next.config.ts sends that
 * domain here with ?from=old-site; this reads the flag once, keeps it for the browser session so
 * the card survives clicking through to sign-up, and drops it from the address bar. Closing the
 * card ends it for the session. Visitors who did not come from the old domain never see it.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from '@phosphor-icons/react';
import { useC } from '@/lib/theme';

const KEY = 'old-site-notice';
const BLUE = '#3E93FF';
// The card only ever shows on the old festman.io traffic, so its contact is that tenant's own.
const WHATSAPP = 'https://wa.me/233541239290';

export default function OldSiteNotice() {
  const C = useC();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('from') === 'old-site') {
      if (sessionStorage.getItem(KEY) !== 'closed') sessionStorage.setItem(KEY, 'show');
      url.searchParams.delete('from');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    // sessionStorage exists only in the browser, so the first render (server and hydration) is closed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(sessionStorage.getItem(KEY) === 'show');
  }, []);

  if (!open) return null;

  const text = { margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, color: C.muted };

  const close = () => {
    sessionStorage.setItem(KEY, 'closed');
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-label="We have moved to a new platform"
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        zIndex: 70,
        width: 'min(920px, calc(100vw - 20px))',
        padding: '16px 52px 16px 20px',
        borderRadius: 16,
        background: C.card,
        color: C.text,
        boxShadow: '0 12px 40px rgba(0,0,0,0.18)',
        boxSizing: 'border-box',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '12px 24px',
      }}
    >
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        style={{
          position: 'absolute', top: 10, right: 10, width: 32, height: 32, borderRadius: 8,
          border: 'none', background: 'transparent', color: C.muted, cursor: 'pointer',
          display: 'grid', placeItems: 'center',
        }}
      >
        <X size={18} />
      </button>

      <div style={{ flex: '1 1 420px' }}>
        <div style={{ fontSize: 17, fontWeight: 700, fontFamily: 'var(--platform-heading-font)' }}>
          We Have Moved to a New Platform!
        </div>
        <p style={text}>
          You are on our new platform <strong style={{ color: C.text }}>festman.app</strong>. Accounts
          from our old platform (festman.io) were not transferred.
        </p>
        <p style={text}>
          <strong style={{ color: C.text }}>Already a student?</strong> Sign up using the same email
          address you used on festman.io.
        </p>
        <p style={text}>
          <strong style={{ color: C.text }}>Purchased a course?</strong> Contact our team on{' '}
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontWeight: 600 }}>
            WhatsApp 0541239290
          </a>{' '}
          to restore your course access.
        </p>
      </div>

      <Link
        href="/auth?mode=signup"
        onClick={close}
        style={{
          flex: 'none', padding: '11px 24px', borderRadius: 10,
          background: BLUE, color: 'white', fontSize: 14, fontWeight: 700, textDecoration: 'none',
        }}
      >
        Sign up
      </Link>
    </div>
  );
}
