import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireUser: vi.fn(),
}));

import { requireUser } from '@/lib/api-auth';
import { GET } from '@/app/api/opportunities/route';
import { makeSupabaseStub } from '../helpers/supabaseStub';

const mockRequireUser = vi.mocked(requireUser);

const job = (id: string, patch: Record<string, unknown> = {}) => ({
  id, title: 'Analyst', company_name: 'Acme', partner: null, skills: ['SQL'], employment_type: 'full_time',
  work_mode: 'hybrid', location: 'Accra, Ghana', status: 'published', deadline: '2099-01-01', ...patch,
});

function request(query = '') {
  return new NextRequest(`http://localhost/api/opportunities${query}`);
}

function signedIn(byTable: Parameters<typeof makeSupabaseStub>[0]) {
  mockRequireUser.mockResolvedValue({
    user: { id: 'student-1' }, actor: { id: 'student-1' }, isStudentMode: false, token: 't',
    getActorDb: () => ({} as any), serviceDb: makeSupabaseStub(byTable) as any,
  });
}

beforeEach(() => mockRequireUser.mockReset());

describe('/api/opportunities', () => {
  it('needs a signed-in account', async () => {
    mockRequireUser.mockResolvedValue({ error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) });
    expect((await GET(request())).status).toBe(401);
  });

  it('filters by type, arrangement, location and search, and lists every location', async () => {
    signedIn({ job_opportunities: { data: [
      job('a', { title: 'Data Analyst', location: 'Accra, Ghana' }),
      job('b', { title: 'Finance Intern', employment_type: 'internship', work_mode: 'on_site', location: 'Tema, Ghana', skills: ['Excel'] }),
      job('c', { title: 'BI Developer', partner: { name: 'Savannah Logistics' }, work_mode: 'remote', location: 'Remote', skills: ['Power BI'] }),
    ], error: null } });

    const all = await (await GET(request())).json();
    expect(all.jobs.map((j: any) => j.id)).toEqual(['a', 'b', 'c']);
    expect(all.locations).toEqual(['Accra, Ghana', 'Remote', 'Tema, Ghana']);

    expect((await (await GET(request('?type=internship'))).json()).jobs.map((j: any) => j.id)).toEqual(['b']);
    expect((await (await GET(request('?mode=remote'))).json()).jobs.map((j: any) => j.id)).toEqual(['c']);
    expect((await (await GET(request('?location=Accra%2C%20Ghana'))).json()).jobs.map((j: any) => j.id)).toEqual(['a']);
    expect((await (await GET(request('?q=savannah'))).json()).jobs.map((j: any) => j.id)).toEqual(['c']);
    expect((await (await GET(request('?q=excel'))).json()).jobs.map((j: any) => j.id)).toEqual(['b']);
    const narrowed = await (await GET(request('?type=internship'))).json();
    expect(narrowed.locations).toHaveLength(3);
  });

  it('pages twelve at a time', async () => {
    signedIn({ job_opportunities: { data: Array.from({ length: 13 }, (_, i) => job(`j${i}`)), error: null } });
    const first = await (await GET(request())).json();
    expect(first.jobs).toHaveLength(12);
    expect(first.hasMore).toBe(true);
    const second = await (await GET(request('?page=1'))).json();
    expect(second.jobs.map((j: any) => j.id)).toEqual(['j12']);
    expect(second.hasMore).toBe(false);
  });

  it('returns one job with whether it is still open', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({ job_opportunities: [
      { data: job(id, { deadline: '2020-01-01' }), error: null },
      { data: job(id, { status: 'closed' }), error: null },
      { data: job(id), error: null },
    ] });
    expect((await (await GET(request(`?id=${id}`))).json()).open).toBe(false);
    expect((await (await GET(request(`?id=${id}`))).json()).open).toBe(false);
    expect((await (await GET(request(`?id=${id}`))).json()).open).toBe(true);
  });

  it('answers not found for a missing or malformed id', async () => {
    signedIn({ job_opportunities: { data: null, error: null } });
    expect((await GET(request('?id=11111111-2222-3333-4444-555555555555'))).status).toBe(404);
    expect((await GET(request('?id=not-a-uuid'))).status).toBe(404);
  });
});
