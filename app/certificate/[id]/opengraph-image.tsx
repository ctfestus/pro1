// The certificate's link picture: what LinkedIn, X and WhatsApp show when a learner posts their
// certificate link. Drawn per certificate on the Site Settings colours, in the course wrap card's
// look (components/CourseShare.tsx). XP only, never the score.

import { ImageResponse } from 'next/og';
import { adminClient } from '@/lib/admin-client';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { getLandingSiteSettingsOrDefault } from '@/lib/get-landing-page-data';
import { resolveConfig } from '@/lib/site-templates';
import { INK, SEAL_CHECK, SEAL_EDGE, SEAL_RIBBONS, initials, onColour, sealMark } from '@/lib/share-card';

export const alt = 'Certificate of completion';
export const size = { width: 1200, height: 627 };
export const contentType = 'image/png';
export const revalidate = 3600;

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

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

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
  const appName = t.appName || t.orgName || '';
  const fg = onColour(primary);
  const mark = sealMark(accent);
  // The logo made for this background: the dark-mode one (light lettering) on a dark primary.
  const logoUrl = fg === '#FFFFFF' ? t.logoDarkUrl || t.logoUrl : t.logoUrl || t.logoDarkUrl;
  const logo = logoUrl ? await picture(logoUrl) : null;
  const icon = !logo && t.faviconUrl ? await picture(t.faviconUrl) : null;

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
  const seal = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="280" viewBox="0 0 320 350">
    ${SEAL_RIBBONS.map(d => `<path d="${d}" fill="${accent}" opacity="0.75"/>`).join('')}
    <path d="${SEAL_EDGE}" fill="${accent}" stroke="${accent}" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="160" cy="160" r="104" fill="none" stroke="${mark}" stroke-opacity="0.6" stroke-width="3" stroke-dasharray="6 8"/>
    <path d="${SEAL_CHECK}" fill="none" stroke="${mark}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);

  const title = facts?.title ?? 'Certificate';
  const titleSize = title.length > 60 ? 48 : title.length > 40 ? 58 : 76;
  const fonts = [
    ...(black ? [{ name: 'Lato', data: black, weight: 900 as const, style: 'normal' as const }] : []),
    ...(regular ? [{ name: 'Lato', data: regular, weight: 700 as const, style: 'normal' as const }] : []),
  ];

  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 627, display: 'flex', position: 'relative', background: primary, color: fg, fontFamily: 'Lato' }}>
        <img src={deco} width={1200} height={628} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
        <img src={seal} width={256} height={280} alt="" style={{ position: 'absolute', left: 908, top: 26 }} />

        <div style={{ position: 'absolute', left: 60, top: 44, height: 64, display: 'flex', alignItems: 'center', gap: 16 }}>
          {logo
            ? <img src={logo.src} width={Math.round(64 * logo.ratio)} height={64} alt="" />
            : icon
              ? <img src={icon.src} width={48} height={48} alt="" style={{ borderRadius: 14, background: '#FFFFFF', objectFit: 'cover' }} />
              : <div style={{ width: 48, height: 48, borderRadius: 14, background: '#FFFFFF', color: INK, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 18 }}>{initials(appName || 'C')}</div>}
          {!logo && appName && <div style={{ fontSize: 24, fontWeight: 900 }}>{appName}</div>}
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
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
