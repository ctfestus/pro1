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

// The offer's own rules (rate, 30 days, first payment) are tested in alumni-offer.test.ts.
const { loadAlumniOffer } = vi.hoisted(() => ({ loadAlumniOffer: vi.fn(async (..._args: any[]) => null as any) }));
vi.mock('@/lib/alumni-offer', () => ({ loadAlumniOffer }));

import { alumniMoveDay, alumniNoticeDue, sweepBootcampAlumni } from '@/lib/bootcamp-alumni';

describe('alumni dates', () => {
  it('sends the notice 14 days before access ends, and moves the day after it ends', () => {
    expect(alumniNoticeDue('2027-01-31', '2027-01-17')).toBe(false);
    expect(alumniNoticeDue('2027-01-31', '2027-01-18')).toBe(true);
    expect(alumniMoveDay('2027-01-31', '2027-01-18', '2027-01-20')).toBe('2027-02-01');
  });

  it('gives a learner already past their date the full 14 days from the notice', () => {
    expect(alumniNoticeDue('2026-10-04', '2026-12-21')).toBe(true);
    expect(alumniMoveDay('2026-10-04', '2026-12-21', '2026-12-30')).toBe('2027-01-04');
    expect(alumniMoveDay('2026-10-04', null, '2026-12-21')).toBe('2027-01-04');
  });
});

type Write = { table: string; op: 'update' | 'upsert'; values: any; filters: [string, string, any][] };

// A stand-in for the Supabase client. Reads return the table's rows, narrowed by in, is-null and
// not-null filters, and by eq on a column the rows carry; writes are recorded and succeed. The
// graduation functions, when they move a learner, stamp moved_at on their graduation row as the
// real ones do, and the outstanding one adds the row when there is none.
function fakeDb(tables: Record<string, any[]>, config: any, { content = {} as Record<string, any[]>, claimTaken = false, graduates = true } = {}) {
  const writes: Write[] = [];
  const rpcCalls: [string, any][] = [];
  const rpc = async (fn: string, args: any) => {
    rpcCalls.push([fn, args]);
    const grads = (tables.bootcamp_graduations ??= []);
    if (graduates && fn === 'graduate_outstanding_student' && !grads.some(g => g.student_id === args.p_student_id)) {
      const s = (tables.students ?? []).find(x => x.id === args.p_student_id);
      const c = (tables.cohorts ?? []).find(x => x.id === args.p_cohort_id);
      grads.push({ student_id: args.p_student_id, cohort_id: args.p_cohort_id, notice_sent_at: null,
        students: { full_name: s?.full_name, email: s?.email }, cohorts: { name: c?.name } });
    }
    if (graduates) for (const g of grads) if (g.student_id === args.p_student_id) g.moved_at = '2027-01-04T06:00:00Z';
    return { data: graduates, error: null };
  };
  const from = (table: string) => {
    const state: any = { op: null, values: null, filters: [] as [string, string, any][] };
    const filter = (kind: string) => (col: string, v: any) => { state.filters.push([kind, col, v]); return chain; };
    const chain: any = {
      select: () => chain,
      update: (values: any) => { state.op = 'update'; state.values = values; return chain; },
      upsert: (values: any) => { state.op = 'upsert'; state.values = values; return chain; },
      eq: filter('eq'), neq: filter('neq'), is: filter('is'), in: filter('in'), or: (v: string) => filter('or')('', v),
      not: (col: string) => filter('notnull')(col, null), contains: () => chain, order: () => chain, gte: () => chain,
      limit: async () => ({ data: content[table] ?? [], error: null }),
      range: async () => {
        const rows = (tables[table] ?? []).filter((row: any) => state.filters.every(([kind, col, v]: [string, string, any]) =>
          kind === 'is' && v === null ? row[col] == null : kind === 'notnull' ? row[col] != null
            : kind === 'in' ? v.includes(row[col]) : kind === 'eq' && col in row ? row[col] === v : true));
        return { data: rows, count: rows.length, error: null };
      },
      maybeSingle: async () => ({ data: config, error: null }),
      then: (resolve: any) => {
        if (state.op) writes.push({ table, op: state.op, values: state.values, filters: state.filters });
        const taken = claimTaken && (state.op === 'upsert' || state.filters.some(([kind]: [string]) => kind === 'or'));
        return Promise.resolve({ data: state.op && !taken ? [{ id: 'row' }] : [], error: null }).then(resolve);
      },
    };
    return chain;
  };
  return { db: { from, rpc } as any, writes, rpcCalls };
}

const student = (over: any = {}) => ({
  id: 'stu-1', full_name: 'Learner One', email: 'learner@example.com', cohort_id: 'boot-1', original_cohort_id: null, payment_exempt: false, ...over,
});
const base = {
  cohorts: [{ id: 'boot-1', name: 'Cohort 2', end_date: '2026-07-04' }],
  cohort_payment_settings: [{ cohort_id: 'boot-1', post_bootcamp_access_months: 3 }],
};
const configured = { alumni_cohort_id: 'alumni-1', outstanding_cohort_id: 'outstanding-1' };

describe('sweepBootcampAlumni', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T06:00:00Z'));
    process.env.RESEND_API_KEY = 're_test';
    send.mockClear();
    loadAlumniOffer.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.RESEND_API_KEY;
  });

  it('does nothing until an alumni cohort is chosen', async () => {
    const { db, writes } = fakeDb({ ...base, students: [student()] }, null);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ configured: false });
    expect(writes).toHaveLength(0);
  });

  it('does nothing while the alumni cohort has content', async () => {
    const { db, writes } = fakeDb({ ...base, students: [student()] }, configured, { content: { courses: [{ id: 'c1' }] } });
    const result = await sweepBootcampAlumni(db);
    expect(result.blocked).toMatch(/courses/);
    expect(writes).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('claims, sends, then marks the notice sent, and does not move the learner yet', async () => {
    const { db, writes } = fakeDb({ ...base, students: [student()] }, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ noticesSent: 1, moved: 0 });
    expect(writes.map(w => [w.table, w.op])).toEqual([['bootcamp_graduations', 'upsert'], ['bootcamp_graduations', 'update']]);
    expect(writes[1].values).toHaveProperty('notice_sent_at');
    const [message, options] = send.mock.calls[0];
    expect(message.to).toBe('learner@example.com');
    expect(message.html).toContain('4 January 2027');
    expect(message.html).toContain('Open dashboard');
    expect(options).toEqual({ idempotencyKey: 'bootcamp-alumni-notice/stu-1/boot-1' });
  });

  it('covers a learner with no enrollment record', async () => {
    const { db } = fakeDb({ ...base, students: [student()], bootcamp_enrollments: [] }, configured);
    expect((await sweepBootcampAlumni(db, { dryRun: true })).notices).toHaveLength(1);
  });

  it('sends nothing when another run holds the claim', async () => {
    const { db } = fakeDb({ ...base, students: [student()] }, configured, { claimTaken: true });
    expect(await sweepBootcampAlumni(db)).toMatchObject({ noticesSent: 0, noticesFailed: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it('releases the claim when the email fails, so nobody is scheduled to move', async () => {
    send.mockResolvedValueOnce({ data: null, error: { message: 'domain not verified' } });
    const { db, writes } = fakeDb({ ...base, students: [student()] }, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ noticesSent: 0, noticesFailed: 1 });
    expect(writes.at(-1)).toMatchObject({ table: 'bootcamp_graduations', op: 'update', values: { notice_claimed_at: null } });
    expect(writes.some(w => w.values?.notice_sent_at)).toBe(false);
  });

  const told = () => ({ student_id: 'stu-1', cohort_id: 'boot-1', notice_sent_at: '2026-12-21T06:00:00Z',
    students: { full_name: 'Learner One', email: 'learner@example.com' }, cohorts: { name: 'Cohort 2' } });

  it('moves the learner 14 days after the notice, in one database call, and tells them plans are open', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    const { db, writes, rpcCalls } = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moved: 1, noticesSent: 0, welcomesSent: 1 });
    expect(rpcCalls).toEqual([['graduate_bootcamp_student', { p_student_id: 'stu-1', p_cohort_id: 'boot-1' }]]);
    expect(writes).toEqual([expect.objectContaining({ table: 'bootcamp_graduations', values: { welcome_sent_at: expect.any(String) } })]);
    const [message, options] = send.mock.calls[0];
    expect(message.subject).toBe('Subscription plans are now available');
    expect(message.html).toContain('https://app.example.com/student#payments');
    expect(options).toEqual({ idempotencyKey: 'bootcamp-alumni-welcome/stu-1/boot-1' });
  });

  it('states the alumni offer and its last day in the welcome, when it is open to the learner', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    loadAlumniOffer.mockResolvedValueOnce({ percent: 20, endsAt: '2027-02-03T06:00:00.000Z' });
    const { db } = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moved: 1, welcomesSent: 1 });
    expect(loadAlumniOffer).toHaveBeenCalledWith(db, 'stu-1');
    const html = send.mock.calls[0][0].html;
    expect(html).toContain('20% off your first payment, until 2 February 2027');
    expect(html).toContain('you get 20% off your first subscription payment on any plan until 2 February 2027.');
  });

  it('sends the welcome without an offer when none is open to the learner, or the lookup fails', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    const { db } = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured);
    await sweepBootcampAlumni(db);
    expect(send.mock.calls[0][0].html).not.toContain('Alumni offer');

    loadAlumniOffer.mockRejectedValueOnce(new Error('connection reset'));
    const failing = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured);
    expect(await sweepBootcampAlumni(failing.db)).toMatchObject({ welcomesSent: 1 });
    expect(send.mock.calls[1][0].html).not.toContain('Alumni offer');
  });

  it('waits until 14 days after the notice', async () => {
    vi.setSystemTime(new Date('2027-01-03T06:00:00Z'));
    const { db, writes, rpcCalls } = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moved: 0, noticesSent: 0 });
    expect(rpcCalls).toHaveLength(0);
    expect(writes).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('counts nothing when the database declines the move (the learner changed since the read)', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    const { db } = fakeDb({ ...base, students: [student()], bootcamp_graduations: [told()] }, configured, { graduates: false });
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moved: 0, moveFailed: 0, welcomesSent: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it('retries a failed welcome on the next run, and stamps it once sent', async () => {
    vi.setSystemTime(new Date('2027-01-04T06:00:00Z'));
    send.mockResolvedValueOnce({ data: null, error: { message: 'rate limited' } });
    const tables = { ...base, students: [student()], bootcamp_graduations: [told()] };
    const first = fakeDb(tables, configured);
    expect(await sweepBootcampAlumni(first.db)).toMatchObject({ moved: 1, welcomesSent: 0, welcomesFailed: 1 });
    expect(first.writes).toHaveLength(0);

    vi.setSystemTime(new Date('2027-01-05T06:00:00Z'));
    const second = fakeDb({ ...tables, students: [] }, configured);
    expect(await sweepBootcampAlumni(second.db)).toMatchObject({ moved: 0, welcomesSent: 1 });
    expect(send.mock.calls[1][1]).toEqual({ idempotencyKey: 'bootcamp-alumni-welcome/stu-1/boot-1' });
    expect(second.writes).toEqual([expect.objectContaining({ values: { welcome_sent_at: expect.any(String) } })]);
  });

  it('judges payment on the standing it is given, and leaves out learners whose enforcement failed', async () => {
    const { db } = fakeDb({
      ...base,
      students: [student({ id: 'owes' }), student({ id: 'failed' }), student({ id: 'fine' })],
      bootcamp_enrollments: [{ student_id: 'owes', access_status: 'completed' }],
    }, configured);
    const result = await sweepBootcampAlumni(db, {
      dryRun: true,
      standing: new Map([['owes', ['overdue']], ['fine', ['completed']]]),
      exclude: new Set(['failed']),
    });
    expect(result.skipped.map(s => s.reason)).toEqual(['payment overdue', 'payment update failed this run']);
    expect(result.notices).toHaveLength(1);
  });

  it('skips learners who owe money, sit in the outstanding cohort, or have no email, and says why', async () => {
    const { db, writes } = fakeDb({
      ...base,
      students: [student({ id: 'owes' }), student({ id: 'parked', original_cohort_id: 'boot-1' }), student({ id: 'noemail', email: '' }), student({ id: 'exempt', payment_exempt: true })],
      bootcamp_enrollments: [{ student_id: 'owes', access_status: 'overdue' }, { student_id: 'exempt', access_status: 'overdue' }],
    }, configured);
    const result = await sweepBootcampAlumni(db, { dryRun: true });
    expect(result.skipped.map(s => s.reason)).toEqual(['payment overdue', 'held in the outstanding cohort', 'no email address']);
    expect(result.notices).toHaveLength(1);
    expect(writes).toHaveLength(0);
  });

  it('counts, on a dry run, a learner the outstanding sweep is about to restore to the cohort', async () => {
    const tables = { ...base, students: [student({ id: 'parked', cohort_id: 'outstanding-1', original_cohort_id: 'boot-1' })] };
    expect((await sweepBootcampAlumni(fakeDb(tables, configured).db, { dryRun: true })).notices).toHaveLength(0);
    const result = await sweepBootcampAlumni(fakeDb(tables, configured).db, { dryRun: true, restoring: new Map([['parked', 'boot-1']]) });
    expect(result.notices).toEqual([expect.objectContaining({ cohort: 'Cohort 2' })]);
  });

  it('reports what it would do on a dry run without writing or sending', async () => {
    const { db, writes } = fakeDb({ ...base, students: [student()] }, configured);
    const result = await sweepBootcampAlumni(db, { dryRun: true });
    expect(result.notices).toEqual([{ name: 'Learner One', email: 'learner@example.com', cohort: 'Cohort 2', moveDay: '2027-01-04' }]);
    expect(writes).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });

  const held = (over: any = {}) => student({ id: 'held', cohort_id: 'outstanding-1', original_cohort_id: 'boot-1', ...over });

  it('moves a learner held in the outstanding cohort once access has ended, with no notice, and welcomes them', async () => {
    const { db, writes, rpcCalls } = fakeDb({ ...base, students: [held()] }, configured);
    const result = await sweepBootcampAlumni(db);
    expect(result).toMatchObject({ notices: [], moved: 1, noticesSent: 0, welcomesSent: 1 });
    expect(result.moves).toEqual([expect.objectContaining({ cohort: 'Cohort 2', fromOutstanding: true })]);
    expect(rpcCalls).toEqual([['graduate_outstanding_student', { p_student_id: 'held', p_cohort_id: 'boot-1' }]]);
    expect(writes).toEqual([expect.objectContaining({ table: 'bootcamp_graduations', values: { welcome_sent_at: expect.any(String) } })]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].subject).toBe('Subscription plans are now available');
  });

  it('keeps a learner in the outstanding cohort while their access period runs', async () => {
    const tables = {
      cohorts: [{ id: 'boot-1', name: 'Cohort 4', end_date: '2026-09-25' }],
      cohort_payment_settings: [{ cohort_id: 'boot-1', post_bootcamp_access_months: 3 }],
      students: [held()],
    };
    const { db, rpcCalls } = fakeDb(tables, configured);
    expect(await sweepBootcampAlumni(db)).toMatchObject({ moves: [], moved: 0 });
    expect(rpcCalls).toHaveLength(0);
  });

  it('leaves a held learner whose payment update failed this run, or who is being restored', async () => {
    const { db, rpcCalls } = fakeDb({ ...base, students: [held(), held({ id: 'back' })] }, configured);
    const result = await sweepBootcampAlumni(db, { dryRun: true, exclude: new Set(['held']), restoring: new Map([['back', 'boot-1']]) });
    expect(result.moves).toEqual([]);
    expect(result.skipped.map(s => s.reason)).toEqual(['payment update failed this run']);
    expect(result.notices).toHaveLength(1);
    expect(rpcCalls).toHaveLength(0);
  });

  it('leaves a held learner who owes on another cohort, or awaits a payment review, for the team', async () => {
    const { db, rpcCalls } = fakeDb({ ...base, students: [held(), held({ id: 'paid-in' }), held({ id: 'paid-before' })],
      bootcamp_enrollments: [
        { id: 'e1', student_id: 'held', cohort_id: 'boot-1', access_status: 'overdue' },
        { id: 'e2', student_id: 'held', cohort_id: 'boot-9', access_status: 'active' },
        { id: 'e3', student_id: 'paid-before', cohort_id: 'boot-0', access_status: 'completed' },
      ],
      student_payment_confirmations: [{ id: 'c1', student_id: 'paid-in', cohort_id: 'boot-1', status: 'pending' }],
    }, configured);
    const result = await sweepBootcampAlumni(db, { dryRun: true });
    expect(result.skipped.map(s => s.reason)).toEqual(['owes on another cohort', 'payment confirmation awaiting review']);
    expect(result.moves).toEqual([expect.objectContaining({ fromOutstanding: true })]);
    expect(rpcCalls).toHaveLength(0);
  });

  it('counts, on a dry run, a learner the outstanding sweep is about to move there', async () => {
    const { db } = fakeDb({ ...base, students: [student({ id: 'owes' })] }, configured);
    const result = await sweepBootcampAlumni(db, { dryRun: true, holding: new Map([['owes', 'boot-1']]) });
    expect(result.moves).toEqual([expect.objectContaining({ cohort: 'Cohort 2', fromOutstanding: true })]);
    expect(result.notices).toEqual([]);
    expect(result.skipped).toEqual([]);
  });

  it('claims nothing without a mail provider, so nobody is scheduled to move', async () => {
    delete process.env.RESEND_API_KEY;
    const { db, writes } = fakeDb({ ...base, students: [student()] }, configured);
    await sweepBootcampAlumni(db);
    expect(writes).toHaveLength(0);
  });
});

describe('migration 262', () => {
  const sql = readFileSync('migrations/262_bootcamp_alumni.sql', 'utf8');
  const schema = readFileSync('festman-fresh-schema.sql', 'utf8');

  it('treats the alumni cohort as no cohort when switching to a subscription', () => {
    expect(sql).toContain('v_free := (v_cohort_id IS NULL OR public.is_alumni_cohort(v_cohort_id)) AND v_original_cohort_id IS NULL;');
    expect(sql).toContain("IF v_student_model='bootcamp' AND NOT public.is_alumni_cohort(v_student_cohort) THEN");
  });

  it('is mirrored in the fresh schema', () => {
    for (const piece of [
      'alumni_cohort_id      uuid REFERENCES public.cohorts(id) ON DELETE SET NULL',
      'CREATE TABLE public.bootcamp_graduations (',
      'public.is_alumni_cohort(v_cohort_id)',
      'public.has_submitted_assignment(id)',
      'FUNCTION public.my_certificate_titles()',
      'OR (SELECT auth.uid()) = ANY (participants)',
      'AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids()))',
      'FUNCTION public.graduate_bootcamp_student(p_student_id uuid, p_cohort_id uuid)',
      'welcome_sent_at   timestamptz',
      "OR (status IN ('published','closed') AND public.has_submitted_assignment(id))",
      'OR (SELECT auth.uid()) = ANY (s.participants)',
    ]) expect(schema).toContain(piece);
  });

  it('moves a learner and records it in one transaction, after rechecking under the lock', () => {
    expect(sql).toContain('SELECT * INTO v_student FROM public.students WHERE id=p_student_id FOR UPDATE;');
    expect(sql).toContain('UPDATE public.students SET cohort_id=v_alumni WHERE id=p_student_id;');
    expect(sql).toContain('UPDATE public.bootcamp_graduations SET moved_at=now()');
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.graduate_bootcamp_student(uuid,uuid) FROM PUBLIC, anon, authenticated;");
  });

  it('keeps group files and released solutions with participants, and closes attachments on past work', () => {
    const files = sql.slice(sql.indexOf('"assignment_submission_files: select"'));
    expect(files).toContain('OR (SELECT auth.uid()) = ANY (s.participants)');
    const upload = sql.slice(sql.indexOf('CREATE POLICY "assignment_submission_files: student upload"'), sql.indexOf('DROP POLICY IF EXISTS "assignment_submission_files: student delete own"'));
    expect(upload).toContain("AND a.status = 'published' AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids())");
    const solutions = sql.slice(sql.indexOf('CREATE POLICY "assignment_solutions: released select"'));
    expect(solutions).not.toContain('my_group_ids');
  });

  it('makes past work readable to group participants and read-only', () => {
    expect(sql).toContain('OR (SELECT auth.uid()) = ANY (participants)');
    expect(sql).toContain('AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids()))');
  });
});

describe('migration 263', () => {
  const sql = readFileSync('migrations/263_alumni_from_outstanding.sql', 'utf8');
  const schema = readFileSync('festman-fresh-schema.sql', 'utf8');

  it('moves only a learner held for that cohort, once its access period is over, and writes off what they owe', () => {
    expect(sql).toContain('OR v_student.original_cohort_id IS DISTINCT FROM p_cohort_id');
    expect(sql).toContain("WHERE c.id = p_cohort_id AND c.cohort_kind = 'bootcamp';");
    expect(sql).toContain('IF v_access_end IS NULL OR v_access_end >= current_date THEN RETURN false; END IF;');
    expect(sql).toContain('UPDATE public.students SET cohort_id=v_alumni, original_cohort_id=NULL WHERE id=p_student_id;');
    expect(sql).toContain('UPDATE public.bootcamp_enrollments SET released_at=now(), updated_at=now()\n   WHERE student_id=p_student_id AND cohort_id=p_cohort_id AND released_at IS NULL;');
    expect(sql).toContain("AND access_status NOT IN ('completed','waived'))");
    expect(sql).toContain("WHERE student_id=p_student_id AND cohort_id=p_cohort_id AND status='pending') THEN");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.graduate_outstanding_student(uuid,uuid) FROM PUBLIC, anon, authenticated;");
  });

  it('claims no overdue notice for a released enrollment', () => {
    expect(sql).toContain('  WHERE e.id = p_enrollment_id\n    AND e.released_at IS NULL\n');
  });

  it('is mirrored in the fresh schema', () => {
    const graduate = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.graduate_outstanding_student'), sql.indexOf('-- A released enrollment is never chased'));
    expect(schema).toContain(graduate.trim());
    expect(schema).toContain('  WHERE e.id = p_enrollment_id\n    AND e.released_at IS NULL  -- migration 263');
  });
});
