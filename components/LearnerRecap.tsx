'use client';

// The learner recap: a banner on the student overview, shown between the dates set on the Platform
// page, that opens a story of the learner's period (a year, a half year or custom dates), ending in
// a card they can save as a PNG and share. Also opened from the Platform page as a preview.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Sparkle, Play, Pause, Eye, X, CaretLeft, CaretRight, DownloadSimple, Copy, SpeakerHigh, SpeakerSlash, LinkSimple } from '@phosphor-icons/react';
import { recapFx, startMusic, stopMusic, unlockRecapSound } from '@/lib/recap-sound';
import { supabase } from '@/lib/supabase';
import { takeRecapLink } from '@/lib/pending-recap';
import { useTenant } from '@/components/TenantProvider';
import { DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';
import { recapWording, type Recap, type RecapPeriod } from '@/lib/learner-recap';
import {
  Avatar, buildScenes, Backdrop, Headline, SceneCard, SceneDeco, SlideImage, SlideStyles, StoryCard, PostCard, LandscapeCard,
  CARD_W, CARD_H, SLIDE_W, SLIDE_H, POST_H, LAND_W, LAND_H, SHOT_W, SHOT_H, type Brand,
} from '@/components/LearnerRecapSlides';

const CONTROL_BLUE = '#3E93FF';
const LINKEDIN_BLUE = '#0A66C2';

/** LinkedIn's own "in" mark, as on its share buttons. */
function LinkedInMark({ size = 17 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden style={{ flexShrink: 0 }}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}
export const NAVY = '#0C1A2E';
/** The banner's line, also shown in the Platform page's preview of it. */
export const BANNER_LINE = 'See the courses you finished, the certificates you earned and how you stacked up, then share your card.';
/** "Later" hides the banner in this browser tab until it is closed. */
const LATER_KEY = 'learner-recap-later';
/** The learner's sound choice for the recap story, kept on this device. */
const MUTE_KEY = 'learner-recap-muted';

type Size = 'story' | 'post' | 'landscape';
/** The card sizes, and what each image measures once saved (3x the design size). */
const SIZES: { id: Size; label: string; px: string; use: string; w: number; h: number; shape: [number, number] }[] = [
  { id: 'story', label: 'Story', px: '1080 x 1920', use: 'WhatsApp Status, Instagram Stories', w: SLIDE_W, h: SLIDE_H, shape: [16, 28] },
  { id: 'post', label: 'Post', px: '1080 x 1350', use: 'LinkedIn and Instagram posts', w: SLIDE_W, h: POST_H, shape: [26, 32] },
  { id: 'landscape', label: 'Landscape', px: '1200 x 627', use: 'LinkedIn, X and Facebook feeds', w: LAND_W, h: LAND_H, shape: [46, 24] },
];

/** Draws an absolutely placed box's solid shadows (a white rim, a hard offset shadow) as shapes
 *  behind it, since html2canvas leaves them out. */
function drawShadows(el: HTMLElement, cs: CSSStyleDeclaration) {
  const radius = parseFloat(cs.borderTopLeftRadius) || 0;
  // "rgb(255, 255, 255) 0px 0px 0px 7px, rgba(22, 22, 22, 0.35) 10px 16px 0px 7px": colour first
  const shadows = cs.boxShadow.split(/,(?![^(]*\))/).map(part => part.trim()).filter(part => !part.includes('inset'));
  for (const shadow of shadows.reverse()) {
    const colour = shadow.match(/rgba?\([^)]*\)/)?.[0];
    const [x = 0, y = 0, , spread = 0] = (shadow.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (!colour) continue;
    const shape = el.ownerDocument.createElement('div');
    shape.style.cssText = `position:absolute;left:${el.offsetLeft + x - spread}px;top:${el.offsetTop + y - spread}px;width:${el.offsetWidth + 2 * spread}px;height:${el.offsetHeight + 2 * spread}px;border-radius:${radius + spread}px;background:${colour}`;
    // a tilted card's shadow tilts with it
    if (cs.transform !== 'none') { shape.style.transform = cs.transform; shape.style.transformOrigin = cs.transformOrigin; }
    el.before(shape);
  }
  el.style.boxShadow = 'none';
}

/** Readies the copy of the page html2canvas draws, so the PNG matches the screen.
 *  Fonts: html2canvas lays text out in its copy before the web font has loaded there, so lines
 *  break and words space as if in the fallback font, then the real font is painted into those
 *  places (overlapping lines, gaps, text off the edge). It waits for every font the card uses.
 *  Baselines: html2canvas puts each word at the top of its text box plus a baseline it measures
 *  once per font in a test box of its own, which lands well below where the browser puts it (about
 *  a third of the font size). Each word is moved up by the difference.
 *  Outlines: html2canvas does not draw them, so the inset ink edges become borders. */
async function prepareCopy(doc: Document, root: HTMLElement) {
  const view = doc.defaultView!;
  const fonts = new Set<string>();
  root.querySelectorAll<HTMLElement>('*').forEach(el => {
    const cs = view.getComputedStyle(el);
    fonts.add(`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`);
    const width = parseFloat(cs.outlineWidth);
    if (cs.outlineStyle !== 'none' && width > 0) {
      el.style.border = `${width}px solid ${cs.outlineColor}`;
      el.style.outline = 'none';
      // the border takes the padding's room, so the box keeps its size
      for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
        el.style[`padding${side}`] = `${Math.max(0, parseFloat(cs[`padding${side}`]) - width)}px`;
      }
    }
    if (cs.position === 'absolute' && cs.boxShadow !== 'none') drawShadows(el, cs);
  });
  await Promise.all([...fonts].map(f => doc.fonts.load(f).catch(() => null)));
  await doc.fonts.ready;

  // The same measurement html2canvas makes (FontMetrics.parseMetrics), in the document it uses.
  const measured = new Map<string, number>();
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
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) texts.push(walker.currentNode as Text);
  // How far up to move a piece of text: where html2canvas would put its baseline, less where the
  // browser does, measured at the start of `inside`.
  const lift = (inside: HTMLElement, text: Text, drawn: number) => {
    const marker = doc.createElement('span');
    marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    inside.prepend(marker);
    const range = doc.createRange();
    range.selectNodeContents(text);
    const top = range.getClientRects()[0]?.top;
    const baseline = marker.getBoundingClientRect().bottom;
    marker.remove();
    return top === undefined ? 0 : baseline - top - drawn;
  };
  const move = (el: HTMLElement, dy: number) => {
    const current = view.getComputedStyle(el).transform;
    el.style.transform = `${current === 'none' ? '' : `${current} `}translateY(${dy}px)`;
  };
  for (const text of texts) {
    const parent = text.parentElement!;
    const style = view.getComputedStyle(parent);
    const drawn = drawnBaseline(style.fontFamily, style.fontSize);
    const shows = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none' || parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== 'none';
    // Text that is one item of a flex or grid row (beside a logo or an icon), or alone in a box that
    // shows (a filled circle, a badge, a chip): wrap it and move just the text. Measured inside the
    // wrap, since a marker placed straight in a flex row becomes a row item of its own.
    if (/flex|grid/.test(style.display) || (parent.childNodes.length === 1 && shows)) {
      const piece = doc.createElement('span');
      piece.style.display = 'inline-block';
      text.replaceWith(piece);
      piece.append(text);
      move(piece, lift(piece, text, drawn));
      continue;
    }
    // Text alone in a plain box of its own (a big number, a label): move the box.
    if (parent.childNodes.length === 1 && style.display !== 'inline' && parent !== root) {
      move(parent, lift(parent, text, drawn));
      continue;
    }
    // Running text that can wrap (a headline with a coloured word): move it word by word, each word
    // an inline block, since html2canvas misplaces a moved run that wraps onto a second line.
    const frag = doc.createDocumentFragment();
    const words: HTMLSpanElement[] = [];
    for (const part of (text.textContent ?? '').split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(doc.createTextNode(part)); continue; }
      const w = doc.createElement('span');
      w.style.display = 'inline-block';
      w.textContent = part;
      words.push(w);
      frag.append(w);
    }
    text.replaceWith(frag);
    for (const w of words) move(w, lift(w, w.firstChild as Text, drawn));
  }
}

function useBrand(name: string | null, avatarUrl?: string | null): Brand {
  const { appName, faviconUrl, appUrl, brandColor } = useTenant();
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
      ground: brandColor || '#1713F1',
      avatarUrl: avatarUrl ?? '',
    };
  }, [name, avatarUrl, appName, faviconUrl, appUrl, brandColor]);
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
  const brand = useBrand(name, review?.avatarUrl);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/student/recap', { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!res.ok) return;
      const json = await res.json();
      if (cancelled) return;
      setReview(json.recap ?? null);
      // Arrived from the year in review email: open the story straight away.
      if (takeRecapLink() && json.recap) { setLater(false); setOpen(true); }
    })().catch(() => { /* no banner when it cannot load */ });
    return () => { cancelled = true; };
  }, [userId]);

  const fan = useMemo(() => (review ? buildScenes(review, brand).slice(1, 3) : []), [review, brand]);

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
            <button type="button" onClick={() => { unlockRecapSound(); setOpen(true); }} className="inline-flex items-center gap-2 rounded-xl px-[18px] py-[11px] text-sm font-bold" style={{ background: CONTROL_BLUE }}>
              <Play size={17} weight="fill" />{review.period.preset === 'year' ? 'See your year' : 'See your recap'}
            </button>
            <button type="button" onClick={dismiss} className="rounded-xl px-[18px] py-[11px] text-sm font-bold" style={{ background: 'rgba(255,255,255,0.1)' }}>
              Later
            </button>
          </div>
        </div>
        {/* Two of the learner's own cards and their shareable card, fanned out. */}
        <div aria-hidden className="relative h-[190px] lg:h-[200px]">
          {fan.map((s, i) => (
            <div key={s.key} className="absolute left-1/2 top-1/2 h-[128px] w-[120px] overflow-hidden rounded-[10px]"
              style={{ boxShadow: '0 14px 30px -10px rgba(0,0,0,0.6)', zIndex: 1, transform: ['translate(-140%, -55%) rotate(-9deg)', 'translate(40%, -45%) rotate(8deg)'][i] }}>
              <div style={{ position: 'relative', width: CARD_W, height: CARD_H, transform: `scale(${120 / CARD_W})`, transformOrigin: '0 0' }}><SceneCard scene={s} play={false} style={{ left: 0, top: 0, boxShadow: 'none' }} /></div>
            </div>
          ))}
          <div className="absolute left-1/2 top-1/2 h-[199px] w-[112px] overflow-hidden rounded-[14px]" style={{ boxShadow: '0 14px 30px -10px rgba(0,0,0,0.6)', zIndex: 2, transform: 'translate(-50%, -54%)' }}>
            <div style={{ transform: `scale(${112 / SLIDE_W})`, transformOrigin: '0 0' }}><StoryCard r={review} b={brand} /></div>
          </div>
        </div>
      </section>
      {open && <Story r={review} b={brand} mode="learner" onClose={() => setOpen(false)} />}
    </>
  );
}

/** "Preview as a learner" on the Platform page: the signed-in instructor's own recap for a period,
 *  whatever the switch and show dates say. */
export function RecapPreviewButton({ period, className, style }: { period: RecapPeriod; className: string; style: CSSProperties }) {
  const [state, setState] = useState<{ recap: Recap; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const brand = useBrand(state?.name ?? null, state?.recap.avatarUrl);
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
      <button type="button" onClick={() => { unlockRecapSound(); void open(); }} disabled={busy} className={className} style={style}>
        <Eye size={16} weight="bold" />Preview as a learner
      </button>
      {error && <p role="alert" className="mt-1.5 text-xs" style={{ color: '#DC2626' }}>{error}</p>}
      {state && <Story r={state.recap} b={brand} mode="preview" onClose={() => setState(null)} />}
    </>
  );
}

const STEP_MS = 5000;
/** Roughly how long a hand-over between two cards takes. */
const MOVE_MS = 1200;
const INK = '#161616';

// The player's own styles: the wall, the camera, headlines, the controls bar and the card screen.
const PLAYER_CSS = `
.rp { position: fixed; inset: 0; z-index: 100; overflow: hidden; color: #fff; font-family: var(--platform-body-font, inherit) }
.rp-cam { position: absolute; left: 0; top: 0; transform-origin: 0 0; transition: transform 1s cubic-bezier(.65,0,.35,1) }
.rp-cam.pull { transition-duration: 1.6s }
.rp-wall .rc-stk { transition: opacity .6s ease, transform .6s ease, filter .6s ease }
.rp-stage { position: absolute; left: 0; top: 0; width: ${CARD_W}px; height: ${CARD_H}px; transform-origin: 0 0 }
.rp-sc { position: absolute; left: 0; top: 0; width: ${CARD_W}px; height: ${CARD_H}px; transform-origin: 50% 50% }
/* What animates in on a slide (course and certificate cards, steps, bars, shapes, stickers) waits
   until the slide has arrived, so it is hidden while the slide comes in */
.rp-sc[data-role="in"] .rc-stk:not(.play) :is(.rc-crs, .rc-more, .rc-cc, .rc-in, .rc-pop, .rc-rise, .rc-sh) { opacity: 0 }
.rp-hl { position: absolute; z-index: 6; pointer-events: none; text-shadow: 0 4px 24px rgba(10,30,120,.35); animation: rp-rise .8s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--hd, 1.05s) }
@keyframes rp-rise { from { opacity: 0; transform: translateY(60px); clip-path: inset(-20% -10% 100% -10%) } to { opacity: 1; transform: none; clip-path: inset(-20% -10% -20% -10%) } }
.rp-top { position: absolute; z-index: 10; left: 20px; right: 20px; top: 16px; display: grid; gap: 10px }
.rp-bars { display: flex; gap: 4px } .rp-bars i { flex: 1; height: 4px; border-radius: 4px; background: rgba(255,255,255,.3); overflow: hidden } .rp-bars i b { display: block; height: 100%; width: 0; background: #fff }
.rp-who { display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 800 } .rp-who > span { display: flex; align-items: center; gap: 8px; min-width: 0 }
.rp-x { width: 34px; height: 34px; border: 0; background: none; color: #fff; display: grid; place-items: center; cursor: pointer }
.rp-ctrl { position: absolute; z-index: 10; left: 50%; bottom: 18px; transform: translateX(-50%); display: flex; gap: 8px; padding: 8px; border-radius: 18px; background: #fff; color: ${INK}; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 6px 9px 0 rgba(22,22,22,.35); white-space: nowrap }
.rp-ctrl button { display: inline-flex; align-items: center; gap: 7px; border: 0; border-radius: 12px; padding: 10px 14px; font: inherit; font-size: 14px; font-weight: 800; cursor: pointer; background: #F4F6F9; color: ${INK} }
.rp-ctrl button.main { background: ${INK}; color: #fff } .rp-ctrl button:disabled { opacity: .35; cursor: default }
.rp.narrow .rp-ctrl { left: 12px; right: 12px; transform: none; justify-content: space-between } .rp.narrow .rp-ctrl button { padding: 10px; font-size: 13px }
.rp-share { position: absolute; inset: 0; z-index: 8; display: flex; align-items: safe center; justify-content: center; gap: 36px; overflow-y: auto; padding: 76px 0 84px; animation: rp-fade .5s ease both }
@keyframes rp-fade { from { opacity: 0 } }
.rp.narrow .rp-share { flex-direction: column; justify-content: flex-start; gap: 14px; padding: 92px 16px 16px; overflow-y: auto }
.rp-card { border-radius: 22px; overflow: hidden; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 0 0 0 6px #fff, 9px 14px 0 6px rgba(22,22,22,.35); flex-shrink: 0 }
.rp-panel { width: 300px; display: grid; gap: 10px; padding: 18px; border-radius: 22px; background: #fff; color: ${INK}; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 8px 12px 0 rgba(22,22,22,.35) }
.rp.narrow .rp-panel { width: 100%; padding: 12px; gap: 8px }
.rp-sizes { display: grid; gap: 8px } .rp.narrow .rp-sizes { grid-template-columns: repeat(3, 1fr); gap: 6px }
.rp-size { display: grid; grid-template-columns: 50px minmax(0,1fr); gap: 12px; align-items: center; padding: 9px 12px; border-radius: 14px; border: 0; background: #F4F6F9; color: ${INK}; text-align: left; cursor: pointer; font: inherit; box-shadow: inset 0 0 0 2px transparent }
.rp-size[aria-pressed="true"] { background: #FFF4D6; box-shadow: inset 0 0 0 2px ${INK} }
.rp.narrow .rp-size { grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 7px 4px; gap: 2px }
.rp-shape { height: 42px; display: grid; place-items: center } .rp-shape i { display: block; border-radius: 4px; background: #C9D1DC } .rp-size[aria-pressed="true"] .rp-shape i { background: ${INK} }
.rp.narrow .rp-shape { height: 30px }
.rp-size b { display: block; font-size: 14px } .rp-size small { display: block; font-size: 12px; color: #5c6570; line-height: 1.35 }
.rp-act { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 12px; padding: 12px 14px; font: inherit; font-size: 14px; font-weight: 800; cursor: pointer; width: 100% }
.rp-act:disabled { opacity: .6 }
.rp-acts { display: grid; gap: 8px } .rp.narrow .rp-acts { grid-template-columns: 1fr 1fr; gap: 6px } .rp.narrow .rp-acts .ink { grid-column: 1 / 3 }
.rp-confetti { position: absolute; inset: 0; z-index: 7; pointer-events: none; overflow: hidden }
.rp-confetti i { position: absolute; top: -20px; width: 12px; height: 18px; border-radius: 3px; animation: rp-fall linear forwards }
@keyframes rp-fall { to { transform: translateY(var(--fall)) rotate(var(--rot)); opacity: .9 } }
.rp-toast { position: fixed; z-index: 110; left: 50%; bottom: 90px; transform: translateX(-50%); max-width: calc(100% - 32px); border-radius: 12px; padding: 10px 16px; background: #111; color: #fff; font-size: 13.5px; font-weight: 600 }
@media (prefers-reduced-motion: reduce) { .rp-cam { transition: none } .rp-hl, .rp-share { animation: none } .rp-confetti { display: none } }
`;

const CONFETTI = ['#FF982F', '#FFD25E', '#B8F5D0', '#FF8FB1', '#FFFFFF'];

/** The story. A learner shares from its card screen; a preview is an instructor's own recap; a visitor
 *  watches a learner's shared link and is offered their own. */
function Story({ r, b, mode, onClose }: { r: Recap; b: Brand; mode: 'learner' | 'preview' | 'visitor'; onClose: () => void }) {
  const visitor = mode === 'visitor';
  const w = recapWording(r.period, b.first);
  const scenes = useMemo(() => buildScenes(r, b), [r, b]);
  const PULL = scenes.length;
  const CARD = scenes.length + 1;
  const [step, setStep] = useState(0);
  // Plays from the start, like a story; not for anyone who has asked their device to reduce motion.
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Sound is on unless the learner muted it before; the choice is remembered on this device.
  const [muted, setMuted] = useState(() => { try { return window.localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } });
  const mutedRef = useRef(muted);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  const toggleSound = () => {
    unlockRecapSound();
    const next = !muted;
    try { window.localStorage.setItem(MUTE_KEY, next ? '1' : '0'); } catch { /* remembered for this visit only */ }
    setMuted(next);
  };
  const [size, setSize] = useState<Size>('story');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const exportRef = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement | null>(null);

  // Between two cards the story changes in place, with a mix of hand-overs: push through to open
  // and for the learner type, parallax swipe and shape morph in turn between the rest, and a swipe
  // back the other way. The pull-back and the card screen use the camera over the whole wall.
  const [move, setMove] = useState<{ from: number; to: number; kind: MoveKind } | null>(null);
  const [moved, setMoved] = useState(false);
  const stepRef = useRef(0);
  useEffect(() => { stepRef.current = step; }, [step]);
  const go = useCallback((i: number) => {
    const to = Math.max(0, Math.min(CARD, i));
    const from = stepRef.current;
    const kind: MoveKind | null = from === to || from >= PULL || to >= PULL || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null
      : to < from ? 'back' : to === 1 || scenes[to].key === 'type' ? 'push' : to % 2 === 0 ? 'swipe' : 'morph';
    setMove(kind ? { from, to, kind } : null);
    setMoved(!!kind);
    setStep(to);
  }, [CARD, PULL, scenes]);

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(step + 1);
      if (e.key === 'ArrowLeft') go(step - 1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); };
  }, [go, step, onClose]);

  // Music through the story, fading out on the card; stopped when the story closes.
  useEffect(() => {
    if (muted || step >= CARD) stopMusic();
    else startMusic();
  }, [muted, step, CARD]);
  useEffect(() => () => stopMusic(), []);

  // Effects on the moments that move: the glide to a card, its stickers, its counters, the
  // pull-back with its confetti, and the card.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, play: () => void) => timers.push(setTimeout(() => { if (!mutedRef.current) play(); }, ms));
    if (step > 0 && step < PULL) at(0, () => recapFx.whoosh());
    if (step < PULL) {
      const o = moved ? MOVE_MS - 500 : 0;
      if (scenes[step].deco.length) at(o + 900, recapFx.pop);
      if (scenes[step].key === 'type') at(o + 1100, recapFx.sparkle);
      if (['courses', 'projects', 'consistency', 'top'].includes(scenes[step].key)) at(o + 1300, recapFx.ticks);
    }
    if (step === PULL) { at(0, () => recapFx.whoosh(1.2)); at(1300, recapFx.sparkle); }
    if (step === CARD) at(250, recapFx.finale);
    return () => timers.forEach(clearTimeout);
  }, [step, moved, PULL, CARD, scenes]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Playing moves on every five seconds (the pull-back holds a little less); the bar fills meanwhile.
  useEffect(() => {
    const el = bar.current;
    if (!playing || step >= CARD) return;
    const ms = step === PULL ? 3800 : STEP_MS + (moved ? MOVE_MS : 0);
    if (el) { el.style.transition = 'none'; el.style.width = '0'; requestAnimationFrame(() => { el.style.transition = `width ${ms}ms linear`; el.style.width = '100%'; }); }
    const t = setTimeout(() => go(step + 1), ms);
    return () => clearTimeout(t);
  }, [playing, step, moved, go, PULL, CARD]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const wide = vp.w >= 900;
  const pos = useMemo(() => scenes.map((_, i) => (wide ? { x: i * 700, y: (i % 2) * 360 } : { x: (i % 2) * 720, y: i * 380 })), [scenes, wide]);

  // The camera: a card beside (computer) or under (phone) its headline, or the whole wall.
  const W = vp.w, H = vp.h;
  const left = Math.min(540, W * 0.42);
  const camAt = (i: number) => {
    if (i >= PULL) {
      const xs = pos.map(p => p.x), ys = pos.map(p => p.y);
      const ww = Math.max(...xs) + CARD_W - Math.min(...xs), wh = Math.max(...ys) + CARD_H - Math.min(...ys);
      const top = wide ? 150 : 190;
      const z = Math.min(W * 0.86 / ww, (H - top - 90) * 0.95 / wh);
      return { z, x: W / 2 - (Math.min(...xs) + ww / 2) * z, y: top + (H - top - 90) / 2 - (Math.min(...ys) + wh / 2) * z };
    }
    if (wide) {
      const z = Math.min((W - left - 60) / CARD_W, (H - 190) / CARD_H);
      return { z, x: left + (W - left - 60) / 2 - (pos[i].x + 300) * z, y: 70 + (H - 150) / 2 - (pos[i].y + 320) * z };
    }
    const top = 236, z = Math.min((W - 48) / CARD_W, (H - top - 100) / CARD_H);
    return { z, x: W / 2 - (pos[i].x + 300) * z, y: top + (H - top - 100) / 2 - (pos[i].y + 320) * z };
  };
  const cam = camAt(step);
  // Where a single card sits on screen: the same spot for every card.
  const spot = camAt(0);

  // The wall's camera. Until the pull-back the wall is hidden and the camera waits on the current
  // card, so the pull-back starts from exactly where the card was and glides out.
  const camRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = camRef.current;
    if (!el) return;
    el.style.transition = step < PULL ? 'none' : '';
    el.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
  }, [cam.x, cam.y, cam.z, step, PULL]);

  // A hand-over plays on the two cards, then the new card settles and plays its own entrance.
  const stageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!move) return;
    const out = stageRef.current?.querySelector<HTMLElement>('[data-role="out"]');
    const inn = stageRef.current?.querySelector<HTMLElement>('[data-role="in"]');
    if (!out || !inn) { setMove(null); return; }
    let live = true;
    const finish = () => { if (live) setMove(null); };
    playMove(move.kind, out, inn, scenes[move.to].theme.bg).then(finish, finish);
    // frames stop while the tab is hidden; the card still settles on time
    const done = setTimeout(finish, MOVE_MS + 800);
    return () => { live = false; clearTimeout(done); };
  }, [move, scenes]);

  const hlFont = wide ? Math.round(Math.max(40, Math.min(64, (left - 100) / 7))) : Math.round(Math.min(38, W * 0.095));
  const hlStyle = {
    '--acc': step < PULL ? scenes[step].theme.acc : '#FFD25E',
    fontSize: step >= PULL ? Math.round(hlFont * 0.85) : hlFont,
    ...(moved && step < PULL ? { '--hd': '.1s' } : {}),
    ...(step >= PULL
      ? { left: 28, right: 28, top: wide ? 70 : 96, textAlign: 'center', '--hd': '.9s' }
      : wide ? { left: 64, width: left - 100, top: '50%', translate: '0 -50%' } : { left: 28, right: 28, top: 96 }),
  } as unknown as CSSProperties;
  const pullHl = <>That is <em>{r.period.preset === 'year' ? 'your year' : 'your recap'}</em>{b.first ? `, ${b.first}` : ''}</>;

  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fileBase = `${slug(b.learner) || 'my'}-${slug(w.short)}`;
  const chosen = SIZES.find(s => s.id === size)!;

  /** Draws the card in the chosen size, or this slide, as a PNG at 3x. */
  const makePng = async (what: Size | 'slide'): Promise<{ blob: Blob; name: string }> => {
    const node = exportRef.current?.querySelector<HTMLElement>(`[data-card="${what}"]`);
    if (!node) throw new Error('not rendered');
    const dims = what === 'slide' ? { w: SHOT_W, h: SHOT_H } : SIZES.find(s => s.id === what)!;
    const html2canvas = (await import('html2canvas')).default;
    await document.fonts.ready;
    const canvas = await html2canvas(node, {
      // cards are designed at a third of their saved size; the saved slide at 680 wide
      scale: what === 'slide' ? 1080 / SHOT_W : 3, useCORS: true, backgroundColor: b.ground, width: dims.w, height: dims.h,
      onclone: (doc, el) => prepareCopy(doc, el),
    });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(out => (out ? resolve(out) : reject(new Error('empty image'))), 'image/png'));
    const name = what === 'story' ? `${fileBase}.png` : `${fileBase}-${what === 'slide' ? scenes[step].key : what}.png`;
    return { blob, name };
  };
  const save = ({ blob, name }: { blob: Blob; name: string }) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // The card's PNG is made as soon as the card screen opens (and again for another size), so the
  // share sheet can open straight from the tap: Safari refuses it once the tap is a moment old.
  type Png = { blob: Blob; name: string };
  const [ready, setReady] = useState<{ size: Size; png: Png } | null>(null);
  const makeRef = useRef(makePng);
  useEffect(() => { makeRef.current = makePng; });
  useEffect(() => {
    if (step !== CARD || visitor) return;
    let cancelled = false;
    const t = setTimeout(() => {
      makeRef.current(size).then(png => { if (!cancelled) setReady({ size, png }); }).catch(() => { /* made on the tap instead */ });
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [step, size, CARD, visitor]);

  const download = async (what: Size | 'slide') => {
    setBusy(true);
    try {
      save(what !== 'slide' && ready?.size === what ? ready.png : await makePng(what));
      setToast(what === 'slide' ? 'This slide is saved.' : 'Your card is saved.');
    } catch { setToast('Could not make the image. Please try again.'); }
    setBusy(false);
  };

  // LinkedIn takes no image from a website. Phones and tablets get the share sheet with the image
  // attached, LinkedIn among the apps. Computers (whose share menus seldom list LinkedIn) save the
  // image and open LinkedIn with the caption filled in, for the learner to add the image to.
  const share = async () => {
    const text = caption(r, b);
    const linkedIn = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const pre = ready?.size === size ? ready.png : null;
    if (touch && pre) {
      const file = new File([pre.blob], pre.name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text });
          return;
        } catch (e) {
          if ((e as Error).name === 'AbortError') return; // closed the sheet
        }
      }
    }
    // On a computer, open the tab now, while the click still allows it.
    const tab = touch ? null : window.open('about:blank', '_blank');
    setBusy(true);
    try {
      const png = pre ?? await makePng(size);
      save(png);
      if (tab) { tab.opener = null; tab.location.href = linkedIn; setToast('Your card is saved. Add it to your LinkedIn post.'); }
      else setToast('Your card is saved. Open LinkedIn and add it to a new post.');
    } catch {
      tab?.close();
      setToast('Could not make the image. Please try again.');
    }
    setBusy(false);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(caption(r, b)); setToast('Caption copied.'); } catch { setToast(caption(r, b)); }
  };

  // The card screen: the chosen size, scaled to the room beside (computer) or above (phone) the panel.
  const cardScale = Math.min(wide ? (W - 300 - 36 - 120) / chosen.w : (W - 40) / chosen.w, wide ? (H - 170) / chosen.h : (H - 92 - 330) / chosen.h);
  const cardNode = size === 'story' ? <StoryCard r={r} b={b} /> : size === 'post' ? <PostCard r={r} b={b} /> : <LandscapeCard r={r} b={b} />;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={w.label} className={`rp ${wide ? 'wide' : 'narrow'}`} style={{ background: b.ground }}>
      <SlideStyles />
      <style>{PLAYER_CSS}</style>

      {/* The wall, for the pull-back: every card on one ground, the camera moving out over it. */}
      <div ref={camRef} className={`rp-cam${step >= PULL ? ' pull' : ''}`} style={{ visibility: step < PULL ? 'hidden' : 'visible' }}>
        <div className="rp-wall" style={{ position: 'absolute', left: 0, top: 0 }}>
          <Backdrop pos={pos} />
          {/* On the card screen the slides clear away, so only the card and its options show. */}
          {scenes.map((s, i) => <SceneCard key={s.key} scene={s} play={false} style={{ left: pos[i].x, top: pos[i].y, ...(step === CARD ? { opacity: 0 } : {}) }} />)}
          {scenes.map((s, i) => s.deco.map((d, j) => <SceneDeco key={`${s.key}-${j}`} d={d} at={pos[i]} on={step === PULL} />))}
        </div>
      </div>

      {/* One card at a time before the pull-back, changing in place. */}
      {step < PULL && (
        <div ref={stageRef} className="rp-stage" style={{ transform: `translate(${spot.x}px, ${spot.y}px) scale(${spot.z})` }}>
          <Backdrop pos={[{ x: 0, y: 0 }]} />
          {move && (
            <div key={`out-${move.from}`} data-role="out" className="rp-sc">
              <SceneCard scene={scenes[move.from]} play={false} style={{ left: 0, top: 0 }} />
              {scenes[move.from].deco.map((d, j) => <SceneDeco key={j} d={d} at={{ x: 0, y: 0 }} on />)}
            </div>
          )}
          <div key={move ? `in-${step}` : `on-${step}`} data-role="in" className="rp-sc">
            <SceneCard scene={scenes[step]} play={!move} style={{ left: 0, top: 0 }} />
            {scenes[step].deco.map((d, j) => <SceneDeco key={j} d={d} at={{ x: 0, y: 0 }} on />)}
          </div>
        </div>
      )}

      {/* The headline beside the card, or above the whole wall in the pull-back. */}
      {step < CARD && !move && (
        <div key={step} className="rp-hl rc-hl" style={hlStyle}>
          {step < PULL ? <Headline hl={scenes[step].hl} /> : pullHl}
        </div>
      )}
      {step === PULL && <Confetti h={H} />}

      <div className="rp-top">
        <div className="rp-bars">
          {Array.from({ length: CARD + 1 }, (_, j) => <i key={j}><b ref={j === step ? (el => { bar.current = el; }) : undefined} style={{ width: j < step || (j === step && step === CARD) ? '100%' : 0 }} /></i>)}
        </div>
        <div className="rp-who">
          <span><Avatar b={b} size={28} bg="#fff" fg={INK} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{visitor ? `${b.first || b.learner}'s ${r.period.preset === 'year' ? r.period.to.slice(0, 4) : 'recap'}` : r.period.preset === 'year' ? `Your ${r.period.from.slice(0, 4)}` : w.short}</span></span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button type="button" className="rp-x" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}>
              {muted ? <SpeakerSlash size={20} weight="bold" /> : <SpeakerHigh size={20} weight="bold" />}
            </button>
            <button type="button" className="rp-x" onClick={onClose} aria-label="Close"><X size={20} weight="bold" /></button>
          </span>
        </div>
      </div>

      {step === CARD && (
        <div className="rp-share">
          <div className="rp-card" style={{ width: chosen.w * cardScale, height: chosen.h * cardScale }}>
            <div style={{ width: chosen.w, height: chosen.h, transform: `scale(${cardScale})`, transformOrigin: '0 0' }}>{cardNode}</div>
          </div>
          {visitor ? (
            <div className="rp-panel">
              <div>
                <b style={{ display: 'block', fontSize: wide ? 18 : 16 }}>Get your own year in review</b>
                <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#5c6570' }}>See what you learned on {b.appName}, and share your card.</span>
              </div>
              <Link className="rp-act" href="/auth?mode=signup" style={{ background: CONTROL_BLUE, color: '#fff', textDecoration: 'none' }}>Sign up</Link>
              <Link className="rp-act" href="/auth" style={{ background: '#F4F6F9', color: INK, textDecoration: 'none' }}>Sign in</Link>
            </div>
          ) : (
          <div className="rp-panel">
            <div>
              <b style={{ display: 'block', fontSize: wide ? 18 : 16 }}>Share your card</b>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#5c6570' }}>Pick a size, then download or share it.</span>
            </div>
            <div className="rp-sizes" role="group" aria-label="Card size">
              {SIZES.map(s => (
                <button key={s.id} type="button" className="rp-size" aria-pressed={size === s.id} onClick={() => setSize(s.id)}>
                  <span className="rp-shape"><i style={{ width: s.shape[0], height: s.shape[1] }} /></span>
                  <span><b>{s.label}</b>{wide && <small>{s.px}<br />{s.use}</small>}</span>
                </button>
              ))}
            </div>
            <div className="rp-acts">
              <button type="button" className="rp-act ink" style={{ background: INK, color: '#fff' }} onClick={() => download(size)} disabled={busy}>
                <DownloadSimple size={17} weight="bold" />
                <span style={{ display: 'grid', textAlign: 'left', lineHeight: 1.2 }}><span>Download {chosen.label.toLowerCase()}</span><small style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.75 }}>{chosen.px} PNG</small></span>
              </button>
              <button type="button" className="rp-act" style={{ background: LINKEDIN_BLUE, color: '#fff' }} onClick={share} disabled={busy} aria-label="Share on LinkedIn"><LinkedInMark />{wide ? 'Share on LinkedIn' : 'LinkedIn'}</button>
              <button type="button" className="rp-act" style={{ background: '#F4F6F9', color: INK }} onClick={copy} aria-label="Copy caption"><Copy size={17} weight="bold" />{wide ? 'Copy caption' : 'Caption'}</button>
            </div>
            {mode === 'learner' && <RecapLink text={caption(r, b)} onToast={setToast} />}
          </div>
          )}
        </div>
      )}

      {!(step === CARD && !wide) && (
        <div className="rp-ctrl">
          {step === CARD ? (
            <>
              <button type="button" onClick={() => go(step - 1)}><CaretLeft size={16} weight="bold" />Back</button>
              <button type="button" onClick={() => { unlockRecapSound(); setPlaying(true); go(0); }}>Watch again</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous"><CaretLeft size={16} weight="bold" />{wide && 'Back'}</button>
              <button type="button" onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}{playing ? 'Pause' : 'Play'}</button>
              {step < PULL && !visitor && <button type="button" onClick={() => download('slide')} disabled={busy} aria-label="Save this slide"><DownloadSimple size={16} weight="bold" />{wide ? 'Save this slide' : 'Save'}</button>}
              <button type="button" onClick={() => go(PULL)}>Skip to my card</button>
              <button type="button" className="main" onClick={() => go(step + 1)} aria-label="Next">{wide && 'Next'}<CaretRight size={16} weight="bold" /></button>
            </>
          )}
        </div>
      )}

      {/* The cards and this slide's image, at full design size, off screen, for the PNG. */}
      <div ref={exportRef} aria-hidden style={{ position: 'fixed', top: 0, left: -10000, zIndex: -1 }}>
        <div data-card="story"><StoryCard r={r} b={b} /></div>
        <div data-card="post"><PostCard r={r} b={b} /></div>
        <div data-card="landscape"><LandscapeCard r={r} b={b} /></div>
        {step < PULL && <div data-card="slide"><SlideImage scene={scenes[step]} b={b} /></div>}
      </div>

      {toast && <div role="status" className="rp-toast">{toast}</div>}
    </div>,
    document.body,
  );
}

type MoveKind = 'push' | 'swipe' | 'morph' | 'back';

/** One hand-over between two cards, on their wrappers (the card plus its stickers); resolves when done. */
async function playMove(kind: MoveKind, out: HTMLElement, inn: HTMLElement, nextBg: string) {
  const run = (el: Element, frames: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}) =>
    el.animate(frames, { duration: ms, fill: 'both', easing: 'cubic-bezier(.65,0,.35,1)', ...o }).finished;
  const stickers = (el: HTMLElement) => [...el.querySelectorAll('.rc-deco')];
  if (kind === 'swipe' || kind === 'back') {
    const dir = kind === 'swipe' ? 1 : -1, ease = 'cubic-bezier(.7,0,.2,1)';
    // the stickers trail their card, so the scene has depth
    stickers(out).forEach(x => run(x, [{ translate: '0 0' }, { translate: `${-dir * 90}px 0` }], 650, { easing: ease }));
    stickers(inn).forEach(x => run(x, [{ translate: `${dir * 120}px 0` }, { translate: '0 0' }], 760, { easing: 'cubic-bezier(.2,.9,.3,1.2)', delay: 60 }));
    await Promise.all([
      run(out, [{ transform: 'none' }, { transform: `translateX(${-dir * 125}%)` }], 650, { easing: ease }),
      run(inn, [{ transform: `translateX(${dir * 125}%)` }, { transform: 'none' }], 650, { easing: ease }),
    ]);
    return;
  }
  if (kind === 'push') {
    out.style.zIndex = '1';
    run(out, [{ transform: 'none', opacity: 1 }, { transform: 'scale(2.2)', opacity: 0 }], 560, { easing: 'cubic-bezier(.6,0,.9,.4)' });
    await run(inn, [{ transform: 'scale(.55)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: 0.8 }, { transform: 'none', opacity: 1 }], 700, { delay: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
    return;
  }
  // morph: the card folds into a dot, takes the next card's colour with a bounce, then grows into it
  const a = out.querySelector<HTMLElement>('.rc-stk')!, b = inn.querySelector<HTMLElement>('.rc-stk')!;
  const full = { left: '0px', top: '0px', width: `${CARD_W}px`, height: `${CARD_H}px`, borderRadius: '28px' };
  const dot = { left: `${CARD_W / 2 - 48}px`, top: `${CARD_H / 2 - 48}px`, width: '96px', height: '96px', borderRadius: '48px' };
  const from = getComputedStyle(a).backgroundColor;
  run(inn, [{ opacity: 0 }, { opacity: 0 }], 1);
  [...stickers(out), a.firstElementChild!].forEach(x => run(x, [{ opacity: 1 }, { opacity: 0 }], 140, { easing: 'linear' }));
  await run(a, [{ ...full, backgroundColor: from }, { ...dot, backgroundColor: from }], 360, { delay: 120, easing: 'cubic-bezier(.6,0,.4,1)' });
  await run(a, [{ ...dot, backgroundColor: from, transform: 'none' }, { ...dot, backgroundColor: nextBg, transform: 'translateY(-26px) scale(1.12)', offset: 0.5 }, { ...dot, backgroundColor: nextBg, transform: 'none' }], 380, { easing: 'cubic-bezier(.3,1.4,.5,1)' });
  out.style.visibility = 'hidden';
  inn.getAnimations().forEach(x => x.cancel());
  stickers(inn).forEach(x => run(x, [{ opacity: 0 }, { opacity: 0 }], 420));
  run(b.firstElementChild!, [{ opacity: 0 }, { opacity: 0 }], 420);
  await run(b, [{ ...dot, backgroundColor: nextBg }, { ...full, backgroundColor: nextBg }], 420, { easing: 'cubic-bezier(.2,.9,.3,1.1)' });
}

/** The learner's recap as a link anyone can open: off until they make it, and they can turn it off. */
function RecapLink({ text, onToast }: { text: string; onToast: (m: string) => void }) {
  // undefined while loading, or when links are unavailable (Student Mode, signed out)
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const call = useCallback(async (method: 'GET' | 'POST' | 'DELETE', query = '') => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('signed out');
    const res = await fetch(`/api/student/recap/share${query}`, { method, headers: { Authorization: `Bearer ${session.access_token}` } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? 'failed');
    return json as { code?: string | null };
  }, []);
  useEffect(() => { call('GET').then(j => setCode(j.code ?? null), () => setCode(undefined)); }, [call]);
  if (code === undefined) return null;
  const url = code ? `${window.location.origin}/recap/${code}` : '';
  const act = async (fn: () => Promise<void>, failed: string) => {
    setBusy(true);
    try { await fn(); } catch (e) { onToast(e instanceof Error && e.message !== 'failed' && e.message !== 'signed out' ? e.message : failed); }
    setBusy(false);
  };
  const create = () => act(async () => { const j = await call('POST'); setCode(j.code ?? null); }, 'Could not make your link. Please try again.');
  const turnOff = () => act(async () => { await call('DELETE', `?code=${encodeURIComponent(code!)}`); setCode(null); setConfirm(false); onToast('Your link is off.'); }, 'Could not turn the link off. Please try again.');
  const copyLink = async () => { try { await navigator.clipboard.writeText(url); onToast('Link copied.'); } catch { onToast(url); } };
  // Phones get the share sheet; computers open LinkedIn with the link, which shows a preview of the card.
  const shareLink = async () => {
    if (window.matchMedia('(pointer: coarse)').matches && navigator.share) {
      try { await navigator.share({ url, text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, '_blank', 'noopener');
  };
  return (
    <div style={{ display: 'grid', gap: 8, paddingTop: 10, borderTop: '1px solid #E4E8EE' }}>
      <b style={{ fontSize: 14 }}>Share your story as a link</b>
      {code ? (
        <>
          <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, padding: '9px 11px', borderRadius: 10, background: '#F4F6F9', fontSize: 13, fontWeight: 700 }}>
            <LinkSimple size={15} weight="bold" style={{ flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url.replace(/^https?:\/\//, '')}</span>
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button type="button" className="rp-act" style={{ background: '#F4F6F9', color: INK }} onClick={copyLink}><Copy size={16} weight="bold" />Copy link</button>
            <button type="button" className="rp-act" style={{ background: LINKEDIN_BLUE, color: '#fff' }} onClick={shareLink}><LinkedInMark size={16} />Share link</button>
          </div>
          {confirm ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
              <span style={{ color: '#5c6570' }}>The link will stop working.</span>
              <button type="button" onClick={turnOff} disabled={busy} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 800, color: '#DC2626', cursor: 'pointer' }}>Turn off</button>
              <button type="button" onClick={() => setConfirm(false)} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: INK, cursor: 'pointer' }}>Keep it</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} style={{ justifySelf: 'start', border: 0, background: 'none', padding: 0, font: 'inherit', fontSize: 12.5, fontWeight: 700, color: '#5c6570', cursor: 'pointer' }}>Turn off link</button>
          )}
        </>
      ) : (
        <>
          <span style={{ fontSize: 12.5, color: '#5c6570', lineHeight: 1.4 }}>Anyone with the link can watch your recap. You can turn it off any time.</span>
          <button type="button" className="rp-act" style={{ background: CONTROL_BLUE, color: '#fff' }} onClick={create} disabled={busy}><LinkSimple size={16} weight="bold" />Create my link</button>
        </>
      )}
    </div>
  );
}

/** A learner's shared recap, for anyone with the link: a cover to start the story, and an offer of their own. */
export function SharedRecap({ recap, name }: { recap: Recap; name: string }) {
  const b = useBrand(name, recap.avatarUrl);
  const [open, setOpen] = useState(false);
  const w = recapWording(recap.period, b.first);
  const whose = b.first ? `${b.first}'s` : 'A';
  return (
    <main style={{ minHeight: '100vh', background: b.ground, color: '#fff', display: 'grid', placeItems: 'center', padding: '40px 16px', fontFamily: 'var(--platform-body-font, inherit)' }}>
      <div style={{ width: '100%', maxWidth: 520, display: 'grid', gap: 20, justifyItems: 'center', textAlign: 'center' }}>
        <Avatar b={b} size={84} bg="#fff" fg={INK} />
        <h1 style={{ margin: 0, fontFamily: DISPLAY_FONT, fontSize: 'clamp(34px, 9vw, 54px)', fontWeight: 900, lineHeight: 1.04, letterSpacing: '-0.03em', textWrap: 'balance' }}>{whose} {w.card.replace(/^My /, '')}</h1>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 600, opacity: 0.85 }}>On {b.appName}</p>
        <button type="button" onClick={() => { unlockRecapSound(); setOpen(true); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10, border: 0, borderRadius: 16, padding: '16px 26px', background: '#fff', color: INK, fontSize: 17, fontWeight: 800, cursor: 'pointer', outline: `3px solid ${INK}`, outlineOffset: -3, boxShadow: '6px 9px 0 rgba(22,22,22,.35)' }}>
          <Play size={18} weight="fill" />Watch {b.first ? `${b.first}'s` : 'the'} {recap.period.preset === 'year' ? recap.period.to.slice(0, 4) : 'recap'}
        </button>
        <div style={{ width: '100%', marginTop: 12, display: 'grid', gap: 10, padding: 18, borderRadius: 20, background: '#fff', color: INK }}>
          <b style={{ fontSize: 17 }}>Get your own year in review</b>
          <span style={{ fontSize: 14, color: '#5c6570' }}>See what you learned on {b.appName}, and share your card.</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <Link href="/auth?mode=signup" style={{ borderRadius: 12, padding: '12px 14px', background: CONTROL_BLUE, color: '#fff', fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>Sign up</Link>
            <Link href="/auth" style={{ borderRadius: 12, padding: '12px 14px', background: '#F4F6F9', color: INK, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>Sign in</Link>
          </div>
        </div>
      </div>
      {open && <Story r={recap} b={b} mode="visitor" onClose={() => setOpen(false)} />}
    </main>
  );
}

/** Confetti over the pull-back, once. */
function Confetti({ h }: { h: number }) {
  const [pieces] = useState(() => Array.from({ length: 70 }, (_, i) => ({
    left: Math.random() * 100, colour: CONFETTI[i % 5], rot: Math.round(Math.random() * 720 - 360),
    dur: 1.8 + Math.random() * 1.6, delay: 1.3 + Math.random() * 0.6,
  })));
  return (
    <div className="rp-confetti" aria-hidden>
      {pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, background: p.colour, '--fall': `${h + 40}px`, '--rot': `${p.rot}deg`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` } as CSSProperties} />)}
    </div>
  );
}
