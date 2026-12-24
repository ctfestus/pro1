'use client';

/**
 * Page chrome for the public pricing page.
 *
 * The signed-in check happens here rather than on the server: the page is cached and served to
 * everyone, so baking a session into it would hand one visitor's state to the next. It only
 * decides which words the buttons carry, so resolving it in the browser costs nothing.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { LandingNav, LandingFooter } from '@/components/landing/LandingChrome';
import { PromoCard } from '@/components/PromoCard';
import type { SiteConfig } from '@/lib/site-templates';
import { PriceBar, PricingSection } from '@/components/pricing/PricingSection';
import { PlanPaths, type PlanPath } from '@/components/pricing/PlanPaths';
import { PlanExperiences } from '@/components/pricing/PlanExperiences';
import { PlanComparison, type ComparisonRow } from '@/components/pricing/PlanComparison';
import { PricingFaq } from '@/components/pricing/PricingFaq';
import { PricingHero } from '@/components/pricing/PricingHero';
import { FOCUS, H2, INK, PRESS, SECTION } from '@/components/pricing/style';
import { featuredOffer, runningOffer } from '@/lib/pricing-offer';
import { useToolNames } from '@/lib/use-tool-icons';
import { freeCell, KIND_LABEL, kindLevel, planCell, listed, planFeatures, type ContentNames, type PlanContent } from '@/lib/plan-content';
import { startPlanCheckout } from '@/lib/start-plan-checkout';
import { CONTENT_KINDS, type PricingPageData, type PricingPrice } from '@/lib/pricing-contract';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { buildNavGroups, type NavBook } from '@/lib/landing-nav';
import { FONTS } from '@/lib/fonts';

function fontStylesheetUrl(fontName?: string): string | null {
  if (!fontName || fontName === 'Inter' || fontName === 'Google Sans Text') return null;
  const option = FONTS.find(font => font.name === fontName);
  return option?.googleFamily
    ? `https://fonts.googleapis.com/css2?family=${option.googleFamily}&display=swap`
    : null;
}

export interface PricingPageClientProps extends PricingPageData {
  /** The resolved site settings, so the shared chrome renders exactly as it does on the landing page. */
  siteConfig: Partial<SiteConfig>;
  primaryColor: string;
  accentColor: string;
  headingFont?: string;
  bodyFont?: string;
  supportEmail?: string;
  /** Whether a card checkout can be opened straight from this page. */
  paystackEnabled: boolean;
  /** What each plan opens, or null when it could not be read. */
  content: PlanContent | null;
  /** The public catalogue: the shared nav's Learn menu, and the paths and experiences plans open. */
  programmes: ProgrammeItem[];
  /** The store's books, for the Learn menu's Books entry. */
  navBooks?: NavBook[];
  navEvents?: NavBook[];
}

/** The catalogue's item types, as the purchase records name their tables. */
const CONTENT_TABLE: Record<string, string> = {
  course: 'courses', virtual_experience: 'virtual_experiences', learning_path: 'learning_paths', certification: 'certifications',
};

export function PricingPageClient(props: PricingPageClientProps) {
  const { siteConfig, primaryColor, accentColor, headingFont, bodyFont, supportEmail, content,
    paystackEnabled, programmes, navBooks, navEvents } = props;
  // The same source the landing page reads, so the chrome cannot say one thing here and another
  // there.
  const { logoUrl, logoDarkUrl, appName, publicSignupEnabled } = useTenant();
  const [user, setUser] = useState<any>(null);
  const [scrolled, setScrolled] = useState(false);
  const signedIn = !!user;

  // Same builder the landing page uses. Its section anchors do not exist here, which is what
  // navLinkHref is for: they become links home instead of scroll targets.
  const navGroups = useMemo(() => buildNavGroups(programmes, user, navBooks, navEvents), [programmes, user, navBooks, navEvents]);

  // Arrived from a locked item (?ref=&type=, see pricingHrefFor): show only the plans that open
  // it, and say so. The item's public preview already names those plans, so this asks it rather
  // than the server, and the page itself stays cached for everyone.
  const [forItem, setForItem] = useState<{ title: string; contentTable: string; contentId: string; planIds: Set<string> } | null>(null);
  const plans = useMemo(
    () => (forItem ? props.plans.filter(plan => forItem.planIds.has(plan.id)) : props.plans),
    [forItem, props.plans],
  );
  const showAllPlans = () => {
    setForItem(null);
    window.history.replaceState(null, '', '/pricing');
  };

  const durations = useMemo(() => {
    const all = new Set<number>();
    plans.forEach(plan => plan.prices.forEach(price => all.add(price.durationMonths)));
    return [...all].sort((a, b) => a - b);
  }, [plans]);
  const defaultOffer = useMemo(() => featuredOffer(plans), [plans]);
  const [selectedDuration, setSelectedDuration] = useState<number | null>(() =>
    defaultOffer?.price.durationMonths ?? durations[durations.length - 1] ?? null,
  );
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    const type = params.get('type');
    if (!ref || !type) return;
    let cancelled = false;
    fetch(`/api/catalogue-preview?ref=${encodeURIComponent(ref)}&type=${encodeURIComponent(type)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        const planIds = new Set<string>((json?.item?.unlock?.plans ?? []).map((plan: any) => plan.id));
        const itemPlans = props.plans.filter(plan => planIds.has(plan.id));
        if (cancelled || !json?.item?.title || !itemPlans.length) return;
        setForItem({ title: json.item.title, contentTable: CONTENT_TABLE[json.item.type] ?? '', contentId: json.item.id, planIds });
        // Start on the length the item's own page quoted: the shortest one these plans sell.
        const lengths = itemPlans.flatMap(plan => plan.prices.map(price => price.durationMonths));
        setSelectedDuration(lengths.length ? Math.min(...lengths) : null);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [props.plans]);
  const billingDurationOptions = useMemo(() => {
    const planDurations = defaultOffer
      ? [...new Set(defaultOffer.plan.prices.map(price => price.durationMonths))].sort((a, b) => a - b)
      : durations;
    const shortDuration = planDurations[0];
    if (shortDuration === undefined) return [];
    const featuredDuration = defaultOffer?.price.durationMonths ?? planDurations[planDurations.length - 1];
    const longDuration = featuredDuration === shortDuration
      ? planDurations[planDurations.length - 1]
      : featuredDuration;
    return longDuration === shortDuration ? [shortDuration] : [shortDuration, longDuration];
  }, [defaultOffer, durations]);

  // The plan the page is talking about: the one open on a phone, and the one the tabs show.
  const [openPlanId, setOpenPlanId] = useState('');
  const [viewId, setViewId] = useState('');
  const recommended = plans.find(plan => plan.recommended) ?? plans[0];
  const openPlan = plans.find(plan => plan.id === openPlanId) ?? recommended;
  const view = plans.find(plan => plan.id === viewId) ?? recommended;

  const toolName = useToolNames();
  const page = useMemo(() => {
    const names: ContentNames = {
      titles: new Map(programmes.map(item => [item.id, item.title])),
      paths: new Map(programmes.filter(item => item.type === 'path')
        .map(item => [item.id, { tool: item.tools?.[0] && toolName(item.tools[0]), items: (item.pathCourses ?? []).map(course => course.id) }])),
    };
    const freeIds = new Set(content?.free);
    const opens = (planId: string, id: string) => !!content?.opens[planId]?.includes(id);
    const paths: PlanPath[] = programmes
      .filter(item => item.type === 'path' && (item.pathCourses?.length ?? 0) > 0)
      .map(item => ({ item, plans: plans.filter(plan => opens(plan.id, item.id)) }))
      .filter(path => path.plans.length > 0);
    const experiences = programmes.filter(item => item.type === 've' && plans.some(plan => opens(plan.id, item.id)));
    const withExperiences = plans.filter(plan => kindLevel(plan, 'virtual_experiences', content) !== 'none');
    const planNames = withExperiences.map(plan => plan.name);
    const experiencesTitle = plans.length === 1 && kindLevel(plans[0], 'virtual_experiences', content) === 'all'
      ? `${plans[0].name} includes every virtual experience`
      : withExperiences.length === plans.length && plans.length > 1
      ? 'Virtual experiences in every plan'
      : planNames.length > 0
      ? `Virtual experiences in ${listed(planNames)}`
      : 'Virtual experiences';
    const freeIn = (kind: typeof CONTENT_KINDS[number]) => (content
      ? freeCell(kind, content, names)
      : props.free[kind] > 0 ? 'Included' : null);
    const certificates = 'Verifiable, and yours to keep';
    const row = (kind: typeof CONTENT_KINDS[number]): ComparisonRow => ({
      name: KIND_LABEL[kind], free: freeIn(kind), cells: plans.map(plan => planCell(plan, kind, content, names)),
    });
    const rows = [
      row('courses'), row('learning_paths'), row('virtual_experiences'),
      { name: 'Certificates', free: certificates, cells: plans.map(() => certificates) },
      row('certifications'),
    ].filter(entry => entry.free || entry.cells.some(Boolean));
    return {
      freeIds, paths, experiences, experiencesTitle, rows,
      features: new Map(plans.map(plan => [plan.id, planFeatures(plan, plans, content, names)])),
      freeFeatures: [
        ...CONTENT_KINDS.filter(kind => props.free[kind] > 0).map(kind => `Selected free ${KIND_LABEL[kind].toLowerCase()}`),
        'Verifiable certificates',
      ],
      covers: paths.map(path => path.item.imageUrl).filter(Boolean).slice(0, 3),
    };
  }, [programmes, content, plans, props.free, toolName]);

  const [busyPriceId, setBusyPriceId] = useState('');
  const buy = async (price: PricingPrice) => {
    setBusyPriceId(price.id);
    const outcome = await startPlanCheckout(price.id, {
      paystackEnabled,
      quotedAmount: price.amount,
      quotedCurrency: price.currency,
      forItem: forItem && { contentTable: forItem.contentTable, contentId: forItem.contentId },
    });
    if (outcome.kind !== 'redirecting') window.location.href = outcome.href;
  };
  const actions = { selectedDuration, busyPriceId, onBuy: buy };

  // What is charged now, not the list price: a fixed amount off can make the shorter length cheaper a month.
  const [shorterMonthly, longerMonthly] = billingDurationOptions.map(months => {
    const price = defaultOffer?.plan.prices.find(entry => entry.durationMonths === months);
    return price ? price.amount / price.durationMonths : 0;
  });
  const longerSaves = longerMonthly > 0 && longerMonthly < shorterMonthly;
  const hasFreeCourses = props.free.courses > 0;

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUser(data.session?.user ?? null);
    });
    return () => { cancelled = true; };
  }, []);

  // The nav shows a shadow once the page moves, exactly as it does on the landing page. The price
  // bar follows once the plans are above the screen.
  const [barShown, setBarShown] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      const cards = document.getElementById('pricing-plans');
      setBarShown(!!cards && cards.getBoundingClientRect().bottom < 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The promo card and the install prompt are pinned to the bottom too; this lifts them above the bar.
  useEffect(() => {
    if (!barShown) return;
    document.documentElement.style.setProperty('--bottom-bar', '68px');
    return () => { document.documentElement.style.removeProperty('--bottom-bar'); };
  }, [barShown]);

  const hFont = headingFont ? `'${headingFont}', sans-serif` : undefined;
  const bFont = bodyFont ? `'${bodyFont}', sans-serif` : undefined;
  const fontStylesheets = [...new Set([
    fontStylesheetUrl(headingFont),
    fontStylesheetUrl(bodyFont),
  ].filter((url): url is string => !!url))];

  return (
    <main className="min-h-screen pt-16" style={{ background: '#FFFFFF', color: INK, fontFamily: bFont }}>
      {fontStylesheets.map(url => <link key={url} rel="stylesheet" href={url} />)}
      <LandingNav
        appName={appName}
        logoUrl={logoUrl}
        logoDarkUrl={logoDarkUrl}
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

      <PricingHero
        plans={plans}
        offer={runningOffer(plans, selectedDuration)}
        bestOffer={defaultOffer}
        durationOptions={billingDurationOptions}
        selectedDuration={selectedDuration}
        onSelectDuration={setSelectedDuration}
        primaryColor={primaryColor}
        accentColor={accentColor}
        hFont={hFont}
      />
      <PricingSection
        {...actions}
        plans={plans}
        features={page.features}
        freeFeatures={page.freeFeatures}
        covers={page.covers}
        signedIn={signedIn}
        paystackEnabled={paystackEnabled}
        hasFreeCourses={hasFreeCourses}
        openPlanId={openPlan?.id ?? ''}
        onOpenPlan={id => { setOpenPlanId(id); setViewId(id); }}
        forItem={forItem && { title: forItem.title, onShowAll: showAllPlans }}
        hFont={hFont}
      />
      {page.paths.length > 0 && (
        // Keyed so arriving from a locked item, which narrows the plans, starts the list afresh.
        <PlanPaths key={plans.length === 1 ? 'one' : 'several'} {...actions} paths={page.paths} plans={plans} freeIds={page.freeIds}
          everyPath={kindLevel(view, 'learning_paths', content) === 'all'} view={view} onView={setViewId} hFont={hFont} />
      )}
      {page.experiences.length > 0 && (
        <PlanExperiences items={page.experiences} title={page.experiencesTitle} user={user} hFont={hFont} />
      )}
      {plans.length > 0 && <PlanComparison plans={plans} rows={page.rows} view={view} onView={setViewId} hFont={hFont} />}
      <PricingFaq
        hFont={hFont}
        supportEmail={supportEmail}
        paidPlanName={plans.length === 1 ? plans[0].name : undefined}
        longerSaves={longerSaves}
        paystackEnabled={paystackEnabled}
        hasFreeCourses={hasFreeCourses}
      />

      <section className={`${SECTION} pb-16 min-[900px]:pb-24`}>
        <div className={`grid overflow-hidden rounded-xl ${siteConfig.heroImageUrl ? 'min-[900px]:grid-cols-2' : ''}`} style={{ background: primaryColor, color: '#FFFFFF' }}>
          <div className="self-center px-6 py-9 min-[900px]:px-12 min-[900px]:py-14">
            <h2 className={H2} style={{ color: '#FFFFFF', fontFamily: hFont }}>Start today and learn at your own pace</h2>
            <p className="mt-3.5 mb-7 text-[17px] leading-[26px]" style={{ color: 'rgba(255,255,255,0.88)' }}>
              One payment, no automatic renewal.{hasFreeCourses && ' The free courses need no card.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#pricing-plans" className={`inline-flex min-h-[52px] items-center rounded-lg bg-white px-6 font-bold ${PRESS} ${FOCUS}`} style={{ color: INK }}>Choose a plan</a>
              <Link href={signedIn ? '/student#payments' : '/auth?mode=signup'} className={`inline-flex min-h-[52px] items-center rounded-lg px-6 font-bold ${PRESS} ${FOCUS}`} style={{ background: 'rgba(255,255,255,0.16)', color: '#FFFFFF' }}>
                {signedIn ? 'View payment options' : 'Create a free account'}
              </Link>
            </div>
          </div>
          {siteConfig.heroImageUrl && <img src={siteConfig.heroImageUrl} alt="" loading="lazy" className="block h-full min-h-[260px] w-full object-cover" />}
        </div>
      </section>

      <LandingFooter
        appName={appName}
        programmes={programmes}
        primaryColor={primaryColor}
        fontFamily={bFont}
        user={user}
        footerTagline={siteConfig.footerTagline}
        footerLinksHeading={siteConfig.footerLinksHeading}
        footerLink1Label={siteConfig.footerLink1Label} footerLink1Url={siteConfig.footerLink1Url}
        footerLink2Label={siteConfig.footerLink2Label} footerLink2Url={siteConfig.footerLink2Url}
        footerLink3Label={siteConfig.footerLink3Label} footerLink3Url={siteConfig.footerLink3Url}
        footerLink4Label={siteConfig.footerLink4Label} footerLink4Url={siteConfig.footerLink4Url}
      />
      {/* Room for the last lines of the footer above the price bar. */}
      {barShown && recommended && openPlan && (
        <>
          <div aria-hidden="true" className="h-[68px]" />
          <PriceBar {...actions} plan={recommended} className="hidden min-[900px]:block" />
          <PriceBar {...actions} plan={openPlan} className="min-[900px]:hidden" />
        </>
      )}
      <PromoCard placement="landing" light />
    </main>
  );
}
