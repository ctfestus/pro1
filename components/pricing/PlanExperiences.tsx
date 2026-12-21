'use client';

import Link from 'next/link';
import { ArrowRight, Clock } from '@phosphor-icons/react';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { landingHref } from '@/lib/landing-href';
import { toPlainText } from '@/lib/plain-text';
import { useToolIcons } from '@/lib/use-tool-icons';
import { FOCUS, H2, INK, SECTION, SHADOW, SUB, TEXT } from '@/components/pricing/style';

const SHOWN = 3;

/** The first number in "4-5 hours"; anything not in hours sorts last. */
function hours(item: ProgrammeItem): number {
  const match = /^\s*(\d+(?:\.\d+)?).*hour/i.exec(item.duration ?? '');
  return match ? Number(match[1]) : Infinity;
}

/** Up to three virtual experiences, the shortest first, with a link to all of them. */
export function PlanExperiences({ items, title, user, hFont }: {
  items: ProgrammeItem[]; title: string; user: unknown; hFont?: string;
}) {
  const toolIcon = useToolIcons();
  const shown = [...items].sort((a, b) => (hours(a) === hours(b) ? 0 : hours(a) - hours(b))).slice(0, SHOWN);
  const viewAll = (className: string) => items.length > SHOWN && (
    <Link href="/virtual-experiences" className={`group min-h-11 items-center gap-2 font-bold whitespace-nowrap ${FOCUS} ${className}`} style={{ color: INK }}>
      View all virtual experiences
      <ArrowRight size={16} weight="bold" aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" />
    </Link>
  );

  return (
    <section className={SECTION}>
      <div className="flex items-end justify-between gap-10">
        <div>
          <h2 className={H2} style={{ color: INK, fontFamily: hFont }}>{title}</h2>
          <p className={SUB} style={{ color: TEXT }}>Realistic work projects. You take on a job role, receive a brief and a dataset, and report to a manager.</p>
        </div>
        {viewAll('hidden min-[900px]:inline-flex')}
      </div>
      {/* A sideways row on a phone, with room below for the shadows inside the scroller. */}
      <div className="-mx-6 mt-4 -mb-9 grid auto-cols-[272px] grid-flow-col gap-3 overflow-x-auto px-6 pt-2 pb-10 min-[900px]:mx-0 min-[900px]:mt-7 min-[900px]:mb-0 min-[900px]:grid-flow-row min-[900px]:auto-cols-auto min-[900px]:grid-cols-3 min-[900px]:gap-5 min-[900px]:overflow-visible min-[900px]:p-0">
        {shown.map(item => (
          <Link key={item.id} href={landingHref(item, user)} className={`flex flex-col overflow-hidden rounded-xl bg-white ${FOCUS}`} style={{ boxShadow: SHADOW }}>
            <span className="block aspect-[16/10] w-full" style={{ background: '#EEF1F5' }}>
              {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className="block h-full w-full object-cover" />}
            </span>
            <span className="flex flex-1 flex-col gap-1.5 p-5">
              <h3 className="text-lg leading-6 font-bold" style={{ color: INK, fontFamily: hFont }}>{item.role || item.title}</h3>
              {item.company && <span className="text-sm leading-5" style={{ color: TEXT }}>{item.company}</span>}
              <span className="mt-1.5 mb-4 line-clamp-4 text-[15px] leading-[22px]" style={{ color: '#344054' }}>{toPlainText(item.description)}</span>
              <span className="mt-auto flex min-h-6 items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: TEXT }}>
                  {item.duration && <><Clock size={18} weight="duotone" aria-hidden="true" />{item.duration}</>}
                </span>
                <span className="flex gap-2">
                  {(item.tools ?? []).slice(0, 3).map(tool => {
                    const icon = toolIcon(tool);
                    return icon && <img key={tool} src={icon} alt={tool} className="h-6 w-6 object-contain" />;
                  })}
                </span>
              </span>
            </span>
          </Link>
        ))}
      </div>
      {viewAll('relative mt-3 inline-flex min-[900px]:hidden')}
    </section>
  );
}
