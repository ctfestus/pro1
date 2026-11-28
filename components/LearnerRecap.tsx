'use client';

// The learner recap: a banner on the student overview, shown between the dates set on the Platform
// page, that opens a story of the learner's period (a year, a half year or custom dates), ending in
// a card they can save as a PNG and share. Also opened from the Platform page as a preview.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Sparkle, Play, Eye, X, CaretLeft, CaretRight, DownloadSimple, LinkedinLogo, Copy } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';
import { recapWording, type Recap, type RecapPeriod } from '@/lib/learner-recap';
import { buildSlides, SlideStyles, StoryCard, PostCard, SLIDE_W, SLIDE_H, POST_H, type Brand } from '@/components/LearnerRecapSlides';

const CONTROL_BLUE = '#3E93FF';
const LINKEDIN_BLUE = '#0A66C2';
export const NAVY = '#0C1A2E';
/** The banner's line, also shown in the Platform page's preview of it. */
export const BANNER_LINE = 'See the courses you finished, the certificates you earned and how you stacked up, then share your card.';
const SLIDE_MS = 5000;
/** "Later" hides the banner in this browser tab until it is closed. */
const LATER_KEY = 'learner-recap-later';

type Size = 'story' | 'post';

function useBrand(name: string | null): Brand {
  const { appName, faviconUrl, appUrl } = useTenant();
  return useMemo(() => {
    const learner = (name ?? '').trim();
    const words = learner.split(/\s+/).filter(Boolean);
    let site = '';
    try { site = new URL(appUrl).host; } catch { site = typeof window !== 'undefined' ? window.location.host : ''; }
    return {
      appName,
      iconUrl: faviconUrl,
      site: site.replace(/^www\./, ''),
      learner: learner || 'Learner',
      first: words[0] ?? '',
      initials: (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? 'L').slice(0, 2)).toUpperCase(),
    };
  }, [name, appName, faviconUrl, appUrl]);
}

/** "9 courses, 3 certificates and a 23-day streak", from whatever the learner has. */
function caption(r: Recap, b: Brand) {
  const parts = [
    r.courseCount && `${r.courseCount} ${r.courseCount === 1 ? 'course' : 'courses'}`,
    r.certCount && `${r.certCount} ${r.certCount === 1 ? 'certificate' : 'certificates'}`,
    r.experiences.length && `${r.experiences.length} ${r.experiences.length === 1 ? 'job simulation' : 'job simulations'}`,
    r.assignmentCount && `${r.assignmentCount} ${r.assignmentCount === 1 ? 'assignment' : 'assignments'}`,
    r.longestStreak > 1 && `a ${r.longestStreak}-day streak`,
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? 'time well spent learning';
  return `${recapWording(r.period, b.first).card}: ${list} on ${b.appName}.`;
}

/** The banner is a fixed navy in both themes, like the story it opens. */
export function LearnerRecapBanner({ userId, name }: { userId: string; name: string | null }) {
  const [review, setReview] = useState<Recap | null>(null);
  const [later, setLater] = useState(() => {
    try { return typeof window !== 'undefined' && window.sessionStorage.getItem(LATER_KEY) === '1'; } catch { return false; }
  });
  const [open, setOpen] = useState(false);
  const brand = useBrand(name);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/student/recap', { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!res.ok) return;
      const json = await res.json();
      if (!cancelled) setReview(json.recap ?? null);
    })().catch(() => { /* no banner when it cannot load */ });
    return () => { cancelled = true; };
  }, [userId]);

  const fan = useMemo(() => {
    if (!review) return [];
    const slides = buildSlides(review, brand, false);
    const content = slides.filter(s => s.key !== 'welcome' && s.key !== 'card');
    return [content[0] ?? slides[0], content[1] ?? slides[0], slides[slides.length - 1]];
  }, [review, brand]);

  if (!review || later) return null;
  const w = recapWording(review.period, brand.first);

  const dismiss = () => {
    try { window.sessionStorage.setItem(LATER_KEY, '1'); } catch { /* hides for this page view only */ }
    setLater(true);
  };

  return (
    <>
      <SlideStyles />
      <section className="relative grid grid-cols-1 gap-6 overflow-hidden rounded-[22px] px-5 py-6 sm:px-8 sm:py-8 lg:grid-cols-[minmax(0,1fr)_360px]"
        style={{ background: NAVY, color: '#ffffff' }} aria-label={w.label}>
        <span aria-hidden className="pointer-events-none absolute -bottom-10 right-[-20px] select-none text-[140px] font-black leading-none tracking-[-0.06em] lg:right-[300px] lg:text-[190px]"
          style={{ color: 'transparent', WebkitTextStroke: '1.5px rgba(255,255,255,0.09)', fontFamily: DISPLAY_FONT }}>{review.period.to.slice(0, 4)}</span>
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em]" style={{ color: '#F5D77A' }}>
            <Sparkle size={14} weight="fill" />{w.label}
          </span>
          <h2 className="mt-2.5 max-w-[460px] text-[30px] leading-[1.15] font-extrabold tracking-[-0.02em]" style={{ fontFamily: DISPLAY_FONT, textWrap: 'balance' }}>
            {w.heading}
          </h2>
          <p className="mt-2.5 max-w-[440px] text-[15px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.72)' }}>
            {BANNER_LINE}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl px-[18px] py-[11px] text-sm font-bold" style={{ background: CONTROL_BLUE }}>
              <Play size={17} weight="fill" />{review.period.preset === 'year' ? 'See your year' : 'See your recap'}
            </button>
            <button type="button" onClick={dismiss} className="rounded-xl px-[18px] py-[11px] text-sm font-bold" style={{ background: 'rgba(255,255,255,0.1)' }}>
              Later
            </button>
          </div>
        </div>
        {/* Three of the learner's own slides, fanned out. */}
        <div aria-hidden className="relative h-[190px] lg:h-[200px]">
          {fan.map((s, i) => (
            <div key={`${s.key}-${i}`} className="absolute left-1/2 top-1/2 h-[199px] w-[112px] overflow-hidden rounded-[14px]"
              style={{ boxShadow: '0 14px 30px -10px rgba(0,0,0,0.6)', zIndex: i === 1 ? 2 : 1, transform: ['translate(-150%, -50%) rotate(-9deg)', 'translate(-50%, -54%)', 'translate(50%, -50%) rotate(9deg)'][i] }}>
              <div style={{ transform: `scale(${112 / SLIDE_W})`, transformOrigin: '0 0' }}>{s.node}</div>
            </div>
          ))}
        </div>
      </section>
      {open && <Story r={review} b={brand} onClose={() => setOpen(false)} />}
    </>
  );
}

/** "Preview as a learner" on the Platform page: the signed-in instructor's own recap for a period,
 *  whatever the switch and show dates say. */
export function RecapPreviewButton({ period, className, style }: { period: RecapPeriod; className: string; style: CSSProperties }) {
  const [state, setState] = useState<{ recap: Recap; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const brand = useBrand(state?.name ?? null);
  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('signed out');
      const q = new URLSearchParams({ preview: '1', preset: period.preset, from: period.from, to: period.to });
      const [res, me] = await Promise.all([
        fetch(`/api/student/recap?${q}`, { headers: { Authorization: `Bearer ${session.access_token}` } }),
        supabase.from('students').select('full_name').eq('id', session.user.id).maybeSingle(),
      ]);
      const json = await res.json();
      if (!res.ok || !json.recap) throw new Error(json.error ?? 'failed');
      setState({ recap: json.recap, name: me.data?.full_name ?? '' });
    } catch (e) {
      setError(e instanceof Error && e.message !== 'failed' && e.message !== 'signed out' ? e.message : 'Could not open the preview. Please try again.');
    }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={open} disabled={busy} className={className} style={style}>
        <Eye size={16} weight="bold" />Preview as a learner
      </button>
      {error && <p role="alert" className="mt-1.5 text-xs" style={{ color: '#DC2626' }}>{error}</p>}
      {state && <Story r={state.recap} b={brand} onClose={() => setState(null)} />}
    </>
  );
}

function Story({ r, b, onClose }: { r: Recap; b: Brand; onClose: () => void }) {
  const w = recapWording(r.period, b.first);
  const slides = useMemo(() => buildSlides(r, b, true), [r, b]);
  const [idx, setIdx] = useState(0);
  const [size, setSize] = useState<Size>('story');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const bars = useRef<(HTMLElement | null)[]>([]);
  const paused = useRef(false);
  const pressedAt = useRef(0);
  const exportRef = useRef<HTMLDivElement>(null);
  const last = idx === slides.length - 1;

  const go = useCallback((i: number) => setIdx(Math.max(0, Math.min(slides.length - 1, i))), [slides.length]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(idx + 1);
      if (e.key === 'ArrowLeft') go(idx - 1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); };
  }, [go, idx, onClose]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Each slide's bar fills over five seconds, then the next slide opens; holding pauses it.
  useEffect(() => {
    bars.current.forEach((bar, j) => { if (bar) bar.style.width = j < idx ? '100%' : '0%'; });
    let raf = 0;
    let elapsed = 0;
    let prevT = performance.now();
    const frame = (now: number) => {
      if (!paused.current) elapsed += now - prevT;
      prevT = now;
      const p = Math.min(1, elapsed / SLIDE_MS);
      const bar = bars.current[idx];
      if (bar) bar.style.width = `${p * 100}%`;
      if (p >= 1) { if (idx < slides.length - 1) setIdx(idx + 1); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [idx, slides.length]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const mobile = vp.w < 640;
  // Room under the story for the share controls (two rows of buttons on a phone).
  const reserve = 190;
  const scale = Math.min((mobile ? vp.w : 420) / SLIDE_W, (vp.h - reserve - (mobile ? 0 : 32)) / SLIDE_H);
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fileBase = `${slug(b.learner) || 'my'}-${slug(w.short)}`;
  const fileName = size === 'story' ? `${fileBase}.png` : `${fileBase}-post.png`;

  const makePng = async (): Promise<Blob> => {
    const node = exportRef.current?.querySelector<HTMLElement>(`[data-card="${size}"]`);
    if (!node) throw new Error('card not rendered');
    const html2canvas = (await import('html2canvas')).default;
    await document.fonts.ready;
    const canvas = await html2canvas(node, { scale: 3, useCORS: true, backgroundColor: NAVY, width: SLIDE_W, height: size === 'story' ? SLIDE_H : POST_H });
    return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('empty image'))), 'image/png'));
  };
  const save = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const download = async () => {
    setBusy(true);
    try { save(await makePng()); setToast('Your card is saved.'); } catch { setToast('Could not make the image. Please try again.'); }
    setBusy(false);
  };

  // Phones get the share sheet with the image attached, LinkedIn among the apps. LinkedIn takes no
  // image from a link, so elsewhere the card is saved and LinkedIn opens with the caption filled in.
  const share = async () => {
    const text = caption(r, b);
    const canShareFiles = typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] });
    const tab = canShareFiles ? null : window.open('about:blank', '_blank');
    setBusy(true);
    try {
      const blob = await makePng();
      if (canShareFiles) {
        try {
          await navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })], text });
        } catch (e) {
          // Closing the sheet is fine. A refusal (Safari, when making the image took too long) saves it instead.
          if ((e as Error).name !== 'AbortError') { save(blob); setToast('Your card is saved. Add it to your post.'); }
        }
      } else {
        save(blob);
        const url = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
        if (tab) { tab.opener = null; tab.location.href = url; } else window.open(url, '_blank', 'noopener,noreferrer');
        setToast('Your card is saved. Add it to your LinkedIn post.');
      }
    } catch {
      tab?.close();
      setToast('Could not make the image. Please try again.');
    }
    setBusy(false);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(caption(r, b)); setToast('Caption copied.'); } catch { setToast(caption(r, b)); }
  };

  const onTap = (dir: -1 | 1) => {
    // A long press pauses; letting go is not a tap.
    if (performance.now() - pressedAt.current > 300) return;
    go(idx + dir);
  };

  const roundBtn = 'grid h-10 w-10 place-items-center rounded-full disabled:opacity-35';
  const actionBtn = 'inline-flex items-center justify-center gap-2 rounded-xl px-[18px] py-[11px] text-sm font-bold disabled:opacity-60';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={w.label}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center" style={{ background: mobile ? NAVY : 'rgba(5,10,20,0.92)', color: '#ffffff' }}>
      <SlideStyles />
      <div className="relative overflow-hidden" style={{ width: SLIDE_W * scale, height: SLIDE_H * scale, borderRadius: mobile ? 0 : 26, background: NAVY, boxShadow: mobile ? undefined : '0 24px 60px -24px rgba(0,0,0,0.7)' }}
        onPointerDown={() => { paused.current = true; pressedAt.current = performance.now(); }}
        onPointerUp={() => { paused.current = false; }}
        onPointerLeave={() => { paused.current = false; }}
        onPointerCancel={() => { paused.current = false; }}>
        <div style={{ width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          {last && size === 'post'
            ? <div className="flex h-full items-center" style={{ background: NAVY }}><PostCard r={r} b={b} /></div>
            : <div key={idx}>{slides[idx].node}</div>}
        </div>
        <div className="absolute inset-x-3 top-3 z-[5] flex gap-1">
          {slides.map((s, j) => (
            <i key={s.key} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.35)' }}>
              <b ref={el => { bars.current[j] = el; }} className="block h-full" style={{ width: 0, background: '#ffffff' }} />
            </i>
          ))}
        </div>
        <div className="absolute left-3.5 right-2.5 top-6 z-[5] flex items-center justify-between text-[12.5px] font-bold">
          <span className="flex items-center gap-2">
            <span className="grid h-[26px] w-[26px] place-items-center rounded-full text-[10.5px] font-extrabold" style={{ color: NAVY, background: '#ffffff' }}>{b.initials}</span>
            {r.period.preset === 'year' ? `Your ${r.period.from.slice(0, 4)}` : w.short}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-[30px] w-[30px] place-items-center"><X size={18} weight="bold" /></button>
        </div>
        <button type="button" aria-label="Previous slide" className="absolute bottom-0 left-0 top-16 z-[4] w-[38%]" onClick={() => onTap(-1)} />
        <button type="button" aria-label="Next slide" className="absolute bottom-0 right-0 top-16 z-[4] w-[38%]" onClick={() => onTap(1)} />
      </div>

      {/* On a phone, tapping the sides moves between slides, so the arrows are left out. */}
      <div className="mt-3.5 hidden items-center justify-center gap-2.5 sm:flex">
        <button type="button" className={roundBtn} style={{ background: 'rgba(255,255,255,0.12)' }} onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous"><CaretLeft size={16} weight="bold" /></button>
        <span className="min-w-16 text-center text-[13px] font-semibold tabular-nums" style={{ color: 'rgba(255,255,255,0.75)' }}>{idx + 1} of {slides.length}</span>
        <button type="button" className={roundBtn} style={{ background: 'rgba(255,255,255,0.12)' }} onClick={() => go(idx + 1)} disabled={last} aria-label="Next"><CaretRight size={16} weight="bold" /></button>
      </div>

      {last && (
        <div className="mt-3 flex flex-col items-center gap-2.5 px-4">
          <div className="inline-flex rounded-xl p-1" style={{ background: 'rgba(255,255,255,0.1)' }} role="group" aria-label="Card size">
            {(['story', 'post'] as const).map(s => (
              <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}
                className="rounded-lg px-3 py-1.5 text-[13px] font-semibold"
                style={size === s ? { background: '#ffffff', color: NAVY } : { color: 'rgba(255,255,255,0.75)' }}>
                {s === 'story' ? 'Story, 1080 x 1920' : 'Post, 1080 x 1350'}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className={actionBtn} style={{ background: CONTROL_BLUE }} onClick={download} disabled={busy}><DownloadSimple size={17} weight="bold" />Download PNG</button>
            <button type="button" className={actionBtn} style={{ background: LINKEDIN_BLUE }} onClick={share} disabled={busy}><LinkedinLogo size={17} weight="fill" />Share on LinkedIn</button>
            <button type="button" className={actionBtn} style={{ background: 'rgba(255,255,255,0.12)' }} onClick={copy}><Copy size={17} weight="bold" />Copy caption</button>
          </div>
        </div>
      )}

      {/* The cards at full design size, off screen, for the PNG. */}
      <div ref={exportRef} aria-hidden style={{ position: 'fixed', top: 0, left: -10000, zIndex: -1 }}>
        <div data-card="story"><StoryCard r={r} b={b} /></div>
        <div data-card="post"><PostCard r={r} b={b} /></div>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[110] max-w-[calc(100%-32px)] -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13.5px] font-semibold" style={{ background: '#111', color: '#ffffff' }}>
          {toast}
        </div>
      )}
    </div>,
    document.body,
  );
}
