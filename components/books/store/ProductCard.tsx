'use client';

// The store's product card: the cover, the title and a line about it, the tags, then the price and
// the level. Used by the store list and by "More digital products" on a product page.

import Link from 'next/link';
import { ProductCover } from '@/components/books/store/ProductCover';
import { PriceTag } from '@/components/books/store/PriceTag';
import { LevelBars } from '@/components/CataloguePreview';
import { FitTags } from '@/components/CardMeta';
import { levelLabel } from '@/lib/books/format';
import type { StoreBook } from '@/lib/books/store';

/** Free, or the price in the first currency the product page opens with. */
export function CardPrice({ book }: { book: StoreBook }) {
  return book.free ? <span className="st-price">Free</span> : <PriceTag prices={book.prices.slice(0, 1)} className="st-price" plain />;
}

export function ProductCard({ book }: { book: StoreBook }) {
  const level = levelLabel(book.difficulty);
  return (
    <Link href={`/products/${book.slug}`} className="st-card">
      <ProductCover book={book} />
      <div className="st-in">
        <h3>{book.title}</h3>
        {book.subtitle && <p className="dp-two">{book.subtitle}</p>}
        {book.topics.length > 0 && <FitTags tags={book.topics} chip="dp-tag" />}
        <div className="st-foot">
          <CardPrice book={book} />
          {level && <span className="st-level"><LevelBars level={level} color="var(--ink)" track="var(--dash)" />{level}</span>}
        </div>
      </div>
    </Link>
  );
}
