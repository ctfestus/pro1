'use client';

// The learner recap graphics: the story slides and the shareable card in two sizes. They are a
// fixed look (the same in light and dark), drawn at 360 px wide so the saved PNG is exactly
// 1080 px at 3x. Kept to CSS that html2canvas draws, since the card is saved through it.

import { useEffect, useState, type ReactNode } from 'react';
import {
  MonitorPlay, Certificate, Fire, Lightning, Briefcase, VideoCamera, Path, Medal, Trophy, Star,
  CheckCircle, Target, ClipboardText,
} from '@phosphor-icons/react';
import { monthName, recapWording, type Recap } from '@/lib/learner-recap';

export const SLIDE_W = 360;
export const SLIDE_H = 640;
export const POST_H = 450;
export const LAND_W = 400;
export const LAND_H = 209;

/** Who the review is for and whose platform it is from, all from Site Settings and the profile. */
export interface Brand {
  appName: string;
  iconUrl: string;
  site: string;
  learner: string;
  first: string;
  initials: string;
}

const CSS = `
.yir-slide { width: 360px; height: 640px; position: relative; overflow: hidden; color: #fff; padding: 78px 28px 26px; display: flex; flex-direction: column; text-align: left; line-height: 1.3 }
.yir-slide * { box-sizing: border-box }
.yir-navy { background: #0C1A2E; background-image: radial-gradient(120% 70% at 100% 0%, #1D3A63 0%, #0C1A2E 60%) }
.yir-blue { background: #3E93FF } .yir-green { background: #13804F } .yir-coral { background: #F2603F }
.yir-gold { background: #F5D77A; color: #2E2300 }
.yir-kick { font-size: 12.5px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; opacity: .85 }
.yir-h { margin: 10px 0 0; font-family: var(--font-display), sans-serif; font-size: 29px; line-height: 1.12; letter-spacing: -.02em; font-weight: 800 }
.yir-huge { font-family: var(--font-display), sans-serif; font-size: 140px; line-height: .9; font-weight: 900; letter-spacing: -.06em; margin-top: 6px }
.yir-lab { font-size: 23px; font-weight: 800; letter-spacing: -.01em; margin-top: 6px }
.yir-foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; font-weight: 700; opacity: .8 }
.yir-logo { display: inline-flex; align-items: center; gap: 7px; min-width: 0 } .yir-logo img { width: 18px; height: 18px; border-radius: 5px; object-fit: contain }
.yir-ring { position: absolute; border-radius: 50%; pointer-events: none }
.yir-list { margin-top: 18px; display: flex; flex-direction: column; gap: 8px }
.yir-row { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,.14); font-size: 13.5px; font-weight: 700; line-height: 1.25 }
.yir-gold .yir-row { background: rgba(46,35,0,.08) }
.yir-row .yir-ri { width: 32px; height: 32px; flex-shrink: 0; border-radius: 9px; background: rgba(255,255,255,.2); display: flex; align-items: center; justify-content: center }
.yir-row .yir-rt { flex: 1; min-width: 0 } .yir-row .yir-rs { font-size: 13px; opacity: .85 }
.yir-bigyr { position: absolute; left: -10px; bottom: 74px; font-family: var(--font-display), sans-serif; font-size: 178px; font-weight: 900; letter-spacing: -.07em; line-height: 1; color: rgba(255,255,255,.06) }
.yir-chart { margin-top: 16px; display: flex; gap: 5px; align-items: flex-end; height: 128px }
.yir-chart .yir-c { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; height: 100% }
.yir-chart .yir-c b { width: 100%; border-radius: 4px 4px 2px 2px; background: rgba(255,255,255,.28) }
.yir-anim .yir-chart .yir-c b { transform-origin: bottom; animation: yir-grow .7s cubic-bezier(.2,.8,.2,1) both }
.yir-chart .yir-c.yir-top b { background: #F5D77A }
.yir-chart .yir-c span { font-size: 10px; font-weight: 700; opacity: .7 }
@keyframes yir-grow { from { transform: scaleY(0) } }
.yir-pair { display: flex; gap: 10px; margin-top: 18px } .yir-pair > div { flex: 1; padding: 12px 14px; border-radius: 14px; background: rgba(255,255,255,.1) }
.yir-pair b { display: flex; align-items: center; gap: 6px; font-size: 27px; font-weight: 900; letter-spacing: -.03em }
.yir-pair small { display: block; font-size: 12px; font-weight: 700; opacity: .75; margin-top: 2px }
.yir-certs { position: relative; margin-top: 22px; height: 250px }
.yir-cc { position: absolute; left: 50%; width: 250px; padding: 16px 16px 14px; border-radius: 14px; background: #fff; color: #0C1A2E; box-shadow: 0 12px 26px -12px rgba(46,35,0,.5) }
.yir-cc .yir-t { font-size: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #8A6B00; padding-right: 30px }
.yir-cc .yir-n { margin-top: 6px; font-size: 15.5px; font-weight: 800; line-height: 1.2; padding-right: 20px }
.yir-cc .yir-m { margin-top: 10px; display: flex; justify-content: space-between; gap: 8px; font-size: 11px; font-weight: 600; color: #667 }
.yir-cc .yir-seal { position: absolute; right: 12px; top: 12px; color: #C89B00 }
.yir-pct { font-family: var(--font-display), sans-serif; white-space: nowrap; font-size: 98px; font-weight: 900; letter-spacing: -.06em; line-height: .9; margin-top: 10px }
.yir-pct small { font-size: 42px; letter-spacing: -.03em }
.yir-badges { display: flex; gap: 8px; margin-top: 18px; flex-wrap: wrap } .yir-badges span { width: 48px; height: 48px; border-radius: 14px; background: rgba(255,255,255,.18); display: flex; align-items: center; justify-content: center }
.yir-card { padding: 74px 24px 24px }
.yir-me { display: flex; align-items: center; gap: 10px }
.yir-av { width: 42px; height: 42px; flex-shrink: 0; border-radius: 50%; background: #F5D77A; color: #2E2300; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 14px }
.yir-me b { display: block; font-size: 16.5px } .yir-me small { display: block; font-size: 12px; opacity: .72; font-weight: 600 }
.yir-card .yir-h { font-size: 32px; margin-top: 18px }
.yir-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px }
.yir-grid > div { width: calc(50% - 4px); padding: 11px 12px; border-radius: 13px; background: rgba(255,255,255,.08); display: flex; align-items: center; gap: 10px }
.yir-grid > div.yir-wide { width: 100% }
.yir-grid .yir-gi { color: #F5D77A; flex-shrink: 0; display: flex }
.yir-grid b { display: block; font-size: 22px; font-weight: 900; letter-spacing: -.02em; line-height: 1 } .yir-grid small { display: block; font-size: 11px; font-weight: 700; opacity: .75; margin-top: 3px }
.yir-toprow { margin-top: 12px; padding: 12px 14px; border-radius: 13px; background: #3E93FF; font-size: 12.5px; font-weight: 700; line-height: 1.35 }
.yir-toprow small { display: block; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; opacity: .85; margin-bottom: 3px }
.yir-post { height: 450px; padding: 24px }
.yir-post .yir-h { font-size: 25px; margin-top: 14px }
.yir-post .yir-cols { display: flex; gap: 14px; margin-top: 14px; align-items: flex-end } .yir-post .yir-cols > div { flex: 1; min-width: 0 }
.yir-post .yir-grid { margin-top: 0; gap: 6px } .yir-post .yir-grid > div { width: 100%; padding: 8px 10px; gap: 8px } .yir-post .yir-grid b { font-size: 18px } .yir-post .yir-grid small { font-size: 10px }
.yir-post .yir-av { width: 36px; height: 36px; font-size: 12px }
.yir-post .yir-me b { font-size: 14.5px } .yir-post .yir-me small { font-size: 11px }
.yir-land { width: 400px; height: 209px; padding: 16px 18px 12px }
.yir-land .yir-lc { display: flex; gap: 14px; align-items: flex-start } .yir-land .yir-lc > div { flex: 1; min-width: 0 }
.yir-land .yir-av { width: 30px; height: 30px; font-size: 11px } .yir-land .yir-me { gap: 8px } .yir-land .yir-me b { font-size: 12.5px } .yir-land .yir-me small { font-size: 9.5px }
.yir-land .yir-h { font-size: 21px; margin-top: 10px }
.yir-land .yir-toprow { margin-top: 9px; padding: 7px 10px; font-size: 10px; border-radius: 10px } .yir-land .yir-toprow small { font-size: 8px; margin-bottom: 2px }
.yir-land .yir-grid { margin-top: 0; gap: 5px } .yir-land .yir-grid > div { width: calc(50% - 2.5px); padding: 6px 8px; gap: 7px; border-radius: 10px } .yir-land .yir-grid > div.yir-wide { width: 100% }
.yir-land .yir-grid b { font-size: 15px } .yir-land .yir-grid small { font-size: 8.5px; margin-top: 2px }
.yir-land .yir-foot { font-size: 9.5px } .yir-land .yir-logo img { width: 13px; height: 13px; border-radius: 4px }
`;

/** The graphics' stylesheet; render once wherever slides or cards are shown. */
export function SlideStyles() {
  return <style>{CSS}</style>;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A figure that counts up from zero when `animate` is on. */
function N({ v, animate }: { v: number; animate: boolean }) {
  const run = animate && !reducedMotion();
  const [n, setN] = useState(run ? 0 : v);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      setN(Math.round(v * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v, run]);
  return <>{(run ? n : v).toLocaleString('en-GB')}</>;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

function Foot({ b, r }: { b: Brand; r: Recap }) {
  return (
    <div className="yir-foot">
      <span className="yir-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" />}{b.appName}</span>
      <span>{recapWording(r.period, b.first).short}</span>
    </div>
  );
}

function Row({ icon, text, end }: { icon: ReactNode; text: string; end?: ReactNode }) {
  return <div className="yir-row"><span className="yir-ri">{icon}</span><span className="yir-rt">{text}</span>{end && <span className="yir-rs">{end}</span>}</div>;
}

export interface Slide { key: string; title: string; node: ReactNode }

/** The story, in order. A slide with nothing to show is left out. */
export function buildSlides(r: Recap, b: Brand, animate: boolean): Slide[] {
  const slides: Slide[] = [];
  const w = recapWording(r.period, b.first);
  const counts = r.months.map(m => m.count);
  const max = Math.max(0, ...counts);
  const best = counts.indexOf(max);

  slides.push({ key: 'welcome', title: 'Welcome', node: (
    <div className="yir-slide yir-navy">
      <div className="yir-ring" style={{ width: 440, height: 440, right: -220, top: -130, border: '1.5px dashed rgba(255,255,255,.14)' }} />
      <div className="yir-ring" style={{ width: 270, height: 270, right: -160, top: -160, background: 'rgba(62,147,255,.18)' }} />
      <div className="yir-bigyr">{r.period.to.slice(0, 4)}</div>
      <div className="yir-kick" style={{ color: '#F5D77A', opacity: 1 }}>{r.period.preset === 'year' ? 'Your year in learning' : w.label}</div>
      <h4 className="yir-h" style={{ fontSize: 38, marginTop: 14 }}>{w.hello}</h4>
      <p style={{ margin: '14px 0 0', fontSize: 16, lineHeight: 1.5, opacity: 0.78, maxWidth: 265 }}>
        Here is everything you learned, built and earned on {b.appName} {w.when}.
      </p>
      <Foot b={b} r={r} />
    </div>
  ) });

  if (r.courseCount > 0) slides.push({ key: 'courses', title: 'Courses', node: (
    <div className="yir-slide yir-blue">
      <div className="yir-ring" style={{ width: 320, height: 320, right: -130, top: 40, background: 'rgba(255,255,255,.1)' }} />
      <div className="yir-kick">You finished</div>
      <div className="yir-huge"><N v={r.courseCount} animate={animate} /></div>
      <div className="yir-lab">{plural(r.courseCount, 'course')} {w.courses}</div>
      <div className="yir-list">
        {r.topCourses.map(c => <Row key={c.title} icon={<MonitorPlay size={18} weight="duotone" />} text={c.title} end={`${c.score}%`} />)}
      </div>
      {r.topCourses[0] && (
        <p style={{ margin: '12px 0 0', fontSize: 13, fontWeight: 700, opacity: 0.88 }}>
          Your best score: {r.topCourses[0].score}% in {r.topCourses[0].title}
        </p>
      )}
      <Foot b={b} r={r} />
    </div>
  ) });

  const work = [
    ...r.experiences.map(t => ({ t, icon: <Briefcase size={18} weight="duotone" /> })),
    ...r.paths.map(t => ({ t, icon: <Path size={18} weight="duotone" /> })),
  ].slice(0, 3);
  if (work.length || r.assignmentCount || r.liveCount) slides.push({ key: 'projects', title: 'Projects', node: (
    <div className="yir-slide yir-green">
      <div className="yir-ring" style={{ width: 360, height: 360, left: -160, bottom: -160, border: '1.5px dashed rgba(255,255,255,.22)' }} />
      <div className="yir-kick">You did the real work</div>
      <h4 className="yir-h">
        {r.experiences.length ? `You stepped into ${r.experiences.length} real job ${plural(r.experiences.length, 'role')}` : 'You put your skills to work'}
      </h4>
      {work.length > 0 && (
        <div className="yir-list">{work.map(w => <Row key={w.t} icon={w.icon} text={w.t} end={<CheckCircle size={19} weight="fill" style={{ display: 'block' }} />} />)}</div>
      )}
      {(r.assignmentCount > 0 || r.liveCount > 0) && (
        <div className="yir-pair">
          {r.assignmentCount > 0 && <div><b><N v={r.assignmentCount} animate={animate} /></b><small>{plural(r.assignmentCount, 'assignment')} submitted</small></div>}
          {r.liveCount > 0 && <div><b><N v={r.liveCount} animate={animate} /></b><small>live {plural(r.liveCount, 'session')} attended</small></div>}
        </div>
      )}
      <Foot b={b} r={r} />
    </div>
  ) });

  if (r.certCount > 0) slides.push({ key: 'certificates', title: 'Certificates', node: (
    <div className="yir-slide yir-gold">
      <div className="yir-kick">You earned</div>
      <div className="yir-huge" style={{ fontSize: 116 }}><N v={r.certCount} animate={animate} /></div>
      <div className="yir-lab">{plural(r.certCount, 'certificate')}</div>
      <div className="yir-certs">
        {r.certificates.map((c, i) => (
          <div key={`${c.title}-${i}`} className="yir-cc" style={{ transform: [`translateX(-50%) rotate(-4deg)`, `translateX(-46%) translateY(68px) rotate(2deg)`, `translateX(-52%) translateY(136px) rotate(-1deg)`][i] }}>
            <span className="yir-seal"><Medal size={26} weight="duotone" /></span>
            <div className="yir-t">{c.kind}</div>
            <div className="yir-n">{c.title}</div>
            <div className="yir-m"><span>{b.learner}</span><span>{c.detail}</span></div>
          </div>
        ))}
      </div>
      <Foot b={b} r={r} />
    </div>
  ) });

  if (max > 0) slides.push({ key: 'consistency', title: 'Consistency', node: (
    <div className={`yir-slide yir-navy${animate ? ' yir-anim' : ''}`}>
      <div className="yir-kick" style={{ color: '#F5D77A', opacity: 1 }}>You kept showing up</div>
      <h4 className="yir-h">{monthName(r.months[best].month)} was your biggest month</h4>
      <div className="yir-chart">
        {r.months.map(({ month, count }, i) => (
          <div key={month} className={`yir-c${i === best ? ' yir-top' : ''}`}>
            <b style={{ height: `${(count / max) * 100}%`, animationDelay: `${i * 40}ms` }} />
            <span>{monthName(month).charAt(0)}</span>
          </div>
        ))}
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 11.5, fontWeight: 600, opacity: 0.62 }}>Courses, projects, assignments and live sessions finished each month</p>
      {(r.longestStreak > 0 || r.xp > 0) && (
        <div className="yir-pair">
          {r.longestStreak > 0 && <div><b><Fire size={21} weight="fill" color="#F5D77A" /><N v={r.longestStreak} animate={animate} /></b><small>day streak, your longest</small></div>}
          {r.xp > 0 && <div><b><Lightning size={21} weight="fill" color="#F5D77A" /><N v={r.xp} animate={animate} /></b><small>XP earned</small></div>}
        </div>
      )}
      <Foot b={b} r={r} />
    </div>
  ) });

  if (r.topPercent) slides.push({ key: 'top', title: 'Top learner', node: (
    <div className="yir-slide yir-coral">
      <div className="yir-ring" style={{ width: 400, height: 400, right: -180, top: -110, background: 'rgba(255,255,255,.1)' }} />
      <div className="yir-kick">You are in the</div>
      <div className="yir-pct">top <N v={r.topPercent} animate={animate} /><small>%</small></div>
      <div className="yir-lab">of learners on {b.appName} by XP</div>
      {r.badgeCount > 0 && (
        <>
          <p style={{ margin: '22px 0 0', fontSize: 15, fontWeight: 700, opacity: 0.92 }}>
            And you picked up {r.badgeCount} {plural(r.badgeCount, 'badge')} on the way
          </p>
          <div className="yir-badges">
            {[Trophy, Fire, Target, Star, Medal].slice(0, Math.min(r.badgeCount, 5)).map((Icon, i) => <span key={i}><Icon size={25} weight="duotone" /></span>)}
          </div>
        </>
      )}
      <Foot b={b} r={r} />
    </div>
  ) });

  slides.push({ key: 'card', title: 'Your card', node: <StoryCard r={r} b={b} /> });
  return slides;
}

type Stat = { key: string; icon: ReactNode; value: number; label: string };

function stats(r: Recap): Stat[] {
  const s = 26;
  const all: Stat[] = [
    { key: 'courses', icon: <MonitorPlay size={s} weight="duotone" />, value: r.courseCount, label: plural(r.courseCount, 'course') },
    { key: 'certs', icon: <Certificate size={s} weight="duotone" />, value: r.certCount, label: plural(r.certCount, 'certificate') },
    { key: 've', icon: <Briefcase size={s} weight="duotone" />, value: r.experiences.length, label: plural(r.experiences.length, 'job simulation') },
    { key: 'streak', icon: <Fire size={s} weight="duotone" />, value: r.longestStreak, label: 'day streak' },
    { key: 'xp', icon: <Lightning size={s} weight="duotone" />, value: r.xp, label: 'XP' },
    { key: 'live', icon: <VideoCamera size={s} weight="duotone" />, value: r.liveCount, label: plural(r.liveCount, 'live session') },
    { key: 'assign', icon: <ClipboardText size={s} weight="duotone" />, value: r.assignmentCount, label: plural(r.assignmentCount, 'assignment') },
  ];
  return all.filter(x => x.value > 0).slice(0, 6);
}

function StatGrid({ list }: { list: Stat[] }) {
  return (
    <div className="yir-grid">
      {list.map((x, i) => (
        <div key={x.key} className={list.length % 2 === 1 && i === list.length - 1 ? 'yir-wide' : undefined}>
          <span className="yir-gi">{x.icon}</span>
          <span><b>{x.value.toLocaleString('en-GB')}</b><small>{x.label}</small></span>
        </div>
      ))}
    </div>
  );
}

function Me({ b }: { b: Brand }) {
  return (
    <div className="yir-me">
      <span className="yir-av">{b.initials}</span>
      <div><b>{b.learner}</b><small>Learner at {b.appName}</small></div>
    </div>
  );
}

function CardFoot({ b }: { b: Brand }) {
  return (
    <div className="yir-foot" style={{ paddingTop: 14 }}>
      <span className="yir-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" />}{b.appName}</span>
      <span>{b.site}</span>
    </div>
  );
}

/** The shareable card, story size (saved as 1080 x 1920). */
export function StoryCard({ r, b }: { r: Recap; b: Brand }) {
  const top = r.topCourses[0];
  return (
    <div className="yir-slide yir-navy yir-card">
      <div className="yir-ring" style={{ width: 320, height: 320, right: -160, top: -120, border: '1.5px dashed rgba(255,255,255,.16)' }} />
      <Me b={b} />
      <h4 className="yir-h">{recapWording(r.period, b.first).card}</h4>
      <StatGrid list={stats(r)} />
      {top && <div className="yir-toprow"><small>Top course</small>{top.title}, {top.score}%</div>}
      <CardFoot b={b} />
    </div>
  );
}

/** The shareable card, post size (saved as 1080 x 1350). */
export function PostCard({ r, b }: { r: Recap; b: Brand }) {
  const list = stats(r);
  const [lead, ...rest] = list;
  const top = r.topCourses[0];
  return (
    <div className="yir-slide yir-navy yir-post">
      <div className="yir-ring" style={{ width: 300, height: 300, right: -130, top: -130, border: '1.5px dashed rgba(255,255,255,.16)' }} />
      <Me b={b} />
      <h4 className="yir-h">{recapWording(r.period, b.first).card}</h4>
      <div className="yir-cols">
        <div>
          {lead && <>
            <div className="yir-huge" style={{ fontSize: 88, lineHeight: 1 }}>{lead.value.toLocaleString('en-GB')}</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6 }}>{lead.key === 'courses' ? `${lead.label} finished` : lead.label}</div>
          </>}
          {top && <div className="yir-toprow" style={{ fontSize: 11.5 }}><small>Top course</small>{top.title}, {top.score}%</div>}
        </div>
        {rest.length > 0 && <div><StatGrid list={rest.slice(0, 5).map(x => ({ ...x, icon: <span style={{ display: 'flex', transform: 'scale(.85)' }}>{x.icon}</span> }))} /></div>}
      </div>
      <CardFoot b={b} />
    </div>
  );
}

/** The shareable card, landscape (saved as 1200 x 627, the shape LinkedIn and X show in the feed). */
export function LandscapeCard({ r, b }: { r: Recap; b: Brand }) {
  const top = r.topCourses[0];
  const small = (x: Stat) => ({ ...x, icon: <span style={{ display: 'flex', transform: 'scale(.7)', margin: -4 }}>{x.icon}</span> });
  return (
    <div className="yir-slide yir-navy yir-land">
      <div className="yir-ring" style={{ width: 240, height: 240, right: -110, top: -120, border: '1.5px dashed rgba(255,255,255,.16)' }} />
      <div className="yir-lc">
        <div>
          <Me b={b} />
          <h4 className="yir-h">{recapWording(r.period, b.first).card}</h4>
          {top && <div className="yir-toprow"><small>Top course</small>{top.title}, {top.score}%</div>}
        </div>
        <div><StatGrid list={stats(r).map(small)} /></div>
      </div>
      <CardFoot b={b} />
    </div>
  );
}
