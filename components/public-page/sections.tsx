'use client';

/** The sections a public course, learning path or virtual experience page is made of. */
import { useState } from 'react';
import Link from 'next/link';
import { Briefcase, CaretDown, Certificate, Medal, MonitorPlay, Trophy, UserCircle } from '@phosphor-icons/react';
import { LessonIcon } from '@/components/lesson/LessonIcon';
import { FitTags, ToolLogos } from '@/components/CardMeta';
import { InstructorLinks } from '@/components/books/store/InstructorLinks';
import { initials } from '@/components/books/store/card-style';
import { LinkedInIcon } from '@/components/LinkedInIcon';
import { guideRole, type GuideSnapshot } from '@/components/ve/guide';
import { outcomeIcon } from '@/lib/lesson-icons';
import { useToolIcons } from '@/lib/use-tool-icons';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import { contentPath } from '@/lib/content-link';
import { toPlainText } from '@/lib/plain-text';
import type { StoreInstructor } from '@/lib/books/store';

const clean = (list: unknown): string[] => [...new Set((Array.isArray(list) ? list : []).map(item => String(item ?? '').trim()).filter(Boolean))];

/** Each outcome on its own card, with the icon the author chose or one picked from its words. */
export function Outcomes({ outcomes, icons }: { outcomes: string[]; icons?: Record<string, string> }) {
  return (
    <ul className="dp-outs">
      {outcomes.map((outcome, i) => (
        <li key={i}><span className="dp-disc"><LessonIcon name={outcomeIcon(outcome, icons)} size={24} /></span><span>{outcome}</span></li>
      ))}
    </ul>
  );
}

/** Tools are typed by hand, so "power bi" is shown as "Power BI"; any capitals typed are kept. */
export const toolLabel = (tool: string) => (tool === tool.toLowerCase()
  ? tool.replace(/[a-z]+/g, word => (word.length <= 3 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
  : tool);

export function ToolsAndTopics({ tools, topics }: { tools?: string[]; topics?: string[] }) {
  const toolIcon = useToolIcons();
  const toolList = clean(tools);
  const topicList = clean(topics);
  if (!toolList.length && !topicList.length) return null;
  return (
    <div className="dp-meta">
      {toolList.length > 0 && (
        <div>
          <b>Tools</b>
          {toolList.map(tool => <span key={tool} className="dp-tool">{toolIcon(tool) && <img src={toolIcon(tool)} alt="" />}{toolLabel(tool)}</span>)}
        </div>
      )}
      {topicList.length > 0 && <div><b>Topics</b>{topicList.map(topic => <span key={topic} className="dp-tag">{topic}</span>)}</div>}
    </div>
  );
}

export interface OutlineGroup {
  id: string;
  title?: string;
  description?: string;
  lessons?: { id: string; title?: string }[];
}

/** A course's sections or an experience's modules, folded; the numbers run on through every one. */
export function Outline({ heading, groups }: { heading: string; groups: OutlineGroup[] }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups.slice(0, 1).map(group => group.id)));
  const allOpen = groups.every(group => open.has(group.id));
  const toggle = (id: string) => setOpen(prev => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const firstNumber = groups.map((_, i) => groups.slice(0, i).reduce((sum, group) => sum + (group.lessons?.length ?? 0), 0) + 1);

  return (
    <>
      <div className="dp-headrow">
        <h2>{heading}</h2>
        {groups.length > 1 && (
          <button type="button" className="dp-all" onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map(group => group.id)))}>
            {allOpen ? 'Close all' : 'Open all'}
          </button>
        )}
      </div>
      <div className="dp-outline">
        {groups.map((group, gi) => {
          const lessons = group.lessons ?? [];
          const shown = !group.title || open.has(group.id);
          const about = toPlainText(group.description ?? '');
          return (
            <div key={group.id}>
              {group.title && (
                <button type="button" className="dp-group" aria-expanded={shown} onClick={() => toggle(group.id)}>
                  <span>{group.title}</span><CaretDown weight="bold" size={18} aria-hidden="true" />
                </button>
              )}
              {shown && about && <p className="dp-groupnote">{about}</p>}
              {shown && lessons.length > 0 && (
                <ol className={`dp-lessons ${group.title ? '' : 'dp-plain'}`}>
                  {lessons.map((lesson, li) => (
                    <li key={lesson.id}>
                      <span className="dp-lrail"><span className="dp-lnum">{firstNumber[gi] + li}</span>{li < lessons.length - 1 && <i aria-hidden="true" />}</span>
                      <span>{lesson.title}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Photo({ src, name }: { src?: string | null; name: string }) {
  // Some photos are other sites' URLs, so one can go missing: fall back to initials.
  const [failed, setFailed] = useState(false);
  return src && !failed
    ? <img className="dp-photo" src={resolveCoverUrl(src)} alt={name} onError={() => setFailed(true)} />
    : <span className="dp-photo" aria-hidden="true">{initials(name)}</span>;
}

export function Instructor({ instructor, heading = 'Your instructor' }: { instructor: StoreInstructor; heading?: string }) {
  return (
    <>
      <h2>{heading}</h2>
      <div className="dp-person">
        <Photo src={instructor.avatar} name={instructor.name} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3>{instructor.name}</h3>
          {instructor.bio && <p style={{ margin: '6px 0 0', color: 'var(--muted)', textWrap: 'pretty', whiteSpace: 'pre-line' }}>{instructor.bio}</p>}
          {instructor.links.length > 0 && <InstructorLinks name={instructor.name} links={instructor.links} plain />}
        </div>
      </div>
    </>
  );
}

/** The real professional who plays the manager in an experience. */
export function Manager({ guide }: { guide: GuideSnapshot }) {
  const role = guideRole(guide);
  // guide_snapshot is jsonb, so expertise is only a string[] by convention.
  const expertise = clean(guide.expertise).slice(0, 4);
  return (
    <>
      <h2>Your manager</h2>
      <div className="dp-mgr">
        <Photo src={guide.profilePhotoUrl} name={guide.fullName} />
        <div style={{ minWidth: 0 }}>
          <div className="dp-headrow" style={{ gap: 12 }}>
            <h3>{guide.fullName}</h3>
            {guide.linkedinUrl && (
              <a href={guide.linkedinUrl} target="_blank" rel="noopener noreferrer" className="dp-ico" style={{ margin: '-9px -12px -9px 0', flex: 'none', color: '#0A66C2' }}
                aria-label={`Open the LinkedIn profile of ${guide.fullName}`} title="LinkedIn"><LinkedInIcon style={{ width: 20, height: 20 }} /></a>
            )}
          </div>
          {role && <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: '23px', color: 'var(--muted)', textWrap: 'pretty' }}>{role}</p>}
        </div>
        {(guide.bio || expertise.length > 0) && (
          <div className="dp-bio">
            {guide.bio && <p style={{ margin: 0, lineHeight: '25px', color: 'var(--body)', textWrap: 'pretty' }}>{guide.bio}</p>}
            {expertise.length > 0 && <div style={{ marginTop: guide.bio ? 14 : 0, display: 'flex', flexWrap: 'wrap', gap: 6 }}>{expertise.map(tag => <span key={tag} className="dp-tag">{tag}</span>)}</div>}
          </div>
        )}
      </div>
    </>
  );
}

export function Skills({ skills }: { skills: string[] }) {
  return <ul className="dp-skills">{clean(skills).map(skill => <li key={skill}>{skill}</li>)}</ul>;
}

export function Audience({ who }: { who: string[] }) {
  return <ul className="dp-who">{clean(who).map(person => <li key={person}><UserCircle size={24} />{person}</li>)}</ul>;
}

export interface PathStep {
  id: string;
  slug?: string | null;
  title: string;
  description?: string | null;
  cover_image?: string | null;
  content_type?: string | null;
  tags?: string[];
  tools?: string[];
}

/** Under a step's title: its tags and tools, as on its card, or its description when it has neither. */
function StepDetails({ item: { tags = [], tools = [], description } }: { item: PathStep }) {
  if (!tags.length && !tools.length) {
    const about = toPlainText(description ?? '');
    return about ? <span className="dp-two">{about}</span> : null;
  }
  return (
    <div className="dp-stepmeta">
      {tags.length > 0 && <FitTags tags={tags} chip="dp-tag" />}
      {tools.length > 0 && <ToolLogos tools={tools} muted="var(--muted)" />}
    </div>
  );
}

/** A path's items in order on a dashed line. Only an item with a public page of its own is a link. */
function Steps({ items, publicIds, from = 1, certificate }: { items: PathStep[]; publicIds: Set<string>; from?: number; certificate: boolean }) {
  return (
    <ol className="dp-steps">
      {items.map((item, i) => {
        const TypeIcon = item.content_type === 'certification' ? Certificate : item.content_type === 'virtual_experience' ? Briefcase : MonitorPlay;
        const body = (
          <>
            {item.cover_image ? <img src={resolveCoverUrl(item.cover_image)} alt="" loading="lazy" /> : <span className="dp-medal"><TypeIcon size={36} /></span>}
            <div style={{ minWidth: 0 }}>
              <span className="dp-steptitle">{item.title}</span>
              <StepDetails item={item} />
            </div>
          </>
        );
        return (
          <li key={item.id} className="dp-step">
            <span className="dp-rail"><span className="dp-num">{from + i}</span>{(certificate || i < items.length - 1) && <i aria-hidden="true" />}</span>
            {publicIds.has(item.id) ? <Link href={contentPath(item)} className="dp-stepcard">{body}</Link> : <div className="dp-stepcard">{body}</div>}
          </li>
        );
      })}
      {certificate && (
        <li className="dp-step">
          <span className="dp-rail"><span className="dp-num" style={{ background: '#F5D77A', color: '#3D2E00' }}><Trophy weight="fill" size={18} /></span></span>
          <div className="dp-stepcard dp-finish">
            <span className="dp-medal"><Medal size={56} /></span>
            <span style={{ minWidth: 0 }}>
              <span className="dp-steptitle">Path certificate</span>
              <span className="dp-two" style={{ WebkitLineClamp: 'unset', color: 'var(--body)' }}>Finish every course in this path to earn a certificate that anyone can verify.</span>
            </span>
          </div>
        </li>
      )}
    </ol>
  );
}

/**
 * The path step by step. One with specializations shows the core everyone takes, then the
 * specializations to choose from: no learner takes every item.
 */
export function PathSteps({ core, items, specializations, optional, publicIds }: {
  core: PathStep[];
  items: PathStep[];
  specializations: { name: string; description: string | null; itemIds: string[] }[];
  /** The path can be completed with the core alone. */
  optional: boolean;
  publicIds: Set<string>;
}) {
  const [picked, setPicked] = useState(0);
  if (!specializations.length) {
    return (
      <>
        <h2>Your path, step by step</h2>
        <p className="dp-text">Take the courses in this order. Each one builds on the one before it.</p>
        <Steps items={core} publicIds={publicIds} certificate />
      </>
    );
  }
  const chosen = specializations[picked];
  return (
    <>
      <h2>Core courses</h2>
      <p className="dp-text">Everyone takes these first, then picks a specialization.</p>
      <Steps items={core} publicIds={publicIds} certificate={false} />
      <h2 style={{ marginTop: 40 }}>{optional ? 'Then choose a specialization, if you want one' : 'Then choose your specialization'}</h2>
      <p className="dp-text">
        {optional
          ? 'Take your expertise further with learning tailored to your field, or choose Core only and complete the path with the core.'
          : 'Take your expertise further with learning tailored to your field. You pick one when you start the path.'}
      </p>
      <div role="tablist" aria-label="Specializations" style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {specializations.map((spec, i) => (
          <button key={spec.name} type="button" role="tab" aria-selected={i === picked} className="dp-choice" onClick={() => setPicked(i)}>{spec.name}</button>
        ))}
      </div>
      {chosen.description && <p className="dp-text">{chosen.description}</p>}
      <Steps key={picked} items={items.filter(item => chosen.itemIds.includes(item.id))} publicIds={publicIds} from={core.length + 1} certificate />
    </>
  );
}
