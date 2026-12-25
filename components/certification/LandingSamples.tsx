'use client';

// The worked samples in the "How it works" steps of a certification's page: a chart correction to
// try, a passed result, and the credential shared on LinkedIn. They are illustrations with fixed
// sample data, not the learner's own exam or result. Colours and layout: components/certification/landing-style.

import { useState } from 'react';
import { Clock, DotsThree, HandsClapping, Heart, ThumbsUp } from '@phosphor-icons/react';
import { CredentialCard } from '@/components/certification/CredentialCard';
import { SkillBars } from '@/components/certification/SkillBars';
import { ScoreGauge } from '@/components/ScoreGauge';

const LINKEDIN_BLUE = '#0A66C2';
const LINKEDIN_PATH = 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';
const SAMPLE_LEARNER = 'Kareen Cudjoe';
const SAMPLE_HEADLINE = 'Business Intelligence Analyst';
const SAMPLE_PHOTO = '/samples/certification-learner.jpg';

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: () => void; label: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} className="cl-sw">
      <span><strong>{label}</strong><small>{hint}</small></span><i />
    </button>
  );
}

const SALES: [string, number][] = [['Jan', 42], ['Feb', 58], ['Mar', 50], ['Apr', 92], ['May', 66], ['Jun', 74]];
const TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];

/** A chart to correct: the axis starts above zero and gridlines clutter it. */
export function ChartFixSample() {
  const [zero, setZero] = useState(false);
  const [grid, setGrid] = useState(true);
  const lo = zero ? 0 : 20;
  const fixed = zero && !grid;
  return (
    <div className="cl-sample">
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, lineHeight: '18px', fontWeight: 700 }}>
        <span>Sample question</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Clock size={16} aria-hidden="true" />04:18</span>
      </div>
      <p style={{ margin: '12px 0 14px', fontSize: 16, lineHeight: '23px', fontWeight: 700 }}>This chart makes April look far bigger than it is. Fix it.</p>
      <div className="cl-paper cl-fix">
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: '0 0 34px', fontSize: 14, fontWeight: 700 }}>Monthly sales</p>
          <div role="img" aria-label="Column chart of monthly sales from January to June" style={{ position: 'relative', height: 190, margin: '0 0 24px 30px' }}>
            {TICKS.map(tick => (
              <span key={tick} style={{ position: 'absolute', left: 0, right: 0, bottom: `${tick * 100}%`, borderTop: `1px solid ${tick === 0 ? 'var(--dash)' : grid ? 'var(--line)' : 'transparent'}` }}>
                <span style={{ position: 'absolute', right: '100%', top: -8, marginRight: 8, fontSize: 11, lineHeight: '16px', color: 'var(--muted)' }}>{Math.round(lo + (100 - lo) * tick)}</span>
              </span>
            ))}
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end' }}>
              {SALES.map(([label, value]) => (
                <div key={label} style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' }}>
                  {label === 'Apr' && (
                    <span style={{ marginBottom: 5, fontSize: 11, lineHeight: '14px', whiteSpace: 'nowrap', textAlign: 'center', fontWeight: 700, color: 'var(--link)' }}>Easter promo<br />lifted April to 92</span>
                  )}
                  <span style={{ width: '60%', height: `${((value - lo) / (100 - lo)) * 100}%`, borderRadius: '3px 3px 0 0', background: label === 'Apr' ? '#2680E0' : 'var(--faintbar)', transition: 'height .4s ease' }} />
                  <span style={{ position: 'absolute', top: '100%', marginTop: 6, fontSize: 11, lineHeight: '16px', color: 'var(--muted)' }}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div>
          <Toggle on={zero} onChange={() => setZero(z => !z)} label="Axis starts at zero" hint="Bar lengths match the values" />
          <Toggle on={grid} onChange={() => setGrid(g => !g)} label="Gridlines" hint="Guide lines behind the bars" />
          <p role="status" style={{ margin: '10px 0 0', fontSize: 13, lineHeight: '19px', color: fixed ? 'var(--ok)' : 'var(--muted)', fontWeight: fixed ? 700 : 400 }}>
            {fixed ? 'Fixed. April is now drawn to scale.' : 'Change the settings that make the chart honest.'}
          </p>
        </div>
      </div>
    </div>
  );
}

/** A passed result: the score gauge beside the skill bars. The scores keep to the right side of any pass mark. */
export function ResultSample({ passmark }: { passmark: number }) {
  return (
    <div className="cl-sample">
      <div className="cl-paper cl-res">
        <div style={{ display: 'grid', justifyItems: 'center', textAlign: 'center' }}>
          <ScoreGauge score={Math.max(86, passmark)} passmark={passmark} passed track="var(--track)" scoreColor="var(--ink)" mutedColor="var(--muted)" tickColor="var(--ink)" width={190} />
          <p style={{ margin: '10px 0 0', fontSize: 17, fontWeight: 700 }}>Certification passed</p>
          <p style={{ margin: '2px 0 0', fontSize: 13, lineHeight: '19px', color: 'var(--muted)' }}>Pass mark {passmark}%</p>
        </div>
        <div style={{ display: 'grid', gap: 14 }}>
          <strong style={{ fontSize: 14 }}>Strengths</strong>
          <SkillBars skills={[{ name: 'Analysis', pct: Math.max(92, passmark) }, { name: 'Application', pct: Math.max(83, passmark) }]} passmark={passmark} />
          <strong style={{ marginTop: 4, fontSize: 14 }}>Areas to improve</strong>
          <SkillBars skills={[{ name: 'Judgement', pct: Math.max(0, Math.min(50, passmark - 20)) }]} passmark={passmark} />
        </div>
      </div>
    </div>
  );
}

// Decoration around the post: left %, top %, size, colour, and whether it is a ring.
const DOTS: [number, number, number, string, boolean][] = [
  [89, 46, 10, '#00B95C', false], [73, 7, 12, '#3E93FF', true], [92, 12, 8, '#F59E0B', false], [80, 22, 10, '#00B95C', true],
  [95, 66, 10, '#3E93FF', false], [76, 38, 7, '#3E93FF', false], [86, 56, 7, '#F59E0B', false], [96, 30, 8, '#7CC0FF', true],
];

/** The credential shared on LinkedIn: a sample post with the share card and Add to Profile. */
export function ShareScene({ title }: { title: string }) {
  return (
    <div className="cl-sample" style={{ position: 'relative', overflow: 'hidden', padding: 24 }}>
      {DOTS.map(([left, top, size, color, ring]) => (
        <span key={`${left}-${top}`} aria-hidden="true" className="cl-dot" style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, ...(ring ? { border: `2px solid ${color}` } : { background: color }) }} />
      ))}
      <div style={{ position: 'relative', maxWidth: 420, background: 'var(--card)', borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(16,24,40,0.16)' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '12px 14px 8px' }}>
          <img src={SAMPLE_PHOTO} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} />
          <span style={{ flex: 1, fontSize: 12, lineHeight: '17px', color: 'var(--muted)' }}>
            <strong style={{ display: 'block', fontSize: 14, color: 'var(--ink)' }}>{SAMPLE_LEARNER}</strong>{SAMPLE_HEADLINE}<br />Now
          </span>
          <DotsThree size={22} weight="bold" aria-hidden="true" />
        </div>
        <p style={{ margin: 0, padding: '0 14px 12px', fontSize: 14, lineHeight: '21px' }}>
          Thrilled to share that I have earned the {title} certification! It tested real work, not just theory.<br />
          <strong style={{ color: 'var(--link)' }}>#Certification #CareerGrowth</strong>
        </p>
        <CredentialCard line="I have completed" title={title} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px', fontSize: 13, color: 'var(--muted)' }}>
          <span style={{ display: 'flex' }}>
            {([[ThumbsUp, LINKEDIN_BLUE], [HandsClapping, '#44712E'], [Heart, '#DF704D']] as const).map(([Icon, bg], i) => (
              <span key={bg} style={{ width: 18, height: 18, marginLeft: i ? -4 : 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: bg, color: '#FFFFFF', boxShadow: '0 0 0 1.5px var(--card)' }}><Icon weight="fill" size={10} /></span>
            ))}
          </span>
          Kofi Asante and others
        </div>
      </div>
      <span aria-hidden="true" className="cl-add">Add to <svg width="28" height="28" viewBox="0 0 24 24"><path fill="#FFFFFF" d={LINKEDIN_PATH} /></svg> Profile</span>
      <svg aria-hidden="true" className="cl-pointer" width="32" height="34" viewBox="0 0 24 26">
        <path d="M2.5 1.5v19.2l5.1-4.6 3.4 7.6 3.6-1.6-3.4-7.4h6.9z" fill="#111827" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
