// The certificate's link picture: what LinkedIn, X and WhatsApp show when a learner posts their
// certificate link. Drawn per certificate on the Site Settings colours, in the course wrap card's
// look (components/CourseShare.tsx). XP only, never the score.

import { ImageResponse } from 'next/og';
import { INK, initials, onColour } from '@/lib/share-card';
import { Brand, loadShareCard, sealUri, svgUri } from '@/lib/share-card-server';

export const alt = 'Certificate of completion';
export const size = { width: 1200, height: 627 };
export const contentType = 'image/png';
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await loadShareCard(id);
  const { facts, primary, accent, fg, appName } = card;

  // The mockup is 600 x 314; drawn here at 2x.
  const deco = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="628" viewBox="0 0 600 314">
    <defs><pattern id="d" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="${fg}" fill-opacity="0.16"/></pattern></defs>
    <rect x="0" y="150" width="220" height="164" fill="url(#d)"/>
    <circle cx="10" cy="300" r="120" fill="none" stroke="${fg}" stroke-opacity="0.14" stroke-width="2" stroke-dasharray="6 10"/>
    <circle cx="10" cy="300" r="180" fill="none" stroke="${fg}" stroke-opacity="0.1" stroke-width="2"/>
    <path d="M372 26 L375 34 L383 37 L375 40 L372 48 L369 40 L361 37 L369 34 Z" fill="${fg}"/>
    <rect x="300" y="40" width="14" height="6" rx="2" fill="${accent}" transform="rotate(-28 307 43)"/>
    <circle cx="350" cy="280" r="3.5" fill="${fg}" fill-opacity="0.7"/>
    <path d="M560 262 q8 -11 16 0 t16 0" fill="none" stroke="${fg}" stroke-opacity="0.8" stroke-width="3" stroke-linecap="round"/>
  </svg>`);

  const title = facts?.title ?? 'Certificate';
  const titleSize = title.length > 60 ? 48 : title.length > 40 ? 58 : 76;

  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 627, display: 'flex', position: 'relative', background: primary, color: fg, fontFamily: 'Lato' }}>
        <img src={deco} width={1200} height={628} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
        <img src={sealUri(card)} width={256} height={280} alt="" style={{ position: 'absolute', left: 908, top: 26 }} />

        <div style={{ position: 'absolute', left: 60, top: 44, height: 64, display: 'flex', alignItems: 'center' }}>
          <Brand card={card} h={64} />
        </div>

        <div style={{ position: 'absolute', left: 96, top: 176, width: 600, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 34, fontWeight: 900 }}>{facts ? 'I have completed' : 'Certificate'}</div>
          {facts && <div style={{ marginTop: 8, fontSize: titleSize, lineHeight: 1, fontWeight: 900, letterSpacing: '-0.035em' }}>{title}</div>}
          {facts && appName && <div style={{ marginTop: 14, fontSize: 30, fontWeight: 900, opacity: 0.85 }}>{`on ${appName}`}</div>}
        </div>

        {facts?.xp != null && (
          <div style={{ position: 'absolute', left: 660, top: 392, transform: 'rotate(-5deg)', background: '#FFFFFF', color: INK, borderRadius: 24, padding: '16px 26px', display: 'flex', flexDirection: 'column', boxShadow: '0 16px 36px -20px rgba(0,0,0,0.5)' }}>
            <div style={{ fontSize: 56, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.03em' }}>{facts.xp.toLocaleString('en-US')}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#4A5468', marginTop: 6 }}>XP earned</div>
          </div>
        )}

        {facts && (
          <div style={{ position: 'absolute', left: 60, bottom: 44, display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{ width: 64, height: 64, borderRadius: 32, background: accent, color: onColour(accent), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 22 }}>{initials(facts.learner)}</div>
            <div style={{ fontSize: 30, fontWeight: 900 }}>{facts.learner}</div>
          </div>
        )}
      </div>
    ),
    { ...size, fonts: card.fonts },
  );
}
