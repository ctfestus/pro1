'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import {
  ALSO, BRIEF_DASH, BRIEF_ONE, MAX_COLUMNS, MAX_ROWS, MAX_TABLES, TYPE_L, cellsFromText, changeGroups, checkLabel, exampleMakeover,
  isMarked, markKey, renameInMakeover, tableFromCells, tableOf, visualName, visualsIn, type ChartMakeover, type MakeoverTable,
} from '@/lib/chart-makeover';
import { Workspace } from '@/components/ve/makeover/Workspace';
import { BeforeAfter, LearnerFlow } from '@/components/ve/makeover/LearnerFlow';
import { HEAD_FONT, btn, makeoverTheme } from '@/components/ve/makeover/shared';

// The chart makeover editor, full screen over the experience editor: the data, the bad version
// learners are sent, the instructor's own fix (whose changes become the checks), then the brief,
// the headline and the pass mark. Built to the approved chart makeover editor mockup.

export interface MakeoverDraft { makeover: ChartMakeover; description: string; minScore?: number }

export function MakeoverEditor({ initial, dark, accent, managerName, managerTitle, onDone }: {
  initial: MakeoverDraft;
  dark: boolean;
  /** The experience's colour: Preview as a learner shows the learner screen in it. */
  accent?: string;
  managerName: string;
  managerTitle: string;
  onDone: (d: MakeoverDraft) => void;
}) {
  const T = makeoverTheme(dark);
  const [m, setMState] = useState<ChartMakeover>(initial.makeover);
  const [msg, setMsg] = useState(initial.description);
  const [passMark, setPassMark] = useState(initial.minScore === undefined ? '70' : String(initial.minScore));
  const [step, setStep] = useState(1);
  const [preview, setPreview] = useState(false);
  const [paste, setPaste] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [dataError, setDataError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const setM = (f: (x: ChartMakeover) => ChartMakeover) => setMState(f);
  // The portal needs the document, which the server does not have.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [step, preview]);
  // The page behind does not scroll while the editor is open.
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev; }; }, []);

  const pm = Math.max(0, Math.min(100, Number(passMark) || 0));
  const done = () => onDone({ makeover: m, description: msg, minScore: passMark.trim() === '' ? undefined : pm });

  const setMode = (mode: 'one' | 'dash') => {
    if (mode === m.mode) return;
    // The example brief follows the mode until the instructor writes their own.
    const [from, to] = mode === 'dash' ? [BRIEF_ONE, BRIEF_DASH] : [BRIEF_DASH, BRIEF_ONE];
    if (msg === from.msg) setMsg(to.msg);
    setM(x => ({ ...x, mode, done: x.done === from.done ? to.done : x.done }));
  };

  // ---- Data ----
  const nextId = () => `t${Date.now().toString(36)}`;
  const setTable = (id: string, f: (t: MakeoverTable) => MakeoverTable) => setM(x => ({ ...x, tables: x.tables.map(t => (t.id === id ? f(t) : t)) }));
  // A rename carries through to every visual and check that named the old name.
  const rename = (id: string, kind: 'label' | 'column', from: string, to: string) => setM(x => renameInMakeover(x, id, kind, from, to));
  const addTable = (t: MakeoverTable) => {
    if (m.tables.length >= MAX_TABLES) { setDataError(`A task can have up to ${MAX_TABLES} tables.`); return false; }
    setM(x => ({ ...x, tables: [...x.tables, t] }));
    setDataError('');
    return true;
  };
  const addBlank = () => addTable({ id: nextId(), name: `Table ${m.tables.length + 1}`, cat: 'Category', columns: [{ name: 'Value', unit: '' }], rows: [0, 1, 2].map(() => ({ label: '', values: [0] })) });
  const fromCells = (cells: string[][], name: string) => {
    const t = tableFromCells(cells, nextId(), name);
    if (!t) { setDataError('No rows with a label and a number were found.'); return false; }
    return addTable(t);
  };
  async function onFile(f: File) {
    try {
      const Papa = (await import('papaparse')).default;
      const cells = Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data;
      fromCells(cells, f.name.replace(/\.[^.]+$/, ''));
    } catch {
      setDataError('That file could not be read. Try a CSV file.');
    }
  }
  const removeTable = (id: string) => {
    if (m.tables.length <= 1) return;
    // A table a visual draws from cannot go: the visual would quietly fall back to another table.
    const user = visualsIn(m).find(t => tableOf(m, t.table)?.id === id);
    if (user) { setDataError(`${visualName(m, user)} uses this table. Point it at another table first.`); return; }
    setM(x => ({ ...x, tables: x.tables.filter(t => t.id !== id) }));
  };

  // ---- Styles, from the mockup ----
  const seg = (on: boolean): React.CSSProperties => ({ ...btn, flex: 1, minHeight: 34, padding: '0 10px', fontSize: 13, borderRadius: 8, background: on ? '#3E93FF' : 'transparent', color: on ? '#ffffff' : T.text, whiteSpace: 'nowrap' });
  const chip = (on: boolean): React.CSSProperties => ({ ...btn, minHeight: 30, padding: '0 12px', fontSize: 12.5, borderRadius: 999, background: on ? '#3E93FF' : T.input, color: on ? '#ffffff' : T.text });
  const track = (on: boolean): React.CSSProperties => ({ display: 'block', width: 34, height: 20, borderRadius: 10, background: on ? '#3E93FF' : (dark ? '#3a3c46' : '#d5d9e0'), position: 'relative', flex: 'none' });
  const knob = (on: boolean): React.CSSProperties => ({ position: 'absolute', top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: '50%', background: '#ffffff' });
  const h1: React.CSSProperties = { margin: 0, fontFamily: HEAD_FONT, fontSize: 28, lineHeight: '36px', fontWeight: 900, color: T.head };
  const h2: React.CSSProperties = { fontFamily: HEAD_FONT, fontSize: 19, fontWeight: 900, color: T.head, marginBottom: 4 };
  const body: React.CSSProperties = { fontSize: 14, lineHeight: '21px', color: T.text, maxWidth: 760 };
  const hint: React.CSSProperties = { fontSize: 12.5, lineHeight: '18px', color: T.faint };
  const label: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: T.head };
  const card: React.CSSProperties = { background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 };
  const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
  const segWrap: React.CSSProperties = { display: 'flex', gap: 4, background: T.input, borderRadius: 10, padding: 3 };
  const input: React.CSSProperties = { height: 38, borderRadius: 8, border: `1px solid ${T.line}`, background: T.input, color: T.head, fontSize: 14, padding: '0 10px', boxSizing: 'border-box', width: '100%', fontFamily: 'inherit' };
  const inputFlex: React.CSSProperties = { flex: 1, minWidth: 0, height: 38, borderRadius: 8, border: `1px solid ${T.line}`, background: T.card, color: T.head, fontSize: 14, padding: '0 12px', fontFamily: 'inherit' };
  const area: React.CSSProperties = { borderRadius: 8, border: `1px solid ${T.line}`, background: T.input, color: T.head, fontSize: 14, lineHeight: '21px', padding: '10px 12px', resize: 'vertical', fontFamily: 'inherit' };
  const sub: React.CSSProperties = { background: T.input, borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 };
  const note: React.CSSProperties = { fontSize: 13.5, lineHeight: '20px', color: T.text, background: T.input, borderRadius: 12, padding: '12px 14px' };
  const primary: React.CSSProperties = { ...btn, minHeight: 44, padding: '0 18px', background: '#3E93FF', color: '#ffffff' };
  const primaryFlex: React.CSSProperties = { ...primary, flex: 1, padding: '0 14px' };
  const secondary: React.CSSProperties = { ...btn, minHeight: 44, padding: '0 16px', background: T.card, color: T.head, border: `1px solid ${T.line}` };
  const secondaryBtn: React.CSSProperties = { ...btn, minHeight: 40, padding: '0 14px', fontSize: 13, background: T.input, color: T.head };
  const footRow: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 };
  const th: React.CSSProperties = { padding: '6px 6px', fontWeight: 700, color: T.head, background: T.input, textAlign: 'left' };
  const cellIn: React.CSSProperties = { width: '100%', boxSizing: 'border-box', height: 34, border: 0, borderTop: `1px solid ${T.line}`, background: T.card, color: T.head, fontWeight: 600, fontSize: 13, padding: '0 10px', fontFamily: 'inherit' };
  const cellNum: React.CSSProperties = { ...cellIn, borderLeft: `1px solid ${T.line}`, fontWeight: 400, color: T.text, textAlign: 'right' };
  const headIn: React.CSSProperties = { width: '100%', boxSizing: 'border-box', height: 30, border: 0, borderRadius: 6, background: 'transparent', color: T.head, fontWeight: 700, fontSize: 13, padding: '0 4px', fontFamily: 'inherit' };
  const iconBtn: React.CSSProperties = { ...btn, width: 30, height: 30, padding: 0, borderRadius: 8, background: 'none', color: T.faint };

  const groups = changeGroups(m);
  const allItems = groups.flatMap(g => g.items.map(c => ({ g, c })));
  const markedList = allItems.filter(({ g, c }) => isMarked(m, g, c)).map(({ g, c }) => checkLabel(m, g, c));
  if (m.headline !== 'off') markedList.push(m.headline === 'pick' ? 'Picking the right headline' : 'A headline that makes your point (AI review)');
  const stepsDef: [string, string][] = [['Data', 'Paste or upload the numbers.'], ['Bad version', 'Build the chart or dashboard learners are sent.'], ['Fix it yourself', 'Build the good version. Your changes become the checks.'], ['Brief and marking', 'Who is asking, the headline and the pass mark.']];
  const brief = { from: managerName, role: managerTitle, msg, done: m.done };

  const x = (
    <svg width="14" height="14" viewBox="0 0 256 256" aria-hidden="true"><path d="M64 64l128 128M192 64L64 192" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" /></svg>
  );

  const view = (
    <div role="dialog" aria-modal="true" aria-label="Chart makeover task" style={{ position: 'fixed', inset: 0, zIndex: 80, overflowY: 'auto', background: T.page }}>
      <div ref={top} style={{ minHeight: '100vh', boxSizing: 'border-box', padding: '28px 20px 48px', fontFamily: 'var(--platform-body-font, Inter), system-ui, sans-serif', color: T.text }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 13, color: T.faint, marginBottom: 4 }}>{preview ? 'Learner preview' : 'Virtual experience / Tasks'}</div>
              <h1 style={h1}>Chart makeover task</h1>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {!preview ? (
                <>
                  <button type="button" onClick={() => { if (window.confirm('Start over from the example? Your data, versions and brief will be replaced.')) { const fresh = exampleMakeover(); setMState(fresh); setMsg(BRIEF_ONE.msg); setPassMark('70'); setStep(1); } }} style={secondaryBtn}>Start over</button>
                  <button type="button" onClick={() => setPreview(true)} style={secondary}>Preview as a learner</button>
                  <button type="button" onClick={done} style={primary}>Save task</button>
                </>
              ) : <button type="button" onClick={() => setPreview(false)} style={primary}>Back to the editor</button>}
            </div>
          </div>

          {preview && (
            <LearnerFlow m={m} dark={dark} accent={accent} brief={brief} passMark={pm} preview onExit={() => setPreview(false)} exitLabel="Back to the editor" />
          )}

          {!preview && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
                {stepsDef.map(([l, s], i) => {
                  const n = i + 1, now = step === n, past = step > n;
                  return (
                    <button key={l} type="button" onClick={() => setStep(n)} aria-current={now ? 'step' : undefined}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, textAlign: 'left', background: now ? T.card : 'transparent', border: 0, borderTop: `2px dashed ${n <= step ? '#3E93FF' : (dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)')}`, borderRadius: '0 0 12px 12px', padding: '12px 12px 14px', cursor: 'pointer', fontFamily: 'inherit' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 22, height: 22, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, background: now ? '#3E93FF' : past ? (dark ? '#22c55e' : '#16a34a') : T.input, color: now || past ? '#ffffff' : T.faint }}>{n}</span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: now ? T.head : T.text }}>{l}</span>
                      </span>
                      <span style={{ fontSize: 12.5, lineHeight: '18px', color: now ? T.text : T.faint }}>{s}</span>
                    </button>
                  );
                })}
              </div>

              {step === 1 && (
                <div style={card}>
                  <div style={h2}>Add the data</div>
                  <div style={body}>Paste the numbers from a spreadsheet or upload a CSV. You can add more than one table, for example one for each chart on a dashboard. Learners build their chart from the same data.</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    <button type="button" onClick={() => setPasteOpen(v => !v)} aria-expanded={pasteOpen} style={secondaryBtn}>Paste from a spreadsheet</button>
                    <button type="button" onClick={() => fileRef.current?.click()} style={secondaryBtn}>Upload a CSV</button>
                    <button type="button" onClick={addBlank} style={secondaryBtn}>Add a table</button>
                    <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f); }} />
                  </div>
                  {pasteOpen && (
                    <div style={sub}>
                      <label style={label} htmlFor="mk-paste">Paste the cells, with the column names in the first row</label>
                      <textarea id="mk-paste" rows={5} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Region\tSales (GHS thousand)\nAshanti\t268'} style={{ ...area, background: T.card, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13 }} />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button type="button" onClick={() => { setPasteOpen(false); setPaste(''); }} style={secondaryBtn}>Cancel</button>
                        <button type="button" onClick={() => { if (fromCells(cellsFromText(paste), `Table ${m.tables.length + 1}`)) { setPaste(''); setPasteOpen(false); } }} style={primary}>Add this table</button>
                      </div>
                    </div>
                  )}
                  {dataError && <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: dark ? '#f1707b' : '#C4314B' }}>{dataError}</p>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 10 }}>
                    {m.tables.map(t => (
                      <div key={t.id} style={{ flex: '1 1 340px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input aria-label="Table name" value={t.name} onChange={e => setTable(t.id, v => ({ ...v, name: e.target.value }))} placeholder="Table name"
                            style={{ ...label, flex: 1, minWidth: 0, border: 0, background: 'transparent', padding: 0, height: 28, fontFamily: 'inherit' }} />
                          {t.columns.length < MAX_COLUMNS && (
                            <button type="button" onClick={() => setTable(t.id, v => ({ ...v, columns: [...v.columns, { name: `Value ${v.columns.length + 1}`, unit: '' }], rows: v.rows.map(r => ({ ...r, values: [...r.values, 0] })) }))}
                              style={{ ...secondaryBtn, minHeight: 30, fontSize: 12.5 }}>Add a number column</button>
                          )}
                          {m.tables.length > 1 && <button type="button" onClick={() => removeTable(t.id)} aria-label={`Remove ${t.name || 'this table'}`} title="Remove table" style={iconBtn}>{x}</button>}
                        </div>
                        <table className="mk-dt" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, overflow: 'clip', borderRadius: 10, border: `1px solid ${T.line}`, marginTop: 8, fontSize: 13 }}>
                          <thead>
                            <tr>
                              <th scope="col" style={th}><input aria-label="Category column name" value={t.cat} onChange={e => { setTable(t.id, v => ({ ...v, cat: e.target.value })); rename(t.id, 'column', t.cat, e.target.value); }} style={headIn} /></th>
                              {t.columns.map((c, k) => (
                                <th key={k} scope="col" style={{ ...th, textAlign: 'right' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                    <input aria-label={`Number column ${k + 1} name`} value={c.name} onChange={e => { setTable(t.id, v => ({ ...v, columns: v.columns.map((y, j) => (j === k ? { ...y, name: e.target.value } : y)) })); rename(t.id, 'column', c.name, e.target.value); }} style={{ ...headIn, textAlign: 'right' }} />
                                    {t.columns.length > 1 && <button type="button" aria-label={`Remove ${c.name || 'this column'}`} title="Remove column" onClick={() => setTable(t.id, v => ({ ...v, columns: v.columns.filter((_, j) => j !== k), rows: v.rows.map(r => ({ ...r, values: r.values.filter((_, j) => j !== k) })) }))} style={{ ...iconBtn, width: 24, height: 24 }}>{x}</button>}
                                  </div>
                                  <input aria-label={`${c.name || 'Number column'} unit`} value={c.unit} placeholder="Unit, for example GHS thousand" onChange={e => setTable(t.id, v => ({ ...v, columns: v.columns.map((y, j) => (j === k ? { ...y, unit: e.target.value } : y)) }))}
                                    style={{ ...headIn, fontWeight: 400, fontSize: 12, color: T.faint, textAlign: 'right' }} />
                                </th>
                              ))}
                              <th aria-label="Row actions" style={{ ...th, width: 36 }} />
                            </tr>
                          </thead>
                          <tbody>
                            {t.rows.map((r, i) => (
                              <tr key={i}>
                                <th scope="row" style={{ padding: 0 }}><input aria-label={t.cat} value={r.label} onChange={e => { setTable(t.id, v => ({ ...v, rows: v.rows.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })); rename(t.id, 'label', r.label, e.target.value); }} style={cellIn} /></th>
                                {t.columns.map((c, k) => (
                                  <td key={k} style={{ padding: 0 }}>
                                    <input aria-label={c.name} inputMode="decimal" defaultValue={String(r.values[k] ?? 0)} key={`${t.id}-${i}-${k}-${r.values[k]}`}
                                      onBlur={e => { const n = Number(e.target.value.replace(/,/g, '')); setTable(t.id, v => ({ ...v, rows: v.rows.map((y, j) => (j === i ? { ...y, values: y.values.map((z, q) => (q === k ? (Number.isFinite(n) ? n : 0) : z)) } : y)) })); }}
                                      style={cellNum} />
                                  </td>
                                ))}
                                <td style={{ padding: 0, borderTop: `1px solid ${T.line}`, textAlign: 'center' }}>
                                  {t.rows.length > 1 && <button type="button" aria-label={`Remove ${r.label || 'this row'}`} title="Remove row" onClick={() => setTable(t.id, v => ({ ...v, rows: v.rows.filter((_, j) => j !== i) }))} style={{ ...iconBtn, width: 26, height: 26 }}>{x}</button>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {t.rows.length < MAX_ROWS && (
                          <button type="button" onClick={() => setTable(t.id, v => ({ ...v, rows: [...v.rows, { label: '', values: v.columns.map(() => 0) }] }))} style={{ ...secondaryBtn, minHeight: 32, marginTop: 8, fontSize: 12.5 }}>Add a row</button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}><button type="button" onClick={() => setStep(2)} style={primary}>Next: make the bad version</button></div>
                </div>
              )}

              {step === 2 && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                    <div><div style={h2}>Make the bad version</div><div style={body}>This is what learners are sent. Build it badly on purpose with the same tools they will use: select a visual, then change it in Visualizations and Format.</div></div>
                    <div style={segWrap}>{([['one', 'One chart'], ['dash', 'Dashboard']] as const).map(([v, l]) => <button key={v} type="button" onClick={() => setMode(v)} style={seg(m.mode === v)}>{l}</button>)}</div>
                  </div>
                  <Workspace key={`bad-${m.mode}`} m={m} surface="bad" dark={dark} setM={setM} />
                  <div style={footRow}>
                    <button type="button" onClick={() => setStep(1)} style={secondaryBtn}>Back</button>
                    <button type="button" onClick={() => setStep(3)} style={primary}>Now make the good version</button>
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div><div style={h2}>Fix it yourself</div><div style={body}>{m.mode === 'one' ? 'Fix the chart the way you want learners to. Select it, then use Visualizations and Format. Your changes are saved as you go and listed below.' : 'Fix every visual the way you want learners to. Select one, then use Visualizations and Format, or drag it to a new place. Click a number card to add a target, a budget or a trend. Your changes are saved as you go and listed below.'}</div></div>
                  <Workspace key={`good-${m.mode}`} m={m} surface="good" dark={dark} setM={setM} />
                  <div style={card}>
                    <div style={h2}>Before and after</div>
                    <div style={body}>What learners are sent beside your good version. This is the answer learners are marked against.</div>
                    <div style={{ marginTop: 4 }}><BeforeAfter m={m} dark={dark} after="good" beforeLabel="What learners are sent" afterLabel="Good version" /></div>
                  </div>
                  <div style={card}>
                    <div style={h2}>What you changed</div>
                    <div style={body}>Each change is a check, and most start switched on. Switch off the ones learners can leave to their judgement.</div>
                    {allItems.length === 0 && <div style={note}>Nothing has changed yet. Fix the chart or a visual and your changes appear here.</div>}
                    {groups.map(g => (
                      <div key={g.id} style={{ display: 'flex', flexDirection: 'column', marginTop: 6 }}>
                        {m.mode === 'dash' && <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: T.faint, padding: '10px 0 4px' }}>{g.name}</div>}
                        {g.items.map(c => {
                          const on = isMarked(m, g, c), k = markKey(g, c), also = c.alsoFor ? ALSO[c.alsoFor] : [], mine = m.also[k] || [];
                          return (
                            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, padding: '12px 0', borderTop: `1px solid ${T.line}` }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                                <span style={{ fontSize: 14, fontWeight: 600, color: T.head }}>{c.text}</span>
                                <span style={{ fontSize: 12.5, lineHeight: '18px', color: on ? T.text : T.faint }}>{on ? c.check : 'Not marked. Learners may leave it either way.'}</span>
                                {on && also.length > 0 && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6, alignItems: 'center' }}>
                                    <span style={{ fontSize: 12.5, color: T.text }}>Also accept</span>
                                    {also.map(v => {
                                      const a = mine.includes(v);
                                      return <button key={v} type="button" aria-pressed={a} onClick={() => setM(y => ({ ...y, also: { ...y.also, [k]: a ? mine.filter(z => z !== v) : [...mine, v] } }))} style={chip(a)}>{TYPE_L[v]}</button>;
                                    })}
                                  </div>
                                )}
                              </div>
                              <button type="button" role="switch" aria-checked={on} aria-label={`Mark: ${c.text}`} onClick={() => setM(y => ({ ...y, marks: { ...y.marks, [k]: !on } }))}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 0, padding: '4px 0', cursor: 'pointer', flex: 'none', fontFamily: 'inherit' }}>
                                <span style={{ fontSize: 13, color: T.text }}>Mark this</span><span style={track(on)}><span style={knob(on)} /></span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                  <div style={footRow}>
                    <button type="button" onClick={() => setStep(2)} style={secondaryBtn}>Back</button>
                    <button type="button" onClick={() => setStep(4)} style={primary}>Next: the brief</button>
                  </div>
                </>
              )}

              {step === 4 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
                  <div style={{ flex: '999 1 640px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={card}>
                      <div style={h2}>The brief</div>
                      <div style={body}>Who is asking and what they need. Learners read this first.</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                        <div style={field}><label style={label} htmlFor="mk-from">From</label><input id="mk-from" type="text" value={managerName} readOnly style={{ ...input, color: T.text }} /></div>
                        <div style={field}><label style={label} htmlFor="mk-role">Role</label><input id="mk-role" type="text" value={managerTitle} readOnly style={{ ...input, color: T.text }} /></div>
                      </div>
                      <div style={hint}>The manager you set for this experience sends the brief.</div>
                      <div style={field}><label style={label} htmlFor="mk-msg">Message</label><textarea id="mk-msg" rows={4} value={msg} onChange={e => setMsg(e.target.value)} style={area} /></div>
                      <div style={field}><label style={label} htmlFor="mk-done">You are done when</label><textarea id="mk-done" rows={2} value={m.done} onChange={e => setM(y => ({ ...y, done: e.target.value }))} style={area} /></div>
                    </div>
                    <div style={card}>
                      <div style={h2}>The headline</div>
                      <div style={body}>How learners say the point of their chart.</div>
                      <div style={segWrap}>{([['pick', 'Pick from options'], ['write', 'Write their own'], ['off', 'No headline']] as const).map(([v, l]) => <button key={v} type="button" onClick={() => setM(y => ({ ...y, headline: v }))} style={seg(m.headline === v)}>{l}</button>)}</div>
                      {m.headline === 'pick' && (
                        <div style={sub}>
                          {m.heads.map((text, i) => {
                            const on = m.right === i;
                            return (
                              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                <button type="button" role="radio" aria-checked={on} aria-label="Right answer" onClick={() => setM(y => ({ ...y, right: i }))}
                                  style={{ width: 22, height: 22, borderRadius: '50%', border: `2px solid ${on ? '#3E93FF' : T.faint}`, background: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flex: 'none' }}>
                                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: on ? '#3E93FF' : 'transparent' }} />
                                </button>
                                <input type="text" value={text} onChange={e => setM(y => ({ ...y, heads: y.heads.map((h, j) => (j === i ? e.target.value : h)) }))} aria-label="Headline option" style={inputFlex} />
                                {on && <span style={{ fontSize: 12, fontWeight: 700, color: T.green, whiteSpace: 'nowrap' }}>Right answer</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {m.headline === 'write' && (
                        <div style={sub}>
                          <label style={label} htmlFor="mk-point">What a good headline says</label>
                          <input id="mk-point" type="text" value={m.point} onChange={e => setM(y => ({ ...y, point: e.target.value }))} style={inputFlex} />
                          <div style={hint}>The AI review checks the learner&apos;s headline against this point.</div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ flex: '1 1 300px', maxWidth: 360, minWidth: 280, boxSizing: 'border-box', background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ fontFamily: HEAD_FONT, fontSize: 17, fontWeight: 900, color: T.head }}>Marking</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={label}>Learners are marked on</div>
                      {markedList.map((t, i) => (
                        <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3E93FF', marginTop: 7, flex: 'none' }} /><span style={{ fontSize: 13.5, lineHeight: '20px', color: T.text }}>{t}</span></div>
                      ))}
                      <div style={hint}>Each check counts the same. Learners see a short note each time they meet a check.</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: `1px solid ${T.line}` }}>
                      <label style={label} htmlFor="mk-pm">Pass mark</label>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input id="mk-pm" type="text" inputMode="numeric" value={passMark} onChange={e => setPassMark(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} style={{ ...input, width: 96 }} />
                        <span style={{ fontSize: 14, color: T.text }}>%</span>
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <button type="button" onClick={() => setStep(3)} style={secondaryBtn}>Back</button>
                      <button type="button" onClick={done} style={primaryFlex}>Save task</button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
  return mounted ? createPortal(view, document.body) : null;
}
