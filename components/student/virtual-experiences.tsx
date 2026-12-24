'use client';

// Virtual Experiences section, extracted verbatim from app/student/page.tsx.
// VirtualExperiencesSection is exported; VirtualExperienceDetailPane and VeCard are file-internal.

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/components/ThemeProvider';
import { sanitizeRichText } from '@/lib/sanitize';
import { LIGHT_C } from '@/lib/theme';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { veProgressPct, veCompletionCounts } from '@/lib/ve-completion';
import { EmptyState, ProgressBar } from '@/components/student/shared';
import { useFreeAccess } from '@/lib/use-free-access';
import { LearningCard, LearningCardsSkeleton, deadlineTag, matchesStatus, progressStatus, type LearningStatusFilter } from '@/components/student/learning-card';
import { useToolNames } from '@/lib/use-tool-icons';
import { matchesSearch } from '@/lib/plain-text';
import { publicGuide, GuideCard } from '@/components/ve/guide';
import VeInstructorReview from '@/components/VeInstructorReview';
import { takeVeReviewTarget } from '@/lib/pending-ve-review';
import {
  Briefcase, CheckCircle, Play, RefreshCw, X, Zap,
} from 'lucide-react';

// --- Virtual Experience Detail Pane ---
function VirtualExperienceDetailPane({ form, attempt, C, onClose, focusReview = false }: {
  form: any; attempt: any; C: typeof LIGHT_C; onClose: () => void;
  // Opened from the review email: scroll to the instructor's review.
  focusReview?: boolean;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const cfg = form.config || {};
  const color = C.cta;
  const slug  = form.slug || form.id;
  const [imgErr, setImgErr] = useState(false);

  const modules = cfg.modules || [];
  // Shared rule, so a skipped optional LinkedIn share cannot hold this below 100% while the
  // status beside it reads Completed.
  const veCounts = veCompletionCounts(modules, attempt?.progress ?? {});
  const totalReqs = veCounts.totalReqs;
  const doneReqs = veCounts.doneReqs;
  const pct = veProgressPct(modules, attempt?.progress ?? {});
  const isCompleted = !!attempt?.completed_at;
  const isStarted   = !!attempt && !isCompleted;
  const actionLabel = isCompleted ? 'Review Project' : isStarted ? 'Continue Project' : 'Start Project';
  const guide = publicGuide(cfg);
  const toolName = useToolNames();

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(2px)' }}
        onClick={onClose}
      />
      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        className="fixed right-0 top-0 bottom-0 z-50 flex flex-col"
        style={{ width: 'min(620px, 100vw)', background: C.card, boxShadow: '-12px 0 48px rgba(0,0,0,0.20)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 flex-shrink-0"
          style={{ borderBottom: `1px solid ${C.cardBorder}` }}>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-20" style={{ background: color }} />
              <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
              style={{ background: `${color}18`, color }}>
              {cfg.industry}
            </span>
            {cfg.difficulty && (
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.faint }}>
                {cfg.difficulty}
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-2 rounded-lg transition-opacity hover:opacity-70" style={{ color: C.muted }}>
            <X className="w-4 h-4"/>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {/* Cover */}
          {cfg.coverImage && !imgErr ? (
            <div style={{ height: 180, overflow: 'hidden', flexShrink: 0 }}>
              <img src={resolveCoverUrl(cfg.coverImage)} alt={form.title} onError={() => setImgErr(true)} className="w-full h-full object-cover"/>
            </div>
          ) : (
            <div className="h-32 flex items-center justify-center" style={{ background: `${color}14` }}>
              <Briefcase className="w-12 h-12 opacity-20" style={{ color }}/>
            </div>
          )}

          <div className="p-5 space-y-5">
            {/* Title + company */}
            <div>
              <h2 className="text-base font-bold leading-snug mb-1" style={{ color: C.text }}>{form.title}</h2>
              {cfg.company && (
                <p className="text-sm" style={{ color: C.text }}>{cfg.company} · {cfg.role}</p>
              )}
              {cfg.tagline && (
                <p className="text-sm mt-1" style={{ color: C.text }}>{cfg.tagline}</p>
              )}
            </div>

            {/* The real professional playing the manager */}
            {guide && (
              <GuideCard guide={guide}
                theme={{ text: C.text, muted: C.muted, faint: C.faint, surface: isDark ? 'rgba(255,255,255,0.04)' : C.pill, border: 'transparent', accent: color }} />
            )}

            {/* Progress (if started) */}
            {isStarted && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs" style={{ color: C.muted }}>
                  <span>Progress</span>
                  <span>{doneReqs} / {totalReqs} tasks · {pct}%</span>
                </div>
                <ProgressBar value={pct} color={color}/>
              </div>
            )}
            {isCompleted && (
              <div className="flex items-center gap-2 px-3 py-3 rounded-xl"
                style={{ background: `${color}12`, color }}>
                <CheckCircle className="w-4 h-4 flex-shrink-0"/>
                <span className="text-sm font-semibold">Project completed</span>
              </div>
            )}

            {/* The instructor's review, near the top: it is what a reviewed student came here for. */}
            <VeInstructorReview review={attempt?.review} modules={modules} progress={attempt?.progress}
              accentColor={color} isDark={isDark} colors={{ text: C.text, muted: C.muted, faint: C.faint }} focus={focusReview} />

            {/* Tools row */}
            {(cfg.tools || []).length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <Zap className="w-3.5 h-3.5 flex-shrink-0" style={{ color }}/>
                {(cfg.tools as string[]).map((t: string) => (
                  <span key={t} className="text-xs px-3 py-1 rounded-lg font-medium"
                    style={{ background: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)', color: C.text }}>
                    {toolName(t)}
                  </span>
                ))}
              </div>
            )}

            {/* Background / description */}
            {(cfg.background || cfg.description) && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: C.faint }}>About this project</p>
                <div className="text-sm leading-relaxed rich-preview" style={{ color: C.text }}
                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(cfg.background || cfg.description) }}/>
              </div>
            )}

            {/* Learning outcomes (blank ones are not shown) */}
            {(cfg.learnOutcomes || []).some((o: string) => String(o ?? '').trim()) && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: C.faint }}>What you will learn</p>
                <div className="space-y-2">
                  {(cfg.learnOutcomes as string[]).filter(o => String(o ?? '').trim()).map((o: string, i: number) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5"
                        style={{ background: `${color}1a` }}>
                        <CheckCircle className="w-3 h-3" style={{ color }}/>
                      </div>
                      <span className="text-sm leading-snug" style={{ color: C.text }}>{o}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Module outline */}
            {modules.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: C.faint }}>Project outline</p>
                <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.cardBorder}` }}>
                  {modules.map((m: any, mi: number) => (
                    <div key={m.id} style={{ borderBottom: mi < modules.length - 1 ? `1px solid ${C.cardBorder}` : 'none' }}>
                      <div className="flex items-center gap-3 px-4 py-3">
                        <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0"
                          style={{ background: `${color}18` }}>
                          <span className="text-[11px] font-bold" style={{ color }}>{mi + 1}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium leading-snug" style={{ color: C.text }}>{m.title}</span>
                          {(m.lessons || []).length > 0 && (
                            <span className="text-xs ml-2" style={{ color: C.muted }}>{m.lessons.length} mission{m.lessons.length !== 1 ? 's' : ''}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-4 flex-shrink-0 space-y-2" style={{ borderTop: `1px solid ${C.cardBorder}` }}>
          <a href={`/${slug}`}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
            style={{ background: isCompleted ? C.green : color, color: 'white', textDecoration: 'none' }}>
            {isCompleted ? <RefreshCw className="w-4 h-4"/> : isStarted ? <Play className="w-4 h-4"/> : <Zap className="w-4 h-4"/>}
            {actionLabel}
          </a>
        </div>
      </motion.div>
    </>
  );
}

// Group virtual experiences by industry; named industries alphabetical, "Other" last
function VeCard({ form, attempt, deadline, freeUntil, C, onDetails }: {
  form: any; attempt: any; deadline?: Date | null; freeUntil?: string | null; C: typeof LIGHT_C; onDetails: () => void;
}) {
  const completed = !!attempt?.completed_at;
  const modules = form.config?.modules || form.modules || [];
  const pct = completed ? 100 : veProgressPct(modules, attempt?.progress ?? {});
  const role = [form.role, form.company].filter(Boolean).join(' at ');
  // Missions are the lessons, grouped under the experience's modules.
  const missions = modules.reduce((n: number, m: any) => n + (m.lessons?.length ?? 0), 0);
  const industry = (form.industry ?? form.config?.industry ?? '').trim().replace(/\b\w/g, (ch: string) => ch.toUpperCase());
  return (
    <LearningCard
      C={C}
      cover={form.config?.coverImage ?? form.cover_image}
      fallbackIcon={Briefcase}
      category={industry}
      tag={deadlineTag(deadline, completed)}
      freeUntil={freeUntil}
      title={form.title}
      byline={role || null}
      meta={missions ? `${missions} mission${missions === 1 ? '' : 's'}` : undefined}
      progress={pct}
      done={completed}
      status={progressStatus(completed, attempt ? pct : 0)}
      action={{ label: completed ? 'Review' : attempt ? 'Continue' : 'Start', href: `/${form.slug || form.id}`, quiet: completed }}
      onOpen={onDetails}
    />
  );
}

export function VirtualExperiencesSection({ userId, userEmail, C, searchQuery = '', statusFilter = 'all' }: { userId: string; userEmail: string; C: typeof LIGHT_C; searchQuery?: string; statusFilter?: LearningStatusFilter }) {
  const free = useFreeAccess();
  const [items,       setItems]       = useState<any[]>([]);
  const [attempts,    setAttempts]    = useState<Record<string, any>>({});
  const [deadlines,   setDeadlines]   = useState<Record<string, Date | null>>({});
  const [loading,     setLoading]     = useState(true);
  const [loadError,   setLoadError]   = useState(false);
  const [reloadKey,   setReloadKey]   = useState(0);
  const [detail,      setDetail]      = useState<any | null>(null);
  // The tab bar's count, once the list is known.
  const [focusReview, setFocusReview] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      try {
      const { data: profile, error: profileError } = await supabase.from('students').select('cohort_id').eq('id', userId).maybeSingle();
      if (profileError) throw profileError;
      const cohortId = profile?.cohort_id ?? null;

      const veSelect = 'id, title, slug, cover_image, modules, industry, difficulty, role, company, duration, tools, tagline, deadline_days, guide_snapshot';
      const normalizeVe = (ve: any) => ({
        ...ve,
        content_type: 'virtual_experience',
        config: {
          title: ve.title,
          coverImage: ve.cover_image,
          modules: ve.modules ?? [],
          deadline_days: ve.deadline_days,
          industry: ve.industry,
          difficulty: ve.difficulty,
          role: ve.role,
          company: ve.company,
          duration: ve.duration,
          tools: ve.tools,
          tagline: ve.tagline,
          guideSnapshot: ve.guide_snapshot,
        },
      });

      const [{ data: veRows, error: veError }, { data: attRows, error: attError }] = await Promise.all([
        // A virtual experience can now be offered to everyone (migration 186), so a learner with no
        // cohort still has one to show here. Without this branch a public VE unlocks in Explore and
        // then never appears in My Learning, which reads as the toggle not working.
        (cohortId
          ? supabase
              .from('virtual_experiences')
              .select(veSelect)
              .eq('status', 'published')
              .or(`available_to_everyone.eq.true,cohort_ids.cs.{${cohortId}}`)
          : supabase
              .from('virtual_experiences')
              .select(veSelect)
              .eq('status', 'published')
              .eq('available_to_everyone', true)),
        supabase
          .from('guided_project_attempts')
          .select('*')
          .eq('student_id', userId),
      ]);

      // A failed query would otherwise read as "no virtual experiences".
      if (veError) throw veError;
      if (attError) throw attError;
      const cohortForms = (veRows ?? []).map(normalizeVe);

      // Merge: VEs the student has attempted that are not directly assigned to the cohort
      // (e.g. started from a learning path) -- matches how the Courses section surfaces
      // attempted extra courses. RLS grants the read through the published learning path.
      const cohortVeIds = new Set(cohortForms.map((f: any) => f.id));
      const extraIds = [...new Set((attRows ?? []).map((a: any) => a.ve_id))].filter(id => id && !cohortVeIds.has(id));
      let extraForms: any[] = [];
      if (extraIds.length) {
        const { data: extraRows } = await supabase
          .from('virtual_experiences')
          .select(veSelect)
          .eq('status', 'published')
          .in('id', extraIds);
        extraForms = (extraRows ?? []).map(normalizeVe);
      }

      const forms = [...cohortForms, ...extraForms];
      setItems(forms);

      // Arrived from a review email: open that VE's details at the review. Single use.
      const reviewTarget = takeVeReviewTarget();
      const reviewForm = reviewTarget ? forms.find((f: any) => f.id === reviewTarget) : null;
      if (reviewForm) { setDetail(reviewForm); setFocusReview(true); }

      if (forms.length) {
        const ids = forms.map((f: any) => f.id);
        const { data: assignments } = cohortId
          ? await supabase
              .from('cohort_assignments')
              .select('content_id, assigned_at')
              .eq('cohort_id', cohortId)
              .eq('content_type', 'virtual_experience')
              .in('content_id', ids)
          : { data: [] as any[] };
        const attMap: Record<string, any> = {};
        for (const a of attRows ?? []) attMap[a.ve_id] = a;
        setAttempts(attMap);

        // Compute per-VE deadlines
        const dlMap: Record<string, Date | null> = {};
        const assignmentByForm = new Map((assignments ?? []).map((a: any) => [a.content_id, a.assigned_at]));
        for (const form of forms) {
          const deadlineDays = form.deadline_days;
          const assignedAt   = assignmentByForm.get(form.id);
          if (deadlineDays && assignedAt) {
            dlMap[form.id] = new Date(new Date(assignedAt).getTime() + deadlineDays * 86400000);
          } else {
            dlMap[form.id] = null;
          }
        }
        setDeadlines(dlMap);
      }
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userEmail, userId, reloadKey]);

  if (loading) return <LearningCardsSkeleton C={C}/>;

  if (loadError) return (
    <EmptyState icon={RefreshCw} title="Could not load your virtual experiences" body="Check your connection and try again."
      action={<button type="button" onClick={() => setReloadKey(k => k + 1)} className="text-sm font-semibold px-4 py-3 rounded-xl"
        style={{ background: C.cta, color: C.ctaText }}>Try again</button>} />
  );

  if (!items.length) return (
    <EmptyState icon={Briefcase} title="No Virtual Experiences" body="Virtual experiences assigned to your cohort will appear here." />
  );

  const shown = items.filter((f: any) => {
    if (!matchesSearch(searchQuery, f.title, f.tagline, f.role, f.company, f.industry ?? f.config?.industry)) return false;
    const att = attempts[f.id];
    const done = !!att?.completed_at;
    return matchesStatus(statusFilter, done, done ? 100 : att ? veProgressPct(f.config?.modules || f.modules || [], att.progress ?? {}) : 0);
  });

  return (
    <div className="space-y-6">
      {shown.length === 0 && (
        <p className="py-6 text-center text-sm" style={{ color: C.muted }}>{searchQuery.trim() ? `No experiences match "${searchQuery.trim()}".` : 'No experiences here.'}</p>
      )}
      <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3 sm:gap-6">
        {shown.map((form: any) => (
          <VeCard key={form.id} form={form} attempt={attempts[form.id]} deadline={deadlines[form.id]} freeUntil={free[form.id]} C={C}
            onDetails={() => setDetail(form)} />
        ))}
      </div>
      <AnimatePresence>
        {detail && (
          <VirtualExperienceDetailPane
            form={detail}
            attempt={attempts[detail.id]}
            C={C}
            onClose={() => { setDetail(null); setFocusReview(false); }}
            focusReview={focusReview}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
