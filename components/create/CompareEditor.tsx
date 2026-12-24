'use client';

// Course editor panel for a compare question: choose what the cards show (code, Excel sheet,
// Claude, chart, image or text), fill in 2-4 cards and mark the right one. Each card is edited with the
// same tools used elsewhere: the code editor, the Excel sheet lesson block, the image library.
// SQL cards run on the question's tables as you type, so you see what learners will see.
// The learner view is components/CompareQuestion.tsx; rules and colours are in lib/compare.ts.

import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import { ImageSquare } from '@phosphor-icons/react';
import type { CompareCard, CompareKind, CourseQuestion } from '@/lib/course-schema';
import { COMPARE_KINDS, compareCardName, newCompareCard } from '@/lib/compare';
import { normalizeSheets, type ExcelSheetData } from '@/lib/excel-sheet';
import { useCompareSql } from '@/lib/use-compare-sql';
import { useTheme } from '@/components/ThemeProvider';
import { ImageLibrary } from '@/components/ImageLibrary';
import { lessonExtensions } from '@/components/lesson/extensions';
import { LessonContentStyles } from '@/components/lesson/LessonContentStyles';
import { ExcelCompact } from '@/components/lesson/nodes/ExcelSheet';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';
import { CompareResultTable } from '@/components/CompareQuestion';
import { ClaudeLogo } from '@/components/CompareParts';
import { ChartCompareEditor } from '@/components/create/ChartQuestionEditor';
import { CompareTables } from '@/components/create/CompareTables';
import { AddCard, CardsHead, EditCard, KindTile } from '@/components/create/compare-parts';

const HELP: Record<CompareKind, string> = {
  code: 'Each card is a query or script. SQL runs on your tables, and each card shows its result.',
  excel: 'Each card is a small workbook. Paste from Excel, then set the formulas learners read.',
  claude: 'Each card is a prompt and the reply Claude gave. Paste both from Claude.',
  chart: 'Each card is a chart drawn from your data. Set its type and style.',
  image: 'Each card is a screenshot or design from any tool: Power BI, Tableau, Canva or a website.',
  text: 'Each card is a piece of writing: an email, a summary or a report paragraph.',
};

const LANGUAGES = [['sql', 'SQL'], ['python', 'Python']] as const;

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
      <ExcelCompact.Provider value><EditorContent editor={editor} /></ExcelCompact.Provider>
    </div>
  );
}

interface CompareEditorProps {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
  /** Shown above the tables of SQL cards: the certification's shared data switch. */
  sharedField?: React.ReactNode;
  /** The tables SQL cards run on, when not just the question's own (certification shared data). */
  tables?: CourseQuestion['sqlTables'];
  /** Deletes a removed table's uploaded file. */
  onRemoveFile?: (url?: string) => void;
}

export function CompareEditor({ q, onUpdate, sharedField, tables, onRemoveFile }: CompareEditorProps) {
  const dark = useTheme().theme === 'dark';
  const [imageFor, setImageFor] = useState<string | null>(null);
  const kind: CompareKind = q.compareKind ?? 'code';
  const cards = q.compareCards ?? [];
  const language = q.codeLanguage || 'sql', isSql = kind === 'code' && language === 'sql';
  const sql = useCompareSql(tables ?? q.sqlTables, cards.map(c => c.code ?? ''), isSql, 600);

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

  const removeCard = (id: string) => {
    const rest = cards.filter(c => c.id !== id);
    onUpdate({ compareCards: rest, ...(q.correctAnswer === id ? { correctAnswer: '' } : {}) });
  };

  return (
    <div className={`cq cq-ed space-y-6 ${dark ? 'cq-dark' : ''}`}>
      <div>
        <label className="cq-lb" htmlFor={`cmp-intro-${q.id}`}>Instructions for learners <span>(optional)</span></label>
        <input id={`cmp-intro-${q.id}`} type="text" className="cq-in" value={q.compareIntro ?? ''} onChange={e => onUpdate({ compareIntro: e.target.value })} placeholder="Compare the results, then pick one." />
      </div>

      <div>
        <span className="cq-lb">Cards show</span>
        <div className="cq-kinds" role="group" aria-label="Cards show">
          {COMPARE_KINDS.map(k => <KindTile key={k} kind={k} on={k === kind} onPick={() => setKind(k)} />)}
        </div>
        <p className="mt-3 text-[13px]" style={{ color: 'var(--cq-muted)' }}>{HELP[kind]}</p>
      </div>

      {isSql && (
        <div className="space-y-4">
          {sharedField}
          <CompareTables tables={q.sqlTables ?? []} onChange={sqlTables => onUpdate({ sqlTables })} onRemoveFile={onRemoveFile} />
        </div>
      )}

      {kind === 'chart' ? <ChartCompareEditor q={q} onUpdate={onUpdate} onAdd={addCard} onRemove={removeCard} /> : (
        <div>
          <CardsHead need={!cards.some(c => c.id === q.correctAnswer) && 'Mark the correct answer.'}>
            {kind === 'code' && (
              <div className="cq-seg" role="group" aria-label="Code language">
                {LANGUAGES.map(([value, label]) => <button key={value} type="button" aria-pressed={language === value} onClick={() => onUpdate({ codeLanguage: value })}>{label}</button>)}
              </div>
            )}
          </CardsHead>
          <div className="cq-cards">
            {cards.map((card, i) => {
              const name = compareCardName(kind, i, q.codeLanguage), alt = `cmp-alt-${card.id}`;
              return (
                <EditCard key={card.id} kind={kind} dark={dark} name={name} right={q.correctAnswer === card.id} onMark={() => onUpdate({ correctAnswer: card.id })}
                  onRemove={cards.length > 2 ? () => removeCard(card.id) : undefined}>
                  {kind === 'code' && (
                    <>
                      <div className="cq-code" data-edit>
                        <CodeMirrorEditor value={card.code ?? ''} language={language} dark={dark}
                          onChange={code => setCard(card.id, { code })} placeholder={isSql ? 'SELECT ...' : 'Write the code learners compare'} />
                      </div>
                      {isSql && <CompareResultTable out={sql.results[i] ?? (sql.loadError ? { error: sql.loadError } : undefined)} />}
                    </>
                  )}

                  {kind === 'excel' && <SheetEditor sheets={card.sheets ?? []} dark={dark} onChange={sheets => setCard(card.id, { sheets })} />}

                  {kind === 'claude' && (
                    <div className="cq-chat">
                      <div className="cq-ask" data-edit>
                        <span className="cq-sm">Prompt</span>
                        <textarea rows={2} aria-label={`${name} prompt`} value={card.prompt ?? ''} onChange={e => setCard(card.id, { prompt: e.target.value })} placeholder="The prompt sent to Claude" />
                      </div>
                      <div className="cq-ans">
                        <span><ClaudeLogo /></span>
                        <div>
                          <span className="cq-sm">Claude</span>
                          <textarea rows={5} aria-label={`${name} reply`} value={card.reply ?? ''} onChange={e => setCard(card.id, { reply: e.target.value })} placeholder="Paste the reply from Claude" />
                        </div>
                      </div>
                    </div>
                  )}

                  {kind === 'image' && (
                    <>
                      {card.imageUrl ? (
                        <div className="cq-shot">
                          <img src={card.imageUrl} alt={card.imageAlt || ''} className="cq-img" />
                          <div>
                            <button type="button" className="cq-bt" onClick={() => setImageFor(card.id)}>Change</button>
                            <button type="button" className="cq-bt" onClick={() => setCard(card.id, { imageUrl: '' })}>Remove</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className="cq-empty" onClick={() => setImageFor(card.id)}>
                          <ImageSquare size={28} aria-hidden="true" />
                          Choose a screenshot or design
                          <small>Library, Pexels or upload</small>
                        </button>
                      )}
                      <div className="cq-alt">
                        <label htmlFor={alt}>Alt text</label>
                        <input id={alt} type="text" value={card.imageAlt ?? ''} onChange={e => setCard(card.id, { imageAlt: e.target.value })} placeholder="Describe the image for screen readers" />
                      </div>
                    </>
                  )}

                  {kind === 'text' && (
                    <textarea rows={7} className="cq-tx" aria-label={`${name} text`} value={card.text ?? ''} onChange={e => setCard(card.id, { text: e.target.value })} placeholder="The writing learners compare" />
                  )}
                </EditCard>
              );
            })}
            <AddCard count={cards.length} onAdd={addCard} />
          </div>
        </div>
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
