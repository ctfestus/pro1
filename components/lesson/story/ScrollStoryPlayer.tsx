'use client';

// The Scroll story as learners see it. The screen stays pinned while they scroll, and how far they
// have scrolled sets the scene (see storyPlan in lib/scroll-story.ts). Positions are written straight
// to the elements on each frame; React only draws again when the open topic or note changes.
//
// Where a pinned screen cannot work (inside a tab or a collapsible section, or a window too small for
// the words) the same story shows as a plain page.

import './story.css';
import { useLayoutEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { ArrowDown } from '@phosphor-icons/react';
import { ChartScope } from '@/components/charts/parts';
import { LessonChartPanelView } from '@/components/charts/LessonChartBlock';
import { LessonIcon } from '@/components/lesson/LessonIcon';
import { LessonRenderer } from '@/components/lesson/LessonRenderer';
import { StoryTaskView, type TaskAnswer } from '@/components/lesson/story/StoryTaskView';
import { StoryPicture } from '@/components/lesson/story/StoryPicture';
import { resolveLessonIconKey } from '@/lib/lesson-icons';
import { BACK, HIGHLIGHT_TYPES, MENU, NOTE, RISE, chartForNote, inkOn, isLive, scrollStoryText, shownNotes, storyHolds, storyPlan, topicName, topicStop, type ScrollStoryData, type StoryTopic } from '@/lib/scroll-story';

/** The opening screen's star, which turns as the learner scrolls. */
export const STAR = 'M50 16V84M16 50H84M26 26L74 74M74 26L26 74';
const MIN_HEIGHT = 380;
/** Space above and below the pinned screen, so it sits in the lesson card like the other blocks. */
const GAP = 16;
/** Space inside the card of a topic learners work in. */
const PAD = 16;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ramp = (p: number, a: number, b: number) => { const k = clamp((p - a) / (b - a)); return k * k * (3 - 2 * k); };
const isBlue = (hex: string) => { const n = parseInt(hex.slice(1), 16), b = n & 255; return b > n >> 16 && b > ((n >> 8) & 255); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The player's scrolling area. Null when there is none, or when something in between cuts off the
 *  overflow without scrolling, where nothing can stay pinned. */
function findScroller(el: HTMLElement): HTMLElement | null {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if (o === 'visible' || o === 'clip') continue;
    return o !== 'hidden' && n.scrollHeight > n.clientHeight + 1 ? n : null;
  }
  return null;
}
const topIn = (el: HTMLElement, root: HTMLElement) => el.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientTop;

function TopicVisual({ t, dark, height, on = '' }: { t: StoryTopic; dark: boolean; height: number; on?: string }) {
  const d = useMemo(() => chartForNote(t.chart, on), [t.chart, on]);
  if (t.visual === 'image') return t.image ? <img src={t.image} alt={t.alt} draggable={false} /> : null;
  const type = t.chart.charts[0].spec.type;
  return (
    <ChartScope dark={dark}>
      <LessonChartPanelView d={d} i={0} dark={dark} accent={t.color} height={height} lit={on && !HIGHLIGHT_TYPES.includes(type) ? on : null} onLit={() => {}} />
    </ChartScope>
  );
}

/** Each chart task's answer, by topic. */
interface Answers { at: Record<number, TaskAnswer>; set: Dispatch<SetStateAction<Record<number, TaskAnswer>>> }

/** A topic learners work in: lesson elements, or a chart task. */
function TopicContent({ t, i, dark, answers }: { t: StoryTopic; i: number; dark: boolean; answers: Answers }) {
  if (t.visual === 'task') return t.task && <StoryTaskView task={t.task} dark={dark} at={answers.at[i]} set={a => answers.set(all => ({ ...all, [i]: a }))} />;
  return t.doc && <LessonRenderer inStory doc={t.doc} isDark={dark} accentColor={t.color} />;
}

export function ScrollStoryPlayer({ d, dark, startAt }: {
  d: ScrollStoryData; dark: boolean;
  /** Opens on this topic, for the instructor's learner view. */
  startAt?: number;
}) {
  const [plain, setPlain] = useState<TooSmall | 'always' | null>(null);
  // How far through the story the learner is, kept when it changes between the two layouts.
  const place = useRef(0);
  // Chart task answers, kept the same way.
  const [at, set] = useState<Answers['at']>({}), answers = { at, set };
  return plain
    ? <PlainStory d={d} dark={dark} answers={answers} small={plain === 'always' ? null : plain} place={place} again={() => setPlain(null)} />
    : <PinnedStory d={d} dark={dark} answers={answers} startAt={startAt} place={place} cannotPin={setPlain} />;
}

/** The scrolling area, and the size it had when the story did not fit. */
interface TooSmall { root: HTMLElement; w: number; h: number }

function PlainStory({ d, dark, answers, small, place, again }: { d: ScrollStoryData; dark: boolean; answers: Answers; small: TooSmall | null; place: RefObject<number>; again: () => void }) {
  const page = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = page.current;
    if (!small || !el) return;
    const { root, w, h } = small;
    if (place.current > 0 && place.current < 1) root.scrollTop += topIn(el, root) + place.current * el.offsetHeight;
    // Pin again once there is more room, for example when a phone is turned back.
    const ro = new ResizeObserver(() => {
      if (root.clientHeight <= h + 20 && root.clientWidth <= w + 20) return;
      place.current = clamp(-topIn(el, root) / el.offsetHeight);
      again();
    });
    ro.observe(root);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [small]);
  return (
    <section ref={page} className="lesson-story-plain" data-dark={dark} aria-label={d.title || 'Story'}>
      {d.title && <p className="ls-title" style={{ background: d.color, color: inkOn(d.color) }}>{d.title}</p>}
      {d.heading && <p className="ls-heading">{d.heading}</p>}
      {d.topics.map((t, i) => !t.hidden && (
        <div key={i} className="ls-topic">
          <div className="ls-bar" style={{ background: t.color, color: inkOn(t.color) }}><LessonIcon name={t.icon} size={24} /><span>{topicName(t, i)}</span></div>
          {isLive(t) ? <TopicContent t={t} i={i} dark={dark} answers={answers} /> : <><TopicVisual t={t} dark={dark} height={260} />{shownNotes(t).map((n, j) => <p key={j}>{n.text}</p>)}</>}
        </div>
      ))}
      {d.compare.on && (
        <div className="ls-sides">
          {d.compare.sides.map((s, i) => (
            <div key={i}><StoryPicture url={s.image} side={i} /><p className="ls-side">{s.name}</p><p className="ls-ct">{s.title}</p><p>{s.text}</p></div>
          ))}
        </div>
      )}
    </section>
  );
}

function PinnedStory({ d, dark, answers, startAt, place, cannotPin }: { d: ScrollStoryData; dark: boolean; answers: Answers; startAt?: number; place: RefObject<number>; cannotPin: (why: TooSmall | 'always') => void }) {
  // How far, in steps, each topic's content is taller than its card. Answers and results make it grow.
  const [tall, setTall] = useState<number[]>([]);
  const plan = useMemo(() => storyPlan(d, tall), [d, tall]);
  // The topic the learner is in or past, and how far into it, to stay there when an earlier one grows.
  const spot = useRef<{ i: number; past: number } | null>(null);
  const film = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null);
  const at = useRef<Record<string, HTMLElement | null>>({});
  const ref = (k: string) => (e: HTMLElement | null) => { at.current[k] = e; };
  const [open, setOpen] = useState({ t: -1, n: -1 });
  // The room each topic's chart has, once its title and notes are measured.
  const [heights, setHeights] = useState<number[]>([]);
  const seek = useRef<(p: number) => void>(() => {});
  const skip = useRef<() => void>(() => {});
  const started = useRef(false);
  const [shows, setShows] = useState(0);

  useLayoutEffect(() => {
    const el = film.current!, st = stage.current!;
    // Not on screen yet (a closed panel, the other half of a split view): start once it shows.
    if (!el.getClientRects().length) {
      const wait = new ResizeObserver(() => { if (el.getClientRects().length) setShows(n => n + 1); });
      wait.observe(el);
      return () => wait.disconnect();
    }
    const scroller = findScroller(el);
    if (!scroller) { cannotPin('always'); return; }
    const root = scroller, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const holds = storyHolds(plan, d.compare.on);
    let SH = 0, cw = 0, P = 0, want = 0, raf = 0, last = 0, step = 0, nameH = [0, 0], cardH = [0, 0];
    // The menu's first row and row height, an open topic's bar, and its card.
    let listTop = 0, bh = 0, gap = 0, ht = 0, barH = 62, ct = 0, cardSpace = 0;
    const $ = (k: string) => at.current[k];
    const unit = () => root.clientHeight * 0.62;
    const top = () => topIn(el, root) - GAP;
    // Hiding the button in use would leave the keyboard nowhere, so the story takes the focus.
    const letGo = (e: HTMLElement) => { if (e.contains(document.activeElement)) el.focus({ preventScroll: true }); };

    const put = (k: string, y: number, o: number, h?: number, transform = '') => {
      const e = $(k);
      if (!e) return;
      e.style.top = `${y}px`;
      if (h !== undefined) e.style.height = `${h}px`;
      e.style.opacity = String(o);
      e.style.transform = transform;
      if (o < 0.01) letGo(e);
      e.style.visibility = o < 0.01 ? 'hidden' : '';
    };

    function frame(p: number) {
      const T = plan.topics, first = T[0], n = T.length;
      $('edge')!.style.height = `${(100 * p) / plan.end}%`;
      const skipOff = T.some(q => p > q.a + 0.1 && p < q.z + BACK - 0.1) || (d.compare.on && p > plan.vs + 2.6);
      if (skipOff) letGo($('skip')!);
      $('skip')!.hidden = skipOff;

      // Opening: the title and a sign to scroll. Then a line drops, and all of it leaves upwards.
      const out = ramp(p, 1.35, 2);
      $('blue')!.style.opacity = String(1 - out);
      // Higher up on a phone, so the sign to scroll is above the bottom bar on arrival.
      const top = SH * (cw < 560 ? 0.08 : 0.2), under = top + $('open')!.offsetHeight + 20;
      put('open', mix(top, -SH * 0.35, out), 1 - ramp(p, 1.5, 2));
      $('spin')?.setAttribute('transform', `rotate(${calm ? 0 : p * 95} 50 50)`);
      put('cue', Math.min(under, SH - 60), calm ? Number(p < 1) : 1 - ramp(p, 0.1, 0.4));
      put('cord', mix(Math.max(SH * 0.68, under), -SH * 0.1, out), calm ? 0 : 1 - ramp(p, 1.7, 2), SH * 0.32 * ramp(p, 0.35, 1.1));

      // Menu, and the topic that opens from it.
      const begun = ramp(p, first.a, first.a + RISE);
      const live = T.map(q => ({ q, r: ramp(p, q.a, q.a + RISE) * (1 - ramp(p, q.z, q.z + BACK)) })), act = live.find(x => x.r > 0), r = act?.r ?? 0;
      const headY = mix(SH * 0.09, SH * 0.02, begun), list = n * (bh + gap) - gap;
      const rest = Math.max(listTop, SH * 0.56 - list / 2), mt = rest + (1 - begun) * clamp(SH - 64 - list - rest, 0, SH * 0.05), stagger = Math.min(0.14, 0.4 / n);
      const gone = d.compare.on ? ramp(p, plan.vs - 0.05, plan.vs + 0.5) : 0;
      put('heading', headY, ramp(p, 1.75, 2.2) * (1 - ramp(p, first.a, first.a + RISE * 0.7)));
      T.forEach((q, i) => {
        const inn = ramp(p, 2 + i * stagger, 2.4 + i * stagger), me = act?.q === q, y = mt + i * (bh + gap), o = inn * (me ? 1 : 1 - r) * (1 - gone);
        put(`bar${q.i}`, me ? mix(y, ht, r) : y, o, me ? mix(bh, barH, r) : bh, calm ? '' : `translateX(${(1 - inn) * (i % 2 ? -90 : 90)}px)`);
        const b = $(`bar${q.i}`) as HTMLButtonElement;
        b.tabIndex = o > 0.5 ? 0 : -1;
        b.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
        b.style.zIndex = me ? '2' : '1';

        // Its card, with the notes one at a time.
        const s = (p - q.a - RISE - q.lead) / NOTE, live = $(`live${q.i}`), notes = live ? [] : shownNotes(d.topics[q.i]);
        put(`card${q.i}`, ct, me ? ramp(r, 0.35, 1) : 0, live ? Math.min(cardSpace, live.offsetHeight + 2 * PAD) : cardSpace, calm ? '' : `translateY(${(1 - r) * 40}px)`);
        if (live) {
          $(`card${q.i}`)!.style.pointerEvents = me && r > 0.9 ? 'auto' : 'none';
          // Content taller than the card moves up as the learner scrolls, as it would on a page.
          live.style.transform = `translateY(${-clamp(p - topicStop(q), 0, q.over) * unit()}px)`;
          return;
        }
        if (!me) return;
        const plot = $(`card${q.i}`)!.querySelector<HTMLElement>('.cx-pl');
        if (plot) {
          // The chart draws itself: lines from the left, bars from the bottom, a pie by growing.
          const k = q.lead && !calm ? ramp(p, q.a + RISE * 0.7, q.a + RISE + q.lead) : 1, type = d.topics[q.i].chart.charts[0].spec.type, cut = (1 - k) * 100;
          const grows = type === 'pie' || type === 'donut' || type === 'treemap' || type === 'scatter' || type === 'funnel';
          plot.style.clipPath = k === 1 || grows ? '' : type === 'column' || type === 'waterfall' ? `inset(${cut}% -40px -40px -40px)` : `inset(-40px ${cut}% -40px -40px)`;
          plot.style.transform = k === 1 || !grows ? '' : `scale(${mix(0.8, 1, k)})`;
          plot.style.opacity = k === 1 || !grows ? '' : String(k);
        }
        notes.forEach((_, j) => {
          const o2 = ramp(s, j - 0.02, j + 0.28) * (j === notes.length - 1 ? 1 : 1 - ramp(s, j + 0.86, j + 1.02)), e = $(`note${q.i}-${j}`);
          if (!e) return;
          e.style.opacity = String(o2);
          e.style.transform = calm ? '' : `scale(${mix(0.92, 1, o2)})`;
        });
      });
      const s = act ? (p - act.q.a - RISE - act.q.lead) / NOTE : -1, t = act ? act.q.i : -1, note = act ? clamp(Math.floor(s + 0.02), -1, act.q.notes - 1) : -1;
      setOpen(o => (o.t === t && o.n === note ? o : { t, n: note }));

      if (!d.compare.on) return;
      // Versus: two pictures split apart to show the two names, then what each one says.
      const v = p - plan.vs, pin = ramp(v, 0.1, 0.75), part = ramp(v, 1.15, 1.8), white = ramp(v, 2.3, 2.9), cards = ramp(v, 2.8, 3.3), inv = ramp(v, 3.8, 4.4);
      $('green')!.style.opacity = String(pin * (1 - white));
      $('navy')!.style.opacity = String(inv);
      const ih = SH * 0.4, m = SH * 0.5, drop = calm ? 0 : (1 - pin) * SH * 0.5, slide = part * SH * 0.27 + white * SH * 0.3;
      put('pic0', SH * 0.07 + drop - slide, pin * (1 - white), ih);
      put('pic1', SH * 0.51 + drop + slide, pin * (1 - white), ih);
      const y0 = m - 44 - nameH[0], y1 = m + 44, wide = ramp(v, 1.25, 1.65);
      put('name0', y0, ramp(v, 1.35, 1.8));
      put('vs', m - 24, wide, undefined, `translateX(-50%) scaleX(${wide})`);
      put('name1', y1, ramp(v, 1.45, 1.9));
      const lift = calm ? 0 : (1 - cards) * 50;
      put('say0', Math.max(10, y0 - 18 - cardH[0]) - lift, cards);
      put('say1', Math.min(SH - 10 - cardH[1], y1 + nameH[1] + 18) + lift, cards);
      st.style.setProperty('--ls-w', `${100 * Math.max(1 - white, inv)}%`);
      st.style.setProperty('--ls-i', `${100 * inv}%`);
      st.dataset.inv = String(inv > 0.5);
    }

    function read(now = false) {
      want = clamp(-top() / unit(), 0, plan.end);
      if (calm && !plan.topics.some(q => q.over && want > topicStop(q) && want < topicStop(q) + q.over)) want = holds.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
      if (now || calm) { P = want; frame(P); } else if (!raf && want !== P) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function tick(t: number) {
      P += (want - P) * (1 - 0.8 ** (Math.min(64, Math.max(1, t - last)) / 16.7));
      last = t;
      if (Math.abs(want - P) < 0.002) P = want;
      frame(P);
      raf = P === want ? 0 : requestAnimationFrame(tick);
    }

    function size() {
      // Hidden (a closed panel): measured when it shows.
      if (!root.clientHeight) return;
      // The Continue button on phones stays on screen, so the story ends above it.
      const foot = [...root.querySelectorAll<HTMLElement>('[data-pinned-foot]')].find(e => getComputedStyle(e).position === 'sticky');
      SH = root.clientHeight - (foot?.offsetHeight ?? 0) - 2 * GAP;
      const tooSmall = () => { place.current = want / plan.end; cannotPin({ root, w: root.clientWidth, h: root.clientHeight }); };
      if (SH < MIN_HEIGHT) { tooSmall(); return; }
      st.style.height = `${SH}px`;
      const pad = parseFloat(getComputedStyle(root).paddingTop) || 0;
      // Measured from the top edge of the scrolling area, whatever padding it has.
      st.style.top = `${GAP - pad}px`;
      el.style.height = `${SH + plan.end * unit()}px`;
      cw = $('col')!.clientWidth;
      nameH = [0, 1].map(i => $(`name${i}`)?.offsetHeight ?? 0);
      cardH = [0, 1].map(i => $(`say${i}`)?.offsetHeight ?? 0);
      barH = cw <= 560 ? 54 : 62;
      ht = Math.max(12, SH * 0.045);
      ct = ht + barH + 14;
      cardSpace = SH - ct - Math.max(14, SH * 0.035);
      listTop = SH * 0.09 + $('heading')!.offsetHeight + 14;
      const row = (SH - listTop - 64) / plan.topics.length; // clear of the Skip button
      bh = Math.min(barH, row - 8);
      gap = Math.min(14, Math.max(8, row - bh));
      const noteRoom = d.topics.map((t, i) => Math.max(0, ...shownNotes(t).map((_, j) => $(`note${i}-${j}`)?.offsetHeight ?? 0)));
      const next = d.topics.map((_, i) => {
        const c = $(`card${i}`), plot = c?.querySelector<HTMLElement>('.cx-pl'), panel = c?.querySelector<HTMLElement>('.cx-pn');
        c?.style.setProperty('--ls-notes', `${noteRoom[i] ? noteRoom[i] + 30 : 16}px`);
        return Math.floor(cardSpace - 16 - (noteRoom[i] ? noteRoom[i] + 30 : 16) - (plot && panel ? panel.offsetHeight - plot.offsetHeight : 0));
      });
      // Long words on a small screen: every name, chart and card has to fit, once the fonts are in.
      const names = Math.max(...plan.topics.map(q => ($(`bar${q.i}`)!.lastElementChild as HTMLElement).offsetHeight));
      const fits = bh >= Math.max(36, names + 4) && plan.topics.every(q => isLive(d.topics[q.i]) || next[q.i] >= 110)
        && (!d.compare.on || Math.max(nameH[0] + cardH[0], nameH[1] + cardH[1]) <= SH / 2 - 58);
      if (!fits && document.fonts.status === 'loaded') { tooSmall(); return; }
      setHeights(h => (h.length === next.length && h.every((x, i) => x === next[i]) ? h : next));
      const over = d.topics.map((_, i) => { const e = $(`live${i}`); return e ? Math.max(0, e.offsetHeight + 2 * PAD - cardSpace) / unit() : 0; });
      setTall(o => (over.every((x, i) => Math.abs(x - (o[i] ?? 0)) < 0.005) ? o : over));
      // Another height makes the story longer or shorter: keep the learner's place in it.
      if (step && step !== unit() && want > 0 && want < plan.end) go(top() + want * unit(), false);
      step = unit();
      read(true);
    }
    const go = (y: number, smooth: boolean) => root.scrollTo({ top: root.scrollTop + y, behavior: smooth && !calm ? 'smooth' : 'auto' });
    seek.current = p => go(top() + p * unit(), true);
    skip.current = () => go(top() + el.offsetHeight, false);

    size();
    const back = plan.topics.find(q => q.i === spot.current?.i);
    if (back && want > 0 && want < plan.end && Math.abs(back.a + spot.current!.past - want) > 0.01) { go(top() + (back.a + spot.current!.past) * unit(), false); read(true); }
    if (place.current > 0 && place.current < 1) { go(top() + place.current * plan.end * unit(), false); read(true); }
    place.current = 0;
    if (startAt !== undefined && !started.current) {
      const q = plan.topics.find(x => x.i === startAt);
      if (q) go(top() + topicStop(q) * unit(), false);
      read(true);
    }
    started.current = true;
    const onScroll = () => read();
    root.addEventListener('scroll', onScroll, { passive: true });
    // Space and the Page keys move one scene at a time: a whole screen would jump over notes.
    const onKey = (e: KeyboardEvent) => {
      const by = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'PageUp' || e.key === ' ' ? -1 : 0, on = e.target as HTMLElement;
      if (!by || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || want <= 0 || want >= plan.end) return;
      if (on.closest('input, textarea, select, [contenteditable="true"]') || (e.key === ' ' && on.closest('button, a, audio, video, [role="application"]'))) return;
      const next = by > 0 ? holds.find(x => x > want + 0.05) : holds.findLast(x => x < want - 0.05);
      if (next === undefined) return;
      e.preventDefault();
      seek.current(next);
    };
    root.addEventListener('keydown', onKey);
    const ro = new ResizeObserver(size);
    ro.observe(root);
    ro.observe(el.parentElement!);
    d.topics.forEach((_, i) => { const e = $(`live${i}`); if (e) ro.observe(e); });
    let on = true;
    document.fonts.ready.then(() => on && size());
    return () => {
      const q = plan.topics.findLast(x => x.a <= want);
      spot.current = q ? { i: q.i, past: want - q.a } : null;
      on = false; cancelAnimationFrame(raf); root.removeEventListener('scroll', onScroll); root.removeEventListener('keydown', onKey); ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, plan, startAt, shows]);

  // Tabbing to something outside the card scrolls the story until it shows.
  const showFocus = (e: React.FocusEvent) => {
    const at = e.target.getBoundingClientRect(), card = e.currentTarget.getBoundingClientRect();
    // Not on a click: the button would move away before the click lands.
    if (at.height > card.height || !e.target.matches(':focus-visible')) return;
    const by = at.bottom > card.bottom ? at.bottom - card.bottom + PAD : at.top < card.top ? at.top - card.top - PAD : 0;
    if (by) findScroller(film.current!)?.scrollBy({ top: by });
  };

  const mark = resolveLessonIconKey(d.icon);
  const words = d.title.split(/\s+/).filter(Boolean);
  const text = useMemo(() => scrollStoryText(d), [d]);

  return (
    <section ref={film} tabIndex={-1} className="lesson-story" data-dark={dark} aria-label={d.title || 'Story'}>
      <div ref={stage} className="ls-stage">
        <div className="ls-lay ls-blue" style={{ background: d.color }} ref={ref('blue')} /><div className="ls-lay ls-green" ref={ref('green')} /><div className="ls-lay ls-navy" ref={ref('navy')} />
        <div className="ls-edge" ref={ref('edge')} />
        {/* The words and numbers once, in order, for screen readers; the moving picture is hidden from them. */}
        <p className="ls-sr">{text}</p>
        <div className="ls-col" ref={ref('col')} inert>
          <div className="ls-open" ref={ref('open')} style={{ color: inkOn(d.color) }}>
            <div className="ls-mark" data-on={isBlue(d.color) ? 'blue' : undefined} data-tool={mark.startsWith('tool:') || undefined}>
              {mark ? <LessonIcon name={mark} size={66} /> : <svg viewBox="0 0 100 100" aria-hidden="true"><g ref={e => { at.current.spin = e as unknown as HTMLElement; }}><path d={STAR} stroke="currentColor" strokeWidth="9" /></g></svg>}
            </div>
            <div className="ls-title">{words.map((w, i) => <span key={i}><span data-w style={{ animationDelay: `${Math.min(0.09, 1 / words.length) * i}s` }}>{w}</span>{' '}</span>)}</div>
          </div>
          <div className="ls-cord" ref={ref('cord')} />
          <div className="ls-heading" ref={ref('heading')}>{d.heading}</div>
          {d.topics.map((t, i) => !t.hidden && !isLive(t) && (
            <div key={i} className="ls-card" data-labels={t.chart.charts[0].spec.labels} ref={ref(`card${i}`)} style={{ '--ls-c': t.color } as React.CSSProperties}>
              <TopicVisual t={t} dark={dark} height={heights[i] ?? 260} on={open.t === i ? shownNotes(t)[open.n]?.on : ''} />
              <div className="ls-notes">{shownNotes(t).map((n, j) => <div key={j} className="ls-note" ref={ref(`note${i}-${j}`)}>{n.text}</div>)}</div>
            </div>
          ))}
          {d.compare.on && d.compare.sides.map((s, i) => (
            <div key={i}>
              <div className="ls-pic" ref={ref(`pic${i}`)}><StoryPicture url={s.image} side={i} /></div>
              <div className="ls-name" data-side={i} ref={ref(`name${i}`)}>{s.name}</div>
              {(s.title || s.text) && <div className="ls-say" data-side={i} ref={ref(`say${i}`)}><p className="ls-ct">{s.title}</p><p>{s.text}</p></div>}
            </div>
          ))}
          {d.compare.on && <div className="ls-vs" ref={ref('vs')}>versus</div>}
        </div>
        <div className="ls-col ls-bars">
          {d.topics.map((t, i) => !t.hidden && isLive(t) && (
            <div key={i} className="ls-card ls-live" ref={ref(`card${i}`)} style={{ '--ls-c': t.color } as React.CSSProperties} onFocus={showFocus}>
              <div ref={ref(`live${i}`)}><TopicContent t={t} i={i} dark={dark} answers={answers} /></div>
            </div>
          ))}
          {d.topics.map((t, i) => !t.hidden && (
            <button key={i} type="button" className="ls-bar" ref={ref(`bar${i}`)} style={{ background: t.color, color: inkOn(t.color) }}
              onClick={() => { const q = plan.topics.find(x => x.i === i); if (q) { film.current!.focus({ preventScroll: true }); seek.current(topicStop(q)); } }}>
              <LessonIcon name={t.icon} size={28} /><span>{topicName(t, i)}</span>
            </button>
          ))}
          <button type="button" className="ls-cue" ref={ref('cue')} onClick={() => seek.current(MENU - 0.15)}>Scroll to begin <ArrowDown size={20} weight="bold" aria-hidden="true" /></button>
        </div>
        <button type="button" className="ls-skip" ref={ref('skip')} onClick={() => skip.current()}>Skip the story</button>
      </div>
    </section>
  );
}
