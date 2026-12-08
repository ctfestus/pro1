import type { AiProvider, GenerateJSONOpts } from './types';

export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash';
export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
export const ANTHROPIC_MODEL = 'claude-sonnet-5-5';
// The only attachment types Claude reads. Anything else (Word, PowerPoint) is routed to Gemini.
export const CLAUDE_ASSET_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const PROVIDERS = new Set<AiProvider>(['gemini', 'openai', 'anthropic']);

// Only these features are qualified for Claude. Limits include thinking tokens.
export const CLAUDE_FEATURES: Record<string, { effort: 'low' | 'medium'; maxOutputTokens?: number }> = {
  'excel-review': { effort: 'medium', maxOutputTokens: 8192 },
  'code-review': { effort: 'medium', maxOutputTokens: 12288 },
  'document-review': { effort: 'medium', maxOutputTokens: 8192 },
  'written-review': { effort: 'medium', maxOutputTokens: 8192 },
  'dashboard-critique': { effort: 'medium', maxOutputTokens: 8192 },
  've-answer-review': { effort: 'medium', maxOutputTokens: 4096 },
  'chart-review': { effort: 'medium', maxOutputTokens: 8192 },
  've-instructor-review-draft': { effort: 'medium', maxOutputTokens: 8192 },
  'extract-rubric': { effort: 'medium', maxOutputTokens: 12288 },
  'ai-assist': { effort: 'low', maxOutputTokens: 8192 },
  've-brief-chat': { effort: 'low', maxOutputTokens: 4096 },
  'sql-ai': { effort: 'medium', maxOutputTokens: 4096 },
  // Course and guided-project generation return whole modules (and datasets) as JSON. Kept under
  // ~21k so the non-streaming SDK call is not refused as a likely >10 minute request.
  'ai-course': { effort: 'medium', maxOutputTokens: 20000 },
  'ai-guided-project': { effort: 'medium', maxOutputTokens: 20000 },
  generate: { effort: 'medium', maxOutputTokens: 8192 },
  'doc-course-extract': { effort: 'medium', maxOutputTokens: 16384 },
  'data-center-generate-metadata': { effort: 'medium', maxOutputTokens: 4096 },
  'announcement-subtitle': { effort: 'medium', maxOutputTokens: 4096 },
  'application-forms-suggest-options': { effort: 'medium', maxOutputTokens: 4096 },
  'books-suggest-chapters': { effort: 'low', maxOutputTokens: 8192 },
  tutor: { effort: 'low' },
};

function provider(value: string): AiProvider {
  if (!PROVIDERS.has(value as AiProvider)) throw new Error('Invalid AI provider configuration');
  return value as AiProvider;
}

export function providerChain(opts: GenerateJSONOpts): AiProvider[] {
  const suffix = (opts.feature ?? '').replace(/[^a-z0-9]/gi, '_').toUpperCase();
  let primary = provider((suffix && process.env[`AI_PROVIDER_${suffix}`]) || process.env.AI_PRIMARY_PROVIDER || 'gemini');
  if (primary === 'anthropic' && !CLAUDE_FEATURES[opts.feature ?? '']) primary = 'gemini';
  if (opts.feature === 'tutor') {
    if (primary === 'openai') throw new Error('OpenAI is not enabled for the tutor');
    // This dedicated operational fallback is independent of the generic fallback list.
    return primary === 'anthropic' ? ['anthropic', 'gemini'] : ['gemini'];
  }
  if (opts.noFallback) return [primary];
  // Undefined preserves today's optional OpenAI fallback. An empty string disables fallback.
  const fallback = process.env.AI_FALLBACK_PROVIDERS;
  const others = fallback === undefined ? ['openai'] : fallback.split(',').map(value => value.trim()).filter(Boolean);
  return [...new Set([primary, ...others.map(provider)])].filter(value => value !== 'anthropic' || !!CLAUDE_FEATURES[opts.feature ?? '']);
}

export function modelFor(provider: AiProvider, opts: GenerateJSONOpts): string {
  const tutor = opts.feature === 'tutor';
  if (provider === 'gemini') return (tutor && process.env.GEMINI_TUTOR_MODEL) || process.env.GEMINI_MODEL || GEMINI_MODEL;
  if (provider === 'openai') return process.env.OPENAI_MODEL || OPENAI_MODEL;
  // Both tiers intentionally use Sonnet. No cost-based routing in this migration.
  return (tutor && process.env.ANTHROPIC_TUTOR_MODEL) || process.env.ANTHROPIC_MODEL || ANTHROPIC_MODEL;
}

export function keyFor(provider: AiProvider, opts: GenerateJSONOpts): string | undefined {
  if (opts.apiKey) return opts.apiKey;
  const prefix = provider.toUpperCase();
  // Tutor isolation fails closed. Never borrow the platform credential.
  if (opts.feature === 'tutor') return process.env[`${prefix}_TUTOR_API_KEY`];
  return process.env[`${prefix}_API_KEY`];
}

export function isAiFeatureConfigured(feature: string) {
  const opts = { feature, noFallback: true };
  const chain = providerChain(opts);
  return feature === 'tutor' ? chain.some(provider => !!keyFor(provider, opts)) : !!keyFor(chain[0], opts);
}
