'use client';

import { LevelBars } from '@/components/CataloguePreview';
import { contentPath } from '@/lib/content-link';

import { accentColorFor } from '@/lib/theme-types';
import { DEFAULT_VE_ACCENT, readableAccent } from '@/lib/ve-accent';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { motion, AnimatePresence } from 'motion/react';
import { CircleNotch as Loader2, CheckCircle as CheckCircle2, ArrowRight, Buildings as Building2, ArrowSquareOut as ExternalLink, CalendarBlank as Calendar, DownloadSimple as Download, ListChecks, VideoCamera as Video, Clock, LockSimple as Lock, SealCheck as BadgeCheck, MonitorPlay, Briefcase, Signpost, IconContext } from '@phosphor-icons/react';
import { AnimatedField, ThemeColor, ThemeMode } from '@/components/AnimatedField';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { courseContentCounts, crossesLessonMidpoint } from '@/lib/course-progress';
import dynamic from 'next/dynamic';
// The players load in a second download, so they show the same spinner the course player shows
// while it checks progress, rather than a blank page. (Options must stay inline object literals.)
const CourseTaker = dynamic(() => import('@/components/CourseTaker').then((m) => m.CourseTaker), { ssr: false, loading: () => <PlayerLoading /> });
const VirtualExperienceTaker = dynamic(() => import('@/components/VirtualExperienceTaker'), { ssr: false, loading: () => <PlayerLoading /> });
const CertificationTaker = dynamic(() => import('@/components/CertificationTaker'), { ssr: false, loading: () => <DetailSkeleton /> });

function PlayerLoading() {
  return (
    <div role="status" aria-label="Loading" className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
      <Loader2 className="w-8 h-8 animate-spin" style={{ color: '#a1a1aa' }} />
    </div>
  );
}
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { FormMenuSelect } from '@/components/FormMenuSelect';
import { LIGHT_C } from '@/lib/theme';
import { sanitizeRichText } from '@/lib/sanitize';
import { RecommendedProducts } from '@/components/RecommendedProducts';
import { getFontById } from '@/lib/fonts';
import { buildGoogleCalUrl, buildOutlookCalUrl, buildYahooCalUrl, downloadIcs, buildCalendarFields, isRecurring } from '@/lib/calendar-links';
import { sessionStartInstant } from '@/lib/event-sessions';
import { toEventView } from '@/lib/events/public-event';
import type { SocialKey } from '@/lib/books/store';
import { EventPageView } from '@/components/events/store/EventPageView';
import { Countdown } from '@/components/events/store/Countdown';
import { CARD_SHADOW } from '@/components/books/store/card-style';
import { normalizeCoverVideo, pointsSystemFromCourseRow } from '@/lib/course-schema';
import { StudentModeBanner } from '@/components/student/StudentModeBanner';
import { pathCoreOnly } from '@/components/student/courses-paths';
import { publicGuide } from '@/components/ve/guide';
import { MoreLikeThis } from './MoreLikeThis';
import { DetailSkeleton } from '@/components/DetailSkeleton';
import { SOCIAL_LOGOS } from '@/components/social-logos';
import { DetailPage, type PageChrome } from '@/components/public-page/DetailPage';
import { DetailPageSkeleton } from '@/components/public-page/DetailPageSkeleton';
import { itemOffer } from '@/components/public-page/offer';
import { useToolNames } from '@/lib/use-tool-icons';
import { Audience, Instructor, Manager, Outcomes, Outline, PathSteps, Skills, ToolsAndTopics, type PathStep } from '@/components/public-page/sections';
import { CertificationPriceCard } from './CertificationPriceCard';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import type { StoreInstructor } from '@/lib/books/store';
import { clearStudentMode, getStudentMode, installStudentModeFetchBridge, type StudentModeContext } from '@/lib/student-mode-client';
import { useC } from '@/lib/theme';
import { enrollLabel, leadOffer, pricingHrefFor } from '@/lib/unlock-pricing';
import { signInHref } from '@/lib/auth-redirect';
import { toPlainText, looksLikeHtml } from '@/lib/plain-text';
import { PromoCard } from '@/components/PromoCard';
import { DiscountScrollPopup } from '@/components/DiscountScrollPopup';
import { promotionForItem, type PromotionTeaser } from '@/lib/pricing-offer';
import { contentPageTitle, keepDocumentTitle } from '@/lib/document-title';

// --- Social platform data (mirrors page.tsx) ---
const SOCIAL_PLATFORMS = [
  { id: 'linkedin',  name: 'LinkedIn',    placeholder: 'linkedin.com/in/username' },
  { id: 'twitter',   name: 'X (Twitter)', placeholder: 'x.com/username'           },
  { id: 'instagram', name: 'Instagram',   placeholder: 'instagram.com/username'   },
  { id: 'facebook',  name: 'Facebook',    placeholder: 'facebook.com/username'    },
  { id: 'tiktok',    name: 'TikTok',      placeholder: 'tiktok.com/@username'     },
  { id: 'youtube',   name: 'YouTube',     placeholder: 'youtube.com/@channel'     },
  { id: 'github',    name: 'GitHub',      placeholder: 'github.com/username'      },
  { id: 'website',   name: 'Website',     placeholder: 'https://yourwebsite.com' },
];

const buttonThemes: Record<ThemeColor, string> = {
  forest:  'bg-[#00bf63] hover:bg-[#00a050] text-white',
  lime:    'bg-[#ADEE66] hover:bg-[#9ad94d] text-black',
  emerald: 'bg-emerald-500 hover:bg-emerald-600 text-white',
  rose:    'bg-rose-500 hover:bg-rose-600 text-white',
  amber:   'bg-amber-500 hover:bg-amber-600 text-white',
  ocean:   'bg-[#3E93FF] hover:bg-[#2f7fe0] text-white',
};

function stripExerciseSecrets(questions: any[] = []) {
  return questions.map(q => {
    if (!q || typeof q !== 'object') return q;
    const { sqlSolution, sqlExpectedResult, pythonSolution, pythonExpectedOutput, ...safeQuestion } = q;
    if (q.type === 'python_exercise') {
      return {
        ...safeQuestion,
        pythonHasExpectedOutput: !!String(pythonExpectedOutput ?? '').trim(),
      };
    }
    if (q.type === 'sql_exercise') {
      return {
        ...safeQuestion,
        sqlHasExpectedResult: !!sqlExpectedResult || !!String(sqlSolution ?? '').trim(),
        // The reply is marked on the saved slide, so the player never needs the model answer.
        ...(q.businessQuestion ? { businessQuestion: { ...q.businessQuestion, modelAnswer: undefined } } : {}),
      };
    }
    return safeQuestion;
  });
}

/* --- Theme tokens (mirrors profile page) --- */
const LIGHT_P = {
  page:         '#ffffff',
  blob:         '#ADEE66',
  nav:          '#1f1bc3',
  navBorder:    'rgba(0,0,0,0.07)',
  navText:      '#ffffff',
  logoText:     '#111',
  card:         'white',
  cardBorder:   'rgba(0,0,0,0.07)',
  cardShadow:   '0 2px 20px rgba(0,0,0,0.06)',
  title:        '#111',
  body:         '#555',
  muted:        '#888',
  label:        '#555',
  sectionBg:    '#eef0f3',
  sectionBorder:'rgba(0,0,0,0.07)',
  divider:      'rgba(0,0,0,0.08)',
  statusBg:     '#e8f5ee',
  statusText:   '#00bf63',
  pillBg:       '#eef0f3',
  pillText:     '#555',
  shareBg:      '#eef0f3',
  footerText:   '#999',
  footerBold:   '#111',
};
const DARK_P = {
  page:         '#17181E',
  blob:         '#1a3a1a',
  nav:          'rgba(23,24,30,0.9)',
  navBorder:    'rgba(255,255,255,0.07)',
  navText:      '#aaa',
  logoText:     '#f0f0f0',
  card:         '#1E1F26',
  cardBorder:   'rgba(255,255,255,0.07)',
  cardShadow:   '0 2px 20px rgba(0,0,0,0.4)',
  title:        '#f0f0f0',
  body:         '#aaa',
  muted:        '#777',
  label:        '#aaa',
  sectionBg:    '#242630',
  sectionBorder:'rgba(255,255,255,0.07)',
  divider:      'rgba(255,255,255,0.07)',
  statusBg:     'rgba(173,238,102,0.12)',
  statusText:   '#ADEE66',
  pillBg:       '#242630',
  pillText:     '#aaa',
  shareBg:      '#242630',
  footerText:   '#555',
  footerBold:   '#aaa',
};

// Detect meeting platform from a URL
const PLATFORM_LOGOS = {
  meet:  'https://gmokwtuyxccnjwpmifug.supabase.co/storage/v1/object/public/form-assets/Logos/Meet.png',
  zoom:  'https://gmokwtuyxccnjwpmifug.supabase.co/storage/v1/object/public/form-assets/Logos/Zoom.png',
  teams: 'https://gmokwtuyxccnjwpmifug.supabase.co/storage/v1/object/public/form-assets/Logos/Teams.png',
};

const detectPlatform = (url?: string): { name: string; color: string; icon: React.ReactNode } | null => {
  if (!url) return null;
  const u = url.toLowerCase();
  if (u.includes('meet.google.com')) return {
    name: 'Google Meet', color: '#1a73e8',
    icon: <img src={PLATFORM_LOGOS.meet} alt="Google Meet" style={{ width: 20, height: 20, objectFit: 'contain' }}/>,
  };
  if (u.includes('zoom.us')) return {
    name: 'Zoom', color: '#2D8CFF',
    icon: <img src={PLATFORM_LOGOS.zoom} alt="Zoom" style={{ width: 20, height: 20, objectFit: 'contain' }}/>,
  };
  if (u.includes('teams.microsoft.com') || u.includes('teams.live.com')) return {
    name: 'Microsoft Teams', color: '#5059C9',
    icon: <img src={PLATFORM_LOGOS.teams} alt="Microsoft Teams" style={{ width: 20, height: 20, objectFit: 'contain' }}/>,
  };
  return { name: 'Join Meeting', color: '#555', icon: null };
};

function lockedCoursePreviewToForm(item: any) {
  return {
    id: item.id,
    slug: item.slug,
    content_type: 'course',
    locked: !!item.locked,
    unlock: item.unlock,
    // Counted server-side: the outline below is title-only and lists no exercises at all, so the
    // page cannot arrive at any of these itself.
    lessonCount: typeof item.lessonCount === 'number' ? item.lessonCount : 0,
    exerciseCount: typeof item.exerciseCount === 'number' ? item.exerciseCount : 0,
    xpOnOffer: typeof item.xpOnOffer === 'number' ? item.xpOnOffer : 0,
    config: {
      title: item.title,
      description: item.description,
      category: item.category,
      coverImage: item.coverImage,
      coverVideo: normalizeCoverVideo(item.coverVideo),
      learnOutcomes: Array.isArray(item.learnOutcomes) ? item.learnOutcomes : [],
      learnOutcomeIcons: item.learnOutcomeIcons ?? {},
      difficulty: item.difficulty ?? undefined,
      tags: item.tags ?? [],
      tools: item.tools ?? [],
      isCourse: true,
      // Appearance travels with the preview. Without it a locked sales page rendered in this
      // page's own fallbacks -- dark mode, platform green, the default font -- instead of the
      // look the creator chose, so the same course looked like two different products.
      mode: item.mode ?? undefined,
      theme: item.theme ?? undefined,
      font: item.font ?? undefined,
      customAccent: item.customAccent ?? undefined,
      questions: (item.outline ?? []).map((entry: any) => entry.type === 'section'
        ? { id: entry.id, isSection: true, sectionTitle: entry.title }
        : { id: entry.id, lesson: { title: entry.title } }),
    },
  };
}

/**
 * A virtual experience from the catalogue preview, shaped for the real VE overview.
 *
 * It used to fall through to LockedContentPreview, a second overview page with its own palette,
 * font and CTA colour -- so the same VE looked like two different products depending on who was
 * looking. There is one overview now; whether it is locked changes the button and what the page
 * has to show, not the page.
 */
function vePreviewToForm(item: any) {
  return {
    id: item.id,
    slug: item.slug,
    content_type: 'virtual_experience',
    // Not always true: an experience open to everyone still reaches this path, because RLS hides
    // the authored row from a signed-out reader. Locked drives the CTA, nothing else.
    locked: !!item.locked,
    unlock: item.unlock,
    // Only whether a dataset exists; the preview never carries the dataset itself.
    hasDataset: !!item.hasDataset,
    config: {
      title: item.title,
      description: item.description,
      tagline: item.tagline ?? undefined,
      isVirtualExperience: true,
      industry: item.industry ?? undefined,
      role: item.role ?? undefined,
      company: item.company ?? undefined,
      difficulty: item.difficulty ?? undefined,
      duration: item.duration ?? undefined,
      tools: item.tools ?? [],
      tags: item.tags ?? [],
      toolLogos: item.toolLogos ?? {},
      learnOutcomes: item.learnOutcomes ?? [],
      learnOutcomeIcons: item.learnOutcomeIcons ?? {},
      managerName: item.managerName ?? undefined,
      managerTitle: item.managerTitle ?? undefined,
      guideId: item.guideId ?? undefined,
      guideSnapshot: item.guideSnapshot ?? undefined,
      coverImage: item.coverImage,
      coverVideo: normalizeCoverVideo(item.coverVideo),
      mode: item.mode ?? undefined,
      theme: item.theme ?? undefined,
      font: item.font ?? undefined,
      customAccent: item.customAccent ?? undefined,
      // Titles only. `requirements` is absent rather than empty, so the outline shows mission
      // names without claiming a deliverable count it was not given.
      modules: (item.outline ?? []).map((mod: any) => ({
        id: mod.id,
        title: mod.title,
        lessons: (mod.lessons ?? []).map((lesson: any) => ({ id: lesson.id, title: lesson.title })),
      })),
    },
  };
}

/**
 * A certification from the catalogue preview, shaped for its real overview page.
 *
 * The config comes from the route already in the shape get-exam returns, so the overview renders
 * identically -- questions were never part of it. Locked drives the CTA, nothing else.
 */
function certificationPreviewToForm(item: any) {
  return {
    id: item.id,
    slug: item.slug,
    content_type: 'certification',
    locked: !!item.locked,
    unlock: item.unlock,
    config: item.config,
  };
}

function cataloguePathToPathRow(item: any) {
  const items = (item.pathItems ?? []).map((pathItem: any) => ({
    id: pathItem.id,
    title: pathItem.title,
    slug: pathItem.slug,
    cover_image: pathItem.coverImage,
    description: pathItem.description,
    category: pathItem.category ?? null,
    tags: pathItem.tags,
    tools: pathItem.tools,
    content_type: pathItem.type === 've' ? 'virtual_experience' : pathItem.type,
  }));
  const itemIds = Array.isArray(item.itemIds) && item.itemIds.length
    ? item.itemIds
    : items.map((pathItem: any) => pathItem.id);
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    cover_image: item.coverImage,
    cover_video: normalizeCoverVideo(item.coverVideo),
    badge_image_url: item.badgeImageUrl,
    item_ids: itemIds,
    items,
    locked: item.locked,
    unlock: item.unlock,
    progress: null,
    overview: item.overview ?? null,
    skills: item.skills ?? [],
    whoShouldTake: item.whoShouldTake ?? [],
    tools: item.tools ?? [],
    specializations: item.specializations ?? [],
    specializationOptional: item.specializationOptional === true,
  };
}

/**
 * Authored copy, rendered the way it was written.
 *
 * Rich text goes through the sanitiser and renders as markup. Plain text -- which is what every
 * description written before the rich-text editor still is -- renders with its line breaks
 * preserved, because HTML would otherwise collapse the author's spacing into one paragraph.
 */
function AuthoredText({ value, className = '', style }: { value: string; className?: string; style?: React.CSSProperties }) {
  if (!value?.trim()) return null;
  if (looksLikeHtml(value)) {
    return <div className={`rich-preview ${className}`} style={style} dangerouslySetInnerHTML={{ __html: sanitizeRichText(value) || '' }} />;
  }
  return (
    <div className={className} style={style}>
      {value.trim().split(/\n\s*\n/).map((paragraph, i) => <p key={i} className="whitespace-pre-line">{paragraph}</p>)}
    </div>
  );
}

/** The first letter as a capital: levels and industries are stored in lower case. */
const capital = (value: unknown) => String(value ?? '').trim().replace(/^./, c => c.toUpperCase());

/** A key fact in the coloured header. */
const fact = (Icon: typeof Clock, label: string) => ({ icon: <Icon size={19} aria-hidden="true" />, label });
const levelFact = (difficulty: unknown) => {
  const level = capital(difficulty);
  return level ? [{ icon: <LevelBars level={level} color="#ffffff" track="rgba(255,255,255,0.4)" />, label: level }] : [];
};

const cardPalette = (dark: boolean) => dark
  ? { text: '#F3F5F8', muted: '#A8B5C2', tile: '#2A2B34', card: '#1E1F26', dark, accent: '#3E93FF' }
  : { text: '#101828', muted: '#475467', tile: '#F1F3F5', card: '#FFFFFF', dark, accent: '#3E93FF' };

function PublicLearningPathOverview({ path, dark, authHref, signedIn, paystackEnabled, instructor, programmes, sitePrimary, chrome, children }: { path: any; dark: boolean; authHref: string; signedIn: boolean; paystackEnabled: boolean; instructor: StoreInstructor | null; programmes: ProgrammeItem[]; sitePrimary: string; chrome: PageChrome; children: React.ReactNode }) {
  const { publicSignupEnabled } = useTenant();
  // On a path with specializations no learner takes every item: count the core, and name the
  // specializations separately, rather than advertising all branches as one learner's total.
  const specializations = path.specializations ?? [];
  const core: PathStep[] = pathCoreOnly(path).items ?? [];
  const coreWord = specializations.length > 0 ? 'core ' : '';
  const counted = (type: string, noun: string) => {
    const count = core.filter(item => item.content_type === type).length;
    return count > 0 ? `${count} ${coreWord}${noun}${count !== 1 ? 's' : ''}` : '';
  };
  const courses = counted('course', 'course');
  const experiences = counted('virtual_experience', 'virtual experience');
  const description: string = (path.description ?? '').trim();
  const overview: string = (path.overview ?? '').trim();
  const skills: string[] = path.skills ?? [];
  const who: string[] = path.whoShouldTake ?? [];
  const tools: string[] = path.tools ?? [];
  const toolName = useToolNames();

  return (
    <DetailPage dark={dark} sitePrimary={sitePrimary} chrome={chrome} programmes={programmes}
      crumb={{ label: 'Learning paths', href: '/learning-paths', current: tools.length === 1 ? toolName(tools[0]) : undefined }}
      title={path.title}
      lead={description && <AuthoredText value={description} className="dp-lead" />}
      facts={[
        ...(courses ? [fact(MonitorPlay, courses)] : []),
        ...(experiences ? [fact(Building2, experiences)] : []),
        ...(specializations.length ? [fact(ListChecks, `+ ${specializations.length} specialization${specializations.length !== 1 ? 's' : ''}`)] : []),
        fact(BadgeCheck, 'Path certificate'),
      ]}
      cover={resolveCoverUrl(path.cover_image) || undefined}
      video={normalizeCoverVideo(path.cover_video)}
      CoverIcon={Signpost}
      // A learner who is already signed in and has access starts the path where it runs, in My
      // Learning, rather than being sent to a sign-in screen they have already passed.
      offer={itemOffer({
        kind: 'learning_path', itemId: path.id, locked: !!path.locked, unlock: path.unlock, paystackEnabled,
        signedOut: !signedIn, signInHref: authHref, signupOpen: publicSignupEnabled,
        start: { href: `/student?path=${encodeURIComponent(path.id)}#learning_paths` }, startLabel: 'Start path',
        includes: ['Every course in the path', 'Path certificate'],
      })}
      shareText={toPlainText(description)}
      sections={[
        !!overview && { id: 'overview', tab: 'Overview', content: <><h2>Overview</h2><AuthoredText value={overview} className="dp-text" /></> },
        (skills.length > 0 || tools.length > 0) && {
          id: 'skills', tab: skills.length ? 'Skills' : 'Tools',
          content: <><h2>{skills.length ? 'Skills you will learn' : 'Tools you will use'}</h2>{skills.length > 0 && <Skills skills={skills} />}<ToolsAndTopics tools={tools} /></>,
        },
        {
          id: 'courses', tab: 'Courses',
          content: <PathSteps core={core} items={path.items ?? []} specializations={specializations} optional={path.specializationOptional === true}
            publicIds={new Set(programmes.map(item => item.id))} />,
        },
        who.length > 0 && { id: 'who', tab: 'Who it is for', content: <><h2>Who should take this path</h2><Audience who={who} /></> },
        instructor && { id: 'instructor', tab: 'Instructor', content: <Instructor instructor={instructor} /> },
      ]}
      more={<MoreLikeThis kind="learning_path" currentId={path.id} programmes={programmes} palette={cardPalette(dark)} />}>
      {children}
    </DetailPage>
  );
}

// promotions: each plan's running discount, read by the server wrapper. The scroll prompt offers
// one on the detail views, free and locked alike -- never inside the course or experience player.
// Icons on these pages are Phosphor duotone, as on the redesigned pages; one setting here covers
// this page and the parts drawn inside it (the offer, More like this).
export default function PublicFormPage(props: Parameters<typeof PublicFormPageView>[0]) {
  return <IconContext.Provider value={{ weight: 'duotone' }}><PublicFormPageView {...props} /></IconContext.Provider>;
}

function PublicFormPageView({ promotions = [], publicEventPath = null, paystackEnabled = false, instructor = null, programmes = [], sitePrimary, chrome }: { promotions?: PromotionTeaser[]; publicEventPath?: string | null; paystackEnabled?: boolean; instructor?: StoreInstructor | null; programmes?: ProgrammeItem[]; /** Site Settings primary colour: the coloured header of the course, path and experience pages. */ sitePrimary: string; chrome: PageChrome }) {
  const { logoUrl, logoDarkUrl, publicSignupEnabled } = useTenant();
  const C = useC();
  const { id } = useParams();
  // Send visitors back to this page after they sign in.
  //
  // catalogueType has to survive the round trip: slugs are not unique across content types, so a
  // landing link carries it to say WHICH kind of thing this slug means. Return without it and a
  // colliding slug can resolve to a different course or experience than the one clicked.
  //
  // Read through useSearchParams rather than window.location so server and client render the
  // same href, with no state to synchronise.
  const searchParams = useSearchParams();
  const idPath = `/${Array.isArray(id) ? id[0] : id}`;
  const catalogueType = searchParams.get('catalogueType');
  const backHere = signInHref(
    catalogueType ? `${idPath}?catalogueType=${encodeURIComponent(catalogueType)}` : idPath,
  );
  const [form, setForm] = useState<any>(null);
  const [pathPreview, setPathPreview] = useState<any>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [loading, setLoading] = useState(true);
  // A lookup failed (network or server), so "nothing found" is not known to be true: offer a retry
  // instead of "Not found". retryKey re-runs the load.
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [studentMode, setStudentModeContext] = useState<StudentModeContext | null>(() => getStudentMode());
  const [studentTheme, setStudentTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    return localStorage.getItem('ff-theme') === 'dark' ? 'dark' : 'light';
  });

  // Read student's saved theme preference (used for virtual experiences, course
  // overview, and the 'auto' appearance mode, which follows the app theme)
  useEffect(() => {
    const handler = () => {
      const v = localStorage.getItem('ff-theme') as 'light' | 'dark' | null;
      setStudentTheme(v === 'dark' ? 'dark' : 'light');
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  // Keep certifications aligned with the learner's dashboard preference. Other
  // public experiences continue to respect the creator's chosen appearance.
  useEffect(() => {
    if (!form) return;
    const rawMode = form.config?.mode ?? 'dark';
    const resolved = form.config?.isCertification
      ? studentTheme
      : rawMode === 'auto' ? studentTheme : rawMode;
    const prev = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', resolved);
    return () => {
      if (prev) document.documentElement.setAttribute('data-theme', prev);
      else document.documentElement.removeAttribute('data-theme');
    };
  }, [form, studentTheme]);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [joinToken, setJoinToken] = useState<string | null>(null);
  const [joinErr, setJoinErr] = useState('');
  const [isCohortMember, setIsCohortMember] = useState(false);
  const [relatedForms, setRelatedForms] = useState<any[]>([]);
  const [relatedAssignment, setRelatedAssignment] = useState<{ id: string; title: string } | null>(null);
  const [certificateId, setCertificateId] = useState<string | null>(null);
  // Virtual experience flow
  const [projectStarted,      setProjectStarted]      = useState(false);
  const [projectStudentName,  setProjectStudentName]  = useState('');
  const [projectStudentEmail, setProjectStudentEmail] = useState('');
  const [projectUserId,       setProjectUserId]       = useState('');
  const [projectSessionToken, setProjectSessionToken] = useState('');
  const [projectProgress,     setProjectProgress]     = useState<Record<string,any>>({});
  const [projectInitModId,    setProjectInitModId]    = useState('');
  const [projectInitLesId,    setProjectInitLesId]    = useState('');
  const [projectPreviewMode,  setProjectPreviewMode]  = useState(false);
  // Course sign-up flow
  const [courseStarted, setCourseStarted] = useState(true);
  // Set once, when the learner finishes the lesson that takes them to half the course's lessons:
  // the discount prompt's moment for a learner who opened straight into the course and so never
  // had an overview to scroll. Never unset, so it cannot fire twice in one visit.
  const [courseHalfway, setCourseHalfway] = useState(false);
  const [retakeKey, setRetakeKey] = useState(0);
  const [prefilledName, setPrefilledName] = useState('');
  const [prefilledEmail, setPrefilledEmail] = useState('');
  const [calPopupOpen, setCalPopupOpen] = useState(false);
  const [calBusy, setCalBusy] = useState(false);
  const [creatorProfile, setCreatorProfile] = useState<any>(null);
  const [profilePopupOpen, setProfilePopupOpen] = useState(false);
  const profileHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Certification taker auth (resolved after the content loads; certifications require login).
  const [certAuth, setCertAuth] = useState<{ name: string; email: string; token: string } | null>(null);

  useEffect(() => installStudentModeFetchBridge(), []);

  useEffect(() => {
    const fetchForm = async () => {
      setPathPreview(null);
      // Restore session first so the auth token is attached to the forms query.
      // Running the query in parallel with getUser() meant it fired as anon,
      // which blocked RLS on courses/VEs.
      const { data: { session: authSession } } = await supabase.auth.getSession();
      setSignedOut(!authSession?.access_token);
      // Content offered to everyone is readable without an account, so a course would otherwise
      // open straight into its material for a signed-out visitor. Hold the overview instead --
      // they can see what it is, and starting it asks them to sign in.
      if (!authSession?.access_token) setCourseStarted(false);
      const { data: { user } } = await supabase.auth.getUser();
      // Validate any persisted Student Mode session; a stale one (e.g. left by a
      // prior admin on a shared browser) is cleared so it cannot drive this page.
      let activeStudentMode = getStudentMode();
      if (activeStudentMode) {
        try {
          const check = await fetch('/api/student-mode', {
            headers: authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {},
          });
          if (!check.ok) { clearStudentMode(); activeStudentMode = null; }
        } catch { /* network error: leave RLS to protect reads */ }
      }
      setStudentModeContext(activeStudentMode);
      const effectiveUserId = activeStudentMode?.studentId ?? user?.id;

      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id as string);
      const lookupField = isUUID ? 'id' : 'slug';
      const requestedType = new URLSearchParams(window.location.search).get('catalogueType');

      // Query all content tables. Certifications are resolved separately via the service-role API
      // (their base table denies student SELECT because it holds exam answer keys).
      // A signed-out visitor never asks for a course or experience row: those carry the lessons,
      // briefs and dataset, and RLS closes them to anon (migration 215). They get the overview
      // from /api/catalogue-preview below instead. Skipping the read here means a tenant that
      // missed the migration still does not hand the content out. Events stay public: they are
      // registration pages.
      const noRow = Promise.resolve({ data: null as any });
      const signedIn = !!authSession?.access_token;
      // A missing row is { data: null, error: null }; a failed read carries an error. Only the second
      // makes "Not found" untrue, so remember it.
      let lookupFailed = false;
      const [{ data: course, error: courseError }, { data: event, error: eventError }, { data: ve, error: veError }] = await Promise.all([
        signedIn ? supabase.from('courses').select('*').eq(lookupField, id).maybeSingle() : noRow,
        supabase.from('events').select('*').eq(lookupField, id).maybeSingle(),
        signedIn ? supabase.from('virtual_experiences').select('*').eq(lookupField, id).maybeSingle() : noRow,
      ]) as { data: any; error?: unknown }[];
      if (courseError || eventError || veError) lookupFailed = true;

      // Reconstruct a form-compatible object with config shape for the viewer
      let data: any = null;
      let foundPath = false;
      if (course && (!requestedType || requestedType === 'course')) {
        data = { ...course, content_type: 'course', config: {
          title: course.title, description: course.description,
          isCourse: true, questions: stripExerciseSecrets(course.questions ?? []), fields: course.fields ?? [],
          passmark: course.passmark, courseTimer: course.course_timer,
          learnOutcomes: course.learn_outcomes,
          learnOutcomeIcons: course.learn_outcome_icons ?? {},
          difficulty: course.difficulty ?? undefined, tags: course.tags ?? [], tools: course.tools ?? [],
          pointsSystem: pointsSystemFromCourseRow(course),
          postSubmission: course.post_submission,
          coverImage: course.cover_image, coverVideo: normalizeCoverVideo(course.cover_video), deadline_days: course.deadline_days,
          theme: course.theme, mode: course.mode, font: course.font, customAccent: course.custom_accent,
          lessonTiming: course.lesson_timing ?? undefined,
          showAnswers:  course.show_answers  ?? 'per_question',
          maxAttempts:  course.max_attempts  ?? 0,
          enableAiTutor: course.ai_tutor_enabled ?? false,
        }};
      } else if (event && !requestedType) {
        data = { ...event, content_type: 'event', config: {
          title: event.title, description: event.description,
          fields: event.fields ?? [],
          eventDetails: { isEvent: true, date: event.event_date, time: event.event_time,
            timezone: event.timezone, location: event.location, eventType: event.event_type,
            capacity: event.capacity, meetingLink: event.meeting_link, isPrivate: event.is_private,
            speakers: event.speakers ?? [] },
          postSubmission: event.post_submission, coverImage: event.cover_image,
          deadline_days: event.deadline_days, theme: event.theme, mode: event.mode,
          font: event.font, customAccent: event.custom_accent,
        }};
      } else if (ve && (!requestedType || requestedType === 'virtual_experience')) {
        data = { ...ve, content_type: 'virtual_experience', config: {
          title: ve.title, description: ve.description,
          isVirtualExperience: true, modules: ve.modules ?? [],
          industry: ve.industry, difficulty: ve.difficulty, role: ve.role, company: ve.company,
          duration: ve.duration, tools: ve.tools, tags: ve.tags ?? [], toolLogos: ve.tool_logos ?? {}, tagline: ve.tagline, background: ve.background,
          learnOutcomes: ve.learn_outcomes, learnOutcomeIcons: ve.learn_outcome_icons ?? {}, managerName: ve.manager_name, managerTitle: ve.manager_title,
          guideId: ve.guide_id, guideSnapshot: ve.guide_snapshot,
          dataset: ve.dataset, coverImage: ve.cover_image, coverVideo: normalizeCoverVideo(ve.cover_video), deadline_days: ve.deadline_days,
          theme: ve.theme, mode: ve.mode, font: ve.font, customAccent: ve.custom_accent,
        }};
      }

      // Certifications: resolved through the service-role API, which access-checks the student and
      // returns answer-stripped questions (the base table is not student-readable).
      if (!data && (!requestedType || requestedType === 'certification')) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const res = await fetch('/api/certification-attempt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
            body: JSON.stringify({ action: 'get-exam', certification_id: id }),
          });
          if (res.ok) {
            const { certification } = await res.json();
            if (certification) data = { id: certification.id, slug: certification.slug, user_id: certification.user_id, content_type: 'certification', config: certification.config };
          } else if (res.status >= 500) lookupFailed = true;
        } catch { lookupFailed = true; }
      }

      // RLS correctly hides the authored row when this learner has no access. In that case, ask
      // the catalogue endpoint for display-only metadata so this existing detail route can show
      // its locked state without exposing lessons, modules, questions, or answer keys.
      if (!data && authSession?.access_token) {
        try {
          const typeQuery = requestedType ? `&type=${encodeURIComponent(requestedType)}` : '';
          const previewRes = await fetch(`/api/student/catalogue?ref=${encodeURIComponent(id as string)}${typeQuery}`, {
            headers: { Authorization: `Bearer ${authSession.access_token}` },
          });
          if (previewRes.ok) {
            const { item } = await previewRes.json();
            if (item?.type === 'course') {
              data = lockedCoursePreviewToForm(item);
              setCourseStarted(false);
            } else if (item?.type === 'virtual_experience') {
              data = vePreviewToForm(item);
            } else if (item?.type === 'certification' && item.config) {
              data = certificationPreviewToForm(item);
            } else if (item?.type === 'learning_path') {
              setPathPreview(cataloguePathToPathRow(item));
              foundPath = true;
            }
          } else if (previewRes.status >= 500) lookupFailed = true;
        } catch { lookupFailed = true; }
      }

      // Signed out. RLS hides paid rows and the student catalogue needs a session, so a shared
      // link to paid content used to render "Not found" -- a broken page where the sales page
      // belongs. Ask the public preview, which returns the cover, the blurb and the price and
      // deliberately no outline.
      if (!data && !authSession?.access_token) {
        try {
          const typeQuery = requestedType ? `&type=${encodeURIComponent(requestedType)}` : '';
          const publicRes = await fetch(`/api/catalogue-preview?ref=${encodeURIComponent(id as string)}${typeQuery}`);
          if (publicRes.ok) {
            const { item } = await publicRes.json();
            if (item?.type === 'course') {
              data = lockedCoursePreviewToForm(item);
              setCourseStarted(false);
            } else if (item?.type === 'virtual_experience') {
              data = vePreviewToForm(item);
            } else if (item?.type === 'certification' && item.config) {
              data = certificationPreviewToForm(item);
            } else if (item?.type === 'learning_path') {
              setPathPreview(cataloguePathToPathRow(item));
              foundPath = true;
            }
          } else if (publicRes.status >= 500) lookupFailed = true;
        } catch { lookupFailed = true; }
      }

      // An event open to public registration has one page, /events/<slug>, for everyone: visitors,
      // its owner, and cohort members (who get their Join button there). Only when this slug
      // resolved to that event or to nothing -- slugs are unique per table, so a course or path
      // sharing it keeps its own page.
      if (publicEventPath && !foundPath && (!data || data.content_type === 'event')) {
        window.location.replace(publicEventPath);
        return;
      }

      // After the event redirect, which works on its own: only now does a failed lookup with
      // nothing found mean "could not load" rather than "not found".
      if (!data && !foundPath && lookupFailed) {
        setLoadFailed(true);
        setLoading(false);
        return;
      }

      if (data) {
        setForm(data);
        if (data.config?.isCertification && user && effectiveUserId) {
          const { data: { session } } = await supabase.auth.getSession();
          const { data: student } = await supabase.from('students').select('full_name, email').eq('id', effectiveUserId).single();
          setCertAuth({
            name:  student?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '',
            email: student?.email || user.email || '',
            token: session?.access_token ?? '',
          });
        }
        if (data.config?.eventDetails?.isEvent) {
          // Fetch join token and cohort membership for the logged-in student
          if (user && effectiveUserId) {
            const [{ data: reg }, { data: student }] = await Promise.all([
              supabase.from('event_registrations').select('join_token').eq('event_id', data.id).eq('student_id', effectiveUserId).maybeSingle(),
              supabase.from('students').select('cohort_id').eq('id', effectiveUserId).maybeSingle(),
            ]);
            if (reg?.join_token) setJoinToken(reg.join_token);
            if (student?.cohort_id && (data.cohort_ids ?? []).includes(student.cohort_id)) {
              setIsCohortMember(true);
            }
          }
        }
        if (data.user_id) {
          const { data: prof } = await supabase
            .from('public_profiles')
            .select('id, username, name, bio, avatar_url, account_type, industry, location, social_links')
            .eq('id', data.user_id)
            .single();
          if (prof) setCreatorProfile(prof);
        }
        // Fetch related assignment for this course (capstone feature)
        if (data.config?.isCourse) {
          supabase
            .from('assignments')
            .select('id, title')
            .eq('related_course', data.id)
            .eq('status', 'published')
            .limit(1)
            .single()
            .then(({ data: asgn }) => { if (asgn) setRelatedAssignment(asgn); });
        }

        // Auto-resume VE: only skip cover page if the user already has saved progress
        if (user && effectiveUserId && (data.config?.isVirtualExperience || data.config?.isGuidedProject)) {
          const { data: { session } } = await supabase.auth.getSession();
          const { data: student } = await supabase.from('students').select('full_name, email, role').eq('id', effectiveUserId).single();
          const name  = student?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
          const email = student?.email || user.email || '';
          const isPreviewUser = !activeStudentMode && student?.role !== 'student';
          let hasProgress = false;
          if (!isPreviewUser) {
            try {
              const r = await fetch(`/api/guided-project-progress?formId=${data.id}&studentId=${effectiveUserId}`, {
                headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
              });
              if (r.ok) {
                const { attempt } = await r.json();
                if (attempt) {
                  setProjectProgress(attempt.progress || {});
                  setProjectInitModId(attempt.current_module_id || '');
                  setProjectInitLesId(attempt.current_lesson_id || '');
                  hasProgress = true;
                }
              }
            } catch {}
          }
          setProjectStudentName(name);
          setProjectStudentEmail(email);
          setProjectUserId(effectiveUserId);
          setProjectSessionToken(session?.access_token ?? '');
          setProjectPreviewMode(isPreviewUser);
          if (hasProgress) setProjectStarted(true);
        }

        // Pre-fill from logged-in student
        if (user && effectiveUserId && data.config?.isCourse) {
          const { data: student } = await supabase
            .from('students')
            .select('full_name, email')
            .eq('id', effectiveUserId)
            .single();
          const name  = student?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
          const email = student?.email || user.email || '';
          if (email) {
            setPrefilledName(name);
            setPrefilledEmail(email);

          }
        }
      }
      setLoading(false);
    };
    fetchForm();
  }, [id, publicEventPath, retryKey]);

  useEffect(() => {
    const name = contentPageTitle(form, pathPreview);
    if (!name) return;

    // generateMetadata is streamed for normal browsers. For cohort-only content its anonymous
    // lookup can finish after this authenticated client lookup, so a late server title used to
    // replace the real content name after it briefly appeared. Keep the access-approved client
    // title authoritative for as long as this viewer remains mounted.
    return keepDocumentTitle(name);
  }, [form, pathPreview]);

  useEffect(() => {
    if (!success || !form) return;
    const ps = form.config?.postSubmission;
    if (ps?.type === 'redirect' && ps.redirectUrl) {
      try {
        const url = new URL(ps.redirectUrl);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          setTimeout(() => { window.location.href = url.toString(); }, 1800);
        }
      } catch { /* invalid URL -- skip redirect */ }
      return;
    }
    if (ps?.type === 'events' && ps.relatedEventIds?.length) {
      const ids = ps.relatedEventIds;
      Promise.all([
        supabase.from('events').select('id, slug, title, event_date, event_time, cover_image').in('id', ids),
        // Signed-out registrants cannot read the courses table (migration 215); they see the free
        // courses among these, as RLS used to give them. Signed-in visitors keep the table read.
        signedOut
          ? supabase.from('public_free_courses').select('id, slug, title, cover_image').in('id', ids)
          : supabase.from('courses').select('id, slug, title, cover_image').in('id', ids),
      ]).then(([{ data: events }, { data: courses }]) => {
        const combined = [
          ...(events ?? []).map((e: any) => ({
            ...e,
            config: { title: e.title, coverImage: e.cover_image, eventDetails: { isEvent: true, date: e.event_date, time: e.event_time } },
          })),
          ...(courses ?? []).map((c: any) => ({
            ...c,
            config: { title: c.title, coverImage: c.cover_image, isCourse: true },
          })),
        ];
        // preserve the order the instructor selected
        combined.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
        setRelatedForms(combined);
      });
    }
  }, [success, form, signedOut]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>, customData?: any) => {
    e.preventDefault();
    setSubmitting(true);

    let data: Record<string, any> = {};
    if (customData) {
      data = customData;
    } else {
      const formData = new FormData(e.currentTarget);
      form.config.fields?.forEach((f: any) => {
        data[f.name] = formData.get(f.name) as string;
      });
    }

    // Reject oversized payloads before hitting the DB
    if (JSON.stringify(data).length > 65536) {
      setSubmitting(false);
      alert('Submission is too large. Please shorten your responses.');
      return;
    }

    // Pre-generate UUID so we don't need SELECT after INSERT
    // (anon RLS may allow INSERT but not SELECT on responses table)
    const responseId = crypto.randomUUID();

    if (!form.config?.isCourse) {
      // Pure registration forms only -- courses track state in course_attempts
      const { error } = await supabase.from('responses').insert({
        id: responseId,
        form_id: form.id,
        data,
      });
      if (error) {
        console.error('[responses insert] failed:', error);
        setSubmitting(false);
        alert('Failed to submit. Please try again.');
        return;
      }
    }

    setSubmitting(false);
    setSuccess(true);
      const cfg = form.config;

      // -- Auto-issue certificate + send one combined email --
      const recipientEmail = data.email;
      const validEmail = recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail);

      if (cfg.isCourse && data.score !== undefined) {
        // Issue certificate first (if passed), then send one email with cert link
        let certUrl: string | undefined;

        const { data: { session: courseSession } } = await supabase.auth.getSession();

        if (data.passed === true && data.name) {
          try {
            const certRes = await fetch('/api/course', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(courseSession?.access_token ? { Authorization: `Bearer ${courseSession.access_token}` } : {}),
              },
              body: JSON.stringify({
                action:       'issue-certificate',
                course_id:    form.id,
                student_name: data.name,
              }),
            });
            const certJson = await certRes.json();
            if (!certRes.ok) {
              console.error('[issue-certificate] server error', certRes.status, certJson);
            } else if (certJson.certId) {
              setCertificateId(certJson.certId);
              certUrl = `${window.location.origin}/certificate/${certJson.certId}`;
            }
          } catch (certErr) {
            console.error('[issue-certificate] request failed', certErr);
          }
        }

        // Skip generic result email when a cert was issued: the cert side effects
        // already sent the certificate email server-side.
        if (validEmail && courseSession?.access_token && !certUrl) {
          fetch('/api/email', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${courseSession.access_token}`,
            },
            body: JSON.stringify({
              type: 'course-result',
              to: recipientEmail,
              data: {
                formId: form.id,
                responseId,
              },
            }),
          }).catch(() => {});
        }
      }
  };

  if (loading && catalogueType === 'certification') return <DetailSkeleton />;
  if (loading && (catalogueType === 'course' || catalogueType === 'virtual_experience' || catalogueType === 'learning_path')) {
    return <DetailPageSkeleton sitePrimary={sitePrimary} />;
  }
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#F2F5FA', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'); .ff-pub{font-family:'Inter',sans-serif;}`}</style>
        <div className="ff-pub animate-pulse" style={{ width: '100%', maxWidth: 860 }}>
          <div style={{ background: 'white', borderRadius: 24, overflow: 'hidden', boxShadow: '0 2px 20px rgba(0,0,0,0.06)', border: '1px solid rgba(0,0,0,0.07)' }}>
            <div style={{ height: 200, background: '#E0DDD6' }}/>
            <div style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ height: 28, width: '60%', borderRadius: 12, background: '#E0DDD6' }}/>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ height: 14, borderRadius: 8, background: 'rgba(0,0,0,0.07)' }}/>
                <div style={{ height: 14, width: '80%', borderRadius: 8, background: 'rgba(0,0,0,0.07)' }}/>
              </div>
              {[...Array(3)].map((_,i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ height: 12, width: 80, borderRadius: 6, background: 'rgba(0,0,0,0.07)' }}/>
                  <div style={{ height: 44, borderRadius: 12, background: '#eef0f3', border: '1px solid rgba(0,0,0,0.07)' }}/>
                </div>
              ))}
              <div style={{ height: 48, borderRadius: 16, background: '#E0DDD6', marginTop: 8 }}/>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!form && loadFailed) return (
    <div style={{ minHeight: '100vh', background: '#F2F5FA', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center' }}>
      <h1 className="ff-pub" style={{ fontSize: 20, fontWeight: 700, color: '#111', fontFamily: "'Inter', sans-serif" }}>Could not load this page</h1>
      <p className="ff-pub" style={{ fontSize: 14, color: '#555', maxWidth: 420, fontFamily: "'Inter', sans-serif" }}>Check your connection and try again.</p>
      <button type="button" onClick={() => { setLoadFailed(false); setLoading(true); setRetryKey(k => k + 1); }}
        style={{ fontSize: 14, fontWeight: 700, background: '#3E93FF', color: '#fff', padding: '10px 18px', borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: "'Inter', sans-serif" }}>
        Try again
      </button>
    </div>
  );

  if (!form) {
    if (pathPreview) {
      return (
        <>
          <PublicLearningPathOverview path={pathPreview} dark={C.page !== LIGHT_C.page} authHref={backHere} signedIn={!signedOut} paystackEnabled={paystackEnabled} instructor={instructor} programmes={programmes} sitePrimary={sitePrimary} chrome={chrome}>
            <DiscountScrollPopup paystackEnabled={paystackEnabled} promotion={promotionForItem(promotions, !!pathPreview.locked, pathPreview.unlock)} />
          </PublicLearningPathOverview>
        </>
      );
    }
    // Nothing to show a signed-out visitor: either this is private to a cohort, or the link is
    // wrong. Both look the same on purpose, so this never reveals which links exist. Sign-in is
    // the only useful next step, and it is what they used to be sent to anyway.
    if (signedOut) return (
      <div style={{ minHeight: '100vh', background: '#F2F5FA', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center' }}>
        <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'); .ff-pub{font-family:'Inter',sans-serif;}`}</style>
        <h1 className="ff-pub" style={{ fontSize: 20, fontWeight: 700, color: '#111' }}>Sign in to view this</h1>
        <p className="ff-pub" style={{ fontSize: 14, color: '#555', maxWidth: 420 }}>This content is not open to everyone. Sign in with the account it was shared with, or go back to browse what is available.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link href={backHere} className="ff-pub" style={{ fontSize: 14, fontWeight: 700, background: '#00bf63', color: '#fff', padding: '10px 18px', borderRadius: 10, textDecoration: 'none' }}>Sign in</Link>
          <Link href="/" className="ff-pub" style={{ fontSize: 14, fontWeight: 700, color: '#344054', padding: '10px 18px', borderRadius: 10, textDecoration: 'none' }}>Browse courses</Link>
        </div>
      </div>
    );
    return (
      <div style={{ minHeight: '100vh', background: '#F2F5FA', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'); .ff-pub{font-family:'Inter',sans-serif;}`}</style>
        <p style={{ fontSize: 48 }}>🤷</p>
        <h1 className="ff-pub" style={{ fontSize: 20, fontWeight: 700, color: '#111' }}>Not found</h1>
        <p className="ff-pub" style={{ fontSize: 14, color: '#555' }}>This page has been deleted or doesn&apos;t exist.</p>
        <Link href="/" className="ff-pub" style={{ fontSize: 14, color: '#00bf63', textDecoration: 'underline' }}>Go home</Link>
      </div>
    );
  }

  const config = form.config;
  const rawMode: ThemeMode = config.mode ?? 'dark';
  const resolvedMode: 'light' | 'dark' = config.isCertification
    ? studentTheme
    : rawMode === 'auto' ? studentTheme : rawMode;
  const dark = resolvedMode === 'dark';
  const t = dark ? DARK_P : LIGHT_P;
  const configuredAccent = config.customAccent ?? ({
    forest: '#00bf63', lime: '#ADEE66', emerald: '#10b981', rose: '#f43f5e', amber: '#f59e0b', ocean: '#3E93FF',
  }[config.theme as string] ?? '#00bf63');
  // Certifications: the instructor's accent in light mode, else the light theme's blue. Dark mode
  // keeps the platform green, since blue on charcoal is harsh for the credential experience.
  const accentColor = config.isCertification
    ? (dark ? '#00bf63' : accentColorFor(config.customAccent, config.theme) ?? '#3E93FF')
    : configuredAccent;
  const fontOption = getFontById(config.font ?? 'google-sans-text');
  const fontFace = fontOption.cssFamily;
  const googleFontImport = fontOption.googleFamily
    ? `@import url('https://fonts.googleapis.com/css2?family=${fontOption.googleFamily}&display=swap');`
    : '';

  // The form's dropdowns in its own colours: see-through like the other fields, a solid list.
  const formMenuC = { ...LIGHT_C, card: t.card, cardBorder: t.cardBorder, input: 'transparent', inputBorder: 'transparent', text: t.title, muted: t.body, faint: t.muted, pill: t.sectionBg, cta: accentColor };
  const inputBg = resolvedMode === 'light' ? 'bg-transparent text-zinc-900 placeholder:text-zinc-400' : 'bg-transparent text-white placeholder:text-zinc-600';

  // -- Certification (full-screen, protected exam) ---
  // Certifications require login + cohort access (RLS), so the row only loads for an authed
  // participant; render the taker once auth is resolved (brief loader otherwise).
  if (config.isCertification) {
    // Two reasons a viewer cannot sit this exam: they have no access to it, or they are not
    // signed in. Either way they get the real overview and a CTA instead of Start -- pricing for
    // the first, sign-in for the second.
    const certNoAccess = !!form.locked;
    const certSignedOut = !certAuth && signedOut;
    // Only wait when a session is actually still resolving: a signed-out visitor has none coming.
    if (!certAuth && !certNoAccess && !certSignedOut) {
      return <><StudentModeBanner context={studentMode} fixed /><DetailSkeleton /></>;
    }
    return (
      <><StudentModeBanner context={studentMode} fixed />
      <CertificationTaker
        certificationId={form.id}
        slug={form.slug}
        config={config}
        studentName={certAuth?.name ?? ''}
        studentEmail={certAuth?.email ?? ''}
        sessionToken={certAuth?.token || undefined}
        isDark={dark}
        accentColor={accentColor}
        logoUrl={logoUrl}
        logoDarkUrl={logoDarkUrl}
        locked={certNoAccess || certSignedOut}
        unlockLabel={certNoAccess ? enrollLabel(form.unlock) : 'Sign in to start'}
        unlockHref={certNoAccess ? pricingHrefFor(form.id, 'certification') : backHere}
        onExit={() => { window.location.href = certAuth ? '/student' : '/'; }}
        priceCard={certNoAccess && leadOffer(form.unlock)
          ? <CertificationPriceCard itemId={form.id} unlock={form.unlock} paystackEnabled={paystackEnabled} dark={dark} />
          : undefined}
        more={<MoreLikeThis kind="certification" currentId={form.id} category={config.certType === 'career' ? 'Career' : 'Technology'} programmes={programmes}
          palette={dark ? { text: '#f0f0f0', muted: '#8f8f8f', tile: '#242424', card: '#1e1e1e', dark: true, accent: accentColor } : { text: '#111111', muted: '#666666', tile: '#F6F8FB', card: '#ffffff', dark: false, accent: accentColor }} />}
      />
      {/* Only while the overview is all there is: a signed-in candidate with access may be mid-exam. */}
      {(certNoAccess || certSignedOut) && <DiscountScrollPopup paystackEnabled={paystackEnabled} promotion={promotionForItem(promotions, certNoAccess, form.unlock)} />}
      </>
    );
  }

  // -- Virtual Experience ---
  if (config.isVirtualExperience || config.isGuidedProject) {
    const modules     = config.modules || [];
    const totalLessons = modules.reduce((a: number, m: any) => a + (m.lessons?.length || 0), 0);

    // The experience's own accent, chosen in the editor like a course's (a theme colour or a custom
    // one), kept readable on the theme it shows on. None chosen: the default green.
    const veChosenAccent = accentColorFor(config.customAccent, config.theme);
    const indColor = veChosenAccent ? readableAccent(veChosenAccent, studentTheme === 'dark') : DEFAULT_VE_ACCENT;

    const handleStartProject = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const activeStudentMode = getStudentMode();
      const effectiveUserId = activeStudentMode?.studentId ?? user.id;
      const { data: { session } } = await supabase.auth.getSession();
      const { data: student } = await supabase.from('students').select('full_name, email, role').eq('id', effectiveUserId).single();
      const name  = student?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
      const email = student?.email || user.email || '';
      const isPreviewUser = !activeStudentMode && student?.role !== 'student';
      // Restore any saved progress
      if (!isPreviewUser) {
        try {
          const r = await fetch(`/api/guided-project-progress?formId=${form.id}&studentId=${effectiveUserId}`, {
            headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          });
          if (r.ok) {
            const { attempt } = await r.json();
            if (attempt) {
              setProjectProgress(attempt.progress || {});
              setProjectInitModId(attempt.current_module_id || '');
              setProjectInitLesId(attempt.current_lesson_id || '');
            }
          }
        } catch {}
      }
      setProjectStudentName(name);
      setProjectStudentEmail(email);
      setProjectUserId(effectiveUserId);
      setProjectSessionToken(session?.access_token ?? '');
      setProjectPreviewMode(isPreviewUser);
      setProjectStarted(true);
    };

    if (projectStarted) {
      return (
        <><StudentModeBanner context={studentMode} fixed />
        <VirtualExperienceTaker
          formId={form.id}
          formSlug={form.slug}
          config={config}
          studentName={projectStudentName}
          studentEmail={projectStudentEmail}
          userId={projectUserId}
          sessionToken={projectSessionToken}
          initialProgress={projectProgress}
          initialModuleId={projectInitModId}
          initialLessonId={projectInitLesId}
          isDark={studentTheme === 'dark'}
          accentColor={indColor}
          logoUrl={logoUrl}
          logoDarkUrl={logoDarkUrl}
          previewMode={projectPreviewMode}
        /></>
      );
    }

    const veOutcomes = ((config.learnOutcomes ?? []) as string[]).filter(o => String(o ?? '').trim());
    const veDark = studentTheme === 'dark';
    const dataset = (config as any).dataset;
    // The real professional behind the experience; null when it has no consented guide.
    const guide = publicGuide(config);
    const duration = String((config as any).duration ?? '').trim();
    // Signed-out visitors are sent to sign in first: the dataset belongs to the experience, not to
    // its public page. Their preview carries only hasDataset, never the dataset or its link.
    const datasetButton = signedOut
      ? form.hasDataset && !form.locked && (
        <Link href={backHere} className="dp-second"><Lock size={16} /> Sign in to download dataset</Link>
      )
      : (dataset?.csvContent || dataset?.url) && (
        <button type="button" className="dp-second" onClick={() => {
          if (dataset.url) {
            window.open(dataset.url, '_blank', 'noopener,noreferrer');
          } else if (dataset.csvContent) {
            const blob = new Blob([dataset.csvContent], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = dataset.filename || 'dataset.csv'; a.click(); URL.revokeObjectURL(url);
          }
        }}><Download size={16} /> Download dataset</button>
      );

    return (
      <>
        <StudentModeBanner context={studentMode} fixed />
        <style>{googleFontImport}</style>
        <DetailPage dark={veDark} sitePrimary={sitePrimary} font={fontFace} chrome={chrome} programmes={programmes}
          crumb={{ label: 'Virtual experiences', href: '/virtual-experiences', current: capital(config.industry) || undefined }}
          title={config.title || form.title}
          lead={config.tagline && <p className="dp-lead">{config.tagline}</p>}
          line={config.role && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Briefcase size={20} aria-hidden="true" style={{ flex: 'none' }} />
              <span>
                <span style={{ color: 'var(--sub)' }}>Your role:</span> <strong>{config.role}</strong>
                {config.company && <> <span style={{ color: 'var(--sub)' }}>at</span> <strong>{config.company}</strong></>}
              </span>
            </span>
          )}
          facts={[
            ...levelFact(config.difficulty),
            ...(duration ? [fact(Clock, duration)] : []),
            ...(totalLessons ? [fact(ListChecks, `${totalLessons} ${totalLessons === 1 ? 'mission' : 'missions'}`)] : []),
            fact(BadgeCheck, 'Certificate'),
          ]}
          cover={resolveCoverUrl(config.coverImage) || undefined}
          video={config.coverVideo}
          CoverIcon={Briefcase}
          offer={itemOffer({
            kind: 'virtual_experience', itemId: form.id, locked: !!form.locked, unlock: form.unlock, paystackEnabled,
            signedOut, signInHref: backHere, signupOpen: publicSignupEnabled, start: { onClick: handleStartProject }, startLabel: 'Start virtual experience',
            includes: ['Every mission', 'Verifiable certificate'], extra: datasetButton,
          })}
          shareText={String(config.tagline ?? '')}
          sections={[
            // The scenario reaches only a learner with access: lib/ve-preview keeps the brief on the server.
            config.background && {
              id: 'scenario', tab: 'The scenario',
              content: <><h2>The scenario</h2><div className="rich-content dp-text" dangerouslySetInnerHTML={{ __html: sanitizeRichText(config.background) || '' }} /></>,
            },
            veOutcomes.length > 0 && {
              id: 'learn', tab: 'What you will learn',
              content: <><h2>What you will learn</h2><Outcomes outcomes={veOutcomes} icons={(config as any).learnOutcomeIcons} /><ToolsAndTopics tools={config.tools} topics={config.tags} /></>,
            },
            modules.length > 0 && { id: 'outline', tab: 'Missions', content: <Outline heading="Missions" groups={modules} /> },
            guide && { id: 'manager', tab: 'Your manager', content: <Manager guide={guide} /> },
          ]}
          more={<MoreLikeThis kind="virtual_experience" currentId={form.id} category={config.industry ? String(config.industry) : null} programmes={programmes} palette={cardPalette(veDark)} />}>
          <DiscountScrollPopup paystackEnabled={paystackEnabled} promotion={promotionForItem(promotions, !!form.locked, form.unlock)} />
        </DetailPage>
      </>
    );
  }

  if (config.isCourse) {
    const questions = config.questions || [];
    const discount = (
      // On the overview it waits for half scroll; inside the course, for the midpoint lesson.
      <DiscountScrollPopup
        paystackEnabled={paystackEnabled}
        promotion={promotionForItem(promotions, !!form.locked, form.unlock)}
        reached={courseStarted ? courseHalfway : undefined}
      />
    );
    if (courseStarted) {
      return (
        <div style={{ minHeight: '100vh', background: dark ? '#141414' : '#F2F5FA', color: dark ? '#f0f0f0' : '#111111', fontFamily: fontFace }}>
          <StudentModeBanner context={studentMode} fixed />
          <style>{googleFontImport}</style>
          <CourseTaker
            key={retakeKey}
            config={config}
            isSubmitting={submitting}
            onSubmit={handleSubmit}
            isSuccess={success}
            onRetake={() => { setSuccess(false); setSubmitting(false); setRetakeKey(k => k + 1); }}
            initialStudentName={prefilledName}
            initialStudentEmail={prefilledEmail}
            formId={form.id}
            postSubmission={config.postSubmission}
            relatedForms={relatedForms}
            certificateId={certificateId}
            relatedAssignment={relatedAssignment}
            logoUrl={logoUrl}
            logoDarkUrl={logoDarkUrl}
            onLessonComplete={({ lessonsDoneBefore, lessonsDone, totalLessons }: { lessonsDoneBefore: number; lessonsDone: number; totalLessons: number }) => {
              if (crossesLessonMidpoint(lessonsDoneBefore, lessonsDone, totalLessons)) setCourseHalfway(true);
            }}
          />
          <PromoCard placement="course" />
          {discount}
        </div>
      );
    }

    const outcomes = ((config.learnOutcomes ?? []) as string[]).filter(o => String(o ?? '').trim());
    // A locked preview carries a title-only outline with its exercises withheld, so the catalogue
    // routes send the real counts; an authored course is counted here.
    const authored = courseContentCounts(questions);
    const lessonCount = typeof form.lessonCount === 'number' ? form.lessonCount : authored.lessons;
    const exerciseCount = typeof form.exerciseCount === 'number' ? form.exerciseCount : authored.exercises;
    const category = config.category ? String(config.category) : '';
    const inPath = programmes.find(item => item.type === 'path' && item.pathCourses?.some(course => course.id === form.id));
    // Questions grouped into the author's sections; lessons before the first section stand alone.
    const outline: { id: string; title: string; lessons: { id: string; title: string }[] }[] = [];
    questions.forEach((q: any) => {
      if (q.isSection) outline.push({ id: q.id, title: q.sectionTitle || 'Section', lessons: [] });
      else if (q.lesson?.title || q.lesson?.body || q.lesson?.doc) {
        if (!outline.length) outline.push({ id: '__default__', title: '', lessons: [] });
        outline[outline.length - 1].lessons.push({ id: q.id, title: q.lesson?.title || q.question });
      }
    });
    const groups = outline.filter(group => group.lessons.length > 0);

    return (
      <>
        <StudentModeBanner context={studentMode} fixed />
        <style>{googleFontImport}</style>
        <DetailPage dark={dark} sitePrimary={sitePrimary} font={fontFace} chrome={chrome} programmes={programmes}
          crumb={{ label: 'Courses', href: '/courses', current: category || undefined }}
          title={config.title || form.title}
          lead={<>
            {config.tagline && <p className="dp-lead">{config.tagline}</p>}
            {config.description && <AuthoredText value={config.description} className="dp-lead" />}
          </>}
          line={inPath && (
            <Link href={`/${encodeURIComponent(inPath.slug || inPath.id)}?catalogueType=learning_path`} className="dp-pathlink">
              <span style={{ color: 'var(--sub)' }}>This course is part of</span> <strong>
                {inPath.title.trim().split(' ').slice(0, -1).join(' ')}{' '}
                {/* The arrow stays with the last word when the title wraps. */}
                <span style={{ whiteSpace: 'nowrap' }}>
                  {inPath.title.trim().split(' ').pop()} <ArrowRight weight="bold" size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px' }} />
                </span>
              </strong>
            </Link>
          )}
          facts={[
            ...levelFact(config.difficulty),
            ...(lessonCount > 0 ? [fact(Video, `${lessonCount} ${lessonCount === 1 ? 'lesson' : 'lessons'}`)] : []),
            fact(BadgeCheck, 'Certificate'),
          ]}
          cover={resolveCoverUrl(config.coverImage) || undefined}
          video={config.coverVideo}
          CoverIcon={MonitorPlay}
          offer={itemOffer({
            kind: 'course', itemId: form.id, locked: !!form.locked, unlock: form.unlock, paystackEnabled,
            signedOut, signInHref: backHere, signupOpen: publicSignupEnabled, start: { onClick: () => setCourseStarted(true) }, startLabel: 'Start course',
            includes: [exerciseCount > 0 ? 'Every lesson and exercise' : 'Every lesson', 'Verifiable certificate'],
          })}
          shareText={toPlainText(config.tagline || config.description || '')}
          sections={[
            outcomes.length > 0 && {
              id: 'learn', tab: 'What you will learn',
              content: <><h2>What you will learn</h2><Outcomes outcomes={outcomes} icons={(config as any).learnOutcomeIcons} /><ToolsAndTopics tools={config.tools} topics={config.tags} /></>,
            },
            groups.length > 0 && { id: 'outline', tab: 'Outline', content: <Outline heading="Course outline" groups={groups} /> },
            instructor && { id: 'instructor', tab: 'Instructor', content: <Instructor instructor={instructor} /> },
            // Digital products the author recommends with this course (shows nothing if none).
            {
              id: 'products',
              content: <RecommendedProducts courseId={form.id} palette={{ card: 'var(--card)', title: 'var(--ink)', muted: 'var(--muted)', border: 'var(--line)', accent: '#3E93FF' }} />,
            },
          ]}
          more={<MoreLikeThis kind="course" currentId={form.id} category={category || null} programmes={programmes} palette={cardPalette(dark)} />}>
          <PromoCard placement="course" />
          {discount}
        </DetailPage>
      </>
    );
  }

  // A cohort event: the public event page's layout (lib/events, EventPageView) with the member box
  // (countdown, Join, Add to calendar) in place of the register box.
  const cohortEvent = config.eventDetails?.isEvent ? toEventView({ ...form, capacity: null }, 0) : null;
  if (cohortEvent) {
    const ev = config.eventDetails;
    const isPast = cohortEvent.isPast;
    const member = Boolean(joinToken || isCohortMember);
    const startsAt = cohortEvent.nextDate && cohortEvent.time ? sessionStartInstant(cohortEvent.nextDate, cohortEvent.time, cohortEvent.timezone)?.toISOString() ?? null : null;
    const eventColor = cohortEvent.accent ?? '#3E93FF';
    const host = creatorProfile ? {
      name: creatorProfile.name || 'Host',
      avatar: creatorProfile.avatar_url ?? null,
      bio: creatorProfile.bio ?? null,
      links: Object.entries((creatorProfile.social_links ?? {}) as Record<string, string>)
        .filter(([key, url]) => url && ['linkedin', 'twitter', 'instagram', 'github', 'youtube', 'website'].includes(key))
        .map(([key, url]) => ({ key: key as SocialKey, url })),
    } : null;
    const panel = (
      <div className="rounded-2xl bg-[var(--ev-surface,#ffffff)] p-5 sm:p-6" style={{ boxShadow: CARD_SHADOW, ['--ev-accent' as any]: eventColor }}>
        {startsAt && !isPast && <div className="mb-5"><Countdown startsAt={startsAt} primaryColor={eventColor} /></div>}
        {isPast ? (
          <>
            <p className="text-base font-bold" style={{ color: 'var(--ev-text,#0f172a)' }}>This event has ended</p>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ev-muted,#64748b)' }}>Its last session has passed.</p>
          </>
        ) : member ? (
          <>
            <p className="text-lg font-bold" style={{ color: 'var(--ev-text,#0f172a)' }}>You are in this event</p>
            <p className="mt-1.5 mb-5 text-sm" style={{ color: 'var(--ev-body2,#475569)' }}>It is part of your cohort&apos;s schedule, so there is nothing to sign up for.</p>
                      {/* Join link for cohort members (no registration required) */}
                      {(joinToken || isCohortMember) && !isPast && ev.meetingLink && (() => {
                        const platform = detectPlatform(ev.meetingLink);
                        return (
                          <>
                            <button type="button" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-bold"
                              style={{ background: 'var(--ev-accent)', color: 'var(--ev-on-accent,#ffffff)' }}
                              onClick={async () => {
                                setJoinErr('');
                                if (joinToken) {
                                  window.open(`/api/join?token=${joinToken}`, '_blank', 'noopener,noreferrer');
                                  return;
                                }
                                // Opened now (still inside the click, so it is not blocked) and pointed at the link once it
                                // arrives. 'noopener' would return no handle to the tab, so the opener is cut by hand.
                                const win = window.open('', '_blank');
                                if (win) win.opener = null;
                                try {
                                  const { data: { session } } = await supabase.auth.getSession();
                                  if (session?.access_token) {
                                    const res = await fetch('/api/event-register', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
                                      body: JSON.stringify({ formId: form.id }),
                                    });
                                    const json = await res.json();
                                    if (json.join_token) {
                                      setJoinToken(json.join_token);
                                      if (win) { win.location.href = `/api/join?token=${json.join_token}`; return; }
                                    }
                                  }
                                } catch {}
                                win?.close();
                                setJoinErr('Could not get your join link. Please refresh and try again.');
                              }}>
                              {platform ? `Join on ${platform.name}` : 'Join meeting'} <ExternalLink style={{ width: 16, height: 16 }}/>
                            </button>
                            {joinErr && (
                              <p className="mt-2 text-sm" style={{ color: '#b91c1c' }} role="alert">{joinErr}</p>
                            )}
                          </>
                        );
                      })()}

                      {/* Add to calendar, for anyone with a seat (cohort members and registrants). */}
                      {(joinToken || isCohortMember) && !isPast && ev.date && (() => {
                const ev = config.eventDetails;
                const isVirtual = ev.eventType === 'virtual';
                // Absolute join link so a tap from the calendar reminder reaches /api/join and records attendance.
                const origin = typeof window !== 'undefined' ? window.location.origin : '';
                const joinHref = joinToken ? `${origin}/api/join?token=${joinToken}` : '';
                const recurring = isRecurring(form.recurrence);
                const { calLocation, calDescription } = buildCalendarFields({ isVirtual, joinUrl: joinHref, location: ev.location, description: config.description });
                const googleUrl  = buildGoogleCalUrl(config.title, ev.date, ev.time, ev.timezone, calLocation, calDescription, form.recurrence, form.recurrence_end_date, form.recurrence_days);
                // Outlook.com and Yahoo web links can't encode a recurrence -- only offer them for one-time events; the .ics carries the full series.
                const outlookUrl = recurring ? null : buildOutlookCalUrl(config.title, ev.date, ev.time, ev.timezone, calLocation, calDescription);
                const yahooUrl   = recurring ? null : buildYahooCalUrl(config.title, ev.date, ev.time, ev.timezone, calLocation, calDescription);
                const GoogleIcon = () => (
                  <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
                    <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908C16.657 14.013 17.64 11.71 17.64 9.2z" fill="#4285F4"/>
                    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" fill="#34A853"/>
                    <path d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
                  </svg>
                );
                const OutlookIcon = () => (
                  <svg width="18" height="18" viewBox="0 0 21 21" style={{ flexShrink: 0 }}>
                    <rect x="0" y="0" width="10" height="10" rx="1" fill="#f25022"/>
                    <rect x="11" y="0" width="10" height="10" rx="1" fill="#7fba00"/>
                    <rect x="0" y="11" width="10" height="10" rx="1" fill="#00a4ef"/>
                    <rect x="11" y="11" width="10" height="10" rx="1" fill="#ffb900"/>
                  </svg>
                );
                const YahooIcon = () => (
                  <svg width="18" height="18" viewBox="0 0 32 32" style={{ flexShrink: 0 }}>
                    <path d="M0 4h8.6l7.4 11.2L23.4 4H32L18.6 22.4V32h-5.2V22.4z" fill="white"/>
                  </svg>
                );
                const btnBase: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer', border: 'none', textDecoration: 'none', width: '100%', textAlign: 'left' as const };
                // For virtual events without a token yet, register on demand so the calendar entry carries a tracked join link.
                const openCal = async () => {
                  setJoinErr('');
                  let preparedToken = joinToken;
                  if (isVirtual && !preparedToken) {
                    setCalBusy(true);
                    try {
                      const { data: { session } } = await supabase.auth.getSession();
                      if (session?.access_token) {
                        const res = await fetch('/api/event-register', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
                          body: JSON.stringify({ formId: form.id }),
                        });
                        const json = await res.json();
                        if (json.join_token) {
                          preparedToken = json.join_token;
                          setJoinToken(json.join_token);
                        }
                      }
                    } catch {}
                    setCalBusy(false);
                  }
                  if (isVirtual && !preparedToken) {
                    setJoinErr('Could not prepare your calendar link. Please refresh and try again.');
                    return;
                  }
                  setCalPopupOpen(true);
                };
                return (
                  <div className="mt-2.5">
                    <div>
                      <button
                        onClick={openCal}
                        disabled={calBusy}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold disabled:opacity-60" style={{ background: 'var(--ev-soft,#f1f5f9)', color: 'var(--ev-text,#0f172a)' }}
                      >
                        <Calendar style={{ width: 15, height: 15 }}/> {calBusy ? 'Preparing...' : 'Add to calendar'}
                      </button>
                    </div>
                    {calPopupOpen && (
                      <>
                        <div onClick={() => setCalPopupOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }} />
                        <div style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', zIndex: 101, background: dark ? '#18181b' : '#ffffff', borderRadius: 22, boxShadow: '0 24px 64px rgba(0,0,0,0.28)', width: 'min(340px, calc(100vw - 32px))', padding: '28px 20px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
                          {/* Header */}
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
                            <div style={{ width: 56, height: 56, borderRadius: '50%', background: dark ? '#27272a' : '#f4f4f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Calendar style={{ width: 26, height: 26, color: accentColor }}/>
                            </div>
                            <div>
                              <p style={{ fontWeight: 700, fontSize: 17, color: t.title, margin: 0 }}>Add to calendar</p>
                              <p style={{ fontSize: 13, color: t.body, marginTop: 6, lineHeight: 1.55 }}>{recurring ? 'Saves every session in the series to your calendar.' : 'Save this event to your preferred calendar app.'}</p>
                            </div>
                          </div>
                          {/* Options */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {googleUrl && (
                              <a href={googleUrl} target="_blank" rel="noopener noreferrer" onClick={() => setCalPopupOpen(false)}
                                style={{ ...btnBase, background: '#ffffff', color: '#3c4043', boxShadow: '0 1px 3px rgba(0,0,0,0.15)' }}>
                                <GoogleIcon/> Google Calendar
                              </a>
                            )}
                            {yahooUrl && (
                              <a href={yahooUrl} target="_blank" rel="noopener noreferrer" onClick={() => setCalPopupOpen(false)}
                                style={{ ...btnBase, background: '#6001D2', color: 'white' }}>
                                <YahooIcon/> Yahoo Calendar
                              </a>
                            )}
                            {outlookUrl && (
                              <a href={outlookUrl} target="_blank" rel="noopener noreferrer" onClick={() => setCalPopupOpen(false)}
                                style={{ ...btnBase, background: dark ? '#1e3a5f' : '#e8f1fb', color: dark ? 'white' : '#0078D4' }}>
                                <OutlookIcon/> Outlook.com
                              </a>
                            )}
                            <button onClick={() => { downloadIcs(config.title, ev.date, ev.time, ev.timezone, calLocation, calDescription, form.recurrence, form.recurrence_end_date, form.recurrence_days); setCalPopupOpen(false); }}
                              style={{ ...btnBase, background: dark ? '#27272a' : '#f4f4f5', color: dark ? '#a1a1aa' : '#52525b' }}>
                              <Download style={{ width: 18, height: 18, flexShrink: 0 }}/> iCal (Apple / Outlook)
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
                      })()}

          </>
        ) : signedOut ? (
          <>
            <p className="text-lg font-bold" style={{ color: 'var(--ev-text,#0f172a)' }}>For cohort members</p>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ev-body2,#475569)' }}>Sign in to join this event.</p>
            <Link href={signInHref(`/${form.slug ?? form.id}`)} className="mt-5 flex h-12 w-full items-center justify-center rounded-xl text-base font-bold"
              style={{ background: eventColor, color: 'var(--ev-on-accent,#ffffff)', textDecoration: 'none' }}>Sign in</Link>
          </>
        ) : (
          <>
            <p className="text-lg font-bold" style={{ color: 'var(--ev-text,#0f172a)' }}>For cohort members</p>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ev-body2,#475569)' }}>This event is for the members of its cohort.</p>
          </>
        )}
      </div>
    );
    return (
      <div className="ff-pub" style={{ minHeight: '100vh', background: t.page }}>
        {studentMode && <StudentModeBanner context={studentMode} fixed />}
        <nav style={{ position: 'sticky', top: 0, zIndex: 30, background: t.nav, borderBottom: `1px solid ${t.navBorder}`, backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', height: 56 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
            <img src={(dark ? logoDarkUrl || logoUrl : logoUrl) || undefined} alt="" style={{ height: 32, width: 'auto' }} />
          </Link>
        </nav>
        <EventPageView event={{ ...cohortEvent, host, after: { type: 'default' } }} more={[]} primaryColor={eventColor} shareUrl="" memberPanel={panel} />
      </div>
    );
  }

  return (
    <div className="ff-pub" style={{ minHeight: '100vh', background: t.page, position: 'relative', transition: 'background 0.3s' }}>
      {studentMode && <StudentModeBanner context={studentMode} fixed />}
      <style>{`${googleFontImport} .ff-pub{font-family:${fontFace};}`}</style>
      {/* Navbar */}
      <nav style={{ position: 'sticky', top: 0, zIndex: 30, background: t.nav, borderBottom: `1px solid ${t.navBorder}`, backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', height: 56, transition: 'background 0.3s' }}>
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
          <img src={(dark ? logoDarkUrl || logoUrl : logoUrl) || undefined} alt="" style={{ height: 32, width: 'auto' }} />
        </Link>
      </nav>

      <main style={{ position: 'relative', zIndex: 10, maxWidth: 860, margin: '0 auto', padding: '32px 24px 0' }}>
        <AnimatePresence mode="wait">
        {success ? (
          <motion.div key="success"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {/* Success card */}
            <div style={{ background: t.card, border: `1px solid ${t.cardBorder}`, borderRadius: 24, padding: 32, boxShadow: t.cardShadow, transition: 'background 0.3s' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12, paddingBottom: 24 }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <CheckCircle2 style={{ width: 28, height: 28, color: '#10b981' }} />
                </div>
                <div>
                  <h2 style={{ fontSize: 22, fontWeight: 700, color: t.title, transition: 'color 0.3s' }}>
                    {config.postSubmission?.type === 'redirect'
                      ? 'Redirecting you...'
                      : 'Successfully Submitted!'}
                  </h2>
                  <p style={{ fontSize: 14, marginTop: 4, color: t.body, transition: 'color 0.3s' }}>
                    {config.postSubmission?.type === 'redirect'
                      ? 'You will be redirected in a moment.'
                      : 'Your response has been recorded.'}
                  </p>
                </div>
              </div>
              {/* CTA Button */}
              {config.postSubmission?.type === 'button' && config.postSubmission.buttonUrl && (
                <a href={config.postSubmission.buttonUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', padding: '14px', borderRadius: 16, fontWeight: 600, color: 'white', fontSize: 14, background: accentColor, textDecoration: 'none' }}>
                  {config.postSubmission.buttonLabel || 'Continue'}
                  <ExternalLink style={{ width: 16, height: 16 }} />
                </a>
              )}

              {/* Notice */}
              {config.postSubmission?.type === 'notice' && (
                <div style={{ marginTop: 8, padding: 20, borderRadius: 16, background: t.sectionBg, border: `1px solid ${t.sectionBorder}` }}>
                  {config.postSubmission.noticeTitle && (
                    <h3 style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: t.title }}>{config.postSubmission.noticeTitle}</h3>
                  )}
                  {config.postSubmission.noticeBody && (
                    <p style={{ fontSize: 14, lineHeight: 1.6, color: t.body }}>{config.postSubmission.noticeBody}</p>
                  )}
                </div>
              )}

              {/* Redirect spinner */}
              {config.postSubmission?.type === 'redirect' && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 }}>
                  <Loader2 style={{ width: 16, height: 16, color: t.muted }} className="animate-spin" />
                  <span style={{ fontSize: 14, color: t.muted }}>{config.postSubmission.redirectUrl}</span>
                </div>
              )}
            </div>

            {/* Related events */}
            {config.postSubmission?.type === 'events' && relatedForms.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.muted, padding: '0 4px' }}>You might also like</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {relatedForms.map((rf: any) => {
                    const rfConfig = rf.config || {};
                    const href = contentPath({ id: rf.id, slug: rf.slug, config: rfConfig });
                    return (
                      <a key={rf.id} href={href} style={{ borderRadius: 20, overflow: 'hidden', display: 'flex', background: t.card, border: `1px solid ${t.cardBorder}`, boxShadow: t.cardShadow, textDecoration: 'none', transition: 'transform 0.2s, box-shadow 0.2s' }}
                        onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = dark ? '0 8px 28px rgba(0,0,0,0.5)' : '0 8px 28px rgba(0,0,0,0.12)'; }}
                        onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = t.cardShadow; }}>
                        {rfConfig.coverImage ? (
                          <div style={{ width: 112, flexShrink: 0, minHeight: 110 }}>
                            <img src={resolveCoverUrl(rfConfig.coverImage)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          </div>
                        ) : (
                          <div style={{ width: 112, flexShrink: 0, minHeight: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, background: t.sectionBg }}>🗓</div>
                        )}
                        <div style={{ flex: 1, minWidth: 0, padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
                          <div>
                            <p style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.3, color: t.title }}>{rfConfig.title || rf.title}</p>
                            {rfConfig.description && (
                              <p style={{ fontSize: 12, marginTop: 4, color: t.body, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as any }}>{toPlainText(rfConfig.description)}</p>
                            )}
                          </div>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: accentColor }}>
                            {rfConfig.eventDetails?.isEvent ? 'View event' : 'Start learning'} <ArrowRight style={{ width: 12, height: 12 }} />
                          </span>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="form"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ transition: 'opacity 0.3s' }}
          >
            {/* Non-event form header -- single column */}
            {!config.eventDetails?.isEvent && (() => {
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginBottom: 32 }}>
                  {/* Cover image */}
                  {config.coverImage && (
                    <div style={{ borderRadius: 18, overflow: 'hidden', background: '#1a1a1a', aspectRatio: '16/9' }}>
                      <img src={resolveCoverUrl(config.coverImage)} alt="Cover" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }}/>
                    </div>
                  )}

                  {/* Title + description */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <h2 style={{ fontSize: 26, fontWeight: 800, color: t.title, margin: 0, lineHeight: 1.2, transition: 'color 0.3s' }}>{config.title}</h2>
                    {config.description && (
                      <div className="rich-preview" style={{ fontSize: 15, lineHeight: 1.6, color: t.body, transition: 'color 0.3s' }}
                        dangerouslySetInnerHTML={{ __html: sanitizeRichText(config.description) }}/>
                    )}
                  </div>

                  {/* Created by */}
                  {creatorProfile && (() => {
                    const socials = Object.entries((creatorProfile.social_links ?? {}) as Record<string, string>).filter(([, v]) => !!v);
                    const iconColor = dark ? '#c0c0c0' : '#555';
                    const socialIconPaths: Record<string, { label: string; path: string }> = {
                      twitter:   { label: 'X', path: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.264 5.638L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z' },
                      linkedin:  { label: 'LinkedIn', path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z' },
                      instagram: { label: 'Instagram', path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z' },
                      facebook:  { label: 'Facebook', path: 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z' },
                      youtube:   { label: 'YouTube', path: 'M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' },
                      github:    { label: 'GitHub', path: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' },
                      website:   { label: 'Website', path: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 18c-4.411 0-8-3.589-8-8s3.589-8 8-8 8 3.589 8 8-3.589 8-8 8zm-1-13v6l5 3-1 1.5-6-3.5V7h2z' },
                    };
                    return (
                      <div>
                        <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: t.muted, marginBottom: 8 }}>Created by</p>
                        <div style={{ position: 'relative' }}
                          onMouseEnter={() => { if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); setProfilePopupOpen(true); }}
                          onMouseLeave={() => { profileHoverTimer.current = setTimeout(() => setProfilePopupOpen(false), 180); }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                            <div style={{ width: 32, height: 32, borderRadius: creatorProfile.account_type === 'company' ? 8 : '50%', overflow: 'hidden', flexShrink: 0, background: dark ? '#1a3a24' : '#d4edda', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: dark ? '#ADEE66' : '#00bf63' }}>
                              {creatorProfile.avatar_url
                                ? <img src={creatorProfile.avatar_url} alt={creatorProfile.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                                : (creatorProfile.name || creatorProfile.username || '?').slice(0, 2).toUpperCase()}
                            </div>
                            <span style={{ fontSize: 14, fontWeight: 600, color: t.body }}>{creatorProfile.name || creatorProfile.username}</span>
                          </div>
                          {profilePopupOpen && (
                            <div
                              onMouseEnter={() => { if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); }}
                              onMouseLeave={() => { profileHoverTimer.current = setTimeout(() => setProfilePopupOpen(false), 180); }}
                              style={{ position: 'absolute', top: '100%', left: 0, marginTop: 6, zIndex: 50, width: 260, borderRadius: 16, padding: 16, background: dark ? '#1E1F26' : '#ffffff', boxShadow: dark ? '0 8px 32px rgba(0,0,0,0.6)' : '0 8px 32px rgba(0,0,0,0.14)', border: `1px solid ${dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'}` }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                                <div style={{ width: 44, height: 44, borderRadius: creatorProfile.account_type === 'company' ? 10 : '50%', overflow: 'hidden', flexShrink: 0, background: dark ? '#1a3a24' : '#d4edda', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, color: dark ? '#ADEE66' : '#00bf63' }}>
                                  {creatorProfile.avatar_url
                                    ? <img src={creatorProfile.avatar_url} alt={creatorProfile.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                                    : (creatorProfile.name || creatorProfile.username || '?').slice(0, 2).toUpperCase()}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 14, fontWeight: 700, color: t.title, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{creatorProfile.name || creatorProfile.username}</div>
                                  {creatorProfile.username && <div style={{ fontSize: 12, color: t.muted }}>@{creatorProfile.username}</div>}
                                </div>
                              </div>
                              {creatorProfile.bio && (
                                <p style={{ fontSize: 12, lineHeight: 1.5, color: t.body, margin: '0 0 8px' }}>{creatorProfile.bio}</p>
                              )}
                              {(creatorProfile.industry || creatorProfile.location) && (
                                <div style={{ fontSize: 11, color: t.muted, display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                                  {creatorProfile.industry && <span>{creatorProfile.industry}</span>}
                                  {creatorProfile.industry && creatorProfile.location && <span>·</span>}
                                  {creatorProfile.location && <span>{creatorProfile.location}</span>}
                                </div>
                              )}
                              {socials.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                                  {socials.slice(0, 6).map(([key, url]) => {
                                    const s = socialIconPaths[key];
                                    if (!s) return null;
                                    const href = /^https?:\/\//i.test(url as string) ? url as string : `https://${url}`;
                                    return (
                                      <a key={key} href={href} target="_blank" rel="noopener noreferrer" title={s.label}
                                        style={{ width: 28, height: 28, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', flexShrink: 0 }}>
                                        <svg viewBox="0 0 24 24" width="13" height="13" fill={iconColor}><path d={s.path}/></svg>
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                              {creatorProfile.username && (
                                <div style={{ paddingTop: 10, borderTop: `1px solid ${dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'}` }}>
                                  <a href={`/s/${creatorProfile.username}`} target="_blank" rel="noopener noreferrer"
                                    style={{ fontSize: 12, fontWeight: 600, color: accentColor, textDecoration: 'none' }}>
                                    View full profile
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                </div>
              );
            })()}

            <div style={!config.eventDetails?.isEvent ? { background: t.card, border: `1px solid ${t.cardBorder}`, borderRadius: 20, padding: 28, boxShadow: t.cardShadow, transition: 'background 0.3s' } : {}}>

              {!config.eventDetails?.isEvent && (
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20, marginTop: 0 }}>
                {(config.fields ?? []).map((field: any, idx: number) => {
                  const req = field.required !== false;
                  const dividerCls = resolvedMode === 'light' ? 'bg-zinc-200' : 'bg-zinc-700';

                  // Standalone description block
                  if (field.type === 'description') {
                    return (
                      <motion.div key={field.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.04 }}>
                        {field.label && field.label !== 'Section' && (
                          <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, color: t.title }}>{field.label}</p>
                        )}
                        {field.description && (
                          <div className="rich-preview" style={{ fontSize: 14, lineHeight: 1.6, color: t.body }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(field.description) }} />
                        )}
                      </motion.div>
                    );
                  }

                  const renderInput = () => {
                    if (field.type === 'social') {
                      const platforms = SOCIAL_PLATFORMS.filter((p: any) =>
                        !field.socialPlatforms?.length || field.socialPlatforms.includes(p.id)
                      );
                      return (
                        <div className="space-y-3">
                          {platforms.map((platform: any, pIdx: number) => (
                            <AnimatedField key={platform.id} theme={config.theme} mode={resolvedMode}>
                              <div className="flex items-center">
                                <span className="px-3 py-3 flex-shrink-0">
                                  <span style={{ width: 18, height: 18 }} className="inline-flex flex-shrink-0">
                                    {SOCIAL_LOGOS[platform.id] ?? null}
                                  </span>
                                </span>
                                <span className={`w-px self-stretch my-2 ${dividerCls}`} />
                                <input
                                  name={`${field.name}_${platform.id}`}
                                  type="url"
                                  required={pIdx === 0 && req}
                                  placeholder={platform.placeholder}
                                  className={`flex-1 border-none outline-none px-4 py-3 text-sm ${inputBg}`}
                                />
                              </div>
                            </AnimatedField>
                          ))}
                        </div>
                      );
                    }

                    if (field.type === 'company') {
                      return (
                        <AnimatedField theme={config.theme} mode={resolvedMode}>
                          <div className="flex items-center">
                            <span className={`px-3 py-3 flex-shrink-0 ${resolvedMode === 'light' ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              <Building2 className="w-4 h-4" />
                            </span>
                            <span className={`w-px self-stretch my-2 ${dividerCls}`} />
                            <input name={field.name} type="text" required={req} placeholder={field.placeholder || 'Company name...'} className={`flex-1 border-none outline-none px-4 py-3 text-sm ${inputBg}`} />
                          </div>
                        </AnimatedField>
                      );
                    }

                    return (
                      <AnimatedField theme={config.theme} mode={resolvedMode}>
                        {field.type === 'textarea' ? (
                          <textarea name={field.name} required={req} placeholder={field.placeholder} className={`w-full border-none outline-none px-4 py-3 min-h-[110px] resize-y text-sm ${inputBg}`} />
                        ) : field.type === 'select' ? (
                          <FormMenuSelect label={field.label || field.name} name={field.name} required={req} options={field.options ?? []}
                            placeholder={field.placeholder || 'Select an option'} C={formMenuC} />
                        ) : (
                          <input
                            name={field.name}
                            type={field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : field.type === 'number' ? 'number' : 'text'}
                            required={req}
                            placeholder={field.placeholder || (field.type === 'phone' ? '+233 24 000 0000' : undefined)}
                            className={`w-full border-none outline-none px-4 py-3 text-sm ${inputBg}`}
                          />
                        )}
                      </AnimatedField>
                    );
                  };

                  return (
                  <motion.div
                    key={field.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    <div style={{ marginLeft: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <label style={{ fontSize: 12, fontWeight: 500, color: t.label }}>{field.label}</label>
                        {!req && (
                          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: t.sectionBg, color: t.muted }}>optional</span>
                        )}
                      </div>
                      {field.description && (
                        <div className="rich-preview" style={{ fontSize: 11, lineHeight: 1.5, color: t.body }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(field.description) }} />
                      )}
                    </div>
                    {renderInput()}
                  </motion.div>
                  );
                })}

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={submitting}
                  style={{ marginTop: 8 }}
                  className={`w-full py-4 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-70 ${buttonThemes[config.theme as ThemeColor]}`}
                >
                  {submitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      Submit Form <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </motion.button>
              </form>
              )}
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </main>

    </div>
  );
}
