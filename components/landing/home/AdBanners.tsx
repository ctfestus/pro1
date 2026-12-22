'use client';

/**
 * The ad banner cards an admin sets up in Site settings: a row of offers at the top of the page
 * (separate cards, or one at a time from edge to edge) and a pair further down.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, CaretLeft, CaretRight, Pause, Play } from '@phosphor-icons/react';
import { hexOr, isDarkColor, type AdCard } from '@/lib/home-sections';
import { SiteLink } from '@/components/landing/home/shared';

/** The dot fills over the same time, set on .hp-dt.run in style.ts. */
const AUTO_MS = 6500;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Ad({ ad, font }: { ad: AdCard; font?: string }) {
  const fill = !!ad.bgImage && ad.imageLayout !== 'side';
  const bg = fill ? '#10131C' : hexOr(ad.bgColor, '#CFE3FF');
  // The text and button turn white by themselves on a dark colour.
  const style = {
    background: bg,
    ...(isDarkColor(bg)
      ? { color: '#FFFFFF', '--bb': '#FFFFFF', '--bc': '#101828', '--lb': 'rgba(255,255,255,0.18)' }
      : { color: '#101828', '--bb': '#101828', '--bc': '#FFFFFF', '--lb': 'rgba(255,255,255,0.7)' }),
  } as CSSProperties;
  return (
    <article className={`hp-ad ${fill ? 'fill' : ''} ${ad.bgImage ? '' : 'noimg'}`} style={style}>
      <div className="hp-adt">
        {ad.label && <span className="hp-adl">{ad.label}</span>}
        <h3 style={{ fontFamily: font }}>{ad.title}</h3>
        {ad.description && <p>{ad.description}</p>}
        {ad.ctaText && <SiteLink url={ad.ctaUrl} className="hp-adb">{ad.ctaText}<ArrowRight size={16} weight="bold" aria-hidden="true" /></SiteLink>}
      </div>
      {ad.bgImage && <div className="hp-adi"><img src={ad.bgImage} alt="" /></div>}
    </article>
  );
}

const slideStep = (el: HTMLElement) => (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
function scrollToSlide(el: HTMLElement | null, i: number) {
  if (!el || el.children.length < 2) return;
  el.scrollTo({ left: Math.min(i * slideStep(el), el.scrollWidth - el.clientWidth), behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/** Moves on by itself; waits while the pointer or keyboard is on it, when paused, and for reduced motion. */
export function AdCarousel({ ads, wide, font }: { ads: AdCard[]; wide?: boolean; font?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const count = ads.length;
  // Read through the count, so switching a card off in the settings preview cannot leave it past the end.
  const at = Math.min(current, count - 1);
  const running = !held && !paused;

  const goTo = (i: number) => scrollToSlide(track.current, i);
  useEffect(() => {
    if (!running || count < 2 || reducedMotion()) return;
    const timer = setTimeout(() => scrollToSlide(track.current, (at + 1) % count), AUTO_MS);
    return () => clearTimeout(timer);
  }, [at, count, running]);

  // The track's own position decides which dot is on, so a swipe keeps them in step.
  const onScroll = () => {
    const el = track.current;
    if (!el || el.children.length < 2) return;
    setCurrent(el.scrollLeft >= el.scrollWidth - el.clientWidth - 6 ? count - 1 : Math.round(el.scrollLeft / slideStep(el)));
  };

  return (
    <div className={`${wide ? 'hp-wide' : 'hp-cards'} ${count === 1 ? 'one' : ''}`} role="group" aria-label="Offers">
      <div className="relative" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
        <div ref={track} className="hp-trk" onScroll={onScroll}>
          {ads.map((ad, i) => <Ad key={i} ad={ad} font={font} />)}
        </div>
        {count > 1 && <>
          <button type="button" className="hp-arw l" aria-label="Previous banner" disabled={at === 0} onClick={() => goTo(at - 1)}><CaretLeft size={20} weight="bold" /></button>
          <button type="button" className="hp-arw r" aria-label="Next banner" disabled={at === count - 1} onClick={() => goTo(at + 1)}><CaretRight size={20} weight="bold" /></button>
        </>}
      </div>
      {count > 1 && (
        <div className="hp-dts">
          <button type="button" className="pz hp-motion" aria-label={paused ? 'Resume banners' : 'Pause banners'} onClick={() => setPaused(p => !p)}>
            {paused ? <Play size={14} weight="fill" /> : <Pause size={14} weight="fill" />}
          </button>
          {ads.map((_, i) => (
            <button key={i} type="button" aria-label={`Go to banner ${i + 1}`} aria-current={i === at || undefined} onClick={() => goTo(i)}>
              <span className={`hp-dt ${i === at ? (running ? 'on run' : 'on') : ''}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Up to two offers side by side, under the learning paths. */
export function MidAds({ ads, font }: { ads: AdCard[]; font?: string }) {
  return (
    <section id="section-offers" aria-label="Offers" className="hp-w hp-s">
      <div className={`hp-mids ${ads.length === 1 ? 'one' : ''}`}>{ads.map((ad, i) => <Ad key={i} ad={ad} font={font} />)}</div>
    </section>
  );
}
