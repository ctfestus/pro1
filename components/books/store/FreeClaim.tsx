'use client';

/**
 * "Get it free" for a visitor without an account: their full name and email, and the download link
 * is emailed to them (/api/books/free-claim). Nothing to download is shown on screen, so the file
 * only reaches the owner of the address.
 */
import { useState } from 'react';
import { CircleNotch, EnvelopeSimple } from '@phosphor-icons/react';
import { isEmail } from '@/lib/books/format';
import { focusOnOpen } from '@/components/books/store/OfferPrice';

export function FreeClaim({ bookId }: { bookId: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const fullName = name.replace(/\s+/g, ' ').trim();
    const clean = email.trim().toLowerCase();
    if (!fullName) { setError('Enter your full name.'); return; }
    if (!isEmail(clean)) { setError('Enter a valid email address.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/books/free-claim', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookId, name: fullName, email: clean }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Could not send the download link. Try again.');
      setSentTo(clean);
    } catch (err: any) {
      setError(err?.message || 'Could not send the download link. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div className="st-box flex items-start gap-3" role="status">
        <EnvelopeSimple size={22} weight="fill" color="#16A34A" className="shrink-0" aria-hidden="true" />
        <p style={{ minWidth: 0, overflowWrap: 'anywhere' }}>The download link has been sent to <b>{sentTo}</b>. If you do not see it within a minute, check your spam folder.</p>
      </div>
    );
  }

  return (
    <form onSubmit={send} noValidate className="st-form">
      <label>Full name<input ref={focusOnOpen} type="text" autoComplete="name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      {error && <p className="st-error" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="dp-cta" style={{ gap: 8 }}>
        {busy && <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />}Email me the link
      </button>
    </form>
  );
}
