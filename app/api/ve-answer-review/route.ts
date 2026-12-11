
import { requireUser, isAuthError } from '@/lib/api-auth';
import { generateJSON } from '@/lib/ai';
import { REVIEW_GRADING_INSTRUCTIONS, reviewSchema, rubricInstructions } from '@/lib/review-instructions';
import { collectRubricGrades, rubricPassRate } from '@/lib/review-gate';
import { reviewMinScore } from '@/lib/review-target';
import { NextRequest, NextResponse } from 'next/server';
import { AiConfigurationError, aiConfigurationResponse } from '@/lib/ai/errors';
import { getRedis } from '@/lib/redis';
import { chargeAiFeature, refundAiFeature, type AiFeatureCharge } from '@/lib/ai-feature-gate';
import { readBoundedJson } from '@/lib/bounded-json';
import type { AuthedUser } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Max length of a written answer we send to the model (HTML stripped). Keep the client-side
// caps/counters in the VE players (VirtualExperienceTaker, AssignmentExperiencePlayer) in sync.
const MAX_ANSWER_CHARS = 2000;
// Hard cap on the raw (pre-strip) answer string. Rich text carries markup, so allow headroom
// over MAX_ANSWER_CHARS, but bound it so a huge payload cannot be stripped down under the limit
// and consume server memory in the process.
const MAX_RAW_ANSWER_CHARS = 20000;
// Ceiling on the whole request body in raw bytes - enforced by the bounded stream reader (and by a
// Content-Length fast-path when present). Generous vs. the raw answer cap + JSON overhead so a
// legitimate max-length answer is never falsely rejected, but far tighter than any platform limit.
const MAX_BODY_BYTES = 128 * 1024;

const VE_COLUMNS = 'user_id, modules, company, role, industry';

async function checkRateLimit(auth: AuthedUser): Promise<AiFeatureCharge> {
  // Fails closed. This route spends a metered AI quota, so a limiter that cannot be reached must
  // not silently become no limiter at all -- an outage is exactly when an unbounded bill would be
  // run up.
  return chargeAiFeature(auth, getRedis(), 'veAnswers', {
    unavailableMessage: 'AI review is unavailable right now. Please try again shortly.',
  });
}


const PASS_MARK = 60;

// Without criteria: a verdict, the score, and what worked and what to change as separate parts,
// so the student reads a structured result rather than one block of text.
const responseSchema = {
  type: 'object',
  properties: {
    score:       { type: 'number' },
    feedback:    { type: 'string' },
    strength:    { type: 'string' },
    improvement: { type: 'string' },
  },
  required: ['score', 'feedback', 'strength', 'improvement'],
};

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isAuthError(auth)) return auth.error;

  // Note: the daily rate limit is consumed later, once the request is validated and authorized,
  // so an oversized or invalid attempt never costs the student one of their reviews.

  // Content-Length is a cheap early reject when present; the bounded read below is the real,
  // platform-independent guarantee (chunked requests omit Content-Length, so this alone is not
  // enough - it just avoids opening the stream for an obviously over-large declared body).
  const declaredBytes = Number(req.headers.get('content-length') || 0);
  if (declaredBytes > MAX_BODY_BYTES) {
    return NextResponse.json({ error: `Answer must be ${MAX_ANSWER_CHARS} characters or fewer.` }, { status: 413 });
  }

  const parsed = await readBoundedJson(req, MAX_BODY_BYTES);
  if (parsed.status === 'too_large') {
    return NextResponse.json({ error: `Answer must be ${MAX_ANSWER_CHARS} characters or fewer.` }, { status: 413 });
  }
  if (parsed.status === 'bad_json') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const body = parsed.body;
  const veId  = typeof body?.veId === 'string' ? body.veId : '';
  const reqId = typeof body?.reqId === 'string' ? body.reqId : '';

  // Reject an oversized raw payload before stripping, so huge markup cannot be collapsed under
  // the limit at the cost of processing it in memory.
  const rawAnswer = typeof body?.studentAnswer === 'string' ? body.studentAnswer : '';
  if (rawAnswer.length > MAX_RAW_ANSWER_CHARS) {
    return NextResponse.json({ error: `Answer must be ${MAX_ANSWER_CHARS} characters or fewer.` }, { status: 400 });
  }

  // Strip HTML tags so the AI evaluates the actual text, not markup
  const studentAnswer = rawAnswer.replace(/<[^>]*>/g, '').trim();

  if (!veId || !reqId) {
    return NextResponse.json({ error: 'veId and reqId are required.' }, { status: 400 });
  }
  if (!studentAnswer) {
    return NextResponse.json({ error: 'No answer submitted.' }, { status: 400 });
  }
  if (studentAnswer.length > MAX_ANSWER_CHARS) {
    return NextResponse.json({ error: `Answer must be ${MAX_ANSWER_CHARS} characters or fewer.` }, { status: 400 });
  }

  // Authoritative grading context: the question, rubric, and expected answer
  // all come from the VE row, never from the request body. First read under
  // the caller's own RLS (standalone-player parity); if that yields nothing,
  // fall back to the assignment-embed access check, mirroring
  // /api/ve-for-assignment.
  let ve: any = (await auth.getActorDb()
    .from('virtual_experiences').select(VE_COLUMNS).eq('id', veId).maybeSingle()).data;

  if (!ve) {
    const svc = auth.serviceDb;
    const { data: veSvc } = await svc
      .from('virtual_experiences').select(VE_COLUMNS).eq('id', veId).maybeSingle();
    if (!veSvc) return NextResponse.json({ error: 'Not found.' }, { status: 404 });

    let allowed = veSvc.user_id === auth.user.id;
    if (!allowed) {
      const { data: caller } = await svc
        .from('students').select('role, cohort_id').eq('id', auth.user.id).maybeSingle();
      if (caller?.role === 'admin' || caller?.role === 'instructor') {
        allowed = true;
      } else {
        const [{ data: assignments }, { data: memberships }] = await Promise.all([
          svc.from('assignments').select('cohort_ids, group_ids')
            .eq('status', 'published').eq('config->>ve_form_id', veId),
          svc.from('group_members').select('group_id').eq('student_id', auth.user.id),
        ]);
        const myGroups = new Set((memberships ?? []).map((m: any) => m.group_id as string));
        allowed = (assignments ?? []).some((a: any) =>
          (caller?.cohort_id && (a.cohort_ids ?? []).includes(caller.cohort_id)) ||
          (a.group_ids ?? []).some((g: string) => myGroups.has(g)));
      }
    }
    if (!allowed) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    ve = veSvc;
  }

  // Locate the requirement being graded; only AI-review questions qualify.
  let target: any = null;
  let moduleTitle = '';
  let lessonTitle = '';
  for (const m of (Array.isArray(ve.modules) ? ve.modules : [])) {
    for (const les of (Array.isArray(m?.lessons) ? m.lessons : [])) {
      for (const r of (Array.isArray(les?.requirements) ? les.requirements : [])) {
        if (r?.id === reqId) { target = r; moduleTitle = m?.title || ''; lessonTitle = les?.title || ''; }
      }
    }
  }
  if (!target || !target.aiReview) {
    return NextResponse.json({ error: 'Question not found.' }, { status: 404 });
  }

  const { company, role, industry } = ve;
  const question = target.label;
  const description = target.description;
  const context = target.context;
  const rubric = target.rubric;
  const expectedAnswer = target.expectedAnswer;

  const roleLine    = (role && company) ? `${role} at ${company}` : role || company || 'a professional';
  const taskLabel   = question || description || 'this task';
  const lessonLine  = [moduleTitle, lessonTitle].filter(Boolean).join(' > ');

  // The step's own pass score; 60 when the instructor left it blank.
  // A chart makeover's minScore is the share of its checks needed, not a headline score: its headline
  // is held to the default mark.
  const passMark = target.type === 'chart_makeover' ? PASS_MARK : (reviewMinScore(target) ?? PASS_MARK);
  const criteria: string[] = Array.isArray(rubric) ? rubric.filter(c => typeof c === 'string' && c.trim()).map((c: string) => c.trim()) : [];
  const contextLine  = context       ? `Context: ${context}` : '';
  const modelLine    = expectedAnswer ? `Strong answer covers: ${expectedAnswer}` : '';
  const extras       = [contextLine, modelLine].filter(Boolean).join('\n');

  // With criteria the review is a verdict per criterion, the same as the other AI reviews; the score
  // is worked out from them. Without, a verdict, a strength and the one change that would help most.
  const instructions = criteria.length > 0
    ? rubricInstructions(criteria, 'the part of the answer, e.g. "Second sentence"')
    : `Return:
- score: 0-100 (${passMark}+ passes).
- feedback: one sentence giving your overall verdict on the response.
- strength: one sentence naming one specific thing the response does well, pointing to what they wrote. Return "" if there is nothing.
- improvement: one sentence saying precisely what to add or change, and why it matters on the job. Return "" when the response needs no change.`;

  const prompt = `You are a senior ${roleLine}${industry ? ` in ${industry}` : ''}. A junior team member has submitted a written response as part of their work experience${lessonLine ? ` (${lessonLine})` : ''}.

Task: ${taskLabel}
${extras ? `\n${extras}\n` : ''}
Their response: "${studentAnswer}"

${instructions}

Rules:
- Be direct. Reference what they actually wrote, not generic advice.
- No preamble or filler phrases ("great effort", "however", "it's worth noting"). Do not start with their name.

${REVIEW_GRADING_INSTRUCTIONS}`;

  // Consume the daily quota only now: the request is valid and the caller is authorized for a
  // real review, so a rejected attempt above never spent one of the student's ten.
  const charge = await checkRateLimit(auth);
  if (charge.response) return charge.response;

  try {
    const parsed = await generateJSON(prompt, criteria.length > 0 ? reviewSchema({ hasRubric: true }) : responseSchema, { feature: 've-answer-review', usageContext: { operation: 've-answer-review' }, temperature: 0.4 });
    // Passing is read off the score, so the verdict can never disagree with the number beside it.
    if (criteria.length > 0) {
      const { grades } = collectRubricGrades(criteria, parsed?.rubricGrades);
      const score = Math.round(rubricPassRate(grades, criteria) ?? 0);
      return NextResponse.json({ passed: score >= passMark, score, minScore: passMark, feedback: String(parsed?.executiveSummary ?? ''), rubricGrades: grades });
    }
    const score = typeof parsed.score === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.score))) : 0;
    return NextResponse.json({
      passed: score >= passMark,
      score,
      minScore: passMark,
      feedback: String(parsed.feedback ?? ''),
      strength: String(parsed.strength ?? ''),
      improvement: String(parsed.improvement ?? ''),
    });
  } catch (err: any) {
    console.error('[ve-answer-review]', err);
    // The review never happened, so it should not have cost them an attempt.
    if (charge.receipt) await refundAiFeature(charge.receipt);
    if (err instanceof AiConfigurationError) return aiConfigurationResponse();
    return NextResponse.json({ error: 'AI review failed. Please try again.' }, { status: 500 });
  }
}
