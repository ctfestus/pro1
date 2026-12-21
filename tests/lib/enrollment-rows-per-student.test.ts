import { describe, expect, it } from 'vitest';
import { getEnrollmentRows, refreshEnrollmentAccess } from '@/lib/db-payments';
import { makeSupabaseStub } from '../helpers/supabaseStub';

// Opening the Payments page enforces the outstanding cohort. A returning alumnus keeps their
// paid-off first enrollment beside the new one; the decision is taken once per student, on the
// least settled enrollment, so the paid-off one cannot restore them while the new deposit is unpaid.

const student = { full_name: 'Ama', email: 'ama@example.com', cohort_id: 'out1', original_cohort_id: 'new', payment_exempt: false };
const finished = {
  id: 'e-old', student_id: 's1', cohort_id: 'old', total_fee: 1000, deposit_required: 500, paid_total: 1000,
  payment_plan: 'flexible', access_status: 'completed', access_until: null, students: student,
  payment_installments: [{ due_date: '2026-03-01', status: 'paid' }],
};
const unpaid = {
  id: 'e-new', student_id: 's1', cohort_id: 'new', total_fee: 2000, deposit_required: 1000, paid_total: 0,
  payment_plan: 'flexible', access_status: 'pending_deposit', access_until: null, students: student,
  payment_installments: [{ due_date: '2099-01-01', status: 'unpaid' }],
};

function db(enrollments: any[]) {
  return makeSupabaseStub({
    bootcamp_enrollments: { data: enrollments, error: null },
    cohorts: { data: [{ id: 'old', name: 'January' }, { id: 'new', name: 'September' }, { id: 'out1', name: 'Outstanding' }], error: null },
    cohort_payment_settings: { data: [], error: null },
    payment_config: { data: { outstanding_cohort_id: 'out1' }, error: null },
    students: { data: null, error: null },
  }) as any;
}

describe('getEnrollmentRows outstanding-cohort enforcement', () => {
  it('keeps a returning alumnus held while the new deposit is unpaid, despite the paid-off first enrollment', async () => {
    const { rows } = await getEnrollmentRows(db([finished, unpaid]));
    expect(rows.map(r => [r.enrollment_id, r.access_status, r.cohort_id, r.original_cohort_id])).toEqual([
      ['e-old', 'completed', 'out1', 'new'],
      ['e-new', 'pending_deposit', 'out1', 'new'],
    ]);
  });

  it('restores a student whose only enrollment is settled', async () => {
    const { rows } = await getEnrollmentRows(db([finished]));
    expect(rows[0]).toMatchObject({ cohort_id: 'new', original_cohort_id: null });
  });
});

describe('refreshEnrollmentAccess outstanding-cohort enforcement', () => {
  // Editing one enrollment recomputes it. The paid-off first enrollment of a returning alumnus
  // must not restore them while the stored status of the new one says they still owe.
  function recomputeDb(others: { access_status: string }[], othersError: { message: string } | null = null) {
    const stub = makeSupabaseStub({
      bootcamp_enrollments: [
        { data: { cohort_id: 'old' }, error: null },
        { data: { total_fee: 1000, deposit_required: 500, paid_total: 1000, payment_plan: 'flexible', bootcamp_ends_at: null, student_id: 's1', cohort_id: 'old', released_at: null }, error: null },
        { data: null, error: null },
        { data: othersError ? null : others, error: othersError },
      ],
      cohort_payment_settings: { data: null, error: null },
      payment_installments: { data: [{ due_date: '2026-03-01', status: 'paid' }], error: null },
      payment_config: { data: { outstanding_cohort_id: 'out1' }, error: null },
      students: [{ data: student, error: null }, { data: null, error: null }],
    });
    const tables: string[] = [];
    return { db: { ...stub, from: (t: string) => { tables.push(t); return stub.from(t); } } as any, studentQueries: () => tables.filter(t => t === 'students').length };
  }

  it('leaves the student held while another enrollment still owes', async () => {
    const { db, studentQueries } = recomputeDb([{ access_status: 'pending_deposit' }]);
    await refreshEnrollmentAccess(db, 'e-old');
    expect(studentQueries()).toBe(1);
  });

  it('makes no cohort decision when the other enrollments cannot be read', async () => {
    const { db, studentQueries } = recomputeDb([], { message: 'connection reset' });
    await refreshEnrollmentAccess(db, 'e-old');
    expect(studentQueries()).toBe(1);
  });

  it('restores the student when nothing else is owed', async () => {
    const { db, studentQueries } = recomputeDb([]);
    await refreshEnrollmentAccess(db, 'e-old');
    expect(studentQueries()).toBe(2);
  });
});
