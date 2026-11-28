import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabaseStub, type QueryResult } from '../helpers/supabaseStub';

const requireStudentUser = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api-auth', () => ({
  requireStudentUser,
  isAuthError: (value: any) => Boolean(value?.error),
}));

import { GET } from '@/app/api/student/recap/route';

function authAs(tables: Record<string, QueryResult | QueryResult[]>) {
  const me = { id: 'student-a', email: 'ama@example.com' };
  requireStudentUser.mockResolvedValue({ user: me, actor: me, isStudentMode: false, serviceDb: makeSupabaseStub(tables) });
}

const get = (query = '') => GET(new NextRequest(
  `http://localhost/api/student/recap${query}`,
  { headers: { authorization: 'Bearer token' } },
));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('learner recap route', () => {
  it('keeps the preview to instructors and admins', async () => {
    authAs({ students: { data: { role: 'student' }, error: null } });
    const res = await get('?preview=1&preset=year&from=2026-01-01&to=2026-12-31');
    expect(res.status).toBe(403);
  });

  it('shows nothing when the recap is switched off, and is never cached', async () => {
    authAs({ platform_settings: { data: { id: 'default', recap_enabled: false }, error: null } });
    const res = await get();
    expect(await res.json()).toEqual({ recap: null });
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('shows nothing when the setting cannot be read', async () => {
    authAs({ platform_settings: { data: null, error: { message: 'timeout' } } });
    expect(await (await get()).json()).toEqual({ recap: null });
  });
});
