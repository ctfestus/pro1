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

import { DELETE, GET, POST } from '@/app/api/student/recap/share/route';
import { isShareCode, newShareCode } from '@/lib/recap-share';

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
