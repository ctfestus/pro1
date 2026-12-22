'use client';

/**
 * What opens when the pointer rests on a home page course: the card itself, grown a little, with its
 * video ready to play, the description and every tag.
 */
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, MonitorPlay } from '@phosphor-icons/react';
import { LevelBars } from '@/components/CataloguePreview';
import { CoverVideoPlayer } from '@/components/CoverVideoPlayer';
import { HoverPreviewCard } from '@/components/student/shared';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { toolLabel } from '@/lib/home-catalogue';
import { landingHref } from '@/lib/landing-href';
import { toPlainText } from '@/lib/plain-text';
import { useHoverPreview } from '@/lib/use-hover-preview';
import { useToolIcons } from '@/lib/use-tool-icons';

const BLUE = '#3E93FF';

export function useCoursePreview({ user, isDark, font, bodyFont }: { user: unknown; isDark: boolean; font?: string; bodyFont?: string }) {
  const { hover, open, scheduleClose, cancelClose } = useHoverPreview<ProgrammeItem>();
  const openHover = (item: ProgrammeItem, el: HTMLElement) => open(item, el, { width: el.offsetWidth + 40, height: 560 });
  const portal = typeof document !== 'undefined' && createPortal(
    <AnimatePresence>
      {hover && (
        <HoverPreviewCard key={hover.item.id} left={hover.left} top={hover.top} originX={hover.originX} originY={hover.originY} width={hover.width}
          from={0.9} onEnter={cancelClose} onLeave={scheduleClose}>
          <CoursePreview item={hover.item} href={landingHref(hover.item, user)} isDark={isDark} font={font} bodyFont={bodyFont} />
        </HoverPreviewCard>
      )}
    </AnimatePresence>,
    document.body,
  );
  return { openHover, scheduleClose, portal };
}

function CoursePreview({ item, href, isDark, font, bodyFont }: { item: ProgrammeItem; href: string; isDark: boolean; font?: string; bodyFont?: string }) {
  const toolIcon = useToolIcons();
  const description = toPlainText(item.description);
  const tools = item.tools ?? [];
  return (
    // It opens on the body, outside the page, so it brings the page's variables with it.
    <div className={`hp ${isDark ? 'hp-dark' : ''} overflow-hidden rounded-xl`} style={{
      fontFamily: bodyFont, background: isDark ? '#272932' : '#FFFFFF',
      boxShadow: isDark ? '0 0 0 1px rgba(255,255,255,.12), 0 32px 64px -12px rgba(0,0,0,.8)' : '0 0 0 1px rgba(16,24,40,.06), 0 32px 64px -12px rgba(16,24,40,.36)',
    } as CSSProperties}>
      <div className="relative aspect-video w-full" style={{ background: 'var(--chip)' }}>
        {item.coverVideo
          ? <CoverVideoPlayer video={item.coverVideo} poster={item.imageUrl || undefined} embedded />
          : item.imageUrl
          ? <img src={item.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          : <span className="absolute inset-0 grid place-items-center" style={{ color: 'var(--faint)' }}><MonitorPlay size={40} weight="duotone" aria-hidden="true" /></span>}
        {item.category && (
          <span className="absolute left-0 top-3.5 max-w-[80%] truncate px-3 text-[13px] leading-[26px] font-bold" style={{ background: '#F5D77A', color: '#3D2E00' }}>{item.category}</span>
        )}
      </div>
      <div className="px-6 pt-5 pb-6">
        <h3 className="text-[21px] leading-[27px] font-bold" style={{ fontFamily: font }}>{item.title}</h3>
        {item.partnerName && (
          <p className="mt-1.5 flex items-center gap-2 text-sm leading-5" style={{ color: 'var(--text)' }}>
            {item.partnerLogoUrl && <img src={item.partnerLogoUrl} alt="" className="h-4 w-4 object-contain" />}Offered by {item.partnerName}
          </p>
        )}
        {description && <p className="mt-2.5 line-clamp-4 text-[15px] leading-[23px]" style={{ color: 'var(--body)' }}>{description}</p>}
        {!!item.tags?.length && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {item.tags.map(tag => <span key={tag} className="hp-chip h-[26px] px-2.5 text-[13px]">{tag}</span>)}
          </div>
        )}
        {(tools.length > 0 || item.level) && (
          <div className="mt-[18px] flex flex-wrap items-center gap-x-3.5 gap-y-2 pt-3.5 text-sm leading-5" style={{ borderTop: '1px solid var(--line)', color: 'var(--text)' }}>
            {tools.map(tool => {
              const icon = toolIcon(tool);
              return <span key={tool} className="inline-flex items-center gap-[7px]">{icon && <img src={icon} alt="" className="h-5 w-5 object-contain" />}{toolLabel(tool)}</span>;
            })}
            {item.level && (
              <span className={`${tools.length ? 'ml-auto' : ''} inline-flex items-center gap-[7px]`}><LevelBars level={item.level} color="var(--ink)" track="var(--track)" />{item.level}</span>
            )}
          </div>
        )}
        <Link href={href} className="hp-btn mt-[18px] w-full" style={{ background: BLUE, color: '#FFFFFF', minHeight: 48, fontSize: 16 }}>
          View course<ArrowRight size={16} weight="bold" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
