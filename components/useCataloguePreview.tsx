'use client';

/**
 * The hover preview over a grid of catalogue cards, used by the home page, the catalogue pages and
 * Explore. It starts at the hovered card's own size and place, grows a little and opens downwards,
 * so card and preview read as one movement. The cards underneath must stay still under the pointer.
 */
import { useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { CataloguePreview, type CatalogueItem } from '@/components/CataloguePreview';
import { HoverPreviewCard } from '@/components/student/shared';
import type { LIGHT_C } from '@/lib/theme';
import { useHoverPreview } from '@/lib/use-hover-preview';

const OPEN_DELAY_MS = 200;
/** How much wider than its card the preview is, and the least width its details need. */
const GROWS = 40;
const MIN_WIDTH = 340;

type Shown = { item: CatalogueItem; href: string; cardWidth: number; cardHeight: number };

export function useCataloguePreview({ C, font, headingFont }: {
  C: typeof LIGHT_C;
  /** The preview opens on the body, outside the page, so a page with its own fonts passes them. */
  font?: string; headingFont?: string;
}) {
  const { hover, open, scheduleClose, keepOpen, close } = useHoverPreview<Shown>(OPEN_DELAY_MS);
  const openHover = useCallback((item: CatalogueItem, href: string, el: HTMLElement) =>
    open({ item, href, cardWidth: el.offsetWidth, cardHeight: el.offsetHeight }, el,
      { width: Math.max(MIN_WIDTH, el.offsetWidth + GROWS), height: 560 }), [open]);
  const shown = hover?.item;
  const scale = hover ? hover.item.cardWidth / hover.width : 1;
  const portal = typeof document !== 'undefined' && createPortal(
    <AnimatePresence>
      {hover && shown && (
        <HoverPreviewCard key={`${shown.item.type}:${shown.item.id}`} left={hover.left} top={hover.top} originX={hover.originX} originY={hover.originY}
          width={hover.width} from={scale} ease={[0.32, 0.72, 0, 1]} onEnter={keepOpen} onLeave={scheduleClose}>
          <CataloguePreview item={shown.item} href={shown.href} startHeight={shown.cardHeight / scale} C={C} font={font} headingFont={headingFont} />
        </HoverPreviewCard>
      )}
    </AnimatePresence>,
    document.body,
  );
  return { openHover, scheduleClose, close, portal };
}
