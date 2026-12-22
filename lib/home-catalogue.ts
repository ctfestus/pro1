/** Which of the catalogue's items the home page shows. */
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { normalizeToolName } from '@/lib/tool-icons';

const LEVEL_ORDER = ['Beginner', 'Intermediate', 'Advanced'];
const levelRank = (item: ProgrammeItem) => {
  const rank = LEVEL_ORDER.indexOf(item.level ?? '');
  return rank < 0 ? LEVEL_ORDER.length : rank;
};

/** One item from each category in turn, the easiest first, until there are `count`. */
export function firstOfEach(items: ProgrammeItem[], count: number): ProgrammeItem[] {
  const groups = new Map<string, ProgrammeItem[]>();
  for (const item of [...items].sort((a, b) => levelRank(a) - levelRank(b))) {
    const key = item.category || '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const picked: ProgrammeItem[] = [];
  for (let round = 0; picked.length < Math.min(count, items.length); round++) {
    for (const group of groups.values()) if (group[round] && picked.length < count) picked.push(group[round]);
  }
  return picked;
}

/** A tool typed all in lower case reads as a name: "sql" as SQL, "claude" as Claude. */
export const toolLabel = (tool: string) =>
  tool !== tool.toLowerCase() ? tool : tool.length <= 3 ? tool.toUpperCase() : tool.replace(/(^|\s)\S/g, letter => letter.toUpperCase());

/** The five tools used by the most items, leaving out any without a logo. */
export function topTools(items: ProgrammeItem[], hasIcon: (tool: string) => boolean): string[] {
  const uses = new Map<string, { label: string; count: number }>();
  for (const tool of items.flatMap(item => item.tools ?? [])) {
    if (!hasIcon(tool)) continue;
    const key = normalizeToolName(tool);
    uses.set(key, { label: uses.get(key)?.label ?? toolLabel(tool), count: (uses.get(key)?.count ?? 0) + 1 });
  }
  return [...uses.values()].sort((a, b) => b.count - a.count).slice(0, 5).map(use => use.label);
}
