/**
 * Which catalogue items a learner sees in Explore, and in which rows.
 *
 * Pure, and kept out of the component so the rule can be tested: the harness here is node-env
 * and never renders, and this is the part where a mistake quietly hides content from people.
 *
 * There is no unlocked-first ordering. Explore shows a few cards per row before "show more", and
 * sorting locked items last meant a learner with eight free courses saw no paid ones at all --
 * not further down, clipped out of the row. The sort did nothing for a subscriber, who has
 * everything unlocked already, and hid the catalogue from everyone else. The access filter is
 * the deliberate version of the same intent, and a learner can see it and turn it off.
 */

export type ExploreAccess = 'all' | 'free' | 'paid';

export interface ExploreItem {
  type: string;
  locked: boolean;
}

/** What the topic buttons read: an item's own category, and those of a learning path's contents. */
type TopicItem = { category: string | null; pathItems?: { category: string | null }[] };

/** The topics on offer, in the order the items come. A path adds none of its own. */
export function exploreTopics(items: readonly TopicItem[]): string[] {
  return [...new Set(items.map(i => i.category).filter((c): c is string => !!c))];
}

/** A path matches a topic that one of its items is about, as a path has no category itself. */
export function matchesTopic(item: TopicItem, topic: string): boolean {
  return !topic || item.category === topic || !!item.pathItems?.some(i => i.category === topic);
}

export function matchesAccess(item: ExploreItem, access: ExploreAccess): boolean {
  if (access === 'all') return true;
  return access === 'free' ? !item.locked : item.locked;
}

/**
 * Groups into rows, one per type, in the order given. A type with nothing left after filtering
 * is dropped rather than shown as an empty row.
 */
export function groupCatalogue<T extends ExploreItem>(
  items: readonly T[],
  order: readonly string[],
  filter: string,
  access: ExploreAccess,
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const type of order) {
    if (filter !== 'all' && filter !== type) continue;
    const list = items.filter(item => item.type === type && matchesAccess(item, access));
    if (list.length) out.set(type, list);
  }
  return out;
}
