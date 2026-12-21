'use client';

import type { PricingPlan } from '@/lib/pricing-contract';
import { FAINT, FOCUS, H2, INK, PRESS, SECTION, SHADOW } from '@/components/pricing/style';

export interface ComparisonRow {
  name: string;
  /** Null is "Not included". */
  free: string | null;
  /** One cell per plan, in the plans' order. */
  cells: (string | null)[];
}

/** What each plan includes, side by side. A phone compares Starter with one plan at a time. */
export function PlanComparison({ plans, rows, view, onView, hFont }: {
  plans: PricingPlan[]; rows: ComparisonRow[]; view: PricingPlan; onView: (id: string) => void; hFont?: string;
}) {
  const column = (plan: PricingPlan) => `${plan.id === view.id ? '' : 'hidden min-[900px]:table-cell'} ${plan.recommended ? 'min-[900px]:bg-[#FFF9E6]' : ''}`;
  const cell = 'px-2 py-3.5 text-left align-top min-[900px]:px-5 min-[900px]:py-[18px]';
  return (
    <section id="compare" className={SECTION}>
      <h2 className={H2} style={{ color: INK, fontFamily: hFont }}>Compare plans</h2>
      {plans.length > 1 && (
        <div role="group" aria-label="Plan to compare with Starter" className="mt-5 flex gap-1 rounded-lg p-1 min-[900px]:hidden" style={{ background: '#F1F4F7' }}>
          {plans.map(plan => (
            <button key={plan.id} type="button" onClick={() => onView(plan.id)} aria-pressed={plan.id === view.id}
              className={`min-h-11 flex-1 rounded-md text-[15px] font-bold ${PRESS} ${FOCUS}`} style={{ color: INK, background: plan.id === view.id ? '#FFFFFF' : 'transparent' }}>{plan.name}</button>
          ))}
        </div>
      )}
      <div className="mt-3 overflow-hidden rounded-xl bg-white min-[900px]:mt-7" style={{ boxShadow: SHADOW }}>
        <table className="w-full table-fixed border-collapse text-[15px] leading-[22px]">
          <thead>
            <tr style={{ color: INK }}>
              <th className="w-[116px] min-[900px]:w-[190px]"><span className="sr-only">What is included</span></th>
              <th scope="col" className={`${cell} text-[18px] font-bold`}>Starter</th>
              {plans.map(plan => <th key={plan.id} scope="col" className={`${cell} text-[18px] font-bold ${column(plan)}`}>{plan.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.name} className="border-t" style={{ borderColor: '#E8ECF1' }}>
                <th scope="row" className={`${cell} text-sm font-bold break-words min-[900px]:text-[15px]`} style={{ color: INK }}>{row.name}</th>
                <td className={cell} style={{ color: row.free ? INK : FAINT }}>{row.free ?? 'Not included'}</td>
                {plans.map((plan, index) => (
                  <td key={plan.id} className={`${cell} ${column(plan)}`} style={{ color: row.cells[index] ? INK : FAINT }}>{row.cells[index] ?? 'Not included'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
