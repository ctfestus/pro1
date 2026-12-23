'use client';

// How free access shows to a learner who has an item only through a promotion: a tag on its card,
// and a line inside it saying when the access ends.

import { useState } from 'react';
import { ClockCountdown, X } from '@phosphor-icons/react';
import { useFreeAccess } from '@/lib/use-free-access';

/** "31 Dec", or "31 December 2026" in full, read as a calendar date with no time zone. */
function day(key: string, full = false) {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: full ? 'long' : 'short', ...(full ? { year: 'numeric' as const } : {}), timeZone: 'UTC',
  });
}

/** On a card's cover, top right. `until` is the item's entry in useFreeAccess: undefined shows nothing. */
export function FreeTag({ until, className = 'top-3' }: { until: string | null | undefined; className?: string }) {
  if (until === undefined) return null;
  return (
    <span className={`absolute right-2 z-[1] whitespace-nowrap rounded-md px-[9px] py-[3px] text-xs leading-[18px] font-bold ${className}`}
      style={{ background: '#ffffff', color: '#15803d' }}>
      {until ? `Free until ${day(until)}` : 'Free'}
    </span>
  );
}

/** Inside the item. Closing it lasts for this visit. */
export function FreeAccessNotice({ id, kind, isDark, className = '' }: {
  id: string | undefined;
  kind: 'course' | 'virtual experience' | 'certification';
  isDark: boolean;
  className?: string;
}) {
  const free = useFreeAccess();
  const [closed, setClosed] = useState(false);
  const until = id ? free[id] : undefined;
  if (!until || closed) return null;
  const red = isDark ? '#FCA5A5' : '#B42318';
  return (
    <div className={`flex items-center gap-[9px] rounded-xl px-3 py-[9px] sm:gap-3 sm:px-4 sm:py-2.5 ${className}`} style={{ background: isDark ? '#40242A' : '#FDE6E3' }}>
      <ClockCountdown weight="duotone" size={20} className="flex-shrink-0" style={{ color: red }} />
      <p className="min-w-0 flex-1 text-[13.5px] font-medium leading-[19px]" style={{ color: isDark ? '#F3F5F8' : '#101828' }}>
        Free access to this {kind} ends on <b style={{ color: red, fontWeight: 700 }}>{day(until, true)}</b>.
      </p>
      {/* A new tab, so work in progress on this page is kept. */}
      <a href="/student#payments" target="_blank" rel="noreferrer"
        className="flex-shrink-0 whitespace-nowrap rounded-[10px] px-[13px] py-[7px] text-[13px] font-semibold transition-opacity hover:opacity-85"
        style={{ background: '#D93025', color: '#ffffff' }}>
        See plans
      </a>
      <button type="button" onClick={() => setClosed(true)} aria-label="Close notice" title="Close"
        className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg transition-opacity hover:opacity-70" style={{ color: isDark ? '#A8B5C2' : '#475467' }}>
        <X weight="bold" size={16} />
      </button>
    </div>
  );
}
