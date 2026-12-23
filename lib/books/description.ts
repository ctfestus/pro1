import { sanitizeRichText } from '@/lib/sanitize';
import { hasRichContent } from '@/lib/plain-text';

/**
 * A product description is rich text from the editor (bold, italic, lists, headings, links). Older
 * descriptions are plain text with line breaks. Both are handled here, so every reader of the
 * column treats them the same way.
 */

const isHtml = (v: string) => /<[a-z][^>]*>/i.test(v);

const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Decode the few entities the editor and sanitizer produce, for plain-text uses. */
const decodeEntities = (v: string) =>
  v.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** The description as plain text (search previews, social cards), or '' when it has no words. */
export function descriptionText(value: string | null | undefined, max = 20000): string {
  const v = value ?? '';
  const text = isHtml(v)
    ? decodeEntities(v.replace(/<(br|\/p|\/li|\/h[1-6]|\/blockquote)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, ''))
    : v;
  return text.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Safe HTML to render. Plain text is escaped and keeps its line breaks and paragraphs. */
export function descriptionHtml(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  if (!v) return '';
  if (isHtml(v)) return hasRichContent(v) ? sanitizeRichText(v) : '';
  return v.split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`).join('');
}

/**
 * The description cut at its main headings (h1, h2), one part per heading, for a card each. Text
 * before the first heading is titled "About this product".
 */
export function descriptionSections(value: string | null | undefined): { title: string; html: string }[] {
  const parts = descriptionHtml(value).split(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i);
  const sections = [{ title: 'About this product', html: parts[0] }];
  for (let i = 1; i < parts.length; i += 2) sections.push({ title: descriptionText(parts[i]), html: parts[i + 1] ?? '' });
  return sections.filter(s => s.title && descriptionText(s.html));
}

/** A part of a section: prose as written, a list, or cards (a list whose items each open with a bold sentence). */
export type DescriptionBlock =
  | { kind: 'html'; html: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'cards'; cards: { lead: string; html: string }[] };

/**
 * A section's sanitized HTML with its bulleted lists taken out, so the page can draw them itself.
 * A section with anything around or inside a list (a nested list, a quote, a table) stays as written.
 */
export function descriptionBlocks(html: string): DescriptionBlock[] {
  if (/<(blockquote|table)\b/i.test(html) || /<li\b[^>]*>(?:(?!<\/li>)[\s\S])*<[uo]l\b/i.test(html)) return [{ kind: 'html', html }];
  return html.split(/<ul\b[^>]*>([\s\S]*?)<\/ul>/i).flatMap((part, i): DescriptionBlock[] => {
    if (!descriptionText(part)) return [];
    if (i % 2 === 0) return [{ kind: 'html', html: part }];
    const items = [...part.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m => m[1].trim()).filter(item => descriptionText(item));
    const cards = items.flatMap(item => {
      const m = item.match(/^(?:<p>\s*)?<(b|strong)>([\s\S]*?)<\/\1>([\s\S]*)$/i);
      const lead = descriptionText(m?.[2]);
      return m && /[.!?]$/.test(lead) && descriptionText(m[3]) ? [{ lead: lead.replace(/\.$/, ''), html: m[3].replace(/<\/p>\s*$/i, '').trim() }] : [];
    });
    return [cards.length === items.length ? { kind: 'cards', cards } : { kind: 'list', items }];
  });
}

/** What to store from the editor: sanitized rich text, or null when it has no words. */
export function descriptionForSave(value: string | null): string | null {
  if (!value || !hasRichContent(value)) return null;
  return isHtml(value) ? sanitizeRichText(value) : value;
}
