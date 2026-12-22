// The Explore catalogue. Two things are worth pinning here.
//
// 1. The `locked` flag must mirror the database's own access rules. Too strict and a student sees a
//    padlock on something they can already open from My Learning; too loose and the page invites
//    them into content the database will then refuse.
// 2. The projection must never carry course content. This route reads with the service role,
//    bypassing RLS, precisely so it can show locked TITLES -- if `questions` ever joined the select
//    it would be handing out the answers with them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  const rows = vi.fn<(table: string) => any[]>(() => []);
  const cohortId = vi.fn<() => string | null>(() => null);
  const requireStudentUser = vi.fn();
  const loadPlansForContent = vi.fn(async () => [] as any[]);
  const selects: string[] = [];
  const inCalls: { table: string; size: number }[] = [];
  return { rows, cohortId, requireStudentUser, loadPlansForContent, selects, inCalls };
});

// The price lookup is shared with the payments route and tested there. What matters here is
// that a locked preview asks for it, an unlocked one does not, and nothing beyond prices rides
// along with the answer.
vi.mock('@/lib/subscription-plan-access', () => ({
  loadPlansForContent: h.loadPlansForContent,
}));

vi.mock('@/lib/api-auth', () => ({
  requireStudentUser: h.requireStudentUser,
  isAuthError: (value: any) => !!value?.error,
}));

vi.mock('@/lib/admin-client', () => ({
  adminClient: () => ({
    from: (table: string) => {
      if (table === 'students') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { cohort_id: h.cohortId() }, error: null }) }) }) };
      }
      let data = h.rows(table);
      h.selects.push(table);
      // .in() and .range() are honoured, so chunked and paged reads behave as they do for real.
      const page: any = {
        eq: () => page,
        not: () => page,
        or: () => page,
        is: () => page,
        in: (column: string, ids: string[]) => { h.inCalls.push({ table, size: ids.length }); data = data.filter(r => ids.includes(r[column])); return page; },
        order: () => page,
        range: async (from: number, to: number) => ({ data: data.slice(from, to + 1), count: data.length, error: null }),
        maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
      };
      return { select: () => page };
    },
  }),
}));

import { GET } from '@/app/api/student/catalogue/route';

const request = (query = '') => new NextRequest(`http://localhost/api/student/catalogue${query}`);

async function items() {
  const res = await GET(request());
  const json = await res.json();
  return json.items as any[];
}
const byTitle = (list: any[], title: string) => list.find(i => i.title === title);

beforeEach(() => {
  vi.clearAllMocks();
  h.requireStudentUser.mockResolvedValue({ user: { id: 'student-1' } });
  h.cohortId.mockReturnValue(null);
  h.loadPlansForContent.mockResolvedValue([]);
  h.rows.mockReturnValue([]);
  h.selects.length = 0;
  h.inCalls.length = 0;
});

describe('GET /api/student/catalogue', () => {
  it('unlocks open content and locks the rest for an account with no cohort', async () => {
    h.rows.mockImplementation((table) => table === 'courses' ? [
      { id: 'c1', title: 'Open course',   cover_image: null, description: null, category: null, cohort_ids: [],           available_to_everyone: true },
      { id: 'c2', title: 'Cohort course', cover_image: null, description: null, category: null, cohort_ids: ['cohort-9'], available_to_everyone: false },
    ] : []);

    const list = await items();

    expect(byTitle(list, 'Open course').locked).toBe(false);
    expect(byTitle(list, 'Cohort course').locked).toBe(true);
  });

  it('unlocks content assigned to the student cohort', async () => {
    h.cohortId.mockReturnValue('cohort-9');
    h.rows.mockImplementation((table) => table === 'virtual_experiences' ? [
      { id: 'v1', title: 'Mine',     cover_image: null, description: null, cohort_ids: ['cohort-9'] },
      { id: 'v2', title: 'Somebody else', cover_image: null, description: null, cohort_ids: ['cohort-3'] },
    ] : []);

    const list = await items();

    expect(byTitle(list, 'Mine').locked).toBe(false);
    expect(byTitle(list, 'Somebody else').locked).toBe(true);
  });

  // The database grants a course through a learning path assigned to the cohort. A padlock on
  // something already open from My Learning would look like a bug to the student.
  it('unlocks a course reachable through a path assigned to the cohort', async () => {
    h.cohortId.mockReturnValue('cohort-9');
    h.rows.mockImplementation((table) => {
      if (table === 'courses') return [
        { id: 'c3', title: 'Via path', cover_image: null, description: null, category: null, cohort_ids: [], available_to_everyone: false },
      ];
      if (table === 'learning_paths') return [
        { id: 'p1', title: 'Path', cover_image: null, description: null, cohort_ids: ['cohort-9'], item_ids: ['c3'] },
      ];
      return [];
    });

    const list = await items();

    expect(byTitle(list, 'Via path').locked).toBe(false);
  });

  it('does not treat a path from another cohort as a grant', async () => {
    h.cohortId.mockReturnValue('cohort-9');
    h.rows.mockImplementation((table) => {
      if (table === 'courses') return [
        { id: 'c4', title: 'Not mine', cover_image: null, description: null, category: null, cohort_ids: [], available_to_everyone: false },
      ];
      if (table === 'learning_paths') return [
        { id: 'p2', title: 'Other path', cover_image: null, description: null, cohort_ids: ['cohort-3'], item_ids: ['c4'] },
      ];
      return [];
    });

    const list = await items();

    expect(byTitle(list, 'Not mine').locked).toBe(true);
  });

  it('unlocks a certification reachable through an assigned learning path', async () => {
    h.cohortId.mockReturnValue('cohort-9');
    h.rows.mockImplementation((table) => {
      if (table === 'certifications') return [
        { id: 'cert-path', title: 'Path certification', cover_image: null, description: null, cohort_ids: [], available_to_everyone: false },
      ];
      if (table === 'learning_paths') return [
        { id: 'p-cert', title: 'Certification path', cover_image: null, description: null, cohort_ids: ['cohort-9'], item_ids: ['cert-path'] },
      ];
      return [];
    });

    const list = await items();

    expect(byTitle(list, 'Path certification').locked).toBe(false);
  });

  it('names an active partner and never an inactive one', async () => {
    h.rows.mockImplementation((table) => table === 'courses' ? [
      { id: 'c1', title: 'Partnered', cover_image: null, description: null, category: null, cohort_ids: [], available_to_everyone: true,
        partner: { name: 'Acme Academy', logo_url: 'acme.png', is_active: true } },
      { id: 'c2', title: 'Former partner', cover_image: null, description: null, category: null, cohort_ids: [], available_to_everyone: true,
        partner: { name: 'Gone Ltd', logo_url: 'gone.png', is_active: false } },
    ] : []);

    const list = await items();

    expect(byTitle(list, 'Partnered')).toMatchObject({ byline: 'Offered by Acme Academy', bylineLogo: 'acme.png' });
    expect(byTitle(list, 'Former partner')).toMatchObject({ byline: null, bylineLogo: null });
    expect(JSON.stringify(list)).not.toContain('Gone Ltd');
  });

  // The guard that matters: this route bypasses RLS, so its projection is the only thing standing
  // between a locked course and its answers.
  it('returns display fields only, never course content', async () => {
    h.rows.mockImplementation((table) => table === 'courses' ? [{
      id: 'c5', title: 'Course', cover_image: null, description: null, category: null,
      cohort_ids: [], available_to_everyone: true,
      // Present on the row in reality; must not survive into the response.
      questions: [{ prompt: 'What is 2+2?', correctAnswer: '4' }],
    }] : []);

    const list = await items();

    expect(Object.keys(list[0]).sort()).toEqual(
      ['byline', 'bylineLogo', 'category', 'coverImage', 'coverVideo', 'description', 'id', 'locked', 'slug', 'title', 'type'],
    );
    expect(JSON.stringify(list)).not.toContain('correctAnswer');
  });

  it('returns display fields only for learning path items', async () => {
    h.rows.mockImplementation((table) => {
      if (table === 'courses') return [{
        id: 'c6', title: 'Nested course', slug: 'nested-course', cover_image: 'course.jpg',
        description: 'What this course covers', category: 'AI', tags: ['Prompts'], tools: ['claude'],
        cohort_ids: [], available_to_everyone: false,
        questions: [{ prompt: 'Hidden prompt', correctAnswer: 'Hidden answer' }],
      }];
      if (table === 'virtual_experiences') return [{
        id: 'v6', title: 'Nested VE', slug: 'nested-ve', cover_image: 've.jpg',
        description: 'What this experience covers', industry: 'fintech',
        cohort_ids: [],
        scenario: { answerKey: 'Hidden VE answer' },
      }];
      if (table === 'learning_paths') return [{
        id: 'p6', title: 'Path', cover_image: null, description: null, cohort_ids: [], item_ids: ['c6', 'v6'],
      }];
      return [];
    });

    const list = await items();
    const path = byTitle(list, 'Path');

    // The description belongs here: it is what the item is, it is already public on the signed-out
    // preview of the same page, and leaving it out told a signed-in learner LESS about the path
    // than an anonymous visitor was told. What must never appear is the material itself.
    expect(path.pathItems.map((item: any) => Object.keys(item).sort())).toEqual([
      ['category', 'coverImage', 'description', 'id', 'slug', 'tags', 'title', 'tools', 'type'],
      ['category', 'coverImage', 'description', 'id', 'slug', 'tags', 'title', 'tools', 'type'],
    ]);
    expect(path.pathItems).toEqual([
      { id: 'c6', type: 'course', title: 'Nested course', slug: 'nested-course', coverImage: 'course.jpg', description: 'What this course covers', category: 'AI', tags: ['Prompts'], tools: ['claude'] },
      { id: 'v6', type: 'virtual_experience', title: 'Nested VE', slug: 'nested-ve', coverImage: 've.jpg', description: 'What this experience covers', category: 'Fintech', tags: [], tools: [] },
    ]);
    expect(JSON.stringify(path.pathItems)).not.toContain('Hidden answer');
    expect(JSON.stringify(path.pathItems)).not.toContain('Hidden VE answer');
  });

  it('returns one safe item when a detail route requests a catalogue preview', async () => {
    h.rows.mockImplementation((table) => table === 'courses' ? [{
      id: 'c7', title: 'Locked course', slug: 'locked-course', cover_image: 'cover.jpg',
      description: 'Overview', category: 'Data', cohort_ids: ['another-cohort'],
      available_to_everyone: false,
      mode: 'light', theme: 'ocean', font: 'inter', custom_accent: '#123456',
      points_enabled: true, points_base: 50,
      points_system: { enabled: true, basePoints: 50 },
      learn_outcomes: ['Read a query plan'],
      questions: [
        { id: 'section-1', isSection: true, sectionTitle: 'Foundations' },
        { id: 'lesson-1', lessonOnly: true, lesson: { title: 'Introduction', body: 'Hidden lesson body' } },
        { id: 'q-1', question: 'Which join keeps unmatched rows?', correctAnswer: 'secret' },
      ],
    }] : []);

    const res = await GET(request('?ref=locked-course&type=course'));
    const { item } = await res.json();

    // Appearance and the XP total are here on purpose: the locked detail page has no other
    // source for them, and without them it renders the course in its own fallback theme.
    // The scoring config that produced the total does not travel -- only the total.
    //
    // The counts and the XP are the reason this is computed server-side: exercises are exactly
    // what the outline withholds, so the page can neither count them nor total their XP. One
    // lesson, one gradeable question at 50 base points, and a section that is neither.
    expect(item).toEqual({
      id: 'c7', type: 'course', title: 'Locked course', slug: 'locked-course',
      coverImage: 'cover.jpg', coverVideo: null, description: 'Overview', category: 'Data', byline: null, bylineLogo: null, outcomes: ['Read a query plan'], locked: true,
      unlock: { plans: [] },
      mode: 'light', theme: 'ocean', font: 'inter', customAccent: '#123456',
      learnOutcomes: ['Read a query plan'],
      lessonCount: 1, exerciseCount: 1, xpOnOffer: 50,
      outline: [
        { id: 'section-1', type: 'section', title: 'Foundations' },
        { id: 'lesson-1', type: 'lesson', title: 'Introduction' },
      ],
    });
    expect(JSON.stringify(item)).not.toContain('secret');
    expect(JSON.stringify(item)).not.toContain('Hidden lesson body');
  });

  it('fills in the real VE overview for a locked virtual experience, without the work itself', async () => {
    // Same rule as the signed-out preview: one overview page for a virtual experience, so a
    // learner without access sees the real one with the work withheld rather than a second,
    // simpler page.
    h.rows.mockImplementation((table) => table === 'virtual_experiences' ? [{
      id: 'v7', title: 'Fintech Virtual Experience', slug: 'fintech-ve', cover_image: 'cover.jpg',
      description: 'Ship a payments dashboard', cohort_ids: ['another-cohort'],
      available_to_everyone: false,
      industry: 'fintech', role: 'Data Analyst', company: 'Acme Pay',
      tools: ['Excel', 'SQL'], learn_outcomes: ['Build a KPI dashboard'],
      mode: 'dark', custom_accent: '#123456',
      background: 'SECRET BRIEF',
      modules: [
        { id: 'm1', title: 'Week one', description: 'Meet the data', lessons: [
          { id: 'l1', title: 'Meet the team', body: 'SECRET BODY', requirements: ['SECRET DELIVERABLE'] },
        ] },
      ],
    }] : []);

    const res = await GET(request('?ref=fintech-ve&type=virtual_experience'));
    const { item } = await res.json();
    const served = JSON.stringify(item);

    expect(item.company).toBe('Acme Pay');
    expect(item.tools).toEqual(['Excel', 'SQL']);
    expect(item.mode).toBe('dark');
    expect(item.outline).toEqual([
      { id: 'm1', title: 'Week one', description: 'Meet the data', lessons: [{ id: 'l1', title: 'Meet the team' }] },
    ]);
    expect(served).not.toContain('SECRET BRIEF');
    expect(served).not.toContain('SECRET BODY');
    expect(served).not.toContain('SECRET DELIVERABLE');
  });

  it('fills in the real certification overview without ever shipping the exam', async () => {
    // Same rule as the signed-out preview: the overview never carried the questions, and the
    // preview keeps it that way -- a count and the section names only.
    h.rows.mockImplementation((table) => table === 'certifications' ? [{
      id: 'c9', title: 'Excel Analyst', slug: 'excel-analyst', cover_image: 'cover.jpg',
      description: 'Prove your Excel skills', cohort_ids: ['another-cohort'],
      available_to_everyone: false,
      passmark: 70, time_limit: 20, max_attempts: 2,
      questions: [
        { id: 'q1', section: 'practical', question: 'SECRET QUESTION', correctAnswer: 'SECRET ANSWER' },
        { id: 's0', isSection: true },
      ],
    }] : []);

    const res = await GET(request('?ref=excel-analyst&type=certification'));
    const { item } = await res.json();
    const served = JSON.stringify(item);

    expect(item.config.questionCount).toBe(1);
    expect(item.config.passmark).toBe(70);
    expect(item.config.questions).toBeUndefined();
    expect(served).not.toContain('SECRET QUESTION');
    expect(served).not.toContain('SECRET ANSWER');
  });

  it('quotes the configured prices for a locked item, not a fixed set of durations', async () => {
    // A tenant selling only six months has exactly one price row. The page must be able to say
    // so, which it cannot do from hardcoded copy naming 1, 3 and 12 months.
    h.loadPlansForContent.mockResolvedValue([
      { id: 'plan-1', name: 'Data Track', description: null, prices: [
        { id: 'price-6', durationMonths: 6, amount: 600, currency: 'GHS' },
      ] },
    ]);
    h.rows.mockImplementation((table) => table === 'virtual_experiences' ? [{
      id: 'v9', title: 'Locked VE', slug: 'locked-ve', cover_image: 've.jpg',
      description: 'Overview', cohort_ids: ['another-cohort'], available_to_everyone: false,
    }] : []);

    const res = await GET(request('?ref=locked-ve&type=virtual_experience'));
    const { item } = await res.json();

    expect(item.locked).toBe(true);
    expect(item.unlock.plans[0].prices).toEqual([
      { id: 'price-6', durationMonths: 6, amount: 600, currency: 'GHS' },
    ]);
    // sellableOnly asserted, not merely tolerated: a locked item must quote only plans the
    // pricing page would list, or it advertises a purchase checkout goes on to refuse.
    expect(h.loadPlansForContent).toHaveBeenCalledWith(
      expect.anything(),
      {
        contentTable: 'virtual_experiences',
        contentId: 'v9',
      },
      { sellableOnly: true },
    );
  });

  it('does not quote a price for content the learner can already open', async () => {
    h.cohortId.mockReturnValue('cohort-1');
    h.rows.mockImplementation((table) => table === 'virtual_experiences' ? [{
      id: 'v9', title: 'Open VE', slug: 'open-ve', cover_image: 've.jpg',
      description: 'Overview', cohort_ids: ['cohort-1'], available_to_everyone: false,
    }] : []);

    const res = await GET(request('?ref=open-ve&type=virtual_experience'));
    const { item } = await res.json();

    expect(item.locked).toBe(false);
    expect(item.unlock).toBeUndefined();
    expect(h.loadPlansForContent).not.toHaveBeenCalled();
  });

  it('refuses an unauthenticated caller', async () => {
    h.requireStudentUser.mockResolvedValue({ error: new Response('unauthorized', { status: 401 }) });

    const res = await GET(request());

    expect(res.status).toBe(401);
  });

  describe('books', () => {
    const book = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
      id, title, slug: `${id}-slug`, cover_image: null, description: null, category: null,
      cohort_ids: [], available_to_everyone: false, purchasable: true, license_expires_at: null, ...extra,
    });

    it('locks a book for sale, with its price, and opens one the learner bought', async () => {
      h.rows.mockImplementation((table) => {
        if (table === 'books') return [book('b1', 'For sale'), book('b2', 'Bought')];
        if (table === 'book_entitlements') return [{ book_id: 'b2' }];
        if (table === 'book_prices') return [{ book_id: 'b1', currency: 'GHS', amount: '120.00', sale_amount: '100.00', sale_ends_at: null }, { book_id: 'b2', currency: 'GHS', amount: '50' }];
        return [];
      });
      const list = await items();
      expect(byTitle(list, 'For sale')).toMatchObject({ type: 'book', locked: true, prices: [{ currency: 'GHS', amount: 100, original: 120 }], slug: 'b1-slug' });
      expect(byTitle(list, 'Bought').locked).toBe(false);
      expect(byTitle(list, 'Bought').prices).toBeUndefined();
    });

    it('opens books through the cohort, a path, or open-to-everyone, like other content', async () => {
      h.cohortId.mockReturnValue('cohort-9');
      h.rows.mockImplementation((table) => {
        if (table === 'books') return [
          book('b3', 'Cohort book', { cohort_ids: ['cohort-9'], purchasable: false }),
          book('b4', 'Path book', { purchasable: false }),
          book('b5', 'Free book', { available_to_everyone: true, purchasable: false }),
        ];
        if (table === 'learning_paths') return [{ id: 'p9', title: 'Path', cover_image: null, description: null, cohort_ids: ['cohort-9'], item_ids: ['b4'] }];
        return [];
      });
      const list = await items();
      for (const title of ['Cohort book', 'Path book', 'Free book']) expect(byTitle(list, title).locked).toBe(false);
      // Only the free one is in the public store; the program's books are in My Books.
      expect(byTitle(list, 'Free book').inStore).toBe(true);
      expect(byTitle(list, 'Cohort book').inStore).toBe(false);
      expect(byTitle(list, 'Path book').inStore).toBe(false);
    });

    it('hides a locked book nobody can buy, one with no price, and one whose licence ended', async () => {
      h.rows.mockImplementation((table) => {
        if (table === 'books') return [
          book('b6', 'Other cohort only', { cohort_ids: ['cohort-3'], purchasable: false }),
          book('b7', 'No price yet'),
          book('b8', 'Expired', { license_expires_at: '2020-01-01T00:00:00Z' }),
        ];
        if (table === 'book_prices') return [{ book_id: 'b8', currency: 'GHS', amount: 10 }];
        return [];
      });
      const list = await items();
      expect(list.filter(i => i.type === 'book')).toEqual([]);
    });

    it('returns display fields only for a book, never a file path', async () => {
      h.rows.mockImplementation((table) => {
        if (table === 'books') return [{ ...book('b9', 'Book'), file_path: 'b9/file-x.pdf', preview_file_path: 'b9/preview-x.pdf' }];
        if (table === 'book_prices') return [{ book_id: 'b9', currency: 'GHS', amount: 5 }];
        return [];
      });
      const list = await items();
      expect(Object.keys(byTitle(list, 'Book')).sort()).toEqual(
        ['byline', 'bylineLogo', 'category', 'coverImage', 'coverVideo', 'description', 'id', 'inStore', 'locked', 'prices', 'slug', 'title', 'type'],
      );
      expect(JSON.stringify(list)).not.toContain('file-x');
    });

    it('reads prices in chunks, so a large store neither truncates nor overflows the URL', async () => {
      const many = Array.from({ length: 250 }, (_, i) => book(`b${String(i).padStart(3, '0')}`, `Book ${i}`));
      h.rows.mockImplementation((table) => {
        if (table === 'books') return many;
        if (table === 'book_prices') return many.flatMap(b => [{ book_id: b.id, currency: 'GHS', amount: 10 }, { book_id: b.id, currency: 'USD', amount: 1 }]);
        return [];
      });
      const list = await items();
      const booksListed = list.filter(i => i.type === 'book');
      expect(booksListed).toHaveLength(250);
      expect(booksListed.every(b => b.prices.length === 2)).toBe(true);
      const priceChunks = h.inCalls.filter(c => c.table === 'book_prices');
      expect(priceChunks.length).toBeGreaterThan(1);
      expect(Math.max(...priceChunks.map(c => c.size))).toBeLessThanOrEqual(100);
    });

    it('looks a book up by slug without asking for plan prices', async () => {
      h.rows.mockImplementation((table) => {
        if (table === 'books') return [book('b1', 'For sale')];
        if (table === 'book_prices') return [{ book_id: 'b1', currency: 'GHS', amount: 120 }];
        return [];
      });
      const res = await GET(request('?ref=b1-slug&type=book'));
      const { item } = await res.json();
      expect(item).toMatchObject({ id: 'b1', type: 'book', locked: true });
      expect(item.unlock).toBeUndefined();
      expect(h.loadPlansForContent).not.toHaveBeenCalled();
    });
  });
});
