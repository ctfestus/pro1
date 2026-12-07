'use client';

// Course editor panel for a compare question: choose what the cards show (code, Excel sheet,
// Claude, chart, image or text), fill in 2-4 cards and mark the right one. Each card is edited with the
// same tools used elsewhere: the code editor, the Excel sheet lesson block, the image library.
// SQL cards run on the question's tables as you type, so you see what learners will see.
// The learner view is components/CompareQuestion.tsx; rules and colours are in lib/compare.ts.

import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { Code, MicrosoftExcelLogo, ImageSquare, TextAlignLeft, ChartBar, Plus, Trash } from '@phosphor-icons/react';
import type { CompareCard, CompareKind, CourseQuestion } from '@/lib/course-schema';
import { CLAUDE_CLAY, COMPARE_KINDS, COMPARE_KIND_LABEL, MAX_COMPARE_CARDS, compareBar, compareCardName, newCompareCard } from '@/lib/compare';
import { normalizeSheets, type ExcelSheetData } from '@/lib/excel-sheet';
import { useCompareSql } from '@/lib/use-compare-sql';
import { useC } from '@/lib/theme';
import { useTheme } from '@/components/ThemeProvider';
import { MenuSelect } from '@/components/MenuSelect';
import { ImageLibrary } from '@/components/ImageLibrary';
import { lessonExtensions } from '@/components/lesson/extensions';
import { LessonContentStyles } from '@/components/lesson/LessonContentStyles';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';
import { ClaudeLogo, COMPARE_SHEET_CSS, CompareBar, CompareResultTable } from '@/components/CompareQuestion';
import { ChartCardEditor, ChartDataEditor } from '@/components/create/CompareChartEditor';

const BLUE = '#3E93FF';
const inputCls = 'w-full rounded-lg px-4 py-3 text-sm outline-none transition-colors placeholder:text-zinc-400';
const labelCls = 'block text-xs font-semibold mb-2';

const HELP: Record<CompareKind, string> = {
  code: 'Each card is a query or script. SQL runs on the tables below, and each card shows its result.',
  excel: 'Each card is a small workbook. Paste from Excel, set the formulas learners read, and add orange frames to point at cells.',
  claude: 'Each card is a prompt and the reply Claude gave. Paste both from Claude.',
  chart: 'Each card is a chart drawn from your data. Set its type and style; learners pick the one that does the job.',
  image: 'Each card is a screenshot or design, from any tool: Power BI, Tableau, Canva, a website.',
  text: 'Each card is a piece of writing: an email, a summary, a report paragraph.',
};

/** Each tool's colour on its button icon; image and text have none of their own. */
const TOOL_INK: Partial<Record<CompareKind, string>> = { excel: '#217346', claude: CLAUDE_CLAY };

const LANGUAGES = [{ value: 'sql', label: 'SQL' }, { value: 'python', label: 'Python' }] as const;

function KindIcon({ kind, color }: { kind: CompareKind; color: string }) {
  const p = { className: 'h-4 w-4', weight: 'bold' as const, style: { color } };
  if (kind === 'claude') return <ClaudeLogo size={16} color={color} />;
  if (kind === 'excel') return <MicrosoftExcelLogo {...p} />;
  if (kind === 'image') return <ImageSquare {...p} />;
  if (kind === 'text') return <TextAlignLeft {...p} />;
  if (kind === 'chart') return <ChartBar {...p} />;
  return <Code {...p} />;
}

/** The Excel sheet lesson block, editable, holding one card's workbook. */
function SheetEditor({ sheets, onChange, dark }: { sheets: ExcelSheetData[]; onChange: (sheets: ExcelSheetData[]) => void; dark: boolean }) {
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; });
  const editor = useEditor({
    editable: true,
    immediatelyRender: false,
    extensions: lessonExtensions,
    content: { type: 'doc', content: [{ type: 'excelSheet', attrs: { title: 'Workbook', sheets } }] },
    onUpdate: ({ editor: ed }) => {
      let found: unknown;
      ed.state.doc.descendants(node => {
        if (found === undefined && node.type.name === 'excelSheet') found = node.attrs.sheets;
        return found === undefined;
      });
      if (found !== undefined) onChangeRef.current(normalizeSheets(found));
    },
  });
  if (!editor) return null;
  return (
    <div className={`lesson-content compare-xl ${dark ? 'dark' : ''}`}>
      <LessonContentStyles />
      <style>{COMPARE_SHEET_CSS}</style>
      <EditorContent editor={editor} />
    </div>
  );
}

interface CompareEditorProps {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
  /** The SQL tables field shared with SQL exercises, shown for SQL code cards. */
  tablesField: React.ReactNode;
  /** The tables SQL cards run on, when not just the question's own (certification shared data). */
  tables?: CourseQuestion['sqlTables'];
}

export function CompareEditor({ q, onUpdate, tablesField, tables }: CompareEditorProps) {
  const C = useC();
  const { theme } = useTheme();
  const dark = theme === 'dark';
  const [imageFor, setImageFor] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const kind: CompareKind = q.compareKind ?? 'code';
  const cards = q.compareCards ?? [];
  const isSql = kind === 'code' && (q.codeLanguage || 'sql') === 'sql';
  const sql = useCompareSql(tables ?? q.sqlTables, cards.map(c => c.code ?? ''), isSql, 600);
  const inputStyle = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  const labelStyle = { color: C.faint };

  const setCard = (id: string, patch: Partial<CompareCard>) =>
    onUpdate({ compareCards: cards.map(c => (c.id === id ? { ...c, ...patch } : c)) });

  // Switching keeps every card and what it holds, so switching back loses nothing.
  const setKind = (next: CompareKind) => onUpdate({
    compareKind: next,
    compareCards: next === 'excel'
      ? cards.map(c => (c.sheets?.length ? c : { ...c, sheets: newCompareCard('excel').sheets }))
      : next === 'chart'
        ? cards.map(c => (c.chart ? c : { ...c, chart: newCompareCard('chart').chart }))
        : cards,
    ...(next === 'chart' && !q.compareChartData?.length
      ? { compareChartData: [{ label: '', value: 0 }, { label: '', value: 0 }, { label: '', value: 0 }] } : {}),
  });

  // A new chart card gets its own copy of the data when cards have their own.
  const addCard = () => {
    const card = newCompareCard(kind);
    if (card.chart && q.compareChartOwnData) card.chart.data = (q.compareChartData ?? []).map(r => ({ ...r }));
    onUpdate({ compareCards: [...cards, card] });
  };

  const removeCard = (card: CompareCard) => {
    const rest = cards.filter(c => c.id !== card.id);
    onUpdate({ compareCards: rest, ...(q.correctAnswer === card.id ? { correctAnswer: '' } : {}) });
  };

  return (
    <div className="space-y-5">
      <div>
        <label className={labelCls} style={labelStyle} htmlFor={`cmp-intro-${q.id}`}>Instructions for learners <span style={{ color: C.faint, fontWeight: 500 }}>(optional)</span></label>
        <input id={`cmp-intro-${q.id}`} type="text" value={q.compareIntro ?? ''} onChange={e => onUpdate({ compareIntro: e.target.value })}
          className={inputCls} style={inputStyle} placeholder="Compare the results, then pick one." />
      </div>

      <div>
        <span className={labelCls} style={labelStyle}>Cards show</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Cards show">
          {COMPARE_KINDS.map(k => {
            const on = k === kind;
            return (
              <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={on}
                className="inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold transition-colors"
                style={{ background: on ? BLUE : C.pill, color: on ? '#ffffff' : C.text }}>
                <KindIcon kind={k} color={on ? '#ffffff' : (TOOL_INK[k] ?? C.muted)} />
                {COMPARE_KIND_LABEL[k]}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs" style={{ color: C.faint }}>{HELP[kind]}</p>
      </div>

      {kind === 'code' && (
        <div className="space-y-4">
          <div className="max-w-[220px]">
            <span className={labelCls} style={labelStyle}>Language</span>
            <MenuSelect label="Code language" field C={{ ...C, cta: BLUE }} value={(q.codeLanguage || 'sql') as 'sql' | 'python'}
              onChange={v => onUpdate({ codeLanguage: v })} options={LANGUAGES} />
          </div>
          {isSql && tablesField}
        </div>
      )}

      {kind === 'chart' && <ChartDataEditor q={q} onUpdate={onUpdate} hover={hover} onHover={setHover} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {cards.map((card, i) => {
          const right = q.correctAnswer === card.id;
          const bar = compareBar(kind, dark);
          return (
            <div key={card.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl" style={{ background: C.page }}>
              <CompareBar kind={kind} dark={dark} name={compareCardName(kind, i, q.codeLanguage)}>
                <button type="button" onClick={() => onUpdate({ correctAnswer: card.id })} aria-pressed={right}
                  className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-[12px] font-semibold"
                  style={{ background: dark ? '#1E1F26' : '#ffffff', color: right ? (dark ? '#34d399' : '#047857') : (dark ? '#A8B5C2' : '#555555') }}>
                  <span className="flex h-4 w-4 items-center justify-center rounded-full" style={{ border: '2px solid currentColor' }}>
                    {right && <span className="h-2 w-2 rounded-full" style={{ background: 'currentColor' }} />}
                  </span>
                  Correct answer
                </button>
                {cards.length > 2 && (
                  <button type="button" onClick={() => removeCard(card)} aria-label={`Remove ${compareCardName(kind, i, q.codeLanguage)}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:opacity-70" style={{ color: bar.ink }}>
                    <Trash className="h-4 w-4" />
                  </button>
                )}
              </CompareBar>

              <div className="flex flex-1 flex-col gap-3 p-3">
                {kind === 'code' && (
                  <>
                    <div className="overflow-hidden rounded-lg text-[13px]" style={{ background: C.card, border: `1px solid ${C.inputBorder}` }}>
                      <CodeMirrorEditor value={card.code ?? ''} language={q.codeLanguage || 'sql'} dark={dark}
                        onChange={code => setCard(card.id, { code })} placeholder={isSql ? 'SELECT ...' : 'Write the code learners compare'} />
                    </div>
                    {isSql && (
                      <div className="overflow-hidden rounded-lg" style={{ background: C.card }}>
                        <CompareResultTable out={sql.results[i] ?? (sql.loadError ? { error: sql.loadError } : undefined)} loading={sql.loading} dark={dark} />
                      </div>
                    )}
                  </>
                )}

                {kind === 'excel' && (
                  <div className="overflow-hidden rounded-lg" style={{ background: C.card }}>
                    <SheetEditor sheets={card.sheets ?? []} dark={dark} onChange={sheets => setCard(card.id, { sheets })} />
                  </div>
                )}

                {kind === 'claude' && (
                  <>
                    <div>
                      <label className={labelCls} style={labelStyle} htmlFor={`cmp-p-${card.id}`}>Prompt</label>
                      <textarea id={`cmp-p-${card.id}`} rows={3} value={card.prompt ?? ''} onChange={e => setCard(card.id, { prompt: e.target.value })}
                        className={`${inputCls} resize-y`} style={{ ...inputStyle, background: C.card }} placeholder="The prompt sent to Claude" />
                    </div>
                    <div>
                      <label className={labelCls} style={labelStyle} htmlFor={`cmp-r-${card.id}`}>Reply</label>
                      <textarea id={`cmp-r-${card.id}`} rows={6} value={card.reply ?? ''} onChange={e => setCard(card.id, { reply: e.target.value })}
                        className={`${inputCls} resize-y`} style={{ ...inputStyle, background: C.card }} placeholder="Claude's reply" />
                    </div>
                  </>
                )}

                {kind === 'chart' && (
                  <ChartCardEditor q={q} card={card} dark={dark} hover={hover} onHover={setHover} onChange={chart => setCard(card.id, { chart })} />
                )}

                {kind === 'image' && (
                  <>
                    {card.imageUrl ? (
                      <div className="space-y-2">
                        <img src={card.imageUrl} alt={card.imageAlt || ''} className="block h-auto w-full rounded-lg" />
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setImageFor(card.id)} className="rounded-lg px-3 py-2 text-xs font-semibold" style={{ background: C.pill, color: C.text }}>Change</button>
                          <button type="button" onClick={() => setCard(card.id, { imageUrl: '' })}
                            className="rounded-lg px-3 py-2 text-xs font-semibold" style={{ background: C.pill, color: C.text }}>Remove</button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setImageFor(card.id)}
                        className="flex h-44 flex-col items-center justify-center gap-2 rounded-lg text-[13px] font-semibold"
                        style={{ border: `2px dashed ${dark ? 'rgba(255,255,255,0.14)' : '#c4cad3'}`, background: C.card, color: C.muted }}>
                        <ImageSquare className="h-7 w-7" />
                        Choose a screenshot or design
                        <span className="text-[12px] font-medium" style={{ color: C.faint }}>Library, Pexels or upload</span>
                      </button>
                    )}
                    <div>
                      <label className={labelCls} style={labelStyle} htmlFor={`cmp-alt-${card.id}`}>Alt text</label>
                      <input id={`cmp-alt-${card.id}`} type="text" value={card.imageAlt ?? ''} onChange={e => setCard(card.id, { imageAlt: e.target.value })}
                        className={inputCls} style={{ ...inputStyle, background: C.card }} placeholder="Describe the image for screen readers" />
                    </div>
                  </>
                )}

                {kind === 'text' && (
                  <textarea rows={7} aria-label={`${compareCardName(kind, i)} text`} value={card.text ?? ''} onChange={e => setCard(card.id, { text: e.target.value })}
                    className={`${inputCls} resize-y`} style={{ ...inputStyle, background: C.card }} placeholder="The writing learners compare" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {cards.length < MAX_COMPARE_CARDS && (
        <button type="button" onClick={addCard}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg text-[13px] font-semibold"
          style={{ border: `2px dashed ${dark ? 'rgba(255,255,255,0.14)' : '#c4cad3'}`, color: C.muted }}>
          <Plus className="h-4 w-4" weight="bold" /> Add card, up to four
        </button>
      )}

      {imageFor && (
        <ImageLibrary uploadFolder="course-options" initialFolder="course-options"
          onSelect={url => {
            setCard(imageFor, { imageUrl: url });
            setImageFor(null);
          }}
          onClose={() => setImageFor(null)} />
      )}
    </div>
  );
}
