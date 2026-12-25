'use client';

// One assignment in the learner's list: its cover, title, deadline, status and action on a row.

import { useState } from 'react';
import type { Icon } from '@phosphor-icons/react';
import { Pill } from '@/components/dashboard/subscriptions/ui';
import { TAG_COLOR, type LearningCardStatus, type LearningCardTag } from '@/components/student/learning-card';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { DARK_C, type LIGHT_C } from '@/lib/theme';

const ROW = 'grid items-center gap-x-4 gap-y-3 rounded-xl p-3 sm:px-4 grid-cols-[96px_minmax(0,1fr)] min-[900px]:grid-cols-[128px_minmax(0,1fr)_140px_128px_112px] shadow-[0_1px_2px_rgba(16,24,40,0.06),0_8px_24px_-12px_rgba(16,24,40,0.18)]';

export function AssignmentRow({ C, cover, FallbackIcon, title, subtitle, due, note, status, action, quiet, onOpen }: {
  C: typeof LIGHT_C; cover?: string | null; FallbackIcon: Icon; title: string; subtitle?: string;
  due?: string; note?: LearningCardTag | null; status: LearningCardStatus; action: string; quiet: boolean; onOpen: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const noteColor = !note || note.tone === 'muted' ? C.muted : C.page === DARK_C.page && note.tone === 'amber' ? '#fbbf24' : TAG_COLOR[note.tone];
  return (
    <article className={`group cursor-pointer ${ROW}`} style={{ background: C.card }} onClick={onOpen}>
      <div className="aspect-video overflow-hidden rounded-lg" style={{ background: C.pill }}>
        {cover && !failed
          ? <img src={resolveCoverUrl(cover)} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.07]" />
          : <span className="grid h-full w-full place-items-center" style={{ color: C.faint }}><FallbackIcon className="h-7 w-7" /></span>}
      </div>
      <div className="min-w-0">
        <h3 className="text-[16px] leading-[22px] font-bold break-words" style={{ color: C.text }}>
          <button type="button" className="text-left" onClick={e => { e.stopPropagation(); onOpen(); }}>{title}</button>
        </h3>
        {subtitle && <p className="mt-0.5 text-[13px]" style={{ color: C.muted }}>{subtitle}</p>}
      </div>
      <div className="max-[899px]:col-span-2 max-[899px]:flex max-[899px]:flex-wrap max-[899px]:gap-x-3 empty:hidden">
        {due && <p className="text-[14px] font-semibold" style={{ color: C.text }}>{due}</p>}
        {note && <p className="text-[13px] max-[899px]:leading-[21px]" style={{ color: noteColor }}>{note.label}</p>}
      </div>
      <div className="max-[899px]:col-span-2 flex items-center justify-between gap-3 min-[900px]:contents">
        <span><Pill tone={status.tone} dot={status.tone === 'good'} C={C}>{status.label}</Pill></span>
        <button type="button" aria-label={`${action} ${title}`} onClick={e => { e.stopPropagation(); onOpen(); }}
          className="inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
          style={quiet ? { background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.divider}` } : { background: DARK_C.cta, color: '#ffffff' }}>{action}</button>
      </div>
    </article>
  );
}

/** The list while it loads: the filters, a heading and the rows. */
export function AssignmentRowsSkeleton({ C }: { C: typeof LIGHT_C }) {
  const block = (cls: string) => <div className={`animate-pulse ${cls}`} style={{ background: C.skeleton }} />;
  return (
    <div aria-busy="true">
      <div className="flex gap-2">{['w-12', 'w-16', 'w-24', 'w-20'].map(w => <div key={w}>{block(`h-9 rounded-lg ${w}`)}</div>)}</div>
      <div className="mt-6">{block('h-5 w-16 rounded')}</div>
      <div className="mt-3 grid gap-3">
        {[0, 1, 2].map(i => (
          <div key={i} className={ROW} style={{ background: C.card }}>
            {block('aspect-video rounded-lg')}
            <div className="space-y-2">{block('h-4 w-3/5 rounded')}{block('h-3 w-2/5 rounded')}</div>
            <div className="max-[899px]:col-span-2 space-y-2">{block('h-4 w-24 rounded')}{block('h-3 w-16 rounded')}</div>
            <div className="max-[899px]:col-span-2 flex items-center justify-between min-[900px]:contents">{block('h-6 w-20 rounded-full')}{block('h-10 w-24 rounded-xl')}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
