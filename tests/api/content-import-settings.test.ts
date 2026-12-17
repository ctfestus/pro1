// A course or virtual experience file carries the settings kept in their own columns (level, tags,
// category, ...). The import writes them, and a sync from an older file that lacks them keeps the
// saved values instead of clearing them.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-auth')>()),
  requireRole: vi.fn(),
}));

vi.mock('@/lib/admin-client', () => ({ adminClient: vi.fn() }));

import { createHmac } from 'crypto';
import { requireRole } from '@/lib/api-auth';
import { adminClient } from '@/lib/admin-client';
import { POST } from '@/app/api/content-import/route';
import { POST as syncPost } from '@/app/api/sync-receive/route';

let inserted: any;
let updated: any;
let existing: any;

function fakeDb() {
  return {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existing }) }) }) }),
      insert: (row: any) => {
        inserted = row;
        return { select: () => ({ single: async () => ({ data: { id: 'new', slug: 'abc' }, error: null }) }) };
      },
      update: (row: any) => {
        updated = row;
        return { eq: async () => ({ error: null }) };
      },
    }),
  };
}

beforeEach(() => {
  inserted = updated = existing = undefined;
  vi.mocked(requireRole).mockResolvedValue({ user: { id: 'u1' }, role: 'instructor', serviceDb: fakeDb() } as any);
  vi.mocked(adminClient).mockReturnValue(fakeDb() as any);
  process.env.PLATFORM_SYNC_KEY = 'test-sync-key';
  process.env.PLATFORM_SYNC_OWNER_ID = 'owner-1';
});

async function syncReceive(payload: unknown) {
  const rawBody = JSON.stringify({ payload });
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', 'test-sync-key').update(`${timestamp}.${rawBody}`).digest('hex');
  const res = await syncPost(new Request('http://localhost/api/sync-receive', {
    method: 'POST',
    headers: { 'x-sync-timestamp': timestamp, 'x-sync-signature': signature },
    body: rawBody,
  }) as any) as unknown as Response;
  return res.status;
}

async function importFile(body: unknown) {
  const res = await POST(new Request('http://localhost/api/content-import', {
    method: 'POST',
    headers: { Authorization: 'Bearer test-token' },
    body: JSON.stringify(body),
  }) as any) as unknown as Response;
  return res.status;
}

describe('content import carries the column settings', () => {
  it('writes the level, tags, tools and category of a course', async () => {
    const status = await importFile({
      exportVersion: 1,
      type: 'course',
      title: 'Course',
      config: {
        isCourse: true, questions: [],
        category: 'Data', difficulty: 'intermediate', tags: ['AI', 'ai', 'Excel'], tools: ['Claude'],
        showAnswers: 'after_quiz', maxAttempts: 3, enableAiTutor: true, lessonTiming: 'before',
      },
    });

    expect(status).toBe(200);
    expect(inserted).toMatchObject({
      category: 'Data', difficulty: 'intermediate', tags: ['AI', 'Excel'], tools: ['Claude'],
      show_answers: 'after_quiz', max_attempts: 3, ai_tutor_enabled: true, lesson_timing: 'before',
    });
  });

  it('writes the tags of a virtual experience', async () => {
    const status = await importFile({
      exportVersion: 1,
      type: 'virtual_experience',
      title: 'VE',
      config: { modules: [], tags: ['Finance'], isShortCourse: true },
    });

    expect(status).toBe(200);
    expect(inserted).toMatchObject({ tags: ['Finance'], is_short_course: true });
  });

  it('keeps the saved settings when a sync file was exported before they existed', async () => {
    existing = { id: 'c1', slug: 'abc' };
    const status = await importFile({
      exportVersion: 1,
      type: 'course',
      mode: 'sync',
      title: 'Course',
      config: { isCourse: true, questions: [] },
    });

    expect(status).toBe(200);
    expect(updated).toBeDefined();
    expect(updated).not.toHaveProperty('tags');
    expect(updated).not.toHaveProperty('difficulty');
    expect(updated).not.toHaveProperty('category');
  });
});

describe('sync receive carries the column settings', () => {
  it('writes the level, tags and category of a pushed course', async () => {
    const status = await syncReceive({
      exportVersion: 1,
      type: 'course',
      title: 'Course',
      config: { isCourse: true, questions: [], category: 'Data', difficulty: 'advanced', tags: ['SQL'] },
    });

    expect(status).toBe(200);
    expect(inserted).toMatchObject({ category: 'Data', difficulty: 'advanced', tags: ['SQL'] });
  });

  it('keeps the saved tags when an older platform pushes a VE without them', async () => {
    existing = { id: 'v1', slug: 'abc', status: 'draft' };
    const status = await syncReceive({
      exportVersion: 1,
      type: 'virtual_experience',
      title: 'VE',
      config: { modules: [] },
    });

    expect(status).toBe(200);
    expect(updated).toBeDefined();
    expect(updated).not.toHaveProperty('tags');
  });
});
