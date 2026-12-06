'use client';

// The course wrap card and the "Share your achievement" pop-up that opens from the course results
// page. The card is drawn on the tenant's Site Settings colours (primary behind, accent on the seal
// and score), saved as a PNG through html2canvas, and posted with a caption that links to the
// learner's certificate, so anyone who sees the post can check it.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, DownloadSimple, X } from '@phosphor-icons/react';
import { useTenant } from '@/components/TenantProvider';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import { prepareCopy } from '@/lib/html2canvas-copy';

const CONTROL_BLUE = '#3E93FF';
const LINKEDIN_BLUE = '#0A66C2';
const INK = '#10172A';
const DISPLAY = 'var(--font-display), sans-serif';
/** Cards are laid out at half their saved size: 540 wide, saved 1080 wide. */
const CARD_W = 540;

type Size = 'post' | 'square' | 'story';
/** Where the pieces sit in each size. Post is the approved layout; the others move the same pieces. */
const SIZES: Record<Size, {
  label: string; px: string; h: number;
  seal: { scale: number; right: number; top: number }; // right: how far past the card's right edge
  xpTop: number; scoreTop: number; titleTop: number; titleSize: number;
}> = {
  post:   { label: 'Post',   px: '1080 x 1350', h: 675, seal: { scale: 1,    right: -54, top: 20 },  xpTop: 118, scoreTop: 214, titleTop: 352, titleSize: 60 },
  square: { label: 'Square', px: '1080 x 1080', h: 540, seal: { scale: 0.74, right: -40, top: 28 },  xpTop: 100, scoreTop: 184, titleTop: 282, titleSize: 48 },
  story:  { label: 'Story',  px: '1080 x 1920', h: 960, seal: { scale: 1.15, right: -60, top: 110 }, xpTop: 190, scoreTop: 300, titleTop: 540, titleSize: 64 },
};

export type CourseShareData = {
  courseTitle: string;
  learner: string;
  /** Final score in percent; null for a course with nothing graded. */
  score: number | null;
  /** XP earned; null when the course has points switched off. */
  xp: number | null;
  certId: string;
  certUrl: string;
  issuedAt: string | null;
};

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** White or ink, whichever reads better on the colour. */
const onColour = (hex: string) => ((1.05 / (luminance(hex) + 0.05)) >= ((luminance(hex) + 0.05) / 0.05) ? '#FFFFFF' : INK);

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? 'L').slice(0, 2)).toUpperCase();
}

/** A long course title steps down so it stays within the card. */
function titleSize(base: number, title: string) {
  const n = title.length;
  return Math.round(base * (n > 60 ? 0.62 : n > 44 ? 0.75 : n > 30 ? 0.88 : 1));
}

const SEAL_EDGE = 'M160.0 10.0 L181.3 25.7 L206.4 17.3 L221.7 38.8 L248.2 38.6 L256.2 63.8 L281.4 71.8 L281.2 98.3 L302.7 113.6 L294.3 138.7 L310.0 160.0 L294.3 181.3 L302.7 206.4 L281.2 221.7 L281.4 248.2 L256.2 256.2 L248.2 281.4 L221.7 281.2 L206.4 302.7 L181.3 294.3 L160.0 310.0 L138.7 294.3 L113.6 302.7 L98.3 281.2 L71.8 281.4 L63.8 256.2 L38.6 248.2 L38.8 221.7 L17.3 206.4 L25.7 181.3 L10.0 160.0 L25.7 138.7 L17.3 113.6 L38.8 98.3 L38.6 71.8 L63.8 63.8 L71.8 38.6 L98.3 38.8 L113.6 17.3 L138.7 25.7 Z';

/** The card at its design size (540 wide). Saved at 2x. */
export function CourseWrapCard({ data, size }: { data: CourseShareData; size: Size }) {
  const { appName, appUrl, faviconUrl, primaryColor, accentColor } = useTenant();
  const s = SIZES[size];
  const h = s.h;
  const primary = primaryColor;
  const accent = accentColor;
  const fg = onColour(primary);
  const check = luminance(accent) > 0.6 ? INK : '#FFFFFF';
  let site = '';
  try { site = new URL(appUrl).host.replace(/^www\./, ''); } catch { site = typeof window !== 'undefined' ? window.location.host : ''; }
  const first = data.learner.trim().split(/\s+/)[0] ?? '';
  // a certificate fetched a moment after the pop-up opens has no date yet: it was issued today
  const [today] = useState(() => Date.now());
  const date = new Date(data.issuedAt ?? today).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const sticker: CSSProperties = { position: 'absolute', borderRadius: 14, padding: '12px 18px', boxShadow: '0 10px 24px -12px rgba(0,0,0,0.5)' };
  const big: CSSProperties = { fontFamily: DISPLAY, fontSize: 44, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.03em' };
  // Confetti and rings: the top group sits by the header, the middle one above the title, the
  // bottom one keeps its distance from the footer, so each size keeps them clear of the text.
  const mid = s.titleTop;
  const bot = (y: number) => h - (675 - y);

  return (
    <div style={{ width: CARD_W, height: h, position: 'relative', overflow: 'hidden', background: primary, color: fg, fontFamily: 'var(--platform-body-font), sans-serif' }}>
      <svg aria-hidden width={CARD_W} height={h} viewBox={`0 0 ${CARD_W} ${h}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        <defs>
          <pattern id="cw-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill={fg} fillOpacity="0.16" /></pattern>
        </defs>
        <rect x="0" y={h - 375} width="260" height="300" fill="url(#cw-dots)" />
        <circle cx="20" cy={h - 35} r="170" fill="none" stroke={fg} strokeOpacity="0.14" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="20" cy={h - 35} r="250" fill="none" stroke={fg} strokeOpacity="0.1" strokeWidth="2" />
        <circle cx="20" cy={h - 35} r="330" fill="none" stroke={fg} strokeOpacity="0.08" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="470" cy="20" r="150" fill="none" stroke={fg} strokeOpacity="0.08" strokeWidth="2" />
        <rect x="238" y="86" width="16" height="7" rx="2" fill={accent} transform="rotate(-28 246 90)" />
        <path d="M262 54 L265 63 L274 66 L265 69 L262 78 L259 69 L250 66 L259 63 Z" fill={fg} />
        <circle cx="250" cy="150" r="4" fill={fg} fillOpacity="0.7" />
        <rect x="252" y={mid - 56} width="14" height="6" rx="2" fill={fg} transform={`rotate(35 259 ${mid - 53})`} />
        <circle cx="190" cy={mid - 34} r="5" fill={accent} />
        <path d={`M496 ${bot(452)} L500 ${bot(464)} L512 ${bot(468)} L500 ${bot(472)} L496 ${bot(484)} L492 ${bot(472)} L480 ${bot(468)} L492 ${bot(464)} Z`} fill={accent} />
        <path d={`M452 ${bot(520)} q10 -14 20 0 t20 0 t20 0`} fill="none" stroke={fg} strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />
        <rect x="420" y={bot(560)} width="14" height="6" rx="2" fill={accent} transform={`rotate(20 427 ${bot(563)})`} />
        <circle cx="372" cy={bot(548)} r="3.5" fill={fg} fillOpacity="0.7" />
      </svg>

      {/* A box places the seal: html2canvas misplaces an absolutely positioned svg. */}
      <div style={{ position: 'absolute', left: CARD_W - 320 * s.seal.scale - s.seal.right, top: s.seal.top, width: 320 * s.seal.scale, height: 350 * s.seal.scale }}>
        <svg role="img" aria-label="Completion seal" width="100%" height="100%" viewBox="0 0 320 350" style={{ display: 'block' }}>
        <path d="M112 250 L92 335 L120 318 L138 345 L160 280 Z" fill={accent} opacity="0.75" />
        <path d="M208 250 L228 335 L200 318 L182 345 L160 280 Z" fill={accent} opacity="0.75" />
        <path d={SEAL_EDGE} fill={accent} stroke={accent} strokeWidth="8" strokeLinejoin="round" />
        <circle cx="160" cy="160" r="104" fill="none" stroke={check} strokeOpacity="0.6" strokeWidth="3" strokeDasharray="6 8" />
        <path d="M112 162 L144 194 L210 126" fill="none" stroke={check} strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div style={{ position: 'relative', padding: '34px 34px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
        {faviconUrl
          ? <span style={{ width: 30, height: 30, borderRadius: 8, background: '#FFFFFF', padding: 2, boxSizing: 'border-box', flexShrink: 0 }}><img src={faviconUrl} alt="" crossOrigin="anonymous" style={{ width: 26, height: 26, borderRadius: 6, objectFit: 'cover', display: 'block' }} /></span>
          : <span style={{ width: 30, height: 30, borderRadius: 8, background: '#FFFFFF', color: INK, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 11, flexShrink: 0 }}>{initials(appName || '')}</span>}
        <span style={{ fontSize: 14, fontWeight: 900 }}>{first ? `${first}'s course wrap` : 'My course wrap'}</span>
      </div>

      {data.xp !== null && (
        <div style={{ ...sticker, left: 30, top: s.xpTop, transform: 'rotate(-5deg)', background: '#FFFFFF', color: INK }}>
          <div style={big}>{data.xp.toLocaleString('en-US')}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4A5468', marginTop: 4 }}>XP earned</div>
        </div>
      )}
      {data.score !== null && (
        <div style={{ ...sticker, left: data.xp !== null ? 96 : 30, top: data.xp !== null ? s.scoreTop : s.xpTop, transform: 'rotate(4deg)', background: accent, color: '#000000' }}>
          <div style={big}>{data.score}%</div>
          <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>final score</div>
        </div>
      )}

      <div style={{ position: 'absolute', left: 34, right: 34, top: s.titleTop }}>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 900, fontFamily: DISPLAY }}>I have completed</p>
        <h2 style={{ margin: '6px 0 0', fontFamily: DISPLAY, fontSize: titleSize(s.titleSize, data.courseTitle), lineHeight: 0.98, fontWeight: 900, letterSpacing: '-0.035em', overflowWrap: 'anywhere' }}>
          {data.courseTitle}
        </h2>
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: '#FFFFFF', color: INK, padding: '16px 34px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ width: 42, height: 42, borderRadius: '50%', background: accent, color: INK, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 14, flexShrink: 0 }}>{initials(data.learner)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 900 }}>{data.learner}</div>
          <div style={{ fontSize: 12, color: '#4A5468', marginTop: 2 }}>{appName ? `${appName}, ${date}` : date}</div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 10, lineHeight: 1.45, color: '#4A5468', flexShrink: 0 }}>
          <div>Verify at {site}</div>
          <div>ID {data.certId}</div>
        </div>
      </div>
    </div>
  );
}

function captionFor(data: CourseShareData, appName: string) {
  const facts = [data.score !== null && `a final score of ${data.score}%`, data.xp !== null && `${data.xp.toLocaleString('en-US')} XP earned`].filter(Boolean);
  const where = appName ? ` on ${appName}` : '';
  const line = `I have completed ${data.courseTitle}${where}${facts.length ? `, with ${facts.join(' and ')}` : ''}.`;
  return `${line}\n\nSee my certificate: ${data.certUrl}`;
}

type Png = { blob: Blob; name: string };

export function CourseShareModal({ data, isDark, onClose }: { data: CourseShareData; isDark: boolean; onClose: () => void }) {
  const C = isDark ? DARK_C : LIGHT_C;
  const { appName, primaryColor } = useTenant();
  const [size, setSize] = useState<Size>('post');
  const [caption, setCaption] = useState(() => captionFor(data, appName || ''));
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [narrow, setNarrow] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const chosen = SIZES[size];

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const fit = () => setNarrow(window.innerWidth < 820);
    fit();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', fit);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', fit); };
  }, [onClose]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const makePng = async (which: Size): Promise<Png> => {
    const node = exportRef.current?.querySelector<HTMLElement>(`[data-card="${which}"]`);
    if (!node) throw new Error('not rendered');
    const html2canvas = (await import('html2canvas')).default;
    await document.fonts.ready;
    const canvas = await html2canvas(node, {
      scale: 1080 / CARD_W, useCORS: true, backgroundColor: primaryColor || null, width: CARD_W, height: SIZES[which].h,
      onclone: (doc, el) => prepareCopy(doc, el),
    });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(out => (out ? resolve(out) : reject(new Error('empty image'))), 'image/png'));
    return { blob, name: `${slug(data.courseTitle) || 'course'}-${which}.png` };
  };
  const savePng = ({ blob, name }: Png) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Made ahead for each size, so a phone's share sheet can open straight from the tap: Safari
  // refuses it once the tap is a moment old.
  const [ready, setReady] = useState<{ size: Size; png: Png } | null>(null);
  const makeRef = useRef(makePng);
  useEffect(() => { makeRef.current = makePng; });
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      makeRef.current(size).then(png => { if (!cancelled) setReady({ size, png }); }).catch(() => { /* made on the tap instead */ });
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [size]);
  const pngNow = async () => (ready?.size === size ? ready.png : makePng(size));

  const download = async () => {
    setBusy(true);
    try {
      savePng(await pngNow());
      setSaved(true);
      setToast('Image saved to your downloads.');
    } catch { setToast('Could not make the image. Please try again.'); }
    setBusy(false);
  };

  // LinkedIn takes no image from a website. Phones get the share sheet with the image attached;
  // computers open LinkedIn with the caption filled in, for the learner to add the saved image.
  const postOnLinkedIn = async () => {
    const linkedIn = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(caption)}`;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const pre = ready?.size === size ? ready.png : null;
    if (touch && pre) {
      const file = new File([pre.blob], pre.name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: caption }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
      }
    }
    const tab = window.open('about:blank', '_blank');
    if (!saved) {
      setBusy(true);
      try { savePng(await pngNow()); setSaved(true); } catch { setToast('Could not make the image. Please try again.'); }
      setBusy(false);
    }
    if (tab) { tab.opener = null; tab.location.href = linkedIn; setToast('Add the saved image to your LinkedIn post.'); }
    else setToast('Open LinkedIn and add the saved image to a new post.');
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(caption); setToast('Caption copied.'); } catch { setToast('Could not copy. Select the caption and copy it.'); }
  };
  const firstLine = caption.split('\n')[0];
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(firstLine)}&url=${encodeURIComponent(data.certUrl)}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(caption)}`;

  // The preview: the chosen size scaled into a 400 x 500 box (or the phone's width).
  const boxW = narrow ? Math.min(320, typeof window !== 'undefined' ? window.innerWidth - 72 : 320) : 400;
  const scale = Math.min(boxW / CARD_W, (narrow ? 380 : 500) / chosen.h);
  const btn: CSSProperties = { font: 'inherit', fontSize: 15, fontWeight: 700, minHeight: 48, borderRadius: 12, border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: busy ? 'wait' : 'pointer', width: '100%' };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div role="presentation" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(16,23,42,0.6)', display: 'flex', alignItems: narrow ? 'flex-start' : 'center', justifyContent: 'center', overflowY: 'auto', padding: narrow ? 12 : 24 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="course-share-title" onClick={e => e.stopPropagation()}
        style={{ position: 'relative', width: '100%', maxWidth: 940, background: isDark ? '#1E1F26' : '#FFFFFF', color: C.text, borderRadius: 20, padding: narrow ? 20 : '28px 32px', display: 'flex', flexDirection: narrow ? 'column' : 'row', gap: narrow ? 20 : 36, alignItems: narrow ? 'center' : 'flex-start', boxShadow: '0 24px 60px -20px rgba(0,0,0,0.5)', margin: 'auto 0' }}>

        <div style={{ width: CARD_W * scale, height: chosen.h * scale, flexShrink: 0, borderRadius: 14, overflow: 'hidden' }}>
          <div style={{ width: CARD_W, height: chosen.h, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <CourseWrapCard data={data} size={size} />
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0, width: narrow ? '100%' : undefined, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <h2 id="course-share-title" style={{ margin: 0, fontSize: 24, fontWeight: 900, fontFamily: DISPLAY }}>Share your achievement</h2>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"
              style={{ width: 36, height: 36, borderRadius: 10, border: 0, background: C.pill, color: C.text, display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0, ...(narrow ? { position: 'absolute', top: 12, right: 12 } : {}) }}>
              <X size={16} weight="bold" />
            </button>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5, color: C.muted }}>Save the image and post it. Anyone who sees it can open your certificate and check it is real.</p>

          <div style={{ marginTop: 20, fontSize: 13, fontWeight: 700 }} id="course-share-size">Size</div>
          <div role="radiogroup" aria-labelledby="course-share-size" style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(Object.keys(SIZES) as Size[]).map(id => (
              <button key={id} type="button" role="radio" aria-checked={size === id} onClick={() => setSize(id)}
                style={{ font: 'inherit', fontSize: 13, fontWeight: 700, padding: '9px 12px', borderRadius: 10, border: 0, cursor: 'pointer', background: size === id ? CONTROL_BLUE : C.pill, color: size === id ? '#FFFFFF' : C.text }}>
                {id === 'post' ? `${SIZES[id].label}, ${SIZES[id].px}` : SIZES[id].label}
              </button>
            ))}
          </div>

          <label htmlFor="course-share-caption" style={{ marginTop: 18, fontSize: 13, fontWeight: 700 }}>Caption</label>
          <textarea id="course-share-caption" value={caption} onChange={e => setCaption(e.target.value)}
            style={{ marginTop: 8, font: 'inherit', fontSize: 14, lineHeight: 1.5, color: C.text, background: C.input, border: 0, borderRadius: 12, padding: '12px 14px', height: 112, resize: 'none', boxSizing: 'border-box', width: '100%' }} />

          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {saved ? (
              <button type="button" onClick={download} disabled={busy} style={{ ...btn, background: '#FFFFFF', boxShadow: 'inset 0 0 0 1.5px #12A150', color: '#0E7A3C' }}>
                <CheckCircle size={18} weight="fill" color="#12A150" /> Image saved. Download again
              </button>
            ) : (
              <button type="button" onClick={download} disabled={busy} style={{ ...btn, background: CONTROL_BLUE, color: '#FFFFFF' }}>
                <DownloadSimple size={18} weight="bold" /> 1. Download image
              </button>
            )}
            <button type="button" onClick={postOnLinkedIn} disabled={busy}
              style={{ ...btn, background: saved ? LINKEDIN_BLUE : C.pill, color: saved ? '#FFFFFF' : C.text }}>
              <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden fill={saved ? '#FFFFFF' : LINKEDIN_BLUE}><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
              2. Post on LinkedIn
            </button>
            <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
              <button type="button" onClick={copy} style={{ font: 'inherit', background: 'none', border: 0, padding: 4, color: C.text, cursor: 'pointer' }}>Copy caption</button>
              <a href={xHref} target="_blank" rel="noopener noreferrer" style={{ padding: 4, color: C.text, textDecoration: 'none' }}>Share on X</a>
              <a href={waHref} target="_blank" rel="noopener noreferrer" style={{ padding: 4, color: C.text, textDecoration: 'none' }}>Share on WhatsApp</a>
            </div>
          </div>
          <p style={{ margin: '12px 0 0', fontSize: 12, lineHeight: 1.5, color: C.muted }}>Post on LinkedIn opens LinkedIn in a new tab with your caption filled in. Add the image you saved, then post.</p>
        </div>
      </div>

      {toast && (
        <div role="status" style={{ position: 'fixed', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 101, background: '#18181B', color: '#FFFFFF', borderRadius: 12, padding: '12px 18px', fontSize: 14, fontWeight: 700, maxWidth: 'calc(100% - 32px)' }}>{toast}</div>
      )}

      {/* Full-size copies for html2canvas, which mis-draws scaled content. */}
      <div ref={exportRef} aria-hidden style={{ position: 'fixed', top: 0, left: -10000, zIndex: -1 }}>
        {(Object.keys(SIZES) as Size[]).map(id => <div key={id} data-card={id}><CourseWrapCard data={data} size={id} /></div>)}
      </div>
    </div>,
    document.body,
  );
}
