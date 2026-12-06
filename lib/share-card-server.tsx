// Server side of the course wrap card: what the certificate's two server-drawn pictures share,
// the link picture (app/certificate/[id]/opengraph-image.tsx) and the card the completion email
// links to (app/certificate/[id]/card/route.tsx). XP only, never the score.

import { adminClient } from '@/lib/admin-client';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { getLandingSiteSettingsOrDefault } from '@/lib/get-landing-page-data';
import { resolveConfig } from '@/lib/site-templates';
import { INK, SEAL_CHECK, SEAL_EDGE, SEAL_RIBBONS, initials, onColour, sealMark } from '@/lib/share-card';

export const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/** Lato from Google Fonts as TTF (the image renderer takes no woff2). Null falls back to the built-in font. */
async function lato(weight: number) {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Lato:wght@${weight}`)).text();
    const url = /src: url\((.+?)\) format\('(?:truetype|opentype)'\)/.exec(css)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch { return null; }
}

/** A PNG or JPEG as a data URI with its size, when it is a format the renderer can draw. */
async function picture(url: string) {
  try {
    const res = await fetch(url);
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/image\/(png|jpeg)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // A PNG keeps its width and height at bytes 16-23; anything else is drawn square.
    const png = type === 'image/png' && buf.length > 24;
    return { src: `data:${type};base64,${buf.toString('base64')}`, ratio: png ? buf.readUInt32BE(16) / buf.readUInt32BE(20) : 1 };
  } catch { return null; }
}

async function certificateFacts(id: string) {
  const db = adminClient();
  const { data: cert } = await db
    .from('certificates')
    .select('student_id, student_name, course_id, ve_id, learning_path_id, revoked')
    .eq('id', id)
    .maybeSingle();
  if (!cert || cert.revoked) return null;

  const [table, contentId] = cert.ve_id ? ['virtual_experiences', cert.ve_id]
    : cert.learning_path_id ? ['learning_paths', cert.learning_path_id]
    : ['courses', cert.course_id];
  const { data: content } = contentId
    ? await db.from(table).select('title').eq('id', contentId).maybeSingle()
    : { data: null };

  let xp: number | null = null;
  if (cert.course_id && cert.student_id) {
    const { data: attempt } = await db
      .from('course_attempts')
      .select('points')
      .eq('course_id', cert.course_id)
      .eq('student_id', cert.student_id)
      .eq('passed', true)
      .order('points', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (attempt?.points) xp = attempt.points;
  }
  return { title: (content?.title as string | undefined) || 'Course', learner: cert.student_name as string, xp };
}

/** The certificate, the Site Settings colours, the logo and the fonts. facts is null for a missing or revoked certificate. */
export async function loadShareCard(id: string) {
  const [facts, t, site, black, regular] = await Promise.all([
    certificateFacts(id),
    getTenantSettings(),
    getLandingSiteSettingsOrDefault(),
    lato(900),
    lato(700),
  ]);
  const siteConfig = resolveConfig(site.config);
  const primary = siteConfig.primaryColor || t.primaryColor;
  const accent = siteConfig.accentColor || t.accentColor;
  const fg = onColour(primary);
  // The logo made for this background: the dark-mode one (light lettering) on a dark primary.
  const logoUrl = fg === '#FFFFFF' ? t.logoDarkUrl || t.logoUrl : t.logoUrl || t.logoDarkUrl;
  const logo = logoUrl ? await picture(logoUrl) : null;
  const icon = !logo && t.faviconUrl ? await picture(t.faviconUrl) : null;
  let host = '';
  try { host = new URL(t.appUrl).host.replace(/^www\./, ''); } catch { /* no address to show */ }
  const fonts = [
    ...(black ? [{ name: 'Lato', data: black, weight: 900 as const, style: 'normal' as const }] : []),
    ...(regular ? [{ name: 'Lato', data: regular, weight: 700 as const, style: 'normal' as const }] : []),
  ];
  return { facts, primary, accent, fg, appName: t.appName || t.orgName || '', host, logo, icon, fonts: fonts.length ? fonts : undefined };
}

type Card = Awaited<ReturnType<typeof loadShareCard>>;

/** The completion seal as an image, drawn in a 320 x 350 box. */
export function sealUri(card: Card) {
  const mark = sealMark(card.accent);
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="350" viewBox="0 0 320 350">
    ${SEAL_RIBBONS.map(d => `<path d="${d}" fill="${card.accent}" opacity="0.75"/>`).join('')}
    <path d="${SEAL_EDGE}" fill="${card.accent}" stroke="${card.accent}" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="160" cy="160" r="104" fill="none" stroke="${mark}" stroke-opacity="0.6" stroke-width="3" stroke-dasharray="6 8"/>
    <path d="${SEAL_CHECK}" fill="none" stroke="${mark}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);
}

/** The platform's logo, or its icon and name when it has no logo. `h` is the logo's height. */
export function Brand({ card, h }: { card: Card; h: number }) {
  const tile = Math.round(h * 0.75);
  if (card.logo) return <img src={card.logo.src} width={Math.round(h * card.logo.ratio)} height={h} alt="" />;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(h / 4) }}>
      {card.icon
        ? <img src={card.icon.src} width={tile} height={tile} alt="" style={{ borderRadius: tile / 3.4, background: '#FFFFFF', objectFit: 'cover' }} />
        : <div style={{ width: tile, height: tile, borderRadius: tile / 3.4, background: '#FFFFFF', color: INK, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: Math.round(tile * 0.38) }}>{initials(card.appName || 'C')}</div>}
      {card.appName && <div style={{ fontSize: Math.round(h * 0.38), fontWeight: 900 }}>{card.appName}</div>}
    </div>
  );
}
