import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireRole: vi.fn(),
}));

import { requireRole } from '@/lib/api-auth';
import { POST, PUT } from '@/app/api/partners/jobs/route';

const mockRequireRole = vi.mocked(requireRole);

const FUTURE = '2099-01-30';

const body = (patch: Record<string, unknown> = {}) => ({
  partner_id: null,
  company_name: 'Volta Shared Services',
  title: 'Finance Intern',
  employment_type: 'internship',
  work_mode: 'on_site',
  location: 'Tema, Ghana',
  deadline: FUTURE,
  description: 'A six-month internship.',
  responsibilities: 'Reconcile accounts',
  skills: ['Excel'],
  apply_method: 'link',
  apply_to: 'https://voltashared.com/careers',
  ...patch,
});

function request(method: string, payload: unknown) {
  return new Request('http://localhost/api/partners/jobs', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }) as any;
}

/** Records what the route writes to job_opportunities, and answers partner lookups. */
function fakeDb(partner: { name: string } | null = null, current = { deadline: '2099-01-01' }) {
  const writes: { op: string; row: Record<string, unknown> }[] = [];
  const chain = (result: unknown) => {
    const builder: any = {
      select: () => builder, eq: () => builder, order: () => builder,
      single: () => Promise.resolve({ data: result, error: null }),
      maybeSingle: () => Promise.resolve({ data: result, error: null }),
    };
    return builder;
  };
  const db = {
    from(table: string) {
      if (table === 'partners') return chain(partner);
      return {
        select: () => chain(current),
        insert(row: Record<string, unknown>) { writes.push({ op: 'insert', row }); return chain({ id: 'job-1', ...row }); },
        update(row: Record<string, unknown>) { writes.push({ op: 'update', row }); return chain({ id: 'job-1', ...row }); },
      };
    },
  };
  return { db, writes };
}

function asStaff(db: unknown) {
  mockRequireRole.mockResolvedValue({
    user: { id: 'staff-1' }, actor: { id: 'staff-1' }, isStudentMode: false, role: 'instructor', token: 't',
    getActorDb: () => ({} as any), serviceDb: db as any,
  });
}

beforeEach(() => mockRequireRole.mockReset());

describe('/api/partners/jobs', () => {
  it('only lets admins and instructors write', async () => {
    mockRequireRole.mockResolvedValue({ error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) });
    expect((await POST(request('POST', body()))).status).toBe(403);
    expect(mockRequireRole.mock.calls[0][1]).toEqual(['admin', 'instructor']);
  });

  it('publishes an external job straight away', async () => {
    const { db, writes } = fakeDb();
    asStaff(db);
    const res = await POST(request('POST', body()));
    expect(res.status).toBe(200);
    expect(writes[0].row).toMatchObject({
      status: 'published', created_by: 'staff-1', partner_id: null, company_name: 'Volta Shared Services',
      application_url: 'https://voltashared.com/careers', application_email: null,
    });
  });

  it('keeps the editor formatting and strips anything else from the rich text', async () => {
    const { db, writes } = fakeDb();
    asStaff(db);
    const res = await POST(request('POST', body({
      description: '<p onclick="steal()">Join <b>us</b></p><script>steal()</script>',
      responsibilities: '<ul><li>Reconcile</li></ul><img src="https://evil.example/x.png">',
      qualifications: '<p><br></p>',
    })));
    expect(res.status).toBe(200);
    expect(writes[0].row).toMatchObject({
      description: '<p>Join <b>us</b></p>', responsibilities: '<ul><li>Reconcile</li></ul>', qualifications: null,
    });
  });

  it('names a partner job after the partner, whatever the form says', async () => {
    const { db, writes } = fakeDb({ name: 'Adinkra Microfinance' });
    asStaff(db);
    const res = await POST(request('POST', body({ partner_id: 'p1', company_name: 'Something else' })));
    expect(res.status).toBe(200);
    expect(writes[0].row).toMatchObject({ partner_id: 'p1', company_name: 'Adinkra Microfinance' });
  });

  it('refuses a link that is not https, and writes nothing', async () => {
    const { db, writes } = fakeDb();
    asStaff(db);
    const res = await POST(request('POST', body({ apply_to: 'http://voltashared.com/careers' })));
    expect(res.status).toBe(400);
    expect(writes).toHaveLength(0);
  });

  it('refuses a past deadline on a new job', async () => {
    const { db } = fakeDb();
    asStaff(db);
    expect((await POST(request('POST', body({ deadline: '2020-01-01' })))).status).toBe(400);
  });

  it('closes and reopens a job by status alone', async () => {
    const { db, writes } = fakeDb();
    asStaff(db);
    expect((await PUT(request('PUT', { id: 'job-1', status: 'closed' }))).status).toBe(200);
    expect(writes[0]).toEqual({ op: 'update', row: { status: 'closed' } });
    expect((await PUT(request('PUT', { id: 'job-1', status: 'archived' }))).status).toBe(400);
    expect((await PUT(request('PUT', { id: 'job-1', status: 'published' }))).status).toBe(200);
    expect(writes[1]).toEqual({ op: 'update', row: { status: 'published' } });
  });

  it('will not reopen a job whose deadline has passed', async () => {
    const { db, writes } = fakeDb(null, { deadline: '2020-01-01' });
    asStaff(db);
    const res = await PUT(request('PUT', { id: 'job-1', status: 'published' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/new deadline/);
    expect(writes).toHaveLength(0);
  });

  it('checks a full edit like a new job, except for a deadline already past', async () => {
    const { db, writes } = fakeDb();
    asStaff(db);
    expect((await PUT(request('PUT', { id: 'job-1', ...body({ deadline: '2020-01-01' }) }))).status).toBe(200);
    expect(writes[0].row).toMatchObject({ deadline: '2020-01-01' });
    expect(writes[0].row).not.toHaveProperty('status');
  });
});
