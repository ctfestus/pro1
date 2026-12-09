'use client';

// The worked samples in the "How it works" timeline of a certification's overview page: a chart
// correction to try, a passed result, and the credential shared on LinkedIn. They are illustrations
// with fixed sample data, not the learner's own exam or result.

import { useEffect, useRef, useState } from 'react';
import { CheckCircle, Clock, DotsThree, GlobeHemisphereWest, HandsClapping, Heart, Lightbulb, ShareNetwork, ThumbsUp } from '@phosphor-icons/react';
import { ScoreGauge } from '@/components/ScoreGauge';
import { useTenant } from '@/components/TenantProvider';
import { SHARE_PLATFORMS } from '@/components/share-platforms';
import { INK, SEAL_CHECK, SEAL_EDGE, SEAL_RIBBONS, initials, onColour, sealMark } from '@/lib/share-card';

/** The overview's colours, which these samples draw with. */
export type LandingTheme = {
  dark: boolean; card: string; title: string; muted: string; subtle: string;
  track: string; optLine: string; barMuted: string; scene: string; sceneBlob: string;
};

const LINKEDIN_BLUE = '#0A66C2';
const LINKEDIN_PATH = 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';
const SAMPLE_LEARNER = 'Frank Opoku Mensah';

/** A switch row in the chart sample. */
function Toggle({ t, accent, on, onChange, label, hint }: { t: LandingTheme; accent: string; on: boolean; onChange: () => void; label: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', padding: '12px 14px', border: 0, borderRadius: 10, cursor: 'pointer', textAlign: 'left', background: t.subtle, color: t.title }}>
      <span>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600 }}>{label}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 11.5, color: t.muted }}>{hint}</span>
      </span>
      <span style={{ flex: 'none', boxSizing: 'border-box', width: 36, height: 20, borderRadius: 999, padding: 2, background: on ? accent : t.barMuted, display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start' }}>
        <span style={{ width: 16, height: 16, borderRadius: '50%', background: '#ffffff', boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }} />
      </span>
    </button>
  );
}

const SALES: [string, number][] = [['Jan', 42], ['Feb', 58], ['Mar', 50], ['Apr', 92], ['May', 66], ['Jun', 74]];

/** A chart to correct: the axis starts above zero and gridlines clutter it. */
export function ChartFixSample({ t, accent }: { t: LandingTheme; accent: string }) {
  const [zero, setZero] = useState(false);
  const [grid, setGrid] = useState(true);
  const lo = zero ? 0 : 20;
  const fixed = zero && !grid;
  return (
    <div style={{ borderRadius: 14, padding: 18, background: t.subtle }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: t.muted, marginBottom: 6 }}>
        <span>Question 6 of 10</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Clock weight="duotone" style={{ width: 13, height: 13 }} /> 04:18</span>
      </div>
      <div style={{ height: 6, borderRadius: 999, background: t.track, overflow: 'hidden' }}><div style={{ width: '60%', height: '100%', borderRadius: 999, background: accent }} /></div>
      <p style={{ margin: '16px 0 12px', fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>This chart makes April look far bigger than it is. Fix it.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 300px', minWidth: 0, borderRadius: 12, padding: '16px 16px 12px', background: t.card, border: `1px solid ${t.optLine}` }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: t.muted, marginBottom: 32 }}>Monthly sales</div>
          <div style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 8 }}>
            <div style={{ height: 180, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: 11, color: t.muted, textAlign: 'right', margin: '-6px 0' }}>
              {(zero ? ['100', '75', '50', '25', '0'] : ['100', '80', '60', '40', '20']).map(k => <span key={k}>{k}</span>)}
            </div>
            <div style={{ position: 'relative', height: 180, background: grid ? `repeating-linear-gradient(to bottom, ${t.optLine} 0 1px, transparent 1px 45px)` : 'transparent', borderBottom: `1px solid ${t.muted}` }}>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end' }}>
                {SALES.map(([label, v]) => (
                  <div key={label} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' }}>
                    {label === 'Apr' && (
                      <span style={{ marginBottom: 6, fontSize: 11, lineHeight: 1.3, whiteSpace: 'nowrap', textAlign: 'center', color: '#2680E0' }}>
                        <strong style={{ display: 'block' }}>Easter promo</strong>lifted April to 92
                      </span>
                    )}
                    <div style={{ width: '56%', maxWidth: 40, height: `${((v - lo) / (100 - lo)) * 100}%`, borderRadius: '4px 4px 0 0', background: label === 'Apr' ? '#2680E0' : t.barMuted, transition: 'height 0.4s ease' }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 8, marginTop: 6 }}>
            <span />
            <div style={{ display: 'flex', fontSize: 11, color: t.muted }}>{SALES.map(([label]) => <span key={label} style={{ flex: 1, textAlign: 'center' }}>{label}</span>)}</div>
          </div>
        </div>
        <div style={{ flex: '1 1 200px', maxWidth: 260, display: 'grid', gap: 8, borderRadius: 12, padding: 12, background: t.card, border: `1px solid ${t.optLine}` }}>
          <Toggle t={t} accent={accent} on={zero} onChange={() => setZero(z => !z)} label="Axis starts at zero" hint="Bar lengths match the values" />
          <Toggle t={t} accent={accent} on={grid} onChange={() => setGrid(g => !g)} label="Gridlines" hint="Guide lines behind the bars" />
          {fixed
            ? <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 2px 0', fontSize: 12, fontWeight: 700, color: '#00a656' }}><CheckCircle weight="fill" style={{ width: 14, height: 14 }} /> Fixed. April is now drawn to scale.</div>
            : <div style={{ padding: '4px 2px 0', fontSize: 12, color: t.muted }}>Change the settings that make the chart honest.</div>}
        </div>
      </div>
    </div>
  );
}

const SAMPLE_SKILLS = { strengths: [['Analysis', 92], ['Application', 83]], gaps: [['Judgement', 50]] } as const;

/** A passed result: the score gauge on the left, the skill bars against the pass mark on the right. */
export function ResultSample({ t, passmark }: { t: LandingTheme; passmark: number }) {
  // Strengths in green; areas to improve in amber, so a bar under the pass mark does not read as a pass.
  const bar = ([name, pct]: readonly [string, number], color: string) => (
    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ flex: '0 0 96px', fontSize: 13 }}>{name}</span>
      <span style={{ flex: 1, position: 'relative', height: 10, borderRadius: 999, background: t.track }}>
        <span style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${pct}%`, borderRadius: 999, background: color }} />
        <span title={`Pass mark ${passmark}%`} style={{ position: 'absolute', left: `${passmark}%`, top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 2, background: t.title }} />
      </span>
      <span style={{ flex: '0 0 34px', fontSize: 12.5, color: t.muted }}>{pct}%</span>
    </div>
  );
  return (
    <div style={{ borderRadius: 14, padding: 20, background: t.subtle, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
      <div style={{ flex: '0 0 auto', textAlign: 'center' }}>
        <CheckCircle weight="fill" style={{ width: 30, height: 30, color: '#16a34a' }} />
        <div style={{ margin: '4px 0 10px', fontSize: 17, fontWeight: 800 }}>Certification passed</div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <ScoreGauge score={86} passmark={passmark} passed track={t.track} scoreColor={t.title} mutedColor={t.muted} tickColor={t.title} width={180} />
        </div>
        <div style={{ marginTop: 6, fontSize: 12.5, color: t.muted }}>Scored <strong style={{ color: t.title }}>17 of 20</strong> correct.<br />Pass mark {passmark}%.</div>
      </div>
      <div style={{ flex: '1 1 240px', minWidth: 0, display: 'grid', gap: 20 }}>
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}><div style={{ fontSize: 13, fontWeight: 800 }}>Strengths</div>{SAMPLE_SKILLS.strengths.map(skill => bar(skill, '#16a34a'))}</div>
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}><div style={{ fontSize: 13, fontWeight: 800 }}>Areas to improve</div>{SAMPLE_SKILLS.gaps.map(skill => bar(skill, '#f59e0b'))}</div>
      </div>
    </div>
  );
}

const CARD_W = 600;
const CARD_H = 314;

/**
 * The landscape share card: the course wrap card's parts (components/CourseShare.tsx) laid out wide,
 * on the tenant's Site Settings colours. Drawn at 600 x 314 and scaled to fit its box.
 */
function LandscapeShareCard({ title }: { title: string }) {
  const { appName, appUrl, faviconUrl, logoUrl, logoDarkUrl, primaryColor: primary, accentColor: accent } = useTenant();
  const fg = onColour(primary);
  const logo = fg === '#FFFFFF' ? logoDarkUrl || logoUrl : logoUrl || logoDarkUrl;
  const mark = sealMark(accent);
  let site = '';
  try { site = new URL(appUrl).host.replace(/^www\./, ''); } catch { site = typeof window !== 'undefined' ? window.location.host : ''; }
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / CARD_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const display = 'var(--font-display), sans-serif';
  return (
    <div ref={boxRef} role="img" aria-label={`${SAMPLE_LEARNER}: I have completed ${title}`} style={{ position: 'relative', width: '100%', aspectRatio: `${CARD_W} / ${CARD_H}`, overflow: 'hidden' }}>
      <div style={{ width: CARD_W, height: CARD_H, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: primary, color: fg, fontFamily: 'var(--platform-body-font), sans-serif' }}>
        <svg aria-hidden width={CARD_W} height={CARD_H} viewBox={`0 0 ${CARD_W} ${CARD_H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
          <defs><pattern id="cert-share-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill={fg} fillOpacity="0.16" /></pattern></defs>
          <rect x="0" y="150" width="230" height="110" fill="url(#cert-share-dots)" />
          <circle cx="10" cy="300" r="120" fill="none" stroke={fg} strokeOpacity="0.14" strokeWidth="2" strokeDasharray="6 10" />
          <circle cx="10" cy="300" r="180" fill="none" stroke={fg} strokeOpacity="0.1" strokeWidth="2" />
          <circle cx="560" cy="0" r="120" fill="none" stroke={fg} strokeOpacity="0.08" strokeWidth="2" />
          <path d="M352 34 L355 43 L364 46 L355 49 L352 58 L349 49 L340 46 L349 43 Z" fill={fg} />
          <rect x="318" y="70" width="14" height="6" rx="2" fill={accent} transform="rotate(-28 325 73)" />
          <circle cx="336" cy="200" r="4" fill={accent} />
          <circle cx="372" cy="132" r="3.5" fill={fg} fillOpacity="0.7" />
          <path d="M574 196 L577 205 L586 208 L577 211 L574 220 L571 211 L562 208 L571 205 Z" fill={accent} />
          <path d="M520 226 q8 -11 16 0 t16 0 t16 0" fill="none" stroke={fg} strokeOpacity="0.8" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <div style={{ position: 'absolute', left: 382, top: 8, width: 200, height: 219 }}>
          <svg aria-hidden width="100%" height="100%" viewBox="0 0 320 350" style={{ display: 'block' }}>
            {SEAL_RIBBONS.map(d => <path key={d} d={d} fill={accent} opacity="0.75" />)}
            <path d={SEAL_EDGE} fill={accent} stroke={accent} strokeWidth="8" strokeLinejoin="round" />
            <circle cx="160" cy="160" r="104" fill="none" stroke={mark} strokeOpacity="0.6" strokeWidth="3" strokeDasharray="6 8" />
            <path d={SEAL_CHECK} fill="none" stroke={mark} strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div style={{ position: 'relative', padding: '22px 26px 0', display: 'flex', alignItems: 'center', gap: 8, height: 26 }}>
          {logo
            ? <img src={logo} alt="" style={{ height: 26, maxWidth: 160, objectFit: 'contain', objectPosition: 'left center', display: 'block' }} />
            : <>
              {faviconUrl
                ? <img src={faviconUrl} alt="" style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'cover', display: 'block', background: '#FFFFFF' }} />
                : <span style={{ width: 24, height: 24, borderRadius: 6, background: '#FFFFFF', color: INK, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 9 }}>{initials(appName || '')}</span>}
              {appName && <span style={{ fontSize: 12, fontWeight: 900 }}>{appName}</span>}
            </>}
        </div>
        <div style={{ position: 'absolute', left: 26, right: 230, top: 92 }}>
          <p style={{ margin: 0, fontSize: 17, fontWeight: 900, fontFamily: display }}>I have completed</p>
          <h2 style={{ margin: '4px 0 0', fontFamily: display, fontSize: title.length > 40 ? 28 : 40, lineHeight: 0.98, fontWeight: 900, letterSpacing: '-0.035em', overflowWrap: 'anywhere' }}>{title}</h2>
          {appName && <p style={{ margin: '8px 0 0', fontSize: 15, fontWeight: 900, fontFamily: display, opacity: 0.85 }}>on {appName}</p>}
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 56, boxSizing: 'border-box', background: '#FFFFFF', color: INK, padding: '0 26px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 34, height: 34, flexShrink: 0, borderRadius: '50%', background: accent, color: onColour(accent), display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: 12 }}>{initials(SAMPLE_LEARNER)}</span>
          <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 900 }}>{SAMPLE_LEARNER}</div>
          <div style={{ textAlign: 'right', fontSize: 9.5, lineHeight: 1.45, color: '#4A5468', flexShrink: 0 }}>
            {site && <div>Verify at {site}</div>}
            <div>ID 7F3A9C2E</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Decoration around the post, in the platform's own colours: dots, rings and plus marks.
const DOTS: { left: string; top: string; size: number; color: string; ring?: boolean }[] = [
  { left: '89.8%', top: '45.8%', size: 10, color: '#00bf63' }, { left: '7.7%', top: '20.5%', size: 12, color: '#00bf63', ring: true },
  { left: '29.9%', top: '3.4%', size: 12, color: '#3E93FF', ring: true }, { left: '90.5%', top: '10.7%', size: 6, color: '#ff9500' },
  { left: '50.7%', top: '5.7%', size: 12, color: '#3E93FF', ring: true }, { left: '46.6%', top: '93.2%', size: 10, color: '#7cc0ff', ring: true },
  { left: '76%', top: '27.8%', size: 6, color: '#3E93FF' }, { left: '93.6%', top: '72.7%', size: 10, color: '#3E93FF' },
  { left: '77.7%', top: '19.3%', size: 10, color: '#00bf63', ring: true }, { left: '95.6%', top: '73.8%', size: 10, color: '#7cc0ff', ring: true },
  { left: '39.5%', top: '94.1%', size: 10, color: '#3E93FF' }, { left: '83.2%', top: '62%', size: 6, color: '#3E93FF' },
  { left: '75.4%', top: '33.3%', size: 6, color: '#ff9500' }, { left: '70.9%', top: '17.6%', size: 12, color: '#00bf63', ring: true },
  { left: '85.8%', top: '58.5%', size: 6, color: '#7cc0ff' }, { left: '89.1%', top: '21.8%', size: 8, color: '#3E93FF' },
  { left: '95.1%', top: '63.4%', size: 10, color: '#00bf63', ring: true },
];
const PLUSES: { left: string; top: string; color: string; turn: number }[] = [
  { left: '86.6%', top: '61.4%', color: '#7cc0ff', turn: 41 }, { left: '72.2%', top: '62.8%', color: '#3E93FF', turn: 4 },
  { left: '82.5%', top: '3.1%', color: '#00bf63', turn: 3 }, { left: '93.1%', top: '47.5%', color: '#00bf63', turn: 11 },
  { left: '5.7%', top: '91.6%', color: '#00bf63', turn: 25 },
];
// The share circle's platforms, each sitting across its edge.
const AROUND: { id: 'whatsapp' | 'linkedin' | 'twitter' | 'facebook'; left: number; top: number }[] = [
  { id: 'whatsapp', left: 11, top: -12 }, { id: 'linkedin', left: 48, top: 5 },
  { id: 'twitter', left: 37, top: 45 }, { id: 'facebook', left: -12, top: 27 },
];

/** The credential shared on LinkedIn: a sample post with the share card, a share circle and Add to Profile. */
export function ShareScene({ t, title }: { t: LandingTheme; title: string }) {
  return (
    <div className="cert-share-scene" style={{ position: 'relative', overflow: 'hidden', borderRadius: 14, background: t.scene, padding: '30px 24px 34px' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <span style={{ position: 'absolute', left: -60, bottom: -80, width: 260, height: 260, borderRadius: '50%', background: t.sceneBlob }} />
        <span style={{ position: 'absolute', right: -50, top: -70, width: 220, height: 220, borderRadius: '50%', background: t.sceneBlob }} />
        {DOTS.map(d => <span key={d.left + d.top} style={{ position: 'absolute', left: d.left, top: d.top, width: d.size, height: d.size, boxSizing: 'border-box', borderRadius: '50%', ...(d.ring ? { border: `2px solid ${d.color}` } : { background: d.color }) }} />)}
        {PLUSES.map(p => (
          <span key={p.left + p.top} style={{ position: 'absolute', left: p.left, top: p.top, width: 14, height: 14, transform: `rotate(${p.turn}deg)` }}>
            <span style={{ position: 'absolute', left: 6, top: 0, width: 2, height: 14, borderRadius: 1, background: p.color }} />
            <span style={{ position: 'absolute', left: 0, top: 6, width: 14, height: 2, borderRadius: 1, background: p.color }} />
          </span>
        ))}
      </div>
      <div style={{ position: 'relative', maxWidth: 440 }}>
        <div style={{ borderRadius: 10, overflow: 'hidden', background: t.card, color: t.title, boxShadow: '0 1px 3px rgba(15,23,42,0.12)' }}>
          <div style={{ display: 'flex', gap: 10, padding: '12px 14px 8px' }}>
            <span style={{ width: 42, height: 42, flex: 'none', borderRadius: 6, display: 'grid', placeItems: 'center', background: '#f59e0b', color: '#fff', fontSize: 15, fontWeight: 700 }}>{initials(SAMPLE_LEARNER)}</span>
            <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{SAMPLE_LEARNER}</div>
              <div style={{ fontSize: 11.5, color: t.muted }}>Data Analyst</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: t.muted }}>Now <GlobeHemisphereWest weight="fill" style={{ width: 11, height: 11 }} /></div>
            </div>
            <DotsThree weight="bold" style={{ width: 20, height: 20, color: t.muted }} />
          </div>
          <div style={{ padding: '0 14px 12px', fontSize: 13, lineHeight: 1.5 }}>
            Thrilled to share that I have earned the {title} certification! It tested real work, not just theory.
            <div style={{ marginTop: 4, fontWeight: 600, color: LINKEDIN_BLUE }}>#Certification #CareerGrowth</div>
          </div>
          <LandscapeShareCard title={title} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', fontSize: 12, color: t.muted }}>
            <span style={{ display: 'flex' }}>
              {([[ThumbsUp, LINKEDIN_BLUE], [HandsClapping, '#44712e'], [Heart, '#df704d'], [Lightbulb, '#f5bb5c']] as const).map(([Icon, bg], i) => (
                <span key={bg} style={{ width: 22, height: 22, marginLeft: i ? -4 : 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: bg, color: '#fff', boxShadow: `0 0 0 2px ${t.card}` }}><Icon weight="fill" style={{ width: 12, height: 12 }} /></span>
              ))}
            </span>
            Kofi Asante and others
          </div>
        </div>
        {/* Half over the post's right edge. */}
        <div aria-hidden className="cert-share-circle" style={{ position: 'absolute', right: -32, top: 68, width: 64, height: 64 }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#3E93FF', color: '#fff', boxShadow: '0 8px 20px rgba(62,147,255,0.30)' }}><ShareNetwork weight="bold" style={{ width: 28, height: 28 }} /></span>
          {AROUND.map(a => (
            // The brand marks carry their own colours; X draws in currentColor, so black.
            <span key={a.id} className="cert-share-icon" style={{ position: 'absolute', left: a.left, top: a.top, width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#ffffff', color: '#000000', boxShadow: '0 2px 8px rgba(15,23,42,0.14)' }}>
              {SHARE_PLATFORMS.find(p => p.id === a.id)?.icon}
            </span>
          ))}
        </div>
      </div>
      <span aria-hidden className="cert-share-add" style={{ position: 'absolute', right: 22, bottom: 74, display: 'inline-flex', alignItems: 'center', gap: 12, height: 64, padding: '0 26px', boxSizing: 'border-box', border: '3px solid #13203a', borderRadius: 14, background: LINKEDIN_BLUE, color: '#fff', fontSize: 22, fontWeight: 700 }}>
        Add to <svg width="34" height="34" viewBox="0 0 24 24" style={{ flexShrink: 0 }}><path fill="#ffffff" d={LINKEDIN_PATH} /></svg> Profile
      </span>
      <span aria-hidden className="cert-share-pointer" style={{ position: 'absolute', right: 92, bottom: 58, width: 34, height: 36, pointerEvents: 'none' }}>
        <span className="cert-share-ring" style={{ position: 'absolute', left: -11, top: -11, width: 26, height: 26, boxSizing: 'border-box', borderRadius: '50%', border: '2.5px solid #3E93FF' }} />
        <svg className="cert-share-cursor" width="34" height="36" viewBox="0 0 24 26" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', filter: 'drop-shadow(0 3px 6px rgba(15,23,42,0.35))' }}>
          <path d="M2.5 1.5v19.2l5.1-4.6 3.4 7.6 3.6-1.6-3.4-7.4h6.9z" fill="#111827" stroke="#ffffff" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}

/** The click animation on Add to Profile, and the scene on narrow screens. */
export const SHARE_SCENE_CSS = `
.cert-share-icon svg{width:13px;height:13px}
.cert-share-cursor{animation:certCursor 4.5s cubic-bezier(.4,0,.2,1) infinite;transform-origin:2px 2px}
@keyframes certCursor{0%{transform:translate(70px,60px);opacity:0}12%{opacity:1}38%{transform:translate(0,0) scale(1)}46%{transform:translate(0,0) scale(.82)}54%{transform:translate(0,0) scale(1)}82%{transform:translate(0,0);opacity:1}100%{transform:translate(70px,60px);opacity:0}}
.cert-share-ring{opacity:0;animation:certRing 4.5s ease-out infinite}
@keyframes certRing{0%,44%{transform:scale(.3);opacity:0}47%{opacity:.9}70%,100%{transform:scale(2.2);opacity:0}}
.cert-share-add{animation:certPress 4.5s ease infinite}
@keyframes certPress{0%,43%,56%,100%{transform:translateY(0);box-shadow:0 6px 0 #13203a}48%{transform:translateY(4px);box-shadow:0 2px 0 #13203a}}
@media (prefers-reduced-motion: reduce){.cert-share-cursor,.cert-share-ring,.cert-share-add{animation:none}}
@media (max-width: 760px){.cert-share-circle{display:none}.cert-share-scene{padding-bottom:110px!important}.cert-share-add{right:50%!important;transform:translateX(50%);bottom:24px!important;font-size:16px!important;height:50px!important;padding:0 18px!important;gap:8px!important;white-space:nowrap;animation:none}.cert-share-add svg{width:26px;height:26px}.cert-share-pointer{display:none}}`;
