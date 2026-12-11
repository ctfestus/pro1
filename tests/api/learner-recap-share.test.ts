import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabaseStub, type QueryResult } from '../helpers/supabaseStub';

const requireStudentUser = vi.hoisted(() => vi.fn());
const loadRecap = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api-auth', () => ({
  requireStudentUser,
  isAuthError: (value: any) => Boolean(value?.error),
}));
vi.mock('@/lib/learner-recap-data', () => ({ loadRecap }));
const createClient = vi.hoisted(() => vi.fn());
vi.mock('@supabase/supabase-js', () => ({ createClient }));

import { DELETE, GET, POST } from '@/app/api/student/recap/share/route';
import { getSharedRecap, isShareCode, newShareCode } from '@/lib/recap-share';

const empty = { courseCount: 0, courses: [], experiences: [], paths: [], certCount: 0, assignmentCount: 0 };

function authAs(tables: Record<string, QueryResult | QueryResult[]>, studentMode = false) {
  const me = { id: 'student-a', email: 'ama@example.com' };
  requireStudentUser.mockResolvedValue({ user: me, actor: me, isStudentMode: studentMode, serviceDb: makeSupabaseStub(tables) });
}
const req = (method: string, query = '') => new NextRequest(`http://localhost/api/student/recap/share${query}`, { method, headers: { authorization: 'Bearer token' } });
// The default full-year recap shows in December.
const showing = { platform_settings: { data: { id: 'default' }, error: null } };

beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T10:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });

describe('recap share links', () => {
  it('cannot be made, read or removed in Student Mode', async () => {
    authAs(showing, true);
    expect((await POST(req('POST'))).status).toBe(403);
    expect((await GET(req('GET'))).status).toBe(403);
    expect((await DELETE(req('DELETE', '?code=ama-abcdefgh'))).status).toBe(403);
  });

  it('has no link while the recap is not showing', async () => {
    authAs({ platform_settings: { data: { id: 'default', recap_enabled: false }, error: null } });
    expect(await (await GET(req('GET'))).json()).toEqual({ code: null });
    expect((await POST(req('POST'))).status).toBe(404);
  });

  it('will not share an empty recap', async () => {
    authAs({ ...showing, students: { data: { full_name: 'Ama Mensah' }, error: null }, recap_shares: { data: null, error: null } });
    loadRecap.mockResolvedValue(empty);
    expect((await POST(req('POST'))).status).toBe(400);
  });

  it('keeps the same link when the learner shares again', async () => {
    authAs({ ...showing, students: { data: { full_name: 'Ama Mensah' }, error: null }, recap_shares: { data: { code: 'ama-k7m2p9qd' }, error: null } });
    loadRecap.mockResolvedValue({ ...empty, courseCount: 3 });
    expect(await (await POST(req('POST'))).json()).toEqual({ code: 'ama-k7m2p9qd' });
  });

  it('makes a new link for a first share', async () => {
    authAs({ ...showing, students: { data: { full_name: 'Ama Mensah' }, error: null }, recap_shares: [{ data: null, error: null }, { data: null, error: null }] });
    loadRecap.mockResolvedValue({ ...empty, courseCount: 3 });
    const { code } = await (await POST(req('POST'))).json();
    expect(code).toMatch(/^ama-[a-z2-9]{8}$/);
  });
});

describe('share codes', () => {
  it('start with the first name and cannot be guessed from it', () => {
    const a = newShareCode('Ama Mensah'), b = newShareCode('Ama Mensah');
    expect(a).toMatch(/^ama-[a-z2-9]{8}$/);
    expect(a).not.toBe(b);
    expect(isShareCode(a)).toBe(true);
    expect(newShareCode('')).toMatch(/^[a-z2-9]{8}$/);
    expect(isShareCode('../etc')).toBe(false);
  });
});

describe('a shared recap link', () => {
  const row = { student_id: 'student-a', period_from: '2026-01-01', period_to: '2026-12-31', learner_name: 'Ama Mensah',
    recap: { ...empty, period: { preset: 'year', from: '2026-01-01', to: '2026-12-31' }, experiences: ['Analyst'], paths: ['Data Analyst'] } };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'key';
    createClient.mockReturnValue(makeSupabaseStub({ recap_shares: { data: row, error: null } }));
  });

  it('shows the learner\'s recap as it is now, for the period the link was made for', async () => {
    const live = { ...empty, courses: [{ title: 'SQL', score: 90, image: 'https://img/cover.jpg', level: '', tags: [], tools: [] }] };
    loadRecap.mockResolvedValue(live);
    const shared = await getSharedRecap('ama-k7m2p9qd');
    expect(loadRecap).toHaveBeenCalledWith(expect.anything(), 'student-a', { preset: 'year', from: '2026-01-01', to: '2026-12-31' });
    expect(shared).toEqual({ recap: live, name: 'Ama Mensah' });
  });

  it('falls back to the copy saved with the link when the records cannot be read', async () => {
    loadRecap.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const shared = await getSharedRecap('ama-k7m2p9qd');
    expect(shared?.recap.experiences).toEqual([{ title: 'Analyst', image: '', level: '', tags: [], tools: [], industry: '' }]);
    expect(shared?.recap.paths).toEqual([{ title: 'Data Analyst', tools: [], items: [] }]);
  });

  it('is nothing for a code that is not one', async () => {
    expect(await getSharedRecap('../etc')).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });
});
