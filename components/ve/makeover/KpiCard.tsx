'use client';

// A number card as a dashboard shows it: the name, the number, how it stands against last period or
// a target, and a small trend. Selected in the workspace, the card itself offers what is missing.

import { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle, CircleHalf, Minus, Plus, Warning } from '@phosphor-icons/react';
import { capital } from '@/lib/plot-spec';
import {
  LAST_ROW, cardData, compareOptions, fmtAmt, growthOf, isTimed, startCompare, targetOf, unitMoney,
  type CardAgg, type CardCompare, type CardLook, type CardTrend, type CardView, type MakeoverTable, type MakeoverVisual,
} from '@/lib/chart-makeover';

type Points = { l: string; v: number }[];

/** The trend, in a 100 by 40 box stretched to its place, with the point under the pointer named. */
export function Spark({ points, kind }: { points: Points; kind: Exclude<CardTrend, 'none'> }) {
  const [at, setAt] = useState<number | null>(null);
  const lo = Math.min(...points.map(p => p.v)), hi = Math.max(...points.map(p => p.v)), n = points.length, step = kind === 'column' ? 100 / n : 100 / (n - 1);
  // Columns start at zero, so their heights compare fairly; a line shows its own range.
  const base = kind === 'column' ? Math.min(0, lo) : lo, y = (v: number) => 37 - (hi === base ? 0.5 : (v - base) / (hi - base)) * 34, x = (i: number) => (kind === 'column' ? step * (i + 0.5) : step * i);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.v)}`).join(''), show = at ?? n - 1;
  return (
    <div className="kc-sp" onPointerLeave={() => setAt(null)} onPointerMove={e => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - b.left) / b.width * n)))); }}>
      <div>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
          {kind === 'column' ? points.map((p, i) => <rect key={p.l} x={x(i) - step * 0.34} width={step * 0.68} y={y(p.v)} height={Math.max(1, 38 - y(p.v))} opacity={i === show ? 1 : 0.4} />) : <>
            {kind === 'area' && <path className="kc-ar" d={`${line}L100 40L0 40Z`} />}
            <path className="kc-ln" d={line} vectorEffect="non-scaling-stroke" />
          </>}
        </svg>
        {kind !== 'column' && <i style={{ left: `${x(show)}%`, top: `${y(points[show].v) / 0.4}%` }} />}
      </div>
      <p><span>{at === null ? points[0].l : ''}</span><b>{points[show].l}{at !== null && ` ${points[show].v.toLocaleString('en-US')}`}</b></p>
    </div>
  );
}

/** A comparison's name inside a sentence: budget, but Q2 sales. */
const inText = (s: string) => (/[A-Z0-9]/.test(s.slice(1)) ? s : s.toLowerCase());

export function KpiCard({ k, trend, canTrend, edit, start, onAsk }: {
  k: CardView; trend: Points | null; canTrend?: boolean;
  /** Changes the card, while it is selected. */
  edit?: (p: Partial<CardLook>) => void;
  /** The settings a new comparison starts with, from the data where it can. */
  start?: (cmp: CardCompare) => Partial<CardLook>;
  /** Takes the author or learner to the amount to fill in. */
  onAsk?: () => void;
}) {
  // An emptied name falls back to the field's, so what is being typed is kept apart until the field is left.
  const [draft, setDraft] = useState<string | null>(null);
  const g = k.cmp === 'growth' ? growthOf(k) : null, t = k.cmp === 'target' ? targetOf(k) : null, name = inText(k.cmpLabel.trim() || 'Target');
  const gap = t?.ok && k.amt !== null ? k.amt - t.amt : 0, full = t?.ok ? Math.max(100, t.pct) : 100, missing = (g && !g.ok) || (t && !t.ok);
  const stand = t?.ok ? `${t.state === 'near' ? 'Close to' : gap === 0 ? 'On' : gap > 0 ? (k.lowGood ? 'Over' : 'Above') : k.lowGood ? 'Under' : 'Below'} ${name}` : '';
  const Mark = t?.ok && t.state !== 'bad' ? (t.state === 'good' ? CheckCircle : CircleHalf) : Warning;
  const compare = (cmp: CardCompare) => { const p = start?.(cmp) ?? { cmp }; edit?.(p); if (!p.cmpFrom) onAsk?.(); };
  const addTrend = !!edit && canTrend;
  const spark = trend && k.trend && k.trend !== 'none';
  return (
    <div className="kc" data-box={k.style === 'box'}>
      <div className="kc-in" data-spark={!!spark || addTrend}>
        <div className="kc-l">
          <div className="kc-nr">{edit ? <input className="kc-n" aria-label="Card name" value={draft ?? k.label} placeholder="Name this number" onBlur={() => setDraft(null)} onChange={e => { setDraft(e.target.value); edit({ label: e.target.value }); }} /> : <p className="kc-n">{k.label}</p>}{k.of && !k.label.includes(k.of) && <span>{k.of}</span>}</div>
          <p className="kc-v">{k.value || '-'}</p>
          {g?.ok && <p className="kc-g" data-good={g.good} data-flat={g.n === 0}><em>{g.n === 0 ? <Minus size={13} weight="bold" /> : g.n > 0 ? <ArrowUp size={13} weight="bold" /> : <ArrowDown size={13} weight="bold" />}{g.show}</em> {k.cmpLabel}</p>}
          {t?.ok && <>
            <div className="kc-b" data-state={t.state}><i style={{ width: `${t.pct / full * 100}%` }} /><u style={{ left: `calc(${100 / full * 100}% - 2px)` }} /></div>
            <p className="kc-g" data-state={t.state}><em><Mark size={14} weight="fill" />{stand}</em> {t.pct}% of {t.txt}<span className="kc-gap">{gap === 0 ? '' : `${fmtAmt(Math.abs(gap), k.cur, k.dec)} ${gap > 0 ? 'over' : k.lowGood ? 'under' : 'to go'}`}</span></p>
          </>}
          {missing && (edit ? <button type="button" className="kc-a" onClick={onAsk}>{k.cmpFrom ? 'Choose what to compare with' : `Enter the ${g ? 'change' : `${name} amount`}`}</button> : <p className="kc-g">{g ? 'Change' : capital(name)} not set</p>)}
          {edit && k.cmp === 'none' && <div className="kc-as">
            <button type="button" className="kc-a" onClick={() => compare('target')}><Plus size={12} weight="bold" /> Target</button>
            <button type="button" className="kc-a" onClick={() => compare('growth')}><Plus size={12} weight="bold" /> Change</button>
          </div>}
        </div>
        {spark ? <Spark points={trend} kind={k.trend as 'line'} /> : addTrend && <button type="button" className="kc-a kc-at" onClick={() => edit?.({ trend: 'area' })}><Plus size={12} weight="bold" /> Trend</button>}
      </div>
    </div>
  );
}

const DEMO: Points = [4, 6, 5, 8, 7, 10].map((v, i) => ({ l: String(i), v }));
const Pic = ({ kind }: { kind: string }) => (
  <svg viewBox="0 0 56 34" aria-hidden>
    {kind === 'none' && <><rect x="8" y="9" width="26" height="9" rx="2" className="a" /><rect x="8" y="22" width="18" height="4" rx="2" className="b" /></>}
    {kind === 'growth' && <><rect x="8" y="5" width="26" height="9" rx="2" className="a" /><path d="M12 19l5 7H7z" className="c" /><rect x="21" y="20" width="22" height="4" rx="2" className="b" /></>}
    {kind === 'target' && <><rect x="8" y="5" width="26" height="9" rx="2" className="a" /><rect x="8" y="21" width="40" height="6" rx="3" className="b" /><rect x="8" y="21" width="29" height="6" rx="3" className="c" /><rect x="41" y="18" width="2.5" height="12" rx="1" className="a" /></>}
    {kind === 'off' && <path d="M14 17h28" className="l b" />}
    {kind === 'line' && <path d="M8 26l9-7 8 4 9-11 14-5" className="l" />}
    {kind === 'area' && <><path d="M8 26l9-7 8 4 9-11 14-5v23H8z" className="f" /><path d="M8 26l9-7 8 4 9-11 14-5" className="l" /></>}
    {kind === 'column' && DEMO.map((p, i) => <rect key={p.l} x={8 + i * 7} y={30 - p.v * 2.4} width="5" height={p.v * 2.4} rx="1" className={i === 5 ? 'c' : 'b'} />)}
  </svg>
);

const Choices = ({ label, at, set, items }: { label: string; at: string; set: (v: string) => void; items: [string, string][] }) => (
  <div className="kc-c" role="group" aria-label={label} data-n={items.length}>
    {items.map(([v, name]) => <button key={v} type="button" aria-pressed={at === v} onClick={() => set(v)}><Pic kind={v === 'none' && label === 'Trend' ? 'off' : v} /><span>{name}</span></button>)}
  </div>
);

const NAMES = ['Target', 'Budget', 'Forecast', 'Last year'];

const AGG_NAMES: [CardAgg, string][] = [['sum', 'Total'], ['avg', 'Average'], ['min', 'Lowest'], ['max', 'Highest'], ['count', 'Number of rows']];

/** The pane's settings for a selected card: the number it shows, what that is compared with, and its trend. */
export function CardTools({ t, tbl, k, set, tables, askRef }: { t: MakeoverVisual; tbl: MakeoverTable | undefined; k: CardView; set: (p: Partial<CardLook>) => void; tables: { id: string; name: string }[]; askRef: React.Ref<HTMLDivElement> }) {
  const own = !NAMES.includes(k.cmpLabel), col = tbl?.columns.find(c => c.name === t.field), timed = !!tbl && isTimed(tbl), last = tbl?.rows[tbl.rows.length - 1];
  const options = compareOptions(t, tbl, k.cmp, k), growth = k.cmp === 'growth', picked = options.some(o => o.from === k.cmpFrom);
  const shown = (p: Partial<CardLook>) => cardData(t, tbl, { ...k, ...p }).value;
  // Another number can rule out what it was compared with: a total of every month has no month before it.
  const show = (v: string) => {
    const p: Partial<CardLook> = v.startsWith('agg:') ? { agg: v.slice(4) as CardAgg, row: '' } : { row: v.slice(4) }, look = { ...k, ...p };
    set({ ...p, ...(k.cmpFrom && !compareOptions(t, tbl, k.cmp, look).some(o => o.from === k.cmpFrom) ? startCompare(t, tbl, k.cmp, look) : {}) });
  };
  return (
    <>
      {col && tbl && <div className="cx-eg"><p className="cx-eg-t">Number shown</p>
        <select className="mk-sel" aria-label="Number shown" value={k.row ? `row:${k.row}` : `agg:${k.agg || 'sum'}`} onChange={e => show(e.target.value)}>
          {timed && last && <option value={`row:${LAST_ROW}`}>Latest: {last.label}, {shown({ row: LAST_ROW })}</option>}
          {/* Percentages do not add up, so their total is not offered. */}
          {AGG_NAMES.filter(([a]) => a !== 'sum' || unitMoney(col.unit).cur !== '%' || (k.agg || 'sum') === 'sum').map(([a, name]) => <option key={a} value={`agg:${a}`}>{name}: {shown({ agg: a, row: '' })}</option>)}
          <optgroup label={`One ${tbl.cat.toLowerCase() || 'row'}`}>{tbl.rows.map((r, i) => <option key={i} value={`row:${r.label}`}>{r.label}: {shown({ row: r.label })}</option>)}</optgroup>
        </select>
      </div>}
      <div className="cx-eg" ref={askRef}><p className="cx-eg-t">Compare with</p>
        {/* A change's wording and a target's name are different things, so each starts empty. */}
        <Choices label="Compare with" at={k.cmp} set={v => { if (v !== k.cmp) set(startCompare(t, tbl, v as CardCompare, k)); }} items={[['none', 'Nothing'], ['growth', 'Earlier period'], ['target', 'Target or budget']]} />
        {k.cmp !== 'none' && (options.length > 0 || !!k.cmpFrom) && <label className="mk-f"><span>{growth ? 'Work out the change from' : 'Take the amount from'}</span>
          <select value={k.cmpFrom || ''} onChange={e => set({ cmpFrom: e.target.value, ...(e.target.value ? {} : { cmpLabel: growth ? '' : 'Target' }) })}>
            {!!k.cmpFrom && !picked && <option value={k.cmpFrom}>Choose from the data</option>}
            {options.map(o => <option key={o.from} value={o.from}>{o.from === 'prev' ? 'Previous: ' : o.from === 'first' ? 'First: ' : ''}{o.name}, {fmtAmt(o.amt, k.cur, k.dec)}</option>)}
            <option value="">{growth ? 'Type the change' : 'Type an amount'}</option>
          </select></label>}
        {growth && timed && !k.row && <p className="mk-h">To compare with an earlier {tbl?.cat.toLowerCase() || 'period'}, set the number shown to Latest.</p>}
        {growth && !k.cmpFrom && <div className="kc-2">
          <label className="mk-f"><span>Change</span><input type="text" value={k.cmpValue} placeholder="6% or -4%" onChange={e => set({ cmpValue: e.target.value })} /></label>
          <label className="mk-f"><span>Compared with</span><input type="text" value={k.cmpLabel} placeholder="vs Q2" onChange={e => set({ cmpLabel: e.target.value })} /></label>
        </div>}
        {k.cmp === 'target' && !k.cmpFrom && <>
          <div className="kc-2">
            <label className="mk-f"><span>Call it</span><select value={own ? '' : k.cmpLabel} onChange={e => set({ cmpLabel: e.target.value })}>{NAMES.map(n => <option key={n}>{n}</option>)}{own && <option value="">{k.cmpLabel || 'Target'}</option>}</select></label>
            <label className="mk-f"><span>Amount</span><input type="text" value={k.cmpValue} placeholder={k.cur === '%' ? '15%' : k.cur ? `${k.cur.length > 1 ? `${k.cur} ` : k.cur}1.2m` : '8,000'} onChange={e => set({ cmpValue: e.target.value })} /></label>
          </div>
          {k.cmpValue.trim() && !targetOf(k).ok && <p className="cx-no-t">Enter an amount, such as 950k or 1.2m.</p>}
        </>}
        {growth && !k.cmpFrom && k.cmpValue.trim() && !growthOf(k).ok && <p className="cx-no-t">Enter a percentage, such as 6% or -4%.</p>}
        {k.cmp !== 'none' && <label className="mk-f"><span>Good result</span>
          <select value={k.lowGood ? 'low' : 'high'} onChange={e => set({ lowGood: e.target.value === 'low' })}><option value="high">Higher is better, such as sales</option><option value="low">Lower is better, such as costs</option></select></label>}
      </div>
      <div className="cx-eg"><p className="cx-eg-t">Trend</p>
        {tables.length ? <>
          <Choices label="Trend" at={k.trend || 'none'} set={v => set({ trend: v as CardTrend })} items={[['none', 'None'], ['line', 'Line'], ['area', 'Area'], ['column', 'Columns']]} />
          {tables.length > 1 && k.trend && k.trend !== 'none' && <label className="mk-f"><span>Trend data</span><select value={tables.some(t => t.id === k.trendFrom) ? k.trendFrom : tables[0].id} onChange={e => set({ trendFrom: e.target.value })}>{tables.map(t => <option key={t.id} value={t.id}>{t.name || 'Table'}</option>)}</select></label>}
        </> : <p className="mk-h">{k.row && !timed ? `The data has no trend for ${k.row} alone.` : 'A trend needs a table with this field by month, week or another period.'}</p>}
      </div>
    </>
  );
}
