// The course wrap card as a 1080 x 1350 PNG, for the completion email: shown in the email and
// saved with ?download=1. The same card as the results page (components/CourseShare.tsx), drawn on
// the server at 2x its 540 x 675 layout.

import { ImageResponse } from 'next/og';
import { INK, initials, onColour } from '@/lib/share-card';
import { Brand, loadShareCard, sealUri, svgUri } from '@/lib/share-card-server';


export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await loadShareCard(id);
  const { facts, primary, accent, fg, appName, host } = card;
  if (!facts) return new Response('Not found', { status: 404 });

  const deco = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 540 675">
    <defs><pattern id="d" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="${fg}" fill-opacity="0.16"/></pattern></defs>
    <rect x="0" y="300" width="260" height="300" fill="url(#d)"/>
    <circle cx="20" cy="640" r="170" fill="none" stroke="${fg}" stroke-opacity="0.14" stroke-width="2" stroke-dasharray="6 10"/>
    <circle cx="20" cy="640" r="250" fill="none" stroke="${fg}" stroke-opacity="0.1" stroke-width="2"/>
    <circle cx="20" cy="640" r="330" fill="none" stroke="${fg}" stroke-opacity="0.08" stroke-width="2" stroke-dasharray="6 10"/>
    <circle cx="470" cy="20" r="150" fill="none" stroke="${fg}" stroke-opacity="0.08" stroke-width="2"/>
    <rect x="238" y="86" width="16" height="7" rx="2" fill="${accent}" transform="rotate(-28 246 90)"/>
    <path d="M262 54 L265 63 L274 66 L265 69 L262 78 L259 69 L250 66 L259 63 Z" fill="${fg}"/>
    <circle cx="250" cy="150" r="4" fill="${fg}" fill-opacity="0.7"/>
    <rect x="252" y="296" width="14" height="6" rx="2" fill="${fg}" transform="rotate(35 259 299)"/>
    <circle cx="190" cy="318" r="5" fill="${accent}"/>
    <path d="M496 452 L500 464 L512 468 L500 472 L496 484 L492 472 L480 468 L492 464 Z" fill="${accent}"/>
    <path d="M452 520 q10 -14 20 0 t20 0 t20 0" fill="none" stroke="${fg}" stroke-opacity="0.8" stroke-width="3" stroke-linecap="round"/>
    <rect x="420" y="560" width="14" height="6" rx="2" fill="${accent}" transform="rotate(20 427 563)"/>
    <circle cx="372" cy="548" r="3.5" fill="${fg}" fill-opacity="0.7"/>
  </svg>`);
  const n = facts.title.length;
  const titleSize = Math.round(120 * (n > 60 ? 0.62 : n > 44 ? 0.75 : n > 30 ? 0.88 : 1));

  const image = new ImageResponse(
    (
      <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', background: primary, color: fg, fontFamily: 'Lato' }}>
        <img src={deco} width={1080} height={1350} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
        <img src={sealUri(card)} width={640} height={700} alt="" style={{ position: 'absolute', left: 548, top: 40 }} />

        <div style={{ position: 'absolute', left: 68, top: 68, height: 92, display: 'flex', alignItems: 'center' }}>
          <Brand card={card} h={92} />
        </div>

        {facts.xp != null && (
          <div style={{ position: 'absolute', left: 60, top: 300, transform: 'rotate(-5deg)', background: '#FFFFFF', color: INK, borderRadius: 28, padding: '24px 36px', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 48px -24px rgba(0,0,0,0.5)' }}>
            <div style={{ fontSize: 88, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.03em' }}>{facts.xp.toLocaleString('en-US')}</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#4A5468', marginTop: 8 }}>XP earned</div>
          </div>
        )}

        <div style={{ position: 'absolute', left: 68, right: 68, top: 704, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 48, fontWeight: 900 }}>I have completed</div>
          <div style={{ marginTop: 12, fontSize: titleSize, lineHeight: 0.98, fontWeight: 900, letterSpacing: '-0.035em' }}>{facts.title}</div>
          {appName && <div style={{ marginTop: 24, fontSize: 44, fontWeight: 900, opacity: 0.85 }}>{`on ${appName}`}</div>}
        </div>

        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 148, background: '#FFFFFF', color: INK, padding: '0 68px', display: 'flex', alignItems: 'center', gap: 28 }}>
          <div style={{ width: 84, height: 84, borderRadius: 42, background: accent, color: onColour(accent), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 28, flexShrink: 0 }}>{initials(facts.learner)}</div>
          <div style={{ flex: 1, display: 'flex', fontSize: 32, fontWeight: 900 }}>{facts.learner}</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: 20, lineHeight: 1.45, color: '#4A5468' }}>
            {host && <div>{`Verify at ${host}`}</div>}
            <div>{`ID ${id}`}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, fonts: card.fonts },
  );

  if (new URL(req.url).searchParams.get('download') !== '1') return image;
  const name = facts.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'certificate';
  const headers = new Headers(image.headers);
  headers.set('Content-Disposition', `attachment; filename="${name}.png"`);
  return new Response(image.body, { status: image.status, headers });
}
