'use client';

/**
 * Which subscription plans include this piece of content, shown in the editor that made it.
 *
 * Access used to be split across two screens: the cohort picker here, and the plan's content
 * list in the Subscriptions section. Nobody writing a course opens a finance screen, so content
 * got a cohort, no plan, and quietly never appeared anywhere the public could find it.
 *
 * Changes apply as they are made rather than on the parent's save. Each editor saves differently
 * and some create the row only at the end, and threading an ordering through all of them would
 * put the same bug in seven places. The picker asks for an id and stays disabled, with the
 * reason, until there is one.
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Loader2, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useC } from '@/lib/theme';
import { applyPlanContentChange } from '@/lib/plan-content-request';
import {
  planAttachmentDiff,
  planPickerState,
  plansThatWillNotify,
  type PlanContentTable,
} from '@/lib/plan-attachments';

interface Plan { id: string; name: string; status?: string | null; archived_at?: string | null }

export interface PlanAccessPickerProps {
  contentTable: PlanContentTable;
  /** Absent until the item has been saved once. */
  contentId?: string | null;
}

export function PlanAccessPicker({ contentTable, contentId }: PlanAccessPickerProps) {
  const C = useC();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [attached, setAttached] = useState<string[]>([]);
  const [notified, setNotified] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  /** The change landed but the email did not. Said plainly, and not as a failure. */
  const [warning, setWarning] = useState('');
  /** A ticked plan waiting on a yes, because adding it would email the plan's learners. */
  const [confirming, setConfirming] = useState<Plan | null>(null);
  /** The saved row's status, which is what the API will judge the request against. */
  const [savedStatus, setSavedStatus] = useState<string | null>(null);

  const gate = planPickerState({ contentTable, contentId, status: savedStatus });

  const load = useCallback(async () => {
    if (!contentId) { setLoading(false); return; }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers = { Authorization: `Bearer ${session?.access_token}` };
      const [planRes, mineRes] = await Promise.all([
        // Archived plans are asked for so an existing attachment to one is still visible.
        // They are not offered below -- see the filter on render.
        fetch('/api/payments?action=subscription-plans&includeArchived=true', { headers }),
        fetch(
          `/api/payments?action=content-plans&contentTable=${encodeURIComponent(contentTable)}`
          + `&contentId=${encodeURIComponent(contentId)}`,
          { headers },
        ),
      ]);
      const planBody = await planRes.json().catch(() => ({}));
      const mineBody = await mineRes.json().catch(() => ({}));
      if (!planRes.ok) throw new Error(planBody.error || 'Could not load plans.');
      if (!mineRes.ok) throw new Error(mineBody.error || 'Could not load plans for this content.');
      setPlans(planBody.plans ?? []);
      setAttached(mineBody.planIds ?? []);
      setNotified(mineBody.notifiedPlanIds ?? []);
      setSavedStatus(mineBody.contentStatus ?? null);
    } catch (e: any) {
      setError(e?.message || 'Could not load plans.');
    } finally {
      setLoading(false);
    }
  }, [contentTable, contentId]);

  useEffect(() => { void load(); }, [load]);

  /** Whether adding this plan would email its learners. */
  const willNotify = (plan: Plan) =>
    plansThatWillNotify(
      planAttachmentDiff(attached, [...attached, plan.id]),
      plans.map(row => ({
        ...row,
        notifiedContentIds: notified.includes(row.id) ? [String(contentId)] : [],
      })),
      String(contentId),
    ).includes(plan.id);

  const apply = async (plan: Plan, add: boolean) => {
    setBusyId(plan.id); setError(''); setWarning(''); setConfirming(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const outcome = await applyPlanContentChange(
        { planId: plan.id, contentTable, contentId: String(contentId), add },
        { token: session?.access_token },
      );

      if (outcome.kind === 'applied') {
        if (outcome.notificationWarning) setWarning(outcome.notificationWarning);
      } else {
        setError(outcome.error);
      }
    } catch (e: any) {
      setError(e?.message || 'Could not update the plan.');
    } finally {
      // Always. Whatever did or did not commit, the checkboxes should show what is stored rather
      // than what was clicked.
      await load().catch(() => {});
      setBusyId('');
    }
  };

  const toggle = (plan: Plan) => {
    const adding = !attached.includes(plan.id);
    if (!adding) return apply(plan, false);

    // Emailing a plan's learners is a consequence somebody would want to know about first.
    if (willNotify(plan)) {
      setConfirming(plan);
      return;
    }
    return apply(plan, true);
  };

  // An archived plan is finished with, so it is not offered -- but one that still holds this
  // content is shown, ticked, because hiding an attachment is how content ends up somewhere
  // nobody can see and nobody remembers putting it.
  const offerable = plans.filter(plan => !plan.archived_at || attached.includes(plan.id));

  return (
    <div>
      <p className="text-xs font-bold mb-1" style={{ color: C.muted }}>Subscription plans</p>
      <p className="text-xs mb-3" style={{ color: C.faint }}>
        Cohorts decide who is assigned this. Plans decide who can buy it. Content in no plan and
        not open to everyone is invisible to visitors.
      </p>

      {/* Loading wins over the gate. The saved status arrives with the plans, so judging
          eligibility first would flash "publish this first" at an already published item. */}
      {loading && contentId && (
        <p className="text-xs flex items-center gap-2" style={{ color: C.faint }}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading plans
        </p>
      )}

      {!loading && !gate.enabled && (
        <div className="flex items-start gap-2 rounded-xl p-3 text-xs" style={{ background: C.page, color: C.muted }}>
          <Lock className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>{gate.reason}</span>
        </div>
      )}

      {gate.enabled && !loading && !offerable.length && (
        <p className="text-xs" style={{ color: C.faint }}>No subscription plans exist yet.</p>
      )}

      {gate.enabled && !loading && offerable.map(plan => {
        const on = attached.includes(plan.id);
        return (
          <div key={plan.id}>
            <label className="flex items-center gap-2 py-1.5 text-sm cursor-pointer" style={{ color: C.text }}>
              <input
                type="checkbox"
                checked={on}
                disabled={!!busyId}
                onChange={() => toggle(plan)}
              />
              <span className="font-semibold">{plan.name}</span>
              {plan.archived_at
                ? <span className="text-[11px]" style={{ color: C.faint }}>archived</span>
                : plan.status !== 'active' && (
                  <span className="text-[11px]" style={{ color: C.faint }}>inactive</span>
                )}
              {busyId === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {on && busyId !== plan.id && <Check className="w-3.5 h-3.5" style={{ color: C.cta }} />}
            </label>

            {confirming?.id === plan.id && (
              // Said before it happens, not after: an active plan emails its learners, which is
              // not obvious from a checkbox.
              <div className="rounded-xl p-3 my-1 text-xs" style={{ background: C.page }}>
                <p className="flex items-start gap-2 font-semibold" style={{ color: C.text }}>
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  Everyone on {plan.name} will be emailed once about this.
                </p>
                <div className="flex gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => apply(plan, true)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{ background: C.cta, color: '#ffffff' }}
                  >
                    Add and notify
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{ background: C.card, color: C.text }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {warning && <p className="text-xs mt-2" style={{ color: '#b45309' }}>{warning}</p>}
      {error && <p className="text-xs mt-2" style={{ color: '#dc2626' }}>{error}</p>}
    </div>
  );
}
