'use client';

/**
 * Page chrome for the public book store (/books, /books/[slug]): the same nav and footer as the
 * landing and pricing pages, so the store reads as part of the site. Like the pricing page, the
 * signed-in check happens in the browser: these pages are cached and served to everyone, so a
 * session must never be baked into them.
 */
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { LandingNav, LandingFooter } from '@/components/landing/LandingChrome';
import { buildNavGroups, type NavBook } from '@/lib/landing-nav';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import type { SiteConfig } from '@/lib/site-templates';

export interface StoreChromeProps {
  siteConfig: Partial<SiteConfig>;
  primaryColor: string;
  bodyFont?: string;
  programmes: ProgrammeItem[];
  navBooks: NavBook[];
  /** Upcoming public events for the nav (lib/events/store.ts listNavEvents). */
  navEvents?: NavBook[];
  /** The page behind the content. */
  background?: string;
  /** A dark page: the colours of its nav and footer. */
  dark?: { nav: string; footer: string };
  /** The nav and footer's column width class; the store's own by default. */
  column?: string;
  /** Keep the nav solid once scrolled. */
  solidNav?: boolean;
  /** Makes the logo a link. */
  homeHref?: string;
  children: React.ReactNode;
}

const EMPTY: NavBook[] = [];

export function StoreChrome({ siteConfig, primaryColor, bodyFont, programmes, navBooks, navEvents = EMPTY, background = '#F9FAFB', dark, column, solidNav, homeHref, children }: StoreChromeProps) {
  const { logoUrl, logoDarkUrl, appName, publicSignupEnabled } = useTenant();
  const [user, setUser] = useState<any>(null);
  const [scrolled, setScrolled] = useState(false);
  const navGroups = useMemo(() => buildNavGroups(programmes, user, navBooks, navEvents), [programmes, user, navBooks, navEvents]);
  const bFont = bodyFont ? `'${bodyFont}', sans-serif` : undefined;

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => { if (!cancelled) setUser(data.session?.user ?? null); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <main className="min-h-screen pt-16" style={{ background, fontFamily: bFont }}>
      <LandingNav
        appName={appName}
        logoUrl={logoUrl}
        logoDarkUrl={logoDarkUrl}
        isPageDark={!!dark}
        solid={solidNav}
        darkBackground={dark?.nav}
        homeHref={homeHref}
        column={column}
        scrolled={scrolled}
        user={user}
        profile={null}
        publicSignupEnabled={publicSignupEnabled}
        primaryColor={primaryColor}
        fontFamily={bFont}
        navLinks={navGroups}
        navMenuLabel="Learn"
        navLinkHref={anchor => `/#${anchor}`}
      />
      {children}
      <LandingFooter
        appName={appName}
        programmes={programmes}
        primaryColor={dark?.footer ?? primaryColor}
        column={column}
        fontFamily={bFont}
        user={user}
        footerTagline={siteConfig.footerTagline}
        footerLinksHeading={siteConfig.footerLinksHeading}
        footerLink1Label={siteConfig.footerLink1Label} footerLink1Url={siteConfig.footerLink1Url}
        footerLink2Label={siteConfig.footerLink2Label} footerLink2Url={siteConfig.footerLink2Url}
        footerLink3Label={siteConfig.footerLink3Label} footerLink3Url={siteConfig.footerLink3Url}
        footerLink4Label={siteConfig.footerLink4Label} footerLink4Url={siteConfig.footerLink4Url}
      />
    </main>
  );
}
