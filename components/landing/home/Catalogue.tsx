'use client';

/** The home page's look at the catalogue: tools, courses, learning paths and virtual experiences. */
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, CheckCircle, Clock, MonitorPlay } from '@phosphor-icons/react';
import { LevelBars } from '@/components/CataloguePreview';
import { VideoBadge, WatchVideoButton } from '@/components/CoverVideoPlayer';
import { useLandingPreview } from '@/components/landing/ProgrammeCard';
import { Heading } from '@/components/landing/home/shared';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { firstOfEach, topTools } from '@/lib/home-catalogue';
import { landingHref } from '@/lib/landing-href';
import { groupByField } from '@/lib/landing-nav';
import { toPlainText } from '@/lib/plain-text';
import { useToolIcons } from '@/lib/use-tool-icons';

const BLUE = '#3E93FF';
const SHOWN = 3;

function Cover({ item, shape }: { item: ProgrammeItem; shape: string }) {
  return (
    <span className={`relative block w-full ${shape}`} style={{ background: 'var(--chip)' }}>
      {item.imageUrl
        ? <img src={item.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: item.type === 'path' ? 'center 30%' : undefined }} />
        : <span className="absolute inset-0 grid place-items-center" style={{ color: 'var(--faint)' }}><MonitorPlay size={40} weight="duotone" aria-hidden="true" /></span>}
      {item.type === 've' && item.category && (
        <span className="absolute left-0 top-3.5 max-w-[80%] truncate px-3 text-[13px] leading-[26px] font-bold" style={{ background: '#F5D77A', color: '#3D2E00' }}>{item.category}</span>
      )}
      {/* A course's video plays in its hover preview; the other cards have none, so they get a button. */}
      {item.coverVideo && (item.type === 'course' ? <VideoBadge video={item.coverVideo} /> : <span className="absolute bottom-2 left-3 z-10"><WatchVideoButton video={item.coverVideo} /></span>)}
    </span>
  );
}

/** The tools the catalogue teaches most, each with its logo. */
export function ToolsRow({ programmes }: { programmes: ProgrammeItem[] }) {
  const toolIcon = useToolIcons();
  const tools = topTools(programmes, name => !!toolIcon(name));
  if (tools.length < 3) return null;
  return (
    <section aria-label="Tools you will learn" className="hp-w pt-11">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
        <p className="text-[17px]" style={{ color: 'var(--text)' }}>Learn the tools that employers ask for</p>
        <div className="flex flex-wrap gap-x-10 gap-y-[18px]">
          {tools.map(tool => (
            <span key={tool} className="inline-flex items-center gap-2.5 text-lg font-bold">
              <img src={toolIcon(tool)} alt="" className="h-7 w-7 object-contain" />{tool}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/** It stays still under the pointer: its preview grows out of it instead. */
function CourseCard({ item, user, font }: { item: ProgrammeItem; user: unknown; font?: string }) {
  const toolIcon = useToolIcons();
  const tags = item.tags ?? [];
  const icon = (item.tools ?? []).map(toolIcon).find(Boolean) ?? toolIcon(item.category ?? '');
  return (
    <Link href={landingHref(item, user)} className="hp-lift still h-full">
      <Cover item={item} shape="aspect-video" />
      <span className="flex flex-1 flex-col gap-3 px-5 pt-[18px] pb-5">
        <h3 className="text-[19px] leading-[25px] font-bold" style={{ fontFamily: font }}>{item.title}</h3>
        {item.partnerName && (
          <span className="flex items-center gap-2 text-sm leading-5" style={{ color: 'var(--text)' }}>
            {item.partnerLogoUrl && <img src={item.partnerLogoUrl} alt="" className="h-4 w-4 object-contain" />}Offered by {item.partnerName}
          </span>
        )}
        <span className="mt-auto grid gap-3">
          {tags.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              {tags.slice(0, SHOWN).map(tag => <span key={tag} className="hp-chip h-[26px] px-2.5 text-[13px]">{tag}</span>)}
              {tags.length > SHOWN && <span className="hp-chip h-[26px] px-2.5 text-[13px]">+{tags.length - SHOWN}</span>}
            </span>
          )}
          <span className="flex min-h-[22px] items-center justify-between gap-2 text-sm leading-5" style={{ color: 'var(--text)' }}>
            {item.level
              ? <span className="inline-flex items-center gap-[7px]"><LevelBars level={item.level} color="var(--ink)" track="var(--track)" />{item.level}</span>
              : <span>{item.category}</span>}
            {icon && <img src={icon} alt="" className="h-[22px] w-[22px] object-contain" />}
          </span>
        </span>
      </span>
    </Link>
  );
}

/** Three courses at first, one from each category; a category's tab shows every course in it. */
export function HomeCourses({ courses, user, font, bodyFont, isDark }: { courses: ProgrammeItem[]; user: unknown; font?: string; bodyFont?: string; isDark: boolean }) {
  const [tab, setTab] = useState('Featured');
  const { openHover, scheduleClose, portal } = useLandingPreview({ user, isDark, font: bodyFont, headingFont: font });
  const groups = groupByField(courses, 'category');
  const shown = groups.find(([name]) => name === tab)?.[1] ?? firstOfEach(courses, SHOWN);
  return (
    <section id="section-courses" className="hp-w hp-s">
      <Heading title="Courses" sub="Short video lessons with exercises that let you practice each skill." font={font} link={{ href: '/courses', label: 'View all courses' }} />
      {groups.length > 1 && (
        <div role="group" aria-label="Filter courses" className="mt-7 flex flex-wrap gap-2">
          {['Featured', ...groups.map(([name]) => name)].map(name => {
            const on = name === tab;
            return (
              <button key={name} type="button" aria-pressed={on} onClick={() => setTab(name)} className="min-h-11 rounded-lg px-[18px] font-bold transition-colors"
                style={on ? { background: BLUE, color: '#FFFFFF' } : { color: 'var(--text)', boxShadow: 'inset 0 0 0 1px var(--edge)' }}>{name}</button>
            );
          })}
        </div>
      )}
      <div key={tab} className="hp-three tight hp-up" style={{ marginTop: 24 }}>
        {shown.map(item => (
          <div key={item.id} className="min-w-0" onMouseEnter={e => openHover(item, e.currentTarget)} onMouseLeave={scheduleClose}>
            <CourseCard item={item} user={user} font={font} />
          </div>
        ))}
      </div>
      {portal}
    </section>
  );
}

export function HomePaths({ paths, user, font }: { paths: ProgrammeItem[]; user: unknown; font?: string }) {
  const toolIcon = useToolIcons();
  return (
    <section id="section-paths" className="hp-w hp-s">
      <Heading title="Choose a learning path" sub="Each path takes you from the basics to a job-ready skill, one course at a time." font={font}
        link={{ href: '/learning-paths', label: 'View all learning paths' }} />
      <div className="hp-three">
        {paths.slice(0, SHOWN).map(path => {
          const icon = (path.tools ?? []).map(toolIcon).find(Boolean);
          const description = toPlainText(path.description);
          return (
            <Link key={path.id} href={landingHref(path, user)} className="hp-lift">
              <Cover item={path} shape="aspect-[16/10]" />
              <span className="flex flex-1 flex-col p-6">
                <span className="flex items-center gap-3">
                  {icon && <img src={icon} alt="" className="h-8 w-8 flex-none object-contain" />}
                  <h3 className="text-xl leading-[26px] font-bold" style={{ fontFamily: font }}>{path.title}</h3>
                </span>
                {description && <span className="mt-3 line-clamp-3" style={{ color: 'var(--text)' }}>{description}</span>}
                <span className="hp-mv mt-auto inline-flex items-center gap-2 pt-[18px] font-bold">View path<ArrowRight size={16} weight="bold" aria-hidden="true" /></span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function HomeExperiences({ items, user, font }: { items: ProgrammeItem[]; user: unknown; font?: string }) {
  const toolIcon = useToolIcons();
  return (
    <section id="section-ves" className="hp-w hp-s">
      <Heading title="Virtual experiences" sub="Take on a job role and complete a full project, from the first brief to the final report." font={font}
        link={{ href: '/virtual-experiences', label: 'View all virtual experiences' }} />
      <div className="hp-three">
        {firstOfEach(items, SHOWN).map(item => (
          // The button's link covers the whole card, so a click anywhere opens the experience.
          <article key={item.id} className="hp-lift relative">
            <Cover item={item} shape="aspect-video" />
            <div className="flex flex-1 flex-col px-6 pt-[22px] pb-6">
              <h3 className="text-[21px] leading-[27px] font-bold" style={{ fontFamily: font }}>{item.role || item.title}</h3>
              {item.company && <p className="mt-0.5 text-[15px] leading-[22px]" style={{ color: 'var(--faint)' }}>{item.company}</p>}
              {item.outcomes?.length ? <>
                <p className="mt-[18px] text-[15px] leading-[22px] font-bold">What you will do</p>
                <ul className="mt-2.5 mb-5 grid gap-2 text-[15px] leading-[22px]" style={{ color: 'var(--body)' }}>
                  {item.outcomes.map(outcome => (
                    <li key={outcome} className="flex gap-2.5"><CheckCircle size={20} weight="fill" aria-hidden="true" className="mt-px flex-none" style={{ color: '#16A34A' }} />{outcome}</li>
                  ))}
                </ul>
              </> : <p className="mt-3 mb-5 line-clamp-4 text-[15px] leading-[22px]" style={{ color: 'var(--body)' }}>{toPlainText(item.description)}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-2 py-3.5 text-sm leading-5" style={{ borderTop: '1px solid var(--line)', color: 'var(--text)' }}>
                {(item.tools ?? []).slice(0, SHOWN).map(tool => {
                  const icon = toolIcon(tool);
                  return <span key={tool} className="inline-flex items-center gap-[7px]">{icon && <img src={icon} alt="" className="h-5 w-5 object-contain" />}{tool}</span>;
                })}
                {item.duration && <span className="ml-auto inline-flex items-center gap-1.5"><Clock size={19} weight="duotone" aria-hidden="true" />{item.duration}</span>}
              </div>
              <Link href={landingHref(item, user)} className="hp-btn mt-1 w-full after:absolute after:inset-0" style={{ background: BLUE, color: '#FFFFFF', minHeight: 48, fontSize: 16 }}>
                View experience<ArrowRight size={16} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
