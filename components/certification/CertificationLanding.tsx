'use client';

/**
 * A certification's page: what it proves, what the exam is like, how to prepare, and the card that
 * sells it, signs a visitor in or starts the exam. It uses the shared public page
 * (components/public-page); CertificationTaker owns the exam and says what the learner can do now.
 */
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { ArrowRight, ArrowsClockwise, ArrowSquareOut, Clock, Exam, FileText, ImageSquare, ListChecks, Medal, MonitorPlay, Path, Play, PlayCircle, SealCheck, ShieldCheck, ShieldWarning, Target, Timer, type Icon } from '@phosphor-icons/react';
import { CardMeta } from '@/components/CardMeta';
import { FreeAccessNotice } from '@/components/FreeAccess';
import { LessonIcon } from '@/components/lesson/LessonIcon';
import { CredentialCard } from '@/components/certification/CredentialCard';
import { ChartFixSample, ResultSample, ShareScene } from '@/components/certification/LandingSamples';
import { LandingStyles } from '@/components/certification/landing-style';
import { DetailPage, type PageChrome } from '@/components/public-page/DetailPage';
import { OfferButton, Ticks, itemOffer, type Offer } from '@/components/public-page/offer';
import { HoverPreviewCard } from '@/components/student/shared';
import type { PrepCard } from '@/lib/certification-prep-cards';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import { outcomeIcon } from '@/lib/lesson-icons';
import { toPlainText } from '@/lib/plain-text';
import { sanitizeRichText } from '@/lib/sanitize';
import type { UnlockInfo } from '@/lib/unlock-pricing';
import { useFreeAccess } from '@/lib/use-free-access';
import { useHoverPreview } from '@/lib/use-hover-preview';

/** What the page around the certification supplies, from the server and the visitor's session. */
export interface CertificationPage {
  chrome: PageChrome;
  sitePrimary: string;
  font?: string;
  programmes: ProgrammeItem[];
  /** No plan of the visitor's opens it. */
  noAccess: boolean;
  signedOut: boolean;
  unlock: UnlockInfo;
  paystackEnabled: boolean;
  signInHref: string;
  signupOpen: boolean;
  /** More certifications, under the page's own sections. */
  more: ReactNode;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function CertificationLanding({ certificationId, config, isDark, page, attemptsLeft, canResume, retakeWhen, starting, error, onStart, onPractice, children }: {
  certificationId: string;
  config: any;
  isDark: boolean;
  page: CertificationPage;
  /** Null until known, or when attempts are unlimited. */
  attemptsLeft: number | null;
  canResume: boolean;
  /** When a new attempt opens, while the learner has to wait for it. */
  retakeWhen: string;
  starting: boolean;
  error: string;
  onStart: () => void;
  onPractice: () => void;
  /** Dialogs. */
  children?: ReactNode;
}) {
  const freeAccess = useFreeAccess();
  const locked = page.noAccess || page.signedOut;
  const title: string = config?.title || 'Certification';
  const questions = Number(config?.questionCount) || 0;
  const minutes = Number(config?.timeLimit) || 0;
  const passmark = Number(config?.passmark ?? 70);
  const maxAttempts = Number(config?.maxAttempts) || 0;
  const waitHours = maxAttempts === 1 ? 0 : Number(config?.retakeCooldownHours) || 0;
  const protect = config?.examProtection !== false;
  const sections: string[] = Array.isArray(config?.sections) ? config.sections : [];
  const skills: { id: string; name: string }[] = Array.isArray(config?.skillAreas) ? config.skillAreas : [];
  const overview: string = typeof config?.overview === 'string' && toPlainText(config.overview).trim() ? config.overview : '';
  const prepCards: PrepCard[] = Array.isArray(config?.prepCards) ? config.prepCards : [];
  const practiceRun = !locked && Number(config?.practiceCount) > 0;
  const resources = locked ? [] : [
    { Icon: ArrowSquareOut, name: 'Practice test', text: 'Warm up before the real exam.', href: config?.practiceTestUrl, action: 'Open test' },
    { Icon: FileText, name: 'Study guide', text: 'View or download the PDF.', href: config?.studyGuide?.url, action: 'Open guide' },
    { Icon: ImageSquare, name: 'Poster', text: 'View the certification poster.', href: config?.poster, action: 'Open poster' },
  ].filter(resource => !!resource.href);
  const canPrepare = prepCards.length > 0 || practiceRun || resources.length > 0;

  const attempts = maxAttempts > 0 ? `${attemptsLeft ?? maxAttempts} of ${maxAttempts} attempts left` : 'Unlimited attempts';
  const conditions = (
    <ul className="cl-list">
      <li className="dp-fact"><ArrowsClockwise size={20} aria-hidden="true" />{attempts}</li>
      {waitHours > 0 && <li className="dp-fact"><Timer size={20} aria-hidden="true" />{waitHours}-hour wait before a retake</li>}
      {protect && <li className="dp-fact"><ShieldCheck size={20} aria-hidden="true" />Protected exam</li>}
    </ul>
  );

  const usedUp = attemptsLeft === 0 && !canResume;
  const startAction = { onClick: onStart, disabled: starting || !!retakeWhen || usedUp };
  const startLabel = starting ? 'Opening exam' : retakeWhen ? 'Retake not available yet' : canResume ? 'Resume exam' : 'Start exam';
  const [heading, note] = retakeWhen
    ? ['Your next attempt is not open yet', `You can retake this certification on ${retakeWhen}.`]
    : canResume
      ? ['Your exam is in progress', minutes ? 'The timer is still running. Resume before the time is up.' : 'Resume from where you stopped.']
      : usedUp
        ? ['No attempts remaining', `You have used ${maxAttempts === 1 ? 'the only attempt' : `all ${maxAttempts} attempts`} for this certification.`]
        : ['You are ready to take this exam', minutes ? 'The timer starts when you open the exam and cannot be paused.' : 'There is no time limit on this exam.'];

  const base: Offer = locked
    ? itemOffer({
      kind: 'certification', itemId: certificationId, locked: page.noAccess, unlock: page.unlock, paystackEnabled: page.paystackEnabled,
      signedOut: page.signedOut, signInHref: page.signInHref, signupOpen: page.signupOpen, start: startAction, startLabel, includes: [],
    })
    : {
      action: startAction,
      bar: { title: `${minutes ? plural(minutes, 'minute') : 'Untimed'}, ${plural(questions, 'question')}`, note: retakeWhen ? `Opens on ${retakeWhen}` : attempts, label: startLabel },
      body: (
        <>
          <div>
            <p className="cl-start">{heading}</p>
            <p style={{ marginTop: 4, fontSize: 15, lineHeight: '23px', color: 'var(--muted)' }}>{note}</p>
          </div>
          <OfferButton id="enroll" action={startAction} label={startLabel} />
          {error && !retakeWhen && <p role="alert" style={{ fontSize: 14, lineHeight: '20px', color: 'var(--bad)' }}>{error}</p>}
          {practiceRun && <button type="button" className="dp-second cl-second" onClick={onPractice} disabled={starting}><PlayCircle size={20} aria-hidden="true" />Practice run</button>}
          {conditions}
        </>
      ),
    };
  const offer: Offer = {
    ...base,
    body: (
      <>
        {base.body}
        <div className="cl-pass">
          <p style={{ marginBottom: 10, fontSize: 15, lineHeight: '22px', fontWeight: 700 }}>When you pass</p>
          <Ticks lines={['Official credential', 'Shareable certificate', 'Publicly verifiable']} />
        </div>
      </>
    ),
  };

  const facts: [Icon, string, string][] = [
    [Clock, minutes ? plural(minutes, 'minute') : 'Untimed', minutes ? 'Timed exam' : 'No time limit'],
    [ListChecks, plural(questions, 'question'), sections.length === 2 ? 'Two sections' : 'One section'],
    [Medal, `${passmark}%`, 'Needed to pass'],
    [ArrowsClockwise, maxAttempts > 0 ? plural(maxAttempts, 'attempt') : 'Unlimited attempts', waitHours > 0 ? `${plural(waitHours, 'hour')} before a retake` : maxAttempts === 1 ? 'No retake' : 'Retake at any time'],
  ];
  const step = (StepIcon: Icon, name: string, text: string, sample?: ReactNode) => (
    <li className="cl-step">
      <div className="cl-rail"><span><StepIcon size={22} aria-hidden="true" /></span>{StepIcon !== Medal && <i aria-hidden="true" />}</div>
      <div><h3>{name}</h3><p>{text}</p>{sample}</div>
    </li>
  );

  return (
    <DetailPage dark={isDark} sitePrimary={page.sitePrimary} font={page.font} chrome={page.chrome} programmes={page.programmes}
      crumb={{ label: 'Certifications', href: '/certifications', current: config?.certType === 'career' ? 'Career' : 'Technology' }}
      title={title}
      lead={config?.description && <p className="dp-lead">{config.description}</p>}
      facts={[
        { icon: <SealCheck size={19} aria-hidden="true" />, label: 'Professional credential' },
        ...(questions > 0 ? [{ icon: <ListChecks size={19} aria-hidden="true" />, label: plural(questions, 'question') }] : []),
        { icon: <Clock size={19} aria-hidden="true" />, label: minutes ? `${minutes} min` : 'Untimed' },
        { icon: <Medal size={19} aria-hidden="true" />, label: `${passmark}% to pass` },
      ]}
      cover={resolveCoverUrl(config?.coverImage) || undefined}
      video={config?.coverVideo}
      CoverIcon={SealCheck}
      card={<CredentialCard line="Certified in" title={title} soft />}
      offer={offer}
      shareText={toPlainText(config?.description || '')}
      sections={[
        !!freeAccess[certificationId] && { id: 'free-access', content: <FreeAccessNotice id={certificationId} kind="certification" isDark={isDark} /> },
        !!overview && {
          id: 'overview', tab: 'Overview',
          content: <><h2>Overview</h2><div className="dp-text rich-preview" dangerouslySetInnerHTML={{ __html: sanitizeRichText(overview) }} /></>,
        },
        skills.length > 0 && {
          id: 'skills', tab: 'Skills',
          content: (
            <>
              <h2>Skills you will prove</h2>
              <ul className="dp-outs cl-skills">
                {skills.map(skill => <li key={skill.id}><span className="dp-disc"><LessonIcon name={outcomeIcon(skill.name, null)} size={24} /></span><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{skill.name}</span></li>)}
              </ul>
            </>
          ),
        },
        {
          id: 'expect', tab: 'What to expect',
          content: (
            <>
              <h2>What to expect</h2>
              {sections.length > 0 && (
                <p className="dp-text">
                  {sections.length === 2 ? 'The exam has two sections: a Technical section and a Practical / Case study section.' : sections[0] === 'practical' ? 'This is a Practical / Case study exam.' : 'This is a Technical exam.'}
                </p>
              )}
              <ul className="cl-facts">
                {facts.map(([FactIcon, value, label]) => <li key={label}><span><FactIcon size={22} aria-hidden="true" /></span><strong>{value}</strong><small>{label}</small></li>)}
              </ul>
              {protect && (
                <div className="cl-warn">
                  <ShieldWarning size={24} aria-hidden="true" />
                  <p style={{ margin: 0 }}><strong>This is a protected exam.</strong> Copying, pasting and right-click are disabled, leaving the tab is recorded, and the timer cannot be paused.</p>
                </div>
              )}
            </>
          ),
        },
        {
          id: 'how', tab: 'How it works',
          content: (
            <>
              <h2>How it works</h2>
              <ol className="cl-steps">
                {step(MonitorPlay, 'Prepare with confidence', 'Use the study resources, courses, learning paths and practice questions provided for your certification.',
                  canPrepare && <a href="#prepare" className="cl-link">See what to prepare<ArrowRight size={16} weight="bold" aria-hidden="true" /></a>)}
                {step(Exam, 'Pass the assessment', 'Complete the exam and meet the pass mark within the available attempts. Try this sample chart question.', <ChartFixSample />)}
                {step(Target, 'Get your result', 'See your score and how you did on each skill against the pass mark.', <ResultSample passmark={passmark} />)}
                {step(Medal, 'Earn an industry credential', 'Pass to earn a verified certificate. Add it to your LinkedIn profile and share it with your network in one click.', <ShareScene title={title} />)}
              </ol>
            </>
          ),
        },
        canPrepare && {
          id: 'prepare', tab: 'How to prepare',
          content: (
            <>
              <h2>How to prepare</h2>
              {prepCards.length > 0 && <PrepCards cards={prepCards} isDark={isDark} />}
              {(practiceRun || resources.length > 0) && (
                <div className="cl-rows" style={prepCards.length > 0 ? undefined : { marginTop: 24 }}>
                  {practiceRun && (
                    <div className="cl-row">
                      <span><PlayCircle size={24} aria-hidden="true" /></span>
                      <div><strong>Practice run</strong>It uses its own questions and never counts as an attempt.</div>
                      <button type="button" className="dp-second" onClick={onPractice} disabled={starting}>Start practice</button>
                    </div>
                  )}
                  {resources.map(({ Icon: RowIcon, name, text, href, action }) => (
                    <div key={name} className="cl-row">
                      <span><RowIcon size={24} aria-hidden="true" /></span>
                      <div><strong>{name}</strong>{text}</div>
                      <a href={href} target="_blank" rel="noreferrer" className="dp-second">{action}</a>
                    </div>
                  ))}
                </div>
              )}
            </>
          ),
        },
      ]}
      more={page.more}>
      <LandingStyles />
      {children}
    </DetailPage>
  );
}

/** A path's preview is as wide as its courses need, so their covers sit in rows. */
const previewWidth = (item: PrepCard) => (item.type === 'path' ? Math.min(640, Math.max(360, (item.pathCourses?.length ?? 0) * 120 + 32)) : 320);

/** The courses and learning paths to finish first. Each grows into a preview on hover. */
function PrepCards({ cards, isDark }: { cards: PrepCard[]; isDark: boolean }) {
  const { hover, open, scheduleClose, keepOpen } = useHoverPreview<PrepCard>();
  return (
    <div className="cl-prep">
      {cards.map(item => {
        const CoverIcon = item.type === 'path' ? Path : MonitorPlay;
        return (
          <a key={`${item.type}:${item.id}`} href={item.href} onMouseEnter={e => open(item, e.currentTarget, { width: previewWidth(item), height: 460 })} onMouseLeave={scheduleClose}>
            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span className="cl-prepicon"><CoverIcon size={44} aria-hidden="true" /></span>}
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px 18px 18px' }}>
              <span style={{ fontSize: 13, lineHeight: '18px', color: 'var(--muted)' }}>{item.type === 'path' ? 'Learning path' : 'Course'}</span>
              <span style={{ marginTop: 6, fontSize: 17, lineHeight: '23px', fontWeight: 700 }}>{item.title}</span>
              <CardMeta tags={item.tags} level={item.level} tools={item.tools} isDark={isDark} text="var(--ink)" muted="var(--muted)" />
            </span>
          </a>
        );
      })}
      {createPortal(
        <AnimatePresence>
          {hover && (
            <HoverPreviewCard key={`${hover.item.type}:${hover.item.id}`} left={hover.left} top={hover.top} originX={hover.originX} originY={hover.originY} width={hover.width} onEnter={keepOpen} onLeave={scheduleClose}>
              <div className={`dp${isDark ? ' dp-dark' : ''}`}><PrepPreview item={hover.item} /></div>
            </HoverPreviewCard>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

function PrepPreview({ item }: { item: PrepCard }) {
  const path = item.type === 'path';
  const CoverIcon = path ? Path : MonitorPlay;
  const description = toPlainText(item.description);
  const courses = item.pathCourses ?? [];
  return (
    <div style={{ width: previewWidth(item), borderRadius: 12, overflow: 'hidden', background: 'var(--card)', boxShadow: 'var(--shadow)' }}>
      {!path && (
        <div style={{ aspectRatio: '16/9', background: 'var(--tint)', display: 'grid', placeItems: 'center' }}>
          {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <CoverIcon size={40} aria-hidden="true" />}
        </div>
      )}
      <div style={{ padding: 20 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted)' }}><CoverIcon size={16} aria-hidden="true" />{path ? 'Learning path' : 'Course'}</span>
        <h3 style={{ marginTop: 4, fontSize: 18, lineHeight: '24px' }}>{item.title}</h3>
        {description && <p className="dp-two">{description}</p>}
        {courses.length > 0 && (
          <>
            <p style={{ margin: '16px 0 10px', fontSize: 14, fontWeight: 700 }}>In this path</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {courses.map(course => (
                <div key={course.id} style={{ width: 110 }}>
                  <div style={{ borderRadius: 8, overflow: 'hidden', marginBottom: 6, aspectRatio: '16/9', background: 'var(--tint)', display: 'grid', placeItems: 'center' }}>
                    {course.imageUrl ? <img src={course.imageUrl} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <MonitorPlay size={18} aria-hidden="true" />}
                  </div>
                  <p className="line-clamp-2" style={{ margin: 0, fontSize: 12, lineHeight: '16px' }}>{course.title}</p>
                </div>
              ))}
            </div>
          </>
        )}
        <a href={item.href} target="_blank" rel="noopener noreferrer" className="dp-cta" style={{ width: 'max-content', minHeight: 44, marginTop: 16, gap: 8, fontSize: 15 }}><Play weight="fill" size={14} aria-hidden="true" />{path ? 'Start path' : 'Start learning'}</a>
      </div>
    </div>
  );
}
