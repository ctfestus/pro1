'use client';

// The course wrap card and the share section on the course results page. The card is drawn on the
// tenant's Site Settings colours (primary behind, accent on the seal), saved as a PNG through
// html2canvas. Post on LinkedIn shares the certificate link, which LinkedIn shows with the
// certificate's link picture (app/certificate/[id]/opengraph-image.tsx).

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DownloadSimple } from '@phosphor-icons/react';
import { useTenant } from '@/components/TenantProvider';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import { prepareCopy } from '@/lib/html2canvas-copy';
import { INK, SEAL_CHECK, SEAL_EDGE, SEAL_RIBBONS, initials, onColour, sealMark } from '@/lib/share-card';

const LINKEDIN_BLUE = '#0A66C2';
const DISPLAY = 'var(--font-display), sans-serif';
/** The card is laid out at half its saved size: 540 x 675, saved 1080 x 1350. */
const CARD_W = 540;
const CARD_H = 675;

export type CourseShareData = {
  courseTitle: string;
  learner: string;
  /** XP earned; null when the course has points switched off. */
  xp: number | null;
  certId: string;
  certUrl: string;
};

/** A long course title steps down so it stays within the card. */
function titleSize(title: string) {
  const n = title.length;
  return Math.round(60 * (n > 60 ? 0.62 : n > 44 ? 0.75 : n > 30 ? 0.88 : 1));
}

/** The card at its design size. Saved at 2x. */
export function CourseWrapCard({ data }: { data: CourseShareData }) {
  const { appName, appUrl, faviconUrl, logoUrl, logoDarkUrl, primaryColor: primary, accentColor: accent } = useTenant();
  const fg = onColour(primary);
  // The logo made for this background: the dark-mode one (light lettering) on a dark primary.
  const logo = fg === '#FFFFFF' ? logoDarkUrl || logoUrl : logoUrl || logoDarkUrl;
  const mark = sealMark(accent);
  let site = '';
  try { site = new URL(appUrl).host.replace(/^www\./, ''); } catch { site = typeof window !== 'undefined' ? window.location.host : ''; }

  return (
    <div style={{ width: CARD_W, height: CARD_H, position: 'relative', overflow: 'hidden', background: primary, color: fg, fontFamily: 'var(--platform-body-font), sans-serif' }}>
      <svg aria-hidden width={CARD_W} height={CARD_H} viewBox={`0 0 ${CARD_W} ${CARD_H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        <defs>
          <pattern id="cw-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill={fg} fillOpacity="0.16" /></pattern>
        </defs>
        <rect x="0" y="300" width="260" height="300" fill="url(#cw-dots)" />
        <circle cx="20" cy="640" r="170" fill="none" stroke={fg} strokeOpacity="0.14" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="20" cy="640" r="250" fill="none" stroke={fg} strokeOpacity="0.1" strokeWidth="2" />
        <circle cx="20" cy="640" r="330" fill="none" stroke={fg} strokeOpacity="0.08" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="470" cy="20" r="150" fill="none" stroke={fg} strokeOpacity="0.08" strokeWidth="2" />
        <rect x="238" y="86" width="16" height="7" rx="2" fill={accent} transform="rotate(-28 246 90)" />
        <path d="M262 54 L265 63 L274 66 L265 69 L262 78 L259 69 L250 66 L259 63 Z" fill={fg} />
        <circle cx="250" cy="150" r="4" fill={fg} fillOpacity="0.7" />
        <rect x="252" y="296" width="14" height="6" rx="2" fill={fg} transform="rotate(35 259 299)" />
        <circle cx="190" cy="318" r="5" fill={accent} />
        <path d="M496 452 L500 464 L512 468 L500 472 L496 484 L492 472 L480 468 L492 464 Z" fill={accent} />
        <path d="M452 520 q10 -14 20 0 t20 0 t20 0" fill="none" stroke={fg} strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />
        <rect x="420" y="560" width="14" height="6" rx="2" fill={accent} transform="rotate(20 427 563)" />
        <circle cx="372" cy="548" r="3.5" fill={fg} fillOpacity="0.7" />
      </svg>

      {/* A box places the seal: html2canvas misplaces an absolutely positioned svg. */}
      <div style={{ position: 'absolute', left: CARD_W - 320 + 54, top: 20, width: 320, height: 350 }}>
        <svg role="img" aria-label="Completion seal" width="100%" height="100%" viewBox="0 0 320 350" style={{ display: 'block' }}>
          {SEAL_RIBBONS.map(d => <path key={d} d={d} fill={accent} opacity="0.75" />)}
          <path d={SEAL_EDGE} fill={accent} stroke={accent} strokeWidth="8" strokeLinejoin="round" />
          <circle cx="160" cy="160" r="104" fill="none" stroke={mark} strokeOpacity="0.6" strokeWidth="3" strokeDasharray="6 8" />
          <path d={SEAL_CHECK} fill="none" stroke={mark} strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div style={{ position: 'relative', padding: '34px 34px 0', display: 'flex', alignItems: 'center', gap: 10, height: 46 }}>
        {logo
          ? <img src={logo} alt={appName || ''} crossOrigin="anonymous" style={{ height: 46, maxWidth: 220, objectFit: 'contain', objectPosition: 'left center', display: 'block' }} />
          : <>
            {faviconUrl
              ? <img src={faviconUrl} alt="" crossOrigin="anonymous" style={{ width: 30, height: 30, borderRadius: 8, objectFit: 'cover', display: 'block', background: '#FFFFFF', flexShrink: 0 }} />
              : <span style={{ width: 30, height: 30, borderRadius: 8, background: '#FFFFFF', color: INK, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 11, flexShrink: 0 }}>{initials(appName || '')}</span>}
            {appName && <span style={{ fontSize: 14, fontWeight: 900 }}>{appName}</span>}
          </>}
      </div>

      {data.xp !== null && (
        <div style={{ position: 'absolute', left: 30, top: 150, transform: 'rotate(-5deg)', background: '#FFFFFF', color: INK, borderRadius: 14, padding: '12px 18px', boxShadow: '0 10px 24px -12px rgba(0,0,0,0.5)' }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 44, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.03em' }}>{data.xp.toLocaleString('en-US')}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4A5468', marginTop: 4 }}>XP earned</div>
        </div>
      )}

      <div style={{ position: 'absolute', left: 34, right: 34, top: 352 }}>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 900, fontFamily: DISPLAY }}>I have completed</p>
        <h2 style={{ margin: '6px 0 0', fontFamily: DISPLAY, fontSize: titleSize(data.courseTitle), lineHeight: 0.98, fontWeight: 900, letterSpacing: '-0.035em', overflowWrap: 'anywhere' }}>
          {data.courseTitle}
        </h2>
        {appName && <p style={{ margin: '12px 0 0', fontSize: 22, fontWeight: 900, fontFamily: DISPLAY, opacity: 0.85 }}>on {appName}</p>}
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: '#FFFFFF', color: INK, padding: '16px 34px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ width: 42, height: 42, borderRadius: '50%', background: accent, color: onColour(accent), display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 14, flexShrink: 0 }}>{initials(data.learner)}</span>
        <div style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 900 }}>{data.learner}</div>
        <div style={{ textAlign: 'right', fontSize: 10, lineHeight: 1.45, color: '#4A5468', flexShrink: 0 }}>
          <div>Verify at {site}</div>
          <div>ID {data.certId}</div>
        </div>
      </div>
    </div>
  );
}

function captionFor(data: CourseShareData, appName: string) {
  const where = appName ? ` on ${appName}` : '';
  const xp = data.xp !== null ? `, with ${data.xp.toLocaleString('en-US')} XP earned` : '';
  return `I have completed ${data.courseTitle}${where}${xp}.\n\nSee my certificate: ${data.certUrl}`;
}

const LinkedInMark = ({ size, fill }: { size: number; fill: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill={fill}><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
);

/** The share section on the results page: the card, its caption, the share buttons and the certificate links. */
export function CourseShareSection({ data, isDark, profileHref }: { data: CourseShareData; isDark: boolean; profileHref: string }) {
  const C = isDark ? DARK_C : LIGHT_C;
  const { appName, primaryColor } = useTenant();
  const [caption, setCaption] = useState(() => captionFor(data, appName || ''));
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [narrow, setNarrow] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fit = () => setNarrow(window.innerWidth < 760);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const download = async () => {
    const node = exportRef.current;
    if (!node) return;
    setBusy(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      await document.fonts.ready;
      const canvas = await html2canvas(node, {
        scale: 1080 / CARD_W, useCORS: true, backgroundColor: primaryColor || null, width: CARD_W, height: CARD_H,
        onclone: (doc, el) => prepareCopy(doc, el),
      });
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(out => (out ? resolve(out) : reject(new Error('empty image'))), 'image/png'));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.courseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course'}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast('Image saved to your downloads.');
    } catch { setToast('Could not make the image. Please try again.'); }
    setBusy(false);
  };

  const copy = async (done: string) => {
    try { await navigator.clipboard.writeText(caption); setToast(done); } catch { setToast('Could not copy. Select the caption and copy it.'); }
  };

  // Opens a LinkedIn post with the caption filled in. LinkedIn turns the certificate link in it into
  // a preview with the certificate's link picture. The caption is also copied, in case LinkedIn
  // drops the text: copied before the tab opens, as a page that has lost focus cannot copy.
  const postOnLinkedIn = () => {
    const text = caption.includes(data.certUrl) ? caption : `${caption}\n\n${data.certUrl}`;
    const copied = navigator.clipboard?.writeText(text);
    window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    copied?.then(() => setToast('Caption copied too, in case LinkedIn leaves it out.')).catch(() => {});
  };

  const firstLine = caption.split('\n')[0];
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(firstLine)}&url=${encodeURIComponent(data.certUrl)}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(caption)}`;

  const boxW = narrow ? Math.min(320, typeof window !== 'undefined' ? window.innerWidth - 72 : 320) : 400;
  const scale = boxW / CARD_W;
  const btn: CSSProperties = { font: 'inherit', fontSize: 15, fontWeight: 700, minHeight: 48, borderRadius: 12, border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: busy ? 'wait' : 'pointer', textDecoration: 'none' };
  const textLink: CSSProperties = { font: 'inherit', background: 'none', border: 0, padding: '4px 0', color: C.text, cursor: 'pointer', textDecoration: 'none' };

  return (
    <div style={{ background: C.card, color: C.text, borderRadius: 12, padding: narrow ? 20 : '28px 32px', display: 'flex', flexDirection: narrow ? 'column' : 'row', gap: narrow ? 20 : 36, alignItems: narrow ? 'center' : 'stretch', boxShadow: isDark ? 'none' : '0 1px 4px rgba(0,0,0,0.06)' }}>
      <div style={{ width: CARD_W * scale, height: CARD_H * scale, flexShrink: 0, borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ width: CARD_W, height: CARD_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <CourseWrapCard data={data} />
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0, width: narrow ? '100%' : undefined, display: 'flex', flexDirection: 'column' }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 900, fontFamily: DISPLAY }}>Share your achievement</h2>
        <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5, color: C.muted }}>Save the image and post it. Anyone who sees it can open your certificate and check it is real.</p>

        <label htmlFor="course-share-caption" style={{ marginTop: 18, fontSize: 13, fontWeight: 700 }}>Caption</label>
        <textarea id="course-share-caption" value={caption} onChange={e => setCaption(e.target.value)}
          style={{ marginTop: 8, font: 'inherit', fontSize: 14, lineHeight: 1.5, color: C.text, background: C.input, border: 0, borderRadius: 12, padding: '12px 14px', height: 116, resize: 'none', boxSizing: 'border-box', width: '100%' }} />

        <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <button type="button" onClick={postOnLinkedIn} style={{ ...btn, background: LINKEDIN_BLUE, color: '#FFFFFF' }}>
            <LinkedInMark size={18} fill="#FFFFFF" /> Post on LinkedIn
          </button>
          <button type="button" onClick={download} disabled={busy} style={{ ...btn, background: C.pill, color: C.text }}>
            <DownloadSimple size={18} weight="bold" /> Download image
          </button>
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.5, color: C.muted }}>Post on LinkedIn opens a new post with your caption filled in. The certificate link in it shows as a preview with a picture of your certificate.</p>
        <div style={{ marginTop: 10, display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
          <button type="button" onClick={() => copy('Caption copied.')} style={textLink}>Copy caption</button>
          <a href={xHref} target="_blank" rel="noopener noreferrer" style={textLink}>Share on X</a>
          <a href={waHref} target="_blank" rel="noopener noreferrer" style={textLink}>Share on WhatsApp</a>
        </div>

        <div style={{ marginTop: 'auto', paddingTop: 18, borderTop: `1px solid ${C.divider}`, display: 'flex', flexDirection: narrow ? 'column' : 'row', gap: 10 }}>
          <a href={`/certificate/${data.certId}`} target="_blank" rel="noopener noreferrer" style={{ ...btn, flex: 1, minHeight: 44, fontSize: 14, background: C.pill, color: C.text }}>View your certificate</a>
          <a href={profileHref} target="_blank" rel="noopener noreferrer" style={{ ...btn, flex: 1, minHeight: 44, fontSize: 14, background: LINKEDIN_BLUE, color: '#FFFFFF' }}>
            <LinkedInMark size={16} fill="#FFFFFF" /> Add to LinkedIn profile
          </a>
        </div>
      </div>

      {toast && (
        <div role="status" style={{ position: 'fixed', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 101, background: '#18181B', color: '#FFFFFF', borderRadius: 12, padding: '12px 18px', fontSize: 14, fontWeight: 700, maxWidth: 'calc(100% - 32px)' }}>{toast}</div>
      )}

      {/* A full-size copy for html2canvas, which mis-draws scaled content. */}
      <div aria-hidden style={{ position: 'fixed', top: 0, left: -10000, zIndex: -1 }}>
        <div ref={exportRef}><CourseWrapCard data={data} /></div>
      </div>
    </div>
  );
}
