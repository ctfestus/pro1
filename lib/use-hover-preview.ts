'use client';

// Open/close state for the grow-from-card hover previews (rendered by HoverPreviewCard in
// components/student/shared). Every carousel that had one carried its own copy of this logic,
// and each copy opened the moment the pointer touched a card -- so sweeping the mouse across a
// row on the way to something else flashed a large panel over every card it crossed. This is
// the one copy, with the behaviour all of them were missing:
//
// - Intent delay: the preview opens only once the pointer has rested on a card, and swaps to the
//   next card the same way, so slipping off its edge and back never loses it.
// - It scrolls with the page (HoverPreviewCard sits in the document) and stays open until the
//   pointer leaves it. Scrolling a row or panel far enough to carry its card away, resizing the
//   window, or pressing Escape closes it. Anything else that scrolls, such as a banner moving by
//   itself, does not.
// - Hover-capable pointers only. On touch there is no hover to close it; the card is the way in.

import { useCallback, useEffect, useRef, useState } from 'react';

const OPEN_DELAY_MS = 350;
const CLOSE_DELAY_MS = 300;
/** How far a row or panel can carry the card from under its preview before the preview closes. */
const CARD_MOVED_PX = 48;
const DEFAULT_WIDTH = 320;

export type HoverPreview<T> = {
  item: T;
  left: number;
  top: number;
  originX: number;
  originY: number;
  /** The width the placement was computed for. Pass it on to HoverPreviewCard so the two agree. */
  width: number;
};

/** Size estimate used for the first placement; HoverPreviewCard corrects top from the real height. */
export type HoverPreviewSize = { width?: number; height: number };

function place<T>(item: T, el: HTMLElement, { width = DEFAULT_WIDTH, height }: HoverPreviewSize): HoverPreview<T> {
  const r = el.getBoundingClientRect();
  const left = Math.max(12, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 12));
  const top  = Math.max(12, Math.min(r.top - 20, window.innerHeight - height - 12));
  // Grow from the hovered card: transform-origin = the card's center relative to the popover box
  const originX = Math.max(0, Math.min(r.left + r.width / 2 - left, width));
  const originY = Math.max(0, Math.min(r.top + r.height / 2 - top, height));
  return { item, left, top, originX, originY, width };
}

/** Unchanged by the page scrolling, changed by a row or panel inside it scrolling. */
function documentPlace(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY };
}

/** `openDelay`: how long the pointer rests on a card before its preview opens. */
export function useHoverPreview<T>(openDelay = OPEN_DELAY_MS) {
  const [hover, setHover] = useState<HoverPreview<T> | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The card the open preview belongs to, and its place in the document when it opened. */
  const card = useRef<{ el: HTMLElement; x: number; y: number } | null>(null);

  const clearOpen = useCallback(() => {
    if (openTimer.current) { clearTimeout(openTimer.current); openTimer.current = null; }
  }, []);
  const cancelClose = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
  }, []);

  const close = useCallback(() => {
    clearOpen();
    cancelClose();
    card.current = null;
    setHover(null);
  }, [clearOpen, cancelClose]);

  /** The pointer is on the preview: keep it, whatever it crossed on the way there. */
  const keepOpen = useCallback(() => { clearOpen(); cancelClose(); }, [clearOpen, cancelClose]);

  /** Card mouseleave / popover mouseleave: close after a short grace, unless the pointer arrives. */
  const scheduleClose = useCallback(() => {
    clearOpen();
    cancelClose();
    closeTimer.current = setTimeout(close, CLOSE_DELAY_MS);
  }, [clearOpen, cancelClose, close]);

  /** Card mouseenter. */
  const open = useCallback((item: T, el: HTMLElement, size: HoverPreviewSize) => {
    if (typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) return;
    cancelClose();
    clearOpen();
    const show = () => {
      openTimer.current = null;
      card.current = { el, ...documentPlace(el) };
      // Measured when it opens, not when the pointer arrived: the card may have moved since.
      setHover(place(item, el, size));
    };
    openTimer.current = setTimeout(show, openDelay);
  }, [cancelClose, clearOpen, openDelay]);

  const showing = hover !== null;
  useEffect(() => {
    if (!showing) return;
    const onScroll = () => {
      if (!card.current) return;
      const now = documentPlace(card.current.el);
      if (Math.max(Math.abs(now.x - card.current.x), Math.abs(now.y - card.current.y)) > CARD_MOVED_PX) close();
    };
    // A video going full screen, or coming back, also resizes the window.
    const onResize = () => { if (!document.querySelector('[data-hover-preview] iframe')) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    // Capture, because an element's own scroll does not bubble.
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [showing, close]);

  useEffect(() => () => { clearOpen(); cancelClose(); }, [clearOpen, cancelClose]);

  return { hover, open, scheduleClose, keepOpen, close };
}
