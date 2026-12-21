/**
 * The full catalogue for the Explore section: everything published, each marked locked or not.
 *
 * WHY THIS ROUTE EXISTS AT ALL. RLS on courses and virtual_experiences restricts SELECT to rows the
 * student is entitled to, so the browser cannot read a locked row -- not even its title. That is
 * the right default and it is what makes the padlock real rather than cosmetic: a locked item
 * cannot be opened even by someone bypassing the UI, because the database refuses the content.
 *
 * It also means the policy cannot simply be widened to show the catalogue. RLS is row-level, so
 * allowing a locked course's row would allow `courses.questions` with it -- the answers included.
 * Hence a service-role read that returns ONLY display fields, listed explicitly below. Nothing here
 * selects questions, lessons, scenarios or answer keys, and nothing should ever be added that does.
 *
 * The `locked` flag mirrors the RLS rules rather than inventing its own, or a student would see a
 * padlock on something they can actually open.
 */
import { normalizeCoverVideo, type CoverVideo } from '@/lib/course-schema';
import { NextRequest, NextResponse } from 'next/server';
import { requireStudentUser, isAuthError } from '@/lib/api-auth';
import { adminClient } from '@/lib/admin-client';
import { fetchAllRows, fetchAllRowsByIds } from '@/lib/fetch-all-rows';
import { courseContentCounts, courseXpOnOffer } from '@/lib/course-progress';
import { pointsSystemFromCourseRow } from '@/lib/course-schema';
import { VE_PREVIEW_COLUMNS, vePreviewFields } from '@/lib/ve-preview';
import { itemCategory, pathItemFromRow, type CataloguePathItem } from '@/lib/catalogue-path-items';
import { cleanList, previewFacts } from '@/lib/catalogue-preview-facts';
import { pathOverviewFields } from '@/lib/path-overview';
import { isLicenseExpired } from '@/lib/books/schema';
import { shownPrice, type PriceRow, type ShownPrice } from '@/lib/books/pricing';
import { CERTIFICATION_PREVIEW_COLUMNS, certificationPreviewConfig } from '@/lib/certification-preview';
import { loadAlumniOffer, withAlumniOffer } from '@/lib/alumni-offer';
import {
  loadPlansForContent,
  type PlanWithPrices,
  type PurchasableContentTable,
} from '@/lib/subscription-plan-access';

export const dynamic = 'force-dynamic';

export type CatalogueType = 'course' | 'learning_path' | 'virtual_experience' | 'certification' | 'book';

export interface CatalogueItem {
  id: string;
  type: CatalogueType;
  title: string;
  slug: string | null;
  coverImage: string | null;
  coverVideo: CoverVideo | null;
  description: string | null;
  category: string | null;
  /** A course's partner ("Offered by ...") or an experience's role. */
  byline?: string | null;
  bylineLogo?: string | null;
  /** Preview facts, present only when the item has them. */
  outcomes?: string[];
  level?: string;
  duration?: string;
  tools?: string[];
  examMinutes?: number;
  passmark?: number;
  topics?: string[];
  locked: boolean;
  pathItems?: CataloguePathItem[];
  /** Only ever set on a single-item lookup of a locked item. */
  unlock?: { plans: PlanWithPrices[] };
  /** Books only: what a locked book costs to buy on its own (book_prices). */
  prices?: ShownPrice[];
  /**
   * Books only: whether the public store lists it (for sale with a price, or open to everyone).
   * A book the learner has only through their cohort is not in the store, so Explore sends them
   * to My Books for it instead of to a store page that would not find it.
   */
  inStore?: boolean;
}

type Partner = { name: string; logo_url: string | null; is_active: boolean };

type Row = {
  id: string;
  title: string | null;
  slug?: string | null;
  cover_image: string | null;
  cover_video?: unknown;
  description: string | null;
  category?: string | null;
  industry?: string | null;
  role?: string | null;
  company?: string | null;
  learn_outcomes?: string[] | null;
  difficulty?: string | null;
  duration?: string | null;
  tools?: string[] | null;
  time_limit?: number | null;
  passmark?: number | null;
  topics?: string[] | null;
  /** A course's or experience's tags (migrations 246, 248); cards and the preview show them as topics. */
  tags?: string[] | null;
  skills?: string[] | null;
  authors?: string[] | null;
  // One partner per course; the untyped client infers a to-one join as a list.
  partner?: Partner | Partner[] | null;
  cohort_ids: string[] | null;
  available_to_everyone?: boolean | null;
};

type BookRow = Row & {
  purchasable?: boolean | null;
  license_expires_at?: string | null;
};

type PathRow = Row & {
  item_ids?: string[] | null;
  tracks?: unknown;
  tracks_optional?: boolean | null;
  overview?: string | null;
  skills?: string[] | null;
  who_should_take?: string[] | null;
  tools?: string[] | null;
};

// Books are not sold through plans (they are bought one at a time), so they have no entry here.
const CONTENT_TABLE_BY_TYPE: Partial<Record<CatalogueType, PurchasableContentTable>> = {
  course: 'courses',
  learning_path: 'learning_paths',
  virtual_experience: 'virtual_experiences',
  certification: 'certifications',
};

export async function GET(req: NextRequest) {
  const auth = await requireStudentUser(req);
  if (isAuthError(auth)) return auth.error;

  const db = adminClient();

  const { data: profile, error: profileError } = await db
    .from('students')
    .select('cohort_id')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (profileError) {
    console.error('[student/catalogue] profile lookup failed', profileError.message);
    return NextResponse.json({ error: 'Could not load the catalogue.' }, { status: 500 });
  }
  const cohortId: string | null = profile?.cohort_id ?? null;

  // Every read is paged: a catalogue grows with the tenant, and the row cap truncates SILENTLY,
  // which here would read as "that course does not exist".
  //
  // Written out rather than looped over a table name, because a non-literal column string defeats
  // the client's row-type inference and the whole point of this route is that its projection is
  // pinned to display fields.
  try {
    const [courses, paths, ves, certifications, books, entitlements] = await Promise.all([
      fetchAllRows<Row>((from, to) => db.from('courses')
        .select('id, title, slug, cover_image, cover_video, description, category, learn_outcomes, difficulty, tags, tools, cohort_ids, available_to_everyone, partner:partners(name, logo_url, is_active)', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to)),
      fetchAllRows<PathRow>((from, to) => db.from('learning_paths')
        .select('id, title, cover_image, cover_video, description, cohort_ids, item_ids, tracks, tracks_optional, available_to_everyone, overview, skills, who_should_take, tools', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to)),
      fetchAllRows<Row>((from, to) => db.from('virtual_experiences')
        .select('id, title, slug, cover_image, cover_video, description, industry, role, company, difficulty, duration, tools, tags, cohort_ids, available_to_everyone', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to)),
      fetchAllRows<Row>((from, to) => db.from('certifications')
        .select('id, title, slug, cover_image, cover_video, description, learn_outcomes, time_limit, passmark, cohort_ids, available_to_everyone', { count: 'exact' })
        .eq('status', 'published').order('id').range(from, to)),
      // Books with a file, or link products (migration 243; save_book only publishes one with its
      // address). The file path itself is a filter, never selected: it must not reach the browser
      // (downloads go through /api/books/[id]/file, which re-checks access).
      fetchAllRows<BookRow>((from, to) => db.from('books')
        .select('id, title, slug, cover_image, description, category, topics, skills, authors, difficulty, cohort_ids, available_to_everyone, purchasable, license_expires_at', { count: 'exact' })
        .eq('status', 'published').or('file_path.not.is.null,format.eq.link').order('id').range(from, to)),
      // Books the learner bought or was given open like anything else they have access to.
      fetchAllRows<{ book_id: string }>((from, to) => db.from('book_entitlements')
        .select('book_id', { count: 'exact' })
        .eq('student_id', auth.user.id).is('revoked_at', null).order('book_id').range(from, to)),
    ]);

    // A course or VE inside a learning path assigned to the student's cohort is reachable through
    // that path, which RLS honours. Miss this and a student sees a padlock on something they can
    // already open from their own learning.
    const grantedByPath = new Set<string>();
    for (const p of paths) {
      const reaches = p.available_to_everyone === true
        || (!!cohortId && (p.cohort_ids ?? []).includes(cohortId));
      if (!reaches) continue;
      for (const id of p.item_ids ?? []) grantedByPath.add(id);
    }

    const inCohort = (row: Row) => !!cohortId && (row.cohort_ids ?? []).includes(cohortId);

    // Descriptions come along: these rows already carry them, and a path preview that drops them
    // tells a signed-in learner less about the contents than a signed-out one is told.
    const displayById = new Map<string, CataloguePathItem>();
    for (const [rows, type] of [
      [courses, 'course'],
      [ves, 'virtual_experience'],
      [certifications, 'certification'],
    ] as const) {
      for (const r of rows) displayById.set(r.id, pathItemFromRow(r, type));
    }

    const partnerOf = (r: Row) => {
      const p = Array.isArray(r.partner) ? r.partner[0] : r.partner;
      return p?.is_active ? p : null;
    };
    const map = (rows: Row[], type: CatalogueType, viaPath: boolean): CatalogueItem[] =>
      rows.map(r => ({
        id: r.id,
        type,
        title: r.title ?? 'Untitled',
        slug: r.slug ?? null,
        coverImage: r.cover_image ?? null,
        coverVideo: normalizeCoverVideo(r.cover_video),
        description: r.description ?? null,
        // An experience is grouped by its industry, the way the landing page shows it.
        category: itemCategory(r),
        // Who it is from, as My Learning shows it: a course's partner, an experience's role.
        byline: partnerOf(r) ? `Offered by ${partnerOf(r)!.name}` : ([r.role, r.company].filter(Boolean).join(', ')
          || (cleanList(r.authors).length ? `By ${cleanList(r.authors).join(', ')}` : null)),
        bylineLogo: partnerOf(r)?.logo_url ?? null,
        // A path has its own overview fields (pathOverviewFields below).
        ...(type === 'learning_path' ? {} : previewFacts(r)),
        // A course's or experience's tags, every one of them (previewFacts keeps four topics, for books).
        ...((type === 'course' || type === 'virtual_experience') && cleanList(r.tags).length ? { topics: cleanList(r.tags) } : {}),
        locked: !(
          r.available_to_everyone === true
          || inCohort(r)
          || (viaPath && grantedByPath.has(r.id))
        ),
        ...(type === 'learning_path'
          ? {
              pathItems: ((r as PathRow).item_ids ?? []).map(id => displayById.get(id)).filter(Boolean) as CataloguePathItem[],
              ...pathOverviewFields(r),
            }
          : {}),
      }));

    // Books follow lib/books/access.ts canReadBook: open through the same cohort, path and
    // open-to-everyone rules, or a purchase. A locked book is listed only when it can actually be
    // bought (for sale, with a price, licence current); a locked book nobody can buy is not shown,
    // as the store does not show it either.
    const owned = new Set(entitlements.map(e => e.book_id));
    const sellable = books.filter(b => b.purchasable === true).map(b => b.id);
    const pricesByBook = new Map<string, ShownPrice[]>();
    if (sellable.length) {
      // Chunked and paged like every other catalogue read: a truncated or oversized price query
      // would silently drop books from Explore or send them to the wrong page. (book_id, currency)
      // is unique, so ordering by both keeps page boundaries stable.
      const priceRows = await fetchAllRowsByIds<PriceRow & { book_id: string }>(sellable, (ids, from, to) =>
        db.from('book_prices').select('book_id, currency, amount, sale_amount, sale_ends_at', { count: 'exact' })
          .in('book_id', ids).order('book_id').order('currency').range(from, to));
      for (const p of priceRows) {
        const amount = Number(p.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        pricesByBook.set(p.book_id, [...(pricesByBook.get(p.book_id) ?? []), shownPrice(p)]);
      }
    }
    const bookItems: CatalogueItem[] = [];
    for (const item of map(books, 'book', true)) {
      const row = books.find(b => b.id === item.id)!;
      const open = !item.locked || owned.has(item.id);
      if (isLicenseExpired(row.license_expires_at)) continue;
      const prices = pricesByBook.get(item.id) ?? [];
      const forSale = row.purchasable === true && prices.length > 0;
      const inStore = forSale || row.available_to_everyone === true;
      if (open) bookItems.push({ ...item, locked: false, inStore });
      else if (forSale) bookItems.push({ ...item, prices, inStore });
    }

    const items: CatalogueItem[] = [
      // All four catalogue types can be offered to everyone. Otherwise direct access comes from
      // the learner's cohort, while courses, virtual experiences, and certifications can also
      // inherit access from an eligible learning path.
      ...map(courses, 'course', true),
      ...map(paths, 'learning_path', false),
      ...map(ves, 'virtual_experience', true),
      ...map(certifications, 'certification', true),
      ...bookItems,
    ];

    const ref = req.nextUrl.searchParams.get('ref')?.trim();
    if (ref) {
      const requestedType = req.nextUrl.searchParams.get('type') as CatalogueType | null;
      const item = items.find(candidate =>
        (candidate.id === ref || candidate.slug === ref)
        && (!requestedType || candidate.type === requestedType),
      ) ?? null;
      if (!item) return NextResponse.json({ item: null });

      // A locked item is a shop window, so it has to be able to say what opening it costs.
      // The answer is whatever an admin actually configured -- a plan selling only six months
      // has exactly one price here -- rather than a sentence naming durations that may not be
      // on sale. Prices only, never the plan's full contents: this route still describes a
      // locked item without handing over what is inside it.
      //
      // Sellable plans only. No renewal exemption belongs here: a locked item is by definition
      // one the learner's own plan does not open, so their plan is never the answer.
      const contentTable = CONTENT_TABLE_BY_TYPE[item.type];
      if (item.locked && contentTable) {
        // The prices this learner would be charged: an alumnus inside their offer window sees it.
        const [plans, alumniOffer] = await Promise.all([
          loadPlansForContent(
            db,
            {
              contentTable,
              contentId: item.id,
            },
            { sellableOnly: true },
          ),
          // Display only: without the offer the learner sees the plan price, and checkout applies it.
          loadAlumniOffer(db, auth.user.id).catch(() => null),
        ]);
        item.unlock = {
          plans: plans.map(plan => ({ ...plan, prices: plan.prices.map(price => withAlumniOffer(price, alumniOffer)) })),
        };
      }

      if (item.type === 'course' && item.locked) {
        // Appearance and the "what you get" counts join the title-only outline. They are
        // presentation, not content: without them the locked detail page falls back to its own
        // defaults and shows the wrong theme, accent and font for the course being sold, and it
        // can say nothing about the exercises the outline withholds.
        const { data: course } = await db
          .from('courses')
          .select('questions, mode, theme, font, custom_accent, points_enabled, points_base, points_system, learn_outcomes')
          .eq('id', item.id)
          .maybeSingle();
        const outline = ((course?.questions ?? []) as any[]).flatMap(question => {
          if (question?.isSection && question.sectionTitle) {
            return [{ id: String(question.id), type: 'section', title: String(question.sectionTitle) }];
          }
          if (question?.lesson?.title) {
            return [{ id: String(question.id), type: 'lesson', title: String(question.lesson.title) }];
          }
          return [];
        });
        const contentCounts = courseContentCounts(course?.questions ?? []);
        return NextResponse.json({ item: {
          ...item,
          outline,
          mode: course?.mode ?? null,
          theme: course?.theme ?? null,
          font: course?.font ?? null,
          customAccent: course?.custom_accent ?? null,
          // "What you'll learn" is sales copy the author wrote for this page, not course material.
          learnOutcomes: Array.isArray(course?.learn_outcomes) ? course.learn_outcomes : [],
          lessonCount: contentCounts.lessons,
          exerciseCount: contentCounts.exercises,
          xpOnOffer: courseXpOnOffer(course?.questions ?? [], pointsSystemFromCourseRow(course)),
        } });
      }
      // A locked virtual experience fills in the real VE overview rather than a second, simpler
      // page. Display fields and title-only module names; the brief, lesson bodies, requirements
      // and dataset stay on the server.
      if (item.type === 'virtual_experience' && item.locked) {
        const { data: ve } = await db
          .from('virtual_experiences')
          .select(VE_PREVIEW_COLUMNS)
          .eq('id', item.id)
          .maybeSingle();
        return NextResponse.json({ item: { ...item, ...vePreviewFields(ve) } });
      }

      // A certification a learner cannot sit yet fills in its real overview. Its questions were
      // never in the overview payload to begin with -- they are handed out when the clock starts --
      // so this reads them only to count them and to name the sections present.
      if (item.type === 'certification' && item.locked) {
        const { data: cert } = await db
          .from('certifications')
          .select(CERTIFICATION_PREVIEW_COLUMNS)
          .eq('id', item.id)
          .maybeSingle();
        return NextResponse.json({ item: { ...item, config: certificationPreviewConfig(cert) } });
      }

      return NextResponse.json({ item });
    }

    return NextResponse.json({ items });
  } catch (e: any) {
    console.error('[student/catalogue] load failed', e?.message ?? e);
    return NextResponse.json({ error: 'Could not load the catalogue.' }, { status: 500 });
  }
}
