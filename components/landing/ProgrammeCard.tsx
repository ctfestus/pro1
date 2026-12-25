'use client';

/**
 * The public catalogue's card, and the filters over a grid of cards, used by the catalogue pages
 * (/courses, /learning-paths...); and the hover preview they share with the home page.
 */
import Link from 'next/link';
import { MonitorPlay } from '@phosphor-icons/react';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CardMeta, STILL_CARD } from '@/components/CardMeta';
import type { CatalogueItem } from '@/components/CataloguePreview';
import { VideoBadge } from '@/components/CoverVideoPlayer';
import { M3 } from '@/components/landing/type';
import { useCataloguePreview } from '@/components/useCataloguePreview';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { landingHref } from '@/lib/landing-href';
import { DARK_C, LIGHT_C } from '@/lib/theme';

// One neutral ground for an item without a cover, readable on the light and the dark page.
const NO_COVER_BG = 'rgba(127,127,127,0.16)';
const LAND_C = { text: '#1C1D1F', muted: '#6E7383', faint: '#9CA3AF' };

// The hover preview is Explore's, so a visitor sees what a signed-in learner sees there.
const PREVIEW_TYPE = { course: 'course', path: 'learning_path', ve: 'virtual_experience', certification: 'certification' } as const;

function toPreviewItem(item: ProgrammeItem): CatalogueItem {
  return {
    id: item.id,
    type: PREVIEW_TYPE[item.type],
    title: item.title,
    slug: item.slug || null,
    coverImage: item.imageUrl || null,
    coverVideo: item.coverVideo ?? null,
    description: item.description,
    category: item.category || null,
    byline: item.partnerName ? `Offered by ${item.partnerName}` : item.byline ?? null,
    bylineLogo: item.partnerLogoUrl ?? null,
    outcomes: item.outcomes,
    level: item.level,
    topics: item.tags,
    duration: item.duration,
    tools: item.tools,
    examMinutes: item.examMinutes,
    passmark: item.passmark,
    locked: false,
  };
}

// The public pages' own ink, a little deeper than the dashboard's.
export const PREVIEW_LIGHT = { ...LIGHT_C, text: '#101828', muted: '#475467' };
export const PREVIEW_DARK = { ...DARK_C, text: '#FFFFFF', muted: 'rgba(255,255,255,0.75)' };

/** The hover preview for the public pages' cards. `font` is the body's. */
export function useLandingPreview({ user, isDark, font, headingFont }: { user: unknown; isDark?: boolean; font?: string; headingFont?: string }) {
  const { openHover: open, scheduleClose, portal } = useCataloguePreview({ C: isDark ? PREVIEW_DARK : PREVIEW_LIGHT, font, headingFont });
  const openHover = (item: ProgrammeItem, el: HTMLElement) => open(toPreviewItem(item), landingHref(item, user), el);
  return { openHover, scheduleClose, portal };
}

/**
 * One card: its own white card with a soft shadow, the cover edge to edge across its top, then
 * the title, partner, and the tags, level and tools.
 */
export function ProgrammeCard({ item, user, isDark, hFont }: {
  item: ProgrammeItem; user: any; isDark?: boolean; hFont?: string;
}) {
  const text  = isDark ? 'white' : LAND_C.text;
  const muted = isDark ? 'rgba(255,255,255,0.65)' : LAND_C.muted;
  return (
    <Link href={landingHref(item, user)} className={STILL_CARD} style={{ background: isDark ? '#1E1F26' : '#ffffff' }}>
      <div className="relative overflow-hidden w-full aspect-video" style={{ background: item.imageUrl ? '#0b0b0d' : 'transparent' }}>
        {item.imageUrl
          ? <img src={item.imageUrl} alt={item.title} loading="lazy" className="w-full h-full object-cover"/>
          : <div className="w-full h-full flex items-center justify-center" style={{ background: NO_COVER_BG }}>
              <MonitorPlay className="w-8 h-8" style={{ color: LAND_C.faint }}/>
            </div>
        }
        {/* An experience's industry on the cover, in the pop-up's yellow tag. Courses leave it off:
            their category is the tab above the grid. */}
        {item.type === 've' && item.category && (
          <span className="absolute left-0 top-3 max-w-[70%] truncate px-3 py-1 text-[11px] font-bold" style={{ background: '#F5D77A', color: '#3d2e00' }}>
            {item.category}
          </span>
        )}
        {item.coverVideo && <VideoBadge video={item.coverVideo} />}
      </div>
      <div className="flex flex-1 flex-col px-3 pt-2.5 pb-3.5 sm:px-4 sm:pt-3.5 sm:pb-[18px]">
        {/* Two lines kept for the title, so the details line up across a row. */}
        <p className="line-clamp-2 text-[15px] leading-5 min-h-[40px]" style={{ fontWeight: 700, color: text, fontFamily: hFont }}>{item.title}</p>
        {item.partnerName && (
          <div className="flex items-center gap-2 mt-1" style={{ ...M3.bodyMedium, color: muted }}>
            {item.partnerLogoUrl && <img src={item.partnerLogoUrl} alt="" className="w-4 h-4 object-contain" />}
            <span>Offered by {item.partnerName}</span>
          </div>
        )}
        <CardMeta tags={item.tags} level={item.level} tools={item.tools} isDark={isDark} text={text} muted={muted} />
      </div>
    </Link>
  );
}

/** The level filter's choices, in order; each option shows the course card's level bars. */
export const LEVEL_FILTER = ['all', 'Beginner', 'Intermediate', 'Advanced'] as const;
export type LevelFilter = typeof LEVEL_FILTER[number];

/** The bars as a menu icon: MenuSelect sizes it with className and colours it with style.color. */
export function levelIcon(level: string) {
  const filled = { Beginner: 1, Intermediate: 2, Advanced: 3 }[level] ?? 3;
  function LevelIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
    return (
      <span aria-hidden="true" className={`${className ?? ''} inline-flex items-end justify-center gap-[2px] pb-[2px]`} style={style}>
        {[5, 8, 11].map((h, i) => (
          <i key={h} className="block w-[3px] rounded-[1px]" style={{ height: h, background: 'currentColor', opacity: i < filled ? 1 : 0.3 }} />
        ))}
      </span>
    );
  }
  return LevelIcon;
}

/** A filter chip: the chosen one in the primary blue, with its category's icon. */
export function FilterChip({ label, on, icon = true, onClick, font, isDark, role }: {
  label: string; on: boolean; icon?: boolean; onClick: () => void; font?: string; isDark?: boolean; role?: 'tab';
}) {
  const quiet = { background: isDark ? 'transparent' : '#ffffff', color: isDark ? 'rgba(255,255,255,0.80)' : LAND_C.muted, boxShadow: `inset 0 0 0 1px ${isDark ? 'rgba(255,255,255,0.20)' : '#E3E7EC'}` };
  return (
    <button type="button" role={role} aria-selected={role ? on : undefined} aria-pressed={role ? undefined : on} onClick={onClick}
      className="flex-shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full transition-colors"
      style={{ ...M3.labelLarge, fontWeight: 600, fontFamily: font, ...(on ? { background: '#3E93FF', color: '#ffffff' } : quiet) }}>
      {icon && <CategoryIcon name={label} />}
      {label}
    </button>
  );
}
