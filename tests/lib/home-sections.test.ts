import { describe, expect, it } from 'vitest';
import { careerCards, siteLink, topAdCards, topSectionOf } from '@/lib/home-sections';
import { resolveConfig } from '@/lib/site-templates';

describe('home page sections', () => {
  it('never shows the hero and the ad banner together', () => {
    // A site saved before the hero existed keeps its banner.
    expect(topSectionOf(resolveConfig({}))).toBe('ads');
    expect(topSectionOf(resolveConfig({ adBannerFullWidth: '1' }))).toBe('ads-wide');
    expect(topSectionOf(resolveConfig({ showHero: '1', hideAdBanner: '', adBannerFullWidth: '1' }))).toBe('hero');
    expect(topSectionOf(resolveConfig({ hideAdBanner: '1' }))).toBeNull();
  });

  it('leaves out cards that are switched off or have no headline', () => {
    expect(topAdCards(resolveConfig({ hideAd1: '1', ad2Title: '', ad3Title: 'Third' })).map(ad => ad.title)).toEqual(['Third']);
    expect(careerCards(resolveConfig({ hideCareer2: '1' })).map(card => card.n)).toEqual([1, 3]);
    expect(careerCards(resolveConfig({ hideCareers: '1' }))).toEqual([]);
    expect(careerCards(resolveConfig({ career1Skills: 'SQL, , Excel ' }))[0].skills).toEqual(['SQL', 'Excel']);
  });

  it('opens another website in a new tab and keeps this site in place', () => {
    expect(siteLink('/learning-paths')).toEqual({ href: '/learning-paths', external: false });
    expect(siteLink('/#section-courses')).toEqual({ href: '/#section-courses', external: false });
    expect(siteLink('https://example.com/a')).toEqual({ href: 'https://example.com/a', external: true });
    expect(siteLink('example.com')).toEqual({ href: 'https://example.com', external: true });
    expect(siteLink('javascript:alert(1)')?.href).toMatch(/^https:/);
    expect(siteLink('  ')).toBeNull();
  });
});
