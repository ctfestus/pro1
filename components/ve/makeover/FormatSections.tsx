'use client';

// The Format settings of a selected visual: switches with their choices under them, fields and
// colours, drawn as the chart settings in courses are.

import type React from 'react';
import { Plus } from '@phosphor-icons/react';
import { FILLS, TINTS, isCustomColour } from '@/lib/chart-makeover';
import { Seg, Switch } from '@/components/charts/parts';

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
  /** A line of help under the fields. */
  hint?: string;
}

const paint = (v: string, dark: boolean) => (v === 'grey' ? (dark ? '#4b515d' : '#cdd2da') : v || '#3E93FF');

/** The standard colours and a picker for any other. `at` undefined: none is picked. */
export function Colours({ label, at, set, dark, grey }: { label: string; at?: string; set: (v: string) => void; dark: boolean; grey?: boolean }) {
  const own = at !== undefined && isCustomColour(at);
  return (
    <div className="cx-sws" role="group" aria-label={label}>
      {(grey ? FILLS : TINTS).map(([v, name]) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={at === v} style={{ background: paint(v, dark) }} onClick={() => set(v)} />)}
      <label title="Any colour" data-on={own} style={{ background: own ? at : 'conic-gradient(#f43f5e,#f59e0b,#a3e635,#10b981,#06b6d4,#3b82f6,#ec4899,#f43f5e)' }}>
        <Plus size={11} weight="bold" />
        <input type="color" aria-label={`${label}: any colour`} value={own ? at : '#3e93ff'} onChange={e => { const v = e.target.value; set(TINTS.find(([t]) => t.toLowerCase() === v.toLowerCase())?.[0] ?? v); }} />
      </label>
    </div>
  );
}

const Text = ({ f, name }: { f: NonNullable<Section['text']>; name: string }) => (
  <label className="mk-f">{f[0] !== name && <span>{f[0]}</span>}<input type="text" aria-label={f[0]} value={f[1]} placeholder={f[3] || ''} onChange={e => f[2](e.target.value)} /></label>
);

export function FormatSections({ sections, dark }: { sections: Section[]; dark: boolean }) {
  return (
    <>
      {sections.map(s => {
        const body = (s.sw ?? true) && (s.text || s.text2 || s.seg || s.select || s.swatch || s.rows || s.hint);
        return (
          <div key={s.key} className="mk-s">
            {s.sw === undefined ? <p className="mk-s-t">{s.title}</p> : <Switch label={s.title} on={s.sw} set={() => s.swGo?.()} />}
            {body && (
              <div className="mk-s-b">
                {s.text && <Text f={s.text} name={s.title} />}
                {s.seg && (s.seg.length > 3 || s.seg.some(x => x[1].length > 13)
                  ? <select aria-label={s.title} value={String(Math.max(0, s.seg.findIndex(x => x[0])))} onChange={e => s.seg?.[Number(e.target.value)][2]()}>{s.seg.map((x, i) => <option key={x[1]} value={i}>{x[1]}</option>)}</select>
                  : <Seg label={s.title} at={String(s.seg.findIndex(x => x[0]))} set={i => s.seg?.[Number(i)][2]()} items={s.seg.map((x, i) => [String(i), x[1]] as const)} />)}
                {s.text2 && <Text f={s.text2} name={s.title} />}
                {s.swatch && <Colours label="Colour" at={s.swatch[0]} set={s.swatch[1]} dark={dark} />}
                {s.select && (
                  <label className="mk-f"><span>{s.select[3] || 'Item to highlight'}</span>
                    <select value={s.select[0]} onChange={e => s.select?.[1](e.target.value)}><option value="">{s.select[4] || 'Choose an item'}</option>{s.select[2].map(l => <option key={l} value={l}>{l}</option>)}</select>
                  </label>
                )}
                {s.rows?.map(([name, at, set]) => <div key={name} className="mk-f"><span>{name}</span><Colours label={`Colour of ${name}`} at={at} set={set} dark={dark} grey /></div>)}
                {s.hint && <p className="mk-h">{s.hint}</p>}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
