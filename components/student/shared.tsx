'use client';

// Cross-cutting presentational primitives shared across the student dashboard sections.
// Extracted verbatim from app/student/page.tsx as the foundation of its decomposition;
// sections import these instead of relying on definitions living in the route file.

import React, { useCallback, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Clock } from 'lucide-react';
import { LIGHT_C, useC } from '@/lib/theme';

// --- Skeleton ---
export function Sk({ w = '100%', h = 16, r = 8 }: { w?: string | number; h?: number; r?: number }) {
  const C = useC();
  return <div style={{ width: w, height: h, borderRadius: r, background: C.skeleton, flexShrink: 0 }} className="animate-pulse"/>;
}

// Loading skeleton matching the carousel layout (section panel + title + a row of cards)
export function CarouselSkeleton({ C, rows = 2, cards = 4 }: { C: typeof LIGHT_C; rows?: number; cards?: number }) {
  return (
    <div className="space-y-6">
      {[...Array(rows)].map((_, s) => (
        <div key={s} className="rounded-2xl p-5 sm:p-6" style={{ background: C.card }}>
          <div className="flex items-center justify-between mb-4">
            <div className="h-6 w-44 rounded-lg animate-pulse" style={{ background: C.skeleton }}/>
            <div className="flex gap-2">
              <div className="w-9 h-9 rounded-full animate-pulse" style={{ background: C.skeleton }}/>
              <div className="w-9 h-9 rounded-full animate-pulse" style={{ background: C.skeleton }}/>
            </div>
          </div>
          <div className="flex gap-4 overflow-hidden">
            {[...Array(cards)].map((_, i) => (
              <div key={i} className="flex-shrink-0 w-[220px]">
                <div className="rounded-xl w-full aspect-video animate-pulse" style={{ background: C.skeleton }}/>
                <div className="h-3 w-14 rounded mt-2 animate-pulse" style={{ background: C.skeleton }}/>
                <div className="h-4 w-36 rounded mt-2 animate-pulse" style={{ background: C.skeleton }}/>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Empty state ---
export function EmptyState({ icon: Icon, title, body, action }: { icon: any; title: string; body: string; action?: React.ReactNode }) {
  const C = useC();
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: C.pill }}>
        <Icon className="w-7 h-7" style={{ color: C.faint }}/>
      </div>
      <h2 className="text-base font-semibold mb-1" style={{ color: C.text }}>{title}</h2>
      <p className="text-sm max-w-xs" style={{ color: C.faint }}>{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// --- Status badge ---
export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    in_progress:  { label: 'In Progress',  bg: '#fff7ed', color: '#ea580c' },
    completed:    { label: 'Completed',    bg: '#f0fdf4', color: '#16a34a' },
    enrolled:     { label: 'Enrolled',     bg: '#eff6ff', color: '#2563eb' },
    assigned:     { label: 'Assigned',     bg: '#eff6ff', color: '#2563eb' },
    submitted:    { label: 'Submitted',    bg: '#ffffff', color: '#16a34a' },
    graded:       { label: 'Graded',       bg: '#f0fdf4', color: '#16a34a' },
    late:         { label: 'Late',         bg: '#fef2f2', color: '#dc2626' },
    missed:       { label: 'Missed',       bg: '#fef2f2', color: '#dc2626' },
    registered:   { label: 'Registered',   bg: '#f0fdf4', color: '#16a34a' },
    attended:     { label: 'Attended',     bg: '#f0fdf4', color: '#16a34a' },
    no_show:      { label: 'No Show',      bg: '#fef2f2', color: '#dc2626' },
    cancelled:    { label: 'Cancelled',    bg: '#f9fafb', color: '#6b7280' },
    dropped:      { label: 'Dropped',      bg: '#f9fafb', color: '#6b7280' },
  };
  const s = map[status] ?? { label: status, bg: '#f4f1eb', color: '#888' };
  return (
    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0"
      style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

// --- Progress bar ---
export function ProgressBar({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  const C = useC();
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div className="w-full rounded-full overflow-hidden" style={{ height: 6, background: C.pill }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color ?? C.green }}/>
    </div>
  );
}

// --- Deadline note ---
// The days-left countdown for a carousel card's status line, in the same colours the full
// course and VE cards use. Renders nothing once the item is done or has no deadline.
export function DeadlineNote({ deadline, done }: { deadline?: Date | null; done: boolean }) {
  if (!deadline || done) return null;
  // eslint-disable-next-line react-hooks/purity
  const daysLeft = Math.ceil((deadline.getTime() - Date.now()) / 86400000);
  const label = daysLeft < 0 ? 'Overdue' : daysLeft === 0 ? 'Due today' : `${daysLeft}d left`;
  const color = daysLeft < 0 ? '#ef4444' : daysLeft <= 3 ? '#f59e0b' : '#6b7280';
  return (
    <span className="inline-flex flex-shrink-0 items-center gap-1 text-[11px] font-semibold" style={{ color }}>
      <Clock className="h-3 w-3"/>{label}
    </span>
  );
}

// --- Strip server-only fields before handing questions to the client ---
export function stripSqlSolutions(questions: any[] = []) {
  return questions.map(q => {
    if (!q || typeof q !== 'object') return q;
    const { sqlSolution, sqlExpectedResult, ...safeQuestion } = q;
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

// Floating hover preview -- pops out of the hovered card, and back into it on close. The exit
// half only plays where the caller keeps it inside an <AnimatePresence>; everywhere else it
// still pops out on hover and simply unmounts. Open/close timing lives in useHoverPreview
// (lib/use-hover-preview), which the callers drive this from.
export function HoverPreviewCard({ left, top, originX, originY, onEnter, onLeave, width = 320, from = 0.55, ease = [0.16, 1, 0.3, 1], children }: {
  left: number; top: number; originX: number; originY: number;
  onEnter: () => void; onLeave: () => void; width?: number; children: ReactNode;
  /** The size it grows from, as a share of its own. */
  from?: number;
  ease?: [number, number, number, number];
}) {
  // With reduced motion the preview fades in place instead of growing out of the card.
  const reduceMotion = useReducedMotion();
  const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: from };
  // The caller places the popover from an ESTIMATED height, so a taller one -- a path with two
  // rows of path contents, a course with a long description -- ran off the bottom of the screen
  // with its call-to-action clipped. Only the mounted node knows its real height, so top and
  // transform-origin are set here rather than in the style prop: this runs on attach, before
  // the browser paints and before the fade-in, so the placement is right the first time.
  const place = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const available = window.innerHeight - 24;
    // Scrolling is the last resort, for a popover taller than the screen itself. It stays OFF
    // otherwise: a scroll container clips its child's drop shadow, and every preview inside
    // draws its own.
    const overflows = el.offsetHeight > available;
    el.style.maxHeight = overflows ? `${available}px` : '';
    el.style.overflowY = overflows ? 'auto' : '';
    const height = Math.min(el.offsetHeight, available);
    const fittedTop = Math.max(12, Math.min(top, window.innerHeight - height - 12));
    // In the document, not fixed to the screen, so it moves with its card when the page scrolls.
    el.style.top = `${fittedTop + window.scrollY}px`;
    el.style.left = `${left + window.scrollX}px`;
    // Keep the grow animation anchored on the hovered card: the origin moves with the box.
    el.style.transformOrigin = `${originX}px ${Math.max(0, Math.min(originY + (top - fittedTop), height))}px`;
  }, [left, top, originX, originY]);

  return (
    <motion.div
      ref={place}
      data-hover-preview=""
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      initial={hidden}
      animate={{ opacity: 1, scale: 1 }}
      exit={hidden}
      transition={{ duration: reduceMotion ? 0.15 : 0.34, ease }}
      style={{ position: 'absolute', width, zIndex: 200, willChange: 'opacity, transform' }}
    >
      {children}
    </motion.div>
  );
}
