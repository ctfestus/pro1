/**
 * A certification's required preparation, as the landing page's catalogue cards: cover, category,
 * title, tags, level and tools, plus what the hover preview needs.
 *
 * Built on the server because the card details (tags, level, tools) are not in the public views:
 * the landing page reads them with the service role too. Only published items are returned, in
 * the instructor's order, so an item taken down simply drops out.
 */
import type { adminClient } from '@/lib/admin-client';
import { normalizeCoverVideo, type CertificationPrepItem, type CoverVideo } from '@/lib/course-schema';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { cleanList, previewFacts } from '@/lib/catalogue-preview-facts';

export type PrepCard = {
  id: string;
  type: 'course' | 'path';
  title: string;
  description: string;
  imageUrl: string;
  /** Where the card opens: the course or path page. */
  href: string;
  category?: string;
  tags: string[];
  level?: string;
  tools: string[];
  coverVideo?: CoverVideo | null;
  partnerName?: string;
  partnerLogoUrl?: string;
};

export async function certificationPrepCards(db: ReturnType<typeof adminClient>, items: CertificationPrepItem[]): Promise<PrepCard[]> {
  const courseIds = items.filter(p => p.type === 'course').map(p => p.id);
  const pathIds = items.filter(p => p.type === 'path').map(p => p.id);
  if (!courseIds.length && !pathIds.length) return [];
  const none = Promise.resolve({ data: [] as any[], error: null });
  const [courses, paths, partners] = await Promise.all([
    courseIds.length ? db.from('courses').select('id,title,description,cover_image,cover_video,slug,category,difficulty,tags,tools').in('id', courseIds).eq('status', 'published') : none,
    pathIds.length ? db.from('learning_paths').select('id,title,description,cover_image,cover_video,skills,tools').in('id', pathIds).eq('status', 'published') : none,
    // A partner's name and logo are on the public view, not on the course.
    courseIds.length ? db.from('published_courses').select('id,partner_name,partner_logo_url').in('id', courseIds) : none,
  ]);
  for (const r of [courses, paths, partners]) if (r.error) console.warn('[certification] required preparation unavailable:', r.error.message);

  const partnerOf = new Map((partners.data ?? []).map(r => [r.id, r]));

  const cards = new Map<string, PrepCard>();
  for (const r of courses.data ?? []) {
    cards.set(`course:${r.id}`, {
      id: r.id, type: 'course', title: r.title, description: r.description ?? '', imageUrl: resolveCoverUrl(r.cover_image),
      href: `/${encodeURIComponent(r.slug || r.id)}?catalogueType=course`,
      category: r.category || undefined, tags: cleanList(r.tags), level: previewFacts({ difficulty: r.difficulty }).level, tools: cleanList(r.tools),
      coverVideo: normalizeCoverVideo(r.cover_video), partnerName: partnerOf.get(r.id)?.partner_name ?? undefined, partnerLogoUrl: partnerOf.get(r.id)?.partner_logo_url ?? undefined,
    });
  }
  // As on the landing page: a path's skills are its tags, and it has no level or category.
  for (const r of paths.data ?? []) {
    cards.set(`path:${r.id}`, {
      id: r.id, type: 'path', title: r.title, description: r.description ?? '', imageUrl: resolveCoverUrl(r.cover_image),
      href: `/${encodeURIComponent(r.id)}?catalogueType=learning_path`,
      tags: cleanList(r.skills), tools: cleanList(r.tools), coverVideo: normalizeCoverVideo(r.cover_video),
    });
  }
  return items.map(p => cards.get(`${p.type}:${p.id}`)).filter((c): c is PrepCard => !!c);
}
