// What the pricing page says each plan includes. "Every" is a promise, so it is only made when the
// plan opens everything on offer.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freeCell, kindLevel, planBelow, planCell, planFeatures, type ContentNames, type PlanContent } from '@/lib/plan-content';
import type { PricingPlan } from '@/lib/pricing-contract';

const plan = (id: string, coverage: Partial<PricingPlan['coverage']> = {}): PricingPlan => ({
  id, name: id, description: null, recommended: false, prices: [],
  coverage: { courses: 0, learning_paths: 0, virtual_experiences: 0, certifications: 0, ...coverage },
});
const names: ContentNames = {
  titles: new Map([['p1', 'Excel Analyst'], ['p2', 'SQL Analyst'], ['free', 'Free course']]),
  paths: new Map([['p1', { tool: 'Excel', items: ['free', 'c1'] }], ['p2', { tool: 'SQL', items: ['c2'] }]]),
};
const content: PlanContent = {
  offered: { courses: ['free', 'c1', 'c2'], learning_paths: ['p1', 'p2'], virtual_experiences: ['v1'], certifications: [] },
  free: ['free'],
  opens: { Essentials: ['free', 'c1', 'p1'], Pro: ['free', 'c1', 'c2', 'p1', 'p2', 'v1'] },
};
const essentials = plan('Essentials');
const pro = plan('Pro');

describe('plan contents', () => {
  it('says every only when the plan opens everything on offer', () => {
    expect(kindLevel(pro, 'courses', content)).toBe('all');
    expect(kindLevel(essentials, 'courses', content)).toBe('some');
    expect(kindLevel(essentials, 'virtual_experiences', content)).toBe('none');
  });

  it('does not count free content as something the plan adds', () => {
    const bare = { ...content, opens: { Bare: ['free'] } };
    expect(kindLevel(plan('Bare'), 'courses', bare)).toBe('none');
    expect(planCell(plan('Bare'), 'courses', bare, names)).toBe('Free course');
  });

  it('lists a lone plan in full', () => {
    expect(planFeatures(pro, [pro], content, names)).toEqual([
      'Every course', 'Every learning path', 'Every virtual experience', 'Verifiable certificates',
    ]);
  });

  it('builds a bigger plan on the smaller one it contains', () => {
    expect(planBelow(pro, [essentials, pro], content)?.id).toBe('Essentials');
    expect(planBelow(essentials, [essentials, pro], content)).toBeNull();
    expect(planFeatures(essentials, [essentials, pro], content, names)).toEqual([
      'Excel path', 'The courses in those paths', 'Verifiable certificates',
    ]);
    expect(planFeatures(pro, [essentials, pro], content, names)[0]).toBe('Everything in Essentials');
  });

  it('names the paths a smaller plan holds in the table', () => {
    expect(planCell(essentials, 'learning_paths', content, names)).toBe('Excel');
    expect(planCell(essentials, 'virtual_experiences', content, names)).toBeNull();
    expect(freeCell('courses', content, names)).toBe('Free course');
    expect(freeCell('learning_paths', content, names)).toBeNull();
  });

  it('falls back to a path title when two paths share a tool', () => {
    const shared = { ...names, paths: new Map([['p1', { tool: 'Excel', items: ['c1'] }], ['p2', { tool: 'Excel', items: ['c2'] }]]) };
    expect(planFeatures(essentials, [essentials], content, shared)).toContain('Excel Analyst');
    expect(planCell(essentials, 'learning_paths', content, shared)).toBe('Excel Analyst');
  });

  it('separates courses inside the paths from ones added on their own', () => {
    expect(planCell(essentials, 'courses', content, names)).toBe('Every course in its learning paths');
    const extra = { ...content, offered: { ...content.offered, courses: ['free', 'c1', 'c2', 'c3'] }, opens: { Essentials: ['free', 'c1', 'c3', 'p1'] } };
    expect(planFeatures(essentials, [essentials], extra, names)).toEqual(['Selected courses', 'Excel path', 'Verifiable certificates']);
    expect(planCell(essentials, 'courses', extra, names)).toBe('Selected courses');
  });

  it('names the kinds only, and promises nothing, when the contents cannot be read', () => {
    const covered = plan('Pro', { courses: 4 });
    expect(planFeatures(covered, [covered], null, names)).toEqual(['Courses', 'Verifiable certificates']);
    expect(planCell(covered, 'courses', null, names)).toBe('Included');
  });
});

describe('the plan contents loader', () => {
  const loader = readFileSync(join(process.cwd(), 'lib/get-plan-content.ts'), 'utf8');

  it('sends only what is already offered publicly', () => {
    // It reads with the service role, so this filter is what keeps drafts and cohort-only items in.
    expect(loader).toContain("from('publicly_offered_content')");
    expect(loader).toContain('filter(id => isOffered.has(id))');
    expect(loader).toContain("import 'server-only'");
  });

  it('is cleared with the rest of the pricing page', () => {
    expect(loader).toContain('PRICING_CACHE_TAG');
  });
});
