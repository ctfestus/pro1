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
import { buildSlides, SlideStyles, StoryCard, PostCard, LandscapeCard, SLIDE_W, SLIDE_H, POST_H, LAND_W, LAND_H, type Brand } from '@/components/LearnerRecapSlides';

const CONTROL_BLUE = '#3E93FF';
const LINKEDIN_BLUE = '#0A66C2';
export const NAVY = '#0C1A2E';
/** The banner's line, also shown in the Platform page's preview of it. */
export const BANNER_LINE = 'See the courses you finished, the certificates you earned and how you stacked up, then share your card.';
const SLIDE_MS = 5000;
/** "Later" hides the banner in this browser tab until it is closed. */
const LATER_KEY = 'learner-recap-later';

type Size = 'story' | 'post' | 'landscape';
/** The card sizes, and what each image measures once saved (3x the design size). */
const SIZES: { id: Size; label: string; px: string; use: string; w: number; h: number; shape: [number, number] }[] = [
  { id: 'story', label: 'Story', px: '1080 x 1920', use: 'WhatsApp Status, Instagram Stories', w: SLIDE_W, h: SLIDE_H, shape: [16, 28] },
  { id: 'post', label: 'Post', px: '1080 x 1350', use: 'LinkedIn and Instagram posts', w: SLIDE_W, h: POST_H, shape: [26, 32] },
  { id: 'landscape', label: 'Landscape', px: '1200 x 627', use: 'LinkedIn, X and Facebook feeds', w: LAND_W, h: LAND_H, shape: [46, 24] },
];

/** html2canvas puts each line of text at the top of its box plus a baseline it measures once per
 *  font, which can land several pixels below where the browser puts it (more for big, tightly set
 *  text). In the copy it draws, shift each run of text by the difference, so the saved image
 *  matches the screen: text level with logos and icons, initials centred in their circle. */
function alignText(root: HTMLElement) {
  const copy = root.ownerDocument;
  const measured = new Map<string, number>();
  // The same measurement html2canvas makes (FontMetrics.parseMetrics), in the same document.
  const drawnBaseline = (family: string, size: string) => {
    const key = `${family}|${size}`;
    if (!measured.has(key)) {
      const box = document.createElement('div');
      const run = document.createElement('span');
      const img = document.createElement('img');
      box.style.cssText = 'visibility:hidden;margin:0;padding:0;white-space:nowrap';
      run.style.cssText = 'margin:0;padding:0';
      for (const el of [box, run]) { el.style.fontFamily = family; el.style.fontSize = size; }
      run.textContent = 'Hidden Text';
      img.width = 1; img.height = 1;
      img.style.cssText = 'margin:0;padding:0;vertical-align:baseline';
      box.append(run, img);
      document.body.appendChild(box);
      measured.set(key, img.offsetTop - run.offsetTop + 2);
      box.remove();
    }
    return measured.get(key)!;
  };
  const walker = copy.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    const style = copy.defaultView!.getComputedStyle(text.parentElement!);
    const wrap = copy.createElement('span');
    wrap.style.position = 'relative';
    text.replaceWith(wrap);
    wrap.appendChild(text);
    const marker = copy.createElement('span');
    marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    wrap.prepend(marker);
    const range = copy.createRange();
    range.selectNodeContents(text);
    const top = range.getClientRects()[0]?.top;
    const baseline = marker.getBoundingClientRect().bottom;
    marker.remove();
    if (top !== undefined) wrap.style.top = `${baseline - top - drawnBaseline(style.fontFamily, style.fontSize)}px`;
  }
}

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
  const stills = useMemo(() => buildSlides(r, b, false), [r, b]);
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

  const chosen = SIZES.find(s => s.id === size)!;
  // The last slide takes the shape of the chosen card; every other slide is a story slide.
  const shown = last ? chosen : { w: SLIDE_W, h: SLIDE_H };
  // On a computer the buttons sit beside the slide and it uses the screen's height; on smaller
  // screens they sit under it. Room is kept for the bar above the slide (progress, name, Close).
  const wide = vp.w >= 900;
  const boxW = wide ? Math.min(720, vp.w - 32 - (2 * 42 + 300 + 3 * 20)) : vp.w - 32;
  const boxH = vp.h - (wide ? 110 : last ? 290 : 156);
  const scale = Math.max(0.3, Math.min(1.5, boxW / shown.w, boxH / shown.h));
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fileBase = `${slug(b.learner) || 'my'}-${slug(w.short)}`;

  /** Draws the card in the chosen size, or this slide, as a PNG at 3x. */
  const makePng = async (what: Size | 'slide'): Promise<{ blob: Blob; name: string }> => {
    const node = exportRef.current?.querySelector<HTMLElement>(`[data-card="${what}"]`);
    if (!node) throw new Error('not rendered');
    const dims = what === 'slide' ? { w: SLIDE_W, h: SLIDE_H } : SIZES.find(s => s.id === what)!;
    const html2canvas = (await import('html2canvas')).default;
    await document.fonts.ready;
    const canvas = await html2canvas(node, {
      scale: 3, useCORS: true, backgroundColor: NAVY, width: dims.w, height: dims.h,
      onclone: (_doc, el) => alignText(el),
    });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(out => (out ? resolve(out) : reject(new Error('empty image'))), 'image/png'));
    const name = what === 'story' ? `${fileBase}.png` : `${fileBase}-${what === 'slide' ? slides[idx].key : what}.png`;
    return { blob, name };
  };
  const save = ({ blob, name }: { blob: Blob; name: string }) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const download = async (what: Size | 'slide') => {
    setBusy(true);
    try { save(await makePng(what)); setToast(what === 'slide' ? 'This slide is saved.' : 'Your card is saved.'); } catch { setToast('Could not make the image. Please try again.'); }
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
      const png = await makePng(size);
      if (canShareFiles) {
        try {
          await navigator.share({ files: [new File([png.blob], png.name, { type: 'image/png' })], text });
        } catch (e) {
          // Closing the sheet is fine. A refusal (Safari, when making the image took too long) saves it instead.
          if ((e as Error).name !== 'AbortError') { save(png); setToast('Your card is saved. Add it to your post.'); }
        }
      } else {
        save(png);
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

  const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-40';
  const ghost = { background: 'rgba(255,255,255,0.12)' };
  const dim = { color: 'rgba(255,255,255,0.7)' };
  const arrow = (dir: -1 | 1) => (
    <button type="button" onClick={() => go(idx + dir)} disabled={dir < 0 ? idx === 0 : last} aria-label={dir < 0 ? 'Previous' : 'Next'}
      className="grid h-[42px] w-[42px] flex-shrink-0 place-items-center rounded-full disabled:opacity-30" style={ghost}>
      {dir < 0 ? <CaretLeft size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
    </button>
  );
  // The sizes as pictures of each shape: a list with where each is used beside the slide, a row of three under it.
  const sizePicker = (
    <div className={wide ? 'grid gap-2' : 'grid grid-cols-3 gap-1.5'} role="group" aria-label="Card size">
      {SIZES.map(s => {
        const on = size === s.id;
        return (
          <button key={s.id} type="button" aria-pressed={on} onClick={() => setSize(s.id)}
            className={wide ? 'grid grid-cols-[54px_minmax(0,1fr)] items-center gap-3 rounded-[14px] px-3 py-2.5 text-left' : 'grid justify-items-center gap-1 rounded-[14px] px-1.5 py-2 text-center'}
            style={{ background: on ? 'rgba(62,147,255,0.16)' : 'rgba(255,255,255,0.08)', boxShadow: `inset 0 0 0 2px ${on ? CONTROL_BLUE : 'transparent'}` }}>
            <span className={`grid place-items-center ${wide ? 'h-[46px]' : 'h-[34px]'}`}>
              <i className="block rounded" style={{ width: s.shape[0], height: s.shape[1], background: on ? CONTROL_BLUE : 'rgba(255,255,255,0.85)' }} />
            </span>
            <span>
              <b className={`block ${wide ? 'text-sm' : 'text-[12.5px]'}`}>{s.label}</b>
              <small className={`block leading-snug ${wide ? 'text-xs' : 'text-[10.5px]'}`} style={{ color: 'rgba(255,255,255,0.65)' }}>
                {s.px}{wide && <><br />{s.use}</>}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
  const downloadCard = <button type="button" className={btn} style={{ background: CONTROL_BLUE }} onClick={() => download(size)} disabled={busy}><DownloadSimple size={17} weight="bold" />Download {chosen.label.toLowerCase()}, {chosen.px}</button>;
  const shareButton = <button type="button" className={btn} style={{ background: LINKEDIN_BLUE }} onClick={share} disabled={busy} aria-label="Share on LinkedIn"><LinkedinLogo size={17} weight="fill" />{wide ? 'Share on LinkedIn' : 'LinkedIn'}</button>;
  const copyButton = <button type="button" className={btn} style={ghost} onClick={copy} aria-label="Copy caption"><Copy size={17} weight="bold" />{wide ? 'Copy caption' : 'Caption'}</button>;
  const skip = <button type="button" className={btn} style={ghost} onClick={() => go(slides.length - 1)}>Skip to my card{wide && <CaretRight size={15} weight="bold" />}</button>;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={w.label}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4" style={{ background: wide ? 'rgba(5,10,20,0.94)' : NAVY, color: '#ffffff' }}>
      <SlideStyles />
      <div className={wide ? 'flex items-center gap-5' : 'flex w-full max-w-[480px] flex-col gap-3'}>
        {wide && arrow(-1)}
        <div className="flex flex-col gap-2.5" style={{ width: wide ? Math.max(shown.w * scale, 320) : '100%' }}>
          {/* Above the slide, not on it, so it never covers the slide. */}
          <div className="flex gap-1">
            {slides.map((s, j) => (
              <i key={s.key} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.3)' }}>
                <b ref={el => { bars.current[j] = el; }} className="block h-full" style={{ width: 0, background: '#ffffff' }} />
              </i>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-[13px] font-bold">
            <span className="flex min-w-0 items-center gap-2">
              <span className="grid h-[26px] w-[26px] flex-shrink-0 place-items-center rounded-full text-[10.5px] font-extrabold" style={{ color: NAVY, background: '#ffffff' }}>{b.initials}</span>
              <span className="truncate">{r.period.preset === 'year' ? `Your ${r.period.from.slice(0, 4)}` : w.short}</span>
            </span>
            <span className="flex flex-shrink-0 items-center gap-1">
              {!wide && !last && (
                <button type="button" onClick={() => download('slide')} disabled={busy} aria-label="Save this slide"
                  className="inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[12.5px]" style={{ background: 'rgba(255,255,255,0.14)' }}>
                  <DownloadSimple size={15} weight="bold" />Save
                </button>
              )}
              <button type="button" onClick={onClose} aria-label="Close" className="grid h-[30px] w-[30px] place-items-center"><X size={18} weight="bold" /></button>
            </span>
          </div>
          <div className="flex justify-center">
            <div className="relative overflow-hidden rounded-[22px]"
              style={{ width: shown.w * scale, height: shown.h * scale, background: NAVY, boxShadow: '0 24px 60px -24px rgba(0,0,0,0.7)' }}
              onPointerDown={() => { paused.current = true; pressedAt.current = performance.now(); }}
              onPointerUp={() => { paused.current = false; }}
              onPointerLeave={() => { paused.current = false; }}
              onPointerCancel={() => { paused.current = false; }}>
              <div style={{ width: shown.w, height: shown.h, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
                {last
                  ? size === 'story' ? <StoryCard r={r} b={b} /> : size === 'post' ? <PostCard r={r} b={b} /> : <LandscapeCard r={r} b={b} />
                  : <div key={idx}>{slides[idx].node}</div>}
              </div>
              <button type="button" aria-label="Previous slide" className="absolute inset-y-0 left-0 w-[38%]" onClick={() => onTap(-1)} />
              <button type="button" aria-label="Next slide" className="absolute inset-y-0 right-0 w-[38%]" onClick={() => onTap(1)} />
            </div>
          </div>
        </div>
        {wide && arrow(1)}

        {wide ? (
          <div className="flex w-[300px] flex-col gap-3">
            <span className="text-[13px] font-semibold" style={dim}>Slide {idx + 1} of {slides.length}: {slides[idx].title}</span>
            {last ? (
              <>
                <p className="mt-1 text-[15px] font-extrabold">Choose a size</p>
                {sizePicker}
                {downloadCard}{shareButton}{copyButton}
              </>
            ) : (
              <>
                <button type="button" className={btn} style={{ background: CONTROL_BLUE }} onClick={() => download('slide')} disabled={busy}><DownloadSimple size={17} weight="bold" />Save this slide</button>
                {skip}
                <p className="text-[12.5px] leading-relaxed" style={dim}>Saves this slide as a 1080 x 1920 image. Your card, in three sizes with sharing, is the last slide.</p>
              </>
            )}
          </div>
        ) : last ? (
          <div className="flex flex-col gap-2">
            {sizePicker}
            {downloadCard}
            <div className="grid grid-cols-2 gap-2">{shareButton}{copyButton}</div>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_1.6fr_1fr] gap-2">
            <button type="button" className={btn} style={ghost} onClick={() => go(idx - 1)} disabled={idx === 0}><CaretLeft size={15} weight="bold" />Back</button>
            {skip}
            <button type="button" className={btn} style={ghost} onClick={() => go(idx + 1)}>Next<CaretRight size={15} weight="bold" /></button>
          </div>
        )}
      </div>

      {/* The cards, and this slide without its animation, at full design size, off screen, for the PNG. */}
      <div ref={exportRef} aria-hidden style={{ position: 'fixed', top: 0, left: -10000, zIndex: -1 }}>
        <div data-card="story"><StoryCard r={r} b={b} /></div>
        <div data-card="post"><PostCard r={r} b={b} /></div>
        <div data-card="landscape"><LandscapeCard r={r} b={b} /></div>
        {!last && <div data-card="slide">{stills[idx].node}</div>}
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
