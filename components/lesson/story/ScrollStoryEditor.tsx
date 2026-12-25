'use client';

// The Scroll story while the instructor edits it: a plain form, with a learner view that plays the
// story in place and can start at any topic.

import './story.css';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CaretDown, CaretRight, Eye, EyeSlash, ImageSquare, PencilSimple, Play, Plus, Shapes, Trash } from '@phosphor-icons/react';
import { ImageLibrary } from '@/components/ImageLibrary';
import { ChartScope, Seg, Switch } from '@/components/charts/parts';
import { Field, Group, Swatches } from '@/components/charts/editor-parts';
import { LessonChartEditor } from '@/components/charts/LessonChartEditor';
import { LessonEditor } from '@/components/lesson/LessonEditorLazy';
import { LessonIcon } from '@/components/lesson/LessonIcon';
import { LessonIconPanel } from '@/components/lesson/LessonIconPicker';
import { StyleMenu } from '@/components/lesson/nodes/StyleControls';
import { STAR, ScrollStoryPlayer } from '@/components/lesson/story/ScrollStoryPlayer';
import { StoryPicture } from '@/components/lesson/story/StoryPicture';
import { MAX_STORY_NOTES, MAX_TOPICS, STORY_LIMITS as L, inkOn, isLive, newTask, newTopic, switchTask, withChart, type ScrollStoryData, type StoryNote, type StorySide, type StoryTask, type StoryTopic } from '@/lib/scroll-story';
import type { CourseQuestion } from '@/lib/course-schema';

// The course editor's own chart question forms, loaded when an instructor opens one.
const ChartFixEditor = dynamic(() => import('@/components/create/ChartQuestionEditor').then(m => m.ChartFixEditor), { ssr: false });
const ChartFindEditor = dynamic(() => import('@/components/create/ChartQuestionEditor').then(m => m.ChartFindEditor), { ssr: false });

/** A chart task: what learners do, the chart, and what they read once it is right. */
function TaskForm({ task, save }: { task: StoryTask; save: (f: (task: StoryTask) => StoryTask) => void }) {
  const Form = task.type === 'chart_find' ? ChartFindEditor : ChartFixEditor;
  const text = (e: { target: { value: string } }) => e.target.value.replace(/\n/g, ' ').slice(0, L.task);
  return (
    <div style={{ marginTop: 12 }}>
      <Seg label="What learners do" at={task.type === 'chart_find' ? 'chart_find' : 'chart_fix'} set={type => { if (type !== task.type) save(x => switchTask(x, type)); }} items={[['chart_fix', 'Fix the chart'], ['chart_find', 'Find the answer']]} />
      <label className="lse-f" style={{ marginTop: 12 }}>What should learners do?<textarea rows={2} value={task.question} onChange={e => { const question = text(e); save(x => ({ ...x, question })); }} /></label>
      <Form key={task.type} q={task as CourseQuestion} onUpdate={patch => save(x => ({ ...x, ...patch } as StoryTask))} />
      <label className="lse-f" style={{ marginTop: 12 }}>What they read when it is right<textarea rows={2} value={task.explanation ?? ''} onChange={e => { const explanation = text(e); save(x => ({ ...x, explanation })); }} /></label>
    </div>
  );
}

type Example = { name: string; about: string; story: ScrollStoryData };

/** A new story: what to start from. */
function StartFrom({ choose, dark, deleteButton }: { choose: (s: ScrollStoryData) => void; dark: boolean; deleteButton: React.ReactNode }) {
  const [examples, setExamples] = useState<Example[] | 'failed' | null>(null);
  useEffect(() => {
    let on = true;
    import('@/lib/scroll-story-examples').then(m => on && setExamples(m.STORY_EXAMPLES), () => on && setExamples('failed'));
    return () => { on = false; };
  }, []);
  return (
    <ChartScope dark={dark}>
      <div className="cx-ed lse">
        <div className="cx-ed-b"><b>Scroll story: choose what to start from</b><span className="cx-end">{deleteButton}</span></div>
        {examples === 'failed' ? <p role="alert">The examples could not be loaded. Check your connection, then delete this block and add it again.</p> : !examples ? <p role="status">Loading the examples...</p> : (
          <div className="lse-s">
            {examples.map(x => <button key={x.name} type="button" onClick={() => choose(x.story)}><b>{x.name}</b><span>{x.about}</span></button>)}
          </div>
        )}
      </div>
    </ChartScope>
  );
}

/** The button that shows an icon on its color, and the menu to change both. */
function IconAndColor({ of, label, icon, color, set, dark, star = false }: {
  of: string; label: string; icon: string; color: string; set: (patch: { icon?: string; color?: string }) => void; dark: boolean; star?: boolean;
}) {
  return (
    <StyleMenu width={340} triggerClassName="lse-ic" triggerTitle={`Icon and color of ${of}`} trigger={icon ? <LessonIcon name={icon} size={22} /> : star ? <svg viewBox="0 0 100 100" width={24} aria-hidden="true"><path d={STAR} stroke="currentColor" strokeWidth="11" /></svg> : <Shapes size={20} aria-hidden="true" />}>
      {() => (
        <>
          <div className={dark ? 'cx cx-dark' : 'cx'} style={{ padding: '4px 4px 12px' }}>
            <Swatches label={label} at={color} set={c => set({ color: c })} />
          </div>
          <LessonIconPanel value={icon} onChange={v => set({ icon: v })} noneLabel={star ? 'Star' : undefined} />
        </>
      )}
    </StyleMenu>
  );
}

export function ScrollStoryEditor({ d, ...rest }: { d: ScrollStoryData | null; save: (next: ScrollStoryData) => void; dark: boolean; deleteButton: React.ReactNode }) {
  const [chosen, setChosen] = useState(false);
  return d ? <StoryForm d={d} justChosen={chosen} {...rest} /> : <StartFrom choose={s => { setChosen(true); rest.save(s); }} dark={rest.dark} deleteButton={rest.deleteButton} />;
}

function StoryForm({ d, justChosen, save, dark, deleteButton }: {
  d: ScrollStoryData; justChosen: boolean; save: (next: ScrollStoryData) => void; dark: boolean; deleteButton: React.ReactNode;
}) {
  const [open, setOpen] = useState(-1);
  // The learner view: closed, from the start, or from one topic.
  const [view, setView] = useState<{ from?: number } | null>(null);
  // The picture being chosen: a topic's, or one side of the comparison.
  const [picking, setPicking] = useState<{ topic?: number; side?: number } | null>(null);

  const [deleted, setDeleted] = useState<{ topic: StoryTopic; i: number } | null>(null);
  const form = useRef<HTMLDivElement>(null), viewButton = useRef<HTMLButtonElement>(null);
  // Every change starts from the latest story, so an upload that finishes late keeps the edits made meanwhile.
  const latest = useRef(d), pickingNow = useRef(picking);
  useEffect(() => { latest.current = d; pickingNow.current = picking; }, [d, picking]);
  const change = (f: (d: ScrollStoryData) => Partial<ScrollStoryData>) => { latest.current = { ...latest.current, ...f(latest.current) }; save(latest.current); };
  // Where the keyboard goes after a topic moves or is deleted: the first of these in that row that can be used.
  const focusNext = useRef<{ row: number; find: string[] } | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    const { row, find } = focusNext.current, el = form.current?.querySelectorAll('.lse-t')[row];
    focusNext.current = null;
    find.map(s => el?.querySelector<HTMLElement>(s)).find(Boolean)?.focus();
  }, [d]);

  const topics = (f: (topics: StoryTopic[]) => StoryTopic[]) => change(x => ({ topics: f(x.topics) }));
  const editTopic = (i: number, f: (t: StoryTopic) => StoryTopic) => topics(all => all.map((t, k) => (k === i ? f(t) : t)));
  const setTopic = (i: number, patch: Partial<StoryTopic>) => editTopic(i, t => ({ ...t, ...patch }));
  const move = (i: number, by: number) => {
    topics(all => { const next = [...all]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; });
    focusNext.current = { row: i + by, find: [`[title="Move ${by < 0 ? 'up' : 'down'}"]:enabled`, 'input'] };
    setDeleted(null);
    setOpen(open === i ? i + by : open === i + by ? i : open);
  };
  const remove = (i: number) => {
    setDeleted({ topic: d.topics[i], i });
    topics(all => all.filter((_, k) => k !== i));
    focusNext.current = { row: Math.min(i, d.topics.length - 2), find: ['input'] };
    setOpen(open === i ? -1 : open > i ? open - 1 : open);
  };
  const undo = () => {
    if (!deleted) return;
    topics(all => [...all.slice(0, deleted.i), deleted.topic, ...all.slice(deleted.i)].slice(0, MAX_TOPICS));
    focusNext.current = { row: deleted.i, find: ['input'] };
    setDeleted(null);
    setOpen(-1);
  };
  const setSide = (i: number, patch: Partial<StorySide>) => change(x => ({ compare: { ...x.compare, sides: x.compare.sides.map((s, k) => (k === i ? { ...s, ...patch } : s)) as [StorySide, StorySide] } }));
  const shown = d.topics.filter(t => !t.hidden).length;

  return (
    <ChartScope dark={dark}>
      <div className="cx-ed lse" ref={form}>
        <div className="cx-ed-b">
          <b>Scroll story</b>
          <button ref={viewButton} type="button" className="cx-ib cx-tx" aria-pressed={!!view} onClick={() => setView(view ? null : {})}>
            {view ? <PencilSimple size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />} {view ? 'Back to editing' : 'Learner view'}
          </button>
          <span className="cx-end">{deleteButton}</span>
        </div>

        {view ? <div className="lse-view" tabIndex={0} aria-label="Learner view"><ScrollStoryPlayer d={d} dark={dark} startAt={view.from} /></div> : (
          <>
            <div className="lse-f">Opening title
              <div className="lse-h">
                <span style={{ '--lse-c': d.color, '--lse-on': inkOn(d.color) } as React.CSSProperties}>
                  <IconAndColor of="the opening screen" label="Background color" icon={d.icon} color={d.color} set={p => change(() => p)} dark={dark} star />
                </span>
                <input aria-label="Opening title" value={d.title} placeholder="Look inside the total" autoFocus={justChosen} onChange={e => change(() => ({ title: e.target.value.slice(0, L.title) }))} />
              </div>
            </div>
            <label className="lse-f">Heading above the topics<input value={d.heading} placeholder="Four ways to look at the same sales" onChange={e => change(() => ({ heading: e.target.value.slice(0, L.heading) }))} /></label>

            <Group title="Topics">
              {d.topics.map((t, i) => {
                const items = t.chart.table.rows.map(r => r.label).filter(Boolean), more = open === i;
                const setNotes = (notes: StoryNote[]) => setTopic(i, { notes });
                const setNote = (j: number, patch: Partial<StoryNote>) => setNotes(t.notes.map((n, k) => (k === j ? { ...n, ...patch } : n)));
                return (
                  <div key={i} className="lse-t" data-off={t.hidden}>
                    <div className="lse-h">
                      <span style={{ '--lse-c': t.color, '--lse-on': inkOn(t.color) } as React.CSSProperties}>
                        <IconAndColor of={`topic ${i + 1}`} label="Topic color" icon={t.icon} color={t.color} set={p => setTopic(i, p)} dark={dark} />
                      </span>
                      <input aria-label={`Name of topic ${i + 1}`} value={t.name} placeholder={`Topic ${i + 1}`} onChange={e => setTopic(i, { name: e.target.value.slice(0, L.name) })} />
                      <button type="button" className="cx-ib cx-tx" aria-expanded={more} onClick={() => setOpen(more ? -1 : i)}>{more ? <CaretDown size={15} weight="bold" aria-hidden="true" /> : <CaretRight size={15} weight="bold" aria-hidden="true" />} {more ? 'Close' : 'Edit'}</button>
                      <button type="button" className="cx-ib" title="Play from here" aria-label={`Play from topic ${i + 1}`} disabled={t.hidden} onClick={() => { setView({ from: i }); viewButton.current?.focus(); }}><Play size={16} /></button>
                      <button type="button" className="cx-ib" title={t.hidden ? 'Show to learners' : 'Hide from learners'} aria-label={`${t.hidden ? 'Show' : 'Hide'} topic ${i + 1}`} disabled={!t.hidden && shown === 1} onClick={() => setTopic(i, { hidden: !t.hidden })}>{t.hidden ? <EyeSlash size={17} /> : <Eye size={17} />}</button>
                      <button type="button" className="cx-ib" title="Move up" aria-label={`Move topic ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                      <button type="button" className="cx-ib" title="Move down" aria-label={`Move topic ${i + 1} down`} disabled={i === d.topics.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                      <button type="button" className="cx-ib" title="Delete topic" aria-label={`Delete topic ${i + 1}`} disabled={d.topics.length === 1 || (!t.hidden && shown === 1)} onClick={() => remove(i)}><Trash size={16} /></button>
                    </div>
                    {more && (
                      <div className="lse-b">
                        <Seg label="What the topic shows" at={t.visual} set={visual => setTopic(i, { visual, ...(visual === 'task' && !t.task ? { task: newTask('chart_fix') } : {}) })} items={[['chart', 'Chart'], ['image', 'Picture'], ['elements', 'Lesson elements'], ['task', 'Chart task']]} />
                        {!isLive(t) && <Group title="Notes, shown one at a time">
                          {t.notes.map((n, j) => (
                            <div key={j} className="lse-n">
                              <textarea rows={2} aria-label={`Note ${j + 1}`} value={n.text} placeholder="What should learners notice?" onChange={e => setNote(j, { text: e.target.value.replace(/\n/g, ' ').slice(0, L.note) })} />
                              {t.notes.length > 1 && <button type="button" className="cx-ib" aria-label={`Delete note ${j + 1}`} title="Delete note" onClick={() => setNotes(t.notes.filter((_, k) => k !== j))}><Trash size={16} /></button>}
                              {t.visual === 'chart' && (
                                <Field label="Highlight on the chart"><select value={items.includes(n.on) ? n.on : ''} onChange={e => setNote(j, { on: e.target.value })}><option value="">Nothing</option>{items.map((l, k) => <option key={k}>{l}</option>)}</select></Field>
                              )}
                            </div>
                          ))}
                          {t.notes.length < MAX_STORY_NOTES && <button type="button" className="cx-ln" onClick={() => setNotes([...t.notes, { text: '', on: '' }])}><Plus size={14} weight="bold" /> Add a note</button>}
                        </Group>}
                        {t.visual === 'elements' && <div style={{ marginTop: 12 }}><LessonEditor key={i} inStory doc={t.doc ?? undefined} placeholder="Write, or add an interactive element..." onChange={({ doc }) => setTopic(i, { doc })} isDark={dark} accentColor={t.color} /></div>}
                        {t.visual === 'task' && t.task && <TaskForm key={i} task={t.task} save={f => editTopic(i, x => ({ ...x, task: f(x.task!) }))} />}
                        {isLive(t) ? null : t.visual === 'chart'
                          ? <ChartScope dark={dark}><LessonChartEditor key={i} inStory d={t.chart} save={chart => editTopic(i, x => withChart(x, chart))} dark={dark} accent={t.color} /></ChartScope>
                          : (
                            <div className="lse-p" style={{ marginTop: 12 }}>
                              {t.image && <img src={t.image} alt="" />}
                              <button type="button" className="cx-ln" onClick={() => setPicking({ topic: i })}><ImageSquare size={17} aria-hidden="true" /> {t.image ? 'Change the picture' : 'Choose a picture'}</button>
                              {t.image
                                ? <label className="lse-f">What the picture shows, for learners who cannot see it<input value={t.alt} onChange={e => setTopic(i, { alt: e.target.value.slice(0, L.alt) })} /></label>
                                : <p className="cx-eg-s">Learners see an empty card until you choose a picture.</p>}
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
              {deleted && <p className="lse-u" role="status">Topic deleted. <button type="button" className="cx-ln" onClick={undo}>Undo</button></p>}
              {d.topics.length < MAX_TOPICS && <button type="button" className="cx-ln" onClick={() => { topics(all => [...all, newTopic(all.length)]); setOpen(d.topics.length); setDeleted(null); }}><Plus size={14} weight="bold" /> Add a topic</button>}
              {d.topics.length === MAX_TOPICS && <p className="cx-eg-s">A story can have up to {MAX_TOPICS} topics.</p>}
            </Group>

            <Group title="Ending">
              <Switch label="Compare two versions" hint="Ends the story with two pictures, then a card about each one." on={d.compare.on} set={on => change(x => ({ compare: { ...x.compare, on } }))} />
              {d.compare.on && (
                <div className="lse-2">
                  {d.compare.sides.map((s, i) => (
                    <div key={i}>
                      <div className="lse-p"><StoryPicture url={s.image} side={i} /></div>
                      <button type="button" className="cx-ln" onClick={() => setPicking({ side: i })}><ImageSquare size={17} aria-hidden="true" /> Change the picture</button>
                      {s.image && <button type="button" className="cx-ln" onClick={() => setSide(i, { image: '' })}>Use the drawing</button>}
                      <label className="lse-f">Name<input value={s.name} onChange={e => setSide(i, { name: e.target.value.slice(0, L.side) })} /></label>
                      <label className="lse-f">Heading on the card<input value={s.title} onChange={e => setSide(i, { title: e.target.value.slice(0, L.cardTitle) })} /></label>
                      <label className="lse-f">Text on the card<textarea rows={3} value={s.text} onChange={e => setSide(i, { text: e.target.value.replace(/\n/g, ' ').slice(0, L.cardText) })} /></label>
                    </div>
                  ))}
                </div>
              )}
            </Group>
          </>
        )}
      </div>
      {picking && (
        <ImageLibrary
          uploadFolder="lesson-images"
          onSelect={url => { if (pickingNow.current !== picking) return; if (picking.topic !== undefined) setTopic(picking.topic, { image: url }); else setSide(picking.side!, { image: url }); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
    </ChartScope>
  );
}
