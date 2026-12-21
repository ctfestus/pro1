'use client';

import { useEffect, useState, useCallback, useRef, useMemo, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { isAuthApiError, isAuthRetryableFetchError, isAuthSessionMissingError } from '@supabase/supabase-js';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sun, Moon, Menu, X,
  AlertTriangle,
  Loader2, ArrowLeftToLine, ArrowRightToLine,
  FileText, Search,
  Zap, RefreshCw,
  Check,
} from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/components/ThemeProvider';
import { useTenant } from '@/components/TenantProvider';
import { sanitizeRichText } from '@/lib/sanitize';
import { computeAccess } from '@/lib/enrollment-access';
import { DARK_C, LIGHT_C, useC } from '@/lib/theme';
import { BUTTON } from '@/components/dashboard/subscriptions/Modal';
import { DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';
import type { LearningStatusFilter } from '@/components/student/learning-card';
import { NAV_ITEMS, NAV_GROUPS, type SectionId } from '@/components/student/nav';
import { LearningSwitch } from '@/components/student/learning-switch';
import { GearSix, GraduationCap } from '@phosphor-icons/react';
import { OverviewSection } from '@/components/student/overview';
import {
  type CohortTimeline,
  type SubscriptionTimeline,
  CohortTimelineBadge,
  UpgradePlanButton,
  SubscriptionTimelineBadge,
} from '@/components/student/header';
import { ProfileMenu } from '@/components/ProfileMenu';
import { StudentModeBanner } from '@/components/student/StudentModeBanner';
import { NextSessionBanner } from '@/components/student/next-session-banner';
import { PromoCard } from '@/components/PromoCard';
import { COHORT_KIND_BOOTCAMP } from '@/lib/cohort-kind';
import { isAlumniCohort } from '@/lib/alumni';
import { rememberPurchaseIntent, takePurchaseIntent, purchaseIntentHref } from '@/lib/pending-purchase';
import { rememberBookReturn, takeBookPageHref, takeBookReturnHref } from '@/lib/books/pending-return';
import { hasPendingVeReview, rememberVeReviewTarget } from '@/lib/pending-ve-review';
import { hasPendingRecap, rememberRecapLink } from '@/lib/pending-recap';
import {
  clearStudentMode,
  getStudentMode,
  installStudentModeFetchBridge,
  setStudentMode,
  type StudentModeContext,
} from '@/lib/student-mode-client';



// Only one section is ever mounted -- see the activeSection switch further down -- but
// importing them all statically put every section in the first load of /student. That is
// roughly 450 KB of source for panels the student has not clicked yet, on the page they
// open most often and usually on a phone.
//
// Overview stays eager because it is the landing section; making it lazy would only add a
// spinner to the very first paint. Everything else arrives when its nav item is chosen.
// Sections sharing a module share a chunk, so Courses and Learning paths still load
// together, as do the three schedule/recordings panels and the three badges panels. Two
// heavy children come along for free: assignments pulls GroupForum, and
// subscription-payments pulls payments.
// The options object has to be written out at every call site: Next's SWC transform reads
// `ssr` statically, so hoisting it into a shared constant fails the build with
// "next/dynamic options must be an object literal". Only the loading component is shared.
const sectionLoading = () => (
  <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin" style={{ color: '#888' }}/></div>
);

const CalendarSection           = dynamic(() => import('@/components/StudentCalendar'), { ssr: false, loading: sectionLoading });
const StudentPaymentsSection    = dynamic(() => import('@/components/student/subscription-payments').then(m => m.StudentPaymentsSection), { ssr: false, loading: sectionLoading });
const CoursesSection            = dynamic(() => import('@/components/student/courses-paths').then(m => m.CoursesSection), { ssr: false, loading: sectionLoading });
const LearningPathsSection      = dynamic(() => import('@/components/student/courses-paths').then(m => m.LearningPathsSection), { ssr: false, loading: sectionLoading });
const EventsSection             = dynamic(() => import('@/components/student/events').then(m => m.EventsSection), { ssr: false, loading: sectionLoading });
const AssignmentsSection        = dynamic(() => import('@/components/student/assignments').then(m => m.AssignmentsSection), { ssr: false, loading: sectionLoading });
const CommunitySection          = dynamic(() => import('@/components/student/community-announcements').then(m => m.CommunitySection), { ssr: false, loading: sectionLoading });
const AnnouncementsSection      = dynamic(() => import('@/components/student/community-announcements').then(m => m.AnnouncementsSection), { ssr: false, loading: sectionLoading });
const VirtualExperiencesSection = dynamic(() => import('@/components/student/virtual-experiences').then(m => m.VirtualExperiencesSection), { ssr: false, loading: sectionLoading });
const CertificationsSection     = dynamic(() => import('@/components/student/certifications').then(m => m.CertificationsSection), { ssr: false, loading: sectionLoading });
const DataCenterSection         = dynamic(() => import('@/components/student/schedule-recordings').then(m => m.DataCenterSection), { ssr: false, loading: sectionLoading });
const RecordingsSection         = dynamic(() => import('@/components/student/schedule-recordings').then(m => m.RecordingsSection), { ssr: false, loading: sectionLoading });
const ScheduleSection           = dynamic(() => import('@/components/student/schedule-recordings').then(m => m.ScheduleSection), { ssr: false, loading: sectionLoading });
const StudentBadgesSection      = dynamic(() => import('@/components/student/badges-leaderboard-certs').then(m => m.StudentBadgesSection), { ssr: false, loading: sectionLoading });
const LeaderboardSection        = dynamic(() => import('@/components/student/badges-leaderboard-certs').then(m => m.LeaderboardSection), { ssr: false, loading: sectionLoading });
const CertificatesSection       = dynamic(() => import('@/components/student/badges-leaderboard-certs').then(m => m.CertificatesSection), { ssr: false, loading: sectionLoading });
const MyProgramSection          = dynamic(() => import('@/components/student/my-program').then(m => m.MyProgramSection), { ssr: false, loading: sectionLoading });
const ExploreSection            = dynamic(() => import('@/components/student/explore').then(m => m.ExploreSection), { ssr: false, loading: sectionLoading });
const BooksSection              = dynamic(() => import('@/components/student/books').then(m => m.BooksSection), { ssr: false, loading: sectionLoading });
const OpportunitiesSection      = dynamic(() => import('@/components/student/opportunities').then(m => m.OpportunitiesSection), { ssr: false, loading: sectionLoading });

const ACTIVITY_POLL_MIN_GAP_MS = 30_000;
const MY_LEARNING_SECTIONS: SectionId[] = ['learning_paths', 'courses', 'virtual_experiences'];
const COHORT_ONLY_SECTIONS: SectionId[] = ['my_program', 'events', 'assignments', 'calendar', 'schedule', 'recordings', 'community', 'leaderboard'];

function isSectionVisibleForStudent(id: SectionId, showExplore: boolean, showCohortActivities: boolean, hasHandedInWork = false) {
  if (id === 'explore') return showExplore;
  // Anyone with handed-in work keeps Assignments, which lists it: an alumnus of a finished
  // bootcamp, and one who has since subscribed.
  if (id === 'assignments' && hasHandedInWork) return true;
  if (COHORT_ONLY_SECTIONS.includes(id)) return showCohortActivities;
  return true;
}

// The line under each section's title. My Learning (its own line, beside its title), overview,
// my program and the AI toolkit open with their own introduction instead.
const SECTION_LINES: Partial<Record<SectionId, string>> = {
  explore:       'Explore the full catalogue. Purchase access or enroll to unlock more learning.',
  certifications: 'Take an exam, pass it, and earn a credential you can share.',
  products:      'Digital products you have bought, or that your program gives you. Open or download them any time.',
  data_center:   'Explore real-world datasets and sharpen your skills in data analysis, visualization, and storytelling. Each dataset comes with business questions designed to challenge how you think with data.',
  events:        'Upcoming sessions for your cohort, and recordings of past ones.',
  assignments:   'Continue your work, track deadlines, and review feedback.',
  calendar:      'Live sessions and assignment deadlines, by month, week or list.',
  schedule:      'Study plans your instructors publish for your cohort.',
  recordings:    'Recordings for your courses, once your instructors publish them.',
  community:     'Discussion groups for your cohort.',
  announcements: 'Posts from your instructors and admins.',
  'job-board': 'Jobs, internships and other openings. You apply on the employer\'s own site or by email.',
  leaderboard:   'How your XP compares with others in your cohort.',
  certificates:  'Certificates you have earned. Download them or add them to LinkedIn.',
  badges:        'Badges you have earned, and the ones still to earn.',
  payments:      'Your plan, your payments and what is due next.',
};

export default function StudentDashboard() {
  const [mounted, setMounted] = useState(false);
  // The sign-in check could not reach the server: a retry, not a sign-out.
  const [connectionLost, setConnectionLost] = useState(false);
  const C = useC();
  const { toggle: toggleTheme, theme } = useTheme();
  const { logoUrl, logoDarkUrl, emailBannerUrl, appName } = useTenant();
  // The menu marks the open page with a grey row and dark text, and a lighter grey on hover.
  const navSelected = theme === 'dark' ? 'rgba(255,255,255,0.08)' : '#E8EBF0';
  const navHover    = theme === 'dark' ? 'rgba(255,255,255,0.04)' : '#F1F3F6';
  const router = useRouter();
  const [user, setUser]       = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [viewingAs, setViewingAs] = useState<StudentModeContext | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(true);
  const [learningSearch, setLearningSearch] = useState('');
  const [learningStatus, setLearningStatus] = useState<LearningStatusFilter>('all');
  // How many items each My Learning tab holds, filled in as each tab loads.
  // A lighter, neutral background than the shared page grey, so the white cards read softly.
  const pageBg = theme === 'dark' ? C.page : '#F8F9FB';
  const [isOutstanding,        setIsOutstanding]        = useState(false);
  const [enrollmentStatus,     setEnrollmentStatus]     = useState<string | null>(null);
  const [showOutstandingModal, setShowOutstandingModal] = useState(false);
  const [isInGracePeriod,      setIsInGracePeriod]      = useState(false);
  const [graceAccessUntil,     setGraceAccessUntil]     = useState<string | null>(null);
  const [cohortTimeline,       setCohortTimeline]       = useState<CohortTimeline | null>(null);
  const [subscriptionTimeline, setSubscriptionTimeline] = useState<SubscriptionTimeline | null>(null);
  const [showUpgradeButton, setShowUpgradeButton] = useState(false);
  // In the alumni cohort: the bootcamp and its access period are over (migration 262).
  const [isAlumni, setIsAlumni] = useState(false);
  const [hasHandedInWork, setHasHandedInWork] = useState(false);

  // Live activity ticker (persists across all tabs)
  const [activeTicker,       setActiveTicker]       = useState<{ name: string; title: string } | null>(null);
  const [bootcampCohortId,   setBootcampCohortId]   = useState<string | null>(null);
  const [cohortAccessStatus, setCohortAccessStatus] = useState<'loading' | 'resolved' | 'error'>('loading');
  // Only real cohort students see cohort activity tabs; public and individual students see Explore.
  const hasBootcampCohort = cohortAccessStatus === 'resolved' && !!bootcampCohortId;
  const cohortAccessLoading = cohortAccessStatus === 'loading';
  const showExplore = cohortAccessStatus === 'error'
    || (cohortAccessLoading ? activeSection === 'explore' : !hasBootcampCohort);
  const showCohortActivities = hasBootcampCohort
    || cohortAccessStatus === 'error'
    || (cohortAccessLoading && COHORT_ONLY_SECTIONS.includes(activeSection));
  const seenActivityGlobal = useRef<Set<string>>(new Set());
  const tickerTimerGlobal  = useRef<any>(null);
  const pageLoadTimeGlobal = useRef(Date.now());
  const lastActivityPollStartedAt = useRef(0);

  useEffect(() => installStudentModeFetchBridge(), []);

  useEffect(() => {
    setMounted(true);
    const apply = () => {
      const hash = window.location.hash.replace('#', '') as SectionId;
      if (NAV_ITEMS.some(n => n.id === hash)) {
        setActiveSection(hash);
        sessionStorage.setItem('student-section', hash);
      } else {
        // No hash -- restore the last top-level destination. My Learning always opens on
        // Courses, its first tab.
        const saved = sessionStorage.getItem('student-section') as SectionId | null;
        const validSaved = saved && NAV_ITEMS.some(n => n.id === saved) ? saved : null;
        // A review link that survived signing in opens Virtual Experiences, where the review shows.
        const target: SectionId = hasPendingVeReview(window.location.search)
          ? 'virtual_experiences'
          // The year in review email opens the recap, which is on the overview.
          : hasPendingRecap(window.location.search)
            ? 'overview'
          : validSaved && MY_LEARNING_SECTIONS.includes(validSaved)
            ? 'courses'
            : validSaved ?? 'overview';
        setActiveSection(target);
        // Replace, not push: assigning the hash adds a history step, and pressing Back to the
        // bare /student would land here again and add it again, so Back never left the page.
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${target}`);
      }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

  // Keep the browser tab title readable (e.g. "My Courses - Festman") instead of
  // the raw URL/hash. Client-side hash routing means the server metadata title
  // never updates per section, so we set it here.
  useEffect(() => {
    const label = MY_LEARNING_SECTIONS.includes(activeSection)
      ? 'My Learning'
      : NAV_ITEMS.find(n => n.id === activeSection)?.label ?? 'Dashboard';
    document.title = appName ? `${label} - ${appName}` : label;
  }, [activeSection, appName]);

  const goSection = useCallback((id: SectionId) => {
    setActiveSection(id);
    sessionStorage.setItem('student-section', id);
    const url = new URL(window.location.href);
    if (id === 'learning_paths') url.searchParams.delete('path');
    url.hash = id;
    history.replaceState(null, '', url);
    if (id === 'learning_paths') window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  useEffect(() => {
    if (loading || cohortAccessStatus !== 'resolved') return;
    if (isSectionVisibleForStudent(activeSection, showExplore, showCohortActivities, hasHandedInWork)) return;
    goSection(showExplore ? 'explore' : 'overview');
  }, [activeSection, cohortAccessStatus, goSection, hasHandedInWork, loading, showCohortActivities, showExplore]);

  // Activity feed polling. Background tabs do no network work, and returning to a tab
  // refreshes immediately rather than waiting for the next interval.
  useEffect(() => {
    if (!bootcampCohortId) return;
    let requestInFlight = false;

    const poll = async () => {
      if (document.visibilityState !== 'visible' || requestInFlight) return;

      const now = Date.now();
      if (now - lastActivityPollStartedAt.current < ACTIVITY_POLL_MIN_GAP_MS) return;
      // Advance before getSession so expired sessions, refresh attempts, network errors,
      // and non-OK responses are rate-limited just like successful requests.
      lastActivityPollStartedAt.current = now;
      requestInFlight = true;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch(`/api/activity/feed?cohort_id=${bootcampCohortId}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const { events } = await res.json();
        const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
        const freshEvents = (events as any[]).filter(e => e.ts > thirtyMinsAgo);
        const newEvent = freshEvents.find(e => {
          const key = `${e.ts}:${e.name}:${e.title}`;
          if (seenActivityGlobal.current.has(key)) return false;
          seenActivityGlobal.current.add(key);
          return true;
        });
        if (newEvent) {
          setActiveTicker({ name: newEvent.name, title: newEvent.title });
          if (tickerTimerGlobal.current) clearTimeout(tickerTimerGlobal.current);
          tickerTimerGlobal.current = setTimeout(() => setActiveTicker(null), 7000);
        }
      } catch { /* ignore */ }
      finally { requestInFlight = false; }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void poll();
    };

    void poll();
    const interval = window.setInterval(() => void poll(), 60_000);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimeout(tickerTimerGlobal.current);
    };
  }, [bootcampCohortId]);

  useEffect(() => {
    const init = async () => {
      const toSignIn = () => { rememberPurchaseIntent(window.location.search); rememberBookReturn(window.location.search, window.location.hash); rememberVeReviewTarget(window.location.search); rememberRecapLink(window.location.search); router.replace('/auth'); };
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (!session?.user) {
        // A renewal that failed on a bad connection leaves no session but keeps the sign-in: that is
        // not a sign-out, so offer a retry rather than the sign-in page.
        if (sessionError && isAuthRetryableFetchError(sessionError)) { setConnectionLost(true); return; }
        toSignIn(); return;
      }

      const [{ data: { user: authUser }, error: userError }, { data: studentData, error: studentError }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from('students')
          .select('username, role, full_name, avatar_url, onboarding_done')
          .eq('id', session.user.id)
          .single(),
      ]);

      if (!authUser) {
        // Signed out only when the server no longer knows the session; a network failure is a retry.
        const signedOut = !userError || isAuthSessionMissingError(userError) || (isAuthApiError(userError) && (userError.status === 401 || userError.status === 403));
        if (!signedOut) { setConnectionLost(true); return; }
        toSignIn(); return;
      }
      // No student row yet (PGRST116) means onboarding; any other failure is the connection.
      if (studentError && studentError.code !== 'PGRST116') { setConnectionLost(true); return; }
      if (!studentData?.onboarding_done) { rememberPurchaseIntent(window.location.search); rememberBookReturn(window.location.search, window.location.hash); rememberVeReviewTarget(window.location.search); rememberRecapLink(window.location.search); router.replace('/onboarding'); return; }

      // They asked to buy something before signing in. Put them back where they were going.
      // Single use, and an explicit target in the URL always wins over a remembered one.
      // Skipped while an admin is viewing as a student: redirecting would drop the viewAs
      // parameter and silently end their session as that learner.
      const currentParams = new URLSearchParams(window.location.search);
      // My Books was where they were going (a Paystack book return, or the receipt's download
      // link) before sign-in or onboarding took them away: go back there, so the payment is
      // confirmed or the download is in reach. Same single-use, URL-wins rules.
      if (!currentParams.get('book_reference') && !currentParams.get('viewAs')) {
        const href = takeBookReturnHref();
        if (href) {
          const [pathAndSearch, hash = ''] = href.split('#');
          if (pathAndSearch === `${window.location.pathname}${window.location.search}`) {
            // Only the section differs (the receipt's /student#products): switching the hash does not
            // reload the page, so carry on loading rather than returning, or the dashboard would
            // stay on its loading screen. The hashchange listener opens My Books.
            if (`#${hash}` !== window.location.hash) window.location.hash = hash;
          } else {
            window.location.replace(href);
            return;
          }
        }
      }
      // They pressed Buy on a store book page and had to sign up first (email confirmation and
      // onboarding end here, not on the book): back to the book they were buying.
      if (!currentParams.get('book_reference') && !currentParams.get('viewAs')) {
        const bookPage = takeBookPageHref();
        if (bookPage) { window.location.replace(bookPage); return; }
      }
      if (!currentParams.get('contentTable') && !currentParams.get('priceId') && !currentParams.get('viewAs')) {
        const intent = takePurchaseIntent();
        if (intent) { window.location.replace(purchaseIntentHref(intent)); return; }
      }

      // Resolve a new or persisted Student Mode context.
      const viewAsId = new URLSearchParams(window.location.search).get('viewAs');
      const storedMode = getStudentMode();
      let resolvedViewingAs: StudentModeContext | null = null;
      if (viewAsId) {
        const response = await fetch('/api/student-mode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ studentId: viewAsId }),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.context) {
          resolvedViewingAs = result.context as StudentModeContext;
          setStudentMode(resolvedViewingAs);
          // Drop ?viewAs= so a reload does not start a second session.
          window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        }
      } else if (storedMode) {
        const response = await fetch('/api/student-mode', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok) {
          resolvedViewingAs = { ...storedMode, name: result.name || storedMode.name, email: result.email || storedMode.email };
          setStudentMode(resolvedViewingAs);
        }
      }
      if ((viewAsId || storedMode) && !resolvedViewingAs) clearStudentMode();
      setViewingAs(resolvedViewingAs);

      setUser(authUser);
      setProfile({
        username:   studentData?.username ?? null,
        role:       studentData?.role ?? null,
        full_name:  studentData?.full_name ?? null,
        avatar_url: studentData?.avatar_url ?? null,
      });

      // Update last_login_at (fire-and-forget) -- skip in viewAs mode
      if (!resolvedViewingAs) {
        supabase.from('students').update({ last_login_at: new Date().toISOString() }).eq('id', authUser.id)
          .then(({ error }) => { if (error) console.error('[last_login_at] update failed:', error.message); });
      }

      // Resolve cohort navigation separately from payment state. A cohort failure preserves
      // both navigation sets and never suppresses the overdue-payment calculation.
      const loadCohortAndPaymentState = async () => {
        const studentId = resolvedViewingAs?.studentId ?? authUser.id;
        let s: any = null;
        let alumni = false;
        let cohortResolved = false;

        try {
          const [studentResult, handedInResult] = await Promise.all([
            supabase
              .from('students')
              .select('cohort_id, original_cohort_id, payment_exempt, enrollment_model, role')
              .eq('id', studentId)
              .single(),
            supabase.from('assignment_submissions').select('id')
              .or(`student_id.eq.${studentId},participants.cs.{${studentId}}`).neq('status', 'draft').limit(1),
          ]);
          setHasHandedInWork((handedInResult.data ?? []).length > 0);
          if (!studentResult.error) {
            s = studentResult.data;
            if (s?.cohort_id) {
              const cohortResult = await supabase
                .from('cohorts')
                .select('id, name, start_date, end_date, classes_end_date, cohort_kind')
                .eq('id', s.cohort_id)
                .maybeSingle();
              if (!cohortResult.error) {
                // The alumni cohort is an ordinary cohort, so it is asked about by id. An alumnus
                // gets the subscriber's dashboard, not the finished bootcamp's tabs.
                alumni = cohortResult.data?.cohort_kind === COHORT_KIND_BOOTCAMP
                  && await isAlumniCohort(supabase, s.cohort_id).catch(() => false);
                setIsAlumni(alumni);
                if (cohortResult.data?.cohort_kind === COHORT_KIND_BOOTCAMP && !alumni) {
                  setBootcampCohortId(s.cohort_id);
                  setCohortTimeline(cohortResult.data);
                } else {
                  setBootcampCohortId(null);
                  setCohortTimeline(null);
                }
                cohortResolved = true;
              }
            } else {
              setBootcampCohortId(null);
              setCohortTimeline(null);
              cohortResolved = true;
            }
          }
        } catch {
          // Keep access unknown without redirecting the current tab.
        }

        // Do not validate the restored tab until cohort visibility is known. Without this
        // guard, a cohort tab is briefly treated as hidden and redirected on every refresh.
        setCohortAccessStatus(cohortResolved ? 'resolved' : 'error');

        if (!s || s.role !== 'student' || (s.enrollment_model === 'bootcamp' && !alumni)) {
          setSubscriptionTimeline(null);
          setShowUpgradeButton(false);
        } else {
          try {
            const { data: subscription, error } = await supabase
              .from('individual_subscriptions')
              .select('status, duration_months, current_period_start, current_period_end, subscription_plans!individual_subscriptions_plan_id_fkey(name)')
              .eq('student_id', studentId)
              .maybeSingle();
            const plan = (subscription as any)?.subscription_plans;
            if (!error && subscription && plan?.name) {
              setSubscriptionTimeline({
                name: plan.name,
                start_at: subscription.current_period_start ?? null,
                end_at: subscription.current_period_end ?? null,
                status: subscription.status as SubscriptionTimeline['status'],
                duration_months: subscription.duration_months,
              });
              setShowUpgradeButton(false);
            } else if (!error && !subscription && (!s.cohort_id || alumni)) {
              setSubscriptionTimeline(null);
              setShowUpgradeButton(true);
            } else if (!error) {
              setSubscriptionTimeline(null);
              setShowUpgradeButton(false);
            } else {
              setSubscriptionTimeline(null);
              setShowUpgradeButton(false);
            }
          } catch {
            setSubscriptionTimeline(null);
            setShowUpgradeButton(false);
          }
        }

        try {
          const { data: enroll } = await supabase
            .from('bootcamp_enrollments')
            .select('access_status, total_fee, deposit_required, paid_total, payment_plan, bootcamp_ends_at, cohort_id, payment_installments ( due_date, status )')
            .eq('student_id', studentId)
            // Skip released enrollments (migration 171) so a student who left the bootcamp is
            // not shown an outstanding-balance modal for a cohort they are no longer in.
            .is('released_at', null)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          let liveStatus = enroll?.access_status ?? null;
          let liveGraceActive = false;
          let liveAccessUntil: Date | null = null;
          if (enroll) {
            const { data: settings } = await supabase
              .from('cohort_payment_settings')
              .select('post_bootcamp_access_months, grace_period_days')
              .eq('cohort_id', enroll.cohort_id)
              .maybeSingle();
            const result = computeAccess({
              payment_plan:                enroll.payment_plan as any,
              total_fee:                   Number(enroll.total_fee),
              deposit_required:            Number(enroll.deposit_required),
              paid_total:                  Number(enroll.paid_total),
              bootcamp_ends_at:            enroll.bootcamp_ends_at ? new Date(enroll.bootcamp_ends_at) : null,
              post_bootcamp_access_months: settings?.post_bootcamp_access_months ?? 3,
              grace_period_days:           settings?.grace_period_days ?? null,
              installments:                (enroll.payment_installments ?? []).map((i: any) => ({ due_date: new Date(i.due_date), status: i.status })),
            });
            liveStatus      = result.access_status;
            liveGraceActive = result.grace_active;
            liveAccessUntil = result.access_until;
          }
          const restricted = !s?.payment_exempt && ['pending_deposit', 'overdue', 'expired'].includes(liveStatus ?? '');
          // An alumnus's bootcamp is over: an old balance stays on record but is not chased here.
          const outstanding = !alumni && (!!s?.original_cohort_id || restricted);
          setIsOutstanding(outstanding);
          setEnrollmentStatus(liveStatus);
          setIsInGracePeriod(liveGraceActive);
          setGraceAccessUntil(liveGraceActive && liveAccessUntil ? liveAccessUntil.toISOString().slice(0, 10) : null);
          if (outstanding && !sessionStorage.getItem('outstandingModalDismissed')) {
            setShowOutstandingModal(true);
          }
        } catch {
          // Server-side access remains authoritative if the reminder lookup is unavailable.
        }
      };
      void loadCohortAndPaymentState();

      setLoading(false);
    };
    init();
  }, [router]);

  // The session ended while the page was open (signed out elsewhere, or it expired): go to sign in,
  // instead of sections failing one by one with "check your connection".
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') router.replace('/auth');
    });
    return () => subscription.unsubscribe();
  }, [router]);

  const signOut = useCallback(async () => {
    clearStudentMode();
    // This browser only; the learner stays signed in on their other devices.
    await supabase.auth.signOut({ scope: 'local' });
    router.replace('/auth');
  }, [router]);

  const effectiveId    = viewingAs?.studentId ?? user?.id;
  const effectiveEmail = viewingAs?.email ?? user?.email;
  const userName = profile?.name || profile?.full_name || user?.email?.split('@')[0] || 'Student';
  const activeItem = NAV_ITEMS.find(n => n.id === activeSection)!;
  const isMyLearning = MY_LEARNING_SECTIONS.includes(activeSection);
  // Live sessions holds the upcoming sessions and, on a second tab, the recordings.
  const isLiveSessions = activeSection === 'events' || activeSection === 'recordings';

  if (!mounted) return <StudentLoading C={C} pageBg={pageBg} navCollapsed={navCollapsed} />;

  if (connectionLost) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: C.page }}>
      <h1 className="text-xl font-semibold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>Could not connect</h1>
      <p className="text-sm" style={{ color: C.muted }}>You are still signed in. Check your connection and try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white" style={{ background: '#3E93FF' }}>
        Try again
      </button>
    </div>
  );

  if (loading) return <StudentLoading C={C} pageBg={pageBg} navCollapsed={navCollapsed} />;

  return (
    <div className="min-h-screen" style={{ background: pageBg }}>
      {viewingAs && <StudentModeBanner context={viewingAs} />}
      <PromoCard placement="student" />
      {/* -- Top nav -- */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 py-3 border-b backdrop-blur-md"
        style={{ background: C.nav, borderColor: C.navBorder }}>
        <div className="flex items-center gap-3">
          {/* Mobile menu toggle */}
          <button onClick={() => { setSidebarOpen(o => { if (!o) setNavCollapsed(false); return !o; }); }}
            className="p-2 rounded-xl lg:hidden transition-all hover:opacity-70"
            style={{ background: C.pill }}>
            <Menu className="w-4 h-4" style={{ color: C.text }}/>
          </button>
          {/* Logo / brand */}
          <Link href="/" className="flex items-center block">
            <img src={(theme === 'dark' ? logoDarkUrl || logoUrl : logoUrl) || undefined} alt="Logo" fetchPriority="high" className="h-8 w-auto" />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <CohortTimelineBadge cohort={cohortTimeline}/>
          {!cohortTimeline && (
            <SubscriptionTimelineBadge
              subscription={subscriptionTimeline}
              onRenew={viewingAs ? undefined : () => router.push('/pricing')}
            />
          )}
          {cohortAccessStatus === 'resolved' && showUpgradeButton && (
            <UpgradePlanButton onUpgrade={viewingAs ? undefined : () => router.push('/pricing')}/>
          )}
          <button onClick={toggleTheme}
            className="p-2 rounded-xl transition-all hover:opacity-70"
            style={{ background: C.pill }}>
            {theme === 'dark'
              ? <Sun className="w-4 h-4" style={{ color: C.text }}/>
              : <Moon className="w-4 h-4" style={{ color: C.text }}/>}
          </button>
          {user && !viewingAs && <ProfileMenu user={user} profile={profile} onSignOut={signOut}/>}
        </div>
      </header>

      {/* -- Mobile sidebar overlay -- */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 lg:hidden"
            style={{ background: 'rgba(0,0,0,0.4)' }}
            onClick={() => setSidebarOpen(false)}/>
        )}
      </AnimatePresence>

      <div className="flex h-[calc(100vh-57px)]">
        {/* -- Sidebar -- */}
        <AnimatePresence>
          {(sidebarOpen || true) && (
            <div className="relative flex-shrink-0">
            <motion.aside
              initial={false}
              animate={{ width: navCollapsed ? 72 : 264 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className={`fixed lg:static inset-y-0 left-0 z-40 lg:z-auto lg:h-full flex flex-col overflow-hidden transition-transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
              style={{ background: C.nav, top: 57, borderRight: `1px solid ${C.divider}` }}>
              {/* Plain icons on slim rows: the open page is a grey row with dark text, a hovered one a
                  lighter grey. Collapsed, the rows are icon squares with the name as a tooltip. */}
              <nav className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-3 sidebar-nav" aria-label="Student menu">
                {/* On a phone the top bar has no room for the cohort chip, so it opens the menu. */}
                {cohortTimeline && !navCollapsed && (
                  <div className="mb-4 lg:hidden"><CohortTimelineBadge cohort={cohortTimeline} inMenu /></div>
                )}
                {NAV_GROUPS.map((group, groupIdx) => {
                  const groupItems = group.items
                    .map(id => NAV_ITEMS.find(n => n.id === id)!)
                    .filter(Boolean)
                    .filter(item => isSectionVisibleForStudent(item.id, showExplore, showCohortActivities, hasHandedInWork));
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group.label}>
                      {/* Each group after the first opens with a line, then its heading. */}
                      {groupIdx > 0 && <div className={`my-4 h-px ${navCollapsed ? 'mx-auto w-8' : ''}`} style={{ background: C.divider }} />}
                      {group.label && !navCollapsed && (
                        <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.06em]" style={{ color: C.faint }}>{group.label}</p>
                      )}
                      <div className="flex flex-col gap-1">
                        {groupItems.map(item => {
                          const isActive = item.id === 'courses' ? isMyLearning : item.id === 'events' ? isLiveSessions : activeSection === item.id;
                          return (
                            <button key={item.id} type="button"
                              onClick={() => { goSection(item.id); setSidebarOpen(false); }}
                              title={navCollapsed ? item.label : undefined}
                              aria-current={isActive ? 'page' : undefined}
                              className={`flex h-10 items-center gap-3.5 rounded-xl text-left text-[15px] transition-colors ${navCollapsed ? 'mx-auto w-10 justify-center' : 'w-full px-3'} ${isActive ? 'font-semibold' : 'font-medium'}`}
                              style={{ color: isActive ? C.text : C.muted, background: isActive ? navSelected : 'transparent' }}
                              onMouseEnter={e => { if (!isActive) { const el = e.currentTarget as HTMLElement; el.style.color = C.text; el.style.background = navHover; } }}
                              onMouseLeave={e => { if (!isActive) { const el = e.currentTarget as HTMLElement; el.style.color = C.muted; el.style.background = 'transparent'; } }}>
                              <item.Icon size={20} weight={isActive ? 'fill' : 'duotone'} className="flex-shrink-0" />
                              {!navCollapsed && <span className="truncate">{item.label}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>

              {/* Settings at the foot of the menu. */}
              {!viewingAs && (
                <div className="px-4 py-3" style={{ borderTop: `1px solid ${C.divider}` }}>
                  <Link href="/settings" title={navCollapsed ? 'Settings' : undefined}
                    className={`flex h-10 items-center gap-3.5 rounded-xl text-[15px] font-medium transition-colors ${navCollapsed ? 'mx-auto w-10 justify-center' : 'w-full px-3'}`}
                    style={{ color: C.muted }}
                    onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.color = C.text; el.style.background = navHover; }}
                    onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.color = C.muted; el.style.background = 'transparent'; }}>
                    <GearSix size={20} weight="duotone" className="flex-shrink-0" />
                    {!navCollapsed && 'Settings'}
                  </Link>
                </div>
              )}
            </motion.aside>
            {/* The fold control: a square tab straddling the menu's right edge just above Settings,
                always in reach and taking no row in the menu (desktop only). */}
            <button type="button" onClick={() => setNavCollapsed(o => !o)}
              aria-label={navCollapsed ? 'Expand menu' : 'Collapse menu'} title={navCollapsed ? 'Expand menu' : 'Collapse menu'}
              className="absolute bottom-[72px] z-10 hidden h-11 w-9 place-items-center transition-colors lg:grid"
              style={{ left: 'calc(100% - 18px)', background: C.nav, color: C.text }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = navHover; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = C.nav; }}>
              {navCollapsed ? <ArrowRightToLine className="h-5 w-5" /> : <ArrowLeftToLine className="h-5 w-5" />}
            </button>
            </div>
          )}
        </AnimatePresence>

        {/* -- Main content -- */}
        <main className="flex-1 min-w-0 overflow-y-auto px-5 py-7 md:px-8 lg:px-12">
          {hasBootcampCohort && effectiveId && <NextSessionBanner userId={effectiveId} C={C}/>}
          <motion.div key={activeSection} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            {/* Section header: the menu name and one line. Hidden on overview (its own greeting) and
                my program (its own header). */}
            {activeSection !== 'overview' && activeSection !== 'my_program' && (
              <div className="mb-6">
                {isMyLearning
                  ? <>
                      <h1 className="text-[28px] leading-9 font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>My learning</h1>
                      <p className="mt-1 text-sm" style={{ color: C.muted }}>Everything you are taking: courses, learning paths and virtual experiences.</p>
                    </>
                  : <h1 className="text-[28px] leading-9 font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{isLiveSessions ? 'Live sessions' : activeItem.label}</h1>}
                {SECTION_LINES[isLiveSessions ? 'events' : activeSection] && <p className="mt-1 text-sm" style={{ color: C.muted }}>{SECTION_LINES[isLiveSessions ? 'events' : activeSection]}</p>}
              </div>
            )}

            {/* Outstanding payment pop-up, once per session on any tab: the site's banner image, then
                what has happened in words for the learner's state, and the way back in. */}
            {showOutstandingModal && (() => {
              const close = () => { sessionStorage.setItem('outstandingModalDismissed', '1'); setShowOutstandingModal(false); };
              // The live status (computeAccess above) is a deposit due or an overdue payment here.
              const deposit = enrollmentStatus === 'pending_deposit';
              const copy = deposit
                ? { badge: 'Deposit due', title: 'Pay your deposit', line: 'Your courses open once it is confirmed.' }
                : { badge: 'Payment overdue', title: 'Your courses are paused', line: 'Pay what is due to open them again.' };
              // Each step names the button on My Plan it means, in bold.
              const steps: [string, React.ReactNode][] = [
                ['pay', <>In <b>My Plan</b>, open <b>How to pay</b> and make your payment.</>],
                ['tell', <>Then click <b>I have paid</b> and send the details.</>],
                ['open', <>We reopen your courses once an admin confirms it.</>],
              ];
              return (
                <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ background: 'rgba(4,8,20,0.6)', backdropFilter: 'blur(8px)' }}
                  onClick={e => { if (e.target === e.currentTarget) close(); }}>
                  <motion.div role="dialog" aria-modal="true" aria-label={copy.title}
                    initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                    className="w-full max-w-sm overflow-hidden rounded-2xl"
                    style={{ background: C.card, boxShadow: '0 24px 80px rgba(0,0,0,0.35)' }}>
                    <div className="relative">
                      <img src={emailBannerUrl || logoUrl} alt="" className="w-full object-cover" style={{ height: 140 }}/>
                      <div className="absolute inset-0 flex items-end p-4" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 60%)' }}>
                        <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold" style={{ color: deposit ? '#B45309' : '#D92D20' }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'currentColor' }} />{copy.badge}
                        </span>
                      </div>
                      <button type="button" onClick={close} aria-label="Close"
                        className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/90 transition-opacity hover:opacity-80">
                        <X className="h-4 w-4" style={{ color: '#1C1D1F' }} />
                      </button>
                    </div>
                    <div className="p-6">
                      <h3 className="text-center text-[22px] leading-7 font-bold" style={{ color: C.text }}>{copy.title}</h3>
                      <p className="mt-1 text-center text-sm" style={{ color: C.muted }}>{copy.line}</p>
                      {/* The steps as a timeline: a numbered ring for each, on a dashed line. */}
                        <ol className="mt-5">
                          {steps.map(([key, step], i) => {
                            const last = i === steps.length - 1;
                            return (
                              <li key={key} className="flex gap-3 text-sm" style={{ color: C.text }}>
                                <div className="relative flex w-6 flex-shrink-0 justify-center">
                                  <span className="relative z-10 grid h-6 w-6 place-items-center rounded-full text-xs font-semibold"
                                    style={{ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1.5px ${C.faint}` }}>{i + 1}</span>
                                  {!last && <span className="absolute bottom-0 top-6 border-l-2 border-dashed opacity-50" style={{ borderColor: C.faint }} />}
                                </div>
                                <span className={`pt-0.5 ${last ? '' : 'pb-4'}`}>{step}</span>
                              </li>
                            );
                          })}
                        </ol>
                      <div className="mt-5 flex flex-col gap-2">
                        <button type="button" onClick={() => { close(); goSection('payments'); }} className={`${BUTTON} w-full`} style={{ background: DARK_C.cta, color: '#ffffff' }}>
                          Go to My Plan
                        </button>
                        <button type="button" onClick={close} className={`${BUTTON} w-full`} style={{ color: C.muted }}>Not now</button>
                      </div>
                    </div>
                  </motion.div>
                </div>
              );
            })()}

            {/* Section content */}

            {/* Grace period banner -- payment is overdue but still within grace window (not on My Plan) */}
            {isInGracePeriod && !isOutstanding && activeSection !== 'payments' && (
              <div className="flex items-start gap-3 px-4 py-3 rounded-xl mb-4"
                style={{ background: 'rgba(245,158,11,0.09)', border: '1px solid rgba(245,158,11,0.35)' }}>
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#d97706' }}/>
                <p className="text-sm font-medium flex-1" style={{ color: '#b45309' }}>
                  {'Your payment installment is overdue. You have until '}
                  <span className="font-bold">{graceAccessUntil ?? 'your grace deadline'}</span>
                  {' to make a payment before your access is restricted. Go to '}
                  <button onClick={() => goSection('payments')} className="underline font-bold" style={{ color: '#b45309' }}>
                    My Plan
                  </button>
                  {' to submit a confirmation.'}
                </p>
              </div>
            )}

            {/* Outstanding banner -- on every tab but My Plan, whose hero says the same */}
            {isOutstanding && activeSection !== 'payments' && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl mb-4"
                style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)' }}>
                <AlertTriangle className="w-4 h-4 flex-shrink-0" style={{ color: '#dc2626' }}/>
                <p className="text-sm font-medium flex-1" style={{ color: '#dc2626' }}>
                  {enrollmentStatus === 'expired'
                    ? 'Your post-bootcamp access period has expired. Contact your instructor for assistance.'
                    : 'Payment overdue. Go to '}
                  {enrollmentStatus !== 'expired' && (
                    <button onClick={() => goSection('payments')}
                      className="underline font-bold" style={{ color: '#dc2626' }}>
                      My Plan
                    </button>
                  )}
                  {enrollmentStatus !== 'expired' && ' to submit a payment confirmation.'}
                </p>
              </div>
            )}

            {/* Alumni note -- the bootcamp and its access period are over; on the overview only */}
            {isAlumni && activeSection === 'overview' && (
              <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl mb-4"
                style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
                <GraduationCap className="w-5 h-5 flex-shrink-0" style={{ color: C.text }}/>
                <p className="text-sm flex-1 min-w-[220px]" style={{ color: C.muted }}>
                  <span className="font-semibold" style={{ color: C.text }}>Your bootcamp has ended.</span>
                  {' Your certificates, portfolio and past submissions remain available. To continue learning, choose a plan.'}
                </p>
                {!viewingAs && (
                  <button type="button" onClick={() => goSection('payments')}
                    className="inline-flex h-9 flex-shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-opacity hover:opacity-90"
                    style={{ background: DARK_C.cta, color: '#ffffff' }}>
                    View plans
                  </button>
                )}
              </div>
            )}

            {isMyLearning && user && (
              <div className="mb-6 grid gap-3">
                <LearningSwitch active={activeSection as 'courses' | 'learning_paths' | 'virtual_experiences'} C={C}
                  onPick={id => { setLearningSearch(''); goSection(id); }}/>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex min-w-0 flex-[1_1_240px] items-center gap-2 rounded-xl border border-[var(--search-line)] px-3 py-2 transition-colors focus-within:border-[var(--search-focus)]"
                    style={{ background: C.card, ['--search-line' as string]: C.divider, ['--search-focus' as string]: theme === 'dark' ? 'rgba(255,255,255,0.28)' : '#b6bcc6' }}>
                    {/* Focus shows as the same 1px border turning a darker neutral grey. */}
                    <Search className="h-4 w-4 flex-shrink-0" style={{ color: C.faint }} />
                    <input value={learningSearch} onChange={e => setLearningSearch(e.target.value)} placeholder={activeSection === 'courses' ? 'Search courses' : activeSection === 'learning_paths' ? 'Search learning paths' : 'Search experiences'}
                      aria-label="Search My Learning" className="min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:!outline-none" style={{ color: C.text }} />
                  </label>
                  <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                    {([['all', 'All'], ['progress', 'In progress'], ['not_started', 'Not started'], ['done', 'Completed']] as const).map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={learningStatus === id} onClick={() => setLearningStatus(id)}
                        className="h-8 rounded-full px-3 text-xs font-semibold"
                        style={learningStatus === id ? { background: DARK_C.cta, color: '#ffffff' } : { background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'overview' && user && (
              <OverviewSection user={{ ...user, id: effectiveId, email: effectiveEmail }} name={viewingAs?.name ?? profile?.full_name ?? null} C={C} onNavigate={goSection}/>
            )}
            {activeSection === 'my_program' && user && (
              <MyProgramSection C={C} coursesLocked={isOutstanding}/>
            )}
            {activeSection === 'courses' && user && (
              <CoursesSection userEmail={effectiveEmail} userId={effectiveId} C={C} isOutstandingProp={isOutstanding} searchQuery={learningSearch} statusFilter={learningStatus}/>
            )}
            {activeSection === 'learning_paths' && user && (
              <LearningPathsSection C={C} searchQuery={learningSearch} statusFilter={learningStatus}/>
            )}
            {isLiveSessions && user && (
              // Upcoming and Recordings as two tabs: the selected one blue on a white track.
              <div role="tablist" aria-label="Live sessions" className="mb-6 inline-flex gap-1 rounded-full p-1" style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
                {([['events', 'Upcoming'], ['recordings', 'Recordings']] as const).map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={activeSection === id} onClick={() => goSection(id)}
                    className="h-9 rounded-full px-4 text-sm font-semibold transition-colors"
                    style={activeSection === id ? { background: DARK_C.cta, color: '#ffffff' } : { color: C.muted }}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {activeSection === 'events' && user && (
              <EventsSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'assignments' && user && (
              <AssignmentsSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'calendar' && user && (
              <CalendarSection userId={effectiveId} onNavigate={(s) => goSection(s as SectionId)}/>
            )}
            {activeSection === 'community' && user && (
              <CommunitySection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'announcements' && (
              <AnnouncementsSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'virtual_experiences' && user && (
              <VirtualExperiencesSection userId={effectiveId} userEmail={effectiveEmail} C={C} searchQuery={learningSearch} statusFilter={learningStatus}/>
            )}
            {activeSection === 'certifications' && user && (
              <CertificationsSection userId={effectiveId} userEmail={effectiveEmail} C={C}/>
            )}
            {activeSection === 'explore' && user && (
              <ExploreSection C={C} onNavigate={goSection} />
            )}
            {activeSection === 'data_center' && user && (
              <DataCenterSection C={C} />
            )}
            {activeSection === 'job-board' && user && (
              <OpportunitiesSection C={C} />
            )}
            {activeSection === 'products' && user && (
              <BooksSection C={C} readOnly={!!viewingAs} />
            )}
            {activeSection === 'recordings' && user && (
              <RecordingsSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'schedule' && user && (
              <ScheduleSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'badges' && user && (
              <StudentBadgesSection userId={effectiveId} C={C}/>
            )}
            {activeSection === 'leaderboard' && user && (
              <LeaderboardSection userId={effectiveId} userEmail={effectiveEmail} C={C}/>
            )}
            {activeSection === 'certificates' && user && (
              <CertificatesSection userId={effectiveId} userEmail={effectiveEmail} C={C}/>
            )}
            {activeSection === 'payments' && user && (
              <StudentPaymentsSection userId={effectiveId} C={C} readOnly={!!viewingAs}/>
            )}
          </motion.div>
        </main>
      </div>

      {/* Global live activity ticker */}
      <AnimatePresence>
        {activeTicker && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="fixed bottom-6 left-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl max-w-[260px]"
            style={{ background: C.card, boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: `${C.green}18` }}>
              <Zap className="w-3.5 h-3.5" style={{ color: C.green }} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate" style={{ color: C.text }}>
                {activeTicker.name} just completed
              </p>
              <p className="text-[11px] truncate" style={{ color: C.muted }}>{activeTicker.title}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * The first paint while the student's profile loads: the real top bar and menu (a rail when the
 * menu is collapsed) and the overview's shape, so the page does not jump when it arrives.
 */
function StudentLoading({ C, pageBg, navCollapsed }: { C: ReturnType<typeof useC>; pageBg: string; navCollapsed: boolean }) {
  const bar = { background: C.skeleton };
  const light = { background: C.skeleton, opacity: 0.6 };
  return (
    <div className="min-h-screen animate-pulse motion-reduce:animate-none" style={{ background: pageBg }} aria-busy="true">
      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ background: C.nav, borderColor: C.navBorder }}>
        <div className="h-8 w-24 rounded-lg" style={bar}/>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl" style={bar}/>
          <div className="w-36 h-9 rounded-full" style={bar}/>
        </div>
      </div>
      <div className="flex h-[calc(100vh-57px)]">
        <aside className="hidden lg:flex flex-col flex-shrink-0 px-4 pt-4" aria-hidden="true"
          style={{ width: navCollapsed ? 72 : 264, background: C.nav, borderRight: `1px solid ${C.divider}` }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className={`flex h-10 items-center gap-3.5 ${navCollapsed ? 'justify-center' : 'px-3'} ${i === 5 ? 'mt-6' : ''}`}>
              <div className="w-5 h-5 rounded-md flex-shrink-0" style={bar}/>
              {!navCollapsed && <div className="h-3 rounded" style={{ ...bar, width: 60 + ((i * 29) % 56) }}/>}
            </div>
          ))}
        </aside>
        <main className="flex-1 min-w-0 overflow-hidden px-5 py-7 md:px-8 lg:px-12">
          <div className="h-8 w-56 rounded-lg" style={bar}/>
          <div className="h-3.5 w-80 max-w-full rounded-lg mt-3" style={light}/>
          <div className="rounded-2xl p-5 sm:p-6 mt-6 grid gap-3" style={{ background: C.card }}>
            <div className="h-5 w-2/5 rounded-lg" style={bar}/>
            <div className="h-3.5 w-3/5 rounded-lg" style={light}/>
            <div className="h-10 w-36 rounded-xl mt-2" style={bar}/>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="rounded-2xl p-4 grid gap-2.5" style={{ background: C.card }}>
                <div className="h-7 w-10 rounded-lg" style={bar}/>
                <div className="h-3.5 w-24 rounded-lg" style={light}/>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {[0, 1, 2].map(i => (
              <div key={i} className="rounded-2xl p-3 grid gap-2.5" style={{ background: C.card }}>
                <div className="aspect-video w-full rounded-xl" style={bar}/>
                <div className="h-4 w-3/4 rounded-lg" style={bar}/>
                <div className="h-3 w-1/2 rounded-lg" style={light}/>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
