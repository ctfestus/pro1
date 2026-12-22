'use client';

/**
 * The hover preview for a catalogue item: its card, grown a little, with the video ready to play, the
 * description, every tag, the tools and facts, what a certification covers or a book gives, and one
 * action that opens the item's page. useCataloguePreview places and animates it.
 */
import type { CSSProperties, ElementType, ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle, Clock, Lock, Target } from '@phosphor-icons/react';
import { Award, Briefcase, Film, Layers, Package } from 'lucide-react';
import { ToolLogos } from '@/components/CardMeta';
import { CoverVideoPlayer } from '@/components/CoverVideoPlayer';
import { formatMoney } from '@/lib/books/format';
import type { CataloguePathItem } from '@/lib/catalogue-path-items';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import type { CoverVideo } from '@/lib/course-schema';
import { toolLabel } from '@/lib/home-catalogue';
import { toPlainText } from '@/lib/plain-text';
import { LIGHT_C } from '@/lib/theme';
import { useToolIcons } from '@/lib/use-tool-icons';

export type CatalogueType = 'course' | 'learning_path' | 'virtual_experience' | 'certification' | 'book';

export interface CatalogueItem {
  id: string;
  type: CatalogueType;
  title: string;
  slug: string | null;
  coverImage: string | null;
  /** The cover video, when there is one: the card shows a play button. */
  coverVideo?: CoverVideo | null;
  description: string | null;
  category: string | null;
  /** A course's partner ("Offered by ...") or an experience's role. */
  byline?: string | null;
  bylineLogo?: string | null;
  outcomes?: string[];
  level?: string;
  duration?: string;
  tools?: string[];
  examMinutes?: number;
  passmark?: number;
  topics?: string[];
  /** A learning path's skills (path editor), shown as its tags. */
  skills?: string[];
  locked: boolean;
  pathItems?: CataloguePathItem[];
  /** Books only: the price of a locked book, bought on its own. */
  prices?: { currency: string; amount: number; original?: number }[];
  /** Books only: listed in the public store; otherwise the learner's copy is in My Books. */
  inStore?: boolean;
}

export const TYPE_ICON: Record<CatalogueType, ElementType> = {
  course:             Film,
  learning_path:      Layers,
  virtual_experience: Briefcase,
  certification:      Award,
  book:               Package,
};

export const resolvedCover = (coverImage: string | null) => resolveCoverUrl(coverImage) || '';

/** "GHS 120", or each currency's price when there are several. */
const bookPrice = (item: CatalogueItem) =>
  (item.prices ?? []).map(p => formatMoney(p.amount, p.currency)).join(' / ');

/** A level as three bars filled up to it, as the landing page's course cards show it. */
const LEVEL_BARS: Record<string, number> = { Beginner: 1, Intermediate: 2, Advanced: 3 };

export function LevelBars({ level, color, track }: { level: string; color: string; track: string }) {
  const filled = LEVEL_BARS[level] ?? 0;
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[2px] h-[11px]">
      {[5, 8, 11].map((h, i) => (
        <i key={h} className="block w-[3px] rounded-[1px]" style={{ height: h, background: i < filled ? color : track }} />
      ))}
    </span>
  );
}

const ACTION: Record<CatalogueType, string> = {
  course:             'View course',
  learning_path:      'View path',
  virtual_experience: 'View experience',
  certification:      'View certification',
  book:               'Get your copy',
};

/** Three tools or fewer are named; more show their logos alone. */
const NAMED_TOOLS = 3;
/** A path gathers the skills of all its courses, so its tags stop here with a "+N". */
const PATH_TAGS = 6;

const Fact = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <span className="inline-flex items-center gap-[7px]">{icon}{children}</span>
);

export function CataloguePreview({ item, href, startHeight, C, font, headingFont }: {
  item: CatalogueItem;
  /** Where the item's page is. */
  href: string;
  /** The card's height at the preview's scale: how much of the preview shows when it starts to open. */
  startHeight: number;
  C: typeof LIGHT_C;
  font?: string;
  headingFont?: string;
}) {
  const isLight = C.page === LIGHT_C.page;
  const toolIcon = useToolIcons();
  const isPath = item.type === 'learning_path';
  const coverUrl = resolvedCover(item.coverImage);
  const description = toPlainText(item.description);
  const allTags = (isPath ? item.skills : null) ?? item.topics ?? [];
  const tags = isPath && allTags.length > PATH_TAGS ? [...allTags.slice(0, PATH_TAGS), `+${allTags.length - PATH_TAGS}`] : allTags;
  const tools = item.tools ?? [];
  const pathItems = item.pathItems?.length ?? 0;
  const label = isPath ? 'Learning path' : item.category;
  const listTitle = item.type === 'certification' ? 'What it covers' : item.type === 'book' ? 'What you will get' : null;
  const action = item.type === 'book' && item.locked ? `View product${item.prices?.length ? ` - ${bookPrice(item)}` : ''}` : ACTION[item.type];
  const TypeIcon = TYPE_ICON[item.type];
  return (
    // The shadow is a filter on the outside so that it follows the edge as the preview opens.
    <div style={{
      fontFamily: font,
      filter: isLight ? 'drop-shadow(0 0 1px rgba(16,24,40,.25)) drop-shadow(0 20px 28px rgba(16,24,40,.22))' : 'drop-shadow(0 0 1px rgba(255,255,255,.35)) drop-shadow(0 20px 28px rgba(0,0,0,.6))',
    }}>
      <style>{`@keyframes cp-open{from{clip-path:inset(0 0 calc(100% - var(--start)) 0 round 12px)}to{clip-path:inset(0 0 0 0 round 12px)}}.cp-open{animation:cp-open .34s cubic-bezier(.32,.72,0,1)}@media(prefers-reduced-motion:reduce){.cp-open{animation:none}}`}</style>
      <div className="cp-open overflow-hidden rounded-xl" style={{ '--start': `${Math.round(startHeight)}px`, background: isLight ? '#FFFFFF' : '#272932' } as CSSProperties}>
        <div className="relative aspect-video w-full" style={{ background: C.pill }}>
          {item.coverVideo
            ? <CoverVideoPlayer video={item.coverVideo} poster={coverUrl || undefined} embedded />
            : coverUrl
            ? <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            // No cover: the tool's logo, as the card shows it, or the type's icon.
            : <span className="absolute inset-0 grid place-items-center">
                {item.category && toolIcon(item.category)
                  ? <img src={toolIcon(item.category)} alt="" className="h-12 w-12 object-contain" />
                  : <TypeIcon className="h-9 w-9" style={{ color: C.faint }} />}
              </span>}
          {label && (
            <span className="absolute left-0 top-3.5 max-w-[80%] truncate px-3 text-[13px] leading-[26px] font-bold" style={{ background: '#F5D77A', color: '#3D2E00' }}>{label}</span>
          )}
          {item.locked && (
            <span role="img" aria-label="Locked" title="Locked" className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md" style={{ background: C.card, color: C.text }}>
              <Lock size={14} weight="bold" />
            </span>
          )}
        </div>
        <div className="px-6 pt-5 pb-6">
          <h3 className="text-[21px] leading-[27px] font-bold" style={{ color: C.text, fontFamily: headingFont, textWrap: 'wrap' }}>{item.title}</h3>
          {item.byline && (
            <p className="mt-1.5 flex items-center gap-2 text-sm leading-5" style={{ color: C.muted }}>
              {item.bylineLogo && <img src={item.bylineLogo} alt="" className="h-4 w-4 object-contain" />}{item.byline}
            </p>
          )}
          {description && <p className="mt-2.5 line-clamp-4 text-[15px] leading-[23px]" style={{ color: C.muted }}>{description}</p>}
          {listTitle && !!item.outcomes?.length && <>
            <p className="mt-4 text-[15px] leading-[22px] font-bold" style={{ color: C.text }}>{listTitle}</p>
            <ul className="mt-2 grid gap-1.5 text-[15px] leading-[22px]" style={{ color: C.muted }}>
              {item.outcomes.map(outcome => (
                <li key={outcome} className="flex gap-2.5"><CheckCircle size={20} weight="fill" aria-hidden="true" className="mt-px flex-none" style={{ color: '#16A34A' }} /><span className="line-clamp-2">{outcome}</span></li>
              ))}
            </ul>
          </>}
          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {tags.map(tag => <span key={tag} className="inline-flex h-[26px] items-center whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium" style={{ background: isLight ? '#F1F3F5' : 'rgba(255,255,255,0.08)', color: isLight ? '#4B5160' : 'rgba(255,255,255,0.76)' }}>{tag}</span>)}
            </div>
          )}
          {Boolean(tools.length || item.level || item.duration || item.examMinutes || item.passmark || pathItems) && (
            <div className="mt-[18px] flex flex-wrap items-center gap-x-3.5 gap-y-2.5 pt-3.5 text-sm leading-5" style={{ borderTop: `1px solid ${isLight ? '#E6EAEF' : 'rgba(255,255,255,0.1)'}`, color: C.muted }}>
              {tools.length > NAMED_TOOLS
                ? <ToolLogos tools={tools} muted={C.muted} large />
                : tools.map(tool => {
                  const icon = toolIcon(tool);
                  return <Fact key={tool} icon={icon && <img src={icon} alt="" className="h-5 w-5 object-contain" />}>{toolLabel(tool)}</Fact>;
                })}
              <span className={`${tools.length ? 'ml-auto' : ''} flex flex-wrap items-center gap-x-3.5 gap-y-2`}>
                {pathItems > 0 && <Fact>{pathItems} learning item{pathItems === 1 ? '' : 's'}</Fact>}
                {item.duration && <Fact icon={<Clock size={18} weight="duotone" aria-hidden="true" />}>{item.duration}</Fact>}
                {item.examMinutes && <Fact icon={<Clock size={18} weight="duotone" aria-hidden="true" />}>{item.examMinutes} min exam</Fact>}
                {item.passmark && <Fact icon={<Target size={18} weight="duotone" aria-hidden="true" />}>Pass mark {item.passmark}%</Fact>}
                {item.level && <Fact icon={<LevelBars level={item.level} color={C.text} track={isLight ? '#CBD3DD' : 'rgba(255,255,255,0.25)'} />}>{item.level}</Fact>}
              </span>
            </div>
          )}
          <Link href={href} className="group mt-[18px] flex min-h-12 w-full items-center justify-center gap-2.5 rounded-lg text-base font-bold" style={{ background: '#3E93FF', color: '#FFFFFF' }}>
            {action}<ArrowRight size={16} weight="bold" aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}
