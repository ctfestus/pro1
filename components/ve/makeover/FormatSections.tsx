'use client';

import type React from 'react';
import { FILLS, TINTS, isCustomColour } from '@/lib/chart-makeover';
import { btn, workspaceTheme, type WorkspaceTheme } from './shared';

// The Format visual pane's sections, as the chart makeover workspace draws them: a title that opens
// the section, an on and off switch, and the fields inside. Shared with the VE chart task's pane.

export interface Section {
  key: string; title: string;
  sw?: boolean; swGo?: () => void;
  text?: [string, string, (v: string) => void, string?];
  seg?: [boolean, string, () => void][];
  /** A second text field, under the choices. */
  text2?: [string, string, (v: string) => void, string?];
  /** A dropdown: value, setter, items, its label and the empty choice's wording. */
  select?: [string, (v: string) => void, string[], string?, string?];
  /** A row of colour swatches: the chosen value and its setter. */
  swatch?: [string, (v: string) => void];
  /** A row of swatches, Grey included, for each series: its name, its colour (undefined: the default) and the setter. */
  rows?: [string, string | undefined, (v: string) => void][];
  /** Anything else the section holds, under its fields. */
  body?: React.ReactNode;
  /** A line of help under the fields. */
  hint?: string;
}

/** The pane's choice buttons, text fields and field labels. */
export const paneStyles = (P: WorkspaceTheme) => ({
  segP: (on: boolean): React.CSSProperties => ({ ...btn, justifyContent: 'flex-start', minHeight: 30, padding: '0 10px', fontSize: 12, fontWeight: 600, borderRadius: 4, background: on ? P.acc : 'transparent', color: on ? '#252423' : P.text, whiteSpace: 'nowrap' }),
  pInput: { height: 32, borderRadius: 4, border: `1px solid ${P.sub}`, background: P.card, color: P.text, fontSize: 13.5, padding: '0 8px', boxSizing: 'border-box', width: '100%', fontFamily: 'inherit' } as React.CSSProperties,
  fieldLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, fontWeight: 600, color: P.sub } as React.CSSProperties,
});

export const chev = (open: boolean) => (
  <svg width="12" height="12" viewBox="0 0 256 256" aria-hidden="true" style={{ flex: 'none', transform: `rotate(${open ? 90 : 0}deg)` }}><path d="M96 48l80 80-80 80" fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** A colour swatch, the same in the Format pane and on a clicked item: a small square, ringed in blue when picked. */
export const swatchBtn = (bg: string, on: boolean, surface: string): React.CSSProperties => ({
  width: 24, height: 24, padding: 0, borderRadius: 6, border: 0, cursor: 'pointer', background: bg, boxShadow: on ? `0 0 0 2px ${surface}, 0 0 0 4px #3E93FF` : 'none',
});
/** The last swatch in a colour row: any colour, from the system colour picker. Shows the colour once one is picked. */
export function CustomSwatch({ value, onPick, surface, label }: { value: string; onPick: (v: string) => void; surface: string; label: string }) {
  const on = isCustomColour(value);
  return (
    <label title="Custom colour" style={{ ...swatchBtn(on ? value : 'conic-gradient(from 90deg, #f43f5e, #f59e0b, #a3e635, #10b981, #06b6d4, #3b82f6, #ec4899, #f43f5e)', on, surface), position: 'relative', display: 'inline-block' }}>
      <input type="color" aria-label={label} value={on ? value : '#7c3aed'} onChange={e => { const v = e.target.value; onPick(TINTS.find(([t]) => t.toLowerCase() === v.toLowerCase())?.[0] ?? v); }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, border: 0, padding: 0, cursor: 'pointer' }} />
    </label>
  );
}

export function FormatSections({ sections, dark, isOpen, toggle, columns = 1 }: {
  sections: Section[];
  dark: boolean;
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
  /** Side by side columns, for a pane laid out wide. */
  columns?: number;
}) {
  const P = workspaceTheme(dark);
  const { segP, pInput, fieldLabel } = paneStyles(P);
  return (
    // Each column at least 220px wide, so a narrow pane (a phone) falls back to one.
    <div style={columns > 1 ? { columns: `${columns} 220px`, columnGap: 28 } : { display: 'flex', flexDirection: 'column' }}>
      {sections.map(sec => {
        const hasBody = !!(sec.text || sec.text2 || sec.seg || sec.select || sec.swatch || sec.rows || sec.body), open = hasBody && isOpen(sec.key);
        return (
          <div key={sec.key} style={{ borderBottom: `1px solid ${P.line}`, padding: '2px 0', breakInside: 'avoid' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              {hasBody ? (
                <button type="button" onClick={() => toggle(sec.key)} aria-expanded={open}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: 1, minHeight: 40, background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 14, fontWeight: 600, color: P.text, textAlign: 'left', fontFamily: 'inherit' }}>
                  {chev(open)}{sec.title}
                </button>
              ) : <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, paddingLeft: 20, fontSize: 14, fontWeight: 600, color: P.text }}>{sec.title}</span>}
              {sec.sw !== undefined && (
                <button type="button" role="switch" aria-checked={sec.sw} aria-label={sec.title} onClick={sec.swGo} style={{ background: 'none', border: 0, padding: '6px 0', cursor: 'pointer', flex: 'none' }}>
                  <span style={{ display: 'block', width: 36, height: 20, borderRadius: 10, background: sec.sw ? P.acc : 'transparent', border: `1.5px solid ${sec.sw ? P.accLine : P.sub}`, boxSizing: 'border-box', position: 'relative' }}>
                    <span style={{ position: 'absolute', top: 2.5, left: sec.sw ? 18 : 3, width: 12, height: 12, borderRadius: '50%', background: sec.sw ? '#252423' : P.sub }} />
                  </span>
                </button>
              )}
            </div>
            {open && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '2px 0 12px 20px' }}>
                {sec.text && <label style={fieldLabel}>{sec.text[0]}<input type="text" value={sec.text[1]} onChange={e => sec.text?.[2](e.target.value)} placeholder={sec.text[3] || ''} style={pInput} /></label>}
                {sec.seg && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, background: P.card, border: `1px solid ${P.line}`, borderRadius: 4, padding: 2 }}>
                    {sec.seg.map(([on, l, go]) => <button key={l} type="button" aria-pressed={on} onClick={go} style={segP(on)}>{l}</button>)}
                  </div>
                )}
                {sec.text2 && <label style={fieldLabel}>{sec.text2[0]}<input type="text" value={sec.text2[1]} onChange={e => sec.text2?.[2](e.target.value)} placeholder={sec.text2[3] || ''} style={pInput} /></label>}
                {sec.swatch && (
                  <div style={fieldLabel}>Colour
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {TINTS.map(([v, name]) => {
                        const on = sec.swatch?.[0] === v;
                        return <button key={name} type="button" aria-label={name} aria-pressed={on} title={name} onClick={() => sec.swatch?.[1](v)}
                          style={swatchBtn(v || (dark ? '#338ced' : '#257de0'), on, P.pane)} />;
                      })}
                      <CustomSwatch value={sec.swatch[0]} onPick={v => sec.swatch?.[1](v)} surface={P.pane} label="Choose a custom colour" />
                    </div>
                  </div>
                )}
                {sec.select && (
                  <label style={fieldLabel}>{sec.select[3] || 'Item to highlight'}
                    <select value={sec.select[0]} onChange={e => sec.select?.[1](e.target.value)} style={pInput}>
                      <option value="">{sec.select[4] || 'Choose an item'}</option>
                      {sec.select[2].map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </label>
                )}
                {sec.rows && (
                  <div style={fieldLabel}>Series colours
                    {sec.rows.map(([name, cur, set]) => (
                      <div key={name} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <span>{name}</span>
                        <div role="group" aria-label={`Colour of ${name}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {FILLS.map(([v, nm]) => (
                            <button key={nm} type="button" aria-label={nm} aria-pressed={cur === v} title={nm} onClick={() => set(v)}
                              style={swatchBtn(v === 'grey' ? (dark ? '#4b515d' : '#c9ced6') : v || (dark ? '#338ced' : '#257de0'), cur === v, P.pane)} />
                          ))}
                          <CustomSwatch value={cur ?? ''} onPick={set} surface={P.pane} label={`Choose a custom colour for ${name}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {sec.body}
    {sec.hint && <p style={{ margin: 0, fontSize: 12.5, lineHeight: '17px', color: P.sub }}>{sec.hint}</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
