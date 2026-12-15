'use client';

import type React from 'react';
import { CaretDown, SortDescending } from '@phosphor-icons/react';
import { Tick, btn, type MakeoverTheme } from './shared';

// The buttons over a selected visual (Sort, More options) and their menus, as the chart makeover
// workspace draws them. Shared with the VE chart task's canvas.

/** The sort orders, as the Sort button names them. */
export const SORTS = [['desc', 'Largest first'], ['asc', 'Smallest first'], ['data', 'As in the data']] as const;

export const visualMenuStyles = (T: MakeoverTheme, dark: boolean) => ({
  menuBox: { position: 'absolute', top: -2, zIndex: 8, minWidth: 230, background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, boxShadow: `0 8px 24px rgba(0,0,0,${dark ? 0.5 : 0.14})`, padding: 6, display: 'flex', flexDirection: 'column' } as React.CSSProperties,
  headBtn: { ...btn, height: 30, borderRadius: 6, background: T.card, color: T.head, border: `1px solid ${T.line}`, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' } as React.CSSProperties,
});

export function MenuItem({ label, on, go, T, dark }: { label: string; on: boolean; go: () => void; T: MakeoverTheme; dark: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={go}
      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 36, padding: '0 10px', border: 0, borderRadius: 6, background: 'none', cursor: 'pointer', fontSize: 13.5, color: T.head, textAlign: 'left', fontFamily: 'inherit' }}>
      <span style={{ display: 'inline-flex', width: 14, flex: 'none', color: dark ? '#F2C811' : '#C9A300' }}>{on && <Tick size={14} width={28} />}</span>{label}
    </button>
  );
}

/** The Sort button's face: the icon, the order in use and the caret. */
export function SortLabel({ sort }: { sort?: string }) {
  return <><SortDescending size={16} aria-hidden="true" />Sort: {SORTS.find(([v]) => v === sort)?.[1]}<CaretDown size={10} weight="bold" aria-hidden="true" /></>;
}
