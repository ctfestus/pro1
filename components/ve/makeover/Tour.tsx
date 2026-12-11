'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { onAccent } from '@/lib/ve-accent';
import { btn, type workspaceTheme } from './shared';

// A short guided tour of the makeover window: each step dims the screen, rings one part of the
// window (found by its data-tour attribute) and explains it in a card beside it.

export interface TourStep { target: string; title: string; text: string }

const SEEN_KEY = 'mk-tour-seen';

/** Whether this browser has already seen (or skipped) the tour. Where storage is blocked, the tour shows each time. */
export function tourSeen() {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}

// Found, not just seen: the learner went through to Done, or opened the tour from Help. Until then a
// dot on the Help tab points at it, for a learner who skipped it or never got it.
const FOUND_KEY = 'mk-tour-found';
export function tourFound() {
  try { return localStorage.getItem(FOUND_KEY) === '1'; } catch { return false; }
}
export function markTourFound() {
  try { localStorage.setItem(FOUND_KEY, '1'); } catch { /* private mode: the dot shows again next time */ }
}

const CARD_W = 300, CARD_H = 190, GAP = 12, EDGE = 8;

function place(r: DOMRect | null): { left: number; top: number } {
  const vw = window.innerWidth, vh = window.innerHeight;
  const clampX = (x: number) => Math.max(EDGE, Math.min(vw - CARD_W - EDGE, x));
  const clampY = (y: number) => Math.max(EDGE, Math.min(vh - CARD_H - EDGE, y));
  if (!r) return { left: clampX((vw - CARD_W) / 2), top: clampY((vh - CARD_H) / 2) };
  if (r.right + GAP + CARD_W <= vw - EDGE && r.width < vw * 0.6) return { left: r.right + GAP, top: clampY(r.top) };
  if (r.left - GAP - CARD_W >= EDGE && r.width < vw * 0.6) return { left: r.left - GAP - CARD_W, top: clampY(r.top) };
  if (r.bottom + GAP + CARD_H <= vh - EDGE) return { left: clampX(r.left), top: r.bottom + GAP };
  if (r.top - GAP - CARD_H >= EDGE) return { left: clampX(r.left), top: r.top - GAP - CARD_H };
  return { left: clampX(r.right - CARD_W - 16), top: clampY(r.top + 16) };
}

export function Tour({ steps, onClose, P, accent = '#3E93FF' }: { steps: TourStep[]; onClose: () => void; P: ReturnType<typeof workspaceTheme>; accent?: string }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  useEffect(() => {
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    el?.scrollIntoView({ block: 'nearest' });
    const update = () => setRect(el ? el.getBoundingClientRect() : null);
    const raf = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    primaryRef.current?.focus();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [step.target]);

  const close = () => {
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: the tour shows again next time */ }
    onClose();
  };
  const pos = place(rect);
  const textBtn: React.CSSProperties = { ...btn, minHeight: 36, padding: '0 10px', borderRadius: 6, fontSize: 13, fontWeight: 600, background: 'transparent', color: P.text };

  return (
    <>
      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 130 }} />
      {rect
        ? <div aria-hidden="true" style={{ position: 'fixed', zIndex: 131, left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8, borderRadius: 6, outline: `2px solid ${accent}`, boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)', pointerEvents: 'none', transition: 'all .2s ease' }} />
        : <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 131, background: 'rgba(0,0,0,0.45)', pointerEvents: 'none' }} />}
      <div role="dialog" aria-modal="true" aria-label="Tour of the report window"
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') close(); }}
        style={{ position: 'fixed', zIndex: 132, left: pos.left, top: pos.top, width: CARD_W, boxSizing: 'border-box', padding: 16, borderRadius: 10, background: P.card, color: P.text, boxShadow: '0 10px 30px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: 10, transition: 'left .2s ease, top .2s ease' }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{step.title}</div>
        <div style={{ fontSize: 13.5, lineHeight: '20px' }}>{step.text}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <div aria-hidden="true" style={{ display: 'flex', gap: 5, flex: 1 }}>
            {steps.map((s, k) => <span key={s.target} style={{ width: 7, height: 7, borderRadius: '50%', background: k === i ? accent : P.wellBorder }} />)}
          </div>
          <button type="button" onClick={close} style={{ ...textBtn, color: P.sub, fontWeight: 400 }}>Skip</button>
          {i > 0 && <button type="button" onClick={() => setI(i - 1)} style={textBtn}>Back</button>}
          <button ref={primaryRef} type="button" onClick={() => { if (!last) { setI(i + 1); return; } markTourFound(); close(); }}
            style={{ ...btn, minHeight: 36, padding: '0 16px', borderRadius: 6, fontSize: 13, fontWeight: 600, background: accent, color: onAccent(accent) }}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </>
  );
}
