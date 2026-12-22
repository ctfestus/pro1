/**
 * The home page sections an admin sets up in Site settings, read from the saved settings.
 *
 * Plain functions in a plain module, so the page, the settings screen and the tests share one
 * reading of the flat keys.
 */
import type { SiteConfig } from '@/lib/site-templates';

/** What opens the page: the hero or the ad banner, never both, or neither. */
export type TopSection = 'hero' | 'ads' | 'ads-wide' | null;

export function topSectionOf(config: SiteConfig): TopSection {
  if (config.showHero === '1') return 'hero';
  if (config.hideAdBanner === '1') return null;
  return config.adBannerFullWidth === '1' ? 'ads-wide' : 'ads';
}

export type AdCard = {
  label: string;
  title: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  bgColor: string;
  bgImage: string;
  /** 'side' puts the image beside the text; '' fills the card with it. */
  imageLayout: string;
};

const read = (config: SiteConfig, key: string) => (config as Record<string, string>)[key] ?? '';

/** The cards an admin has not switched off and that have a headline, in the order they are shown. */
function adCards(config: SiteConfig, prefix: 'ad' | 'midAd', hidePrefix: string, count: number): AdCard[] {
  return Array.from({ length: count }, (_, i) => i + 1)
    .filter(n => read(config, `${hidePrefix}${n}`) !== '1' && read(config, `${prefix}${n}Title`))
    .map(n => {
      const get = (field: string) => read(config, `${prefix}${n}${field}`);
      return {
        label: get('Label'), title: get('Title'), description: get('Description'), ctaText: get('CtaText'),
        ctaUrl: get('CtaUrl'), bgColor: get('BgColor'), bgImage: get('BgImage'), imageLayout: get('ImageLayout'),
      };
    });
}

export const topAdCards = (config: SiteConfig) => adCards(config, 'ad', 'hideAd', 3);
export const midAdCards = (config: SiteConfig) =>
  config.hideMidAdBanner === '1' ? [] : adCards(config, 'midAd', 'hideMidAd', 2);

export type CareerCard = {
  /** Which card it is, 1 to 3: it decides the drawn cover. */
  n: number;
  title: string;
  description: string;
  skills: string[];
  ctaText: string;
  ctaUrl: string;
  image: string;
};

export function careerCards(config: SiteConfig): CareerCard[] {
  if (config.hideCareers === '1') return [];
  return [1, 2, 3]
    .filter(n => read(config, `hideCareer${n}`) !== '1' && read(config, `career${n}Title`))
    .map(n => {
      const get = (field: string) => read(config, `career${n}${field}`);
      return {
        n, title: get('Title'), description: get('Description'),
        skills: get('Skills').split(',').map(s => s.trim()).filter(Boolean),
        ctaText: get('CtaText'), ctaUrl: get('CtaUrl'), image: get('Image'),
      };
    });
}

/**
 * Where a link typed in Site settings leads. A page on this site starts with / (or # for a place on
 * the page); anything else is another website, given https:// when the admin left it out.
 */
export function siteLink(url: string): { href: string; external: boolean } | null {
  const href = url.trim();
  if (!href) return null;
  if (/^(\/(?!\/)|#)/.test(href)) return { href, external: false };
  return { href: /^https?:\/\//i.test(href) ? href : `https://${href.replace(/^\/+/, '')}`, external: true };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** A saved colour is free text, so anything that is not #rrggbb gives way to the fallback. */
export const hexOr = (color: string, fallback: string) => (HEX.test(color) ? color : fallback);

/** Whether text on this #rrggbb colour has to be white to be read. */
export function isDarkColor(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}
