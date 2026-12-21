/**
 * What each plan opens, and how the pricing page words it.
 *
 * Built from the content itself rather than from counts, so "Every course" is only said when a
 * plan really opens every course on offer, and a smaller plan names what it holds.
 */
import { CONTENT_KINDS, type PricingPlan } from '@/lib/pricing-contract';
import type { PurchasableContentTable } from '@/lib/subscription-plan-access';

export interface PlanContent {
  /** Plan id to the ids it opens: attached, inside one of its learning paths, or free to everyone. */
  opens: Record<string, string[]>;
  /** Every publicly offered id, by kind. */
  offered: Record<PurchasableContentTable, string[]>;
  /** Ids an account with no plan can already open. */
  free: string[];
}

/** What the page calls the ids above. */
export interface ContentNames {
  titles: Map<string, string>;
  /** Learning path id to its main tool and the items inside it. */
  paths: Map<string, { tool?: string; items: string[] }>;
}

/** 'unknown' is a kind the plan holds when the contents could not be read. */
export type KindLevel = 'all' | 'some' | 'none' | 'unknown';

const EVERY: Record<PurchasableContentTable, string> = {
  courses: 'Every course',
  learning_paths: 'Every learning path',
  virtual_experiences: 'Every virtual experience',
  certifications: 'Every professional certification',
};

export const KIND_LABEL: Record<PurchasableContentTable, string> = {
  courses: 'Courses',
  learning_paths: 'Learning paths',
  virtual_experiences: 'Virtual experiences',
  certifications: 'Professional certifications',
};

const EVERY_IN_TABLE: Record<PurchasableContentTable, string> = {
  courses: 'Every course',
  learning_paths: 'Every guided path',
  virtual_experiences: 'Every workplace project',
  certifications: 'Every certification',
};

export function kindLevel(plan: PricingPlan, kind: PurchasableContentTable, content: PlanContent | null): KindLevel {
  if (!content) return plan.coverage[kind] > 0 ? 'unknown' : 'none';
  const opens = new Set(content.opens[plan.id] ?? []);
  const free = new Set(content.free);
  const paid = content.offered[kind].filter(id => !free.has(id));
  const opened = paid.filter(id => opens.has(id)).length;
  if (!opened) return 'none';
  return opened === paid.length ? 'all' : 'some';
}

/** The largest other plan whose contents this one holds in full, for "Everything in X". */
export function planBelow(plan: PricingPlan, plans: PricingPlan[], content: PlanContent | null): PricingPlan | null {
  if (!content) return null;
  const opens = new Set(content.opens[plan.id] ?? []);
  const size = (id: string) => (content.opens[id] ?? []).length;
  return plans
    .filter(other => other.id !== plan.id && size(other.id) < opens.size
      && (content.opens[other.id] ?? []).every(id => opens.has(id)))
    .sort((a, b) => size(b.id) - size(a.id))[0] ?? null;
}

const selected = (kind: PurchasableContentTable) => `Selected ${KIND_LABEL[kind].toLowerCase()}`;

/** "A, B and C". */
export const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

/** Past these many, names stop being readable in a card or a table cell. */
const MAX_TITLES = 3;
const MAX_TOOLS = 4;

function titlesOf(ids: string[], names: ContentNames): string[] | null {
  const titles = ids.map(id => names.titles.get(id)).filter((title): title is string => !!title);
  return titles.length === ids.length && titles.length > 0 && titles.length <= MAX_TITLES ? titles : null;
}

/** "Excel, SQL and Power BI" for a few paths, when no other path on offer shares one of those tools. */
function toolsOf(ids: string[], content: PlanContent, names: ContentNames): string | null {
  const all = content.offered.learning_paths.map(id => names.paths.get(id)?.tool);
  const tools = ids.map(id => names.paths.get(id)?.tool);
  const clear = tools.every(tool => tool && all.filter(other => other === tool).length === 1);
  return clear && tools.length > 0 && tools.length <= MAX_TOOLS ? listed(tools as string[]) : null;
}

const allInPaths = (courses: string[], paths: string[], names: ContentNames) => {
  const inside = new Set(paths.flatMap(id => names.paths.get(id)?.items ?? []));
  return courses.every(id => inside.has(id));
};

/** The ticked lines on a plan's card. */
export function planFeatures(
  plan: PricingPlan, plans: PricingPlan[], content: PlanContent | null, names: ContentNames,
): string[] {
  if (!content) {
    return [...CONTENT_KINDS.filter(kind => plan.coverage[kind] > 0).map(kind => KIND_LABEL[kind]), 'Verifiable certificates'];
  }
  const below = planBelow(plan, plans, content);
  const already = new Set([...content.free, ...(below ? content.opens[below.id] : [])]);
  const opens = new Set(content.opens[plan.id] ?? []);
  const added = (kind: PurchasableContentTable) => content.offered[kind].filter(id => opens.has(id) && !already.has(id));
  const paths = added('learning_paths');
  const lines = below ? [`Everything in ${below.name}`] : [];
  for (const kind of CONTENT_KINDS) {
    const ids = added(kind);
    if (!ids.length) continue;
    if (kindLevel(plan, kind, content) === 'all') { lines.push(EVERY[kind]); continue; }
    if (kind === 'learning_paths') {
      const tools = toolsOf(ids, content, names);
      lines.push(...(tools ? [`${tools} ${ids.length > 1 ? 'paths' : 'path'}`] : titlesOf(ids, names) ?? [selected(kind)]));
      if (!below && allInPaths(added('courses'), paths, names)) lines.push(paths.length > 1 ? 'The courses in those paths' : 'The courses in that path');
    } else if (kind !== 'courses' || !allInPaths(ids, paths, names)) {
      // Courses that only come inside the paths are named after the paths, not here.
      lines.push(selected(kind));
    }
  }
  if (!below) lines.push('Verifiable certificates');
  return lines;
}

/** What a plan's cell says in the comparison table, or null when the kind is not included. */
export function planCell(
  plan: PricingPlan, kind: PurchasableContentTable, content: PlanContent | null, names: ContentNames,
): string | null {
  const level = kindLevel(plan, kind, content);
  if (level === 'unknown') return 'Included';
  if (!content) return null;
  if (level === 'none') return freeCell(kind, content, names);
  if (level === 'all') return EVERY_IN_TABLE[kind];
  const free = new Set(content.free);
  const opened = (of: PurchasableContentTable) => content.offered[of].filter(id => content.opens[plan.id].includes(id));
  if (kind === 'learning_paths') return toolsOf(opened(kind), content, names) ?? titlesOf(opened(kind), names)?.join(', ') ?? selected(kind);
  if (kind === 'courses' && allInPaths(opened(kind).filter(id => !free.has(id)), opened('learning_paths'), names)) {
    return 'Every course in its learning paths';
  }
  return selected(kind);
}

/** What the free tier's cell says, or null when it opens nothing of the kind. */
export function freeCell(kind: PurchasableContentTable, content: PlanContent, names: ContentNames): string | null {
  const free = new Set(content.free);
  const ids = content.offered[kind].filter(id => free.has(id));
  if (!ids.length) return null;
  return titlesOf(ids, names)?.join(', ') ?? `Selected free ${KIND_LABEL[kind].toLowerCase()}`;
}
