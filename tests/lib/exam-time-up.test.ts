// An exam page that had been told a newer answer was saved elsewhere kept its timer running, and at
// zero submitted its own old answers over the newer ones. These pin when a page may submit by itself.
import { describe, expect, it, vi } from 'vitest';
import { submitAtTimeUp } from '@/lib/exam-time-up';

describe('submitAtTimeUp', () => {
  it('submits nothing from a page already told it is out of date', async () => {
    const save = vi.fn(), submit = vi.fn();
    await submitAtTimeUp({ save, isOutdated: () => true, submit });
    expect(save).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it('waits for a save on its way, and submits nothing when it comes back out of date', async () => {
    let outdated = false, reply = () => {};
    const submit = vi.fn();
    const done = submitAtTimeUp({
      save: () => new Promise<void>(resolve => { reply = () => { outdated = true; resolve(); }; }),
      isOutdated: () => outdated, submit,
    });
    await Promise.resolve();
    expect(submit).not.toHaveBeenCalled();
    reply();
    await done;
    expect(submit).not.toHaveBeenCalled();
  });

  it('submits once the save is done, or has only failed', async () => {
    for (const save of [async () => true, async () => { throw new Error('save refused'); }]) {
      const submit = vi.fn();
      await submitAtTimeUp({ save, isOutdated: () => false, submit });
      expect(submit).toHaveBeenCalledTimes(1);
    }
  });
});
