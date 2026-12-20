// Finished bootcamp learners are told, then moved to the alumni cohort 14 days later (migration 262).
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { send } = vi.hoisted(() => ({ send: vi.fn(async (..._args: any[]) => ({ data: { id: 'email-1' } as any, error: null as any })) }));
vi.mock('resend', () => ({ Resend: class { emails = { send }; } }));
vi.mock('@/lib/get-tenant-settings', () => ({
  getTenantSettings: async () => ({ supportEmail: 'support@example.com', senderName: 'Team', appName: 'App', appUrl: 'https://app.example.com', logoUrl: '', emailBannerUrl: '', teamName: 'Team', brandColor: '' }),
}));
vi.mock('@/lib/email-template-service', () => ({
  applyEmailTemplate: async (input: any) => ({ subject: input.fallbackSubject, html: input.fallbackHtml }),
}));

import { alumniMoveDay, alumniNoticeDue, sweepBootcampAlumni } from '@/lib/bootcamp-alumni';

describe('alumni dates', () => {
  it('sends the notice 14 days before access ends, and moves the day after it ends', () => {
    const c = { accessEnd: '2027-01-31', noticeSentOn: null };
    expect(alumniNoticeDue(c, '2027-01-17')).toBe(false);
    expect(alumniNoticeDue(c, '2027-01-18')).toBe(true);
    expect(alumniMoveDay({ ...c, noticeSentOn: '2027-01-18' }, '2027-01-20')).toBe('2027-02-01');
  });

  it('gives a learner already past their date the full 14 days from the notice', () => {
    expect(alumniNoticeDue({ accessEnd: '2026-10-04', noticeSentOn: null }, '2026-12-21')).toBe(true);
    expect(alumniMoveDay({ accessEnd: '2026-10-04', noticeSentOn: '2026-12-21' }, '2026-12-21')).toBe('2027-01-04');
  });

  it('never sends the notice twice', () => {
    expect(alumniNoticeDue({ accessEnd: '2026-10-04', noticeSentOn: '2026-12-21' }, '2026-12-22')).toBe(false);
  });
});

// A stand-in for the Supabase client: reads return the table's rows, writes are recorded.
function fakeDb(tables: Record<string, any[]>, config: any) {
  const writes: { table: string; values: any; filters: [string, string, any][] }[] = [];
  const from = (table: string) => {
    const state: any = { table, filters: [] as [string, string, any][], values: null };
    const chain: any = {
      select: () => chain,
      update: (values: any) => { state.values = values; return chain; },
      eq: (col: string, v: any) => { state.filters.push(['eq', col, v]); return chain; },
      neq: (col: string, v: any) => { state.filters.push(['neq', col, v]); return chain; },
      is: (col: string, v: any) => { state.filters.push(['is', col, v]); return chain; },
      not: () => chain,
      order: () => chain,
      range: async () => ({ data: tables[table] ?? [], count: (tables[table] ?? []).length, error: null }),
      maybeSingle: async () => ({ data: config, error: null }),
      then: (resolve: any) => {
        if (state.values) writes.push({ table, values: state.values, filters: state.filters });
        return Promise.resolve({ data: state.values ? [{ id: 'row' }] : [], error: null }).then(resolve);
      },
    };
    return chain;
  };
  return { db: { from } as any, writes };
}

const enrollment = (over: any = {}) => ({
  id: 'enr-1', student_id: 'stu-1', cohort_id: 'boot-1', access_status: 'completed', payment_plan: 'full',
  bootcamp_ends_at: '2026-07-04', alumni_notice_sent_at: null,
  students: { full_name: 'Ama Mensah', email: 'ama@example.com', role: 'student', cohort_id: 'boot-1', original_cohort_id: null, payment_exempt: false },
  ...over,
});

describe('sweepBootcampAlumni', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T06:00:00Z'));
    process.env.RESEND_API_KEY = 're_test';
    send.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.RESEND_API_KEY;
  });

  const settings = [{ cohort_id: 'boot-1', post_bootcamp_access_months: 3 }];
  const cohorts = [{ id: 'boot-1', name: 'Cohort 2', end_date: '2026-07-04' }];

  it('does nothing until an alumni cohort is chosen', async () => {
    const { db, writes } = fakeDb({ bootcamp_enrollments: [enrollment()] }, null);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ configured: false });
    expect(writes).toHaveLength(0);
  });

  it('notifies a paid-up learner whose access ended, with a move date 14 days on, and does not move them yet', async () => {
    const { db, writes } = fakeDb({ bootcamp_enrollments: [enrollment()], cohort_payment_settings: settings, cohorts }, { alumni_cohort_id: 'alumni-1' });
    const result = await sweepBootcampAlumni(db);
    expect(result).toMatchObject({ noticesSent: 1, moved: 0 });
    expect(writes.map(w => w.table)).toEqual(['bootcamp_enrollments']);
    const [message, options] = send.mock.calls[0];
    expect(message.to).toBe('ama@example.com');
    expect(message.html).toContain('4 January 2027');
    expect(message.html).toContain('Cohort 2');
    expect(options).toEqual({ idempotencyKey: 'bootcamp-alumni-notice/enr-1' });
  });

  it('moves the learner 14 days after the notice, only from the bootcamp cohort they are in', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    const { db, writes } = fakeDb({
      bootcamp_enrollments: [enrollment({ alumni_notice_sent_at: '2026-12-21T06:00:00Z' })], cohort_payment_settings: settings, cohorts,
    }, { alumni_cohort_id: 'alumni-1' });
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moved: 1, noticesSent: 0 });
    expect(writes).toEqual([{ table: 'students', values: { cohort_id: 'alumni-1' }, filters: [['eq', 'id', 'stu-1'], ['eq', 'cohort_id', 'boot-1'], ['is', 'original_cohort_id', null]] }]);
    expect(send).not.toHaveBeenCalled();
  });

  it('leaves alone learners who owe money, sit in the outstanding cohort, or are staff', async () => {
    const { db, writes } = fakeDb({
      bootcamp_enrollments: [
        enrollment({ id: 'owes', access_status: 'overdue' }),
        enrollment({ id: 'parked', students: { ...enrollment().students, cohort_id: 'outstanding', original_cohort_id: 'boot-1' } }),
        enrollment({ id: 'staff', students: { ...enrollment().students, role: 'instructor' } }),
      ],
      cohort_payment_settings: settings, cohorts,
    }, { alumni_cohort_id: 'alumni-1' });
    expect(await sweepBootcampAlumni(db)).toMatchObject({ noticesDue: 0, movesDue: 0 });
    expect(writes).toHaveLength(0);
  });

  it('clears the stamp when the email fails, so the next run tries again', async () => {
    send.mockResolvedValueOnce({ data: null, error: { message: 'domain not verified' } });
    const { db, writes } = fakeDb({ bootcamp_enrollments: [enrollment()], cohort_payment_settings: settings, cohorts }, { alumni_cohort_id: 'alumni-1' });
    expect(await sweepBootcampAlumni(db)).toMatchObject({ noticesSent: 0, noticesFailed: 1 });
    expect(writes.at(-1)).toMatchObject({ table: 'bootcamp_enrollments', values: { alumni_notice_sent_at: null } });
  });

  it('reports what it would do on a dry run without writing or sending', async () => {
    const { db, writes } = fakeDb({ bootcamp_enrollments: [enrollment()], cohort_payment_settings: settings, cohorts }, { alumni_cohort_id: 'alumni-1' });
    expect(await sweepBootcampAlumni(db, { dryRun: true })).toMatchObject({ noticesDue: 1, noticesSent: 0 });
    expect(writes).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('alumni can subscribe (migration 262)', () => {
  const sql = readFileSync('migrations/262_bootcamp_alumni.sql', 'utf8');
  const schema = readFileSync('festman-fresh-schema.sql', 'utf8');

  it('treats the alumni cohort as no cohort when switching to a subscription', () => {
    expect(sql).toContain("v_free := (v_cohort_id IS NULL OR public.is_alumni_cohort(v_cohort_id)) AND v_original_cohort_id IS NULL;");
    expect(sql).toContain("IF v_student_model='bootcamp' AND NOT public.is_alumni_cohort(v_student_cohort) THEN");
  });

  it('returns a former bootcamp learner to alumni when their subscription ends', () => {
    expect(sql).toContain('SELECT alumni_cohort_id INTO v_next_cohort FROM public.payment_config');
  });

  it('is mirrored in the fresh schema', () => {
    for (const piece of ['alumni_cohort_id      uuid REFERENCES public.cohorts(id) ON DELETE SET NULL', 'alumni_notice_sent_at timestamptz',
      'public.is_alumni_cohort(v_cohort_id)', 'public.has_submitted_assignment(id)', 'FUNCTION public.my_certificate_titles()',
      'SELECT alumni_cohort_id INTO v_next_cohort']) {
      expect(schema).toContain(piece);
    }
  });
});
