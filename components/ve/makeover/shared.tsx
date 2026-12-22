'use client';

import type React from 'react';

// The chart makeover's page colours, in light and dark.

const MK_DARK = { page: '#17181E', card: '#1E1F26', head: '#f8fafc', text: '#ACB8C5', faint: '#94A3B8', line: 'rgba(255,255,255,0.08)', input: '#2a2b34', soft: 'rgba(62,147,255,0.14)', green: '#4ade80' };
const MK_LIGHT = { page: '#ffffff', card: '#ffffff', head: '#111111', text: '#333333', faint: '#6b6b6b', line: 'rgba(0,0,0,0.08)', input: '#F4F5F7', soft: 'rgba(62,147,255,0.10)', green: '#15803d' };
/** `ve`: the learner's side inside a virtual experience, on the player's own page, card and text colours. */
export const makeoverTheme = (dark: boolean, ve = false) => (dark
  ? (ve ? { ...MK_DARK, page: '#0f0f0f', card: '#1a1a1a', head: '#f0f0f0', text: '#c8c8c8', faint: '#9a9a9a', input: 'rgba(255,255,255,0.055)' } : MK_DARK)
  : (ve ? { ...MK_LIGHT, text: '#333333', faint: '#5c6570', input: '#F4F6F9' } : MK_LIGHT));
export type MakeoverTheme = ReturnType<typeof makeoverTheme>;

export const HEAD_FONT = 'var(--platform-heading-font, Lato), var(--platform-body-font, Inter), sans-serif';

export const btn: React.CSSProperties = {
  border: 0, cursor: 'pointer', fontSize: 14, fontWeight: 600, borderRadius: 10, display: 'inline-flex', alignItems: 'center',
  justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
};

/** The tick drawn in check boxes, check dots and menu items. */
export function Tick({ size = 12, width = 30, color = 'currentColor' }: { size?: number; width?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" aria-hidden="true"><path d="M40 144l56 56L216 80" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
