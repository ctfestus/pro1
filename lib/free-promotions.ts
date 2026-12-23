/**
 * Free promotions: "Available to everyone" with an optional last day.
 *
 * The switch sits on top of an item's cohorts and plans (migration 265), so turning it off is all
 * that ending a promotion takes: everyone who had access through a cohort or a plan before it
 * started still has it, and nobody is emailed. free_until is the last free day, inclusive, in UTC,
 * so an item free until 5 January ends on the first run of 6 January.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export const PROMOTABLE_TABLES = ['courses', 'virtual_experiences', 'learning_paths', 'certifications'] as const;
export type PromotableTable = typeof PROMOTABLE_TABLES[number];

const todayUtc = () => new Date().toISOString().slice(0, 10);

/**
 * Turns off every promotion whose last day has passed. Called from the hourly
 * subscription-expiry-sweep. Each table is tried even when another fails, so one bad table
 * cannot keep the others free; the failures are reported together.
 */
export async function endFreePromotions(db: SupabaseClient): Promise<{ ended: number; failures: string[] }> {
  const today = todayUtc();
  let ended = 0;
  const failures: string[] = [];
  for (const table of PROMOTABLE_TABLES) {
    try {
      const { data, error } = await db.from(table)
        .update({ available_to_everyone: false, free_until: null })
        .lt('free_until', today)
        .select('id');
      if (error) failures.push(`${table}: ${error.message}`);
      else ended += data?.length ?? 0;
    } catch (err: any) {
      failures.push(`${table}: ${err?.message ?? String(err)}`);
    }
  }
  return { ended, failures };
}

export type FreeUntilResult = { ok: true; value: string | null } | { ok: false; error: string };

/**
 * The free_until to store for a save, the same for all four content types:
 * - the switch off: no date;
 * - the date left out of the request (undefined): the stored date is kept;
 * - null or empty: the end date is removed;
 * - a real day, today or later (UTC): that day;
 * - anything else, or a day already past: refused, never turned into an open-ended promotion.
 */
export function resolveFreeUntil(availableToEveryone: boolean, sent: unknown, stored?: string | null): FreeUntilResult {
  if (!availableToEveryone) return { ok: true, value: null };
  if (sent === undefined) return { ok: true, value: stored ?? null };
  if (sent === null || sent === '') return { ok: true, value: null };
  const isDay = typeof sent === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(sent)
    && !Number.isNaN(Date.parse(`${sent}T00:00:00Z`))
    && new Date(`${sent}T00:00:00Z`).toISOString().slice(0, 10) === sent;
  if (!isDay) return { ok: false, error: 'Free until must be a date such as 2027-01-05.' };
  if (sent < todayUtc()) {
    return { ok: false, error: 'The Free until date has passed. Choose today or a later day, or clear it.' };
  }
  return { ok: true, value: sent };
}

export type Promotion = { free: boolean; until: string | null };

/**
 * The promotion fields an editor sends on save. A new item always gets them. An existing one gets
 * them only when the editor's switch or date differs from what it loaded (or last saved), so
 * saving a title or a lesson in an editor opened before a change on the Free access tab keeps
 * that change; the save routes keep the stored values when the fields are left out.
 */
export function promotionToSend(now: Promotion, loaded: Promotion | null): { available_to_everyone?: boolean; free_until?: string | null } {
  const until = now.free ? now.until || null : null;
  if (loaded && now.free === loaded.free && until === (loaded.free ? loaded.until || null : null)) return {};
  return { available_to_everyone: now.free, free_until: until };
}
