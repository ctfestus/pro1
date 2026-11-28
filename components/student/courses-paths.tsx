'use client';

// Courses and learning-path journeys shared by the learner dashboard and public detail pages.

import {
  ArrowRight, Briefcase as PhBriefcase, Check as PhCheck, GraduationCap as PhGraduationCap, LockSimple, Medal, MonitorPlay, Path as PathIcon,
  SealCheck, ShieldCheck as PhShieldCheck, Sparkle, Trophy,
} from '@phosphor-icons/react';
import { Fragment, useEffect, useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Award, X, Check, CheckCircle, Play, Layers, AlertCircle, RefreshCw, Hand,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/components/TenantProvider';
import { sanitizeRichText } from '@/lib/sanitize';
import { useToolIcons } from '@/lib/use-tool-icons';
import { computeAccess } from '@/lib/enrollment-access';
import { LIGHT_C } from '@/lib/theme';
import { matchesSearch, toPlainText } from '@/lib/plain-text';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { courseProgressCounts, courseProgressPct } from '@/lib/course-progress';
import { enrollLabel } from '@/lib/unlock-pricing';
import { CORE_ONLY_TRACK } from '@/lib/learning-path-tracks';
import { LearningCard, LearningCardsSkeleton, deadlineTag, matchesStatus, progressStatus, type LearningStatusFilter } from '@/components/student/learning-card';
import { EmptyState, ProgressBar, stripSqlSolutions } from '@/components/student/shared';

// Buttons and selectors in learner UI: the shared control blue in both themes, never the tenant primary.
const CONTROL_BLUE = '#3E93FF';
// Square course thumbnails on the path timeline, cropped around the subject (136px shown, at 2x).
const SQUARE_THUMB = 'f_auto,q_auto,w_288,h_288,c_fill,g_auto';

// --- Course card ---
function courseCover(c: any): string | null {
  return c.config?.coverImage ?? c.form?.config?.coverImage ?? c.form?.cover_image ?? null;
}

function CourseCard({ course, deadline, C, onDetails }: {
  course: any; deadline?: Date | null; C: typeof LIGHT_C; onDetails: () => void;
}) {
  const questions = course.form?.questions ?? course.config?.questions ?? course.form?.config?.questions ?? [];
  const completed = !!course.completed_at;
  const passed = course.passed === true;
  const started = (course.current_question_index ?? 0) > 0;
  // Shared rule: an unclaimed optional LinkedIn slide leaves the denominator.
  const progress = completed ? 100 : courseProgressPct(questions, course.answers ?? {});
  const score = course.score ?? 0;
  const category: string | null = course.form?.category ?? null;
  const toolIcon = useToolIcons();
  const icon = category ? toolIcon(category) : null;
  const lessons = questions.filter((q: any) => q.lesson?.title || q.lesson?.body || q.lesson?.doc).length;
  const showScore = completed && score > 0;
  const partner = course.form?.partner;

  return (
    <LearningCard
      C={C}
      cover={courseCover(course)}
      fallbackLogo={icon}
      category={category}
      tag={deadlineTag(deadline, completed)}
      title={course.form?.title ?? 'Untitled course'}
      byline={partner ? (
        <span className="inline-flex items-center gap-2">
          {partner.logo_url && <img src={partner.logo_url} alt="" className="h-4 w-4 object-contain" />}
          Offered by {partner.name}
        </span>
      ) : null}
      meta={lessons ? `${lessons} lesson${lessons === 1 ? '' : 's'}` : undefined}
      progress={progress}
      done={completed}
      status={completed
        ? (passed ? { label: showScore ? `Passed, ${score}%` : 'Passed', tone: 'good' } : { label: 'Not passed', tone: 'bad' })
        : progressStatus(false, progress)}
      action={{
        label: completed ? (passed ? 'Review' : 'Retake') : started ? 'Resume' : 'Start',
        href: `/${course.slug || course.form?.slug || course.form_id}`,
        quiet: completed && passed,
      }}
      onOpen={onDetails}
    />
  );
}

// --- Course detail right pane ---
function CourseDetailPane({ course, C, onClose }: { course: any; C: typeof LIGHT_C; onClose: () => void }) {
  const config = course.config ?? course.form?.config ?? {};
  const questions: any[] = course.form?.questions ?? config.questions ?? [];
  const lessons = questions.filter((q: any) => q.lesson?.title || q.lesson?.body || q.lesson?.doc);
  const lessonCount = lessons.length;
  // Shared rule for the percentage.
  const detailCounts = courseProgressCounts(questions, course.answers ?? {});
  const currentIdx = course.current_question_index ?? 0;
  const completed = !!course.completed_at;
  const passed = course.passed === true;
  const score = course.score ?? 0;
  const certId: string | null = course.cert_id ?? null;
  const progress = completed ? 100 : courseProgressPct(questions, course.answers ?? {});
  const [imgErr, setImgErr] = useState(false);

  const courseUrl = `/${course.slug || course.form?.slug || course.form_id}`;
  const actionHref = completed && passed && certId ? `/certificate/${certId}` : courseUrl;
  // A passed course without a certificate (revoked, say) is reviewed, as its card says, not retaken.
  const actionLabel = completed ? (passed ? (certId ? 'View certificate' : 'Review') : 'Retake') : currentIdx > 0 ? 'Continue' : 'Start';

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(2px)' }}
        onClick={onClose}
      />
      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        className="fixed right-0 top-0 bottom-0 z-50 flex flex-col"
        style={{ width: 'min(600px, 100vw)', background: C.card, boxShadow: '-4px 0 40px rgba(0,0,0,0.18)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 flex-shrink-0"
          style={{ borderBottom: `1px solid ${C.cardBorder}` }}>
          <span className="text-sm font-semibold" style={{ color: C.text }}>Course Details</span>
          <button onClick={onClose}
            className="p-2 rounded-lg transition-opacity hover:opacity-70"
            style={{ color: C.muted }}>
            <X className="w-4 h-4"/>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {/* Cover image */}
          {config.coverImage && !imgErr && (
            <div style={{ height: 180, overflow: 'hidden', flexShrink: 0 }}>
              <img src={resolveCoverUrl(config.coverImage)} alt={course.form?.title}
                onError={() => setImgErr(true)}
                className="w-full h-full object-cover object-center"/>
            </div>
          )}

          <div className="p-5 space-y-5">
            {/* Title + status badge */}
            <div>
              <h2 className="text-base font-bold leading-snug mb-2" style={{ color: C.text }}>
                {course.form?.title ?? 'Untitled Course'}
              </h2>
              {course.form?.partner && (
                <div className="flex items-center gap-2 mb-2 text-xs" style={{ color: C.faint }}>
                  {course.form.partner.logo_url && (
                    <img src={course.form.partner.logo_url} alt="" className="w-5 h-5 object-contain" />
                  )}
                  <span>Offered by {course.form.partner.name}</span>
                </div>
              )}
              {completed && (
                <span className="inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full"
                  style={{ background: passed ? '#f0fdf4' : '#fef2f2', color: passed ? '#16a34a' : '#dc2626' }}>
                  {passed ? `Passed  Score: ${score}%` : `Not passed  Score: ${score}%`}
                </span>
              )}
              {!completed && currentIdx > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-xs" style={{ color: C.faint }}>
                    <span>{progress}% complete</span>
                    <span>{detailCounts.done} / {detailCounts.total} slides</span>
                  </div>
                  <ProgressBar value={progress} color={C.green}/>
                </div>
              )}
            </div>


            {/* Description */}
            {config.description && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: C.faint }}>About this course</p>
                <div className="rich-preview text-sm leading-relaxed" style={{ color: C.muted }}
                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(config.description) }}/>
              </div>
            )}

            {/* Learning outcomes */}
            {(config.learnOutcomes ?? []).length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: C.faint }}>What you will learn</p>
                <div className="space-y-2">
                  {(config.learnOutcomes as string[]).map((outcome: string, i: number) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5"
                        style={{ background: `${C.green}1a` }}>
                        <CheckCircle className="w-3 h-3" style={{ color: C.green }}/>
                      </div>
                      <span className="text-sm leading-snug" style={{ color: C.text }}>{outcome}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Course outline */}
            {lessonCount > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: C.faint }}>Course outline</p>
                <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.cardBorder}` }}>
                  {lessons.map((q: any, i: number) => (
                    <div key={q.id} className="flex items-center gap-3 px-4 py-3"
                      style={{ borderBottom: i < lessonCount - 1 ? `1px solid ${C.cardBorder}` : 'none' }}>
                      <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: `${C.green}18` }}>
                        <span className="text-[11px] font-bold" style={{ color: C.green }}>{i + 1}</span>
                      </div>
                      <span className="text-sm flex-1 leading-snug" style={{ color: C.text }}>
                        {q.lesson?.title || `Lesson ${i + 1}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-4 flex-shrink-0 space-y-2" style={{ borderTop: `1px solid ${C.cardBorder}` }}>
          {completed && passed && certId && (
            <a href={courseUrl} target="_blank" rel="noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-medium transition-opacity hover:opacity-70"
              style={{ background: C.pill, color: C.muted }}>
              <Play className="w-4 h-4"/> Review course
            </a>
          )}
          <a href={actionHref} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 dashboard-cta"
            style={{ background: completed && passed && certId ? C.green : C.cta, color: C.ctaText }}>
            {completed && passed && certId ? <Award className="w-4 h-4"/> : <Play className="w-4 h-4"/>}
            {actionLabel}
          </a>
        </div>
      </motion.div>
    </>
  );
}

// A request that never reached the server is worth distinguishing from one the server
// refused: the first is usually the learner's connection and retrying often works.
const LOAD_ERROR_NETWORK = "Couldn't load learning paths. Check your connection and try again.";
const LOAD_ERROR_SERVER  = "Couldn't load learning paths right now. Try again.";

// --- Learning Paths section (shown above courses) ---
// How far a learner is on a path, for its card and for the status chips.
function pathState(path: any) {
  const totalItems = (path.item_ids ?? []).length;
  const completedIds: string[] = path.progress?.completed_item_ids ?? [];
  const completedCount = (path.item_ids ?? []).filter((id: string) => completedIds.includes(id)).length;
  const complete = totalItems > 0 && completedCount === totalItems && !path.needs_track;
  return { totalItems, completedCount, complete, pct: totalItems ? (completedCount / totalItems) * 100 : 0 };
}

export function LearningPathsSection({ C, searchQuery = '', statusFilter = 'all', onCount }: { C: typeof LIGHT_C; searchQuery?: string; statusFilter?: LearningStatusFilter; onCount?: (n: number) => void }) {
  const [paths, setPaths]         = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [lockedPath, setLockedPath] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [learnerName, setLearnerName] = useState<string | null>(null);

  // The tab bar's count, once the list is known.
  useEffect(() => { if (!loading && !error) onCount?.(paths.length); }, [loading, error, paths.length, onCount]);

  useEffect(() => {
    const syncSelectedPath = () => setSelectedPathId(new URLSearchParams(window.location.search).get('path'));
    syncSelectedPath();
    window.addEventListener('popstate', syncSelectedPath);
    return () => window.removeEventListener('popstate', syncSelectedPath);
  }, []);

  // A dropped request on a phone must never leave the skeleton up forever, and it must never
  // read as "no paths assigned" -- the empty state below is only for a successful empty list.
  // silent: refresh in place (after a track choice) without swapping the path for the skeleton,
  // which would unmount it and lose the drop-in reveal.
  const load = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!silent) { setLoading(true); setError(''); }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { if (!silent) setError(LOAD_ERROR_SERVER); return; }
      const res = await fetch('/api/learning-paths', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: 'get-student-paths' }),
      });
      if (!res.ok) { if (!silent) setError(LOAD_ERROR_SERVER); return; }
      const { paths: p, student_name } = await res.json();
      setPaths(p ?? []);
      setLearnerName(student_name ?? null);
    } catch {
      // fetch itself rejected: connection dropped, request cancelled, or timed out.
      if (!silent) setError(LOAD_ERROR_NETWORK);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  const reloadInPlace = useCallback(() => load({ silent: true }), [load]);

  // Saves only, and throws with a message the picker shows. The picker reloads (reloadInPlace)
  // once its pause is over, so the path cannot appear under the typing indicator.
  const chooseTrack = useCallback(async (pathId: string, trackId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error(LOAD_ERROR_SERVER);
    const res = await fetch('/api/learning-paths', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ action: 'choose-track', path_id: pathId, track_id: trackId }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.error ?? 'Could not save your track. Please try again.');
    }
  }, []);

  useEffect(() => {
    if (!selectedPathId) { setLockedPath(null); return; }
    let cancelled = false;
    setPreviewLoading(true);
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch(`/api/student/catalogue?ref=${encodeURIComponent(selectedPathId)}&type=learning_path`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const { item } = await res.json();
        if (!cancelled && item?.locked) {
          setLockedPath({
            id: item.id,
            title: item.title,
            description: item.description,
            cover_image: item.coverImage,
            item_ids: (item.pathItems ?? []).map((pathItem: any) => pathItem.id),
            unlock: item.unlock,
            items: (item.pathItems ?? []).map((pathItem: any) => ({
              id: pathItem.id,
              title: pathItem.title,
              slug: pathItem.slug,
              cover_image: pathItem.coverImage,
              content_type: pathItem.type,
            })),
            locked: true,
            specializations: item.specializations ?? [],
            specializationOptional: item.specializationOptional === true,
          });
        }
      } catch {
        if (!cancelled) setLockedPath(null);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedPathId]);

  if (loading) return selectedPathId ? <PathPageSkeleton C={C}/> : <LearningCardsSkeleton C={C}/>;

  const selectedPath = paths.find((path: any) => path.id === selectedPathId)
    ?? (lockedPath?.id === selectedPathId ? lockedPath : null);

  if (selectedPath?.locked && (selectedPath.specializations ?? []).length > 0) return (
    <div className="space-y-4">
      <PathRow path={pathCoreOnly(selectedPath)} C={C} hideCredential/>
      <section className="rounded-[22px] p-5 sm:p-7" style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
        <PathSpecializations path={selectedPath} C={C} textColor={C.text} mutedColor={C.muted} tabIdle={C.pill}/>
      </section>
    </div>
  );

  if (selectedPath) return (
    <div>
      <PathRow path={selectedPath} C={C} learnerName={learnerName}
        onChooseTrack={trackId => chooseTrack(selectedPath.id, trackId)} onTrackSaved={reloadInPlace}/>
    </div>
  );

  if (previewLoading && selectedPathId) return <PathPageSkeleton C={C}/>;

  if (error) return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: C.pill }}>
        <AlertCircle className="w-7 h-7" style={{ color: C.faint }}/>
      </div>
      <p className="font-semibold text-base mb-1" style={{ color: C.text }}>{error}</p>
      <button onClick={() => load()} className="mt-5 px-4 py-2 rounded-xl text-sm font-semibold" style={{ background: C.cta, color: C.ctaText }}>Retry</button>
    </div>
  );

  if (!paths.length) return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: C.pill }}>
        <Layers className="w-7 h-7" style={{ color: C.faint }}/>
      </div>
      <p className="font-semibold text-base mb-1" style={{ color: C.text }}>No learning paths yet</p>
      <p className="text-sm max-w-xs" style={{ color: C.muted }}>Your instructor hasn&apos;t assigned any learning paths to your cohort yet.</p>
    </div>
  );

  const shownPaths = paths.filter((p: any) => {
    const st = pathState(p);
    return matchesSearch(searchQuery, p.title, p.description) && matchesStatus(statusFilter, st.complete, st.pct);
  });
  const openPath = (pathId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('path', pathId);
    window.history.pushState({}, '', url);
    setSelectedPathId(pathId);
  };
  return (
    shownPaths.length
      ? <LearningPathGrid paths={shownPaths} C={C} onOpen={openPath}/>
      : <p className="py-6 text-center text-sm" style={{ color: C.muted }}>{searchQuery.trim() ? `No learning paths match "${searchQuery.trim()}".` : 'No learning paths here.'}</p>
  );
}

// The loading frame of an opened path, in the page's own shape: the header card with its cover,
// title, button and progress, then the step rows with their square thumbnails.
function PathPageSkeleton({ C }: { C: typeof LIGHT_C }) {
  const bone = (cls: string) => <div className={`animate-pulse ${cls.includes('rounded') ? '' : 'rounded-lg'} ${cls}`} style={{ background: C.skeleton }}/>;
  return (
    <div aria-busy="true" aria-label="Loading learning path">
      <div className="rounded-[22px]" style={{ background: C.card }}>
        <div className="grid gap-5 p-5 sm:grid-cols-[300px_minmax(0,1fr)] sm:items-center sm:gap-7 sm:p-[26px]">
          {bone('aspect-video rounded-2xl')}
          <div className="space-y-3">
            {bone('h-7 w-32 rounded-full')}{bone('h-8 w-3/4')}{bone('h-4 w-full max-w-[520px]')}{bone('h-4 w-2/3 max-w-[420px]')}{bone('mt-2 h-10 w-44 rounded-xl')}
          </div>
        </div>
        <div className="flex items-center gap-2.5 border-t px-5 pb-6 pt-5 sm:px-[26px]" style={{ borderColor: C.divider }}>
          {bone('h-2 flex-1 rounded-full')}{bone('h-[46px] w-[46px] rounded-[14px]')}
        </div>
      </div>
      <div className="mt-6 grid gap-3.5">
        {[0, 1, 2].map(i => (
          <div key={i} className="grid grid-cols-[30px_minmax(0,1fr)] gap-3 sm:grid-cols-[34px_minmax(0,1fr)] sm:gap-3.5">
            <div className="flex justify-center pt-3.5">{bone('h-[30px] w-[30px] rounded-full')}</div>
            <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-3.5 rounded-[18px] p-3.5 sm:grid-cols-[136px_minmax(0,1fr)] sm:gap-x-6 sm:p-4" style={{ background: C.card }}>
              {bone('aspect-square rounded-[14px]')}
              <div className="space-y-2.5">{bone('h-4 w-24')}{bone('h-5 w-2/3')}{bone('hidden h-4 w-full sm:block')}{bone('hidden h-4 w-1/2 sm:block')}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LearningPathGrid({ paths, C, onOpen }: { paths: any[]; C: typeof LIGHT_C; onOpen: (id: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 sm:gap-6">
      {paths.map((path: any) => {
        const { totalItems, completedCount, complete, pct } = pathState(path);
        const hasItemProgress = (path.items ?? []).some((item: any) => typeof item.in_progress_pct === 'number' && item.in_progress_pct > 0);
        const started = !complete && (completedCount > 0 || hasItemProgress);
        const open = () => onOpen(path.id);
        return (
          <LearningCard
            key={path.id}
            C={C}
            cover={path.cover_image}
            fallbackIcon={Layers}
            title={path.title}
            meta={`${completedCount} of ${totalItems} completed`}
            progress={pct}
            done={complete}
            status={path.needs_track ? { label: 'Choose your track', tone: 'warn' } : progressStatus(complete, pct)}
            action={{
              label: path.locked ? enrollLabel(path.unlock) : complete ? 'Review path' : path.needs_track ? 'Choose track' : started ? 'Continue path' : 'Start path',
              onClick: open,
              quiet: complete,
            }}
            onOpen={open}
          />
        );
      })}
    </div>
  );
}

// Track choice on a path with tracks: a welcome, the question, and the tracks as options. Until a
// track is picked the path's content stays hidden (PathRow). Once one is picked, a short "building
// your path" step runs while it saves, then the timeline drops in item by item. After that it is a
// one-line summary with a Change control, until the path is finished and the track is fixed.
const BUILD_STEP_MS = 650;

function TrackPicker({ path, C, onChoose, onSaved, finished, learnerName, onRevealed, onBuilding }: {
  path: any; C: typeof LIGHT_C; onChoose: (trackId: string) => Promise<void>; onSaved: () => Promise<void>;
  finished: boolean; learnerName: string | null; onRevealed: () => void;
  /** True while a pick is being saved, so the path hides its old content until the new one drops in. */
  onBuilding: (building: boolean) => void;
}) {
  const { appName } = useTenant();
  const reduceMotion = useReducedMotion();
  // "Core only" is offered when the instructor made specializing optional, and kept for a learner
  // who already chose it if that was turned off later.
  const coreOnlyOffered = path.tracks_optional === true || path.track_id === CORE_ONLY_TRACK;
  const tracks: { id: string; name: string; description: string | null; item_count?: number }[] = [
    ...(path.tracks ?? []),
    ...(coreOnlyOffered ? [{ id: CORE_ONLY_TRACK, name: 'Core only', description: 'No specialization. Take just the core courses.' }] : []),
  ];
  const current = tracks.find(t => t.id === path.track_id) ?? null;
  const [open, setOpen] = useState(!current);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  // A change from an existing track waits for the learner to confirm it.
  const [confirming, setConfirming] = useState<{ id: string; name: string } | null>(null);
  const firstName = (learnerName ?? '').trim().split(/\s+/)[0] ?? '';
  const ease = [0.16, 1, 0.3, 1] as const;

  const stepsFor = (track: { id: string; name: string } | null) => !track ? [] : [
    'Saving your choice',
    'Gathering your core courses',
    ...(track.id === CORE_ONLY_TRACK ? [] : [`Adding your ${track.name} courses`]),
  ];
  const steps = stepsFor(picked);

  // Walks the building steps while the choice saves. It stops on the last step, which stays up
  // until the save and reload are done.
  useEffect(() => {
    if (!picked) return;
    setStep(0);
    const last = stepsFor(picked).length - 1;
    const timer = setInterval(() => setStep(s => Math.min(s + 1, last)), BUILD_STEP_MS);
    return () => clearInterval(timer);
  }, [picked]);

  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setConfirming(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirming]);

  const ask = (track: { id: string; name: string }) => {
    if (track.id === current?.id) { setOpen(false); return; }
    if (current) { setConfirming(track); setError(''); return; }
    choose(track);
  };

  const choose = async (track: { id: string; name: string }) => {
    setConfirming(null);
    setPicked(track);
    onBuilding(true);
    setError('');
    try {
      // Save during the building steps, so the learner sees the path being put together. The path
      // is only reloaded once both are done, and the reveal is armed first, so the content mounts
      // with its drop-in.
      await Promise.all([onChoose(track.id), new Promise(r => setTimeout(r, reduceMotion ? 300 : BUILD_STEP_MS * stepsFor(track).length))]);
      onRevealed();
      await onSaved();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your track. Please try again.');
    } finally {
      setPicked(null);
      onBuilding(false);
    }
  };

  if (!open && current) return (
    <div className="mt-5 flex flex-wrap items-center gap-2 text-sm" style={{ color: C.muted }}>
      <span>Your specialization:</span>
      <span className="inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold"
        style={{ color: C.text, border: `2px solid ${C.muted}` }}>
        {current.name}
      </span>
      {!finished && (
        <button onClick={() => setOpen(true)} className="text-xs font-semibold underline-offset-2 hover:underline" style={{ color: C.cta }}>Change</button>
      )}
    </div>
  );

  return (
    <div className="mt-6 max-w-3xl">
      {!current && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }}>
          <p className="flex items-center gap-2 text-[22px] leading-7 font-bold" style={{ color: C.text }}>
            {firstName ? `Welcome, ${firstName}!` : 'Welcome!'}
            <motion.span aria-hidden="true" className="inline-flex origin-bottom-right"
              animate={{ rotate: [0, 18, -8, 18, 0] }} transition={{ duration: 1.2, delay: 0.4 }}>
              <Hand className="h-5 w-5" style={{ color: '#d4a017' }}/>
            </motion.span>
          </p>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
            {appName
              ? `So glad to have you here. The entire ${appName} team is excited to kick this off with you.`
              : 'So glad to have you here. We are excited to kick this off with you.'}
          </p>
        </motion.div>
      )}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: current ? 0 : 0.35, ease }}
        className={current ? '' : 'mt-5'}>
        {/* The introduction is for the first pick only. A learner changing track has read it, so
            they get only the heading and their options. */}
        {current ? (
          <p className="text-base font-bold" style={{ color: C.text }}>Change your specialization</p>
        ) : (
          <>
            <p className="text-base font-bold" style={{ color: C.text }}>Before we dive into the learning path, where will you specialize?</p>
            <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
              You&apos;ll build essential skills through the core courses, then take your expertise further with specialized learning tailored to your chosen path.
            </p>
          </>
        )}
      </motion.div>

      <AnimatePresence mode="wait">
        {picked ? (
          <motion.div key="building" role="status" aria-live="polite"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }}
            className="mt-4 rounded-xl p-4 sm:p-5" style={{ background: C.pill }}>
            <div className="flex items-center gap-3">
              <motion.span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full" style={{ background: C.cta, color: C.ctaText }}
                initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
                <Check className="h-4 w-4" strokeWidth={3}/>
              </motion.span>
              <div className="min-w-0">
                <p className="text-xs" style={{ color: C.faint }}>You chose</p>
                <p className="text-sm font-bold" style={{ color: C.text }}>{picked.name}</p>
              </div>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full" style={{ background: C.card }}>
              <motion.div className="h-full rounded-full" style={{ background: '#22c55e' }}
                initial={{ width: '4%' }} animate={{ width: `${((step + 1) / steps.length) * 100}%` }}
                transition={{ duration: BUILD_STEP_MS / 1000, ease: 'easeOut' }}/>
            </div>
            <ul className="mt-3 space-y-2">
              {steps.map((label, i) => {
                const done = i < step;
                const active = i === step;
                return (
                  <motion.li key={label} className="flex items-center gap-2 text-sm"
                    initial={{ opacity: 0, x: -6 }} animate={{ opacity: i <= step ? 1 : 0.4, x: 0 }}
                    transition={{ duration: 0.3, delay: i * 0.05, ease }}
                    style={{ color: done || active ? C.text : C.faint }}>
                    <span className="grid h-4 w-4 flex-shrink-0 place-items-center">
                      {done ? (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                          <CheckCircle className="h-4 w-4" style={{ color: '#16a34a' }}/>
                        </motion.span>
                      ) : active ? (
                        <motion.span className="h-3.5 w-3.5 rounded-full" style={{ border: '2px solid #22c55e', borderTopColor: 'transparent' }}
                          animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}/>
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: C.faint }}/>
                      )}
                    </span>
                    {label}
                  </motion.li>
                );
              })}
            </ul>
          </motion.div>
        ) : (
          <motion.div key="options" className="mt-4 grid gap-3 sm:grid-cols-2" exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            {tracks.map((track, i) => {
              const selected = track.id === current?.id;
              return (
                <motion.button key={track.id} onClick={() => ask(track)}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: (current ? 0.1 : 0.6) + i * 0.1, ease }}
                  whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}
                  className="text-left rounded-xl p-4"
                  // A filled card rather than an outline: on the dark theme C.card is the section's own
                  // background and the border token is near invisible, so the options vanished.
                  style={{ background: C.pill, boxShadow: selected ? `inset 0 0 0 2px ${C.cta}` : 'none' }}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold" style={{ color: C.text }}>{track.name}</span>
                    {selected && <Check className="w-4 h-4 flex-shrink-0" style={{ color: C.cta }}/>}
                  </span>
                  {track.description && <span className="block text-xs mt-1" style={{ color: C.muted }}>{track.description}</span>}
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-3 text-xs" style={{ color: '#ef4444' }}>{error}</p>}
      {current && !picked && (
        <button onClick={() => setOpen(false)} className="mt-3 text-xs font-semibold" style={{ color: C.muted }}>Keep {current.name}</button>
      )}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {confirming && current && (
            <motion.div key="switch-confirm" className="fixed inset-0 z-[60] flex items-center justify-center p-4"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
              style={{ background: 'rgba(0,0,0,0.45)' }}
              onClick={() => setConfirming(null)}>
              <motion.div role="alertdialog" aria-modal="true" aria-labelledby="switch-track-title"
                initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.25, ease }}
                className="relative w-full max-w-md rounded-2xl p-5 sm:p-6"
                style={{ background: C.card, boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}
                onClick={e => e.stopPropagation()}>
                <button onClick={() => setConfirming(null)} aria-label="Close"
                  className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full transition-opacity hover:opacity-70" style={{ color: C.muted }}>
                  <X className="h-4 w-4"/>
                </button>
                <p id="switch-track-title" className="pr-8 text-base font-bold" style={{ color: C.text }}>Switch to {confirming.name}?</p>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: C.muted }}>
                  {current.id === CORE_ONLY_TRACK
                    ? `${confirming.name} courses will be added to your path.`
                    : confirming.id === CORE_ONLY_TRACK
                      ? `Your ${current.name} courses will be removed from your path.`
                      : `Your ${current.name} courses will be replaced with ${confirming.name} courses.`} Anything you have already completed is saved.
                </p>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  <button onClick={() => setConfirming(null)} className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: C.pill, color: C.text }}>
                    Cancel
                  </button>
                  <button autoFocus onClick={() => choose(confirming)} className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: C.cta, color: C.ctaText }}>
                    Switch to {confirming.name}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

// A path with tracks, as shown before anyone has picked one (the public overview, the locked
// preview): the core everyone takes, then the specializations to choose from. Shared so the two
// views cannot drift apart. `specializations` comes from pathOverviewFields.
type PathSpecializationView = { name: string; description: string | null; itemIds: string[] };

function pathWithItems(path: any, ids: string[]) {
  const keep = new Set(ids);
  const items = (path.items ?? []).filter((item: any) => keep.has(item.id));
  return { ...path, items, item_ids: items.map((item: any) => item.id) };
}

/** The core part of a path with specializations; the path itself when it has none. */
export function pathCoreOnly(path: any) {
  const specs: PathSpecializationView[] = path.specializations ?? [];
  if (!specs.length) return path;
  const inSpecialization = new Set(specs.flatMap(s => s.itemIds));
  return pathWithItems(path, (path.item_ids ?? []).filter((id: string) => !inSpecialization.has(id)));
}

/** "Then choose your specialization": one tab per specialization, showing what it adds. */
export function PathSpecializations({ path, C, textColor, mutedColor, tabIdle }: {
  path: any; C: typeof LIGHT_C; textColor: string; mutedColor: string; tabIdle: string;
}) {
  const specs: PathSpecializationView[] = path.specializations ?? [];
  const [idx, setIdx] = useState(0);
  const active = specs[Math.min(idx, specs.length - 1)];
  if (!active) return null;
  return (
    <div className="mt-9">
      <div className="mb-5 px-1">
        <h2 className="text-[22px] leading-7 font-bold" style={{ color: textColor }}>
          {path.specializationOptional ? 'Then choose a specialization, if you want one' : 'Then choose your specialization'}
        </h2>
        <p className="mt-2 text-base leading-relaxed" style={{ color: mutedColor }}>
          {path.specializationOptional
            ? 'Take your expertise further with learning tailored to your field, or choose Core only and complete the path with the core.'
            : 'Take your expertise further with learning tailored to your field. You pick one when you start the path.'}
        </p>
      </div>
      <div role="tablist" aria-label="Specializations" className="mb-5 flex flex-wrap gap-2 px-1">
        {specs.map((spec, i) => {
          const selected = spec === active;
          return (
            <button key={i} role="tab" aria-selected={selected} onClick={() => setIdx(i)}
              className="rounded-full px-4 py-2 text-sm font-bold transition-opacity hover:opacity-90"
              style={{ background: selected ? C.cta : tabIdle, color: selected ? C.ctaText : textColor }}>
              {spec.name}
            </button>
          );
        })}
      </div>
      {active.description && (
        <p className="mb-4 px-1 text-sm" style={{ color: mutedColor }}>{active.description}</p>
      )}
      <PathRow key={Math.min(idx, specs.length - 1)} path={pathWithItems(path, active.itemIds)} C={C} publicPreview hideHeader />
    </div>
  );
}

// One learning path rendered as an ordered, open-access course timeline.
export function PathRow({ path, C, publicPreview = false, hideHeader = false, onChooseTrack, onTrackSaved, learnerName = null, hideCredential = false }: {
  path: any; C: typeof LIGHT_C; publicPreview?: boolean; hideHeader?: boolean;
  /** A partial segment (the core of a path with specializations): the credential comes once, after the last segment. */
  hideCredential?: boolean;
  /** Learner view of a path with tracks: save the learner's track choice. */
  onChooseTrack?: (trackId: string) => Promise<void>;
  /** Reload the learner's paths after a track choice is saved. */
  onTrackSaved?: () => Promise<void>;
  learnerName?: string | null;
}) {
  // Set once the learner answers the track question, so their path drops in item by item.
  const [revealing, setRevealing] = useState(false);
  // The "Your path is ready" moment: shown after each pick, then gone after a few seconds.
  const [celebrate, setCelebrate] = useState(false);
  // A pick (first or a change) is being saved: the old content is hidden, so the new path drops in
  // fresh instead of appearing under the previous one.
  const [building, setBuilding] = useState(false);
  useEffect(() => {
    if (!celebrate) return;
    const timer = setTimeout(() => setCelebrate(false), 6000);
    return () => clearTimeout(timer);
  }, [celebrate]);
  const reduceMotion = useReducedMotion();
  const toolIcon = useToolIcons();
  const totalItems    = (path.item_ids ?? []).length;
  const completedIds: string[] = path.progress?.completed_item_ids ?? [];
  const completedCount = (path.item_ids ?? []).filter((id: string) => completedIds.includes(id)).length;
  // A path with tracks is not finished until the learner has picked one (the server sends the
  // core only until then).
  const allDone        = completedCount === totalItems && totalItems > 0 && !path.needs_track;
  const pathCertId     = path.progress?.cert_id ?? null;
  // A learner on a track sees the core first, then their specialization, as two sections (the
  // server sends both as one list, with track_item_ids naming the track's own).
  const trackItemSet   = new Set<string>(path.track_item_ids ?? []);
  const rawItems: any[] = path.items ?? [];
  const grouped        = !publicPreview && !path.locked && rawItems.some((item: any) => trackItemSet.has(item.id));
  const items: any[]   = grouped
    ? [...rawItems.filter((item: any) => !trackItemSet.has(item.id)), ...rawItems.filter((item: any) => trackItemSet.has(item.id))]
    : rawItems;
  const coreCount      = grouped ? items.filter((item: any) => !trackItemSet.has(item.id)).length : -1;
  const trackName: string = (path.tracks ?? []).find((t: any) => t.id === path.track_id)?.name ?? 'Specialization';
  const progressPct    = totalItems > 0 ? Math.round((completedCount / totalItems) * 100) : 0;
  const currentIndex   = path.locked || publicPreview ? -1 : items.findIndex((item: any) => !completedIds.includes(item.id));
  const learnerCount: number = path.learner_count ?? 0;
  const isLight = C.page === LIGHT_C.page;
  // Until a track is chosen no path content is shown, not even the current step: the question
  // comes first.
  const awaitingTrack = !publicPreview && !path.locked && !!onChooseTrack && path.needs_track === true;
  const isVEItem = (item: any) => item.content_type === 'virtual_experience' || item.content_type === 'guided_project' || item.config?.isVirtualExperience || item.config?.isGuidedProject;
  // Direct link for every type: a path item may not be listed in its own section until it has
  // been attempted, so the card must be the way in (VEs resolve at /{slug} too).
  const itemHref = (item: any) => `/${item.slug || item.id}`;

  if (!publicPreview) {
    const ink = {
      green: isLight ? '#16a34a' : '#22c55e', greenText: isLight ? '#15803d' : '#4ade80', bar: '#22c55e',
      track: isLight ? '#e6ebf1' : C.pill, dash: isLight ? '#c9d2de' : 'rgba(148,163,184,0.34)',
      gold: isLight ? '#b08020' : '#d9b45a', goldTile: isLight ? '#fff4d8' : 'rgba(212,175,55,0.14)', goldSoft: isLight ? '#fffaee' : 'rgba(212,175,55,0.07)',
      hair: isLight ? 'rgba(17,17,17,0.07)' : 'rgba(255,255,255,0.07)',
    };
    const current = currentIndex >= 0 ? items[currentIndex] : null;
    const currentPct = current && typeof current.in_progress_pct === 'number' ? current.in_progress_pct : 0;
    const started = completedCount > 0 || currentPct > 0;
    const showPath = !awaitingTrack && !building;
    const pill = (label: React.ReactNode, tone: 'ok' | 'next' | 'later' | 'gold') => (
      <span className="inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] font-bold"
        style={tone === 'ok' ? { color: ink.greenText, background: C.card, boxShadow: `inset 0 0 0 1px ${isLight ? 'rgba(34,197,94,0.45)' : 'rgba(34,197,94,0.4)'}` }
          : tone === 'gold' ? { color: ink.gold, background: ink.goldTile }
          : { color: tone === 'next' ? C.text : C.faint, background: C.pill }}>
        {label}
      </span>
    );
    const goButton = (label: string, href: string, Icon?: any) => (
      <a href={href} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
        className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90"
        style={{ background: CONTROL_BLUE, color: '#ffffff' }}>
        {Icon && <Icon weight="duotone" className="h-[18px] w-[18px]"/>}{label}{!Icon && <ArrowRight weight="bold" className="h-3.5 w-3.5"/>}
      </a>
    );
    const progressLine = (pct: number, button: React.ReactNode) => (
      <div className="col-span-2 flex items-center gap-4 border-t pt-3.5 sm:col-span-1 sm:col-start-2 sm:gap-6" style={{ borderColor: ink.hair }}>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex justify-between text-[12.5px]" style={{ color: C.faint }}>
            <span>Your progress</span><b style={{ color: C.text }}>{pct}%</b>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full" style={{ background: ink.track }}>
            <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} style={{ background: ink.bar }}/>
          </div>
        </div>
        {button}
      </div>
    );

    // One row of the path: thumbnail | type and status, title, description. The current course adds
    // a line with its progress and its button.
    const stepRow = (item: any, idx: number) => {
      const done = completedIds.includes(item.id);
      const isCurrent = idx === currentIndex;
      const isNext = !done && !isCurrent && currentIndex >= 0 && idx === currentIndex + 1;
      const isVE = isVEItem(item);
      const isCert = item.content_type === 'certification';
      const TypeIcon = isCert ? PhShieldCheck : isVE ? PhBriefcase : MonitorPlay;
      const startedPct = !done && !isCurrent && typeof item.in_progress_pct === 'number' && item.in_progress_pct > 0 ? item.in_progress_pct : null;
      const status = path.locked ? null
        : done ? pill(<><SealCheck weight="fill" className="h-[15px] w-[15px]"/>Completed</>, 'ok')
        : isCurrent ? null
        : startedPct !== null ? pill(`${startedPct}% done`, 'next')
        : isNext ? pill('Up next', 'next') : pill('Not started', 'later');
      const order = idx + (grouped ? (idx >= coreCount ? 2 : 1) : 0);
      const dropDelay = 0.45 + order * 0.2;
      const description = (item.description ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      return (
        <motion.div key={item.id} className="relative grid grid-cols-[30px_minmax(0,1fr)] gap-3 sm:grid-cols-[34px_minmax(0,1fr)] sm:gap-3.5"
          initial={revealing && !reduceMotion ? { opacity: 0, y: -36, scale: 0.92, rotate: idx % 2 ? 1.5 : -1.5 } : false}
          animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
          transition={revealing ? { type: 'spring', stiffness: 260, damping: 17, mass: 0.9, delay: dropDelay } : { duration: 0 }}>
          <div className="relative flex justify-center">
            <span aria-hidden="true" className="absolute left-1/2 top-[46px] -bottom-3.5 -translate-x-px" style={{ borderLeft: `2px dashed ${done ? 'rgba(34,197,94,0.7)' : ink.dash}` }}/>
            {done ? (
              <span className="relative z-10 mt-3.5 grid h-[30px] w-[30px] place-items-center rounded-full" style={{ background: ink.green, color: '#ffffff' }}>
                <PhCheck weight="bold" className="h-[15px] w-[15px]"/>
              </span>
            ) : (
              <span className="relative z-10 mt-3.5 grid h-[30px] w-[30px] place-items-center rounded-full text-[13px] font-extrabold"
                style={isCurrent ? { background: C.card, color: ink.green, boxShadow: `inset 0 0 0 2.5px ${ink.bar}` } : { background: C.card, color: C.faint, boxShadow: `inset 0 0 0 2px ${ink.dash}` }}>
                {isCurrent && !reduceMotion && (
                  <motion.span aria-hidden="true" className="absolute -inset-1.5 rounded-full" style={{ border: `2px solid ${ink.bar}` }}
                    initial={{ scale: 0.85, opacity: 0.5 }} animate={{ scale: 1.25, opacity: 0 }} transition={{ duration: 2, repeat: Infinity }}/>
                )}
                {idx + 1}
              </span>
            )}
          </div>
          <a href={path.locked ? undefined : itemHref(item)} target={path.locked ? undefined : '_blank'} rel={path.locked ? undefined : 'noreferrer'} aria-disabled={path.locked || undefined}
            className="grid min-w-0 grid-cols-[84px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 rounded-[18px] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:grid-cols-[136px_minmax(0,1fr)] sm:items-center sm:gap-x-6 sm:gap-y-4 sm:py-4 sm:pl-4 sm:pr-[22px]"
            style={{ background: C.card, cursor: path.locked ? 'default' : 'pointer', boxShadow: isCurrent ? `inset 0 0 0 2px ${isLight ? 'rgba(34,197,94,0.45)' : 'rgba(34,197,94,0.4)'}` : undefined }}>
            <div className="relative aspect-square self-start overflow-hidden rounded-[14px] sm:row-span-2" style={{ background: C.pill }}>
              {item.cover_image
                ? <img src={resolveCoverUrl(item.cover_image, SQUARE_THUMB)} alt="" loading="lazy" className="h-full w-full object-cover"/>
                : <div className="grid h-full w-full place-items-center"><TypeIcon weight="duotone" className="h-8 w-8" style={{ color: C.faint }}/></div>}
            </div>
            <div className="min-w-0">
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-1.5 sm:gap-3">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: C.faint }}>
                  <TypeIcon weight="duotone" className="h-4 w-4" style={{ color: C.muted }}/>
                  {isCert ? 'Certification' : isVE ? 'Virtual experience' : 'Course'}
                </span>
                {status}
              </div>
              <h4 className="mt-1 text-[17px] font-bold leading-snug" style={{ color: C.text }}>{item.title}</h4>
              {/* Phones show the title alone: the description made each card twice as tall. */}
              {description && <div className="mt-1.5 hidden sm:block"><p className="line-clamp-2 text-sm leading-relaxed" style={{ color: C.muted }}>{description}</p></div>}
            </div>
            {isCurrent && progressLine(currentPct, (
              <span className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold sm:min-w-[148px]" style={{ background: CONTROL_BLUE, color: '#ffffff' }}>
                {currentPct > 0 ? 'Continue' : 'Start'} <ArrowRight weight="bold" className="h-3.5 w-3.5"/>
              </span>
            ))}
          </a>
        </motion.div>
      );
    };

    const sectionHeading = (idx: number) => (
      <motion.div key={`heading-${idx}`} className="relative grid grid-cols-[30px_minmax(0,1fr)] gap-3 sm:grid-cols-[34px_minmax(0,1fr)] sm:gap-3.5"
        initial={revealing && !reduceMotion ? { opacity: 0, x: -12 } : false} animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4, delay: revealing ? 0.25 + (idx + (idx >= coreCount ? 2 : 1)) * 0.2 : 0, ease: [0.16, 1, 0.3, 1] }}>
        <div className="relative flex justify-center">
          {idx > 0 && <span aria-hidden="true" className="absolute -top-3.5 -bottom-3.5 left-1/2 -translate-x-px" style={{ borderLeft: `2px dashed ${ink.dash}` }}/>}
        </div>
        <div className="min-w-0 px-1 pt-2">
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: idx === 0 ? C.faint : ink.greenText }}>
            {idx === 0 ? 'Core courses' : 'Your specialization'}
          </p>
          <p className="mt-0.5 text-base font-bold" style={{ color: C.text }}>{idx === 0 ? 'Essential skills for everyone on this path' : trackName}</p>
        </div>
      </motion.div>
    );

    return (
      <div>
        <section className="overflow-hidden rounded-[22px]" style={{ background: C.card }}>
          {!hideHeader && (
            <div className={`grid gap-5 p-5 sm:gap-7 sm:p-[26px] ${path.cover_image ? 'sm:grid-cols-[300px_minmax(0,1fr)] sm:items-center' : ''}`}>
              {path.cover_image && (
                <div className="relative aspect-video overflow-hidden rounded-2xl" style={{ background: C.pill }}>
                  <img src={resolveCoverUrl(path.cover_image)} alt="" className="h-full w-full object-cover"/>
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full py-1.5 pl-2.5 pr-3 text-[12.5px] font-semibold" style={{ background: C.pill, color: C.muted }}>
                  <PathIcon weight="duotone" className="h-4 w-4"/> Learning path
                </span>
                <h2 className="mt-3 text-[28px] font-bold leading-tight tracking-[-0.015em]" style={{ color: C.text, textWrap: 'balance' }}>{path.title}</h2>
                {toPlainText(path.description) && <p className="mt-2.5 max-w-[62ch] text-[15px] leading-relaxed" style={{ color: C.muted }}>{toPlainText(path.description)}</p>}
                <div className="empty:hidden mt-4 flex flex-wrap items-center gap-x-[18px] gap-y-2 text-[13px]" style={{ color: C.faint }}>
                  {learnerCount > 0 && (
                    <span className="inline-flex items-center gap-1.5"><PhGraduationCap weight="duotone" className="h-4 w-4"/>{learnerCount} {learnerCount === 1 ? 'learner' : 'learners'}</span>
                  )}
                  {showPath && !path.locked && current && (
                    <motion.span key={current.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-1">
                      <motion.span aria-hidden="true" className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: ink.bar }}
                        animate={reduceMotion ? undefined : { scale: [0.85, 1.15, 0.85], opacity: [0.65, 1, 0.65] }} transition={{ duration: 1.8, repeat: Infinity }}/>
                      {started ? 'Currently learning:' : 'Starts with:'}
                      <strong className="truncate font-semibold" style={{ color: C.muted }}>{current.title}</strong>
                    </motion.span>
                  )}
                  {allDone && <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: ink.greenText }}><SealCheck weight="fill" className="h-4 w-4"/>Completed</span>}
                </div>
                <div className="empty:hidden mt-5 flex flex-wrap gap-2.5">
                  {path.locked ? (
                    // To the pricing page, where the lengths and their prices sit together, rather
                    // than quoting a figure beside one path as though that were its price.
                    <Link href="/pricing" className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold" style={{ background: CONTROL_BLUE, color: '#ffffff' }}>
                      <LockSimple weight="duotone" className="h-4 w-4"/> {enrollLabel(path.unlock)}
                    </Link>
                  ) : allDone ? (<>
                    {pathCertId && goButton('View certificate', `/certificate/${pathCertId}`, Medal)}
                    <a href="#path-steps" className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-bold" style={{ background: C.pill, color: C.text }}>Review path</a>
                  </>) : showPath && current ? (
                    goButton(started ? 'Continue learning' : 'Start the path', itemHref(current))
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {!path.locked && onChooseTrack && (path.tracks ?? []).length > 0 && (
            <div className="px-5 pb-5 sm:px-[26px] sm:pb-[26px]">
              <TrackPicker path={path} C={C} onChoose={onChooseTrack} onSaved={onTrackSaved ?? (async () => {})} finished={allDone || !!pathCertId}
                learnerName={learnerName} onRevealed={() => { setRevealing(true); setCelebrate(true); }}
                onBuilding={b => { setBuilding(b); if (b) setCelebrate(false); }}/>
            </div>
          )}

          {showPath && (<>
            <AnimatePresence>
            {celebrate && (
              <motion.div key="ready" role="status" exit={{ opacity: 0, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0, transition: { duration: 0.35, ease: 'easeInOut' } }}
                className="mx-5 mb-5 flex items-center gap-3 rounded-xl px-4 py-3 sm:mx-[26px]"
                style={{ background: isLight ? '#f0fdf4' : 'rgba(34,197,94,0.10)' }}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
                <span className="relative grid h-9 w-9 flex-shrink-0 place-items-center">
                  {!reduceMotion && (
                    <motion.span aria-hidden="true" className="absolute inset-0 rounded-full" style={{ background: '#22c55e' }}
                      initial={{ scale: 0.6, opacity: 0.5 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 1.1, repeat: 2, ease: 'easeOut' }}/>
                  )}
                  <motion.span className="relative grid h-9 w-9 place-items-center rounded-full" style={{ background: '#16a34a', color: '#ffffff' }}
                    initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
                    <Sparkle weight="fill" className="h-4 w-4"/>
                  </motion.span>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold" style={{ color: C.text }}>Your path is ready!</p>
                  <p className="text-xs" style={{ color: C.muted }}>
                    {grouped ? `Start with the core, then dive into ${trackName}. Let's go!` : "Here is everything you will learn. Let's go!"}
                  </p>
                </div>
              </motion.div>
            )}
            </AnimatePresence>

            {/* Progress: one segment per step, the current one partly filled, and the path's reward at the end. */}
            <div className="border-t px-5 pb-6 pt-5 sm:px-[26px]" style={{ borderColor: ink.hair }}>
              <div className="mb-2.5 flex items-baseline justify-between text-[13px]" style={{ color: C.faint }}>
                <span>Your progress</span>
                <b className="text-[15px]" style={{ color: allDone ? ink.greenText : C.text }}>{progressPct}%</b>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}>
                  {(items.length ? items : [null]).map((item: any, idx: number) => {
                    const fill = item && completedIds.includes(item.id) ? 100 : idx === currentIndex ? currentPct : 0;
                    return (
                      <span key={item?.id ?? idx} className="relative h-2 overflow-hidden rounded-full" style={{ background: ink.track }}>
                        <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ background: ink.bar }}
                          initial={{ width: 0 }} animate={{ width: `${fill}%` }} transition={{ duration: 0.55, delay: reduceMotion ? 0 : idx * 0.05, ease: [0.16, 1, 0.3, 1] }}/>
                      </span>
                    );
                  })}
                </div>
                <motion.span title={allDone ? 'Completion reward unlocked' : 'Complete the path to unlock your reward'}
                  aria-label={allDone ? 'Completion reward unlocked' : 'Completion reward'}
                  animate={allDone && !reduceMotion ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                  transition={allDone ? { duration: 1.8, repeat: Infinity, repeatDelay: 1.4 } : undefined}
                  className="relative grid h-[46px] w-[46px] flex-shrink-0 place-items-center rounded-[14px]"
                  style={{ background: C.card, boxShadow: 'inset 0 0 0 1.5px rgba(34,197,94,0.34), 0 5px 14px rgba(22,163,74,0.10)' }}>
                  {path.badge_image_url
                    ? <img src={path.badge_image_url} alt="Learning path reward" className="h-7 w-7 object-contain"/>
                    : <Medal weight="duotone" className="h-6 w-6" style={{ color: allDone ? ink.green : C.faint }}/>}
                </motion.span>
              </div>
            </div>
          </>)}
        </section>

        {showPath && (
          <div id="path-steps" className="scroll-mt-6">
            <h3 className="mx-1 mb-3 mt-6 text-[17px] font-bold" style={{ color: C.text }}>Your path</h3>
            <div className="grid gap-3.5">
              {items.map((item: any, idx: number) => (
                <Fragment key={item.id}>
                  {grouped && (idx === 0 || idx === coreCount) && sectionHeading(idx)}
                  {stepRow(item, idx)}
                </Fragment>
              ))}
              {!hideCredential && (
                <div className="relative grid grid-cols-[30px_minmax(0,1fr)] gap-3 sm:grid-cols-[34px_minmax(0,1fr)] sm:gap-3.5">
                  <div className="flex justify-center">
                    <span className="mt-3 grid h-[34px] w-[34px] place-items-center rounded-full" style={{ background: '#F5D77A', color: '#3d2e00' }}>
                      <Trophy weight="fill" className="h-[17px] w-[17px]"/>
                    </span>
                  </div>
                  <div className="grid grid-cols-[84px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 rounded-[18px] p-3.5 sm:grid-cols-[136px_minmax(0,1fr)] sm:items-center sm:gap-x-6 sm:gap-y-4 sm:py-4 sm:pl-4 sm:pr-[22px]"
                    style={{ background: ink.goldSoft }}>
                    <div className="grid aspect-square place-items-center rounded-[14px] sm:row-span-2" style={{ background: ink.goldTile }}>
                      <Medal weight="duotone" className="h-9 w-9 sm:h-[52px] sm:w-[52px]" style={{ color: ink.gold }}/>
                    </div>
                    <div className="min-w-0">
                      <div className="flex min-h-7 flex-wrap items-center justify-between gap-1.5 sm:gap-3">
                        <span className="text-xs font-bold uppercase tracking-[0.06em]" style={{ color: ink.gold }}>Finish line</span>
                        {allDone ? pill(<><SealCheck weight="fill" className="h-[15px] w-[15px]"/>Earned</>, 'ok') : pill(`${progressPct}% there`, 'gold')}
                      </div>
                      <h4 className="mt-1 text-[17px] font-bold" style={{ color: C.text }}>Path certificate</h4>
                      <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>
                        {allDone ? 'You finished every course in this path. Your certificate is ready to share.' : 'Finish every course in this path to earn your certificate.'}
                      </p>
                    </div>
                    {allDone && pathCertId && (
                      <div className="col-span-2 flex items-center justify-end border-t pt-3.5 sm:col-span-1 sm:col-start-2" style={{ borderColor: ink.hair }}>
                        {goButton('View certificate', `/certificate/${pathCertId}`, Medal)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // The public overview: numbered steps on a dashed line, outlined cards on the overview's own card.
  const connectorColor = isLight ? '#d7dde6' : 'rgba(148,163,184,0.32)';
  const stepEdge = isLight ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.10)';
  return (
    <section>
      {!hideHeader && (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-[22px] leading-7 font-bold" style={{ color: C.text }}>{path.title}</h3>
            {toPlainText(path.description) && <p className="text-sm mt-2 max-w-3xl leading-relaxed" style={{ color: C.muted }}>{toPlainText(path.description)}</p>}
          </div>
          {path.locked && (
            <Link href="/pricing" className="inline-flex flex-shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold" style={{ background: C.cta, color: C.ctaText }}>
              <LockSimple weight="duotone" className="h-4 w-4" /> {enrollLabel(path.unlock)}
            </Link>
          )}
        </div>
      )}
      <div className="relative">
        <div className="space-y-3 sm:space-y-4">
        {items.map((item: any, idx: number) => {
          const isVE = isVEItem(item);
          const isCert = item.content_type === 'certification';
          const cover = item.cover_image;
          return (
            <div key={item.id} className="relative flex gap-3 sm:gap-4">
              <div className="relative z-10 flex w-6 flex-shrink-0 justify-center sm:w-7">
                {/* The line stops short of each numbered step, above and below, instead of running into the circle. */}
                <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 w-0 top-12 -bottom-5 sm:top-[52px] sm:-bottom-6" style={{ borderLeft: `2px dashed ${connectorColor}` }}/>
                {/* Nobody has progress here, so each step shows its place in the order. */}
                <span className="mt-4 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-extrabold sm:h-7 sm:w-7 sm:text-xs"
                  style={{ background: C.card, borderColor: C.text, color: C.text }}>
                  {idx + 1}
                </span>
              </div>
              <a href={path.locked ? undefined : itemHref(item)} target={path.locked ? undefined : '_blank'} rel={path.locked ? undefined : 'noreferrer'} aria-disabled={path.locked || undefined}
                className="group relative block min-w-0 flex-1 overflow-hidden rounded-xl p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:flex sm:h-[132px] sm:items-center sm:p-3"
                style={{ background: 'transparent', border: `1px solid ${stepEdge}`, boxShadow: 'none', cursor: path.locked ? 'default' : 'pointer' }}>
                <div className="flex flex-col gap-3 sm:w-full sm:flex-row sm:items-stretch sm:gap-4">
                  <div className="relative w-full flex-shrink-0 overflow-hidden rounded-lg aspect-video sm:w-40 sm:aspect-auto">
                    {!cover ? (
                      // No cover: the tool's logo on grey, with the category label, as Explore shows it.
                      <div className="grid h-full w-full place-items-center sm:h-full" style={{ background: C.pill }}>
                        {item.category && toolIcon(item.category)
                          ? <img src={toolIcon(item.category)!} alt="" className="h-9 w-9 object-contain" />
                          : (() => { const StepIcon = isCert ? PhShieldCheck : isVE ? PhBriefcase : MonitorPlay; return <StepIcon weight="duotone" className="h-7 w-7" style={{ color: C.faint }} />; })()}
                      </div>
                    ) : (
                      <CoverThumbnail cover={cover} Icon={isCert ? PhShieldCheck : isVE ? Layers : MonitorPlay} className="sm:h-full sm:aspect-auto"/>
                    )}
                    {item.category && (
                      <span className="absolute left-0 top-2 max-w-[80%] truncate px-2 py-0.5 text-[11px] font-bold" style={{ background: '#F5D77A', color: '#3d2e00' }}>
                        {item.category}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 sm:flex sm:h-full sm:flex-col">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: C.faint }}>
                      {isCert ? 'Certification' : isVE ? 'Virtual experience' : 'Course'}
                    </p>
                    {/* The overview's card sets its own near-white text in dark; the theme's softer
                        text colour made the titles read dimmer than everything above them. */}
                    <h4 className="mt-1 font-bold leading-snug text-base" style={{ color: !isLight ? '#f8fafc' : C.text }}>{item.title}</h4>
                    <div className="mt-1">
                      {item.description ? (
                        <p className="leading-relaxed line-clamp-2 text-sm" style={{ color: C.muted }}>{item.description.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </a>
            </div>
          );
        })}
        {!hideCredential && (
        <div className="relative flex gap-3 sm:gap-4">
          <div className="relative z-10 flex w-6 flex-shrink-0 justify-center sm:w-7">
            {/* The finish line: a gold step with the award, after the numbered ones. */}
            <span className="mt-4 flex h-6 w-6 items-center justify-center rounded-full sm:h-7 sm:w-7" style={{ background: '#F5D77A', color: '#3d2e00' }}>
              <Medal weight="duotone" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:p-5"
            style={{ background: isLight ? '#fffcf5' : C.pill, borderColor: isLight ? '#efe1ba' : C.cardBorder }}>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase" style={{ color: '#b08020' }}>Finish line</p>
              <h4 className="mt-1 font-bold text-base" style={{ color: !isLight ? '#f8fafc' : C.text }}>Path certificate</h4>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: C.muted }}>Complete every item in this learning path to unlock your completion credential.</p>
            </div>
          </div>
        </div>
        )}
        </div>
      </div>
    </section>
  );
}

// Courses in one grid, the same tools side by side (alphabetical, uncategorised last).
function byTool(courses: any[]): any[] {
  const tool = (c: any) => (c.form?.category ?? '').trim();
  return [...courses].sort((a, b) => (!tool(a) ? 1 : 0) - (!tool(b) ? 1 : 0) || tool(a).localeCompare(tool(b)));
}

function CoverThumbnail({ cover, alt = '', Icon = MonitorPlay, iconClassName = 'w-8 h-8', children, className = '' }: {
  cover?: string | null;
  alt?: string;
  Icon?: any;
  iconClassName?: string;
  children?: any;
  className?: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const showImage = !!cover && !imgErr;

  return (
    <div
      className={`relative rounded-xl overflow-hidden w-full aspect-video flex items-center justify-center ${className}`}
      style={{ background: showImage ? '#0b0b0d' : 'rgba(34,197,94,0.10)' }}
    >
      {showImage ? (
        <img
          src={resolveCoverUrl(cover)}
          alt={alt}
          loading="lazy"
          className="w-full h-full object-cover"
          onError={() => setImgErr(true)}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Icon className={iconClassName} style={{ color: '#16a34a' }} />
        </div>
      )}
      {children}
    </div>
  );
}

// --- Courses section ---

// The course card's columns. Not `questions`: that is every slide in full (lesson bodies, options,
// answer keys), far more than the cards need; loadOutlines reads each slide's outline instead.
const COURSE_CARD_COLUMNS = 'id, title, slug, cover_image, deadline_days, passmark, description, learn_outcomes, category, partner:partners(name, logo_url)';

/**
 * Each course's slides as the cards need them (id, section and share flags, lesson title), from the
 * course_outlines view (migration 251). Until that migration has run the view is missing, so fall
 * back to the full slides rather than failing the page.
 */
async function loadOutlines(ids: string[]): Promise<Record<string, any[]>> {
  if (!ids.length) return {};
  const { data, error } = await supabase.from('course_outlines').select('id, outline').in('id', ids);
  if (!error) return Object.fromEntries((data ?? []).map((r: any) => [r.id, r.outline ?? []]));
  const { data: full, error: fullError } = await supabase.from('courses').select('id, questions').in('id', ids);
  if (fullError) throw fullError;
  return Object.fromEntries((full ?? []).map((r: any) => [r.id, stripSqlSolutions(r.questions ?? [])]));
}

export function CoursesSection({ userEmail, userId: userIdProp, C, isOutstandingProp, searchQuery = '', statusFilter = 'all', onCount }: { userEmail: string; userId?: string; C: typeof LIGHT_C; isOutstandingProp?: boolean; searchQuery?: string; statusFilter?: LearningStatusFilter; onCount?: (n: number) => void }) {
  const [courses,   setCourses]   = useState<any[]>([]);
  const [deadlines, setDeadlines] = useState<Record<string, Date | null>>({});
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [detailCourse, setDetailCourse] = useState<any>(null);
  // VE attempt status map: formId -> { started, completed }
  const [isOutstandingInternal, setIsOutstandingInternal] = useState(false);
  const isOutstanding = isOutstandingProp ?? isOutstandingInternal;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      try {
      // The page already verified the user and passes their id; read the local session only.
      const effectiveUserId = userIdProp ?? (await supabase.auth.getSession()).data.session?.user.id;
      if (!effectiveUserId) return;

      // Get student's cohort -- original_cohort_id being set means they're currently in outstanding
      const { data: student, error: studentError } = await supabase
        .from('students')
        .select('cohort_id, original_cohort_id, payment_exempt')
        .eq('id', effectiveUserId)
        .single();
      if (studentError) throw studentError;

      // Query by student_id only -- cohort_id filter breaks when student is moved to outstanding cohort
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('bootcamp_enrollments')
        .select('access_status, total_fee, deposit_required, paid_total, payment_plan, bootcamp_ends_at, cohort_id, payment_installments ( due_date, status )')
        .eq('student_id', effectiveUserId)
        // Released enrollments are retained as financial history (migration 171). Reading one
        // here would payment-lock a student who has left the bootcamp -- including a former
        // bootcamp student now on a paid subscription -- out of their content.
        .is('released_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      // maybeSingle treats "no enrollment" as success, so an error here is a real failure.
      // Swallowing it would silently unlock content for a student who has not paid.
      if (enrollmentError) throw enrollmentError;

      // Compute access live so overdue/grace status reflects today's date without needing an admin action
      let liveStatus = enrollment?.access_status ?? null;
      if (enrollment) {
        const { data: settings, error: settingsError } = await supabase
          .from('cohort_payment_settings')
          .select('post_bootcamp_access_months, grace_period_days')
          .eq('cohort_id', enrollment.cohort_id)
          .maybeSingle();
        // grace_period_days falls back to null, which computeAccess reads as no grace at all.
        // Swallowing an error here would mark a student inside their grace period overdue and
        // take their courses away, so fail to the retry screen instead of inventing settings.
        if (settingsError) throw settingsError;
        liveStatus = computeAccess({
          payment_plan:                enrollment.payment_plan as any,
          total_fee:                   Number(enrollment.total_fee),
          deposit_required:            Number(enrollment.deposit_required),
          paid_total:                  Number(enrollment.paid_total),
          bootcamp_ends_at:            enrollment.bootcamp_ends_at ? new Date(enrollment.bootcamp_ends_at) : null,
          post_bootcamp_access_months: settings?.post_bootcamp_access_months ?? 3,
          grace_period_days:           settings?.grace_period_days ?? null,
          installments:                (enrollment.payment_installments ?? []).map((i: any) => ({ due_date: new Date(i.due_date), status: i.status })),
        }).access_status;
      }

      const restrictedByPayment = !student?.payment_exempt && ['pending_deposit', 'overdue', 'expired'].includes(liveStatus ?? '');
      const outstanding = !!student?.original_cohort_id || restrictedByPayment;
      if (cancelled) return;
      setIsOutstandingInternal(outstanding);

      // Load cohort courses + student attempts + certificates in parallel
      const courseCatalogQuery = !restrictedByPayment
        ? (() => {
            const query = supabase.from('courses').select(`${COURSE_CARD_COLUMNS}, content_type:id`).eq('status', 'published');
            return student?.cohort_id
              ? query.or(`available_to_everyone.eq.true,cohort_ids.cs.{${student.cohort_id}}`)
              : query.eq('available_to_everyone', true);
          })()
        : Promise.resolve({ data: [], error: null });
      const [
        { data: cohortCourseRows, error: coursesError },
        { data: attempts, error: attemptsError },
        certsRes,
      ] = await Promise.all([
        courseCatalogQuery,
        supabase.from('course_attempts')
          .select('course_id, score, points, current_question_index, completed_at, passed, updated_at, answers')
          .eq('student_id', effectiveUserId)
          .order('started_at', { ascending: false }),
        // Read by student id, not the signed-in user, so an admin viewing as a student sees the
        // student's certificates. Its error is ignored: a missing badge beats a failed course list.
        supabase.from('certificates').select('id, course_id').eq('student_id', effectiveUserId).eq('revoked', false),
      ]);
      // A failed catalogue or attempts query resolves with null data, which would render as
      // "No courses yet". Surface it as a retry instead of pretending the student has nothing.
      if (coursesError) throw coursesError;
      if (attemptsError) throw attemptsError;

      // Build cert lookup: form_id -> cert id
      const certMap: Record<string, string> = {};
      for (const c of (certsRes.data ?? [])) if (c.course_id) certMap[c.course_id] = c.id;

      // Normalize course rows with config shape; `questions` is the slide outline (see loadOutlines).
      const normalizeCourse = (c: any) => ({
        ...c, content_type: 'course',
        config: { isCourse: true, title: c.title, coverImage: c.cover_image,
          questions: c.questions, deadline_days: c.deadline_days, passmark: c.passmark,
          description: c.description ?? '', learnOutcomes: c.learn_outcomes ?? [] },
      });

      // Deduplicate: one row per course.
      // A passed+completed attempt always wins over in-progress (student retaking a passed course).
      // Among completed, prefer higher score. For failed courses, prefer in-progress (retake flow).
      const progressMap: Record<string, any> = {};
      for (const a of attempts ?? []) {
        const ex = progressMap[a.course_id];
        if (!ex) { progressMap[a.course_id] = a; continue; }
        // a is passed+completed and ex is in-progress -- elevate the passing attempt
        if (a.passed && a.completed_at && !ex.completed_at) { progressMap[a.course_id] = a; continue; }
        // ex is already passed+completed -- never overwrite with an in-progress attempt
        if (ex.passed && ex.completed_at && !a.completed_at) continue;
        // Prefer in-progress over a completed-but-failed attempt (student is retaking)
        if (!a.completed_at && ex.completed_at && !ex.passed) { progressMap[a.course_id] = a; continue; }
        // Among completed, prefer higher score
        if (ex.completed_at && a.completed_at && a.score > ex.score) progressMap[a.course_id] = a;
      }

      // Merge: cohort courses + any extra courses the student has attempted
      const cohortIds = new Set((cohortCourseRows ?? []).map((f: any) => f.id));
      // Access paused for payment: nothing to resume here either, as on My Bootcamp, where these
      // courses show locked; the page banner says why.
      const extraIds  = restrictedByPayment ? [] : Object.keys(progressMap).filter(id => !cohortIds.has(id));

      let extraRows: any[] = [];
      if (extraIds.length) {
        const { data, error: extraError } = await supabase.from('courses').select(COURSE_CARD_COLUMNS).in('id', extraIds).eq('status', 'published');
        // These are courses the student has actually attempted. Dropping them on error would
        // read as lost progress, so surface the failure rather than a partial list.
        if (extraError) throw extraError;
        extraRows = data ?? [];
      }

      const rows = [...(cohortCourseRows ?? []), ...extraRows];
      const outlines = await loadOutlines(rows.map((r: any) => r.id));
      const cohortCourses = (cohortCourseRows ?? []).map((c: any) => normalizeCourse({ ...c, questions: outlines[c.id] ?? [] }));
      const allForms = [...cohortCourses, ...extraRows.map((c: any) => normalizeCourse({ ...c, questions: outlines[c.id] ?? [] }))];
      if (cancelled) return;
      setCourses(allForms.map(f => ({ ...progressMap[f.id], form: f, form_id: f.id, cert_id: certMap[f.id] ?? null })));

      // Fetch cohort_assignments to compute deadlines
      if (student?.cohort_id && cohortCourses.length) {
        const cohortFormIds = cohortCourses.map((f: any) => f.id);
        const { data: assignments } = await supabase
          .from('cohort_assignments')
          .select('content_id, assigned_at')
          .eq('cohort_id', student.cohort_id)
          .in('content_id', cohortFormIds);

        const dlMap: Record<string, Date | null> = {};
        for (const form of cohortCourses as any[]) {
          const asgn = (assignments ?? []).find((a: any) => a.content_id === form.id);
          const deadlineDays = form.config?.deadline_days;
          dlMap[form.id] = asgn && deadlineDays
            ? new Date(new Date(asgn.assigned_at).getTime() + Number(deadlineDays) * 86400000)
            : null;
        }
        if (cancelled) return;
        setDeadlines(dlMap);
      }

      } catch (err) {
        console.error('Failed to load courses', err);
        // Without this the student sees the "No courses yet" empty state after a failed load.
        if (!cancelled) setLoadError(true);
      } finally {
        // A superseded request must not clear the loader owned by the next request.
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [userEmail, userIdProp, refreshKey]);


  // The tab bar's count, once the list is known.
  useEffect(() => { if (!loading && !loadError) onCount?.(courses.length); }, [loading, loadError, courses.length, onCount]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q && statusFilter === 'all') return null;
    return courses.filter((c: any) => {
      if (q && !matchesSearch(q, c.form?.title, c.form?.config?.description ?? c.form?.description, c.form?.category)) return false;
      const questions = c.form?.questions ?? c.config?.questions ?? c.form?.config?.questions ?? [];
      const done = !!c.completed_at;
      return matchesStatus(statusFilter, done, done ? 100 : courseProgressPct(questions, c.answers ?? {}));
    });
  }, [searchQuery, statusFilter, courses]);

  if (loading) return <LearningCardsSkeleton C={C}/>;

  if (loadError) return (
    <EmptyState
      icon={RefreshCw}
      title="Could not load your courses"
      body="Check your connection and try again."
      action={(
        <button type="button" onClick={() => setRefreshKey(key => key + 1)}
          className="text-sm font-semibold px-4 py-3 rounded-xl"
          style={{ background: C.cta, color: C.ctaText }}>
          Try again
        </button>
      )}
    />
  );

  return (
    <div className="space-y-6">
      {/* Empty state */}
      {!courses.length && !isOutstanding && (
        <EmptyState icon={MonitorPlay} title="No courses yet"
          body="You have not started any courses. Browse available courses to get started."
          action={<Link href="/" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold hover:opacity-80 dashboard-cta"
            style={{ background: C.cta, color: C.ctaText }}><MonitorPlay weight="duotone" className="w-4 h-4"/> Browse courses</Link>}/>
      )}

      {searchResults !== null && searchResults.length === 0 && (
        <p className="text-sm text-center py-6" style={{ color: C.muted }}>
          {searchQuery.trim() ? `No courses match "${searchQuery.trim()}".` : 'No courses here.'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 sm:gap-6">
        {byTool(searchResults ?? courses).map((c: any) => (
          <CourseCard key={c.form_id} course={c} deadline={deadlines[c.form_id]} C={C}
            onDetails={() => setDetailCourse(c)} />
        ))}
      </div>

      <AnimatePresence>
        {detailCourse && (
          <CourseDetailPane course={detailCourse} C={C} onClose={() => setDetailCourse(null)}/>
        )}
      </AnimatePresence>
    </div>
  );
}
