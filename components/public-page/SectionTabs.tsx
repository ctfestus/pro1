'use client';

/** The tabs of a public page's sections, and when its bottom bar shows. Shared with the product pages. */
import { useEffect, useRef, useState } from 'react';

/** Whether the card's own button is out of reach: scrolled away, or below the fold on a phone. */
export function useOfferBar(buttonId = 'enroll'): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const update = () => {
      const button = document.getElementById(buttonId)?.getBoundingClientRect();
      setShown(!!button && (button.bottom < 64 || (window.innerWidth < 900 && button.top > window.innerHeight - 90)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [buttonId]);
  // The promo card sits above whatever bar a page has.
  useEffect(() => {
    if (!shown) return;
    const root = document.documentElement;
    root.style.setProperty('--bottom-bar', '70px');
    return () => { root.style.removeProperty('--bottom-bar'); };
  }, [shown]);
  return shown;
}

export function SectionTabs({ tabs }: { tabs: { id: string; tab: string }[] }) {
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
