'use client';

// The review of a chart task, over the chart and beside it: the reviewers' cursors while they look,
// then numbered comments on the chart, with the manager's read and the score in the pane.

import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowBendUpLeft, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { REVIEW_TOPICS, isFirstItem, FIRST_SERIES, type StoryPoint, type StoryReview } from '@/lib/chart-story';
import { CURSOR_CSS, CURSOR_TIMES } from './StoryChartView';

type Spots = Record<string, { x: number; y: number }>;
const topicOf = (p: StoryPoint) => REVIEW_TOPICS.find(t => t.value === p.topic) ?? REVIEW_TOPICS[0];

export function ReviewLayer({ spots, width, order, people, points, pin, setPin }: {
  spots: Spots; width: number;
  /** The items in reading order, for comments on the first or last. */
  order: string[];
  /** Looking now: whose cursors cross the chart. */
  people: { name: string; avatar: string }[];
  points: StoryPoint[]; pin: number; setPin: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ up: 0, h: 400, title: 0, titleEnd: 160, legend: 0 });
  // The title and legend sit above the drawing, so their comments are placed from where they are.
  useLayoutEffect(() => {
    const plot = ref.current?.parentElement, pane = plot?.closest('.cx-pn');
    if (!plot || !pane) return;
    const read = () => {
      const p = plot.getBoundingClientRect(), mid = (s: string) => { const e = pane.querySelector(s)?.getBoundingClientRect(); return e ? e.top + e.height / 2 - p.top : 0; };
      const words = document.createRange(), t = pane.querySelector('.cx-ch-t');
      if (t) words.selectNodeContents(t);
      const end = t ? words.getBoundingClientRect().right - p.left + 22 : 160;
      setBox({ titleEnd: Math.max(20, Math.min(end, p.width - 16)), up: p.top - pane.getBoundingClientRect().top, h: p.height, title: mid('.cx-ch-t'), legend: mid('.cx-lg') });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(pane);
    return () => ro.disconnect();
  }, []);
  const at = (p: StoryPoint, i: number) => {
    const key = p.at === 'first' ? order[0] : p.at === 'last' ? order[order.length - 1] : isFirstItem(p.at) ? p.at.slice(FIRST_SERIES.length + 1) : p.at;
    const s = spots[key] ?? ({ title: { x: box.titleEnd, y: box.title || 10 }, legend: { x: 90, y: box.legend || 10 }, axis: { x: 14, y: box.h / 2 }, grid: { x: width * 0.62, y: box.h * 0.3 }, frame: { x: width - 8, y: 8 - box.up }, reply: { x: 14, y: box.h - 10 } } as Spots)[p.at] ?? { x: width / 2, y: box.h / 2 };
    const same = points.slice(0, i).filter(x => x.at === p.at).length;
    return { x: Math.max(13, Math.min(width - 13, s.x + same * 32)), y: spots[key] ? s.y - 14 : s.y };
  };
  const cur = pin >= 0 ? points[pin] : undefined, spot = cur && at(cur, pin);
  return (
    <div ref={ref} className="cx-rv">
      {people.length > 0 && <style>{CURSOR_CSS}</style>}
      {people.map((c, i) => (
        <div key={c.name} aria-hidden="true" className="ve-story-cursor cx-rv-c" style={{ animation: `ve-story-w${i + 1} ${CURSOR_TIMES[i]}s ease-in-out infinite` }}>
          <svg width="28" height="28" viewBox="0 0 32 32"><path d="M5.5 4.2 L27 12.6 Q28.6 13.3 27 14.1 L17.6 17.6 L14.1 27 Q13.3 28.6 12.6 27 L4.2 5.5 Q3.8 3.8 5.5 4.2 Z" fill={c.avatar} stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /></svg>
          <span style={{ background: c.avatar }}>{c.name}</span>
        </div>
      ))}
      {points.map((p, i) => {
        const s = at(p, i), t = topicOf(p);
        return <button key={i} type="button" className="cx-rv-p" aria-label={`Comment ${i + 1}, ${t.label}`} aria-pressed={i === pin} onClick={() => setPin(i === pin ? -1 : i)} style={{ left: s.x, top: s.y, background: t.color }}>{i + 1}</button>;
      })}
      {cur && spot && (
        <div className="cx-rv-t" role="region" aria-live="polite" aria-label={`Comment ${pin + 1} of ${points.length}`}
          style={{ left: `clamp(0px, ${spot.x - 150}px, calc(100% - min(300px, 100%)))`, top: spot.y, transform: spot.y > box.h * 0.45 ? 'translateY(calc(-100% - 22px))' : 'translateY(22px)' }}>
          <div className="cx-rv-r"><i style={{ background: topicOf(cur).color }} /><b>{topicOf(cur).label}</b><em data-ok={cur.ok}>{cur.ok ? 'Good' : 'Fix this'}</em></div>
          <p>{cur.text}</p>
          <div className="cx-rv-r"><span>{pin + 1} of {points.length}</span>
            {pin > 0 && <button type="button" className="cx-ib cx-tx" onClick={() => setPin(pin - 1)}>Back</button>}
            <button type="button" className="cx-bt" onClick={() => setPin(pin === points.length - 1 ? -1 : pin + 1)}>{pin === points.length - 1 ? 'Done' : 'Next'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The pane beside a sent chart: who is looking, then the score, the manager's read and every topic. */
export function ReviewPane({ manager, first, people, progress, review, passMark, pin, setPin, onRevise, accent, onAccent }: {
  manager: string; first: string; people: { name: string; initials: string; avatar: string }[];
  /** 0 to 100 while they look. */
  progress: number;
  review: StoryReview | null; passMark: number; pin: number; setPin: (i: number) => void;
  /** Left out when there is nothing to revise. */
  onRevise?: () => void; accent: string; onAccent: string;
}) {
  if (!review) return (
    <div className="cx-rp" role="status">
      <h3>In review</h3>
      <p className="cx-rp-s">{first} and three reviewers are looking at your chart.</p>
      <div className="cx-rp-b"><i style={{ width: `${progress}%`, background: accent }} /></div>
      <ul className="cx-rp-w">{people.map(p => <li key={p.name}><i style={{ background: p.avatar }}>{p.initials}</i>{p.name}</li>)}</ul>
    </div>
  );
  const good = review.points.filter(p => p.ok).length;
  return (
    <div className="cx-rp">
      <h3>Review</h3>
      <div className="cx-rp-n"><b>{Math.round(review.score)}</b><span>out of 100<em data-ok={review.passed}>{review.passed ? 'Passed' : `Pass mark ${passMark}`}</em></span></div>
      <div className="cx-rp-b"><i style={{ width: `${review.score}%`, background: review.passed ? 'var(--cx-ok)' : 'var(--cx-b)' }} /><u style={{ left: `${passMark}%` }} /></div>
      <section>
        <p className="cx-rp-h">{manager}, after 5 seconds</p>
        <p className="cx-rp-q">{review.read.said}</p>
        <p className="cx-rp-m" data-ok={review.read.landed}>{review.read.landed ? <CheckCircle weight="fill" size={16} aria-hidden /> : <WarningCircle weight="fill" size={16} aria-hidden />}{review.read.landed ? 'Message landed' : 'Message missed'}</p>
      </section>
      <section>
        <p className="cx-rp-h">Comments <span>{good} of {review.points.length} good</span></p>
        <div className="cx-rp-l">
          {review.points.map((p, i) => (
            <button key={i} type="button" aria-pressed={i === pin} onClick={() => setPin(i === pin ? -1 : i)}><i style={{ background: topicOf(p).color }}>{i + 1}</i>{topicOf(p).label}<em data-ok={p.ok}>{p.ok ? 'Good' : 'Fix'}</em></button>
          ))}
        </div>
      </section>
      {onRevise && <button type="button" className="cx-bt cx-rp-a" style={{ background: accent, color: onAccent }} onClick={onRevise}><ArrowBendUpLeft weight="bold" size={16} aria-hidden /> Revise and resend</button>}
    </div>
  );
}
