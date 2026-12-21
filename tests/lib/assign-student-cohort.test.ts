import { beforeEach, describe, expect, it, vi } from 'vitest';

// The assign flow shared by the Cohorts screen and application admissions: an account keeps
// its one enrollment row (moved, and reattached when released) rather than getting a second
// full-fee schedule; only an account with no enrollment gets a new admission record.

const mocks = vi.hoisted(() => ({
  createAdmissionRecord: vi.fn(),
  activateEnrollment: vi.fn(),
  moveEnrollmentToCohort: vi.fn(),
  refreshEnrollmentAccess: vi.fn(),
  rpc: vi.fn(),
  calls: [] as Array<[string, string, unknown[]]>,
  rows: {} as Record<string, any>,
  errors: {} as Record<string, any>,
}));

vi.mock('@/lib/db-payments', () => ({
  createAdmissionRecord: mocks.createAdmissionRecord,
  activateEnrollment: mocks.activateEnrollment,
  moveEnrollmentToCohort: mocks.moveEnrollmentToCohort,
  refreshEnrollmentAccess: mocks.refreshEnrollmentAccess,
}));

import { assignStudentToCohort } from '@/lib/assign-student-cohort';

function fakeDb() {
  return {
    rpc: mocks.rpc,
    from(table: string) {
      const builder: any = {};
      let isPresignupQuery = false;
      for (const method of ['select', 'update', 'eq', 'is', 'not', 'order', 'limit']) {
        builder[method] = (...args: unknown[]) => {
          mocks.calls.push([table, method, args]);
          if (method === 'is' && args[0] === 'student_id') isPresignupQuery = true;
          return builder;
        };
      }
      builder.maybeSingle = async () => {
        const key = isPresignupQuery ? 'presignup' : table;
        // An array is a sequence: each lookup of that table takes the next row.
        const row = Array.isArray(mocks.rows[key]) ? mocks.rows[key].shift() : mocks.rows[key];
        return { data: row ?? null, error: mocks.errors[key] ?? null };
      };
      builder.then = (resolve: (value: unknown) => void) => resolve({ data: mocks.rows[`${table}:list`] ?? null, error: mocks.errors[`${table}:list`] ?? null });
      return builder;
    },
  } as any;
}

const updates = (table: string) => mocks.calls.filter(([name, method]) => name === table && method === 'update').map(([, , args]) => args[0]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.calls = [];
  mocks.rows = {};
  mocks.errors = {};
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.moveEnrollmentToCohort.mockResolvedValue(undefined);
});

describe('assignStudentToCohort', () => {
  it('moves an existing enrollment instead of creating another', async () => {
    mocks.rows.bootcamp_enrollments = { id: 'enr-1', cohort_id: 'old-cohort', released_at: null };
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'A@example.com', cohortId: 'new-cohort' });
    expect(mocks.moveEnrollmentToCohort).toHaveBeenCalledWith(expect.anything(), { enrollmentId: 'enr-1', studentId: 'stu-1', cohortId: 'new-cohort' });
    expect(mocks.rpc).not.toHaveBeenCalledWith('reattach_released_enrollment', expect.anything());
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
    // The move repoints the student itself; a second update after it would undo an
    // outstanding-cohort move made by the recompute.
    expect(updates('students')).toEqual([]);
    expect(mocks.refreshEnrollmentAccess).toHaveBeenCalledWith(expect.anything(), 'enr-1');
  });

  it('reattaches a released enrollment', async () => {
    mocks.rows.bootcamp_enrollments = { id: 'enr-1', cohort_id: 'new-cohort', released_at: '2026-05-01T00:00:00Z' };
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' });
    expect(mocks.rpc).toHaveBeenCalledWith('reattach_released_enrollment', { p_enrollment_id: 'enr-1' });
    expect(mocks.moveEnrollmentToCohort).not.toHaveBeenCalled();
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
    // Recomputed after the reattach, so outstanding-cohort enforcement sees a live enrollment.
    const order = (fn: { mock: { invocationCallOrder: number[] } }) => fn.mock.invocationCallOrder[0];
    expect(order(mocks.refreshEnrollmentAccess)).toBeGreaterThan(
      mocks.rpc.mock.invocationCallOrder[mocks.rpc.mock.calls.findIndex(([name]) => name === 'reattach_released_enrollment')],
    );
  });

  it('does not repoint the student when the schedule rebuild fails', async () => {
    mocks.rows.bootcamp_enrollments = { id: 'enr-1', cohort_id: 'old-cohort', released_at: null };
    mocks.moveEnrollmentToCohort.mockRejectedValueOnce(new Error('Set a start date for this cohort before moving students into it.'));
    await expect(assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' }))
      .rejects.toThrow('Set a start date');
    expect(updates('students')).toEqual([]);
    expect(mocks.refreshEnrollmentAccess).not.toHaveBeenCalled();
  });

  it('creates an admission from the cohort settings only when there is no enrollment at all', async () => {
    mocks.rows.cohort_payment_settings = { total_fee: 3000, deposit_percent: 50, currency: 'GHS', payment_plan: 'flexible' };
    mocks.rows.cohorts = { start_date: '2026-10-20', end_date: null };
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'A@example.com', cohortId: 'new-cohort' });
    expect(mocks.createAdmissionRecord).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ email: 'a@example.com', cohortId: 'new-cohort', totalFee: 3000, depositRequired: 1500 }));
    expect(mocks.activateEnrollment).toHaveBeenCalledWith(expect.anything(), 'a@example.com', 'new-cohort', 'stu-1');
  });

  it('starts a returning alumnus on a new enrollment at the new bootcamp fee', async () => {
    mocks.rows['bootcamp_graduations:list'] = [{ cohort_id: 'old-cohort' }];
    mocks.rows.cohort_payment_settings = { total_fee: 2000, deposit_percent: 50, currency: 'GHS', payment_plan: 'flexible' };
    mocks.rows.cohorts = { start_date: '2027-02-01', end_date: null };
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' });
    expect(mocks.calls).toContainEqual(['bootcamp_enrollments', 'not', ['cohort_id', 'in', '(old-cohort)']]);
    expect(mocks.moveEnrollmentToCohort).not.toHaveBeenCalled();
    expect(mocks.createAdmissionRecord).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cohortId: 'new-cohort', totalFee: 2000 }));
  });

  it('puts a returning alumnus in the new cohort before rechecking access, so paying restores them there', async () => {
    mocks.rows['bootcamp_graduations:list'] = [{ cohort_id: 'old-cohort' }];
    mocks.rows.bootcamp_enrollments = [null, { id: 'enr-new' }];
    mocks.rows.cohort_payment_settings = { total_fee: 2000, deposit_percent: 50, currency: 'GHS', payment_plan: 'flexible' };
    mocks.rows.cohorts = { start_date: '2027-02-01', end_date: null };
    mocks.refreshEnrollmentAccess.mockImplementationOnce(async () => { mocks.calls.push(['refresh', 'enr-new', []]); });
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' });
    // The alumni cohort recorded as the one to restore, by activation's recompute, is cleared.
    expect(updates('students')).toEqual([{ cohort_id: 'new-cohort', original_cohort_id: null }]);
    expect(mocks.refreshEnrollmentAccess).toHaveBeenCalledWith(expect.anything(), 'enr-new');
    const at = (match: (c: [string, string, unknown[]]) => boolean) => mocks.calls.findIndex(match);
    expect(at(([t, m]) => t === 'students' && m === 'update')).toBeLessThan(at(([t]) => t === 'refresh'));
  });

  it('still reuses the row when an alumnus is re-added to the cohort they finished', async () => {
    mocks.rows['bootcamp_graduations:list'] = [{ cohort_id: 'old-cohort' }];
    mocks.rows.bootcamp_enrollments = { id: 'enr-1', cohort_id: 'old-cohort', released_at: '2026-12-21T06:00:00Z' };
    await assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'old-cohort' });
    expect(mocks.calls.some(([table, method]) => table === 'bootcamp_enrollments' && method === 'not')).toBe(false);
    expect(mocks.rpc).toHaveBeenCalledWith('reattach_released_enrollment', { p_enrollment_id: 'enr-1' });
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
  });

  it('stops when the graduation lookup fails', async () => {
    mocks.errors['bootcamp_graduations:list'] = { message: 'graduation lookup failed' };
    await expect(assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' }))
      .rejects.toMatchObject({ message: 'graduation lookup failed' });
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
  });

  it('refuses a cohort without a fee and leaves the cohort pointer alone', async () => {
    await expect(assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' }))
      .rejects.toThrow('Set payment settings for this cohort before assigning students.');
    expect(updates('students')).toEqual([]);
  });

  it('stops when the existing-enrollment lookup fails instead of creating a duplicate', async () => {
    mocks.errors.bootcamp_enrollments = { message: 'enrollment lookup failed' };
    await expect(assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' }))
      .rejects.toMatchObject({ message: 'enrollment lookup failed' });
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
    expect(mocks.activateEnrollment).not.toHaveBeenCalled();
    expect(updates('students')).toEqual([]);
  });

  it('stops when the pre-signup lookup fails instead of creating a duplicate', async () => {
    mocks.errors.presignup = { message: 'pre-signup lookup failed' };
    await expect(assignStudentToCohort(fakeDb(), { studentId: 'stu-1', email: 'a@example.com', cohortId: 'new-cohort' }))
      .rejects.toMatchObject({ message: 'pre-signup lookup failed' });
    expect(mocks.createAdmissionRecord).not.toHaveBeenCalled();
    expect(mocks.activateEnrollment).not.toHaveBeenCalled();
    expect(updates('students')).toEqual([]);
  });
});
