// The reply to an SQL exercise's business question is saved under __reply_<id>. Like a review
// snapshot, a newer reply (higher count) replaces the stored one, so a second try persists.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-auth')>();
  const requireUser = vi.fn();
  return { ...actual, requireUser, requireStudentUser: requireUser };
});

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));

import { requireUser } from '@/lib/api-auth';
import { createClient } from '@supabase/supabase-js';
import { POST } from '@/app/api/course/route';

const mockRequireUser = vi.mocked(requireUser);
const mockCreateClient = vi.mocked(createClient);

const sqlQuestion = { id: 'q1', type: 'sql_exercise', businessQuestion: { from: 'A Manager', message: 'Which one first?' } };

function capturingStub(existingAnswers: Record<string, string>) {
  const writes: any[] = [];
  const supabase = {
    from(table: string) {
      const result = () => {
        if (table === 'courses') {
          return { data: { id: 'course1', user_id: 'owner1', status: 'published', cohort_ids: [], available_to_everyone: true, questions: [sqlQuestion] }, error: null };
        }
        if (table === 'students') return { data: { role: 'student', cohort_id: null }, error: null };
        if (table === 'linkedin_shares') return { data: [], error: null };
        if (table === 'course_attempts') {
          return { data: { id: 'attempt1', current_question_index: 0, answers: existingAnswers, hints_used: [], points: 0, streak: 0 }, error: null };
        }
        return { data: null, error: null };
      };
      const builder: any = {
        select: () => builder, eq: () => builder, is: () => builder, not: () => builder,
        order: () => builder, limit: () => builder, contains: () => builder,
        insert: (payload: unknown) => { writes.push({ table, payload }); return builder; },
        update: (payload: unknown) => { writes.push({ table, payload }); return builder; },
        single: () => Promise.resolve(result()),
        maybeSingle: () => Promise.resolve(result()),
        then: (res: any, rej: any) => Promise.resolve(result()).then(res, rej),
      };
      return builder;
    },
  };
  return { supabase, writes };
}

async function saveReply(existing: Record<string, string>, reply: Record<string, unknown>) {
  const { supabase, writes } = capturingStub(existing);
  mockRequireUser.mockResolvedValue({ user: { id: 'student1', email: 's@example.com' }, serviceDb: supabase, token: 't' } as any);
  mockCreateClient.mockReturnValue(supabase as any);
  await POST(new Request('http://localhost/api/course', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify({ action: 'save-progress', course_id: 'course1', answers: { __reply_q1: JSON.stringify(reply) } }),
  }) as any);
  const update = writes.find(w => w.table === 'course_attempts');
  return JSON.parse(update.payload.answers.__reply_q1);
}

beforeEach(() => {
  mockRequireUser.mockReset();
  mockCreateClient.mockReset();
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
});

describe('POST /api/course save-progress: business question replies', () => {
  it('stores a first reply', async () => {
    const saved = await saveReply({}, { count: 1, reviews: 1, answerText: 'Send Money first.' });
    expect(saved.answerText).toBe('Send Money first.');
  });

  it('replaces the stored reply with a newer one', async () => {
    const older = JSON.stringify({ count: 1, reviews: 1, answerText: 'Withdraw first.' });
    const saved = await saveReply({ __reply_q1: older }, { count: 2, reviews: 2, answerText: 'Send Money first.' });
    expect(saved.answerText).toBe('Send Money first.');
  });

  it('keeps the stored reply when an older tab sends a stale one', async () => {
    const newer = JSON.stringify({ count: 2, reviews: 2, answerText: 'Send Money first.' });
    const saved = await saveReply({ __reply_q1: newer }, { count: 1, reviews: 1, answerText: 'Withdraw first.' });
    expect(saved.answerText).toBe('Send Money first.');
  });
});
