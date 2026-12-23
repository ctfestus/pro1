import Link from 'next/link';
import { ArrowRight, CaretRight, CheckCircle, File, HardDrives, Package } from '@phosphor-icons/react/dist/ssr';
import { LevelBars } from '@/components/CataloguePreview';
import { LessonIcon } from '@/components/lesson/LessonIcon';
import { SectionTabs } from '@/components/public-page/SectionTabs';
import { Instructor } from '@/components/public-page/sections';
import { BuyPanel } from '@/components/books/store/BuyPanel';
import { PreviewBuyPanel } from '@/components/books/store/PreviewBuyPanel';
import { ProductCard } from '@/components/books/store/ProductCard';
import { ProductCover } from '@/components/books/store/ProductCover';
import { ShareProduct } from '@/components/books/store/ShareProduct';
import { descriptionBlocks, descriptionSections, descriptionText } from '@/lib/books/description';
import { fileSizeLabel, formatLabel, levelLabel } from '@/lib/books/format';
import { suggestLessonIcon } from '@/lib/lesson-icons';
import type { StoreBook, StoreBookDetail } from '@/lib/books/store';

/**
 * A product's page, in the frame of the course and path pages (components/public-page/style): the
 * coloured header with the title and facts, the card with the cover, price and buy form beside it,
 * then a tab and a section per heading of the description, the creator, and more products.
 *
 * Shared by the public page (app/products/[slug]) and the author's preview
 * (app/products/preview/[id]), so the preview is exactly what buyers get. In the preview the buy
 * area is a look-alike whose buttons do nothing, and sharing is left out.
 */
export function ProductPageView({ book, more, appName, shareUrl, preview = false }: {
  book: StoreBookDetail;
  more: StoreBook[];
  appName: string;
  shareUrl: string;
  preview?: boolean;
}) {
  const sections = descriptionSections(book.description).map((s, i) => ({ ...s, id: `section-${i + 1}` }));
  // Topics and skills read as one set of tags: not every product teaches skills.
  const tags = [...new Map([...book.topics, ...book.skills].map(t => [t.trim().toLowerCase(), t.trim()])).values()].filter(Boolean).slice(0, 12);
  const tagList = tags.length > 0 && <ul className="st-tags" style={{ marginTop: 20 }} aria-label="Topics">{tags.map(t => <li key={t} className="dp-tag">{t}</li>)}</ul>;
  const creator = book.instructor
    ? <Instructor instructor={book.instructor} heading="About the creator" />
    : book.authors.length > 0 && <><h2>{book.authors.length > 1 ? 'About the authors' : 'About the author'}</h2><p className="dp-text">{book.authors.join(', ')}</p></>;
  const tabs = [
    ...sections.map(s => ({ id: s.id, tab: s.title === 'About this product' ? 'About' : s.title })),
    ...(creator ? [{ id: 'creator', tab: book.instructor ? 'Creator' : 'Author' }] : []),
  ];
  const level = levelLabel(book.difficulty);
  const facts = [
    { icon: <Package size={20} aria-hidden="true" />, label: book.productTypeLabel },
    { icon: <File size={20} aria-hidden="true" />, label: formatLabel(book.format) },
    { icon: <HardDrives size={20} aria-hidden="true" />, label: fileSizeLabel(book.fileSize) },
    { icon: <LevelBars level={level} color="#FFFFFF" track="rgba(255,255,255,0.4)" />, label: level },
  ].filter(f => f.label);

  return (
    <>
      <div className="dp-grid">
        <div aria-hidden="true" className="dp-ground" />
        <section className="dp-hero">
          <nav aria-label="Breadcrumb" className="dp-crumb">
            <Link href="/products" style={{ color: 'var(--sub)' }}>Digital products</Link>
            {book.category && <><CaretRight weight="bold" size={12} aria-hidden="true" /><span>{book.category}</span></>}
          </nav>
          <h1>{book.title}</h1>
          {book.subtitle && <p className="dp-lead">{book.subtitle}</p>}
          <ul aria-label="Key facts" className="dp-facts">
            {facts.map(f => <li key={f.label} className="dp-fact">{f.icon}{f.label}</li>)}
          </ul>
        </section>
        <aside className="dp-side" aria-label="Get this product">
          <div className="dp-stick st-offer">
            <ProductCover book={book} />
            <div className="dp-offer">
              {preview
                ? <PreviewBuyPanel book={book} />
                : <BuyPanel book={{ id: book.id, slug: book.slug, title: book.title, format: book.format, free: book.free, prices: book.prices, hasSample: book.hasSample }} />}
              {/* Sharing a page that may not be live yet is left out of the preview. */}
              {!preview && (
                <ShareProduct url={shareUrl} title={book.title} free={book.free} prices={book.prices}
                  blurb={book.subtitle?.trim() || descriptionText(book.description, 160) || `${book.title}, a digital product from ${appName}.`} />
              )}
            </div>
          </div>
        </aside>
        <div className="dp-main">
          {tabs.length > 1 && <SectionTabs tabs={tabs} />}
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="dp-sec">
              <h2>{s.title}</h2>
              <SectionBody html={s.html} />
              {i === 0 && tagList}
            </section>
          ))}
          {!sections.length && tagList && <section className="dp-sec"><h2>Topics</h2>{tagList}</section>}
          {creator && <section id="creator" className="dp-sec">{creator}</section>}
        </div>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="more-heading" className="dp-more">
          <div className="dp-wrap" style={{ paddingTop: 56, paddingBottom: 72 }}>
            <div className="dp-headrow" style={{ marginBottom: 24 }}>
              <h2 id="more-heading">More digital products</h2>
              <Link href="/products" className="dp-all inline-flex items-center gap-1.5">See all <ArrowRight size={16} weight="bold" aria-hidden="true" /></Link>
            </div>
            <div className="st-grid">{more.slice(0, 3).map(b => <ProductCard key={b.id} book={b} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}

/** The editor's rich text, sanitized (lib/books/description.ts), with its lists drawn as cards or ticks. */
function SectionBody({ html }: { html: string }) {
  return descriptionBlocks(html).map((block, i) => {
    if (block.kind === 'html') return <div key={i} className="product-richtext" dangerouslySetInnerHTML={{ __html: block.html }} />;
    if (block.kind === 'list') {
      return (
        <ul key={i} className="dp-outline st-list">
          {block.items.map((item, n) => (
            <li key={n}><CheckCircle weight="fill" size={22} color="#16A34A" style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" /><span style={{ minWidth: 0 }} dangerouslySetInnerHTML={{ __html: item }} /></li>
          ))}
        </ul>
      );
    }
    return (
      <ul key={i} className="dp-outs st-cards">
        {block.cards.map(({ lead, html: text }) => (
          <li key={lead}><span className="dp-disc"><LessonIcon name={suggestLessonIcon(lead)} size={24} /></span><span className="st-lead">{lead}</span><span dangerouslySetInnerHTML={{ __html: text }} /></li>
        ))}
      </ul>
    );
  });
}
