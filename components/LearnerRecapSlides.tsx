'use client';

// The learner recap graphics in the "blue + sticker" look: each slide is a coloured sticker card
// (ink edge, white rim, hard offset shadow) with its headline beside it on the tenant's brand
// colour, plus the shareable card in three sizes and the image a saved slide becomes. The brand
// colour is only ever a background here; everything on the cards is ink or the card's own colour.
// Final states are the resting styles, so saved images (html2canvas) need no animation; the
// `play` class replays the entrances when a card becomes the current one.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  MonitorPlay, Certificate, Fire, Lightning, Briefcase, VideoCamera, Path, Medal, Trophy, Star,
  Check, Target, Sparkle, ClipboardText, CalendarCheck, Play,
} from '@phosphor-icons/react';
import { monthName, recapWording, type Recap } from '@/lib/learner-recap';

/** A slide card's design size; the story wall is built from these. */
export const CARD_W = 600;
export const CARD_H = 640;
/** A saved slide and the story-size card (saved at 3x: 1080 x 1920). */
export const SLIDE_W = 360;
export const SLIDE_H = 640;
export const POST_H = 450;
export const LAND_W = 400;
export const LAND_H = 209;

/** Who the recap is for and whose platform it is from, all from Site Settings and the profile. */
export interface Brand {
  appName: string;
  iconUrl: string;
  site: string;
  learner: string;
  first: string;
  initials: string;
  /** The learner's profile photo; initials show when it is empty or does not load. */
  avatarUrl: string;
  /** The tenant's brand colour: the background of the story, saved slides and cards. */
  ground: string;
}

const INK = '#161616';
const ORANGE = '#FF982F';

const CSS = `
.rc-stk { --cbg: #fff; --cink: ${INK}; --csoft: rgba(22,22,22,.07); --cmuted: #5c6570; position: absolute; width: 600px; height: 640px; background: var(--cbg); color: var(--cink); border-radius: 28px; overflow: hidden; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 0 0 0 7px #fff, 10px 16px 0 7px rgba(22,22,22,.35); font-family: var(--platform-body-font, inherit); line-height: 1.3; text-align: left }
.rc-stk * { box-sizing: border-box }
.rc-pad { padding: 38px 40px; height: 100%; display: flex; flex-direction: column }
.rc-eb { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--cmuted) }
.rc-foot { margin-top: auto; display: flex; justify-content: space-between; gap: 12px; font-size: 14px; font-weight: 700; color: var(--cmuted) }
.rc-logo { display: inline-flex; align-items: center; gap: 8px; min-width: 0 } .rc-logo img { width: 20px; height: 20px; border-radius: 6px; object-fit: contain }
.rc-sheen { position: absolute; top: -20%; bottom: -20%; width: 46%; left: -50%; pointer-events: none; background: linear-gradient(100deg, transparent, rgba(255,255,255,.8) 50%, transparent); opacity: 0 }
.rc-stk.play .rc-sheen { animation: rc-sweep 1s ease-out .55s }
@keyframes rc-sweep { 0% { left: -50%; opacity: 1 } 100% { left: 110%; opacity: 0 } }
.rc-stk.play .rc-in { animation: rc-in .55s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d, 0s) }
@keyframes rc-in { from { opacity: 0; transform: translateX(40px) } }
.rc-stk.play .rc-pop { animation: rc-pop .5s cubic-bezier(.3,1.6,.5,1) both; animation-delay: var(--d, 0s) }
@keyframes rc-pop { from { opacity: 0; transform: scale(.4) } }
.rc-stk.play .rc-rise { animation: rc-rise .8s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d, 0s); transform-origin: bottom }
@keyframes rc-rise { from { transform: scaleY(0) } }
/* Welcome */
.rc-cover { font-size: 210px; font-weight: 900; letter-spacing: -.08em; line-height: .8; margin-top: 30px }
.rc-me { display: flex; align-items: center; gap: 14px; margin-top: auto }
.rc-me b { display: block; font-size: 22px } .rc-me small { display: block; font-size: 15px; color: var(--cmuted); font-weight: 600 }
/* Courses: a playlist of finished courses on ruled lines, the best one stamped */
.rc-big { display: flex; align-items: baseline; gap: 14px; margin-top: 12px } .rc-big b { font-size: 120px; font-weight: 900; letter-spacing: -.06em; line-height: .85 } .rc-big span { font-size: 24px; font-weight: 800; line-height: 1.15 }
.rc-tracks { margin-top: 24px; border-top: 3px solid var(--cink) }
.rc-tr { position: relative; display: grid; grid-template-columns: 52px minmax(0,1fr) auto; gap: 14px; align-items: center; padding: 14px 0; border-bottom: 3px solid var(--cink); font-size: 17px; font-weight: 800; line-height: 1.25 }
.rc-tr .tl { position: relative; width: 52px; height: 52px; border-radius: 14px; background: var(--cink); color: var(--cbg); display: grid; place-items: center }
.rc-tr .tl i { position: absolute; right: -6px; bottom: -6px; width: 22px; height: 22px; border-radius: 50%; background: var(--cbg); border: 2.5px solid var(--cink); display: grid; place-items: center; font-style: normal; font-size: 11px; font-weight: 900; color: var(--cink) }
.rc-tr small { display: block; margin-top: 3px; font-size: 13px; font-weight: 700; color: var(--cmuted) }
.rc-tr .pc { font-size: 30px; font-weight: 900; letter-spacing: -.03em }
.rc-stamp { position: absolute; right: 70px; top: -18px; transform: rotate(8deg); padding: 6px 12px; border-radius: 10px; background: ${ORANGE}; border: 2.5px solid var(--cink); font-size: 13px; font-weight: 900; letter-spacing: .04em; text-transform: uppercase; box-shadow: 3px 4px 0 rgba(22,22,22,.3) }
.rc-stk.play .rc-stamp { animation: rc-stamp .5s cubic-bezier(.3,1.6,.5,1) both; animation-delay: var(--d, 0s) }
@keyframes rc-stamp { from { opacity: 0; transform: rotate(8deg) scale(.3) } }
.rc-more { margin-top: 14px; font-size: 15px; font-weight: 800; color: var(--cmuted) }
/* Projects */
.rc-rail { display: grid; gap: 14px; margin-top: 22px }
.rc-step { position: relative; display: grid; grid-template-columns: 44px minmax(0,1fr); gap: 14px; align-items: center; font-size: 17px; font-weight: 700 }
.rc-step .mk { position: relative; z-index: 1; width: 44px; height: 44px; border-radius: 50%; background: #0B3D22; color: #B8F5D0; display: grid; place-items: center }
.rc-step:not(:last-child)::after { content: ""; position: absolute; left: 21px; top: 50px; height: calc(100% - 36px); border-left: 3px dashed #0B3D22 }
.rc-step small { display: block; font-size: 14px; font-weight: 600; color: var(--cmuted); margin-top: 2px }
.rc-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 18px }
.rc-tile { padding: 16px 18px; border-radius: 16px; background: var(--csoft) } .rc-tile b { display: flex; align-items: center; gap: 8px; font-size: 40px; font-weight: 900; letter-spacing: -.03em; font-variant-numeric: tabular-nums }
.rc-tile small { display: block; font-size: 14px; font-weight: 700; color: var(--cmuted); margin-top: 2px }
/* Certificates */
.rc-certs { position: relative; height: 380px; margin-top: 18px }
.rc-cc { position: absolute; left: 50%; width: 400px; padding: 22px 24px 18px; border-radius: 18px; background: #fff; color: ${INK}; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 6px 10px 0 rgba(22,22,22,.25) }
.rc-cc .t { font-size: 12px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #9A6B00; padding-right: 40px } .rc-cc .n { margin-top: 8px; font-size: 22px; font-weight: 800; line-height: 1.2; padding-right: 30px } .rc-cc .m { margin-top: 14px; display: flex; justify-content: space-between; gap: 10px; font-size: 14px; font-weight: 600; color: #5c6570 }
.rc-cc .seal { position: absolute; right: 18px; top: 18px; color: #F5B82E; display: flex }
.rc-stk.play .rc-cc { animation: rc-deal .6s cubic-bezier(.3,1.4,.5,1) both; animation-delay: var(--d, 0s) }
@keyframes rc-deal { from { opacity: 0; transform: translate(-50%, 300px) } }
/* Busiest month */
.rc-chart { display: flex; gap: 8px; align-items: flex-end; height: 230px; margin-top: 24px }
.rc-chart .c { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 8px; height: 100% }
.rc-chart .c b { width: 100%; border-radius: 8px 8px 3px 3px; background: rgba(255,255,255,.22) } .rc-chart .c.top b { background: ${ORANGE} }
.rc-chart .c span { font-size: 13px; font-weight: 800; color: var(--cmuted) }
/* Top learner */
.rc-pct { font-size: 180px; font-weight: 900; letter-spacing: -.07em; line-height: .85; margin-top: 10px; white-space: nowrap } .rc-pct small { font-size: 70px }
.rc-badges { display: flex; gap: 12px; margin-top: 26px } .rc-badges span { width: 72px; height: 72px; border-radius: 20px; background: var(--csoft); outline: 3px solid var(--cink); outline-offset: -3px; display: grid; place-items: center }
/* Stickers around the cards */
.rc-deco { position: absolute; z-index: 2; pointer-events: none; transform: rotate(var(--r, 0deg)) }
.rc-deco.tag { white-space: nowrap; padding: 10px 20px; border-radius: 99px; font-size: 28px; font-weight: 900; letter-spacing: -.02em; color: ${INK}; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 5px 8px 0 rgba(22,22,22,.35) }
.rc-deco.dot { border-radius: 50%; outline: 3px solid ${INK}; outline-offset: -3px }
.rc-deco svg { width: 100%; height: 100%; overflow: visible } .rc-deco.star path { stroke: ${INK}; stroke-width: 5; stroke-linejoin: round }
.rc-deco.squig path { fill: none; stroke-width: 10; stroke-linecap: round }
/* Headlines: one line of white text, key words in the card's accent */
.rc-hl { font-weight: 800; letter-spacing: -.03em; line-height: 1.03; color: #fff; text-wrap: balance }
.rc-hl em { font-style: normal; color: var(--acc, ${ORANGE}) }
/* The background: soft glows, faint rings and dotted patches */
.rc-bg { position: absolute; pointer-events: none }
.rc-bg.glow { border-radius: 50%; background: radial-gradient(circle, rgba(255,255,255,.2), rgba(255,255,255,0) 68%) }
.rc-bg.rings { border-radius: 50%; border: 46px solid rgba(255,255,255,.06); box-shadow: 0 0 0 70px rgba(255,255,255,.035), 0 0 0 150px rgba(255,255,255,.02) }
.rc-bg.dots { background-image: radial-gradient(rgba(255,255,255,.22) 3px, transparent 3.5px); background-size: 26px 26px; border-radius: 30px }
.rc-bg.wave { overflow: visible } .rc-bg.wave path { fill: none; stroke: rgba(255,255,255,.07); stroke-width: 150; stroke-linecap: round }
@media (prefers-reduced-motion: reduce) { .rc-stk.play * { animation: none !important } }
`;

/** The graphics' stylesheet; render once wherever cards are shown. */
export function SlideStyles() {
  return <style>{CSS}</style>;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A figure that counts up from zero while `run` is on, and shows its value otherwise. */
function N({ v, run }: { v: number; run: boolean }) {
  const on = run && !reducedMotion();
  const [n, setN] = useState(on ? 0 : v);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const t0 = performance.now() + 350;
    const step = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - t0) / 1000));
      setN(Math.round(v * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v, on]);
  return <>{(on ? n : v).toLocaleString('en-GB')}</>;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** The learner's photo in a circle, over their initials, which show if there is no photo. */
export function Avatar({ b, size, bg, fg }: { b: Brand; size: number; bg: string; fg: string }) {
  return (
    <span style={{ position: 'relative', width: size, height: size, borderRadius: '50%', background: bg, color: fg, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: size * 0.34, flexShrink: 0, overflow: 'hidden' }}>
      {b.initials}
      {b.avatarUrl && <img src={b.avatarUrl} alt="" crossOrigin="anonymous" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.currentTarget.style.display = 'none'; }} />}
    </span>
  );
}
const STAR_PATH = 'M50 4l13 31 33 3-25 22 8 33-29-17-29 17 8-33L4 38l33-3z';
const SPARK_PATH = 'M50 2c4 28 20 44 48 48-28 4-44 20-48 48-4-28-20-44-48-48 28-4 44-20 48-48z';

type Theme = { bg: string; ink: string; soft: string; muted: string; acc: string };
/** A sticker beside a card: [kind, x, y (from the card's top left), size, colour, tilt, text or shape]. */
export type Deco = ['star' | 'spark' | 'tag' | 'dot' | 'squig', number, number, number, string, number, string?];

/** One slide: its headline (beside the card) and the card itself. */
export interface Scene {
  key: string;
  title: string;
  hl: ReactNode;
  theme: Theme;
  deco: Deco[];
  body: (run: boolean) => ReactNode;
}

function Foot({ b, r }: { b: Brand; r: Recap }) {
  return (
    <div className="rc-foot">
      <span className="rc-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" />}{b.appName}</span>
      <span>{recapWording(r.period, b.first).short}</span>
    </div>
  );
}

/** The story, in order. A slide with nothing to show is left out. */
export function buildScenes(r: Recap, b: Brand): Scene[] {
  const w = recapWording(r.period, b.first);
  const year = r.period.to.slice(0, 4);
  const yearly = r.period.preset === 'year';
  const scenes: Scene[] = [];

  scenes.push({
    key: 'welcome', title: 'Welcome',
    hl: yearly
      ? <>{b.first ? `${b.first}, what a ` : 'What a '}<em>year</em> it has been.</>
      : <>{b.first ? `${b.first}, look ` : 'Look '}<em>how far</em> you have come.</>,
    theme: { bg: ORANGE, ink: INK, soft: 'rgba(255,255,255,.35)', muted: '#5a3300', acc: '#FFD25E' },
    deco: [['star', 520, -70, 100, '#FFD25E', -12], ['tag', 350, 440, 0, '#B8F5D0', 6, `Hello ${year}`]],
    body: () => (
      <>
        <span className="rc-eb"><Sparkle size={18} weight="fill" color={INK} />{yearly ? 'Your year in learning' : w.label}</span>
        <div className="rc-cover">{year}</div>
        <p style={{ margin: '26px 0 0', fontSize: 22, lineHeight: 1.45, fontWeight: 600, color: '#2b1600' }}>
          Everything you learned, built and earned on {b.appName} {w.when}.
        </p>
        <div className="rc-me"><Avatar b={b} size={56} bg={INK} fg="#fff" /><div><b>{b.learner}</b><small>Learner at {b.appName}</small></div></div>
      </>
    ),
  });

  if (r.courseCount > 0) scenes.push({
    key: 'courses', title: 'Courses',
    hl: <>You finished <em>{r.courseCount} {plural(r.courseCount, 'course')}</em> {w.courses}</>,
    theme: { bg: '#5FE0D2', ink: INK, soft: 'rgba(22,22,22,.07)', muted: '#0E4F48', acc: '#5FE0D2' },
    deco: [['spark', 530, -60, 90, ORANGE, 14], ['dot', 625, 300, 60, '#FFD25E', 0]],
    body: run => (
      <>
        <span className="rc-eb"><MonitorPlay size={18} weight="duotone" color={INK} />Your courses</span>
        <div className="rc-big rc-in"><b><N v={r.courseCount} run={run} /></b><span>{plural(r.courseCount, 'course')}<br />finished</span></div>
        <div className="rc-tracks">
          {r.topCourses.map((c, i) => (
            <div key={c.title} className="rc-tr rc-in" style={{ '--d': `${0.3 + i * 0.15}s` } as CSSProperties}>
              <span className="tl"><Play size={26} weight="fill" /><i>{i + 1}</i></span>
              <span>{c.title}<small>Finished</small></span>
              <span className="pc">{c.score}%</span>
              {i === 0 && <span className="rc-stamp" style={{ '--d': '1s' } as CSSProperties}>Top score</span>}
            </div>
          ))}
        </div>
        {r.courseCount > r.topCourses.length && <div className="rc-more rc-in" style={{ '--d': '0.9s' } as CSSProperties}>+ {r.courseCount - r.topCourses.length} more {plural(r.courseCount - r.topCourses.length, 'course')} finished</div>}
        <Foot b={b} r={r} />
      </>
    ),
  });

  const work = [
    ...r.experiences.map(t => ({ t, kind: 'Virtual experience' })),
    ...r.paths.map(t => ({ t, kind: 'Learning path' })),
  ].slice(0, 3);
  if (work.length || r.assignmentCount || r.liveCount) scenes.push({
    key: 'projects', title: 'Projects',
    hl: r.experiences.length
      ? <>You stepped into <em>{r.experiences.length} real job {plural(r.experiences.length, 'role')}</em></>
      : <>You put your <em>skills to work</em></>,
    theme: { bg: '#B8F5D0', ink: '#0B3D22', soft: 'rgba(255,255,255,.6)', muted: '#2F6B49', acc: '#B8F5D0' },
    deco: [['star', 530, -60, 86, '#FF8FB1', -8], ['squig', 330, 672, 220, '#FFFFFF', 0]],
    body: run => (
      <>
        <span className="rc-eb"><Briefcase size={18} weight="duotone" color="#0B3D22" />{r.experiences.length ? 'Virtual experiences' : 'Your work'}</span>
        {work.length > 0 && (
          <div className="rc-rail">
            {work.map((x, i) => (
              <div key={x.t} className="rc-step rc-in" style={{ '--d': `${0.3 + i * 0.3}s` } as CSSProperties}>
                <span className="mk">{x.kind === 'Learning path' ? <Path size={22} weight="bold" /> : <Check size={22} weight="bold" />}</span>
                <span>{x.t}<small>{x.kind}</small></span>
              </div>
            ))}
          </div>
        )}
        {(r.assignmentCount > 0 || r.liveCount > 0) && (
          <div className="rc-tiles">
            {r.assignmentCount > 0 && <div className="rc-tile"><b><ClipboardText size={30} weight="duotone" /><N v={r.assignmentCount} run={run} /></b><small>{plural(r.assignmentCount, 'assignment')} submitted</small></div>}
            {r.liveCount > 0 && <div className="rc-tile"><b><VideoCamera size={30} weight="duotone" /><N v={r.liveCount} run={run} /></b><small>live {plural(r.liveCount, 'session')} attended</small></div>}
          </div>
        )}
        <Foot b={b} r={r} />
      </>
    ),
  });

  if (r.certCount > 0) {
    const fan = ['translate(-50%,0) rotate(-4deg)', 'translate(-47%,104px) rotate(2deg)', 'translate(-53%,208px) rotate(-1deg)'];
    scenes.push({
      key: 'certificates', title: 'Certificates',
      hl: <>You earned <em>{r.certCount} {plural(r.certCount, 'certificate')}</em></>,
      theme: { bg: '#FFD25E', ink: '#2E2300', soft: 'rgba(255,255,255,.45)', muted: '#6B5200', acc: '#FFD25E' },
      deco: [['spark', 530, -60, 90, ORANGE, 12], ['tag', 380, 486, 0, '#FFFFFF', -6, `${r.certCount} earned!`]],
      body: () => (
        <>
          <span className="rc-eb"><Certificate size={18} weight="duotone" color="#2E2300" />Certificates</span>
          <div className="rc-certs">
            {r.certificates.map((c, i) => (
              <div key={`${c.title}-${i}`} className="rc-cc" style={{ transform: fan[i], '--d': `${0.3 + i * 0.3}s` } as CSSProperties}>
                <span className="seal"><Medal size={34} weight="duotone" /></span>
                <div className="t">{c.kind}</div><div className="n">{c.title}</div>
                <div className="m"><span>{b.learner}</span><span>{c.detail}</span></div>
              </div>
            ))}
          </div>
          <Foot b={b} r={r} />
        </>
      ),
    });
  }

  const counts = r.months.map(m => m.count);
  const max = Math.max(0, ...counts);
  if (max > 0) {
    const best = counts.indexOf(max);
    scenes.push({
      key: 'consistency', title: 'Busiest month',
      hl: <><em>{monthName(r.months[best].month)}</em> was your biggest month</>,
      theme: { bg: INK, ink: '#FFFFFF', soft: 'rgba(255,255,255,.1)', muted: 'rgba(255,255,255,.65)', acc: ORANGE },
      deco: [['star', 530, -60, 95, '#FFD25E', 10], ['dot', 625, 320, 60, ORANGE, 0]],
      body: run => (
        <>
          <span className="rc-eb"><CalendarCheck size={18} weight="duotone" color="#fff" />Finished each month</span>
          <div className="rc-chart">
            {r.months.map(({ month, count }, i) => (
              <div key={month} className={`c${i === best ? ' top' : ''}`}>
                <b className="rc-rise" style={{ height: `${(count / max) * 100}%`, '--d': `${0.2 + i * 0.05}s` } as CSSProperties} />
                <span>{monthName(month).charAt(0)}</span>
              </div>
            ))}
          </div>
          {(r.longestStreak > 0 || r.xp > 0) && (
            <div className="rc-tiles">
              {r.longestStreak > 0 && <div className="rc-tile"><b><Fire size={28} weight="fill" color={ORANGE} /><N v={r.longestStreak} run={run} /></b><small>day streak, your longest</small></div>}
              {r.xp > 0 && <div className="rc-tile"><b><Lightning size={28} weight="fill" color="#FFD25E" /><N v={r.xp} run={run} /></b><small>XP earned</small></div>}
            </div>
          )}
          <Foot b={b} r={r} />
        </>
      ),
    });
  }

  if (r.topPercent) scenes.push({
    key: 'top', title: 'Top learner',
    hl: <>You are in the <em>top {r.topPercent}%</em> of learners</>,
    theme: { bg: '#FF8FB1', ink: '#3A0A1C', soft: 'rgba(255,255,255,.4)', muted: '#7A2846', acc: '#FF8FB1' },
    deco: [['spark', 530, -60, 95, '#B8F5D0', -10], ['tag', 400, 450, 0, '#FFD25E', 7, `Top ${r.topPercent}%`]],
    body: run => (
      <>
        <span className="rc-eb"><Trophy size={18} weight="duotone" color="#3A0A1C" />Ranked by XP</span>
        <div className="rc-pct">top <N v={r.topPercent!} run={run} /><small>%</small></div>
        <p style={{ margin: '22px 0 0', fontSize: 20, fontWeight: 700 }}>
          of learners on {b.appName}{r.badgeCount > 0 ? `, and ${r.badgeCount} ${plural(r.badgeCount, 'badge')} on the way` : ''}
        </p>
        {r.badgeCount > 0 && (
          <div className="rc-badges">
            {[Trophy, Fire, Target, Star, Medal].slice(0, Math.min(r.badgeCount, 5)).map((Icon, i) => (
              <span key={i} className="rc-pop" style={{ '--d': `${0.6 + i * 0.15}s` } as CSSProperties}><Icon size={38} weight="duotone" /></span>
            ))}
          </div>
        )}
        <Foot b={b} r={r} />
      </>
    ),
  });

  return scenes;
}

/** A slide's sticker card. `play` replays its entrances. */
export function SceneCard({ scene, play, style }: { scene: Scene; play: boolean; style?: CSSProperties }) {
  const t = scene.theme;
  return (
    <div className={`rc-stk${play ? ' play' : ''}`}
      style={{ '--cbg': t.bg, '--cink': t.ink, '--csoft': t.soft, '--cmuted': t.muted, ...style } as CSSProperties}>
      <div className="rc-pad">{scene.body(play)}</div>
      <span className="rc-sheen" />
    </div>
  );
}

/** One sticker beside a card, at the card's world position. */
export function SceneDeco({ d, at, on }: { d: Deco; at: { x: number; y: number }; on: boolean }) {
  const [kind, dx, dy, size, colour, tilt, text] = d;
  const style: CSSProperties = {
    left: at.x + dx, top: at.y + dy, '--r': `${tilt}deg`,
    transform: `rotate(${tilt}deg) scale(${on ? 1 : 0})`, transition: 'transform .5s cubic-bezier(.3,1.7,.5,1)',
  } as CSSProperties;
  if (kind === 'tag') return <div className="rc-deco tag" style={{ ...style, background: colour }}>{text}</div>;
  if (kind === 'dot') return <div className="rc-deco dot" style={{ ...style, width: size, height: size, background: colour }} />;
  if (kind === 'squig') return <div className="rc-deco squig" style={{ ...style, width: size, height: 60 }}><svg viewBox="0 0 220 60"><path d="M6 30c20-28 40 28 60 0s40 28 60 0 40 28 60 0 30 20 30 0" stroke={colour} /></svg></div>;
  return <div className="rc-deco star" style={{ ...style, width: size, height: size }}><svg viewBox="0 0 100 100"><path d={kind === 'star' ? STAR_PATH : SPARK_PATH} fill={colour} /></svg></div>;
}

/** Glows, rings and dotted patches for a set of card positions, plus one wave through them. */
export function Backdrop({ pos }: { pos: { x: number; y: number }[] }) {
  const pts = pos.map(p => [p.x + 300, p.y + 420]);
  let wave = `M${pts[0][0] - 600} ${pts[0][1] + 200}`;
  pts.forEach(([x, y]) => { wave += ` S ${x - 200} ${y + 260}, ${x} ${y}`; });
  const end = pts[pts.length - 1];
  wave += ` S ${end[0] + 400} ${end[1] - 300}, ${end[0] + 800} ${end[1] - 100}`;
  return (
    <>
      {pos.map((p, i) => (
        <div key={i}>
          <div className="rc-bg glow" style={{ left: p.x - 250, top: p.y - 230, width: 1100, height: 1100 }} />
          <div className="rc-bg rings" style={i % 2 === 0 ? { left: p.x + 330, top: p.y - 420, width: 640, height: 640 } : { left: p.x - 380, top: p.y + 380, width: 560, height: 560 }} />
          <div className="rc-bg dots" style={{ left: p.x + (i % 2 ? 470 : -190), top: p.y + (i % 2 ? -200 : 470), width: 240, height: 200 }} />
        </div>
      ))}
      <svg className="rc-bg wave" width="1" height="1"><path d={wave} /></svg>
    </>
  );
}

/** A saved slide (1080 x 1920 at 3x): the headline over the card, on the brand colour. */
export function SlideImage({ scene, b }: { scene: Scene; b: Brand }) {
  const k = 320 / CARD_W;
  return (
    <div style={{ position: 'relative', width: SLIDE_W, height: SLIDE_H, overflow: 'hidden', background: b.ground, fontFamily: 'var(--platform-body-font, inherit)' }}>
      <div className="rc-bg glow" style={{ left: -200, top: 120, width: 760, height: 760 }} />
      <div className="rc-bg rings" style={{ left: 170, top: -230, width: 420, height: 420 }} />
      <div className="rc-hl" style={{ position: 'absolute', left: 26, right: 26, top: 52, fontSize: 34, '--acc': scene.theme.acc } as CSSProperties}>{scene.hl}</div>
      <div style={{ position: 'absolute', left: 20, top: 196, width: CARD_W, height: CARD_H, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        <SceneCard scene={scene} play={false} style={{ left: 0, top: 0 }} />
      </div>
      <div style={{ position: 'absolute', left: 26, right: 26, bottom: 18, display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: 'rgba(255,255,255,.85)' }}>
        <span className="rc-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" style={{ width: 14, height: 14 }} />}{b.appName}</span>
        <span>{b.site}</span>
      </div>
    </div>
  );
}

// ---- The shareable card, in three sizes, on the brand colour ----

type Stat = { key: string; icon: ReactNode; value: number; label: string };

function stats(r: Recap): Stat[] {
  const s = 22;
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

function StatTile({ x, small }: { x: Stat; small?: boolean }) {
  return (
    <div style={{ background: '#fff', color: INK, borderRadius: 14, padding: small ? '6px 8px' : '10px 12px', display: 'flex', gap: small ? 6 : 9, alignItems: 'center', outline: `2px solid ${INK}`, outlineOffset: -2, minWidth: 0 }}>
      <span style={{ display: 'flex', flexShrink: 0, transform: small ? 'scale(.8)' : undefined }}>{x.icon}</span>
      <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: small ? 15 : 20, fontWeight: 900, lineHeight: 1 }}>{x.value.toLocaleString('en-GB')}</b><small style={{ display: 'block', fontSize: small ? 8.5 : 10.5, fontWeight: 700, color: '#5c6570', marginTop: 2 }}>{x.label}</small></span>
    </div>
  );
}

/** The card title with any year in it picked out: "My 2026 in learning". */
function CardTitle({ r, b, size }: { r: Recap; b: Brand; size: number }) {
  const parts = recapWording(r.period, b.first).card.split(/(\d{4})/);
  return <div style={{ fontSize: size, fontWeight: 900, letterSpacing: '-.03em', lineHeight: 1.02 }}>{parts.map((p, i) => (/^\d{4}$/.test(p) ? <span key={i} style={{ color: ORANGE }}>{p}</span> : p))}</div>;
}

function Me({ b, size }: { b: Brand; size: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
      <Avatar b={b} size={size} bg={ORANGE} fg={INK} />
      <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: size * 0.4 }}>{b.learner}</b><small style={{ display: 'block', fontSize: size * 0.31, opacity: 0.8, fontWeight: 600 }}>Learner at {b.appName}</small></span>
    </div>
  );
}

function CardFoot({ b, size }: { b: Brand; size: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: size, fontWeight: 800, opacity: 0.85 }}>
      <span className="rc-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" style={{ width: size + 3, height: size + 3 }} />}{b.appName}</span>
      <span>{b.site}</span>
    </div>
  );
}

function CardShell({ b, w, h, children }: { b: Brand; w: number; h: number; children: ReactNode }) {
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: b.ground, color: '#fff', fontFamily: 'var(--platform-body-font, inherit)' }}>
      <div className="rc-bg glow" style={{ left: -w * 0.4, top: h * 0.25, width: w * 1.6, height: w * 1.6 }} />
      <div className="rc-bg rings" style={{ right: -w * 0.35, top: -w * 0.35, width: w * 0.8, height: w * 0.8 }} />
      <div style={{ position: 'relative', height: '100%' }}>{children}</div>
    </div>
  );
}

/** The shareable card, story size (saved as 1080 x 1920). */
export function StoryCard({ r, b }: { r: Recap; b: Brand }) {
  const top = r.topCourses[0];
  return (
    <CardShell b={b} w={SLIDE_W} h={SLIDE_H}>
      <div style={{ height: '100%', padding: '30px 22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Me b={b} size={42} />
        <CardTitle r={r} b={b} size={38} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{stats(r).map(x => <StatTile key={x.key} x={x} />)}</div>
        {top && <div style={{ background: ORANGE, color: INK, borderRadius: 14, padding: '11px 13px', fontSize: 12.5, fontWeight: 800, outline: `2px solid ${INK}`, outlineOffset: -2 }}><small style={{ display: 'block', fontSize: 10, letterSpacing: '.1em' }}>TOP COURSE</small>{top.title}, {top.score}%</div>}
        <div style={{ marginTop: 'auto' }}><CardFoot b={b} size={11} /></div>
      </div>
    </CardShell>
  );
}

/** The shareable card, post size (saved as 1080 x 1350). */
export function PostCard({ r, b }: { r: Recap; b: Brand }) {
  return (
    <CardShell b={b} w={SLIDE_W} h={POST_H}>
      <div style={{ height: '100%', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Me b={b} size={36} />
        <CardTitle r={r} b={b} size={30} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>{stats(r).map(x => <StatTile key={x.key} x={x} />)}</div>
        <div style={{ marginTop: 'auto' }}><CardFoot b={b} size={11} /></div>
      </div>
    </CardShell>
  );
}

/** The shareable card, landscape (saved as 1200 x 627, the shape LinkedIn and X show in the feed). */
export function LandscapeCard({ r, b }: { r: Recap; b: Brand }) {
  return (
    <CardShell b={b} w={LAND_W} h={LAND_H}>
      <div style={{ height: '100%', padding: '16px 18px 11px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr)', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Me b={b} size={28} />
            <CardTitle r={r} b={b} size={21} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, alignContent: 'start' }}>{stats(r).map(x => <StatTile key={x.key} x={x} small />)}</div>
        </div>
        <div style={{ marginTop: 'auto' }}><CardFoot b={b} size={9} /></div>
      </div>
    </CardShell>
  );
}
