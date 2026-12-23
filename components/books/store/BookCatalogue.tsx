'use client';

// The digital products page: its heading with the search box, the filters, the products and how to
// get one. Search and filters run in the browser over the products the server already rendered
// (lib/books/store.ts), so filtering costs no requests.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CreditCard, CursorClick, DownloadSimple, MagnifyingGlass, Package, UserCircle } from '@phosphor-icons/react';
import { CardPrice, ProductCard } from '@/components/books/store/ProductCard';
import { ProductCover } from '@/components/books/store/ProductCover';
import { MenuSelect } from '@/components/MenuSelect';
import { useTheme } from '@/components/ThemeProvider';
import { DARK_C, LIGHT_C } from '@/lib/theme';
import type { StoreBook } from '@/lib/books/store';

const ALL = 'All';

/** The choices of one filter, "All" first; none unless there are at least two to choose from. */
function choices(values: (string | null | undefined)[]): string[] {
  const set = new Set(values.map(v => v?.trim()).filter((v): v is string => !!v));
  return set.size > 1 ? [ALL, ...[...set].sort((a, b) => a.localeCompare(b))] : [];
}

export function BookCatalogue({ books }: { books: StoreBook[] }) {
  const C = useTheme().theme === 'dark' ? DARK_C : LIGHT_C;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const categories = useMemo(() => choices(books.map(b => b.category)), [books]);
  const kinds = useMemo(() => choices(books.map(b => b.productTypeLabel)), [books]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter(b => {
      if (category !== ALL && b.category?.trim() !== category) return false;
      if (kind !== ALL && b.productTypeLabel !== kind) return false;
      if (!q) return true;
      return [b.title, b.subtitle, ...b.authors, b.category, b.productTypeLabel, ...b.topics, ...b.skills]
        .some(v => typeof v === 'string' && v.toLowerCase().includes(q));
    });
  }, [books, query, category, kind]);

  const clear = () => { setQuery(''); setCategory(ALL); setKind(ALL); };
  // One product gets a wide card of its own, with nothing to search or filter.
  const several = books.length > 1;

  return (
    <div className="dp-wrap">
      <div className="st-top">
        <div>
          <h1>Digital products</h1>
          <p>Practical guides, templates and resources. Get a product once, download it and keep it.</p>
        </div>
        {several && (
          <label className="st-search">
            <MagnifyingGlass size={19} weight="bold" aria-hidden="true" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by title or topic" aria-label="Search products" />
          </label>
        )}
      </div>

      {(kinds.length > 0 || categories.length > 0) && (
        <div className="st-filters">
          {kinds.length > 0 && (
            <div className="st-types" role="group" aria-label="Product types">
              {kinds.map(k => <button key={k} type="button" className="dp-choice" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
            </div>
          )}
          {categories.length > 0 && (
            <MenuSelect label="Category" C={C} className="h-11 !rounded-lg" value={category} onChange={setCategory}
              options={categories.map(c => ({ value: c, label: c === ALL ? 'All categories' : c }))} />
          )}
        </div>
      )}

      {!books.length ? (
        <div className="st-empty">
          <Package size={36} className="mx-auto" aria-hidden="true" />
          <p style={{ marginTop: 12, fontWeight: 700, color: 'var(--ink)' }}>No products yet</p>
          <p>New digital products will appear here as soon as they are published.</p>
        </div>
      ) : !several ? <OnlyProduct book={books[0]} /> : shown.length === 0 ? (
        <div className="st-empty">
          <p>No products match your search.</p>
          <button type="button" className="dp-all" onClick={clear}>Clear search and filters</button>
        </div>
      ) : (
        <div className="st-grid">{shown.map(book => <ProductCard key={book.id} book={book} />)}</div>
      )}

      {books.length > 0 && <HowToGetOne books={books} />}
    </div>
  );
}

function OnlyProduct({ book }: { book: StoreBook }) {
  return (
    <article className="st-solo">
      <ProductCover book={book} />
      <div className="st-solotext">
        <h2>{book.title}</h2>
        {book.subtitle && <p>{book.subtitle}</p>}
        {book.topics.length > 0 && <div className="st-tags">{book.topics.map(t => <span key={t} className="dp-tag">{t}</span>)}</div>}
        <div className="st-solorow">
          <Link href={`/products/${book.slug}`} className="dp-cta">See what is inside <ArrowRight size={16} weight="bold" aria-hidden="true" /></Link>
          <CardPrice book={book} />
        </div>
      </div>
    </article>
  );
}

/** The steps say only what is true of the products on sale: a store of free ones has no payment. */
function HowToGetOne({ books }: { books: StoreBook[] }) {
  const paid = books.some(b => !b.free);
  const free = books.some(b => b.free);
  const steps = [
    { Icon: CursorClick, title: 'Choose a product', text: `See what is inside.${books.some(b => b.hasSample) ? ' Some have a free sample to read first.' : ''}` },
    paid
      ? { Icon: CreditCard, title: 'Pay once', text: `No account is needed.${free ? ' Free products only ask for your name and email.' : ''}` }
      : { Icon: UserCircle, title: 'Enter your name and email', text: 'No account is needed, and there is nothing to pay.' },
    { Icon: DownloadSimple, title: 'Download and keep it', text: 'The download link is sent to your email.' },
  ];
  return (
    <section className="st-how">
      <h2>How to get a product</h2>
      <ol>
        {steps.map(({ Icon, title, text }) => (
          <li key={title}><span className="st-howicon"><Icon size={26} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></li>
        ))}
      </ol>
    </section>
  );
}
