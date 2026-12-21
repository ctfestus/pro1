'use client';

import { useState } from 'react';
import { MenuSelect } from '@/components/MenuSelect';
import { isIndividualCohort } from '@/lib/cohort-kind';
import type { ThemeColors } from '@/lib/theme';
import { postPayments } from '../subscriptions/api';
import { BUTTON, Modal } from '../subscriptions/Modal';

/**
 * Where learners who miss a payment go, how long each bootcamp waits before moving them, and where
 * bootcamp learners go once their bootcamp and its post-bootcamp access have ended.
 */
export function SettingsModal({ cohorts, outstandingCohortId, alumniCohortId, alumniDiscount, gracePeriods, onClose, onSaved, C }: {
  cohorts: any[];
  outstandingCohortId: string;
  alumniCohortId: string;
  /** Percent off an alumnus's first subscription payment, as text; empty is no offer. */
  alumniDiscount: string;
  gracePeriods: Record<string, number | null>;
  onClose: () => void;
  onSaved: () => void;
  C: ThemeColors;
}) {
  const bootcamps = cohorts.filter((c) => c.cohort_kind === 'bootcamp');
  const [outstanding, setOutstanding] = useState(outstandingCohortId);
  const [alumni, setAlumni] = useState(alumniCohortId);
  const [discount, setDiscount] = useState(alumniDiscount);
  const [days, setDays] = useState<Record<string, string>>(() =>
    Object.fromEntries(bootcamps.map((c) => [c.id, gracePeriods[c.id] == null ? '' : String(gracePeriods[c.id])])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    try {
      if (outstanding !== outstandingCohortId || alumni !== alumniCohortId || discount.trim() !== alumniDiscount) {
        await postPayments({
          action: 'save-payment-config', outstandingCohortId: outstanding || null, alumniCohortId: alumni || null,
          alumniDiscountPercent: discount.trim() || null,
        }, 'Failed to save the payment settings');
      }
      for (const c of bootcamps) {
        const before = gracePeriods[c.id] == null ? '' : String(gracePeriods[c.id]);
        if (days[c.id] !== before) {
          await postPayments({ action: 'save-grace-period', cohortId: c.id, gracePeriodDays: days[c.id] }, `Failed to save the grace period for ${c.name}`);
        }
      }
      onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Payment settings" eyebrow="Missed payments and finished bootcamps" onClose={onClose} C={C} error={error}>
      <div className="grid gap-5">
        <div>
          <span className="block text-xs font-semibold mb-2" style={{ color: C.muted }}>Outstanding cohort</span>
          <MenuSelect
            field
            label="Outstanding cohort"
            placeholder="Choose the outstanding cohort"
            value={outstanding}
            options={cohorts.filter((c) => !isIndividualCohort(c.cohort_kind) && c.id !== alumni).map((c) => ({ value: c.id as string, label: c.name as string }))}
            onChange={setOutstanding}
            C={C}
          />
          <p className="text-xs mt-2" style={{ color: C.muted }}>Learners moved here lose course access until they pay.</p>
        </div>
        <div>
          <span className="block text-xs font-semibold mb-2" style={{ color: C.muted }}>Alumni cohort</span>
          <MenuSelect
            field
            label="Alumni cohort"
            placeholder="Choose the alumni cohort"
            value={alumni}
            options={bootcamps.filter((c) => c.id !== outstanding).map((c) => ({ value: c.id as string, label: c.name as string }))}
            onChange={setAlumni}
            C={C}
          />
          <p className="text-xs mt-2" style={{ color: C.muted }}>
            Learners move here when their bootcamp and post-bootcamp access end, 14 days after a notice email. Give this cohort no courses. Learners here can buy a subscription plan.
          </p>
        </div>
        <div>
          <span className="block text-xs font-semibold mb-2" style={{ color: C.muted }}>Alumni discount</span>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={99}
              step="any"
              inputMode="decimal"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="None"
              aria-label="Alumni discount percent"
              className="field-focus w-24 h-10 rounded-[10px] px-3 text-sm outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              style={{ background: C.card, color: C.text, border: `1px solid ${C.inputBorder}` }}
            />
            <span className="text-xs" style={{ color: C.muted }}>% off</span>
          </div>
          <p className="text-xs mt-2" style={{ color: C.muted }}>
            Taken off the first subscription payment an alumnus makes, on every plan, for 30 days after they move to the alumni cohort. Where a plan has its own offer, the learner gets the better of the two. Leave empty for no discount.
          </p>
        </div>
        <div>
          <span className="block text-xs font-semibold mb-2" style={{ color: C.muted }}>Grace period after a missed installment</span>
          {bootcamps.length === 0 ? (
            <p className="text-sm" style={{ color: C.muted }}>No bootcamp cohorts yet.</p>
          ) : (
            <div className="rounded-xl overflow-hidden" style={{ background: C.page }}>
              {bootcamps.map((c, i) => (
                <label key={c.id} className="flex items-center gap-3 px-4 py-3" style={i ? { borderTop: `1px solid ${C.divider}` } : undefined}>
                  <span className="min-w-0 flex-1 text-sm font-semibold" style={{ color: C.text }}>{c.name}</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={days[c.id] ?? ''}
                    onChange={(e) => setDays((v) => ({ ...v, [c.id]: e.target.value }))}
                    placeholder="None"
                    aria-label={`Grace days for ${c.name}`}
                    className="field-focus w-20 h-10 rounded-[10px] px-3 text-sm outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    style={{ background: C.card, color: C.text, border: `1px solid ${C.inputBorder}` }}
                  />
                  <span className="text-xs" style={{ color: C.muted }}>days</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
        <button type="button" onClick={onClose} className={BUTTON} style={{ background: C.pill, color: C.text }}>Cancel</button>
        <button type="button" onClick={save} disabled={saving} className={BUTTON} style={{ background: C.cta, color: C.ctaText }}>{saving ? 'Saving...' : 'Save settings'}</button>
      </div>
    </Modal>
  );
}
