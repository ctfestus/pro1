// Every call-to-action button on the landing page ends in an arrow icon that carries no
// accessible name. So the text beside it is the link's only label, and resolveConfig spreads the
// saved config OVER the template defaults -- meaning a tenant who clears the field in Site
// Settings gets '' rather than the default, and the link becomes an unlabelled arrow.
//
// Hiding a section is what its Show toggle is for. Clearing the label must not be a way to ship a
// button that a screen reader announces as nothing.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');

describe('landing CTA button labels', () => {
  it('never renders the closing button without a label', () => {
    expect(read('components/LandingPageClient.tsx')).toContain('siteConfig.ctaButton || SITE_DEFAULTS.ctaButton');
  });

  it('leaves out a banner, career or hero button that has no text', () => {
    // These are optional, so a cleared label hides the button rather than leaving its arrow.
    expect(read('components/landing/home/AdBanners.tsx')).toContain('{ad.ctaText && <SiteLink');
    expect(read('components/landing/home/CareerCards.tsx')).toContain('{card.ctaText && ');
    expect(read('components/landing/home/HomeHero.tsx')).toContain('{cta.text && (');
  });

  it('skips the closing subtext instead of rendering an empty block', () => {
    expect(read('components/landing/home/ClosingBand.tsx')).toContain('{ctaSubtext && ');
  });
});
