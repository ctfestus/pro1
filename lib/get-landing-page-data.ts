import 'server-only';

import { normalizeCoverVideo, type CoverVideo } from '@/lib/course-schema';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { adminClient } from './admin-client';
import { resolveCoverUrl } from './cloudinary-url';
import type { SiteConfig } from './site-templates';
import { cleanList, previewFacts, type PreviewFacts } from './catalogue-preview-facts';

export type PathCourse = {
  id: string;
  title: string;
  imageUrl: string;
  slug: string;
  type?: 'course' | 've' | 'certification';
};

export type ProgrammeItem = {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  /** The cover video, when there is one: its card shows a play button. */
  coverVideo?: CoverVideo | null;
  badge: string;
  difficulty?: string;
  type: 'course' | 've' | 'path' | 'certification';
  slug: string;
  category?: string;
  partnerName?: string;
  partnerLogoUrl?: string;
  /** An experience's role and company, under the title in the hover preview. */
  byline?: string;
  /** The byline's two parts, for the pricing page, which leads with the role. */
  role?: string;
  company?: string;
  /** A course's tags (topics such as AI), every one of them. */
  tags?: string[];
  pathCourses?: PathCourse[];
} & PreviewFacts;

export type LandingPageData = {
  config: Partial<SiteConfig>;
  programmes: ProgrammeItem[];
  programmesError: boolean;
};

export const getLandingSiteSettings = unstable_cache(
  async (): Promise<{ config: Partial<SiteConfig> }> => {
    const { data, error } = await adminClient()
      .from('site_settings')
      .select('config')
      .eq('singleton', true)
      .maybeSingle();

    if (error) throw error;
    return {
      config: (data?.config ?? {}) as Partial<SiteConfig>,
    };
  },
  ['landing-site-settings'],
  { revalidate: 60, tags: ['landing-site-settings'] },
);

export async function getLandingSiteSettingsOrDefault() {
  try {
    return await getLandingSiteSettings();
  } catch {
    return { config: {} as Partial<SiteConfig> };
  }
}

const getProgrammes = unstable_cache(
  async (): Promise<ProgrammeItem[]> => {
    const publicClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );

    // What a visitor without an account can actually obtain. The published_* views list every
    // published row, so without this the page advertises bootcamp-cohort content nobody outside
    // that cohort can get -- a dead-end click, and private client delivery on a public marketing
    // page. The view applies the same rule the content detail page enforces.
    //
    // Read FIRST, and a failure here throws rather than falling back to showing everything.
    // Failing open would restore the leak precisely when the guard is broken or the migration has
    // not been applied -- the one moment it has to hold. The caller reports programmesError, and
    // the page says so, which is the honest outcome.
    const offeredResult = await publicClient
      .from('publicly_offered_content')
      .select('content_table,content_id');
    if (offeredResult.error) throw offeredResult.error;
    const offeredRows = offeredResult.data ?? [];
    const offeredIds = (table: string) =>
      offeredRows.filter(row => row.content_table === table).map(row => row.content_id);
    const courseIds = offeredIds('courses');
    const experienceIds = offeredIds('virtual_experiences');
    const offeredPathIds = offeredIds('learning_paths');
    const certificationIds = offeredIds('certifications');

    // Ordered by title so that which rows fall past each limit is predictable; the views carry no
    // date or position to sort by. The id filter has to go on the query, not on its results. Filtering afterwards lets private
    // rows occupy the row budget and pushes genuine public offerings off the page entirely.
    const empty = { data: [] as any[], error: null };
    const [coursesResult, experiencesResult, pathsResult, certificationsResult] = await Promise.all([
      courseIds.length
        ? publicClient.from('published_courses').select('id,title,cover_image,cover_video,slug,category,description,partner_name,partner_logo_url').in('id', courseIds).order('title').limit(100)
        : empty,
      experienceIds.length
        ? publicClient.from('published_virtual_experiences').select('id,title,cover_image,cover_video,slug,tagline,difficulty,industry').in('id', experienceIds).order('title').limit(12)
        : empty,
      offeredPathIds.length
        ? publicClient.from('published_learning_paths').select('id,title,description,cover_image,cover_video').in('id', offeredPathIds).order('title').limit(100)
        : empty,
      // Certifications come from their own gated view rather than a published_* one: the base
      // table denies anon SELECT because it holds the exam bank, and publicly_offered_certifications
      // exposes the card columns only. See migration 208.
      certificationIds.length
        ? publicClient.from('publicly_offered_certifications').select('id,title,description,cover_image,cover_video,slug,cert_type').in('id', certificationIds).order('title').limit(12)
        : empty,
    ]);

    const catalogueError = coursesResult.error || experiencesResult.error || pathsResult.error;
    if (catalogueError) throw catalogueError;

    // Certifications are deliberately NOT part of that throw. The gate above fails closed because
    // a broken gate could publish private cohort content -- that is a leak, and an error page is
    // the safer outcome. This view only ever exposes card columns, so a failure here is an
    // availability problem instead: dropping certifications while still showing courses, paths
    // and experiences is strictly better than replacing the whole catalogue with an error.
    // It also means this code can ship before migration 208 is applied without emptying the
    // homepage of every tenant that has a publicly offered certification.
    if (certificationsResult.error) {
      console.warn('[landing] certification cards unavailable:', certificationsResult.error.message);
    }

    // The hover preview's details (what you will learn, duration, tools, exam time, pass mark) are
    // not in the public views. They are display text, read with the service role and only for the
    // rows the gate above already offers to everyone. A failure costs the preview its details,
    // never the catalogue.
    const db = adminClient();
    const extraResults = await Promise.all([
      courseIds.length ? db.from('courses').select('id,difficulty,tags,tools').in('id', courseIds) : empty,
      experienceIds.length ? db.from('virtual_experiences').select('id,role,company,duration,tools,tags,learn_outcomes').in('id', experienceIds) : empty,
      certificationIds.length ? db.from('certifications').select('id,learn_outcomes,time_limit,passmark').in('id', certificationIds) : empty,
      offeredPathIds.length ? db.from('learning_paths').select('id,skills,tools').in('id', offeredPathIds) : empty,
    ]);
    const extras = new Map<string, any>();
    for (const result of extraResults) {
      if (result.error) console.warn('[landing] preview details unavailable:', result.error.message);
      else for (const row of result.data ?? []) extras.set(row.id, row);
    }

    const courses: ProgrammeItem[] = (coursesResult.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description ?? '',
      imageUrl: resolveCoverUrl(row.cover_image),
      coverVideo: normalizeCoverVideo(row.cover_video),
      badge: 'Course',
      type: 'course',
      slug: row.slug,
      category: row.category ?? '',
      partnerName: row.partner_name ?? undefined,
      partnerLogoUrl: row.partner_logo_url ?? undefined,
      // Level and tools for the card and pop-up. Learning outcomes stay off the course pop-up here;
      // the course page lists them. Tags are read whole: previewFacts keeps only four topics.
      ...previewFacts({ difficulty: extras.get(row.id)?.difficulty, tools: extras.get(row.id)?.tools }),
      tags: cleanList(extras.get(row.id)?.tags),
    }));

    const experiences: ProgrammeItem[] = (experiencesResult.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      description: row.tagline ?? row.industry ?? '',
      imageUrl: resolveCoverUrl(row.cover_image),
      coverVideo: normalizeCoverVideo(row.cover_video),
      badge: 'Guided Project',
      difficulty: row.difficulty
        ? row.difficulty.charAt(0).toUpperCase() + row.difficulty.slice(1)
        : undefined,
      type: 've',
      slug: row.slug,
      category: row.industry
        ? row.industry.charAt(0).toUpperCase() + row.industry.slice(1)
        : '',
      byline: [extras.get(row.id)?.role, extras.get(row.id)?.company].filter(Boolean).join(', ') || undefined,
      role: extras.get(row.id)?.role || undefined,
      company: extras.get(row.id)?.company || undefined,
      ...previewFacts({ ...extras.get(row.id), difficulty: row.difficulty }),
      tags: cleanList(extras.get(row.id)?.tags),
    }));

    const certifications: ProgrammeItem[] = (certificationsResult.error ? [] : certificationsResult.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description ?? '',
      imageUrl: resolveCoverUrl(row.cover_image),
      coverVideo: normalizeCoverVideo(row.cover_video),
      badge: 'Certification',
      type: 'certification',
      slug: row.slug,
      // Career or Technology, which is what the card tag shows. Not used for grouping: the
      // section stays one row.
      category: row.cert_type === 'career' ? 'Career' : 'Technology',
      ...previewFacts(extras.get(row.id) ?? {}),
    }));

    const pathRows = pathsResult.data ?? [];
    const pathIds = pathRows.map((row) => row.id);
    const pathCourseMap: Record<string, PathCourse[]> = {};
    if (pathIds.length > 0) {
      const pathItemsResult = await publicClient
        .from('published_path_items')
        .select('path_id,id,title,cover_image,slug,type,position')
        .in('path_id', pathIds)
        .order('position');

      if (pathItemsResult.error) throw pathItemsResult.error;
      (pathItemsResult.data ?? []).forEach((row) => {
        if (!pathCourseMap[row.path_id]) pathCourseMap[row.path_id] = [];
        pathCourseMap[row.path_id].push({
          id: row.id,
          title: row.title,
          imageUrl: resolveCoverUrl(row.cover_image),
          slug: row.slug,
          type: row.type,
        });
      });
    }

    const paths: ProgrammeItem[] = pathRows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description ?? '',
      imageUrl: resolveCoverUrl(row.cover_image),
      coverVideo: normalizeCoverVideo(row.cover_video),
      badge: 'Learning Path',
      type: 'path',
      slug: '',
      category: '',
      pathCourses: pathCourseMap[row.id] ?? [],
      // A path's skills are its tags; its tools show as logos, as on the other cards.
      tags: cleanList(extras.get(row.id)?.skills),
      tools: cleanList(extras.get(row.id)?.tools),
    }));

    return [...courses, ...experiences, ...certifications, ...paths];
  },
  ['landing-programmes-v7'],
  { revalidate: 60, tags: ['landing-programmes'] },
);

/**
 * The catalogue for pages that only need it to populate the shared nav. Unlike the landing page,
 * a failure here is not worth an error state: the nav simply offers nothing rather than the page
 * refusing to render.
 */
export async function getLandingProgrammesOrEmpty(): Promise<ProgrammeItem[]> {
  try {
    return await getProgrammes();
  } catch {
    return [];
  }
}

export async function getLandingPageData(): Promise<LandingPageData> {
  const [settingsResult, programmesResult] = await Promise.allSettled([
    getLandingSiteSettings(),
    getProgrammes(),
  ]);

  const settings = settingsResult.status === 'fulfilled'
    ? settingsResult.value
    : { config: {} };
  const programmes = programmesResult.status === 'fulfilled'
    ? { items: programmesResult.value, error: false }
    : { items: [], error: true };

  return {
    ...settings,
    programmes: programmes.items,
    programmesError: programmes.error,
  };
}
