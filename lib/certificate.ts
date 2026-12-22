import 'server-only';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { CertificateSettings } from '@/components/CertificateTemplate';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { chosenTrack, requiredItemIds } from '@/lib/learning-path-tracks';

// Server-only loader for public certificate display data. Shared by the
// /api/certificate route and the server-rendered /certificate/[id] page.
// Keep the response limited to public fields -- never expose student_email.

const svc = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

type CertType = 'course' | 'virtual_experience' | 'learning_path' | 'certification';

/** Instructor tags as a clean list: strings only, trimmed, no blanks or repeats. */
const tagList = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((t): t is string => typeof t === 'string').map(t => t.trim()).filter(Boolean))] : [];

export interface CertificateData {
  certId:           string;
  studentName:      string;
  studentAvatarUrl: string | null;
  studentUsername:  string | null;
  courseName:       string;
  issueDate:        string;
  issuedAt:         string;
  certType:         CertType;
  badgeImageUrl:    string | null;
  settings:         Record<string, any> | null;
  pathItems?:       { id: string; title: string; coverImage: string | null }[];
  pathCoverImage?:  string | null;
  partnerName?:     string | null;
  partnerLogoUrl?:  string | null;
  /** The tags (a learning path's skills) its instructor set on the content, shown as Skills. */
  skills:           string[];
}

export type CertificateResult =
  | { status: 'notfound' }
  | { status: 'revoked' }
  // A read it depends on failed. Shown as a retry, never as a certificate with content missing.
  | { status: 'unavailable' }
  | { status: 'ready'; data: CertificateData };

function mapSettings(raw: any): Record<string, any> | null {
  return raw ? {
    institutionName:    raw.institution_name,
    primaryColor:       raw.primary_color,
    accentColor:        raw.accent_color,
    backgroundImageUrl: raw.background_image_url,
    logoUrl:            raw.logo_url,
    signatureUrl:       raw.signature_url,
    signatoryName:      raw.signatory_name,
    signatoryTitle:     raw.signatory_title,
    certifyText:        raw.certify_text,
    completionText:     raw.completion_text,
    fontFamily:         raw.font_family,
    headingSize:        raw.heading_size,
    paddingTop:         raw.padding_top,
    paddingLeft:        raw.padding_left,
    lineSpacing:        raw.line_spacing,
    alignment:          raw.alignment ?? 'left',
    headerText:         raw.header_text ?? 'Certificate of Completion',
    textPositions:      raw.text_positions ?? undefined,
  } : null;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

export type SampleCertificate = { settings: CertificateSettings | null; issueDate: string };

/** The design on the certificates of these courses, for the home page's animation: the newest one, when their owners differ. */
export const loadSampleCertificate = unstable_cache(async (courseIds: string[]): Promise<SampleCertificate> => {
  const { data: courses, error } = await svc.from('courses').select('user_id').in('id', courseIds);
  if (error) throw error;
  const { data: raw, error: designError } = await svc.from('certificate_defaults').select('*')
    .in('user_id', [...new Set((courses ?? []).map(course => course.user_id))]).eq('content_type', 'default')
    .order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (designError) throw designError;
  const settings = mapSettings(raw) as CertificateSettings | null;
  if (settings?.backgroundImageUrl) settings.backgroundImageUrl = resolveCoverUrl(settings.backgroundImageUrl);
  return { settings, issueDate: fmtDate(new Date().toISOString()) };
}, ['sample-certificate'], { revalidate: 60 });

export async function loadCertificate(id: string): Promise<CertificateResult> {
  const { data: cert, error } = await svc
    .from('certificates')
    .select('id, student_name, issued_at, revoked, course_id, ve_id, learning_path_id, certification_id, student_id')
    .eq('id', id)
    .single();

  if (error || !cert) return { status: 'notfound' };
  if (cert.revoked)   return { status: 'revoked' };

  const { data: studentRow } = await svc
    .from('students')
    .select('avatar_url, username')
    .eq('id', cert.student_id)
    .maybeSingle();
  const studentAvatarUrl = studentRow?.avatar_url ?? null;
  const studentUsername  = studentRow?.username   ?? null;

  const base = {
    certId:      cert.id,
    studentName: cert.student_name,
    studentAvatarUrl,
    studentUsername,
    issueDate:   fmtDate(cert.issued_at),
    issuedAt:    cert.issued_at,
  };

  // VE certificate
  if (cert.ve_id) {
    const { data: ve } = await svc
      .from('virtual_experiences')
      .select('title, user_id, badge_image_url, tags')
      .eq('id', cert.ve_id)
      .single();

    const { data: rawSettings } = ve?.user_id
      ? await svc.from('certificate_defaults').select('*').eq('user_id', ve.user_id).eq('content_type', 'default').maybeSingle()
      : { data: null };

    return {
      status: 'ready',
      data: {
        ...base,
        courseName:    ve?.title ?? 'Virtual Experience',
        certType:      'virtual_experience',
        badgeImageUrl: ve?.badge_image_url ?? null,
        skills:        tagList(ve?.tags),
        settings:      mapSettings(rawSettings),
      },
    };
  }

  // Certification certificate
  if (cert.certification_id) {
    const { data: c } = await svc
      .from('certifications')
      .select('title, user_id, badge_image_url, tags')
      .eq('id', cert.certification_id)
      .maybeSingle();

    // Certification uses its own design when customized, otherwise falls back to the default one.
    let rawSettings: any = null;
    if (c?.user_id) {
      ({ data: rawSettings } = await svc.from('certificate_defaults').select('*')
        .eq('user_id', c.user_id).eq('content_type', 'certification').maybeSingle());
      if (!rawSettings) {
        ({ data: rawSettings } = await svc.from('certificate_defaults').select('*')
          .eq('user_id', c.user_id).eq('content_type', 'default').maybeSingle());
      }
    }

    return {
      status: 'ready',
      data: {
        ...base,
        courseName:    c?.title ?? 'Certification',
        certType:      'certification',
        badgeImageUrl: c?.badge_image_url ?? null,
        skills:        tagList(c?.tags),
        settings:      mapSettings(rawSettings),
      },
    };
  }

  // Learning path certificate
  if (!cert.course_id && cert.learning_path_id) {
    const [{ data: pathRow }, { data: prog, error: progError }] = await Promise.all([
      svc.from('learning_paths')
        .select('title, instructor_id, item_ids, tracks, cover_image, badge_image_url, skills')
        .eq('id', cert.learning_path_id)
        .single(),
      cert.student_id
        ? svc.from('learning_path_progress').select('track_id')
            .eq('learning_path_id', cert.learning_path_id).eq('student_id', cert.student_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    // Read as no track, a failure would issue a core-only certificate without the specialization.
    if (progError) {
      console.error('[certificate] track lookup error:', progError);
      return { status: 'unavailable' };
    }
    // On a path with tracks the certificate lists what this learner took (core + their track)
    // and names the track.
    const track = pathRow ? chosenTrack(pathRow, (prog as any)?.track_id) : null;
    const path = pathRow ? { ...pathRow, item_ids: requiredItemIds(pathRow, track?.id) } : pathRow;

    const [{ data: rawSettings }, pathItemsResult] = await Promise.all([
      path?.instructor_id
        ? svc.from('certificate_defaults').select('*').eq('user_id', path.instructor_id).eq('content_type', 'default').maybeSingle()
        : Promise.resolve({ data: null }),
      (path?.item_ids ?? []).length > 0
        ? Promise.all([
            svc.from('courses').select('id, title, cover_image').in('id', path!.item_ids),
            svc.from('virtual_experiences').select('id, title, cover_image').in('id', path!.item_ids),
            svc.from('certifications').select('id, title, cover_image').in('id', path!.item_ids),
          ])
        : Promise.resolve(null),
    ]);

    let pathItems: { id: string; title: string; coverImage: string | null }[] = [];
    if (pathItemsResult && path?.item_ids) {
      const [{ data: pCourses }, { data: pVes }, { data: pCerts }] = pathItemsResult as any;
      const itemMap: Record<string, { title: string; coverImage: string | null }> = Object.fromEntries([
        ...(pCourses ?? []).map((r: any) => [r.id, { title: r.title, coverImage: r.cover_image ?? null }]),
        ...(pVes     ?? []).map((r: any) => [r.id, { title: r.title, coverImage: r.cover_image ?? null }]),
        ...(pCerts   ?? []).map((r: any) => [r.id, { title: r.title, coverImage: r.cover_image ?? null }]),
      ]);
      pathItems = (path.item_ids as string[]).map(itemId => ({ id: itemId, ...itemMap[itemId] })).filter(r => r.title);
    }

    return {
      status: 'ready',
      data: {
        ...base,
        courseName:     path?.title ? (track ? `${path.title}: ${track.name} track` : path.title) : 'Learning Path',
        certType:       'learning_path',
        badgeImageUrl:  (path as any)?.badge_image_url ?? null,
        pathItems,
        pathCoverImage: (path as any)?.cover_image ?? null,
        skills:         tagList((path as any)?.skills),
        settings:       mapSettings(rawSettings),
      },
    };
  }

  // Course certificate
  const { data: content } = await svc
    .from('courses')
    .select('title, user_id, badge_image_url, partner_id, tags')
    .eq('id', cert.course_id)
    .maybeSingle();

  const [{ data: rawSettings }, { data: partner }] = await Promise.all([
    content?.user_id
      ? svc.from('certificate_defaults').select('*').eq('user_id', content.user_id).eq('content_type', 'default').maybeSingle()
      : Promise.resolve({ data: null }),
    content?.partner_id
      ? svc.from('partners').select('name, logo_url').eq('id', content.partner_id).eq('is_active', true).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    status: 'ready',
    data: {
      ...base,
      courseName:    content?.title || 'Course',
      certType:      'course',
      badgeImageUrl: content?.badge_image_url ?? null,
      partnerName:    partner?.name ?? null,
      partnerLogoUrl: partner?.logo_url ?? null,
      skills:        tagList(content?.tags),
      settings:      mapSettings(rawSettings),
    },
  };
}
