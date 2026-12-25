'use client';

// The student assignment page's details panel (status, deadline, pass mark, type and, for
// scenario assignments, the main action), its one-line form on phones, the graded result, the
// group card and the icon-tiled sections of the brief. Shared by AssignmentDetail and StandardAssignmentPlayer so every
// assignment type reads the same.

import type { ReactNode } from 'react';
import { CalendarDots, CircleNotch, Medal } from '@phosphor-icons/react';
import { DISPLAY_FONT, btnClass, btnStyle } from '@/components/dashboard/subscriptions/ui';
import { hasRichContent } from '@/lib/plain-text';
import { sanitizeRichText } from '@/lib/sanitize';
import type { LIGHT_C } from '@/lib/theme';

type Colors = typeof LIGHT_C;

/** "Mon, 30 Nov" for a plain YYYY-MM-DD date (or an ISO timestamp). */
export function formatDueShort(d: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00` : d);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${weekday}, ${date.getDate()} ${date.toLocaleDateString('en-GB', { month: 'short' })}`;
}

export type AssignmentStatus = { label: string; good: boolean };

/** Where the student's work stands, for the status pill. Green on white once handed in. */
export function assignmentStatus(subStatus: string | undefined, score?: number | null): AssignmentStatus {
  if (subStatus === 'graded') return { label: score != null ? `Graded, ${score}%` : 'Graded', good: true };
  if (subStatus === 'submitted') return { label: 'Submitted', good: true };
  if (subStatus === 'draft') return { label: 'In progress', good: false };
  return { label: 'Not submitted', good: false };
}

export function StatusPill({ status, C }: { status: AssignmentStatus; C: Colors }) {
  return (
    <span className="inline-block text-[12px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap"
      style={status.good
        ? { background: C.card, color: '#16a34a', boxShadow: 'inset 0 0 0 1px rgba(22,163,74,0.28)' }
        : { background: C.pill, color: C.muted }}>
      {status.label}
    </span>
  );
}

export type DetailRow = { icon: ReactNode; label: string; value: ReactNode };

/** The left panel: a white sticky card with the status, then label and value rows. */
export function DetailsPanel({ status, rows, cover, children, C }: { status: AssignmentStatus; rows: DetailRow[]; cover?: ReactNode; children?: ReactNode; C: Colors }) {
  return (
    <aside className="rounded-xl p-4 sticky top-3 self-start" style={{ background: C.card }}>
      {cover}
      <StatusPill status={status} C={C} />
      <div className="grid gap-3 mt-3.5">
        {rows.map(row => (
          <div key={row.label} className="flex items-start gap-2.5">
            <span className="mt-0.5 flex-shrink-0 text-[18px]" style={{ color: C.faint }}>{row.icon}</span>
            <div className="min-w-0">
              <p className="text-[12px]" style={{ color: C.faint }}>{row.label}</p>
              <div className="text-[14px] font-bold break-words" style={{ color: C.text }}>{row.value}</div>
            </div>
          </div>
        ))}
      </div>
      {children}
    </aside>
  );
}

/** Phones: the details as one short line above the brief. */
export function DetailsLine({ status, due, passMark, C }: { status: AssignmentStatus; due?: string | null; passMark?: number | null; C: Colors }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
      <StatusPill status={status} C={C} />
      {due && (
        <span className="inline-flex items-center gap-1.5 text-[13px]" style={{ color: C.muted }}>
          <CalendarDots weight="duotone" className="w-4 h-4" style={{ color: C.faint }} /> Due {formatDueShort(due)}
        </span>
      )}
      {passMark != null && (
        <span className="inline-flex items-center gap-1.5 text-[13px]" style={{ color: C.muted }}>
          <Medal weight="duotone" className="w-4 h-4" style={{ color: C.faint }} /> Pass {passMark}%
        </span>
      )}
    </div>
  );
}

/** A 36px tile with a dark icon on the brand tint. Colour is kept for meaning, not icons. */
export function IconTile({ icon, C }: { icon: ReactNode; C: Colors }) {
  return (
    <span className="grid place-items-center flex-shrink-0 rounded-lg text-[19px]" style={{ width: 36, height: 36, background: `${C.cta}17`, color: C.text }}>
      {icon}
    </span>
  );
}

/** One section of the brief: a tile, a bold label, then its content. Divided by a thin line. */
export function BriefSection({ icon, label, children, first, C }: { icon: ReactNode; label: string; children: ReactNode; first?: boolean; C: Colors }) {
  return (
    <div className="grid gap-3 py-3.5" style={{ gridTemplateColumns: '36px minmax(0,1fr)', borderTop: first ? undefined : `1px solid ${C.divider}`, paddingTop: first ? 4 : undefined }}>
      <IconTile icon={icon} C={C} />
      <div className="min-w-0">
        <p className="font-bold mb-0.5 text-[14px]" style={{ color: C.text }}>{label}</p>
        <div style={{ color: C.muted }}>{children}</div>
      </div>
    </div>
  );
}

/** A graded submission: the score against the pass mark, beside the instructor's feedback. */
export function ResultCard({ score, passMark, feedback, onResubmit, busy, error, C }: {
  score: number | null; passMark: number; feedback?: string | null; C: Colors;
  /** Offered only when the learner may revise a failed submission. */
  onResubmit?: () => void; busy?: boolean; error?: string;
}) {
  const passed = score != null && score >= passMark;
  const color = score == null ? C.text : passed ? '#16a34a' : '#ef4444';
  const hasFeedback = hasRichContent(feedback);
  return (
    <section className="rounded-xl p-5 sm:p-6 mb-4 grid gap-6 min-[900px]:gap-9 min-[900px]:grid-cols-[220px_minmax(0,1fr)]" style={{ background: C.card }}>
      <div>
        <h2 className="text-[20px] leading-7 font-bold" style={{ color, fontFamily: DISPLAY_FONT }}>{score == null ? 'Graded' : passed ? 'Passed' : 'Not passed'}</h2>
        {score != null && <>
          <p className="mt-1 text-[48px] leading-[56px] font-bold" style={{ color: C.text }}>{score}%</p>
          <div role="img" aria-label={`${score}%, pass mark ${passMark}%`} className="relative mt-3 h-2 rounded" style={{ background: C.pill }}>
            <div className="h-full rounded" style={{ width: `${Math.min(100, score)}%`, background: color }} />
            <span className="absolute -top-1 h-4 w-0.5" style={{ left: `${passMark}%`, background: C.text }} />
          </div>
          <p className="mt-2.5 text-[13px]" style={{ color: C.muted }}>Pass mark {passMark}%</p>
        </>}
      </div>
      {(hasFeedback || onResubmit) && (
        <div className="min-w-0">
          {hasFeedback && <>
            <h2 className="text-[17px] leading-6 font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>Instructor feedback</h2>
            <div className="rich-content mt-2 text-[15px]" style={{ color: C.muted }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(feedback as string) }} />
          </>}
          {onResubmit && (
            <button type="button" onClick={onResubmit} disabled={busy} className={`${btnClass} ${hasFeedback ? 'mt-5' : ''}`} style={{ background: C.cta, color: C.ctaText }}>
              {busy && <CircleNotch weight="bold" className="w-4 h-4 animate-spin" />}Revise and resubmit
            </button>
          )}
          {error && <p role="alert" className="mt-3 text-[13px]" style={{ color: '#ef4444' }}>{error}</p>}
        </div>
      )}
    </section>
  );
}

export type GroupPerson = { id: string; name: string; avatar?: string | null; leader?: boolean; me?: boolean };

/** The learner's group, with the way into its channel. */
export function GroupCard({ people, onOpenChannel, C }: { people: GroupPerson[]; onOpenChannel: () => void; C: Colors }) {
  return (
    <section className="rounded-xl p-4" style={{ background: C.card }}>
      <h2 className="text-[15px] font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>Your group</h2>
      <ul className="mt-3 grid gap-3">
        {people.map(person => (
          <li key={person.id} className="flex items-center gap-3">
            <span className="grid h-9 w-9 flex-shrink-0 place-items-center overflow-hidden rounded-full text-[13px] font-bold" style={{ background: C.pill, color: C.text }}>
              {person.avatar ? <img src={person.avatar} alt="" className="h-full w-full object-cover" /> : (person.name[0] ?? '?').toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 break-words text-[14px] font-medium" style={{ color: C.text }}>{person.name}{person.me ? ' (you)' : ''}</span>
            {person.leader && <span className="text-[13px]" style={{ color: C.muted }}>Leader</span>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOpenChannel} className={`${btnClass} mt-4 w-full`} style={btnStyle('sec', C)}>Open group channel</button>
    </section>
  );
}

/** The assignment page while it loads: the details panel with its cover, then the brief. */
export function AssignmentPageSkeleton({ C }: { C: Colors }) {
  const block = (cls: string) => <div className={`animate-pulse rounded ${cls}`} style={{ background: C.skeleton }} />;
  return (
    <div aria-busy="true">
      <span className="sr-only">Loading assignment</span>
      <div className="mb-4">{block('h-8 w-28 rounded-[10px]')}</div>
      <div className="grid gap-[18px] min-[900px]:grid-cols-[260px_minmax(0,1fr)]">
        <div className="self-start rounded-xl p-4 grid gap-3.5" style={{ background: C.card }}>
          {block('aspect-video w-full rounded-[10px]')}
          {block('h-6 w-24 rounded-full')}
          {[0, 1, 2].map(i => <div key={i} className="grid gap-1.5">{block('h-3 w-2/5')}{block('h-4 w-3/5')}</div>)}
          {block('h-10 w-full rounded-[10px]')}
        </div>
        <div className="min-w-0 self-start rounded-xl px-6 py-6 grid gap-5" style={{ background: C.card }}>
          {block('h-7 w-1/2')}
          <div className="grid gap-2">{block('h-4 w-full')}{block('h-4 w-full')}{block('h-4 w-3/4')}</div>
          {[0, 1].map(i => <div key={i} className="flex gap-4">{block('h-8 w-8 flex-shrink-0 rounded-full')}<div className="flex-1 grid gap-2">{block('h-4 w-1/3')}{block('h-4 w-4/5')}</div></div>)}
        </div>
      </div>
    </div>
  );
}
