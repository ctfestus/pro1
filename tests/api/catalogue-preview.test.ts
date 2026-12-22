// The one route in the app that serves catalogue rows to a caller with no session at all.
//
// Two things are load-bearing and must not drift:
// 1. Nothing a learner pays for leaves the route. Names are fine -- a course title, a lesson
//    title, the ids of what a path contains -- because those are what a sales page is made of.
//    Lesson bodies and answer keys are not, and the guard below tests the response rather than
//    banning field names, which proved too blunt: it failed the moment a path needed item_ids.
// 2. Only published rows are visible. Drafts must not be discoverable by guessing a slug.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const h = vi.hoisted(() => {
  const row = vi.fn<(table: string) => any>(() => null);
  const seen = vi.fn<(table: string, filters: Record<string, unknown>) => void>(() => {});
  const loadPlansForContent = vi.fn(async () => [] as any[]);
  return { row, seen, loadPlansForContent };
});

vi.mock('@/lib/subscription-plan-access', () => ({
  loadPlansForContent: h.loadPlansForContent,
}));

vi.mock('@/lib/admin-client', () => ({
  adminClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const builder: any = {
        select: () => builder,
        eq: (col: string, value: unknown) => { filters[col] = value; return builder; },
        maybeSingle: async () => {
          h.seen(table, filters);
          const data = h.row(table);
          // Model the status filter the route relies on for draft invisibility.
          if (data && filters.status && data.status && data.status !== filters.status) {
            return { data: null, error: null };
          }
          return { data, error: null };
        },
      };
      return builder;
    },
  }),
}));

import { GET } from '@/app/api/catalogue-preview/route';
import { VE_PREVIEW_COLUMNS } from '@/lib/ve-preview';

const request = (query: string) =>
  new NextRequest(`http://localhost/api/catalogue-preview${query}`);

beforeEach(() => {
  vi.clearAllMocks();
  h.row.mockReturnValue(null);
  h.loadPlansForContent.mockResolvedValue([]);
});

describe('public catalogue preview', () => {
  it('never pulls course content into the row projection', () => {
    // item_ids is allowed: it names what a path contains, not what is inside any of it. The
    // outline is built from a separate, deliberately narrowed read -- never from this select.
    const source = readFileSync(join(process.cwd(), 'lib/public-catalogue-item.ts'), 'utf8');
    const columns = source.slice(source.indexOf('const COLUMNS'), source.indexOf('const ORDER'));
    expect(columns).toContain('cover_image'); // the slice really is the projection, not ''
    for (const leak of ['questions', 'config', 'correctAnswer', 'lesson']) {
      expect(columns).not.toContain(leak);
    }
  });

  it('gives a signed-out visitor the price for locked content instead of nothing', async () => {
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c1', title: 'Paid course', slug: 'paid-course', cover_image: 'cover.jpg',
      description: 'Blurb', category: 'Data', available_to_everyone: false, status: 'published',
    } : null);
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Data Track', description: null, prices: [
        { id: 'price-6', durationMonths: 6, amount: 600, currency: 'GHS' },
      ] },
    ]);

    const res = await GET(request('?ref=paid-course&type=course'));
    const { item } = await res.json();

    expect(res.status).toBe(200);
    expect(item.locked).toBe(true);
    expect(item.title).toBe('Paid course');
    expect(item.unlock.plans[0].prices[0].amount).toBe(600);
    expect(JSON.stringify(item)).not.toContain('questions');
  });

  it('quotes no price for content that is already open to everyone', async () => {
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c2', title: 'Free course', slug: 'free-course', cover_image: null,
      description: null, category: null, available_to_everyone: true, status: 'published',
    } : null);

    const res = await GET(request('?ref=free-course&type=course'));
    const { item } = await res.json();

    expect(item.locked).toBe(false);
    expect(item.unlock).toBeUndefined();
    expect(h.loadPlansForContent).not.toHaveBeenCalled();
  });

  it('treats content inside a free learning path as free, the way signed-in access does', async () => {
    // Not open to everyone itself, but a published path that is contains it. A visitor who opens
    // the free path and clicks this course must see a free overview, not a price or nothing.
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c4', title: 'Path course', slug: 'path-course', cover_image: null,
      description: null, category: null, available_to_everyone: false, status: 'published',
    } : table === 'public_free_content' ? { content_id: 'c4' } : null);

    const res = await GET(request('?ref=path-course&type=course'));
    const { item } = await res.json();

    expect(item.locked).toBe(false);
    expect(item.unlock).toBeUndefined();
    expect(h.seen).toHaveBeenCalledWith('public_free_content', { content_table: 'courses', content_id: 'c4' });
    expect(h.loadPlansForContent).not.toHaveBeenCalled();
  });

  it('only ever looks at published rows', async () => {
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c3', title: 'Draft course', slug: 'draft-course', cover_image: null,
      description: null, category: null, available_to_everyone: false, status: 'draft',
    } : null);

    const res = await GET(request('?ref=draft-course&type=course'));
    const { item } = await res.json();

    expect(item).toBeNull();
    expect(h.seen).toHaveBeenCalledWith('courses', expect.objectContaining({ status: 'published' }));
  });

  it('keeps cohort-only content invisible, because nothing sells it', async () => {
    // Published and not open to everyone is not the same as for sale. A course built for one
    // client's private cohort is published too, and RLS kept it hidden from anonymous visitors.
    // With no plan covering it there is no shop window to show, so it stays hidden.
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c9', title: 'Acme Corp internal onboarding', slug: 'acme-internal',
      cover_image: null, description: 'Private client programme', category: null,
      available_to_everyone: false, status: 'published',
    } : null);
    h.loadPlansForContent.mockResolvedValue([]);

    const res = await GET(request('?ref=acme-internal&type=course'));
    const { item } = await res.json();

    expect(item).toBeNull();
    expect(JSON.stringify(item)).not.toContain('Acme');
  });

  it('publishes lesson titles but never their bodies or answers', async () => {
    // The outline is what makes a sales page convincing, and it is also the one place raw
    // question rows are read. This is the assertion that matters: give it a question carrying a
    // body and an answer key, and neither may appear in what is served to an anonymous caller.
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c5', title: 'Paid course', slug: 'paid-course', cover_image: null,
      description: null, category: null, available_to_everyone: false, status: 'published',
      questions: [
        { id: 's1', isSection: true, sectionTitle: 'Foundations' },
        { id: 'q1', lesson: { title: 'Joins explained', body: 'SECRET BODY' }, correctAnswer: 'SECRET ANSWER' },
      ],
    } : null);
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Pro', description: null, prices: [
        { id: 'p1', durationMonths: 1, amount: 100, currency: 'GHS' },
      ] },
    ]);

    const res = await GET(request('?ref=paid-course&type=course'));
    const { item } = await res.json();
    const served = JSON.stringify(item);

    expect(item.outline.map((row: any) => row.title)).toEqual(['Foundations', 'Joins explained']);
    expect(served).not.toContain('SECRET BODY');
    expect(served).not.toContain('SECRET ANSWER');
    expect(served).not.toContain('correctAnswer');
  });

  it('carries the course appearance and content counts, but not the scoring config behind them', async () => {
    // The detail page has no other source for these on a locked course, so without them a paid
    // course was advertised in the page's own fallback theme rather than its own.
    //
    // The counts and the XP are computed here because exercises are the one thing the outline
    // deliberately withholds: two gradeable questions at 40 base points each, against one lesson
    // and a section, neither of which is an exercise or earns anything.
    h.row.mockImplementation((table) => table === 'courses' ? {
      id: 'c10', title: 'Paid course', slug: 'paid-course', cover_image: null,
      description: null, category: null, available_to_everyone: false, status: 'published',
      mode: 'light', theme: 'ocean', font: 'inter', custom_accent: '#123456',
      points_enabled: true, points_base: 40,
      points_system: { enabled: true, basePoints: 40, hintPenalty: 99 },
      learn_outcomes: ['Write a LEFT JOIN'],
      questions: [
        { id: 's1', isSection: true, sectionTitle: 'Foundations' },
        { id: 'l1', lessonOnly: true, lesson: { title: 'Joins explained' } },
        { id: 'q1', question: 'Which join keeps unmatched rows?' },
        { id: 'q2', question: 'What does GROUP BY do?' },
      ],
    } : null);
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Pro', description: null, prices: [
        { id: 'p1', durationMonths: 1, amount: 100, currency: 'GHS' },
      ] },
    ]);

    const res = await GET(request('?ref=paid-course&type=course'));
    const { item } = await res.json();

    expect(item.outline.map((row: any) => row.title)).toEqual(['Foundations', 'Joins explained']);
    expect(item.mode).toBe('light');
    expect(item.theme).toBe('ocean');
    expect(item.font).toBe('inter');
    expect(item.customAccent).toBe('#123456');
    expect(item.lessonCount).toBe(1);
    expect(item.exerciseCount).toBe(2);
    expect(item.xpOnOffer).toBe(80);
    expect(item.learnOutcomes).toEqual(['Write a LEFT JOIN']);
    expect(JSON.stringify(item)).not.toContain('hintPenalty');
    expect(JSON.stringify(item)).not.toContain('points_system');
  });

  it('fills in the real VE overview for a locked virtual experience, without the work itself', async () => {
    // A virtual experience used to fall through to a second, simpler overview page for anyone who
    // could not open it. One overview now, so the preview has to carry what that page shows --
    // company, role, tools, guide, appearance and the module titles -- while the brief, the
    // mission bodies, the requirements and the dataset stay on the server.
    h.row.mockImplementation((table) => table === 'virtual_experiences' ? {
      id: 'v1', title: 'Fintech Virtual Experience', slug: 'fintech-ve', cover_image: 'cover.jpg',
      description: 'Ship a payments dashboard', available_to_everyone: false, status: 'published',
      industry: 'fintech', role: 'Data Analyst', company: 'Acme Pay', tagline: 'Two weeks on the job',
      difficulty: 'intermediate', duration: '2 weeks',
      tools: ['Excel', 'SQL'], tool_logos: { SQL: 'sql.png' },
      learn_outcomes: ['Build a KPI dashboard'],
      manager_name: 'Ada', manager_title: 'Head of Analytics',
      guide_id: 'g1', guide_snapshot: { fullName: 'Ada Boateng' },
      mode: 'dark', theme: 'ocean', font: 'inter', custom_accent: '#123456',
      background: 'SECRET BRIEF',
      // The projection returns these two strings in place of the dataset column.
      dataset_filename: 'SECRET-INLINE.csv',
      modules: [
        { id: 'm1', title: 'Week one', description: 'Meet the data', lessons: [
          { id: 'l1', title: 'Meet the team', body: 'SECRET BODY', requirements: ['SECRET DELIVERABLE'] },
        ] },
      ],
    } : null);
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Pro', description: null, prices: [
        { id: 'p1', durationMonths: 1, amount: 100, currency: 'GHS' },
      ] },
    ]);

    const res = await GET(request('?ref=fintech-ve&type=virtual_experience'));
    const { item } = await res.json();
    const served = JSON.stringify(item);

    expect(item.company).toBe('Acme Pay');
    expect(item.role).toBe('Data Analyst');
    expect(item.industry).toBe('fintech');
    expect(item.tools).toEqual(['Excel', 'SQL']);
    expect(item.learnOutcomes).toEqual(['Build a KPI dashboard']);
    expect(item.mode).toBe('dark');
    expect(item.customAccent).toBe('#123456');
    expect(item.outline).toEqual([
      { id: 'm1', title: 'Week one', description: 'Meet the data', lessons: [{ id: 'l1', title: 'Meet the team' }] },
    ]);

    expect(served).not.toContain('SECRET BRIEF');
    expect(served).not.toContain('SECRET BODY');
    expect(served).not.toContain('SECRET DELIVERABLE');
    expect(served).not.toContain('SECRET-INLINE');
    expect(served).not.toContain('requirements');
    expect(item.hasDataset).toBe(true);
  });

  it('says a free experience has a dataset without ever serving its link', async () => {
    // A signed-out visitor on a free experience gets a sign-in button for the dataset. The flag is
    // all that button needs; the link itself only reaches signed-in learners.
    h.row.mockImplementation((table) => table === 'virtual_experiences' ? {
      id: 'v2', title: 'Retail VE', slug: 'retail-ve', cover_image: null, description: null,
      available_to_everyone: true, status: 'published', modules: [],
      dataset_url: 'https://example.com/SECRET-DATASET.xlsx', dataset_filename: 'sales.xlsx',
    } : null);

    const res = await GET(request('?ref=retail-ve&type=virtual_experience'));
    const { item } = await res.json();

    expect(item.locked).toBe(false);
    expect(item.hasDataset).toBe(true);
    expect(JSON.stringify(item)).not.toContain('SECRET-DATASET');
    expect(JSON.stringify(item)).not.toContain('sales.xlsx');
  });

  it('never selects the whole dataset column, which can hold an inline CSV', () => {
    // Every column entry, with its alias stripped: only the two dataset paths may touch it.
    const columns = VE_PREVIEW_COLUMNS.split(',').map(c => c.trim().split(':').pop()!);
    expect(columns).not.toContain('dataset');
    expect(columns.filter(c => c.startsWith('dataset'))).toEqual(['dataset->>url', 'dataset->>filename']);
    expect(VE_PREVIEW_COLUMNS).not.toContain('csvContent');
  });

  it('reports no dataset when the experience has none', async () => {
    h.row.mockImplementation((table) => table === 'virtual_experiences' ? {
      id: 'v3', title: 'No data VE', slug: 'no-data-ve', cover_image: null, description: null,
      available_to_everyone: true, status: 'published', modules: [],
      dataset_url: null, dataset_filename: null,
    } : null);

    const res = await GET(request('?ref=no-data-ve&type=virtual_experience'));
    const { item } = await res.json();

    expect(item.hasDataset).toBe(false);
  });

  it('fills in the real certification overview without ever shipping the exam', async () => {
    // A certification's questions were never in its overview payload -- they are handed out when
    // the clock starts. The preview keeps that exactly: a count and the section names, no text,
    // no options, no answer keys.
    h.row.mockImplementation((table) => table === 'certifications' ? {
      id: 'c9', title: 'Excel Analyst', slug: 'excel-analyst', cover_image: 'cover.jpg',
      description: 'Prove your Excel skills', available_to_everyone: false, status: 'published',
      passmark: 70, time_limit: 20, max_attempts: 2, question_pool_size: 0, exam_protection: false,
      skill_areas: [{ id: 's1', name: 'Formulas' }],
      study_guide_published: true, study_guide_url: 'SECRET-GUIDE.pdf', study_guide_name: 'Study guide',
      poster_published: true, poster_url: 'SECRET-POSTER.png',
      practice_test_url: 'https://example.com/SECRET-PRACTICE',
      prep_items: [{ id: 'SECRET-PREP', type: 'course' }],
      playground_data: { tables: ['SECRET-TABLE'] },
      practice_questions: [{ id: 'p1', question: 'SECRET PRACTICE QUESTION' }],
      questions: [
        { id: 'q1', section: 'practical', question: 'SECRET QUESTION', options: ['SECRET OPTION'], correctAnswer: 'SECRET ANSWER', explanation: 'SECRET WHY' },
        { id: 'q2', section: 'practical', question: 'SECRET QUESTION 2', correctAnswer: 'SECRET ANSWER 2' },
        { id: 's0', isSection: true },
      ],
    } : null);
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Pro', description: null, prices: [
        { id: 'p1', durationMonths: 1, amount: 100, currency: 'GHS' },
      ] },
    ]);

    const res = await GET(request('?ref=excel-analyst&type=certification'));
    const { item } = await res.json();
    const served = JSON.stringify(item);

    expect(item.config.questionCount).toBe(2);
    expect(item.config.passmark).toBe(70);
    expect(item.config.timeLimit).toBe(20);
    expect(item.config.sections).toEqual(['practical']);
    expect(item.config.questions).toBeUndefined();

    // A certification configured WITHOUT exam protection must say so. The taker reads a missing
    // value as protected, so dropping this field made every locked certification warn about a
    // protected exam whether or not it is one.
    expect(item.config.examProtection).toBe(false);

    // Preparation material is part of what the certification sells. A viewer who cannot sit the
    // exam gets none of it: no study guide, no poster, no practice test, no practice bank, no
    // prep items, no playground data. Absent, not merely hidden by the page.
    for (const field of ['studyGuide', 'poster', 'practiceTestUrl', 'prepItems', 'playgroundData', 'practiceCount']) {
      expect(item.config[field]).toBeUndefined();
    }

    for (const secret of [
      'SECRET QUESTION', 'SECRET OPTION', 'SECRET ANSWER', 'SECRET WHY',
      'SECRET-GUIDE', 'SECRET-POSTER', 'SECRET-PRACTICE', 'SECRET-PREP', 'SECRET-TABLE',
      'SECRET PRACTICE QUESTION',
    ]) {
      expect(served).not.toContain(secret);
    }
  });

  it('requires a ref', async () => {
    const res = await GET(request(''));
    expect(res.status).toBe(400);
  });

  it('reports nothing for an unknown ref rather than erroring', async () => {
    const res = await GET(request('?ref=does-not-exist'));
    const { item } = await res.json();
    expect(res.status).toBe(200);
    expect(item).toBeNull();
  });
});
