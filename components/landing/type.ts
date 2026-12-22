/**
 * Type and spacing for the public pages, from Material Design 3.
 *
 * Type roles are the M3 type scale: size and line height. Tracking is normal rather than M3's
 * wider body tracking, and body text is a little tighter (16/22), which read too large next to
 * Udemy and Skillshare. Weights are not taken from M3;
 * each element keeps the page's own weight (black section headings, bold titles and buttons). The
 * font itself stays the tenant's heading and body font from Site settings.
 *
 * Window margins are 16 on a phone and 24 from 600px up.
 */
import type { CSSProperties } from 'react';

export const M3 = {
  titleMedium:    { fontSize: 16, lineHeight: '24px', letterSpacing: 0 },
  titleSmall:     { fontSize: 14, lineHeight: '20px', letterSpacing: 0 },
  bodyLarge:      { fontSize: 16, lineHeight: '22px', letterSpacing: 0 },
  bodyMedium:     { fontSize: 14, lineHeight: '20px', letterSpacing: 0 },
  labelLarge:     { fontSize: 14, lineHeight: '20px', letterSpacing: 0 },
  labelMedium:    { fontSize: 12, lineHeight: '16px', letterSpacing: 0 },
} satisfies Record<string, CSSProperties>;

/** Window margins: 16 on a phone, 24 from 600px. */
export const GUTTER = 'px-4 sm:px-6';
