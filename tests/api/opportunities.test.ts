import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireUser: vi.fn(),
  requireStudentUser: vi.fn(),
}));

vi.mock('@/lib/admin-client', () => ({ adminClient: vi.fn() }));

import { requireStudentUser } from '@/lib/api-auth';
import { adminClient } from '@/lib/admin-client';
import { GET } from '@/app/api/opportunities/route';
import { makeSupabaseStub } from '../helpers/supabaseStub';

const mockRequireUser = vi.mocked(requireStudentUser);
const mockAdminClient = vi.mocked(adminClient);

const job = (id: string, patch: Record<string, unknown> = {}) => ({
  id, title: 'Analyst', company_name: 'Acme', partner: null, skills: ['SQL'], employment_type: 'full_time',
  work_mode: 'hybrid', location: 'Accra, Ghana', status: 'published', deadline: '2099-01-01',
  application_url: 'https://acme.com/jobs/1', application_email: null, search_text: 'analyst\nacme\nsql', ...patch,
});

/** A signed-in caller sends a bearer token; a visitor sends none. */
function request(query = '', token = true) {
  return new NextRequest(`http://localhost/api/opportunities${query}`, token ? { headers: { Authorization: 'Bearer t' } } : undefined);
}

function asStudent() {
  mockRequireUser.mockResolvedValue({
    user: { id: 'student-1' }, actor: { id: 'student-1' }, isStudentMode: false, token: 't',
    getActorDb: () => ({} as any), serviceDb: {} as any,
  });
}

/** A student with nothing finished or started, for the match a signed-in job lookup works out. */
const NOTHING_LEARNED = {
  courses: { data: [], count: 0, error: null },
  course_attempts: { data: [], error: null },
  guided_project_attempts: { data: [], error: null },
  learning_path_progress: { data: [], error: null },
  certification_attempts: { data: [], error: null },
  students: { data: null, error: null },
};

function signedIn(byTable: Parameters<typeof makeSupabaseStub>[0]) {
  asStudent();
  mockAdminClient.mockReturnValue(makeSupabaseStub(byTable) as any);
}

/** A job table that applies the filters and range the route asks for, as the database would. */
function fakeTable(rows: Record<string, any>[]) {
  const ranges: [number, number][] = [];
  const query = () => {
    let out = [...rows];
    let span: [number, number] | null = null;
    const builder: any = {
      select: () => builder,
      eq: (col: string, v: unknown) => { out = out.filter(r => r[col] === v); return builder; },
      gte: (col: string, v: string) => { out = out.filter(r => r[col] >= v); return builder; },
      ilike: (col: string, pattern: string) => {
        const needle = pattern.replace(/^%|%$/g, '').toLowerCase();
        out = out.filter(r => String(r[col]).toLowerCase().includes(needle));
        return builder;
      },
      order: () => builder,
      range: (from: number, to: number) => { span = [from, to]; ranges.push(span); return builder; },
      then: (resolve: (v: unknown) => void) => resolve({ data: span ? out.slice(span[0], span[1] + 1) : out, error: null }),
    };
    return builder;
  };
  return { db: { from: () => query() }, ranges };
}

function signedInWith(table: ReturnType<typeof fakeTable>) {
  asStudent();
  mockAdminClient.mockReturnValue(table.db as any);
}

beforeEach(() => { mockRequireUser.mockReset(); mockAdminClient.mockReset(); });

describe('/api/opportunities', () => {
  it('shows jobs to visitors, without where to apply', async () => {
    mockAdminClient.mockReturnValue(fakeTable([job('a')]).db as any);
    const list = await (await GET(request('', false))).json();
    expect(list.signedIn).toBe(false);
    expect(list.jobs[0]).toMatchObject({ id: 'a', application_url: null, application_email: null });
    expect(mockRequireUser).not.toHaveBeenCalled();

    const id = '11111111-2222-3333-4444-555555555555';
    mockAdminClient.mockReturnValue(makeSupabaseStub({ job_opportunities: { data: job(id), error: null } }) as any);
    const one = await (await GET(request(`?id=${id}`, false))).json();
    expect(one).toMatchObject({ open: true, signedIn: false, job: { application_url: null } });
  });

  it('treats a token that does not check out as a visitor', async () => {
    mockRequireUser.mockResolvedValue({ error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) });
    mockAdminClient.mockReturnValue(fakeTable([job('a')]).db as any);
    const list = await (await GET(request())).json();
    expect(list.signedIn).toBe(false);
    expect(list.jobs[0].application_url).toBeNull();
  });

  it('gives a signed-in student where to apply', async () => {
    signedInWith(fakeTable([job('a')]));
    const list = await (await GET(request())).json();
    expect(list.signedIn).toBe(true);
    expect(list.jobs[0].application_url).toBe('https://acme.com/jobs/1');
  });

  it('filters by type, arrangement, location and search in the query, and lists every location', async () => {
    const table = fakeTable([
      job('a', { title: 'Data Analyst', search_text: 'data analyst\nacme\nsql' }),
      job('b', { employment_type: 'internship', work_mode: 'on_site', location: 'Tema, Ghana', search_text: 'finance intern\nvolta\nexcel' }),
      job('c', { work_mode: 'remote', location: 'Remote', search_text: 'bi developer\nsavannah logistics\npower bi' }),
      job('d', { status: 'closed', location: 'Kumasi, Ghana' }),
      job('e', { deadline: '2020-01-01', location: 'Kumasi, Ghana' }),
    ]);
    signedInWith(table);

    const all = await (await GET(request())).json();
    expect(all.jobs.map((j: any) => j.id)).toEqual(['a', 'b', 'c']);
    expect(all.locations).toEqual(['Accra, Ghana', 'Remote', 'Tema, Ghana']);

    const ids = async (query: string) => (await (await GET(request(query))).json()).jobs.map((j: any) => j.id);
    expect(await ids('?type=internship')).toEqual(['b']);
    expect(await ids('?mode=remote')).toEqual(['c']);
    expect(await ids('?location=Accra%2C%20Ghana')).toEqual(['a']);
    expect(await ids('?q=Savannah')).toEqual(['c']);
    expect(await ids('?q=excel')).toEqual(['b']);
    expect(await ids('?q=%25')).toEqual(['a', 'b', 'c']);
    expect((await (await GET(request('?type=internship'))).json()).locations).toHaveLength(3);
  });

  it('pages twelve at a time in the query', async () => {
    const table = fakeTable(Array.from({ length: 13 }, (_, i) => job(`j${i}`)));
    signedInWith(table);
    const first = await (await GET(request())).json();
    expect(first.jobs).toHaveLength(12);
    expect(first.hasMore).toBe(true);
    const second = await (await GET(request('?page=1'))).json();
    expect(second.jobs.map((j: any) => j.id)).toEqual(['j12']);
    expect(second.hasMore).toBe(false);
    expect(table.ranges).toContainEqual([12, 24]);
  });

  it('returns one job with whether it is still open', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({ ...NOTHING_LEARNED, job_opportunities: [
      { data: job(id, { deadline: '2020-01-01' }), error: null },
      { data: job(id, { status: 'closed' }), error: null },
      { data: job(id), error: null },
    ] });
    const expired = await (await GET(request(`?id=${id}`))).json();
    expect(expired.open).toBe(false);
    expect(expired.job.application_url).toBeNull();
    expect(expired.job.application_email).toBeNull();
    expect((await (await GET(request(`?id=${id}`))).json()).open).toBe(false);
    const live = await (await GET(request(`?id=${id}`))).json();
    expect(live.open).toBe(true);
    expect(live.job.application_url).toBe('https://acme.com/jobs/1');
  });

  it('tells a signed-in student how their learning matches the job', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({
      ...NOTHING_LEARNED,
      job_opportunities: { data: job(id, { skills: ['SQL', 'Power BI'] }), error: null },
      courses: [
        { data: [
          { id: 'c1', title: 'SQL Basics', slug: 'sql-basics', tags: ['SQL'], tools: [] },
          { id: 'c2', title: 'Power BI Essentials', slug: 'pbi', tags: [], tools: ['Power BI'] },
        ], count: 2, error: null },
        { data: [{ id: 'c2', questions: [] }], error: null },
      ],
      course_attempts: [
        { data: [{ course_id: 'c1' }], error: null },
        { data: [{ course_id: 'c2', answers: {}, updated_at: '2026-12-01' }], error: null },
      ],
    });
    const body = await (await GET(request(`?id=${id}`))).json();
    expect(body.match.level).toBe('medium');
    expect(body.match.skills[0].shown).toEqual({ kind: 'course', title: 'SQL Basics', href: '/sql-basics?catalogueType=course' });
    expect(body.match.skills[1].learn).toEqual({ title: 'Power BI Essentials', href: '/pbi?catalogueType=course', progress: 0 });
  });

  it('uses the profile for skills and education', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({
      ...NOTHING_LEARNED,
      job_opportunities: { data: job(id, { skills: ['SQL', 'Python'], min_education: 'bachelor' }), error: null },
      students: { data: {
        skills: ['Python'],
        work_experience: [{ title: 'Data Intern', company: 'Adinkra', description: 'Weekly SQL reports' }],
        portfolio_items: [],
        education: [{ degree: 'BSc', field: 'Economics', school: 'University of Ghana', current: false }],
      }, error: null },
    });
    const body = await (await GET(request(`?id=${id}`))).json();
    expect(body.match.skills.map((s: any) => s.shown?.kind)).toEqual(['work', 'profile']);
    expect(body.match.education).toEqual({ required: 'bachelor', status: 'met', entry: 'BSc Economics, University of Ghana' });
    expect(body.match.profileEmpty).toBe(false);
  });

  it('compares education for a job that lists no skills', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({
      job_opportunities: { data: job(id, { skills: [], min_education: 'bachelor' }), error: null },
      students: { data: { education: [{ degree: 'HND', field: 'Accounting', school: 'ATU', current: false }] }, error: null },
    });
    const body = await (await GET(request(`?id=${id}`))).json();
    expect(body.match.level).toBeNull();
    expect(body.match.education).toEqual({ required: 'bachelor', status: 'below', entry: 'HND Accounting, ATU' });
  });

  it('reads course progress only for a started course the match suggests', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({
      ...NOTHING_LEARNED,
      job_opportunities: { data: job(id, { skills: ['Power BI'] }), error: null },
      courses: [
        { data: [{ id: 'c2', title: 'Power BI Essentials', slug: 'pbi', tags: [], tools: ['Power BI'] }], count: 1, error: null },
        { data: [{ id: 'c2', questions: [{ id: 'q1' }, { id: 'q2' }] }], error: null },
      ],
      course_attempts: [
        { data: [], error: null },
        { data: [{ course_id: 'c2' }, { course_id: 'other' }], error: null },
        { data: [{ course_id: 'c2', answers: {}, updated_at: '2026-12-01' }], error: null },
      ],
    });
    const body = await (await GET(request(`?id=${id}`))).json();
    expect(body.match.skills[0].learn).toEqual({ title: 'Power BI Essentials', href: '/pbi?catalogueType=course', progress: 0 });
  });

  it('opens the job without a match when the match cannot be worked out', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    signedIn({ ...NOTHING_LEARNED, job_opportunities: { data: job(id), error: null }, course_attempts: { data: null, error: { message: 'down' } } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const body = await (await GET(request(`?id=${id}`))).json();
    expect(body.job.id).toBe(id);
    expect(body.match).toBeNull();
  });

  it('gives a visitor no match', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    mockAdminClient.mockReturnValue(makeSupabaseStub({ job_opportunities: { data: job(id), error: null } }) as any);
    const body = await (await GET(request(`?id=${id}`, false))).json();
    expect(body.signedIn).toBe(false);
    expect(body.match).toBeNull();
  });

  it('answers not found for a missing or malformed id', async () => {
    signedIn({ job_opportunities: { data: null, error: null } });
    expect((await GET(request('?id=11111111-2222-3333-4444-555555555555'))).status).toBe(404);
    expect((await GET(request('?id=not-a-uuid'))).status).toBe(404);
  });
});
