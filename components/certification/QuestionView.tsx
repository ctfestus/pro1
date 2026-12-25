'use client';

/**
 * One question of a certification exam: the text, then its answers. Exams never carry the answer
 * key, so nothing here shows right or wrong. A question with a workspace, or one about a picture,
 * puts that beside the answer. Python exercises are drawn by ExamPythonExercise.
 */
import { Check } from '@phosphor-icons/react';
import { CertificationPlayground } from '@/components/CertificationPlayground';
import { ChartBuildQuestion } from '@/components/ChartBuildQuestion';
import { ChartFindQuestion, ChartFixQuestion } from '@/components/ChartQuestions';
import { CompareQuestion } from '@/components/CompareQuestion';
import { useTenant } from '@/components/TenantProvider';
import { CodeText } from '@/components/certification/CodeText';
import { compareTables } from '@/lib/compare';
import type { CourseQuestion, PlaygroundData } from '@/lib/course-schema';
import { sanitizeQuestionContent } from '@/lib/sanitize';

const SEP = '|||';

/** The shared data loads before the question's own, unless the question opts out of it. */
function mergeSharedPlayground(pg: NonNullable<CourseQuestion['playground']>, shared: PlaygroundData) {
  if (pg.useSharedData === false) return pg;
  const joinSetup = (a?: string, b?: string) => [a, b].map(s => (s ?? '').trim()).filter(Boolean).join('\n') || undefined;
  if ((pg.language ?? 'sql') === 'sql') {
    return { ...pg, sqlTables: [...(shared.sqlTables ?? []), ...(pg.sqlTables ?? [])], setupSql: joinSetup(shared.setupSql, pg.setupSql) };
  }
  return { ...pg, pythonDatasets: [...(shared.pythonDatasets ?? []), ...(pg.pythonDatasets ?? [])], setupPython: joinSetup(shared.setupPython, pg.setupPython) };
}

/** The case study a question belongs to, then the question itself. */
export function QuestionText({ q, hint }: { q: any; hint?: string }) {
  const text = String(q.question ?? '');
  const rich = /<[a-z][\s\S]*>/i.test(text);
  const scenario = q.scenario as { title?: string; content?: string } | undefined;
  return (
    <>
      {scenario && (scenario.title || scenario.content) && (
        <div className="ex-rich ex-scenario">
          {scenario.title && <strong className="ex-name">{scenario.title}</strong>}
          {scenario.content && <div className="ex-rich" dangerouslySetInnerHTML={{ __html: sanitizeQuestionContent(scenario.content) }} />}
        </div>
      )}
      {rich
        ? <div className="ex-rich" dangerouslySetInnerHTML={{ __html: sanitizeQuestionContent(text) }} />
        // A question of more than one full sentence reads as text rather than as a heading.
        : <h1 className="ex-q" data-long={text.length > 80 && /[.!?]\s+\S/.test(text)}>{text}</h1>}
      {hint && <p className="ex-hint">{hint}</p>}
    </>
  );
}

function Snippet({ q }: { q: any }) {
  return q.codeSnippet ? <pre className="ex-code ex-mono" style={{ marginBottom: 20 }}><code><CodeText code={q.codeSnippet} language={q.codeLanguage || 'sql'} /></code></pre> : null;
}

/** One pick, or several when the question takes them. The answer is the option texts. */
function Options({ q, value, onChange }: AnswerProps) {
  const options: string[] = q.options ?? [], many = !!q.multiSelect, picked = many ? (value ? value.split(SEP) : []) : [value];
  const pick = (option: string) => {
    if (!many) { onChange(option); return; }
    const next = picked.includes(option) ? picked.filter(x => x !== option) : [...picked, option];
    onChange(options.filter(x => next.includes(x)).join(SEP));
  };
  return (
    <div role="group" aria-label="Answers" className="ex-opts">
      {options.map((option, i) => (
        <button key={i} type="button" className="ex-opt" aria-pressed={!!option && picked.includes(option)} onClick={() => pick(option)}>
          <span>{option}</span>
          {many ? <span className="ex-box"><Check size={13} weight="bold" /></span> : <span className="ex-num" aria-hidden="true">{i + 1}</span>}
        </button>
      ))}
    </div>
  );
}

/** The options in the order they are clicked. */
function Arrange({ q, value, onChange }: AnswerProps) {
  const order = value ? value.split(SEP) : [];
  return (
    <div role="group" aria-label="Options to put in order" className="ex-opts ex-arrange">
      {((q.options ?? []) as string[]).map((option, i) => {
        const place = order.indexOf(option);
        return (
          <button key={i} type="button" className="ex-opt" aria-pressed={place >= 0} onClick={() => onChange((place >= 0 ? order.filter(x => x !== option) : [...order, option]).join(SEP))}>
            <span className="ex-mono" style={{ fontWeight: 500 }}>{option}</span>
            {place >= 0 && <span className="ex-key">{place + 1}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Pictures to pick from. An option's text shows only when the author wrote one. */
function Pictures({ q, value, onChange }: AnswerProps) {
  const options: string[] = q.options ?? [], images: string[] = q.optionImages ?? [];
  return (
    <div role="group" aria-label="Answers" className="ex-cards" style={{ '--n': Math.min(4, Math.max(2, options.length)) } as React.CSSProperties}>
      {options.map((option, i) => {
        const named = !!option?.trim() && !/^option\s*\d+$/i.test(option.trim());
        return (
          <button key={i} type="button" className="ex-card" aria-pressed={value === String(i)} aria-label={named ? option : `Option ${i + 1}`} onClick={() => onChange(String(i))}>
            <span className="ex-rad" />
            {images[i] && <img src={images[i]} alt="" />}
            {named && <span>{option}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Code with gaps to type in, or one box when the question has no gaps. */
function Blanks({ q, value, onChange }: AnswerProps) {
  const parts = String(q.codeSnippet ?? '').split(/_{3,}/), gaps = parts.length - 1;
  if (gaps < 1) return <><Snippet q={q} /><TextAnswer value={value} onChange={onChange} /></>;
  const typed = value ? value.split(SEP) : [];
  const set = (i: number, text: string) => {
    const next = Array.from({ length: gaps }, (_, k) => (k === i ? text : typed[k] ?? ''));
    // Every gap cleared again is no answer.
    onChange(next.some(x => x.trim()) ? next.join(SEP) : '');
  };
  return (
    <div className="ex-code ex-mono ex-blanks">
      {parts.map((part, i) => (
        <span key={i}>
          <CodeText code={part} language={q.codeLanguage || 'sql'} />
          {i < gaps && (
            <input className="ex-fld ex-mono" aria-label={`Blank ${i + 1}`} placeholder={`Blank ${i + 1}`} value={typed[i] ?? ''} onChange={e => set(i, e.target.value)}
              spellCheck={false} autoComplete="off" autoCapitalize="none" style={{ width: Math.max(132, (typed[i] ?? '').length * 8.6 + 30), fontSize: 14 }} />
          )}
        </span>
      ))}
    </div>
  );
}

function TextAnswer({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>
      Your answer
      <input className="ex-fld ex-answer" style={{ display: 'block', marginTop: 8, fontWeight: 400 }} value={value} onChange={e => onChange(e.target.value)} placeholder="Type your answer" spellCheck={false} autoComplete="off" />
    </label>
  );
}

interface AnswerProps { q: any; value: string; onChange: (value: string) => void }

const WIDE = ['compare', 'chart_fix', 'chart_find', 'chart_build', 'image'];

export function QuestionView({ q, value, onChange, dark, shared }: AnswerProps & { dark: boolean; shared: PlaygroundData }) {
  const { accentColor } = useTenant();
  const type: string = q.type ?? 'multiple_choice';
  const chart = { q, isDark: dark, value: value || null, onChange, checked: false, tall: window.innerWidth > 899 };
  const answer = type === 'compare' ? <CompareQuestion q={q} isDark={dark} accent="#3E93FF" selected={value} onSelect={onChange} checked={false} tables={compareTables(q, shared)} />
    : type === 'chart_fix' ? <ChartFixQuestion {...chart} />
    : type === 'chart_find' ? <ChartFindQuestion {...chart} pickColor={accentColor} />
    : type === 'chart_build' ? <ChartBuildQuestion q={q} isDark={dark} value={value || null} onChange={onChange} />
    : type === 'image' ? <Pictures q={q} value={value} onChange={onChange} />
    : type === 'arrange' ? <Arrange q={q} value={value} onChange={onChange} />
    : type === 'fill_blank' ? <Blanks q={q} value={value} onChange={onChange} />
    : <>{type === 'code' && <Snippet q={q} />}<Options q={q} value={value} onChange={onChange} /></>;

  const hint = type === 'arrange' ? 'Click the options in order. Click one again to remove it.'
    : q.multiSelect && ['multiple_choice', 'code', 'image_choice'].includes(type) ? 'Select all that apply.' : undefined;

  const pg = q.playground ? mergeSharedPlayground(q.playground, shared) : null;
  const beside = pg && ((pg.starterCode ?? '').trim() || (pg.setupSql ?? '').trim() || (pg.setupPython ?? '').trim() || pg.sqlTables?.length || pg.pythonDatasets?.length || pg.language)
    ? <CertificationPlayground playground={pg} isDark={dark} />
    : type === 'image_choice' && q.imageUrl ? <img src={q.imageUrl} alt="" style={{ display: 'block', maxWidth: '100%', maxHeight: 460, margin: '0 auto', borderRadius: 8, objectFit: 'contain' }} /> : null;

  // A chart or a set of cards needs the full width, so its workspace goes above it.
  if (beside && !WIDE.includes(type)) {
    return (
      <div className="ex-col ex-split" data-wide="true">
        <div style={{ minWidth: 0 }}><QuestionText q={q} hint={hint} /><div className="ex-body" style={{ marginTop: 20 }}>{answer}</div></div>
        <div style={{ minWidth: 0 }}>{beside}</div>
      </div>
    );
  }
  return (
    <div className="ex-col" data-wide={WIDE.includes(type)}>
      <QuestionText q={q} hint={hint} />
      {beside && <div className="ex-body">{beside}</div>}
      <div className="ex-body">{answer}</div>
    </div>
  );
}
