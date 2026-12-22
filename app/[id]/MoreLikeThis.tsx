'use client';

// Other items of the same kind, after a course, experience, path or certification page's own content: the same
// category (or industry) first. Drawn from the landing page's own list, which holds only what is
// offered publicly, so a signed-out visitor sees the row and a private cohort's content never
// appears. The cards are the landing page's: cover, title, tags, level and tools.

import { Briefcase, Certificate, MonitorPlay, Stack as Layers } from '@phosphor-icons/react';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { CatalogueCard, type CatalogueCardPalette } from '@/components/CatalogueCard';

type Kind = 'course' | 'virtual_experience' | 'learning_path' | 'certification';

const SOURCE = {
  course: { type: 'course', Icon: MonitorPlay },
  virtual_experience: { type: 've', Icon: Briefcase },
  learning_path: { type: 'path', Icon: Layers },
  certification: { type: 'certification', Icon: Certificate },
} as const;

const SHOWN = 3;

export function MoreLikeThis({ kind, currentId, category = null, programmes, palette }: {
  kind: Kind;
  currentId: string;
  /** This item's category or industry, so items that share it come first. */
  category?: string | null;
  programmes: ProgrammeItem[];
  /** The page's own colours: each detail page has its own palette. */
  palette: CatalogueCardPalette;
}) {
  const source = SOURCE[kind];
  const others = programmes.filter(item => item.type === source.type && item.id !== currentId);
  const same = (item: ProgrammeItem) => !!category && item.category?.toLowerCase() === category.toLowerCase();
  const cards = [...others.filter(same), ...others.filter(item => !same(item))].slice(0, SHOWN);
  if (!cards.length) return null;
  // Certifications scroll sideways on phones rather than stacking three tall covers.
  const scroller = kind === 'certification';
  const heading = kind === 'learning_path' ? 'More learning paths' : kind === 'certification' ? 'More certifications' : 'More like this';

  const content = (
    <section className={scroller ? undefined : 'dp-wrap'} style={scroller ? { maxWidth: 1140, margin: '0 auto', padding: '0 16px 64px' } : { paddingTop: 64, paddingBottom: 88 }}>
      {scroller ? <h2 className="mb-4 text-[22px] leading-7 font-bold" style={{ color: palette.text }}>{heading}</h2> : <h2 style={{ marginBottom: 24 }}>{heading}</h2>}
      <div className={scroller ? '-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3' : 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3'}>
        {cards.map(card => {
          const count = card.pathCourses?.length ?? 0;
          return (
            <CatalogueCard key={card.id} href={`/${encodeURIComponent(card.slug || card.id)}?catalogueType=${kind}`}
              className={scroller ? 'w-[78%] shrink-0 snap-start sm:w-auto' : ''}
              imageUrl={card.imageUrl} title={card.title} category={kind !== 'learning_path' ? card.category : undefined}
              tags={card.tags} level={kind === 'learning_path' ? undefined : card.level} tools={card.tools}
              note={kind === 'learning_path' && count ? `${count} learning item${count === 1 ? '' : 's'}` : undefined}
              Icon={source.Icon} palette={palette} />
          );
        })}
      </div>
    </section>
  );
  return scroller ? content : <div className="dp-more">{content}</div>;
}
