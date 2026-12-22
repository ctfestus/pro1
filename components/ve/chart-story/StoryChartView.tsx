'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MakeoverChart, type ChartSpots } from '@/components/ve/makeover/MakeoverChart';
import { REVIEW_TOPICS, type ReviewTopic, type StoryChart, type StoryInk, type StoryPoint } from '@/lib/chart-story';
import type { ChartRow } from '@/lib/course-schema';
import { isPicked, regionOf, storyDrawing } from '@/lib/story-makeover';
import { PICK, type StoryTheme } from './shared';

const TOPIC = Object.fromEntries(REVIEW_TOPICS.map(r => [r.value, r])) as Record<ReviewTopic, (typeof REVIEW_TOPICS)[number]>;

/** The reviewers whose cursors cross the chart while the review runs, after the manager. */
export const REVIEWERS = [
  { name: 'Stephen Few', initials: 'SF', avatar: '#0E9F96' },
  { name: 'Edward Tufte', initials: 'ET', avatar: '#D9622B' },
  { name: 'Cole Nussbaumer Knaflic', initials: 'CK', avatar: '#C2417F' },
];
export const CURSOR_TIMES = [5.2, 6.4, 5.8, 7];
export const CURSOR_CSS = `
@keyframes ve-story-w1{0%{left:22%;top:30%}25%{left:68%;top:18%}50%{left:58%;top:72%}75%{left:16%;top:62%}100%{left:22%;top:30%}}
@keyframes ve-story-w2{0%{left:70%;top:70%}30%{left:35%;top:45%}60%{left:72%;top:25%}100%{left:70%;top:70%}}
@keyframes ve-story-w3{0%{left:40%;top:-8%}35%{left:12%;top:40%}70%{left:62%;top:52%}100%{left:40%;top:-8%}}
@keyframes ve-story-w4{0%{left:60%;top:88%}40%{left:72%;top:48%}70%{left:30%;top:80%}100%{left:60%;top:88%}}
@media (prefers-reduced-motion: reduce){.ve-story-cursor{animation:none!important}}
`;

export function StoryChartView({ t, ink, chart, rows, series, hasData, sel, onPick, sent, done, passed, points, pin, setPin, cursors, labelName, unit, onBlank }: {
  t: StoryTheme;
  ink: StoryInk;
  chart: StoryChart;
  rows: ChartRow[];
  series: string[];
  /** False while no number is entered: the chart shows its empty state. */
  hasData: boolean;
  sel: string | null;
  onPick?: (region: string) => void;
  sent: boolean;
  done: boolean;
  passed: boolean;
  /** The review's points, in topic order, once it is back. */
  points: StoryPoint[];
  pin: number;
  setPin: (i: number) => void;
  /** Reviewing: the people whose cursors move over the chart. */
  cursors: { name: string; avatar: string }[];
  /** The tooltips: the label column's name and the unit. */
  labelName?: string;
  unit?: string;
  /** A click on the chart but not on a mark (clears the selection). */
  onBlank?: () => void;
}) {
  // The chart makeover's engine draws at a size in px, so the box is measured.
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    // Read once before paint, so the chart draws on its first frame; then follow resizes.
    const measure = () => setBoxW(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const boxH = Math.round(Math.max(240, Math.min(400, boxW * 0.56)));
  const drawing = useMemo(() => storyDrawing(chart, hasData ? rows : [], series, ink, labelName, unit), [chart, rows, hasData, series, ink, labelName, unit]);
  // A click that lands on a mark, so the click on the box around it does not clear the selection.
  const markHit = useRef(false);

  // A pin of -1 means the learner closed the comments with Done; any pin or topic opens them again.
  const cur = done && points.length && pin >= 0 ? points[Math.min(pin, points.length - 1)] : null;
  const curIdx = cur ? points.indexOf(cur) : -1;
  const go = (i: number) => setPin(i >= points.length ? -1 : Math.max(0, i));

  // The review's layer over the chart: the reviewers' cursors, the numbered pins and the open comment.
  // `pos` says where a point's pin goes, in px on the chart.
  const layer = (pos: (i: number) => { l: string; t: string; low: boolean }) => (
    <>
      {cursors.length > 0 && <style>{CURSOR_CSS}</style>}
      {cursors.map((c, i) => (
        <div key={c.name} aria-hidden="true" className="ve-story-cursor"
          style={{ position: 'absolute', left: '50%', top: '50%', zIndex: 5, animation: `ve-story-w${i + 1} ${CURSOR_TIMES[i]}s ease-in-out infinite` }}>
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" style={{ display: 'block', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,.3))' }}>
            <path d="M5.5 4.2 L27 12.6 Q28.6 13.3 27 14.1 L17.6 17.6 L14.1 27 Q13.3 28.6 12.6 27 L4.2 5.5 Q3.8 3.8 5.5 4.2 Z" fill={c.avatar} stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
          </svg>
          <span style={{ position: 'absolute', left: 26, top: 26, padding: '5px 10px', borderRadius: '99px 99px 99px 4px', background: c.avatar, color: '#ffffff', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', boxShadow: '0 2px 6px rgba(0,0,0,.2)' }}>{c.name}</span>
        </div>
      ))}
      {done && points.map((p, i) => {
        const { l, t: top } = pos(i), on = i === curIdx, same = !cur || p.topic === cur.topic;
        return (
          <button key={i} type="button" onClick={() => go(i)} aria-label={`Point ${i + 1}, ${TOPIC[p.topic]?.label ?? ''}`} aria-pressed={on}
            style={{ position: 'absolute', left: l, top, transform: `translate(-50%,-50%) scale(${on ? 1.18 : 1})`, width: 26, height: 26, padding: 0, borderRadius: '50%', border: 0,
              background: TOPIC[p.topic]?.color ?? PICK, color: '#ffffff', fontSize: 12, fontWeight: 700, lineHeight: '26px', textAlign: 'center',
              boxShadow: `0 0 0 3px ${t.surface}${on ? ', 0 4px 10px rgba(0,0,0,.25)' : ''}`, opacity: on || same ? 1 : 0.55, zIndex: 4, cursor: 'pointer', pointerEvents: 'auto', transition: 'transform .2s, opacity .2s' }}>
            {i + 1}
          </button>
        );
      })}
      {cur && (() => {
        const { l, t: top, low } = pos(curIdx);
        const topic = TOPIC[cur.topic];
        return (
          // Centred on the pin, but never past either edge of the chart; above the pin when it is low.
          <div role="region" aria-label={`Point ${curIdx + 1} of ${points.length}`} aria-live="polite"
            style={{ position: 'absolute', left: `clamp(0px, calc(${l} - 150px), calc(100% - min(300px, 100%)))`, top, transform: low ? 'translateY(calc(-100% - 22px))' : 'translateY(22px)',
              zIndex: 6, width: 'min(300px, 100%)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', borderRadius: 12, background: t.surface, boxShadow: '0 10px 30px rgba(0,0,0,.2)', pointerEvents: 'auto' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: t.text }}>
              <span aria-hidden="true" style={{ width: 22, height: 22, flex: 'none', borderRadius: '50%', background: topic?.color ?? PICK, color: '#ffffff', fontSize: 11, fontWeight: 800, lineHeight: '22px', textAlign: 'center' }}>{curIdx + 1}</span>
              {topic?.label}
              <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: cur.ok ? t.ok : t.bad }}>{cur.ok ? 'Good' : 'Fix this'}</span>
            </span>
            <span style={{ fontSize: 13, lineHeight: 1.5, color: t.body }}>{cur.text}</span>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12, color: t.muted }}>{curIdx + 1} of {points.length}</span>
              <span style={{ display: 'flex', gap: 6 }}>
                {curIdx > 0 && <button type="button" onClick={() => go(curIdx - 1)} style={{ height: 30, padding: '0 12px', borderRadius: 8, border: 0, background: t.subtle, color: t.text, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>Back</button>}
                <button type="button" onClick={() => go(curIdx + 1)} style={{ height: 30, padding: '0 12px', borderRadius: 8, border: 0, background: PICK, color: '#ffffff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{curIdx === points.length - 1 ? 'Done' : 'Next'}</button>
              </span>
            </span>
          </div>
        );
      })()}
    </>
  );
  // Drawn by the chart makeover's engine, with the pins at the spots it reports.
  const atSpot = (sp: ChartSpots, i: number) => {
    const p = sp[points[i].at] ?? sp.plot;
    // Two points on the same spot sit side by side.
    const k = points.slice(0, i).filter(x => x.at === points[i].at).length;
    return { l: `${p[0] + k * 30}px`, t: `${p[1]}px`, low: p[1] / boxH > 0.45 };
  };
  return (
    <div ref={boxRef} data-keep-sel onClick={() => { if (!markHit.current) onBlank?.(); markHit.current = false; }}
      style={{ flex: '1 1 0', width: '100%', minWidth: 0, position: 'sticky', top: 16, borderRadius: 6, boxShadow: done ? `0 0 0 3px ${passed ? t.ok : t.bad}` : 'none' }}>
      {boxW > 0 && (
        <MakeoverChart spec={drawing.spec} data={drawing.data} dark={t.isDark} width={boxW} height={boxH} multi={drawing.multi} markFill={drawing.markFill} lead={ink.cat}
          onPick={onPick ? (item, _e, j) => { markHit.current = true; onPick(regionOf(drawing.two, item, j)); } : undefined}
          pickedMark={(item, j) => !sent && isPicked(sel, drawing.two, item, j)}
          overlay={sp => <div style={{ position: 'absolute', inset: 0 }}>{layer(i => atSpot(sp, i))}</div>} />
      )}
    </div>
  );
}
