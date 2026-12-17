// The reply to an SQL exercise's business question is reviewed in the voice of the manager who
// asked, and guides the analyst back to their own result instead of handing over the answer. The
// regression this pins: the shared rubric block asked for "the exact change" while the voice asked
// for no answer, and editor previews dropped the sender, so they came back in the marker's voice.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSupabaseStub } from '../helpers/supabaseStub';
import { businessQuestionSender } from '@/lib/business-question';

vi.mock('@/lib/api-auth', () => ({ requireUser: vi.fn(), isAuthError: (value: any) => !!value?.error }));
vi.mock('@/lib/ai-limits-server', async () => {
  const { AI_LIMIT_DEFAULTS } = await import('@/lib/ai-limits');
  return { getAiLimits: async () => AI_LIMIT_DEFAULTS, aiTierFor: async () => 'paid' };
});
vi.mock('@/lib/redis', () => ({ getRedis: () => null }));
vi.mock('@/lib/ai', () => ({ generateJSON: vi.fn() }));

import { requireUser } from '@/lib/api-auth';
import { generateJSON } from '@/lib/ai';
import { POST } from '@/app/api/written-review/route';

const mockGenerateJSON = vi.mocked(generateJSON);

function sqlSlide(from: string, role: string) {
  return {
    id: 'q1', type: 'sql_exercise', question: '<p>Count accounts and customers.</p>',
    sqlExpectedResult: { columns: ['total_accounts', 'unique_customers'], rows: [[55, 38]] },
    businessQuestion: { from, role, message: '<p>Is 55 the right number of customers?</p>', modelAnswer: 'No: 38 customers.', rubric: ['Gives 38 as the number of customers'] },
  };
}

function signIn(questions: unknown[], role = 'student') {
  vi.mocked(requireUser).mockResolvedValue({
    user: { id: 'u1' }, actor: { id: 'u1' }, token: 't',
    getActorDb: () => makeSupabaseStub({ courses: { data: { questions } } }),
    serviceDb: makeSupabaseStub({
      students: { data: { role, cohort_id: null, enrollment_model: null } },
      individual_subscriptions: { data: { status: 'active', current_period_end: '2099-01-01T00:00:00Z' } },
    }) as any,
  } as any);
}

async function promptFor(body: Record<string, unknown>): Promise<string> {
  const res = await POST(new Request('http://localhost/api/written-review', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' },
    body: JSON.stringify({ depth: 'full', studentAnswer: 'Yes, 55 is correct.', ...body }),
  }) as any);
  expect(res.status).toBe(200);
  return String(mockGenerateJSON.mock.calls[0][0]);
}

const target = { reviewTarget: { source: 'course', contentId: 'c1', itemId: 'q1' } };

function expectManagerVoice(prompt: string, sender: string) {
  expect(prompt).toContain(`shown in the thread as "${sender}"`);
  expect(prompt).toContain('Never give the answer away');
  expect(prompt).toContain('where to look again in their own query result');
  // Nothing left that contradicts the voice.
  expect(prompt).not.toContain('the exact change that would meet the criterion');
  expect(prompt).not.toContain('addressed to the student');
  expect(prompt).not.toContain('experienced instructor');
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGenerateJSON.mockResolvedValue({ executiveSummary: 'ok', rubricGrades: [] });
});

describe('business question replies: the manager answers', () => {
  it('reviews a saved slide as its sender, guiding instead of giving the answer', async () => {
    signIn([sqlSlide('Kofi Mensah', 'Head of Analytics')]);
    expectManagerVoice(await promptFor(target), 'Kofi Mensah, Head of Analytics');
  });

  it('falls back to "your manager" when the sender is blank', async () => {
    expect(businessQuestionSender({ from: ' ', role: '' })).toBe('your manager');
    signIn([sqlSlide('', '')]);
    expectManagerVoice(await promptFor(target), 'your manager');
  });

  it('keeps the voice in a staff preview of an unsaved slide', async () => {
    signIn([], 'instructor');
    const prompt = await promptFor({
      question: 'Is 55 the right number of customers?', rubric: ['Gives 38 as the number of customers'],
      replyAs: businessQuestionSender({ from: '', role: 'Head of Analytics' }),
    });
    expectManagerVoice(prompt, 'Head of Analytics');
  });

  it('leaves other written answers in the marker voice', async () => {
    signIn([{ id: 'q1', type: 'written_response', question: 'Why?', rubric: ['Explains why'] }]);
    const prompt = await promptFor(target);
    expect(prompt).not.toContain('VOICE:');
    expect(prompt).toContain('the exact change that would meet the criterion');
  });
});
