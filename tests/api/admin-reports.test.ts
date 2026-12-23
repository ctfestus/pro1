import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/api-auth', () => ({ requireRole: vi.fn(), isAuthError: (v: any) => !!v?.error }));
import { requireRole } from '@/lib/api-auth';
import { makeSupabaseStub } from '../helpers/supabaseStub';
import { GET } from '@/app/api/admin/reports/route';

const mockRole = vi.mocked(requireRole);
const call = () => GET(new NextRequest('http://localhost/api/admin/reports'));
beforeEach(() => vi.clearAllMocks());

describe('GET /api/admin/reports', () => {
  it('is for instructors and admins only', async () => {
    mockRole.mockResolvedValue({ error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) } as any);
    expect((await call()).status).toBe(403);
    expect(mockRole.mock.calls[0][1]).toEqual(['admin', 'instructor']);
  });

  it('returns students, and leaves out completions by anyone who is not a student', async () => {
    mockRole.mockResolvedValue({ user: { id: 'boss' }, role: 'admin', serviceDb: makeSupabaseStub({
      students: { data: [{ id: 's1', full_name: null, email: 'a@example.com', created_at: '2026-12-01T00:00:00Z' }] },
      course_attempts: { data: [
        { student_id: 's1', course_id: 'c1', completed_at: '2026-12-02T00:00:00Z' },
        { student_id: 'teacher', course_id: 'c1', completed_at: '2026-12-02T00:00:00Z' },
      ] },
      courses: { data: [{ id: 'c1', title: 'Excel' }] },
    }) } as any);
    const body = await (await call()).json();
    expect(body.students).toEqual([{ id: 's1', name: 'a@example.com', date: '2026-12-01T00:00:00Z' }]);
    expect(body.completions).toEqual([{ studentId: 's1', courseId: 'c1', date: '2026-12-02T00:00:00Z' }]);
  });
});
