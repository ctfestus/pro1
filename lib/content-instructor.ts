import 'server-only';
import { unstable_cache } from 'next/cache';
import { adminClient } from '@/lib/admin-client';
import { loadInstructor, type StoreInstructor } from '@/lib/books/store';

/**
 * Who teaches a course or learning path, for its public page: the creator's own profile from
 * Settings, the same one events show under "Hosted by" and products under their author.
 *
 * Only for a published item that is publicly offered (publicly_offered_content, the gate the
 * landing page uses). The page tells a visitor nothing about a cohort-only link, and its HTML
 * must not either: a name in the payload would confirm the item exists.
 */
const SOURCE = {
  course: { table: 'courses', owner: 'user_id', bySlug: true },
  learning_path: { table: 'learning_paths', owner: 'instructor_id', bySlug: false },
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Thrown instead of returning null, so unstable_cache never stores a miss: an item that becomes
// public must show its instructor on the next visit, not after the cache expires.
const NOT_PUBLIC = Symbol('not public');

/**
 * Cached across visitors on the landing catalogue's timer and tag; only hits are cached. Query
 * errors on the item and offer checks throw, so they are not cached either. loadInstructor
 * swallows its own errors (the books store relies on that), so a failed profile read can still
 * hide the card until the entry refreshes.
 */
const findContentInstructor = unstable_cache(
  async (ref: string, type: 'course' | 'learning_path'): Promise<StoreInstructor | null> => {
    const source = SOURCE[type];
    const byId = UUID.test(ref);
    const db = adminClient();
    const { data: row, error } = await db.from(source.table)
      .select(`id, ${source.owner}`)
      .eq('status', 'published')
      .eq(byId ? 'id' : 'slug', ref)
      .maybeSingle();
    if (error) throw error;
    if (!row) throw NOT_PUBLIC;
    const { data: offered, error: offeredError } = await db.from('publicly_offered_content')
      .select('content_id')
      .eq('content_table', source.table)
      .eq('content_id', (row as any).id)
      .maybeSingle();
    if (offeredError) throw offeredError;
    if (!offered) throw NOT_PUBLIC;
    return await loadInstructor(db, (row as any)[source.owner]);
  },
  ['share-page-instructor'],
  { revalidate: 60, tags: ['landing-programmes'] },
);

/** A failure only hides the card; it never takes the page down. */
export async function loadContentInstructor(ref: string, type: string | null): Promise<StoreInstructor | null> {
  if (type !== 'course' && type !== 'learning_path') return null;
  if (!UUID.test(ref) && !SOURCE[type].bySlug) return null;
  try {
    return await findContentInstructor(ref, type);
  } catch (e: any) {
    if (e !== NOT_PUBLIC) console.error('[content-instructor] lookup failed', e?.message ?? e);
    return null;
  }
}
