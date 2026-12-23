/**
 * Which items a learner can open only because of a free promotion (migration 265), and until when.
 *
 * The same rules as hasPublishedStudentContentAccess: an item is open directly, or through a
 * published learning path that holds it. Anything their cohort also opens (a bootcamp intake, or
 * a plan's own cohort) is theirs whatever happens to the promotion, so it is left out.
 */
export type FreeRow = {
  id: string;
  cohort_ids: string[] | null;
  available_to_everyone: boolean | null;
  free_until: string | null;
};
export type FreePathRow = FreeRow & { item_ids: string[] | null };

/** Item id to its last free day ("2026-12-31"), or null when the free access has no end date. */
export type FreeAccess = Record<string, string | null>;

export function freeOnlyAccess(paths: FreePathRow[], items: FreeRow[], cohortId: string | null): FreeAccess {
  const inCohort = (row: FreeRow) => !!cohortId && (row.cohort_ids ?? []).includes(cohortId);
  const pathsOf = new Map<string, FreePathRow[]>();
  for (const path of paths) {
    for (const id of path.item_ids ?? []) pathsOf.set(id, [...(pathsOf.get(id) ?? []), path]);
  }

  const free: FreeAccess = {};
  for (const row of [...paths, ...items]) {
    // The item itself and every path it is in: any one of them can open it.
    const routes: FreeRow[] = [row, ...(pathsOf.get(row.id) ?? [])];
    if (routes.some(inCohort)) continue;
    const open = routes.filter(route => route.available_to_everyone === true);
    if (!open.length) continue;
    // Open in more than one way, it stays open until the last of them ends.
    free[row.id] = open.some(route => !route.free_until)
      ? null
      : open.map(route => route.free_until as string).sort().at(-1)!;
  }
  return free;
}
