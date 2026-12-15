'use client';

// Course editor panel for a "Check the AI" exercise: the story, Claude's query, whether it is right,
// how the student proves it, the correct query, the hidden data that catches lucky fixes, and the
// replies. `answerCheckKey` is the private half and is saved apart from the course
// (lib/answer-check-keys). The student view is components/sql-course/AnswerCheckPlayer.tsx.

import { useId, useState } from 'react';
import { CircleNotch, Play, Plus, Trash } from '@phosphor-icons/react';
import { AiTextarea } from '@/components/AiTextarea';
import { useTheme } from '@/components/ThemeProvider';
import { CodeMirrorEditor } from '@/components/lesson/CodeMirrorEditorLazy';
import { answerCheckExercise, emptyAnswerCheck, markingText, MAX_HIDDEN_CASES, type AnswerCheckKey, type AnswerCheckStory } from '@/lib/answer-check';
import type { AnswerCheckReport } from '@/lib/answer-check-server';
import type { CourseQuestion } from '@/lib/course-schema';
import { supabase } from '@/lib/supabase';
import { useC } from '@/lib/theme';

const BLUE = '#3E93FF';
const inputCls = 'w-full rounded-lg px-4 py-3 text-sm outline-none transition-colors placeholder:text-zinc-400';
const labelCls = 'block text-xs font-semibold mb-2';
const lines = (v: string) => v.split('\n').map(s => s.trim()).filter(Boolean);

interface Props {
  q: CourseQuestion;
  onUpdate: (updates: Partial<CourseQuestion>) => void;
  tablesField: React.ReactNode;
  /** The exercise as last saved, when the course is published: changing how it is marked affects students. */
  saved?: CourseQuestion;
}

export function AnswerCheckEditor({ q, onUpdate, tablesField, saved }: Props) {
  const C = useC();
  const dark = useTheme().theme === 'dark';
  const uid = useId();
  const [report, setReport] = useState<AnswerCheckReport | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const inputStyle = { background: C.input, border: `1px solid ${C.inputBorder}`, color: C.text };
  const panelStyle = { ...inputStyle, background: C.card };
  const labelStyle = { color: C.faint };

  const key = q.answerCheckKey;
  // Without the private half, saving from this panel would replace it with a blank one.
  if (!key) return <p className="text-sm" style={{ color: C.text }}>The private answers for this exercise could not be loaded. Refresh the page to edit it.</p>;

  const story = { ...emptyAnswerCheck(), ...q.answerCheck };
  const change = (u: Partial<CourseQuestion>) => { setReport(null); setError(''); onUpdate(u); };
  const setStory = (u: Partial<AnswerCheckStory>) => change({ answerCheck: { ...story, ...u } });
  const setKey = (u: Partial<AnswerCheckKey>) => change({ answerCheckKey: { ...key, ...u } });
  const replace = <T,>(list: T[], i: number, u: Partial<T>) => list.map((x, n) => (n === i ? { ...x, ...u } : x));
  const without = <T,>(list: T[], i: number) => list.filter((_, n) => n !== i);
  const tests = key.testQueries ?? [];

  const setVerdict = (aiIsRight: boolean) => setKey(aiIsRight
    ? { aiIsRight, correctQuery: '', hiddenCases: key.hiddenCases.filter(c => c.message.trim() || c.seedSql.trim()) }
    : { aiIsRight });

  const marking = (x: CourseQuestion) => markingText(answerCheckExercise(x), x.answerCheckKey!);
  const restarts = !!saved?.answerCheckKey && marking(saved) !== marking(q);

  async function runChecks() {
    setChecking(true); setReport(null); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/answer-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setReport(json);
    } catch (e) {
      setError((e instanceof Error && e.message) || 'The checks could not run.');
    } finally { setChecking(false); }
  }

  // Plain functions, not components, so typing does not remount a field.
  const label = (text: string, note?: string, id?: string) => (
    <label htmlFor={id} className={labelCls} style={labelStyle}>{text}{note && <span style={{ fontWeight: 500 }}> ({note})</span>}</label>
  );
  const line = (text: string, value: string, set: (v: string) => void, placeholder = '', note?: string) => (
    <div>{label(text, note, uid + text)}
      <input id={uid + text} type="text" value={value} onChange={e => set(e.target.value)} className={inputCls} style={inputStyle} placeholder={placeholder} />
    </div>
  );
  const area = (text: string, value: string, set: (v: string) => void, placeholder = '', note?: string) => (
    <div>{label(text, note)}
      <AiTextarea aria-label={text} value={value} onValueChange={set} className={`${inputCls} min-h-[72px] resize-y`} style={inputStyle} placeholder={placeholder} />
    </div>
  );
  const sql = (value: string, set: (v: string) => void, placeholder = 'SELECT ...') => (
    <div className="overflow-hidden rounded-lg text-[13px]" style={{ background: C.card, border: `1px solid ${C.inputBorder}` }}>
      <CodeMirrorEditor value={value} language="sql" dark={dark} onChange={set} placeholder={placeholder} />
    </div>
  );
  const choice = (on: boolean, text: string, pick: () => void) => (
    <button type="button" aria-pressed={on} onClick={pick} className="h-10 rounded-lg px-3.5 text-[13px] font-semibold"
      style={{ background: on ? BLUE : C.pill, color: on ? '#ffffff' : C.text }}>{text}</button>
  );
  const add = (text: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold" style={{ background: C.pill, color: C.text }}>
      <Plus weight="bold" className="h-3.5 w-3.5" />{text}
    </button>
  );
  const remove = (what: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={`Remove ${what}`} className="grid h-9 w-9 flex-none place-items-center rounded-lg hover:opacity-70" style={{ color: C.muted }}>
      <Trash className="h-4 w-4" />
    </button>
  );
  const title = (text: string, note: string) => (
    <div className="pt-3">
      <h4 className="text-[15px] font-bold" style={{ color: C.text }}>{text}</h4>
      <p className="mt-0.5 text-xs" style={{ color: C.muted }}>{note}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {line('Title', q.question, v => onUpdate({ question: v }), 'Check the March sales')}

      {title('The story', 'Students see this. Do not say here whether Claude is right.')}
      <div className="grid gap-4 sm:grid-cols-2">
        {line('Boss', story.bossName, v => setStory({ bossName: v }), 'Efua')}
        {line('Role', story.bossRole, v => setStory({ bossRole: v }), 'Shop manager', 'optional')}
      </div>
      {area('What the boss asks', story.bossMessage, v => setStory({ bossMessage: v }))}
      {area('What the student asked Claude', story.prompt, v => setStory({ prompt: v }))}
      {area('What Claude replied', story.reply, v => setStory({ reply: v }), '', 'the query goes in its own box below')}

      {title('The data', 'The tables students can see and query.')}
      {tablesField}
      {notesField('About the data', story.dataNotes, v => setStory({ dataNotes: v }), 'Amounts are in GHS.')}

      {title("Claude's query", 'Students find this in the editor when they start.')}
      {sql(story.query, v => setStory({ query: v }))}
      {line('What the result must look like', story.resultFormat, v => setStory({ resultFormat: v }), 'Return one number.')}
      <label className="flex items-center gap-2 text-xs" style={{ color: C.muted }}>
        <input type="checkbox" checked={!!q.sqlResultOrdered} onChange={e => change({ sqlResultOrdered: e.target.checked })} />
        Rows must be in the same order
      </label>

      {title('Is Claude right?', 'Everything from here on is private. Students see each part only when they reach it.')}
      <div role="group" aria-label="Is Claude right?" className="flex flex-wrap gap-2">
        {choice(key.aiIsRight, 'Claude is right', () => setVerdict(true))}
        {choice(!key.aiIsRight, 'Claude is wrong', () => setVerdict(false))}
      </div>
      {area('When the student decides wrongly', key.wrongDecision, v => setKey({ wrongDecision: v }), 'Point them to what to check, without giving the answer.')}

      {title('How the student proves it', 'Mark the right reason, then give the number that goes with it.')}
      <div className="space-y-2" role="radiogroup" aria-label="Right reason">
        {key.reasons.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name={`${uid}right`} checked={key.rightReason === i} onChange={() => setKey({ rightReason: i })} aria-label={`Reason ${i + 1} is right`} className="h-4 w-4 flex-none" style={{ accentColor: BLUE }} />
            <input type="text" value={r} aria-label={`Reason ${i + 1}`} onChange={e => setKey({ reasons: key.reasons.map((x, n) => (n === i ? e.target.value : x)) })} className={inputCls} style={inputStyle} placeholder={`Reason ${i + 1}`} />
            {key.reasons.length > 2 && remove(`reason ${i + 1}`, () => setKey({
              reasons: without(key.reasons, i),
              rightReason: key.rightReason === i ? -1 : key.rightReason > i ? key.rightReason - 1 : key.rightReason,
            }))}
          </div>
        ))}
        {key.reasons.length < 6 && add('Add a reason', () => setKey({ reasons: [...key.reasons, ''] }))}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        {line('Words before the number', key.numberLabel, v => setKey({ numberLabel: v }), 'The total is too high by GHS')}
        <div>{label('Number', undefined, `${uid}number`)}
          <input id={`${uid}number`} type="number" step="any" value={key.number ?? ''} onChange={e => setKey({ number: e.target.value === '' ? null : Number(e.target.value) })} className={inputCls} style={inputStyle} />
        </div>
      </div>
      {area('When the reason is wrong', key.wrongReason, v => setKey({ wrongReason: v }))}
      {area('When the proof is right', key.rightReasonNote, v => setKey({ rightReasonNote: v }))}

      {!key.aiIsRight && (
        <>
          {title('The correct query', "Students' fixes are compared with the result of this query.")}
          {sql(key.correctQuery ?? '', v => setKey({ correctQuery: v }))}
        </>
      )}

      {(!key.aiIsRight || key.hiddenCases.length > 0) && (
        <>
          {title('Hidden data', "Other versions of the same tables. A student's fix must work on these too, which catches a lucky answer. Write CREATE TABLE and INSERT statements for every table.")}
          {key.hiddenCases.map((c, i) => (
            <div key={i} className="space-y-2 rounded-xl p-3" style={{ background: C.pill }}>
              <div className="flex items-center gap-2">
                <input type="text" value={c.message} aria-label={`Hidden data ${i + 1}: it goes wrong when`} onChange={e => setKey({ hiddenCases: replace(key.hiddenCases, i, { message: e.target.value }) })}
                  className={inputCls} style={panelStyle} placeholder="It goes wrong when... (for example: one order is refunded in two parts)" />
                {remove(`hidden data ${i + 1}`, () => setKey({ hiddenCases: without(key.hiddenCases, i) }))}
              </div>
              {sql(c.seedSql, v => setKey({ hiddenCases: replace(key.hiddenCases, i, { seedSql: v }) }), 'CREATE TABLE orders (...); INSERT INTO orders VALUES (...);')}
            </div>
          ))}
        </>
      )}
      {!key.aiIsRight && key.hiddenCases.length < MAX_HIDDEN_CASES && add('Add hidden data', () => setKey({ hiddenCases: [...key.hiddenCases, { message: '', seedSql: '' }] }))}

      {title('Replies and lesson', 'Shown when the exercise is complete.')}
      {area("The student's reply to the boss", key.studentReply, v => setKey({ studentReply: v }))}
      {area("The boss's answer", key.bossReply, v => setKey({ bossReply: v }))}
      {area('What this teaches', key.lesson, v => setKey({ lesson: v }))}

      {title('Hints', 'Shown one at a time when the student asks.')}
      {notesField('Hints', q.sqlHints ?? [], v => onUpdate({ sqlHints: v }), '')}
      <div>{label('A check the student can run', 'optional, offered after the last hint')}
        {sql(story.checkQuery ?? '', v => setStory({ checkQuery: v }))}
      </div>

      {title('Test your exercise', 'Add queries you expect to pass, such as another correct way, and lucky fixes you expect to fail. Then run every query on every set of data.')}
      {tests.map((t, i) => (
        <div key={i} className="space-y-2 rounded-xl p-3" style={{ background: C.pill }}>
          <div className="flex items-center gap-2">
            <b className="mr-auto text-xs" style={{ color: C.text }}>Test {i + 1}</b>
            {([true, false] as const).map(want => (
              <button key={String(want)} type="button" aria-pressed={t.shouldPass === want} onClick={() => setKey({ testQueries: replace(tests, i, { shouldPass: want }) })}
                className="h-9 rounded-lg px-3 text-xs font-semibold" style={{ background: t.shouldPass === want ? BLUE : C.card, color: t.shouldPass === want ? '#ffffff' : C.text }}>
                {want ? 'Should pass' : 'Should fail'}
              </button>
            ))}
            {remove(`test ${i + 1}`, () => setKey({ testQueries: without(tests, i) }))}
          </div>
          {sql(t.query, v => setKey({ testQueries: replace(tests, i, { query: v }) }))}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {add('Add a test query', () => setKey({ testQueries: [...tests, { query: '', shouldPass: false }] }))}
        <button type="button" onClick={runChecks} disabled={checking} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50" style={{ background: BLUE, color: '#ffffff' }}>
          {checking ? <CircleNotch weight="bold" className="h-3.5 w-3.5 animate-spin" /> : <Play weight="bold" className="h-3.5 w-3.5" />}Run all checks
        </button>
      </div>
      <div aria-live="polite" className="space-y-3">
        {error && <p className="text-sm" style={{ color: C.errorText }}>{error}</p>}
        {report && report.rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]" style={{ color: C.text }}>
              <thead><tr>{['Query', ...report.datasets, 'As expected'].map(h => <th key={h} className="whitespace-nowrap py-2 pr-4 text-xs font-semibold" style={{ color: C.muted }}>{h}</th>)}</tr></thead>
              <tbody>
                {report.rows.map(r => (
                  <tr key={r.name} style={{ borderTop: `1px solid ${C.divider}` }}>
                    <td className="whitespace-nowrap py-2 pr-4 font-semibold">{r.name}</td>
                    {r.cells.map((c, i) => <td key={i} className="py-2 pr-4" title={c.error}>{c.error ? 'Error' : c.passed ? 'Right' : 'Wrong'}</td>)}
                    <td className="py-2 font-semibold" style={{ color: r.asExpected ? C.successText : C.errorText }}>{r.asExpected ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {report && (report.problems.length
          ? <ul className="list-disc space-y-1 pl-5 text-sm" style={{ color: C.text }}>{report.problems.map(p => <li key={p}>This exercise {p}.</li>)}</ul>
          : <p className="text-sm font-semibold" style={{ color: C.successText }}>Ready to publish.</p>)}
        {restarts && <p className="rounded-lg px-4 py-3 text-sm" style={{ background: C.pill, color: C.text }}>You have changed how this exercise is marked. When you save, students who have not finished the course will do it again.</p>}
      </div>
    </div>
  );

  function notesField(text: string, value: string[], set: (v: string[]) => void, placeholder: string) {
    return <LinesField key={text} text={text} value={value} set={set} placeholder={placeholder} style={inputStyle} labelStyle={labelStyle} />;
  }
}

/** One item per line. Keeps what is typed, so a space or a new line is not removed mid-sentence. */
function LinesField({ text, value, set, placeholder, style, labelStyle }: {
  text: string; value: string[]; set: (v: string[]) => void; placeholder: string; style: React.CSSProperties; labelStyle: React.CSSProperties;
}) {
  const [typed, setTyped] = useState(value.join('\n'));
  return (
    <div>
      <label className={labelCls} style={labelStyle}>{text} <span style={{ fontWeight: 500 }}>(one per line)</span></label>
      <AiTextarea aria-label={text} value={typed} onValueChange={v => { setTyped(v); set(lines(v)); }} className={`${inputCls} min-h-[72px] resize-y`} style={style} placeholder={placeholder} />
    </div>
  );
}
