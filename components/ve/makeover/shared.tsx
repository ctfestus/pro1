'use client';

import type React from 'react';
import { growthOf, targetOf, type CardView } from '@/lib/chart-makeover';

// The chart makeover's two looks: the page around it (T) and the BI-tool workspace (P), each in
// light and dark, plus the number card both the canvas and the before and after draw.

const MK_DARK = { page: '#17181E', card: '#1E1F26', head: '#f8fafc', text: '#ACB8C5', faint: '#94A3B8', line: 'rgba(255,255,255,0.08)', input: '#2a2b34', soft: 'rgba(62,147,255,0.14)', green: '#4ade80' };
const MK_LIGHT = { page: '#F2F5FA', card: '#ffffff', head: '#111111', text: '#333333', faint: '#6b6b6b', line: 'rgba(0,0,0,0.08)', input: '#F4F5F7', soft: 'rgba(62,147,255,0.10)', green: '#15803d' };
/** `ve`: the learner's side inside a virtual experience, on the player's own page, card and text colours. */
export const makeoverTheme = (dark: boolean, ve = false) => (dark
  ? (ve ? { ...MK_DARK, page: '#0f0f0f', card: '#1a1a1a', head: '#f0f0f0', text: '#c8c8c8', faint: '#9a9a9a', input: 'rgba(255,255,255,0.055)' } : MK_DARK)
  : (ve ? { ...MK_LIGHT, text: '#333333', faint: '#5c6570', input: '#F4F6F9' } : MK_LIGHT));
export type MakeoverTheme = ReturnType<typeof makeoverTheme>;

export const workspaceTheme = (dark: boolean) => (dark
  ? { pane: '#1E1F26', card: '#24262D', text: '#f8fafc', sub: '#ACB8C5', line: 'rgba(255,255,255,0.08)', canvas: '#17181E', page: '#1E1F26', acc: '#F2C811', accLine: '#F2C811', accSoft: 'rgba(242,200,17,0.16)', wellBorder: 'rgba(255,255,255,0.28)' }
  : { pane: '#FFFFFF', card: '#FFFFFF', text: '#252423', sub: '#605E5C', line: '#E6E8EC', canvas: '#F7F8FA', page: '#FFFFFF', acc: '#F2C811', accLine: '#C9A300', accSoft: 'rgba(242,200,17,0.20)', wellBorder: '#C8C6C4' });
export type WorkspaceTheme = ReturnType<typeof workspaceTheme>;

export const PBFONT = "'Segoe UI', 'Segoe UI Web (West European)', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', sans-serif";
export const HEAD_FONT = 'var(--platform-heading-font, Lato), var(--platform-body-font, Inter), sans-serif';

export const btn: React.CSSProperties = {
  border: 0, cursor: 'pointer', fontSize: 14, fontWeight: 600, borderRadius: 10, display: 'inline-flex', alignItems: 'center',
  justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
};

/** The tick drawn in check boxes, check dots and menu items. */
export function Tick({ size = 12, width = 30, color = 'currentColor' }: { size?: number; width?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" aria-hidden="true"><path d="M40 144l56 56L216 80" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** The comparison line under a card's number: growth up or down, or how it stands against a target. */
function cmpView(k: CardView, T: MakeoverTheme, dark: boolean) {
  if (k.cmp !== 'growth' && k.cmp !== 'target') return null;
  const tg = k.cmp === 'target' ? targetOf(k) : null, gr = k.cmp === 'growth' ? growthOf(k) : null;
  const unset = tg ? !tg.ok : !gr?.ok, flat = !!gr && gr.ok && gr.n === 0;
  const good = gr ? (gr.ok && gr.n > 0) : !!(tg && tg.ok && tg.good);
  const plain = k.style === 'plain';
  const ink = unset || flat ? (plain ? T.faint : '#605E5C') : good ? (dark && plain ? '#54b054' : '#107C10') : (dark && plain ? '#f1707b' : '#C4314B');
  const text = gr
    ? (gr.ok ? `${gr.txt}${k.cmpLabel ? ' ' + k.cmpLabel : ''}` : 'Growth not set')
    : tg && tg.ok ? `Target ${tg.txt}, ${tg.pct}%, ${good ? 'on track' : 'below target'}` : 'Target not set';
  const path = gr ? (unset || flat || !gr.ok ? '' : gr.n < 0 ? 'M128 208L40 88h176z' : 'M128 48l88 120H40z') : unset ? '' : good ? 'M40 136l60 60L216 72' : 'M128 56v96M128 196v4';
  const filled = k.cmp === 'growth';
  return { text, path, fill: filled ? ink : 'none', stroke: filled ? 'none' : ink,
    style: { display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 12.5, fontWeight: 700, color: ink, fontFamily: plain ? 'inherit' : 'Arial, sans-serif',
      ...(plain ? {} : { background: '#ffffff', borderRadius: 4, padding: '2px 7px' }) } as React.CSSProperties };
}

export function cardBox(k: CardView, T: MakeoverTheme, dark: boolean, selected: boolean, removed: boolean): React.CSSProperties {
  const common: React.CSSProperties = {
    display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, width: '100%', height: '100%', boxSizing: 'border-box', padding: '12px 14px', cursor: 'pointer',
    boxShadow: selected ? `0 0 18px rgba(0,0,0,${dark ? 0.55 : 0.16})` : 'none', opacity: removed ? 0.4 : 1, textAlign: 'left', fontFamily: 'inherit',
  };
  return k.style === 'plain'
    ? { ...common, borderRadius: 6, background: T.card, border: `2px solid ${T.line}` }
    : { ...common, borderRadius: 4, background: '#0e8f8a', border: '2px solid transparent' };
}

/** What a number card shows: its value, its label and any comparison. */
export function CardFace({ k, T, dark }: { k: CardView; T: MakeoverTheme; dark: boolean }) {
  const plain = k.style === 'plain';
  const c = cmpView(k, T, dark);
  return (
    <>
      <span style={plain ? { fontSize: 24, fontWeight: 800, color: T.head } : { fontSize: 22, fontWeight: 700, color: '#ffffff', fontFamily: 'Arial, sans-serif' }}>{k.value}</span>
      <span style={plain ? { fontSize: 12.5, color: T.faint } : { fontSize: 12, color: '#e6fffd', fontFamily: 'Arial, sans-serif' }}>{k.label}</span>
      {c && (
        <span style={c.style}>
          <svg width="12" height="12" viewBox="0 0 256 256" aria-hidden="true"><path d={c.path} fill={c.fill} stroke={c.stroke} strokeWidth="28" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {c.text}
        </span>
      )}
    </>
  );
}
