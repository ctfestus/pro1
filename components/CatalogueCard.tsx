'use client';

/**
 * The landing page's catalogue card, for detail pages that list other items: the cover with its
 * category ribbon, the title, then the tags, level and tools. Used by "More like this" and by a
 * certification's required preparation, so both read as the catalogue does.
 */
import Link from 'next/link';
import type { ComponentType, MouseEventHandler, ReactNode } from 'react';
import { CardMeta, FRAMED_CARD, STILL_CARD } from '@/components/CardMeta';

export type CatalogueCardPalette = { text: string; muted: string; tile: string; card: string; dark: boolean; accent?: string };

export function CatalogueCard({ href, imageUrl, title, category, tags, level, note, tools, Icon, fallback, palette, className = '', still = false, onMouseEnter, onMouseLeave }: {
  href: string;
  imageUrl?: string;
  title: string;
  /** The yellow ribbon on the cover. */
  category?: string;
  tags?: string[];
  level?: string;
  note?: string;
  tools?: string[];
  /** Drawn on the cover when there is no image. */
  Icon: ComponentType<{ className?: string; weight?: 'duotone'; style?: React.CSSProperties }>;
  /** Takes the icon's place when there is no image. */
  fallback?: ReactNode;
  palette: CatalogueCardPalette;
  className?: string;
  /** Stays put under the pointer, where a hover preview grows out of it (useCataloguePreview). */
  still?: boolean;
  onMouseEnter?: MouseEventHandler<HTMLAnchorElement>;
  onMouseLeave?: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <Link href={href} className={`${still ? STILL_CARD : FRAMED_CARD} ${className}`} style={{ background: palette.card, textDecoration: 'none' }}
      onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <div className="relative aspect-video w-full overflow-hidden" style={{ background: imageUrl ? '#0b0b0d' : palette.tile }}>
        {imageUrl
          ? <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
          : fallback ?? (palette.accent
            ? <div className="grid h-full w-full place-items-center" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${palette.accent} 22%, transparent), color-mix(in srgb, ${palette.accent} 6%, transparent))` }}><Icon weight="duotone" className="h-11 w-11" style={{ color: palette.accent }} /></div>
            : <div className="grid h-full w-full place-items-center"><Icon className="h-8 w-8" style={{ color: palette.muted }} /></div>)}
        {category && (
          <span className="absolute left-0 top-3 max-w-[70%] truncate px-3 py-1 text-[11px] font-bold" style={{ background: '#F5D77A', color: '#3d2e00' }}>
            {category}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-4 pt-3.5 pb-[18px]">
        <p className="line-clamp-2 min-h-[40px] text-[15px] font-bold leading-5" style={{ color: palette.text }}>{title}</p>
        <CardMeta tags={tags} level={level} tools={tools} note={note} isDark={palette.dark} text={palette.text} muted={palette.muted} />
      </div>
    </Link>
  );
}
