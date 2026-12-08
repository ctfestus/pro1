import { requireUser, isAuthError } from '@/lib/api-auth';
import { generateJSON } from '@/lib/ai';
import { resolveReviewItem, reviewMinScore, reviewTask } from '@/lib/review-target';
import { NextRequest, NextResponse } from 'next/server';
import { AiConfigurationError, aiConfigurationResponse } from '@/lib/ai/errors';
import { getRedis } from '@/lib/redis';
import { chargeAiFeature, refundAiFeature } from '@/lib/ai-feature-gate';
import { REVIEW_TOPICS, finishReview, normalizeStoryChart, storyAnchors, storyFacts, type ReviewTopic, type StoryPoint } from '@/lib/chart-story';
import { chartReviewPrompt, chartReviewSchema, plainAscii } from '@/lib/chart-review-prompt';
import type { ChartRow } from '@/lib/course-schema';
import { MAX_CHART_SERIES } from '@/lib/chart';

// The VE "AI review: chart" task: the learner's chart, data and note in; the manager's 5-second
// read and review comments pinned to the chart out (lib/chart-story StoryReview).

export const dynamic = 'force-dynamic';
// A review on a thinking model can run past the platform default; without this it is cut off mid-call.
export const maxDuration = 120;

const MAX_ROWS = 12;
const MAX_LABEL = 60;
const MAX_NOTE = 600;
const MAX_POINTS = 12;
const DEFAULT_PASS_MARK = 70;
const TOPICS = REVIEW_TOPICS.map(t => t.value);

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const BAD_ROWS = `Send between 1 and ${MAX_ROWS} rows, each with a label and a number for every column.`;

/** The learner's table: 1-12 rows of a label and finite numbers, one per series, or the reason it is refused. */
function parseRows(raw: unknown, seriesCount: number): { rows: ChartRow[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ROWS) return { error: BAD_ROWS };
  const rows: ChartRow[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object' || typeof r.label !== 'string' || !isNum(r.value)) return { error: BAD_ROWS };
    const label = r.label.trim().slice(0, MAX_LABEL);
    if (seriesCount < 2) { rows.push({ label, value: r.value }); continue; }
    if (!Array.isArray(r.values) || r.values.length !== seriesCount || !r.values.every(isNum)) return { error: BAD_ROWS };
    rows.push({ label, value: r.values[0], values: r.values.slice() });
  }
  if (!rows.some(r => r.label)) return { error: BAD_ROWS };
  // This task charts amounts, which are drawn as lengths from zero.
  if (rows.some(r => r.value < 0 || r.values?.some(v => v < 0))) return { error: 'Chart values must be zero or more.' };
  // Each label is one mark and one place to pin a comment.
  const labels = rows.map(r => r.label.toLowerCase()).filter(Boolean);
  if (new Set(labels).size !== labels.length) return { error: 'Row labels must be different.' };
  return { rows };
}

/** The saved rows, kept only where they are well formed (they are the correct result to compare with). */
function savedRows(raw: unknown, seriesCount: number): ChartRow[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 40).filter((r: any) => r && typeof r.label === 'string' && isNum(Number(r.value)))
    .map((r: any) => ({ label: r.label, value: Number(r.value), ...(seriesCount > 1 && Array.isArray(r.values) ? { values: r.values.map(Number) } : {}) }));
}

export async function POST(req: NextRequest) {
  // Set only once an attempt has actually been taken, so a failure before that point cannot hand
  // back an allowance nobody spent.
  let refundAttempt: (() => Promise<void>) | null = null;

  try {
    const auth = await requireUser(req);
    if (isAuthError(auth)) return auth.error;

    let body: any;
    try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 }); }
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

    // The data, message, checks and pass mark come from the saved step, never the request. Only
    // staff previewing an unsaved step may send them, as `preview`.
    const preview = body.preview && typeof body.preview === 'object' ? body.preview : {};
    const resolved = await resolveReviewItem(auth, body.reviewTarget, 'chart_story', preview);
    if ('response' in resolved) return resolved.response;
    const item = resolved.item;

    const series = (Array.isArray(item?.chartSeries) ? item.chartSeries : [])
      .filter((s: unknown): s is string => typeof s === 'string' && !!s.trim()).map((s: string) => s.trim().slice(0, MAX_LABEL)).slice(0, MAX_CHART_SERIES);
    if (!series.length) series.push('Value');

    const parsedRows = parseRows(body.rows, series.length);
    if ('error' in parsedRows) return NextResponse.json({ error: parsedRows.error }, { status: 400 });
    const rows = parsedRows.rows;
    if (body.note !== undefined && typeof body.note !== 'string') return NextResponse.json({ error: 'The note must be text.' }, { status: 400 });
    const note = (body.note ?? '').trim();
    if (note.length > MAX_NOTE) return NextResponse.json({ error: `Keep the note to ${MAX_NOTE} characters or fewer.` }, { status: 400 });
    if (!body.chart || typeof body.chart !== 'object') return NextResponse.json({ error: 'The chart is missing.' }, { status: 400 });
    const chart = normalizeStoryChart(body.chart, series.length);

    const checks = (Array.isArray(item?.chartChecks) ? item.chartChecks : []).filter((t: unknown): t is ReviewTopic => TOPICS.includes(t as ReviewTopic));
    const topics: ReviewTopic[] = checks.length ? TOPICS.filter(t => checks.includes(t)) : TOPICS;
    const source: 'file' | 'task' = item?.chartSource === 'task' ? 'task' : 'file';
    const facts = storyFacts(chart, rows, series, savedRows(item?.chartRows, series.length));
    const anchors = storyAnchors(chart, rows);
    const minScore = reviewMinScore(item) ?? DEFAULT_PASS_MARK;

    const charge = await chargeAiFeature(auth, getRedis(), 'veAnswers', {
      unavailableMessage: 'AI review is unavailable right now. Please try again shortly.',
    });
    if (charge.response) return charge.response;
    const receipt = charge.receipt;
    if (receipt) refundAttempt = () => refundAiFeature(receipt);

    const prompt = chartReviewPrompt({
      task: reviewTask(item),
      managerName: text(item?.managerName, 80) || 'the manager',
      message: text(item?.chartMessage, 600),
      labelName: text(item?.chartLabel, MAX_LABEL),
      unit: text(item?.chartUnit, MAX_LABEL),
      series, source, rows, chart, facts, note, topics, anchors,
    });
    const parsed = await generateJSON(prompt, chartReviewSchema(topics), {
      feature: 'chart-review',
      temperature: 0.3,
      usageContext: { operation: 'chart-review', metadata: { rows: rows.length, series: series.length, chartType: chart.type, wrongValues: facts.wrongValues.length } },
    });

    // An anchor the model made up pins to the plot; a label is matched whatever its case.
    const byLower = new Map(anchors.map(a => [a.toLowerCase(), a]));
    const usable: StoryPoint[] = (Array.isArray(parsed?.points) ? parsed.points : [])
      .filter((p: any) => p && topics.includes(p.topic) && plainAscii(p.text, 600))
      .map((p: any) => ({
        topic: p.topic as ReviewTopic,
        ok: p.ok === true,
        text: plainAscii(p.text, 600),
        at: byLower.get(String(p.at ?? '').trim().toLowerCase()) ?? 'plot',
      }));
    // Cap the length without dropping a whole topic: each topic keeps its first point.
    const firsts = topics.map(t => usable.find(p => p.topic === t)).filter((p): p is StoryPoint => !!p);
    const points = [...firsts, ...usable.filter(p => !firsts.includes(p))].slice(0, MAX_POINTS);

    // A review that skips a topic it was asked to check (or has nothing usable) did not really happen.
    if (topics.some(t => !points.some(p => p.topic === t))) throw new Error('chart-review: a checked topic has no points');

    // A distorted or cut axis must never pass unremarked either, when Honesty is checked.
    const distorted = facts.hiddenBars.length > 0 || (facts.lieFactor ?? 0) > 1.05;
    if (distorted && topics.includes('honesty') && !points.some(p => p.topic === 'honesty' && !p.ok)) {
      points.unshift({
        topic: 'honesty', ok: false, at: 'axis',
        text: plainAscii(facts.hiddenBars.length
          ? `Your value axis starts at ${facts.axisMin}, so the ${facts.hiddenBars.length > 1 ? 'bars' : 'bar'} for ${facts.hiddenBars.join(', ')} ${facts.hiddenBars.length > 1 ? 'are' : 'is'} cut to nothing. Bars and filled areas show values by their size, so the axis must start at zero.`
          : `Your value axis starts at ${facts.axisMin}, not zero, so the differences between the bars are drawn ${facts.lieFactor} times larger than the data allows. Bars and filled areas show values by their size, so the axis must start at zero.`, 600),
      });
    }

    // Wrong numbers must never pass unremarked, even when the model leaves them out: a failing
    // Honesty or Story point must name every wrong or missing label.
    const wrong = facts.wrongValues;
    const wrongTopic = topics.includes('honesty') ? 'honesty' : topics.includes('story') ? 'story' : topics[0];
    const failing = points.filter(p => !p.ok && (p.topic === 'honesty' || p.topic === 'story')).map(p => p.text.toLowerCase());
    // A whole-word match, so a point about "Northern" does not count as naming "North".
    const names = (t: string, label: string) => {
      const esc = label.toLowerCase().replace(/[.*+?^$|()[\]{}\\]/g, '\\$&');
      return new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])').test(t);
    };
    if (wrong.some(w => !failing.some(t => names(t, w.label)))) {
      const list = wrong.map(w => `${w.label}${series.length > 1 ? ` (${w.series})` : ''} ${w.entered === null ? 'is missing' : `shows ${w.entered}`} but the correct value is ${w.correct}`).join('; ');
      points.unshift({
        topic: wrongTopic, ok: false, at: byLower.get(wrong[0].label.toLowerCase()) ?? 'plot',
        text: plainAscii(`Check your numbers: ${list}. ${source === 'task' ? 'Fix these in the sheet and send it again.' : 'The chart should show the data you were given.'}`, 600),
      });
    }

    const read = {
      said: plainAscii(parsed?.read?.said, 400) || 'I could not tell what you wanted me to take from this chart.',
      landed: parsed?.read?.landed === true && wrong.length === 0,
    };
    return NextResponse.json(finishReview(read, points, minScore));
  } catch (err: any) {
    console.error('chart-review error:', err);
    // The review never happened, so it should not have cost them an attempt.
    await refundAttempt?.();
    if (err instanceof AiConfigurationError) return aiConfigurationResponse();
    return NextResponse.json({
      error: 'The AI review service is busy right now. Please wait a moment and try again. Your work has not been lost.',
    }, { status: 503 });
  }
}
