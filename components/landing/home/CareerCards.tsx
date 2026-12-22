import { ArrowRight } from '@phosphor-icons/react';
import type { CareerCard } from '@/lib/home-sections';
import { CareerCover } from '@/components/landing/home/CareerCovers';
import { Heading, SiteLink } from '@/components/landing/home/shared';

/** Up to three careers to explore, set under Career cards in Site settings. */
export function CareerCards({ cards, heading, subtitle, font }: { cards: CareerCard[]; heading: string; subtitle: string; font?: string }) {
  return (
    <section id="section-careers" className="hp-w hp-s">
      <Heading title={heading} sub={subtitle} font={font} />
      <div className="hp-three">
        {cards.map(card => {
          const body = <>
            <span className="relative block aspect-[16/10] overflow-hidden">
              {card.image ? <img src={card.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <CareerCover n={card.n} />}
            </span>
            <span className="flex flex-1 flex-col p-6">
              <h3 className="text-[23px] leading-[30px] font-bold" style={{ fontFamily: font }}>{card.title}</h3>
              {card.description && <span className="mt-2 block" style={{ color: 'var(--text)' }}>{card.description}</span>}
              <span className="mt-4 mb-[22px] flex flex-wrap gap-1.5">
                {card.skills.map(skill => <span key={skill} className="hp-chip px-2.5 py-1 text-sm leading-5">{skill}</span>)}
              </span>
              {card.ctaText && card.ctaUrl.trim() && <span className="hp-go hp-mv">{card.ctaText}<ArrowRight size={18} weight="bold" aria-hidden="true" /></span>}
            </span>
          </>;
          return card.ctaUrl.trim()
            ? <SiteLink key={card.n} url={card.ctaUrl} className="hp-lift hp-car">{body}</SiteLink>
            : <div key={card.n} className="hp-lift hp-car">{body}</div>;
        })}
      </div>
    </section>
  );
}
