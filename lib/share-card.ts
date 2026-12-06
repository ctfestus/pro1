// Shared by the course wrap card (components/CourseShare.tsx, drawn in the browser) and the
// certificate's link picture (app/certificate/[id]/opengraph-image.tsx, drawn on the server).

export const INK = '#10172A';

/** The completion seal's scalloped edge, in a 320 x 350 box (the ribbons hang below it). */
export const SEAL_EDGE = 'M160.0 10.0 L181.3 25.7 L206.4 17.3 L221.7 38.8 L248.2 38.6 L256.2 63.8 L281.4 71.8 L281.2 98.3 L302.7 113.6 L294.3 138.7 L310.0 160.0 L294.3 181.3 L302.7 206.4 L281.2 221.7 L281.4 248.2 L256.2 256.2 L248.2 281.4 L221.7 281.2 L206.4 302.7 L181.3 294.3 L160.0 310.0 L138.7 294.3 L113.6 302.7 L98.3 281.2 L71.8 281.4 L63.8 256.2 L38.6 248.2 L38.8 221.7 L17.3 206.4 L25.7 181.3 L10.0 160.0 L25.7 138.7 L17.3 113.6 L38.8 98.3 L38.6 71.8 L63.8 63.8 L71.8 38.6 L98.3 38.8 L113.6 17.3 L138.7 25.7 Z';
export const SEAL_RIBBONS = ['M112 250 L92 335 L120 318 L138 345 L160 280 Z', 'M208 250 L228 335 L200 318 L182 345 L160 280 Z'];
export const SEAL_CHECK = 'M112 162 L144 194 L210 126';

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or ink, whichever reads better on the colour. */
export function onColour(hex: string) {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#FFFFFF' : INK;
}

/** The seal's check and ring: white, or ink on a very light accent. */
export const sealMark = (accent: string) => (luminance(accent) > 0.6 ? INK : '#FFFFFF');

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? 'L').slice(0, 2)).toUpperCase();
}
