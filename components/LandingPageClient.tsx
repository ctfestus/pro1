'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { PromoCard } from '@/components/PromoCard';
import { AdCarousel, MidAds } from '@/components/landing/home/AdBanners';
import { CareerCards } from '@/components/landing/home/CareerCards';
import { HomeCourses, HomeExperiences, HomePaths, ToolsRow } from '@/components/landing/home/Catalogue';
import { ClosingBand } from '@/components/landing/home/ClosingBand';
import { HomeHero } from '@/components/landing/home/HomeHero';
import { HowLearningWorks } from '@/components/landing/home/HowLearningWorks';
import { HOME_CSS } from '@/components/landing/home/style';
import { LandingNav, LandingFooter } from '@/components/landing/LandingChrome';
import type { SampleCertificate } from '@/lib/certificate';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { careerCards, midAdCards, topAdCards, topSectionOf } from '@/lib/home-sections';
import { buildNavGroups, type NavBook } from '@/lib/landing-nav';
import { resolveConfig, SITE_DEFAULTS, type SiteConfig } from '@/lib/site-templates';

/** The page's column, narrower than the other public pages'. */
const COLUMN = 'max-w-[1168px]';

function ProgrammeLoadError() {
  return (
    <div role="alert" className="hp-w pt-16">
      <div className="mx-auto max-w-xl rounded-xl px-5 py-4 text-center" style={{ background: 'var(--card)', boxShadow: 'var(--sh)' }}>
        <p className="text-sm" style={{ color: 'var(--text)' }}>Some programmes could not be loaded.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-2 min-h-11 text-sm font-bold">Try again</button>
      </div>
    </div>
  );
}

const fontUrl = (family: string) =>
  `https://fonts.googleapis.com/css2?family=${family.replace(/\s+/g, '+')}:wght@400;500;600;700;800;900&display=swap`;

// --- Modern template ---
function ModernTemplate({ user, profile, scrolled, siteConfig, logoUrl, logoDarkUrl, appName, publicSignupEnabled, programmes, programmesError, navBooks = [], navEvents = [], sampleCertificate }: {
  user: any; profile: any; scrolled: boolean; siteConfig: SiteConfig; logoUrl: string; logoDarkUrl: string; appName: string;
  publicSignupEnabled: boolean;
  programmes: ProgrammeItem[]; programmesError: boolean;
  navBooks?: NavBook[];
  navEvents?: NavBook[];
  sampleCertificate: SampleCertificate | null;
}) {
  const { primaryColor, headingFont, bodyFont, heroTitle, heroTitleAccent } = siteConfig;
  const isPageDark = siteConfig.siteDarkMode === '1';
  const hFont = headingFont ? `'${headingFont}', sans-serif` : undefined;
  const bFont = bodyFont    ? `'${bodyFont}', sans-serif`    : undefined;
  const fonts = [...new Set([headingFont, bodyFont])].filter(family => family && family !== 'Inter');

  const courses = programmes.filter(p => p.type === 'course');
  const paths   = programmes.filter(p => p.type === 'path');
  const ves     = programmes.filter(p => p.type === 've');

  const top = topSectionOf(siteConfig);
  const ads = top === 'ads' || top === 'ads-wide' ? topAdCards(siteConfig) : [];
  const midAds = midAdCards(siteConfig);
  const careers = careerCards(siteConfig);

  /**
   * A button that leads to the sign-up page. Someone signed in goes to their learning instead, and
   * with signups closed there is nothing to sign up for, so it offers Log in, as the nav does.
   */
  const accountButton = (text: string, url: string) =>
    !url.startsWith('/auth') ? { text, url }
      : user ? { text: 'Go to my learning', url: '/student' }
      : publicSignupEnabled ? { text, url }
      : { text: 'Log in', url: '/auth' };

  return (
    <>
      {fonts.map(family => <link key={family} rel="stylesheet" href={fontUrl(family)} />)}
    <main className={`hp ${isPageDark ? 'hp-dark' : ''} landing-scope min-h-screen overflow-x-hidden pt-16 antialiased`} style={{ fontFamily: bFont }}>
      <style dangerouslySetInnerHTML={{ __html: HOME_CSS }} />

      <LandingNav
        appName={appName}
        logoUrl={logoUrl}
        logoDarkUrl={logoDarkUrl}
        isPageDark={isPageDark}
        scrolled={scrolled}
        user={user}
        profile={profile}
        publicSignupEnabled={publicSignupEnabled}
        primaryColor={primaryColor}
        navLinks={buildNavGroups(programmes, user, navBooks, navEvents)}
        navMenuLabel="Learn"
        column={COLUMN}
      />

      <div id="section-top" className="scroll-mt-16">
        {top === 'hero'
          ? <HomeHero config={siteConfig} title={siteConfig.heroHeading || appName} font={hFont} cta={accountButton(siteConfig.heroCtaText, siteConfig.heroCtaUrl)} />
          // Without the hero the page's one H1 is for screen readers and search engines: the
          // headline from Site settings, or the platform name.
          : <h1 className="sr-only">{[heroTitle, heroTitleAccent].filter(Boolean).join(' ') || appName}</h1>}
        {ads.length > 0 && (
          <div className={top === 'ads' ? 'hp-w pt-8' : ''}><AdCarousel key={top} ads={ads} wide={top === 'ads-wide'} font={hFont} /></div>
        )}
      </div>

      <ToolsRow programmes={programmes} />
      {careers.length > 0 && <CareerCards cards={careers} heading={siteConfig.careersHeading} subtitle={siteConfig.careersSubtitle} font={hFont} />}
      {courses.length > 0 && <HomeCourses courses={courses} user={user} font={hFont} bodyFont={bFont} isDark={isPageDark} />}
      {paths.length > 0 && <HomePaths paths={paths} user={user} font={hFont} />}
      {midAds.length > 0 && <MidAds ads={midAds} font={hFont} />}
      <HowLearningWorks font={hFont} certificate={sampleCertificate} />
      {ves.length > 0 && <HomeExperiences items={ves} user={user} font={hFont} />}

      {programmesError && <ProgrammeLoadError />}

      {siteConfig.hideCta !== '1' && (
        <ClosingBand config={siteConfig} font={hFont} cta={accountButton(siteConfig.ctaButton || SITE_DEFAULTS.ctaButton, '/auth?mode=signup')} />
      )}
      <div className="h-[76px] min-[900px]:h-28" />

      <LandingFooter
        appName={appName}
        programmes={programmes}
        isPageDark={isPageDark}
        primaryColor={primaryColor}
        user={user}
        column={COLUMN}
        footerTagline={siteConfig.footerTagline}
        footerLinksHeading={siteConfig.footerLinksHeading}
        footerLink1Label={siteConfig.footerLink1Label} footerLink1Url={siteConfig.footerLink1Url}
        footerLink2Label={siteConfig.footerLink2Label} footerLink2Url={siteConfig.footerLink2Url}
        footerLink3Label={siteConfig.footerLink3Label} footerLink3Url={siteConfig.footerLink3Url}
        footerLink4Label={siteConfig.footerLink4Label} footerLink4Url={siteConfig.footerLink4Url}
      />
    </main>
    </>
  );
}

// --- Page ---
type LandingPageClientProps = {
  initialSiteConfig: Partial<SiteConfig>;
  initialProgrammes: ProgrammeItem[];
  programmesError: boolean;
  /** The store's books, for the Learn menu's Books entry. */
  navBooks?: NavBook[];
  /** Upcoming public events, for the Learn menu's Events entry. */
  navEvents?: NavBook[];
  /** The design of the certificates learners receive, for the animation. */
  sampleCertificate: SampleCertificate | null;
  isPreview: boolean;
};

export default function LandingPageClient({
  initialSiteConfig,
  initialProgrammes,
  programmesError,
  navBooks,
  navEvents,
  sampleCertificate,
  isPreview,
}: LandingPageClientProps) {
  const { logoUrl, logoDarkUrl, appName, publicSignupEnabled } = useTenant();

  const [user, setUser]         = useState<any>(null);
  const [profile, setProfile]   = useState<any>(null);
  const [scrolled, setScrolled] = useState(false);
  // The dashboard's preview reads its config from localStorage after mount, so it renders nothing
  // until then rather than flashing the saved page.
  const [loading, setLoading]   = useState(isPreview);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => resolveConfig(initialSiteConfig));

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isPreview) return;

    // Dashboard preview config must override the server-rendered settings.
    try {
      const raw = localStorage.getItem('_site_preview');
      if (raw) {
        const { config } = JSON.parse(raw);
        setSiteConfig(resolveConfig(config ?? {}));
      }
    } catch {}
    setLoading(false);
  }, [isPreview]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Live preview: receive config updates from dashboard iframe via postMessage
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'preview-config') {
        setSiteConfig(resolveConfig(e.data.config ?? {}));
      }
      // Opening a section in Site settings brings it into view here.
      if (e.data?.type === 'preview-section') {
        // Not scrollIntoView, which would move the settings page around this frame as well.
        const el = document.getElementById(e.data.id);
        if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64, behavior: 'smooth' });
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    // Redirect to password reset if Supabase fires a PASSWORD_RECOVERY event
    // (happens when the recovery email link uses implicit flow and the hash
    // fragment lands on this page instead of /auth/callback).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        window.location.href = '/auth/reset-password';
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) {
        const { data } = await supabase
          .from('students')
          .select('username, role, full_name, avatar_url')
          .eq('id', u.id)
          .single();
        setProfile(data);
      }
    });
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (loading) return null;

  return (
    <>
      <ModernTemplate user={user} profile={profile} scrolled={scrolled} siteConfig={siteConfig} logoUrl={logoUrl} logoDarkUrl={logoDarkUrl} appName={appName} publicSignupEnabled={publicSignupEnabled} programmes={initialProgrammes} programmesError={programmesError} navBooks={navBooks} navEvents={navEvents} sampleCertificate={sampleCertificate} />
      {/* Never inside the dashboard's site-editor preview. */}
      {!isPreview && <PromoCard placement="landing" light />}
    </>
  );
}
