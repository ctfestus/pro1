'use client';

/**
 * The frame of a public course, learning path or virtual experience page: the site's own header
 * and footer, the coloured header with the title, the offer card beside it, the section tabs, and
 * a bar that repeats the offer once its button has scrolled away. Each page supplies its facts,
 * its offer (components/public-page/offer) and its sections (components/public-page/sections).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CaretRight, type Icon } from '@phosphor-icons/react';
import { StoreChrome } from '@/components/books/store/StoreChrome';
import { CoverVideoPlayer } from '@/components/CoverVideoPlayer';
import { ShareButtons } from '@/components/ShareButtons';
import { DARK_CARD, DARK_FOOTER, DARK_PAGE, DetailStyles } from '@/components/public-page/style';
import { OfferButton, type Offer } from '@/components/public-page/offer';
import type { CoverVideo } from '@/lib/course-schema';
import type { NavBook } from '@/lib/landing-nav';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import type { SiteConfig } from '@/lib/site-templates';

/** What the site's header and footer need, read by the server wrapper. */
export interface PageChrome {
  siteConfig: Partial<SiteConfig>;
  navBooks: NavBook[];
  navEvents: NavBook[];
}

export interface PageSection {
  id: string;
  /** Its name in the tabs; a section without one is on the page but not in the tabs. */
  tab?: string;
  content: ReactNode;
}

export function DetailPage({ dark, sitePrimary, font, chrome, programmes, crumb, title, lead, line, facts, cover, video, CoverIcon, offer, shareText, sections, more, children }: {
  dark: boolean;
  /** Site Settings primary colour. */
  sitePrimary: string;
  /** The item's own font; Site Settings' when unset. */
  font?: string;
  chrome: PageChrome;
  programmes: ProgrammeItem[];
  crumb: { label: string; href: string; current?: string };
  title: string;
  lead?: ReactNode;
  /** One line under the description: the path a course is in, or an experience's role. */
  line?: ReactNode;
  facts: { icon: ReactNode; label: string }[];
  cover?: string;
  video?: CoverVideo | null;
  /** Drawn in the card when there is no cover image. */
  CoverIcon: Icon;
  offer: Offer;
  shareText: string;
  sections: (PageSection | null | false | undefined)[];
  more: ReactNode;
  /** Overlays that sit outside the page's flow, such as the discount pop-up. */
  children?: ReactNode;
}) {
  const shown = sections.filter((section): section is PageSection => !!section);
  const tabs = shown.flatMap(({ id, tab }) => (tab ? [{ id, tab }] : []));
  const theme = `dp${dark ? ' dp-dark' : ''}`;
  const vars = { '--site': sitePrimary, fontFamily: font } as React.CSSProperties;
  const barShown = useOfferBar();

  return (
    <>
      <DetailStyles />
      <StoreChrome siteConfig={chrome.siteConfig} primaryColor={sitePrimary} bodyFont={chrome.siteConfig.bodyFont}
        programmes={programmes} navBooks={chrome.navBooks} navEvents={chrome.navEvents} homeHref="/" solidNav column="max-w-[1192px]"
        background={dark ? DARK_PAGE : '#FFFFFF'} dark={dark ? { nav: DARK_CARD, footer: DARK_FOOTER } : undefined}>
        <div className={theme} style={vars}>
          <div className="dp-grid">
            <div aria-hidden="true" className="dp-ground" />
            <section className="dp-hero">
              <nav aria-label="Breadcrumb" className="dp-crumb">
                <Link href={crumb.href} style={{ color: 'var(--sub)' }}>{crumb.label}</Link>
                {crumb.current && <><CaretRight weight="bold" size={12} aria-hidden="true" /><span>{crumb.current}</span></>}
              </nav>
              <h1>{title}</h1>
              {lead}
              {line && <div style={{ marginTop: 18, fontSize: 15, lineHeight: '22px' }}>{line}</div>}
              {facts.length > 0 && (
                <ul aria-label="Key facts" className="dp-facts">
                  {facts.map(fact => <li key={fact.label} className="dp-fact">{fact.icon}{fact.label}</li>)}
                </ul>
              )}
            </section>
            <aside className="dp-side" aria-label="Enroll">
              <div className="dp-stick">
                <div className="dp-cover">
                  {video
                    ? <CoverVideoPlayer video={video} poster={cover} floatOnScroll embedded />
                    : cover ? <img src={cover} alt="" /> : <div className="dp-nocover"><CoverIcon size={56} /></div>}
                  {offer.ribbon && <span className="dp-ribbon">{offer.ribbon}</span>}
                </div>
                <div className="dp-offer">
                  {offer.body}
                  <ShareRow title={title} blurb={shareText} />
                </div>
              </div>
            </aside>
            <div className="dp-main">
              {tabs.length > 1 && <SectionTabs tabs={tabs} />}
              {shown.map(({ id, content }) => <section key={id} id={id} className="dp-sec">{content}</section>)}
            </div>
          </div>
          {more}
        </div>
      </StoreChrome>
      {barShown && (
        <div className={theme} style={vars}>
          {/* Room for the last lines of the footer above the bar. */}
          <div aria-hidden="true" style={{ height: 72, background: dark ? DARK_FOOTER : sitePrimary }} />
          <div className="dp-bottombar">
            <div className="dp-wrap">
              <span style={{ minWidth: 0 }}>
                <span className="block truncate" style={{ fontSize: 17, lineHeight: '22px', fontWeight: 700 }}>{offer.bar.title}</span>
                <span className="block truncate" style={{ fontSize: 14, lineHeight: '20px', color: 'var(--muted)' }}>{offer.bar.note}</span>
              </span>
              <OfferButton action={offer.action} label={offer.bar.label} />
            </div>
          </div>
        </div>
      )}
      {children}
    </>
  );
}

/** Whether the card's own button is out of reach: scrolled away, or below the fold on a phone. */
function useOfferBar(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const update = () => {
      const button = document.getElementById('enroll')?.getBoundingClientRect();
      setShown(!!button && (button.bottom < 64 || (window.innerWidth < 900 && button.top > window.innerHeight - 90)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);
  // The promo card sits above whatever bar a page has.
  useEffect(() => {
    if (!shown) return;
    const root = document.documentElement;
    root.style.setProperty('--bottom-bar', '70px');
    return () => { root.style.removeProperty('--bottom-bar'); };
  }, [shown]);
  return shown;
}

function SectionTabs({ tabs }: { tabs: { id: string; tab: string }[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const navRef = useRef<HTMLElement>(null);
  const ids = tabs.map(tab => tab.id).join(' ');

  useEffect(() => {
    const update = () => {
      let current = ids.split(' ')[0];
      for (const id of ids.split(' ')) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && window.scrollY > 0 && top < 160) current = id;
      }
      setActive(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [ids]);

  // On a phone the strip scrolls sideways, so the active tab is brought to its middle.
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && link) nav.scrollLeft = link.offsetLeft - nav.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
  }, [active]);

  return (
    <nav ref={navRef} aria-label="On this page" className="dp-tabs">
      {tabs.map(({ id, tab }) => <a key={id} href={`#${id}`} aria-current={active === id ? 'true' : undefined}>{tab}</a>)}
    </nav>
  );
}

/** The link keeps ?catalogueType, because a slug alone can name a course and an experience at once. */
function ShareRow({ title, blurb }: { title: string; blurb: string }) {
  const here = new URL(window.location.href);
  const type = here.searchParams.get('catalogueType');
  const url = `${here.origin}${here.pathname}${type ? `?catalogueType=${encodeURIComponent(type)}` : ''}`;
  return <ShareButtons url={url} title={title} blurb={blurb} compact className="dp-share" />;
}
