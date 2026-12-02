import { describe, it, expect } from 'vitest';
import {
  activePeriod, datesToStore, effectiveDates, hasRecap, learnerType, periodMonths, presetDates, recapErrors, recapStatus,
  recapWording, settingsFromRow, suggestedShow, topPercent, type Recap, type RecapSettings,
} from '@/lib/learner-recap';

const never: RecapSettings = settingsFromRow(null);

describe('the default (never saved)', () => {
  it('is on, full year, shown 1 December to 31 January', () => {
    expect(never).toEqual({ enabled: true, preset: 'year', from: null, to: null, showFrom: null, showUntil: null });
    expect(activePeriod(never, '2026-12-01')).toEqual({ preset: 'year', from: '2026-01-01', to: '2026-12-31' });
    expect(activePeriod(never, '2027-01-31')).toEqual({ preset: 'year', from: '2026-01-01', to: '2026-12-31' });
    expect(activePeriod(never, '2026-11-30')).toBeNull();
    expect(activePeriod(never, '2027-02-01')).toBeNull();
  });
  it('reads a row from before the columns existed as the default', () => {
    expect(settingsFromRow({ app_name: 'x' })).toEqual(never);
  });
});

describe('saved settings', () => {
  const firstHalf: RecapSettings = { enabled: true, preset: 'first', from: '2026-01-01', to: '2026-06-30', showFrom: '2026-07-01', showUntil: '2026-07-31' };
  it('show only between their dates', () => {
    expect(recapStatus(firstHalf, '2026-06-30')).toBe('scheduled');
    expect(activePeriod(firstHalf, '2026-07-15')).toEqual({ preset: 'first', from: '2026-01-01', to: '2026-06-30' });
    expect(recapStatus(firstHalf, '2026-08-01')).toBe('ended');
  });
  it('show nothing when switched off', () => {
    expect(recapStatus({ ...firstHalf, enabled: false }, '2026-07-15')).toBe('off');
    expect(activePeriod({ ...never, enabled: false }, '2026-12-10')).toBeNull();
  });
  it('keep their dates rather than the default', () => {
    expect(effectiveDates(firstHalf, '2026-12-10').from).toBe('2026-01-01');
  });
});

describe('presets and suggestions', () => {
  it('fill in each preset', () => {
    expect(presetDates('first', 2026)).toEqual({ preset: 'first', from: '2026-01-01', to: '2026-06-30', showFrom: '2026-07-01', showUntil: '2026-07-31' });
    expect(presetDates('second', 2026)).toMatchObject({ from: '2026-07-01', to: '2026-12-31', showFrom: '2026-12-01', showUntil: '2027-01-31' });
  });
  it('suggest the month after a custom period', () => {
    expect(suggestedShow('custom', '2026-03-31')).toEqual({ showFrom: '2026-04-01', showUntil: '2026-04-30' });
    // No spill into March for a period ending on 30 January.
    expect(suggestedShow('custom', '2026-01-30')).toEqual({ showFrom: '2026-01-31', showUntil: '2026-02-27' });
  });
});

describe('datesToStore', () => {
  const auto = presetDates('year', 2026);
  it('stores the default full year as nulls, so it keeps repeating', () => {
    expect(datesToStore(auto, '2026-12-10')).toBeNull();
    expect(datesToStore(auto, '2027-01-10')).toBeNull();
  });
  it('stores anything else as given', () => {
    expect(datesToStore({ ...auto, showFrom: '2026-12-15' }, '2026-12-10')).toMatchObject({ showFrom: '2026-12-15' });
    expect(datesToStore(presetDates('year', 2025), '2026-12-10')).toMatchObject({ from: '2025-01-01' });
    expect(datesToStore(presetDates('first', 2026), '2026-12-10')).toMatchObject({ preset: 'first' });
  });
});

describe('recapErrors', () => {
  const ok = { from: '2026-01-01', to: '2026-12-31', showFrom: '2026-12-01', showUntil: '2027-01-31' };
  it('passes good dates', () => expect(recapErrors(ok)).toEqual({}));
  it('catches a backwards period, one over 12 months, and backwards show dates', () => {
    expect(recapErrors({ ...ok, to: '2025-12-31' }).to).toBe('The period must end after it starts.');
    expect(recapErrors({ ...ok, to: '2027-01-01' }).to).toBe('The period can be 12 months at most.');
    expect(recapErrors({ ...ok, showUntil: '2026-11-01' }).showUntil).toBe('Show until must be after Show from.');
    expect(recapErrors({ ...ok, from: '2026-02-30' }).from).toBe('Choose a start date.');
  });
});

describe('recapWording', () => {
  it('keeps the year-end wording', () => {
    const w = recapWording({ preset: 'year', from: '2026-01-01', to: '2026-12-31' }, 'Ama');
    expect(w).toMatchObject({ label: 'Your 2026 in learning', heading: 'Your year in review is ready', hello: 'Ama, what a year it has been.', card: 'My 2026 in learning', short: '2026 in review', courses: 'this year' });
  });
  it('names half years and custom periods', () => {
    expect(recapWording({ preset: 'first', from: '2026-01-01', to: '2026-06-30' }, '')).toMatchObject({ label: 'Your first half of 2026', heading: 'Your half-year recap is ready', hello: 'Look how far you have come.', short: 'First half of 2026' });
    expect(recapWording({ preset: 'custom', from: '2026-01-01', to: '2026-03-31' }, 'Ama')).toMatchObject({ label: 'Your learning, Jan to Mar 2026', card: 'My learning, Jan to Mar 2026', courses: 'from Jan to Mar', when: 'from Jan to Mar 2026' });
    expect(recapWording({ preset: 'custom', from: '2026-09-01', to: '2027-02-28' }, '').short).toBe('Sep 2026 to Feb 2027');
  });
});

describe('periodMonths', () => {
  it('lists each month of the period', () => {
    expect(periodMonths('2026-01-01', '2026-06-30')).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
    expect(periodMonths('2026-11-15', '2027-01-10')).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

describe('topPercent', () => {
  it('ranks the learner among everyone with XP, and only shows the top quarter', () => {
    expect(topPercent(8450, 7, 100)).toBe(8);
    expect(topPercent(100, 30, 100)).toBeNull();
    expect(topPercent(0, 0, 100)).toBeNull();
  });
});

describe('hasRecap', () => {
  const none = { courseCount: 0, experiences: [], paths: [], certCount: 0, assignmentCount: 0 };
  it('needs something finished, earned or submitted', () => {
    expect(hasRecap(none)).toBe(false);
    expect(hasRecap({ ...none, assignmentCount: 1 })).toBe(true);
  });
});

describe('learnerType', () => {
  const ve = { title: 'Analyst', image: '', level: '', tags: [], tools: [], industry: '' };
  const path = { title: 'Data Analyst', image: '', description: '', items: 6, tools: [], tags: [] };
  const none = { courseCount: 0, experiences: [] as Recap['experiences'], paths: [] as Recap['paths'], assignmentCount: 0, certCount: 0, longestStreak: 0, liveCount: 0 };
  it('goes to the part of the period that carried most', () => {
    expect(learnerType({ ...none, courseCount: 9, certCount: 3 })).toBe('skill');
    expect(learnerType({ ...none, courseCount: 2, experiences: [ve, ve], assignmentCount: 6 })).toBe('hands');
    expect(learnerType({ ...none, courseCount: 1, certCount: 4 })).toBe('cert');
    expect(learnerType({ ...none, courseCount: 2, longestStreak: 30 })).toBe('streak');
    expect(learnerType({ ...none, courseCount: 1, liveCount: 12 })).toBe('live');
  });
  it('counts a streak only from two weeks, and gives ties to the earlier type', () => {
    expect(learnerType({ ...none, courseCount: 1, longestStreak: 13 })).toBe('skill');
    expect(learnerType({ ...none, courseCount: 3, certCount: 2 })).toBe('skill');
  });
  it('counts only the certificates beyond those its courses, experiences and paths issued', () => {
    expect(learnerType({ ...none, courseCount: 6, paths: [path], certCount: 7 })).toBe('skill');
    expect(learnerType({ ...none, courseCount: 2, certCount: 5 })).toBe('cert');
  });
});
