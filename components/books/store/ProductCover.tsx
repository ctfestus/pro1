'use client';

/**
 * A product's cover on the card's own white. A portrait or square cover is shown whole, standing
 * like a book; a wide one fills the space. The store does not record an image's shape, so it is
 * read once the image loads, and the cover fades in then. Without a cover image, one is drawn from
 * the title.
 */
import { useCallback, useState } from 'react';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import type { StoreBook } from '@/lib/books/store';

/** Wider than this (width over height) counts as a wide cover. */
const WIDE = 1.2;

const BARS = { background: '#0B5D4B', color: '#E9FBF2', art: <path d="M0 34h16v24H0zM21 20h16v38H21zM42 27h16v31H42zM63 9h16v49H63zM84 0h16v58H84z" /> };
const CHAT = { background: '#F5D77A', color: '#2B2000', art: <><path d="M0 0h70v20H12L0 28z" /><path d="M30 30h70v28l-12-8H30z" opacity=".55" /></> };
const TILES = { background: '#1A6CD4', color: '#EAF3FF', art: <><path d="M0 0h46v26H0zM52 32h48v26H52z" /><path d="M52 0h21v26H52zM79 0h21v26H79zM0 32h46v26H0z" opacity=".5" /></> };
const DRAWN: Record<string, typeof BARS> = { template: BARS, prompt: CHAT, skill: CHAT };

export function ProductCover({ book }: { book: StoreBook }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const read = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
  }, []);
  // An image that fails to load gives way to the drawn cover.
  const [failed, setFailed] = useState(false);
  const ribbon = book.productTypeLabel && <span className="dp-ribbon">{book.productTypeLabel}</span>;

  if (!book.coverImage || failed) {
    const { background, color, art } = DRAWN[book.productType] ?? TILES;
    return (
      <div className="st-stage">
        <span className="st-cov" style={{ aspectRatio: '3 / 4' }}>
          <span className="st-madebox"><span className="st-made" style={{ background, color }}><b>{book.title}</b><svg viewBox="0 0 100 58" fill="currentColor" aria-hidden="true">{art}</svg></span></span>
        </span>
        {ribbon}
      </div>
    );
  }

  const wide = ratio !== null && ratio > WIDE;
  // The same element whatever its shape, so finding the shape does not load the image again.
  return (
    <div className={`st-stage${wide ? ' st-wide' : ''}`}>
      <span className={wide ? 'contents' : 'st-cov'} style={wide ? undefined : { aspectRatio: ratio ?? '3 / 4', opacity: ratio === null ? 0 : 1 }}>
        <img ref={read} src={resolveCoverUrl(book.coverImage)} alt={`Cover of ${book.title}`} className={wide ? 'st-fill' : undefined}
          onLoad={e => read(e.currentTarget)} onError={() => setFailed(true)} />
      </span>
      {ribbon}
    </div>
  );
}
