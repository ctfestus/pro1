// Free promotions: open access sits on top of cohorts and plans (migration 265) and ends by date.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { endFreePromotions, resolveFreeUntil } from '@/lib/free-promotions';

afterEach(() => vi.useRealTimers());

describe('resolveFreeUntil', () => {
  const today = () => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-06T10:00:00Z')); };

  it('keeps no date once the switch is off', () => {
    expect(resolveFreeUntil(false, '2027-02-01', '2027-02-01')).toEqual({ ok: true, value: null });
  });

  it('keeps the stored date when none is sent, and removes it only when cleared', () => {
    expect(resolveFreeUntil(true, undefined, '2027-02-01')).toEqual({ ok: true, value: '2027-02-01' });
    expect(resolveFreeUntil(true, null, '2027-02-01')).toEqual({ ok: true, value: null });
    expect(resolveFreeUntil(true, '', '2027-02-01')).toEqual({ ok: true, value: null });
  });

  it('takes a real day from today on', () => {
    today();
    expect(resolveFreeUntil(true, '2027-01-06')).toEqual({ ok: true, value: '2027-01-06' });
  });

  it('refuses anything else rather than making the promotion open-ended', () => {
    today();
    for (const bad of ['5 Jan 2027', '2027-02-30', '2027-1-5', 20270105, '2027-01-05']) {
      expect(resolveFreeUntil(true, bad).ok).toBe(false);
    }
  });
});

describe('endFreePromotions', () => {
  function fakeDb(failing: string[] = []) {
    const calls: Array<{ table: string; payload: unknown; before: string }> = [];
    const db: any = {
      from: (table: string) => ({
        update: (payload: unknown) => ({
          lt: (column: string, before: string) => {
            expect(column).toBe('free_until');
            calls.push({ table, payload, before });
            return {
              select: async () => failing.includes(table)
                ? { data: null, error: { message: 'down' } }
                : { data: table === 'courses' ? [{ id: 'c1' }] : [{ id: 'x' }], error: null },
            };
          },
        }),
      }),
    };
    return { db, calls };
  }

  it('turns open access off on every content type whose last free day has passed, and nothing else', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-06T00:30:00Z'));
    const { db, calls } = fakeDb();
    const result = await endFreePromotions(db);

    expect(result).toEqual({ ended: 4, failures: [] });
    expect(calls.map(c => c.table)).toEqual(['courses', 'virtual_experiences', 'learning_paths', 'certifications']);
    // Only the flag and the date change: cohorts and plans are untouched, so access falls back to them.
    for (const call of calls) {
      expect(call.payload).toEqual({ available_to_everyone: false, free_until: null });
      // Free until 5 January means free through that day; it ends on the 6th.
      expect(call.before).toBe('2027-01-06');
    }
  });

  it('still ends the others when a query throws', async () => {
    const tables: string[] = [];
    const db: any = {
      from: (table: string) => ({
        update: () => ({
          lt: () => ({
            select: async () => {
              tables.push(table);
              if (table === 'virtual_experiences') throw new Error('socket closed');
              return { data: [], error: null };
            },
          }),
        }),
      }),
    };
    const result = await endFreePromotions(db);
    expect(tables).toEqual(['courses', 'virtual_experiences', 'learning_paths', 'certifications']);
    expect(result.failures).toEqual(['virtual_experiences: socket closed']);
  });

  it('still ends the others when one table fails, and reports the failure', async () => {
    const { db, calls } = fakeDb(['courses']);
    const result = await endFreePromotions(db);
    expect(calls).toHaveLength(4);
    expect(result.ended).toBe(3);
    expect(result.failures).toEqual(['courses: down']);
  });
});
