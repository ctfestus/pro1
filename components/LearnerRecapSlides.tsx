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
  Check, Target, Sparkle, ClipboardText, CalendarCheck,
} from '@phosphor-icons/react';
import { CardMeta, ToolLogos } from '@/components/CardMeta';
import { learnerType, monthName, recapWording, type CatalogueCard, type LearnerType, type Recap } from '@/lib/learner-recap';

/** A slide card's design size; the story wall is built from these. */
export const CARD_W = 600;
export const CARD_H = 640;
/** A saved slide and the story-size card (saved at 3x: 1080 x 1920). */
export const SLIDE_W = 360;
export const SLIDE_H = 640;
export const POST_H = 450;
export const LAND_W = 400;
export const LAND_H = 209;
/** A saved slide, drawn at full size around a full-size card so nothing in it is scaled (saved as 1080 x 1920). */
export const SHOT_W = 680;
export const SHOT_H = 1209;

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
/* Courses: the best five as their catalogue cards, flying onto a pile (the best lands last, on
   top); any others flip over onto it first. Each card rests at --rest, so a saved slide needs no
   animation. */
.rc-big { display: flex; align-items: center; gap: 16px; margin-top: 10px } .rc-big b { font-size: 64px; font-weight: 900; letter-spacing: -.06em; line-height: .85 } .rc-big span { font-size: 21px; font-weight: 800; line-height: 1.15 }
.rc-stk.bare { background: transparent; outline: none; box-shadow: none; overflow: visible } .rc-stk.bare .rc-sheen { display: none }
.rc-pile { position: relative; flex: 1; margin: -38px -40px }
.rc-crs { position: absolute; left: 50%; top: 50%; width: 470px; margin: -222px 0 0 -235px; transform: var(--rest); perspective: 900px }
.rc-ccin { position: relative; transform-style: preserve-3d }
.rc-ccf { background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 2px rgba(16,24,40,.06), 0 14px 28px -14px rgba(16,24,40,.45) }
.rc-cov { position: relative; aspect-ratio: 16 / 9; margin: 14px 14px 0; border-radius: 9px; overflow: hidden; background: #0b0b0d }
.rc-cov > img { width: 100%; height: 100%; object-fit: cover; display: block }
.rc-nocov { position: absolute; inset: 0; display: grid; place-items: center; background: #E9ECEF }
.rc-sc { position: absolute; right: 10px; top: 10px; padding: 6px 14px; border-radius: 99px; background: ${ORANGE}; color: ${INK}; font-size: 18px; font-weight: 900; outline: 2px solid ${INK}; outline-offset: -2px }
.rc-ind { position: absolute; left: 0; top: 14px; max-width: 70%; padding: 5px 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: #F5D77A; color: #3d2e00; font-size: 14px; font-weight: 700 }
.rc-crs.rc-pth { width: 420px; height: 480px; margin: -240px 0 0 -210px; perspective: none }
/* Only the top card's pill shows; the ones underneath would peek out of its notch. */
.rc-pth:not(:last-of-type) .pth-btn { visibility: hidden }
.pth-panel { position: absolute; inset: 0 0 60px 0; border-radius: 22px 22px 22px 0; background: var(--tint); overflow: hidden; box-shadow: 0 14px 28px -14px rgba(16,24,40,.45) }
.pth-cover { position: relative; height: 38%; background: #0b0b0d } .pth-cover > img { width: 100%; height: 100%; object-fit: cover; display: block }
.pth-body { padding: 16px 22px 0; color: ${INK}; display: flex; flex-direction: column; gap: 10px }
.pth-t { margin: 0; font-size: 21px; line-height: 26px; font-weight: 600 }
.pth-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; font-size: 14px; color: #4b5160 }
.pth-list { display: flex; flex-direction: column; gap: 7px }
.pth-item { display: flex; align-items: center; gap: 9px; font-size: 14.5px; line-height: 19px; font-weight: 600; color: ${INK} }
.pth-item > i { flex-shrink: 0; width: 20px; height: 20px; border-radius: 50%; background: #15803D; color: #fff; display: grid; place-items: center }
.pth-moreitems { padding-left: 29px; font-size: 13px; color: #4b5160 }
.pth-foot { position: absolute; left: 0; bottom: 0; width: calc(100% - 156px); height: 61px; background: var(--tint); border-radius: 0 0 22px 22px }
.pth-btn { position: absolute; right: 0; bottom: 4px; height: 50px; display: inline-flex; align-items: center; gap: 8px; padding: 0 22px; border-radius: 999px; background: var(--deep); color: #fff; font-size: 16px; font-weight: 700; white-space: nowrap }
.rc-cbody { display: flex; flex-direction: column; min-height: 172px; padding: 18px 22px 22px; color: ${INK}; font-size: 13px; line-height: 18px }
.rc-ct { margin: 0; min-height: 50px; font-size: 20px; line-height: 25px; font-weight: 700 }
.rc-ccb { position: absolute; inset: 0; border-radius: 12px; background: #161E5A; outline: 3px solid ${INK}; outline-offset: -3px; display: grid; place-items: center; opacity: 0; transform: rotateY(180deg) }
.rc-ccb > i { width: 56px; height: 56px; border-radius: 50%; background: ${ORANGE}; outline: 3px solid ${INK}; outline-offset: -3px }
.rc-more { position: absolute; right: -24px; top: 44px; z-index: 2; padding: 9px 18px; border-radius: 99px; background: #fff; color: ${INK}; font-size: 24px; font-weight: 900; letter-spacing: -.02em; outline: 3px solid ${INK}; outline-offset: -3px; box-shadow: 5px 8px 0 rgba(22,22,22,.35); rotate: -6deg }
.rc-stk.play .rc-crs.fly { animation: rc-fly .65s cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d) }
@keyframes rc-fly { 0% { opacity: 0; transform: var(--from) } 25% { opacity: 1 } 75% { transform: var(--land) } 100% { transform: var(--rest) } }
.rc-stk.play .rc-crs.flip { animation: rc-drop .45s cubic-bezier(.3,1.3,.5,1) both; animation-delay: var(--d) }
@keyframes rc-drop { from { opacity: 0; transform: translateY(-70px) scale(1.08) } 1% { opacity: 1 } }
.rc-stk.play .rc-crs.flip .rc-ccin { animation: rc-turn .45s ease-out both; animation-delay: var(--d) }
@keyframes rc-turn { from { transform: rotateY(180deg) } }
.rc-stk.play .rc-crs.flip .rc-ccb { animation: rc-backside .45s linear both; animation-delay: var(--d) }
@keyframes rc-backside { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0 } }
.rc-stk.play .rc-crs.flip .rc-ccf { animation: rc-frontside .45s linear both; animation-delay: var(--d) }
@keyframes rc-frontside { 0%, 49% { opacity: 0 } 50%, 100% { opacity: 1 } }
.rc-best { display: grid; grid-template-columns: 30px minmax(0,1fr) auto; gap: 12px; align-items: center; margin-top: 12px }
.rc-best i { width: 30px; height: 30px; border-radius: 50%; background: ${ORANGE}; outline: 2.5px solid ${INK}; outline-offset: -2.5px }
.rc-best small { display: block; font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--cmuted) }
.rc-best > span { font-size: 17px; font-weight: 800; line-height: 1.2 } .rc-best > b { font-size: 30px; font-weight: 900; letter-spacing: -.03em }
/* Learner type: a flat shape emblem, built piece by piece */
.rc-type { align-items: center; text-align: center }
.rc-type h4 { margin: 10px 0 0; font-size: 46px; font-weight: 900; letter-spacing: -.03em; line-height: 1.05 }
.rc-type p { margin: 8px 0 0; max-width: 420px; font-size: 18px; font-weight: 600; line-height: 1.4; color: var(--cmuted) }
.rc-why { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 14px } .rc-why > span { padding: 7px 14px; border-radius: 99px; background: var(--csoft); font-size: 14px; font-weight: 800 }
.rc-type .rc-foot { align-self: stretch }
.rc-sh { transform-box: fill-box; transform-origin: center }
.rc-stk.play .rc-sh { animation: rc-sh .6s cubic-bezier(.3,1.5,.5,1) both; animation-delay: var(--d, 0s) }
@keyframes rc-sh { from { transform: scale(0) } }
/* Projects */
.rc-rail { display: grid; gap: 14px; margin-top: 22px }
.rc-step { position: relative; display: grid; grid-template-columns: 44px minmax(0,1fr); gap: 14px; align-items: center; font-size: 17px; font-weight: 700 }
.rc-step .mk { position: relative; z-index: 1; width: 44px; height: 44px; border-radius: 50%; background: #0B3D22; color: #B8F5D0; display: grid; place-items: center }
.rc-step:not(:last-child)::after { content: ""; position: absolute; left: 19px; top: 48px; width: 6px; height: calc(100% - 38px); border-radius: 3px; background: #0B3D22 }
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
/* Headlines: white text, key words in the card's accent. Most land in three beats: a lead-in, the
   number in the card's colour, then what it means. */
.rc-hl { font-weight: 800; letter-spacing: -.03em; line-height: 1.03; color: #fff; text-wrap: balance }
.rc-hl em { font-style: normal; color: var(--acc, ${ORANGE}) }
.rc-hl .b1, .rc-hl .b2, .rc-hl .b3 { display: block }
.rc-hl .b1 { font-size: .4em; font-weight: 700; letter-spacing: -.01em }
.rc-hl .b2 { font-size: 1.2em; color: var(--acc, ${ORANGE}); margin: 8px 0 12px; line-height: .95 }
.rc-hl .b3 { font-size: .34em; font-weight: 600; letter-spacing: 0; line-height: 1.35; color: rgba(255,255,255,.88) }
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
  /** A one-line headline, or three beats: the lead-in, the number and what it means. */
  hl: ReactNode | [string, string, string];
  theme: Theme;
  deco: Deco[];
  body: (run: boolean) => ReactNode;
  /** No sticker card behind the body: it sits straight on the background. */
  bare?: boolean;
}

/** A slide's headline, as one line or in its three beats. */
/** Where the best five rest on the courses pile, from the top card (the best) down: x, y, turn. */
const PILE: [number, number, number][] = [[0, -2, -1], [10, 4, 5], [-8, -10, -3], [14, -6, 4], [-14, 8, -6]];

/** A finished course or virtual experience as its catalogue card (cover, title, level, tags and
 *  tools), with a course's score or an experience's industry on the cover. It flies in from `from`, or flips over from its back, and rests at `rest`. */
function CourseCard({ c, rest, from, land, flip, delay }: {
  c: CatalogueCard & { score?: number; industry?: string }; rest: string; from?: string; land?: string; flip?: boolean; delay: number;
}) {
  return (
    <div className={`rc-crs ${flip ? 'flip' : 'fly'}`} style={{ '--rest': rest, '--from': from, '--land': land, '--d': `${delay}s` } as CSSProperties}>
      <div className="rc-ccin">
        <div className="rc-ccf">
          <div className="rc-cov">
            {c.image
              ? <img src={c.image} alt="" crossOrigin="anonymous" />
              : <span className="rc-nocov"><MonitorPlay size={34} weight="duotone" color="#8a929c" /></span>}
            {c.score != null && <b className="rc-sc">{c.score}%</b>}
            {c.industry && <span className="rc-ind">{c.industry}</span>}
          </div>
          <div className="rc-cbody">
            <p className="rc-ct">{c.title}</p>
            <CardMeta tags={c.tags} level={c.level || undefined} tools={c.tools} text={INK} muted="#5c6570" />
          </div>
        </div>
        {flip && <div className="rc-ccb"><i /></div>}
      </div>
    </div>
  );
}

/** The landing page's path tint: 16% of the brand colour on white. Worked out here rather than
 *  with color-mix(), which the saved image (html2canvas) cannot read. */
function paleTint(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#EEF0FF';
  const v = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(255 - (255 - c) * 0.16).toString(16).padStart(2, '0');
  return `#${mix(v >> 16)}${mix((v >> 8) & 255)}${mix(v & 255)}`;
}

/** A finished learning path as its catalogue card: the cover over a panel in a pale tint of the
 *  brand colour, with the title, item count and tools, then the items it holds, each ticked, and a
 *  Completed pill in the notch where the landing page has its View path button. */
const PATH_ITEMS = 4;
function PathCardView({ p, b, rest, from, land, delay }: {
  p: Recap['paths'][number]; b: Brand; rest: string; from: string; land: string; delay: number;
}) {
  return (
    <div className="rc-crs fly rc-pth" style={{ '--rest': rest, '--from': from, '--land': land, '--d': `${delay}s`, '--tint': paleTint(b.ground), '--deep': b.ground } as CSSProperties}>
      <div className="pth-panel">
        <div className="pth-cover">{p.image ? <img src={p.image} alt="" crossOrigin="anonymous" /> : <span className="rc-nocov"><Path size={34} weight="bold" color="#8a929c" /></span>}</div>
        <div className="pth-body">
          <p className="pth-t">{p.title}</p>
          {(p.items.length > 0 || p.tools.length > 0) && (
            <div className="pth-row"><span>{p.items.length > 0 ? `${p.items.length} ${plural(p.items.length, 'learning item')}` : ''}</span>{p.tools.length > 0 && <ToolLogos tools={p.tools} muted="#4b5160" />}</div>
          )}
          {p.items.length > 0 && (
            <div className="pth-list">
              {p.items.slice(0, PATH_ITEMS).map((t, i) => <span key={i} className="pth-item"><i><Check size={13} weight="bold" /></i>{t}</span>)}
              {p.items.length > PATH_ITEMS && <span className="pth-moreitems">and {p.items.length - PATH_ITEMS} more</span>}
            </div>
          )}
        </div>
      </div>
      <div className="pth-foot" />
      <span className="pth-btn"><Check size={18} weight="bold" />Completed</span>
    </div>
  );
}

export function Headline({ hl }: { hl: Scene['hl'] }) {
  if (!Array.isArray(hl)) return <>{hl}</>;
  // the number's words never break inside ("Hands-on" stays whole)
  const words = hl[1].split(' ').map((word, i) => <span key={i} style={{ whiteSpace: 'nowrap' }}>{i ? ' ' : ''}{word}</span>);
  return <><span className="b1">{hl[0]}</span><span className="b2">{words}</span><span className="b3">{hl[2]}</span></>;
}

const d = (s: number) => ({ '--d': `${s}s` } as CSSProperties);
/** A flat shape that pops in, in turn, when its card plays. */
const shape = (delay: number, el: ReactNode) => <g className="rc-sh" style={d(delay)}>{el}</g>;

/** The five learner types: a name, a line, and an emblem of flat shapes (viewBox 300 x 300). */
export const TYPES: Record<LearnerType, { name: string; line: string; emblem: ReactNode }> = {
  skill: { name: 'Skill Builder', line: 'You kept learning and levelling up, one course at a time.', emblem: <>
    {shape(0, <rect x="30" y="170" width="70" height="100" rx="14" fill="#F6B9A0" />)}{shape(0.12, <rect x="115" y="120" width="70" height="150" rx="14" fill={ORANGE} />)}
    {shape(0.24, <rect x="200" y="70" width="70" height="200" rx="14" fill="#3E93FF" />)}{shape(0.38, <circle cx="235" cy="36" r="24" fill="#161E5A" />)}
    {shape(0.46, <rect x="20" y="262" width="260" height="18" rx="9" fill="#161E5A" />)}</> },
  hands: { name: 'Hands-on Pro', line: 'You learned by doing: real job roles and real deliverables.', emblem: <>
    {shape(0, <circle cx="112" cy="150" r="92" fill="#3E93FF" />)}{shape(0.12, <circle cx="188" cy="150" r="92" fill={ORANGE} />)}
    {shape(0.26, <path d="M150 79 A92 92 0 0 1 150 221 A92 92 0 0 1 150 79Z" fill="#161E5A" />)}{shape(0.38, <rect x="132" y="132" width="36" height="36" rx="8" fill="#F3EEE4" />)}</> },
  cert: { name: 'Certified Pro', line: 'You turned your learning into proof you can show.', emblem: <>
    {shape(0, <path d="M105 200 L80 290 L118 268 L140 296 L150 210Z" fill={ORANGE} />)}{shape(0, <path d="M195 200 L220 290 L182 268 L160 296 L150 210Z" fill={ORANGE} />)}
    {shape(0.1, <rect x="40" y="20" width="220" height="220" rx="44" fill="#161E5A" />)}{shape(0.22, <circle cx="150" cy="130" r="84" fill="#FFD25E" />)}
    {shape(0.33, <circle cx="150" cy="130" r="54" fill="#F3EEE4" />)}{shape(0.43, <circle cx="150" cy="130" r="24" fill="#3E93FF" />)}</> },
  streak: { name: 'Steady Streaker', line: 'You showed up again and again, and it added up.', emblem: <>
    {shape(0, <path d="M10 210 C 70 120, 120 280, 180 190 S 260 110, 292 150" fill="none" stroke="#3E93FF" strokeWidth="30" strokeLinecap="round" />)}
    {shape(0.15, <circle cx="40" cy="168" r="12" fill="#F6B9A0" />)}{shape(0.25, <circle cx="105" cy="214" r="18" fill={ORANGE} />)}
    {shape(0.35, <circle cx="180" cy="150" r="26" fill="#FFD25E" />)}{shape(0.45, <circle cx="250" cy="92" r="36" fill="#161E5A" />)}</> },
  live: { name: 'Live Learner', line: 'You learned with others, live, and kept coming back.', emblem: <>
    {shape(0, <circle cx="190" cy="120" r="80" fill={ORANGE} />)}
    {shape(0.14, <path d="M30 90 h150 a24 24 0 0 1 24 24 v80 a24 24 0 0 1 -24 24 h-90 l-40 40 v-40 h-20 a24 24 0 0 1 -24 -24 v-80 a24 24 0 0 1 24 -24z" fill="#3E93FF" />)}
    {shape(0.3, <circle cx="74" cy="154" r="12" fill="#F3EEE4" />)}{shape(0.36, <circle cx="117" cy="154" r="12" fill="#F3EEE4" />)}{shape(0.42, <circle cx="160" cy="154" r="12" fill="#F3EEE4" />)}</> },
};
const Emblem = ({ type, size }: { type: LearnerType; size: number }) => (
  <svg viewBox="0 0 300 300" width={size} height={size} style={{ display: 'block', overflow: 'visible' }}>{TYPES[type].emblem}</svg>
);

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
  const activeMonths = r.months.filter(m => m.count > 0).length;
  const n = (v: number, one: string, many?: string) => `${v.toLocaleString('en-GB')} ${plural(v, one, many)}`;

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

  if (r.courseCount > 0) {
    const top = r.courses.reduce((x, c) => (c.score > x.score ? c : x), r.courses[0]);
    // The best five fly onto a pile one by one, the best landing last, on top; any others flip on
    // first, underneath.
    const flyers = r.courses.slice(0, 5).reverse();
    const flips = r.courses.slice(5);
    const flyFrom = flips.length ? 0.5 + flips.length * 0.28 : 0.35;
    const more = r.courseCount - Math.min(5, r.courses.length);
    const weeks = (Date.parse(r.period.to) - Date.parse(r.period.from)) / 6048e5 + 1 / 7;
    const every = Math.round(weeks / r.courseCount);
    scenes.push({
      key: 'courses', title: 'Courses',
      hl: [`${yearly ? 'This year you' : 'You'} finished`, n(r.courseCount, 'course'),
        r.courseCount === 1 ? `And you passed it with ${top.score}%.` : every <= 1 ? 'That is about one a week.' : `That is one every ${every} weeks.`],
      theme: { bg: '#5FE0D2', ink: INK, soft: 'rgba(22,22,22,.07)', muted: '#0E4F48', acc: '#5FE0D2' },
      deco: [['spark', -30, 520, 70, ORANGE, -10]],
      bare: true,
      body: () => (
        <>
          <div className="rc-pile">
            {flips.map((c, i) => (
              <CourseCard key={`f${i}`} c={c} flip delay={0.35 + i * 0.28}
                rest={`translate(${i * 5 - 8}px, ${-i * 3}px) rotate(${i % 2 ? 3 : -3}deg)`} />
            ))}
            {flyers.map((c, k) => {
              const [x, y, rot] = PILE[flyers.length - 1 - k];
              return (
                <CourseCard key={`c${k}`} c={c} delay={flyFrom + k * 0.55}
                  rest={`translate(${x}px, ${y}px) rotate(${rot}deg)`}
                  land={`translate(${x}px, ${y - 10}px) rotate(${rot}deg) scale(1.05)`}
                  from={k % 2 ? 'translate(440px, -260px) rotate(-26deg) scale(.85)' : 'translate(460px, 280px) rotate(24deg) scale(.85)'} />
              );
            })}
            {more > 0 && <span className="rc-more rc-pop" style={d(flyFrom + flyers.length * 0.55 + 0.1)}>+{more} more</span>}
          </div>
        </>
      ),
    });
  }

  // Learning paths as their catalogue cards, flying onto a pile like the courses.
  const paths = r.paths.slice(0, 3);
  if (paths.length) scenes.push({
    key: 'paths', title: 'Learning paths',
    hl: ['You finished', n(r.paths.length, 'path'), r.paths.length === 1 ? 'A whole learning path, every step of it.' : 'Whole learning paths, every step of them.'],
    theme: { bg: '#F6B9A0', ink: INK, soft: 'rgba(255,255,255,.5)', muted: '#7A3A22', acc: '#F6B9A0' },
    deco: [['dot', -24, 540, 56, '#FFD25E', 0]],
    bare: true,
    body: () => (
      <div className="rc-pile">
        {paths.map((p, k) => {
          const [x, y, rot] = PILE[paths.length - 1 - k];
          return (
            <PathCardView key={`p${k}`} p={p} b={b} delay={0.35 + k * 0.55}
              rest={`translate(${x}px, ${y}px) rotate(${rot}deg)`}
              land={`translate(${x}px, ${y - 10}px) rotate(${rot}deg) scale(1.05)`}
              from={k % 2 ? 'translate(440px, -260px) rotate(-26deg) scale(.85)' : 'translate(460px, 280px) rotate(24deg) scale(.85)'} />
          );
        })}
        {r.paths.length > paths.length && <span className="rc-more rc-pop" style={d(0.45 + paths.length * 0.55)}>+{r.paths.length - paths.length} more</span>}
      </div>
    ),
  });

  // Virtual experiences as their catalogue cards; without any, the slide shows the assignments
  // and live sessions.
  const ves = r.experiences.slice(0, 3);
  if (ves.length || r.assignmentCount || r.liveCount) scenes.push({
    key: 'projects', title: 'Projects',
    hl: r.experiences.length
      ? ['You stepped into', n(r.experiences.length, 'job role'),
        r.assignmentCount ? `and handed in ${n(r.assignmentCount, 'assignment')} along the way.` : r.liveCount ? `and joined ${n(r.liveCount, 'live session')}.` : 'Real work, done the way a team does it.']
      : ['You put your', 'skills to work', [r.assignmentCount && n(r.assignmentCount, 'assignment') + ' handed in', r.liveCount && n(r.liveCount, 'live session') + ' joined'].filter(Boolean).join(', ') + '.'],
    theme: { bg: '#B8F5D0', ink: '#0B3D22', soft: 'rgba(255,255,255,.6)', muted: '#2F6B49', acc: '#B8F5D0' },
    deco: ves.length ? [['star', -30, 520, 70, '#FF8FB1', -8]] : [['star', 530, -60, 86, '#FF8FB1', -8], ['squig', 330, 672, 220, '#FFFFFF', 0]],
    bare: ves.length > 0,
    body: run => ves.length ? (
      <div className="rc-pile">
        {ves.map((c, k) => {
          const [x, y, rot] = PILE[ves.length - 1 - k];
          return (
            <CourseCard key={`v${k}`} c={c} delay={0.35 + k * 0.55}
              rest={`translate(${x}px, ${y}px) rotate(${rot}deg)`}
              land={`translate(${x}px, ${y - 10}px) rotate(${rot}deg) scale(1.05)`}
              from={k % 2 ? 'translate(440px, -260px) rotate(-26deg) scale(.85)' : 'translate(460px, 280px) rotate(24deg) scale(.85)'} />
          );
        })}
        {r.experiences.length > ves.length && <span className="rc-more rc-pop" style={d(0.45 + ves.length * 0.55)}>+{r.experiences.length - ves.length} more</span>}
      </div>
    ) : (
      <>
        <span className="rc-eb"><Briefcase size={18} weight="duotone" color="#0B3D22" />Your work</span>
        <div className="rc-tiles">
          {r.assignmentCount > 0 && <div className="rc-tile"><b><ClipboardText size={30} weight="duotone" /><N v={r.assignmentCount} run={run} /></b><small>{plural(r.assignmentCount, 'assignment')} submitted</small></div>}
          {r.liveCount > 0 && <div className="rc-tile"><b><VideoCamera size={30} weight="duotone" /><N v={r.liveCount} run={run} /></b><small>live {plural(r.liveCount, 'session')} attended</small></div>}
        </div>
        <Foot b={b} r={r} />
      </>
    ),
  });

  if (r.certCount > 0) {
    const fan = ['translate(-50%,0) rotate(-4deg)', 'translate(-47%,104px) rotate(2deg)', 'translate(-53%,208px) rotate(-1deg)'];
    scenes.push({
      key: 'certificates', title: 'Certificates',
      hl: ['You earned', n(r.certCount, 'certificate'), 'Proof of your skills that you can share.'],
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
      hl: ['Your biggest month was', monthName(r.months[best].month), `${n(max, 'thing')} finished or attended in one month.`],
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
    hl: ['You are in the', `top ${r.topPercent}%`, `Only ${r.topPercent} in every 100 learners on ${b.appName} got this far.`],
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

  // Last, the learner's type, from where most of their period went.
  const type = learnerType(r);
  const ty = TYPES[type];
  const why = {
    skill: [n(r.courseCount, 'course'), r.courses.length ? `Best score ${Math.max(...r.courses.map(c => c.score))}%` : ''],
    hands: [r.experiences.length ? n(r.experiences.length, 'job role') : '', r.assignmentCount ? n(r.assignmentCount, 'assignment') : ''],
    cert: [n(r.certCount, 'certificate'), `Active in ${activeMonths} of ${r.months.length} months`],
    streak: [`${r.longestStreak} day streak`, `Active in ${activeMonths} of ${r.months.length} months`],
    live: [n(r.liveCount, 'live session'), `Active in ${activeMonths} of ${r.months.length} months`],
  }[type].filter(Boolean);
  scenes.push({
    key: 'type', title: 'Your learner type',
    hl: [yearly ? 'This year, you were a' : 'You were a', ty.name, ty.line],
    theme: { bg: '#F3EEE4', ink: INK, soft: 'rgba(22,22,22,.07)', muted: '#5c6570', acc: '#FFD25E' },
    deco: [['star', 530, -60, 100, ORANGE, -10], ['tag', 24, -28, 0, '#B8F5D0', -5, 'That is you!']],
    body: () => (
      <div className="rc-type" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <span className="rc-eb"><Sparkle size={18} weight="fill" color={INK} />Your learner type</span>
        <div style={{ marginTop: 14 }}><Emblem type={type} size={250} /></div>
        <h4>{ty.name}</h4>
        <p>{ty.line}</p>
        <div className="rc-why">{why.map(x => <span key={x}>{x}</span>)}</div>
        <Foot b={b} r={r} />
      </div>
    ),
  });

  return scenes;
}

/** A slide's sticker card. `play` replays its entrances. */
export function SceneCard({ scene, play, style }: { scene: Scene; play: boolean; style?: CSSProperties }) {
  const t = scene.theme;
  return (
    <div className={`rc-stk${play ? ' play' : ''}${scene.bare ? ' bare' : ''}`}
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

/** A saved slide (1080 x 1920): the headline over the card, on the brand colour. */
export function SlideImage({ scene, b }: { scene: Scene; b: Brand }) {
  return (
    <div style={{ position: 'relative', width: SHOT_W, height: SHOT_H, overflow: 'hidden', background: b.ground, fontFamily: 'var(--platform-body-font, inherit)' }}>
      <div className="rc-bg glow" style={{ left: -380, top: 220, width: 1440, height: 1440 }} />
      <div className="rc-bg rings" style={{ left: 330, top: -420, width: 760, height: 760 }} />
      <div className="rc-hl" style={{ position: 'absolute', left: 48, right: 48, top: 96, fontSize: 64, '--acc': scene.theme.acc } as CSSProperties}><Headline hl={scene.hl} /></div>
      <SceneCard scene={scene} play={false} style={{ left: 40, top: 392 }} />
      <div style={{ position: 'absolute', left: 48, right: 48, bottom: 36, display: 'flex', justifyContent: 'space-between', fontSize: 21, fontWeight: 800, color: 'rgba(255,255,255,.85)' }}>
        <span className="rc-logo">{b.iconUrl && <img src={b.iconUrl} alt="" crossOrigin="anonymous" style={{ width: 26, height: 26 }} />}{b.appName}</span>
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

/** The learner type as a pill, on every size of card. */
function TypePill({ r, size }: { r: Recap; size: number }) {
  const type = learnerType(r);
  return (
    <div style={{ display: 'inline-flex', alignSelf: 'flex-start', alignItems: 'center', gap: size * 0.3, background: '#F3EEE4', color: INK, borderRadius: 99, padding: `${size * 0.15}px ${size * 0.45}px ${size * 0.15}px ${size * 0.15}px`, outline: `2px solid ${INK}`, outlineOffset: -2 }}>
      <span style={{ width: size, height: size, borderRadius: '50%', background: '#fff', display: 'grid', placeItems: 'center' }}><Emblem type={type} size={size * 0.72} /></span>
      <b style={{ fontSize: size * 0.46, fontWeight: 800 }}>{TYPES[type].name}</b>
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
  const top = r.courses.reduce<Recap['courses'][number] | undefined>((x, c) => (!x || c.score > x.score ? c : x), undefined);
  return (
    <CardShell b={b} w={SLIDE_W} h={SLIDE_H}>
      <div style={{ height: '100%', padding: '30px 22px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Me b={b} size={42} />
        <CardTitle r={r} b={b} size={38} />
        <TypePill r={r} size={28} />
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
        <TypePill r={r} size={26} />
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
            <TypePill r={r} size={20} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, alignContent: 'start' }}>{stats(r).map(x => <StatTile key={x.key} x={x} small />)}</div>
        </div>
        <div style={{ marginTop: 'auto' }}><CardFoot b={b} size={9} /></div>
      </div>
    </CardShell>
  );
}
