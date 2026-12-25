'use client';

// Plain, OPEN runtime for a Standard (scenario-based) assignment. It opens on an overview, then
// shows one task at a time beside the list of sections -- no manager/emails/chat, no gating: the student
// works through the tasks in any order and submits everything at once from the review step.
// Drafts save themselves; submitted work stays editable until graded and is sent again on purpose.
// AI-review tasks run inline and show feedback (informational); the instructor sets the grade.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTheme } from '@/components/ThemeProvider';
import { DARK_C, useC } from '@/lib/theme';
import { supabase } from '@/lib/supabase';
import { reviewGate } from '@/lib/review-gate';
import { sanitizeRichText } from '@/lib/sanitize';
import { hasRichContent, toPlainText } from '@/lib/plain-text';
import { RichTextEditor } from '@/components/RichTextEditor';
import { LessonRenderer } from '@/components/lesson/LessonRenderer';
import { resolveCoverUrl } from '@/lib/cloudinary-url';
import type { LessonDoc } from '@/lib/lesson-doc';
import CodeReviewPlayer from '@/components/CodeReviewPlayer';
import ExcelReviewPlayer from '@/components/ExcelReviewPlayer';
import DashboardCritiquePlayer from '@/components/DashboardCritiquePlayer';
import DocumentReviewPlayer from '@/components/DocumentReviewPlayer';
import { ArrowLeft, ArrowSquareOut, Briefcase, CalendarDots, Check, CircleNotch, CloudCheck, DownloadSimple, FileText, ListChecks, Medal, MonitorPlay, UploadSimple, WarningCircle, X } from '@phosphor-icons/react';
import { DISPLAY_FONT, btnSmClass, btnStyle } from '@/components/dashboard/subscriptions/ui';
import { DetailsPanel, IconTile, ResultCard, assignmentStatus, formatDueShort, type DetailRow } from '@/components/student/assignment-details';
import {
  type ScenarioConfig, type AssignmentTask, type RawTaskAnswer, type TaskGradeMap,
  TASK_TYPE_LABEL, isAiTaskType, flattenTasks, parseSubmissionRecord, isAllowedUpload, hasRichText,
} from '@/lib/assignment-scenarios';

type AnswerState = {
  text?: string;
  fileUrl?: string;
  fileName?: string;
  selectedOption?: string;
  report?: any;
  imageUrl?: string;
  score?: number | null;
};

interface Props {
  assignmentId: string;
  config: ScenarioConfig;
  userId: string;
  initialSubmission?: any;
  graded?: boolean;
  submitted?: boolean;
  canSubmit?: boolean;
  disabledReason?: string;
  previewMode?: boolean;
  // Per-task score + comment the instructor left (assignment_submissions.task_grades). Shown
  // beside the student's own answer for the task it belongs to.
  taskGrades?: TaskGradeMap;
  onSubmit?: (answers: RawTaskAnswer[]) => Promise<any>;
  onSaveDraft?: (answers: RawTaskAnswer[]) => Promise<any>;
  // Left-pane display metadata (assignment-level)
  title?: string;
  coverImage?: string;
  deadline?: string;
  courseTitle?: string;
  courseHref?: string;
  resources?: Array<{ id: string; name?: string; url: string; resource_type?: string }>;
  /** The assignment's pass mark, shown in the details panel. */
  passMark?: number;
  /** Back to the assignments list. Left out of the editor's preview. */
  onBack?: () => void;
  /** Reopens a failed submission as a draft; true once it is open. */
  onResubmit?: () => Promise<boolean>;
  resubmitError?: string;
  /** The learner's group, under the details panel. */
  group?: ReactNode;
  /** Who took part in the group's work, on the review step. */
  participants?: ReactNode;
  /** The released solution files, on the overview. */
  solutions?: ReactNode;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function seedAnswers(submission: any): Record<string, AnswerState> {
  const record = parseSubmissionRecord(submission?.response_text);
  if (!record) return {};
  const out: Record<string, AnswerState> = {};
  for (const a of record.answers) {
    out[a.taskId] = {
      text: a.text, fileUrl: a.fileUrl, fileName: a.fileName,
      selectedOption: a.selectedOption, report: a.report, imageUrl: a.imageUrl, score: a.score,
    };
  }
  return out;
}

const AUTOSAVE_DELAY = 1200;

export default function StandardAssignmentPlayer({
  assignmentId, config, userId, initialSubmission,
  graded = false, submitted = false, canSubmit = true, disabledReason, previewMode = false, taskGrades,
  onSubmit, onSaveDraft,
  title, coverImage, deadline, courseTitle, courseHref, resources = [], passMark,
  onBack, onResubmit, resubmitError, group, participants, solutions,
}: Props) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const C = { ...useC(), cta: DARK_C.cta }; // the lighter blue, as on the assignments list
  // One brand colour for actions and selection on every assignment type; green is kept for
  // meaning (a task or scenario that is done).
  const scenarioAccent = C.cta;
  const scenarioAccentSoft = `${C.cta}17`;
  const doneGreen = '#16a34a';
  const [view, setView] = useState<'overview' | 'work' | 'done'>('overview');
  const [step, setStep] = useState(0); // a page's place in `steps`; one past the last is the review
  const [visited, setVisited] = useState<string[]>([]);
  const [panel, setPanel] = useState<'sections' | 'brief' | 'confirm' | null>(null);
  // Below 900px: one column, and the task list opens from a button.
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 900);
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Render interactive content (LessonDoc) with the VE renderer, falling back to sanitized HTML.
  const renderRich = (doc: LessonDoc | undefined, html: string | undefined, style?: React.CSSProperties) => {
    if (doc) return <LessonRenderer doc={doc} isDark={isDark} accentColor={scenarioAccent} />;
    if (html && hasRichContent(html)) {
      return <div className="rich-content" style={style} dangerouslySetInnerHTML={{ __html: sanitizeRichText(html) }} />;
    }
    return null;
  };

  const flat = useMemo(() => flattenTasks(config), [config]);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>(() => seedAnswers(initialSubmission));
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [resubmitting, setResubmitting] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Non-leaders (and student-mode viewers) get a fully read-only view: they can see the group
  // leader's saved draft/submission but cannot type, upload, or submit.
  const readOnly = graded || !canSubmit;
  const anyUploading = Object.values(uploading).some(Boolean);

  const patch = (taskId: string, updates: AnswerState) =>
    setAnswers(prev => ({ ...prev, [taskId]: { ...prev[taskId], ...updates } }));

  function isAnswered(task: AssignmentTask): boolean {
    const a = answers[task.id];
    if (!a) return false;
    if (task.type === 'text') return hasRichContent(a.text);
    if (task.type === 'upload') return !!a.fileUrl;
    if (task.type === 'mcq') return a.selectedOption != null;
    return !!a.report;
  }
  const answeredCount = flat.filter(({ task }) => isAnswered(task)).length;

  async function handleUpload(task: AssignmentTask, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await uploadFile(task, file);
  }

  // Shared by the file picker and dropping a file on the drop zone.
  async function uploadFile(task: AssignmentTask, file: File) {
    if (!isAllowedUpload(file.name)) { setSubmitError('File type not allowed. Accepted: PDF, images, Word, Excel, PowerPoint, CSV, ZIP, Power BI (.pbix, .pbip).'); return; }
    if (file.size > MAX_FILE_SIZE) { setSubmitError('File exceeds the 10 MB size limit.'); return; }
    setSubmitError('');
    setUploading(prev => ({ ...prev, [task.id]: true }));
    try {
      const key = `${Date.now()}-${file.name}`;
      const path = `submissions/${assignmentId}/${userId}/${task.id}/${key}`;
      const { error } = await supabase.storage.from('form-assets').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from('form-assets').getPublicUrl(path);
      patch(task.id, { fileUrl: publicUrl, fileName: file.name });
    } catch {
      setSubmitError('Upload failed. Please try again.');
    } finally {
      setUploading(prev => ({ ...prev, [task.id]: false }));
    }
  }

  // Raw answers only -- scoring, MCQ correctness, and the stored record are all derived on the
  // server, which never trusts a client-provided score or answer key.
  function buildRawAnswers(from = answers): RawTaskAnswer[] {
    return flat.map(({ task }) => {
      const a = from[task.id] ?? {};
      const base: RawTaskAnswer = { taskId: task.id };
      if (task.type === 'text') return { ...base, text: a.text };
      if (task.type === 'upload') return { ...base, fileUrl: a.fileUrl, fileName: a.fileName };
      if (task.type === 'mcq') return { ...base, selectedOption: a.selectedOption };
      return { ...base, report: a.report, imageUrl: a.imageUrl };
    });
  }

  // -- saving ---
  // Guard against reverting a finalized group row to draft (e.g. a leader who unchecked
  // themselves in Mark Participants sees submitted!==true but the row is already submitted).
  const alreadyFinal = submitted || initialSubmission?.status === 'submitted' || initialSubmission?.status === 'graded';
  const autosaves = !!onSaveDraft && !previewMode && !readOnly && !alreadyFinal;
  const [savedAnswers, setSavedAnswers] = useState(answers);
  const unsaved = answers !== savedAnswers && !readOnly && !previewMode;
  const saving = useRef<Promise<void> | null>(null);
  const submittingRef = useRef(false);

  // One save at a time, so an older answer never lands after a newer one. The student can close the
  // tab and resume later: the draft re-seeds every answer, including uploaded files and AI reports.
  async function saveDraft() {
    if (saving.current) await saving.current;
    const { answers: now, savedAnswers: last, autosaves: allowed, onSaveDraft: save } = latest.current;
    if (!allowed || !save || submittingRef.current || saving.current || now === last) return;
    setSaveState('saving');
    saving.current = save(buildRawAnswers(now)).then(
      () => { latest.current.savedAnswers = now; setSavedAnswers(now); setSaveState('saved'); },
      () => setSaveState('failed'),
    );
    await saving.current;
    saving.current = null;
  }
  const latest = useRef({ answers, savedAnswers, autosaves, onSaveDraft, saveDraft });
  useEffect(() => { latest.current = { answers, savedAnswers, autosaves, onSaveDraft, saveDraft }; });

  useEffect(() => {
    if (!autosaves || !unsaved) return;
    const timer = setTimeout(() => void latest.current.saveDraft(), AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [answers, savedAnswers, autosaves, unsaved]);
  // Leaving the page or the tab saves at once.
  useEffect(() => {
    const now = () => { if (document.visibilityState === 'hidden') void latest.current.saveDraft(); };
    document.addEventListener('visibilitychange', now);
    return () => { document.removeEventListener('visibilitychange', now); void latest.current.saveDraft(); };
  }, []);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  async function handleSubmit() {
    if (!onSubmit || previewMode) return;
    setPanel(null);
    setSubmitError('');
    setSubmitting(true);
    submittingRef.current = true; // no draft may follow the submission
    try {
      if (saving.current) await saving.current;
      const sub = await onSubmit(buildRawAnswers());
      if (sub !== undefined) { setSavedAnswers(answers); show('done'); }
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to submit. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // -- per-task renderers ---

  function renderMcq(task: AssignmentTask) {
    const a = answers[task.id] ?? {};
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Correct answers are graded server-side and never sent to students, so the option
            list only reflects the student's own selection (no correct/wrong reveal here). */}
        {(task.options ?? []).filter(Boolean).map((opt, i) => {
          const selected = a.selectedOption === opt;
          return (
            <button key={i} type="button" disabled={readOnly} aria-pressed={selected}
              onClick={() => patch(task.id, { selectedOption: opt })}
              style={{ display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', minHeight: 52, padding: '12px 16px', borderRadius: 10, border: 'none', boxShadow: selected ? `inset 0 0 0 2px ${scenarioAccent}` : `inset 0 0 0 1px ${C.divider}`, background: selected ? scenarioAccentSoft : C.card, color: C.text, fontSize: 15, fontWeight: selected ? 500 : 400, cursor: readOnly ? 'default' : 'pointer' }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{opt}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: C.muted }}>{i + 1}</span>
            </button>
          );
        })}
      </div>
    );
  }

  function renderUpload(task: AssignmentTask) {
    const a = answers[task.id] ?? {};
    const busy = uploading[task.id];
    return (
      <div>
        {a.fileUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 12px', borderRadius: 10, background: C.card, border: `1px solid ${C.divider}` }}>
            <IconTile C={C} icon={<FileText weight="duotone" />} />
            <a href={a.fileUrl} target="_blank" rel="noreferrer" style={{ flex: 1, fontSize: 13, fontWeight: 500, color: C.text, textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.fileName || 'Uploaded file'}</a>
            {!readOnly && (
              <button type="button" onClick={() => patch(task.id, { fileUrl: undefined, fileName: undefined })}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint }}><X weight="bold" style={{ width: 15, height: 15 }} /></button>
            )}
          </div>
        ) : readOnly ? (
          <p style={{ fontSize: 13, color: C.faint }}>No file uploaded.</p>
        ) : (
          <>
            <input ref={el => { fileRefs.current[task.id] = el; }} type="file" style={{ display: 'none' }} onChange={e => handleUpload(task, e)} />
            <button type="button" onClick={() => fileRefs.current[task.id]?.click()} disabled={busy}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); const file = e.dataTransfer.files?.[0]; if (file && !busy) void uploadFile(task, file); }}
              style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '40px 16px', borderRadius: 10, border: `1.5px dashed ${C.cta}59`, background: isDark ? C.card : `${C.cta}08`, color: C.muted, fontSize: 13, cursor: busy ? 'not-allowed' : 'pointer' }}>
              {busy ? <CircleNotch weight="bold" style={{ width: 20, height: 20 }} className="animate-spin" /> : <UploadSimple weight="bold" style={{ width: 20, height: 20 }} />}
              <b style={{ color: C.text }}>{busy ? 'Uploading...' : 'Choose a file'}</b>
              {!busy && <span style={{ fontSize: 12.5, color: C.faint }}>or drop it here</span>}
            </button>
          </>
        )}
      </div>
    );
  }

  function renderText(task: AssignmentTask) {
    const a = answers[task.id] ?? {};
    if (readOnly) {
      return a.text
        ? <div className="rich-content" style={{ color: C.text }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(a.text) }} />
        : <p style={{ fontSize: 13, color: C.faint }}>No response.</p>;
    }
    // Distinct bordered field + input background so the response area reads as an editable
    // input in both light and dark mode (the editor has no border of its own in dark).
    return (
      <div style={{ border: `1px solid ${C.divider}`, borderRadius: 10, overflow: 'hidden' }}>
        <RichTextEditor value={a.text ?? ''} onChange={html => patch(task.id, { text: html })} placeholder="Write your response here" bgOverride={C.card} images="upload" imageFolder="submission-images" />
      </div>
    );
  }

  function renderAi(task: AssignmentTask) {
    const a = answers[task.id] ?? {};
    const reqId = `${assignmentId}::${task.id}`;
    // Re-runnable while the assignment is still editable (draft OR submitted-not-graded),
    // consistent with the text/upload tasks; read-only once graded or for a non-leader viewer.
    const completed = readOnly;
    // The server grades each AI task on its saved settings, found through this target.
    const reviewTarget = { source: 'assignment', contentId: assignmentId, itemId: task.id } as const;
    const common = { reqId, isDark, accentColor: scenarioAccent, completed, rubric: task.rubric, minScore: task.minScore, reviewTarget } as const;
    if (task.type === 'code_review') {
      return <CodeReviewPlayer {...common} savedResult={a.report} schema={task.schema}
        onComplete={(result: any) => patch(task.id, { report: result, score: reviewGate(result, task.rubric?.length).score })} />;
    }
    if (task.type === 'excel_review') {
      return <ExcelReviewPlayer {...common} savedResult={a.report} context={task.context} reviewSheetNames={task.reviewSheetNames}
        onComplete={(result: any) => patch(task.id, { report: result, score: reviewGate(result, task.rubric?.length).score })} />;
    }
    if (task.type === 'document_review') {
      return <DocumentReviewPlayer {...common} savedResult={a.report} context={task.context} documentReviewMode={task.documentReviewMode ?? 'ai_only'}
        onComplete={(result: any) => patch(task.id, { report: result, score: reviewGate(result, task.rubric?.length).score })} />;
    }
    // dashboard_critique
    return <DashboardCritiquePlayer {...common} savedResult={a.report} savedImageUrl={a.imageUrl}
      onComplete={(result: any, imageDataUrl: string) => patch(task.id, { report: result, imageUrl: imageDataUrl, score: reviewGate(result.audit ?? { overallScore: 0 }, task.rubric?.length).score })} />;
  }

  function renderTaskBody(task: AssignmentTask) {
    if (task.type === 'mcq') return renderMcq(task);
    if (task.type === 'upload') return renderUpload(task);
    if (task.type === 'text') return renderText(task);
    if (isAiTaskType(task.type)) return renderAi(task);
    return null;
  }

  // The instructor's mark for this task, once the submission has been graded. The comment is
  // rich text (sanitized on save, and again here before it is rendered).
  function renderTaskGrade(task: AssignmentTask) {
    const g = taskGrades?.[task.id];
    const hasComment = hasRichText(g?.feedback);
    if (!g || (g.score == null && !hasComment)) return null;
    return hasComment ? (
      <div style={{ marginTop: 14 }}>
        <h4 style={{ fontSize: 14, fontWeight: 700, color: C.text, margin: '0 0 4px' }}>Instructor comment</h4>
        <div className="rich-content" style={{ fontSize: 14, lineHeight: 1.6, color: C.muted }}
          dangerouslySetInnerHTML={{ __html: sanitizeRichText(g.feedback as string) }}/>
      </div>
    ) : null;
  }

  const total = flat.length;
  // The pages in order: the overview, then each scenario's introduction and its tasks one by one.
  // An overview or introduction that is empty has no page.
  const steps = useMemo(() => {
    const hasContent = (doc?: LessonDoc, html?: string) => hasRichContent(html) || !!doc?.content?.some(n => n.type !== 'paragraph' || n.content?.length);
    const pages: { id: string; scenario?: ScenarioConfig['scenarios'][number]; task?: AssignmentTask }[] = [];
    if (hasContent(config.introDoc, config.introBody)) pages.push({ id: 'overview' });
    for (const scenario of config.scenarios) {
      if (scenario.tasks.length && hasContent(scenario.doc, scenario.description)) pages.push({ id: scenario.id, scenario });
      for (const task of scenario.tasks) pages.push({ id: task.id, scenario, task });
    }
    return pages;
  }, [config]);
  const current = Math.min(step, steps.length);
  const atReview = !readOnly && current === steps.length;
  const active = steps[Math.min(current, steps.length - 1)];
  const status = assignmentStatus(graded ? 'graded' : submitted ? 'submitted' : initialSubmission?.status, initialSubmission?.score);
  const started = answeredCount > 0 || initialSubmission?.status === 'draft';
  const pct = total ? Math.round((answeredCount / total) * 100) : 0;
  const taskName = (task: AssignmentTask, index: number) => task.title?.trim() || `Task ${index + 1}`;
  const scenarioName = (index: number) => config.scenarios[index]?.title?.trim() || `Scenario ${index + 1}`;

  // The step's heading takes focus, so a screen reader and the keyboard follow the change.
  const top = useRef<HTMLDivElement>(null);
  function show(next: typeof view, at = step) {
    const page = steps[at];
    if (next === 'work' && page) setVisited(prev => prev.includes(page.id) ? prev : [...prev, page.id]);
    setStep(at);
    setView(next);
    setPanel(null);
    setSubmitError('');
    if (view === 'work' && next !== 'done') void saveDraft();
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('[data-step-heading]:not([hidden] *)')?.focus({ preventScroll: true }));
  }
  function start() {
    let at = steps.findIndex(({ task }) => task && !isAnswered(task));
    if (readOnly) return show('work', 0);
    if (alreadyFinal || at < 0) return show('work', steps.length);
    // A scenario not begun yet opens on its introduction, and the first one on the overview.
    while (at > 0 && !steps[at - 1].task) at--;
    show('work', at);
  }
  async function resubmit() {
    if (!onResubmit) return;
    setResubmitting(true);
    if (await onResubmit()) show('work', 0);
    setResubmitting(false);
  }

  // Buttons: the brand colour for the main action, a white outlined one beside it, and grey with
  // readable text while disabled.
  const btnBase: React.CSSProperties = { padding: '11px 20px', borderRadius: 10, border: 'none', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 };
  const primaryBtn = (disabled = false): React.CSSProperties => ({ ...btnBase, background: disabled ? C.pill : C.cta, color: disabled ? C.muted : C.ctaText, cursor: disabled ? 'not-allowed' : 'pointer' });
  const ghostBtn: React.CSSProperties = { ...btnBase, background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.divider}`, cursor: 'pointer' };
  const card: React.CSSProperties = { borderRadius: 12, background: C.card, padding: isMobile ? 16 : '24px 28px' };
  const h2: React.CSSProperties = { fontSize: 18, lineHeight: '26px', fontWeight: 700, color: C.text, margin: 0, fontFamily: DISPLAY_FONT };
  const iconBtn: React.CSSProperties = { width: 40, height: 40, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 10, background: 'none', color: C.muted, cursor: 'pointer', flexShrink: 0 };

  const resourceList = resources.length > 0 && (
    <section>
      <h2 style={{ ...h2, marginBottom: 12 }}>Resources</h2>
      <div style={{ display: 'grid', gap: 8 }}>
        {resources.map(r => (
          <a key={r.id} href={r.url} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10, background: C.card, border: `1px solid ${C.divider}`, textDecoration: 'none' }}>
            <IconTile C={C} icon={r.resource_type === 'file' ? <FileText weight="duotone" /> : <ArrowSquareOut weight="bold" />} />
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 14, fontWeight: 600, color: C.text }}>{r.name || r.url}</span>
            {r.resource_type === 'file' && <DownloadSimple weight="bold" style={{ width: 15, height: 15, flexShrink: 0, color: C.faint }} />}
          </a>
        ))}
      </div>
    </section>
  );

  const tick = (done: boolean, size = 22) => (
    <span role="img" aria-label={done ? 'Answered' : 'Not answered'} style={{ width: size, height: size, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: done ? doneGreen : 'transparent', boxShadow: done ? 'none' : `inset 0 0 0 1.5px ${C.faint}`, color: '#ffffff' }}>
      {done && <Check weight="bold" style={{ width: size * .55, height: size * .55 }} />}
    </span>
  );

  const sectionList = (
    <>
      {steps[0]?.id === 'overview' && (
        <button type="button" className="sa-item" aria-current={current === 0 ? 'step' : undefined} onClick={() => show('work', 0)}
          style={{ width: '100%', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', fontSize: 14, fontWeight: current === 0 ? 700 : 500, color: current === 0 ? C.text : C.muted, background: current === 0 ? C.pill : undefined }}>
          <FileText weight="duotone" style={{ width: 22, height: 22, flexShrink: 0 }} /> Overview
        </button>
      )}
      {config.scenarios.map((section, sIdx) => {
        if (!section.tasks.length) return null;
        const on = !atReview && active?.scenario === section;
        return (
          <button key={section.id} type="button" className="sa-item" title={scenarioName(sIdx)} aria-current={on ? 'step' : undefined} onClick={() => show('work', steps.findIndex(s => s.scenario === section))}
            style={{ width: '100%', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', fontSize: 14, lineHeight: '20px', fontWeight: on ? 700 : 500, color: on ? C.text : C.muted, background: on ? C.pill : undefined }}>
            {tick(section.tasks.every(isAnswered))}
            Scenario {sIdx + 1}
          </button>
        );
      })}
      <button type="button" className="sa-item" onClick={() => setPanel('brief')}
        style={{ width: '100%', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', fontSize: 14, fontWeight: 500, color: C.muted }}>
        <Briefcase weight="duotone" style={{ width: 22, height: 22, flexShrink: 0 }} /> Scenario and resources
      </button>
    </>
  );

  const detailRows: DetailRow[] = [
    ...(deadline ? [{ icon: <CalendarDots weight="duotone" />, label: 'Deadline', value: formatDueShort(deadline) }] : []),
    ...(passMark != null ? [{ icon: <Medal weight="duotone" />, label: 'Pass mark', value: `${passMark}%` }] : []),
    ...(courseTitle ? [{ icon: <MonitorPlay weight="duotone" />, label: 'Related course', value: courseHref ? <a href={courseHref} style={{ color: C.text, textDecoration: 'underline', textUnderlineOffset: 2 }}>{courseTitle}</a> : courseTitle }] : []),
  ];

  function renderOverview() {
    const failed = graded && passMark != null && initialSubmission?.score != null && initialSubmission.score < passMark;
    const heading = title && <h1 data-step-heading tabIndex={-1} style={{ fontSize: isMobile ? 22 : 26, fontWeight: 700, lineHeight: 1.25, color: C.text, margin: 0, outline: 'none', fontFamily: DISPLAY_FONT }}>{title}</h1>;
    // Stays in view however long the overview is: in the sticky panel, or along the foot of a phone.
    const startButton = (
      <button type="button" onClick={start} style={{ ...(alreadyFinal || readOnly ? ghostBtn : primaryBtn()), width: '100%' }}>
        {readOnly ? (alreadyFinal ? 'View submission' : 'View tasks') : alreadyFinal ? 'Edit submission' : started ? 'Continue' : 'Start assignment'}
      </button>
    );
    return (
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : '260px minmax(0,1fr)', gap: 18, alignItems: 'start' }}>
        {isMobile && heading}
        <div className={isMobile ? undefined : 'sticky top-3'} style={{ display: 'grid', gap: 16 }}>
          <DetailsPanel C={C} status={status} rows={detailRows}
            cover={coverImage ? (
              <img src={resolveCoverUrl(coverImage)} alt="" style={{ width: '100%', aspectRatio: '16 / 9', display: 'block', objectFit: 'cover', borderRadius: 10, marginBottom: 12 }} onError={e => ((e.currentTarget as HTMLImageElement).style.display = 'none')} />
            ) : undefined}>
            {!graded && total > 0 && (
              <div style={{ marginTop: 18 }}>
                {started && !alreadyFinal && progressBar({ marginBottom: 14 })}
                {!isMobile && startButton}
                {alreadyFinal && !readOnly && <p style={{ margin: '12px 0 0', fontSize: 13, lineHeight: 1.5, color: C.muted }}>You can edit and resubmit until your work is graded.</p>}
                {readOnly && <p style={{ margin: '12px 0 0', fontSize: 13, lineHeight: 1.5, color: C.muted }}>{disabledReason || (alreadyFinal ? 'Your group leader submitted this for the group.' : 'Your group leader will submit this for the group.')}</p>}
              </div>
            )}
          </DetailsPanel>
          {group}
        </div>

        <main style={{ minWidth: 0 }}>
          {graded && passMark != null && (
            <ResultCard C={C} score={initialSubmission?.score ?? null} passMark={passMark} feedback={initialSubmission?.feedback}
              onResubmit={failed && onResubmit ? resubmit : undefined} busy={resubmitting} error={resubmitError} />
          )}
          <div style={{ ...card, display: 'grid', gap: 28 }}>
            {!isMobile && heading}
            {/* Before grading, the overview is the assignment's first page, so it is not skipped. */}
            {graded && steps[0]?.id === 'overview' && (
              <section><h2 style={{ ...h2, marginBottom: 8 }}>Overview</h2>{renderRich(config.introDoc, config.introBody, { color: C.muted })}</section>
            )}
            {!graded && (
              <section>
                <h2 style={h2}>What you will complete</h2>
                <ol style={{ position: 'relative', listStyle: 'none', margin: '16px 0 0', padding: 0, display: 'grid', gap: 22 }}>
                  {config.scenarios.map((scenario, sIdx) => {
                    const done = scenario.tasks.length > 0 && scenario.tasks.every(isAnswered);
                    const about = toPlainText(scenario.description?.match(/<p>.*?\S.*?<\/p>/)?.[0] ?? scenario.description).replace(/ ([.,])/g, '$1');
                    return (
                      <li key={scenario.id} style={{ position: 'relative', display: 'grid', gridTemplateColumns: '32px minmax(0,1fr)', gap: 16 }}>
                        {sIdx < config.scenarios.length - 1 && <span aria-hidden style={{ position: 'absolute', left: 15, top: 36, bottom: -18, borderLeft: `2px dashed ${C.faint}` }} />}
                        <span style={{ width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 700, background: done ? doneGreen : C.pill, color: done ? '#ffffff' : C.text }}>{done ? <Check weight="bold" aria-label="Answered" style={{ width: 16, height: 16 }} /> : sIdx + 1}</span>
                        <div style={{ minWidth: 0, paddingTop: 4 }}>
                          <h3 style={{ fontSize: 16, lineHeight: '24px', fontWeight: 700, color: C.text, margin: 0 }}>{scenarioName(sIdx)}</h3>
                          {about && <p style={{ margin: '2px 0 0', fontSize: 14, lineHeight: '22px', color: C.muted, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{about}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
            {graded && config.scenarios.map((scenario, sIdx) => (
              <section key={scenario.id}>
                {sIdx === 0 && <h2 style={{ ...h2, marginBottom: 6 }}>Your work</h2>}
                <h3 style={{ fontSize: 16, lineHeight: '24px', fontWeight: 700, color: C.text, margin: 0 }}>{scenarioName(sIdx)}</h3>
                <div style={{ marginTop: 4 }}>{renderRich(scenario.doc, scenario.description, { color: C.muted })}</div>
                <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
                  {scenario.tasks.map((task, tIdx) => {
                    const mark = taskGrades?.[task.id]?.score;
                    return (
                      <div key={task.id} style={{ border: `1px solid ${C.divider}`, borderRadius: 12, padding: isMobile ? 14 : 18 }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 10 }}>
                          <h4 style={{ fontSize: 15, lineHeight: '22px', fontWeight: 700, color: C.text, margin: 0, minWidth: 0 }}>{taskName(task, tIdx)}</h4>
                          {mark != null && <span style={{ fontSize: 15, lineHeight: '22px', fontWeight: 700, whiteSpace: 'nowrap', color: C.text }}>{mark} / 100</span>}
                        </div>
                        <div style={{ marginBottom: 12, color: C.muted }}>{renderRich(task.doc, task.description)}</div>
                        {renderTaskBody(task)}
                        {renderTaskGrade(task)}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
            {solutions}
            {resourceList}
          </div>
        </main>
        {isMobile && !graded && total > 0 && <div className="sticky bottom-0" style={{ padding: '12px 0', background: C.page }}>{startButton}</div>}
      </div>
    );
  }

  function progressBar(style?: React.CSSProperties) {
    return (
      <div role="progressbar" aria-label="Assignment progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ flex: 1, height: 8, borderRadius: 4, background: isDark ? C.pill : '#dfe4ec', overflow: 'hidden', ...style }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: 4, background: C.cta, transition: 'width .3s' }} />
      </div>
    );
  }

  function renderStep({ id, scenario, task }: (typeof steps)[number], at: number) {
    const opens = steps[at - 1]?.scenario !== scenario || !scenario; // a scenario's first page carries its title
    return (
      <div key={id} hidden={atReview || at !== current}>
        {opens && <h1 data-step-heading tabIndex={-1} style={{ fontSize: 24, lineHeight: '32px', fontWeight: 700, color: C.text, margin: task ? '0 0 20px' : '0 0 10px', outline: 'none', fontFamily: DISPLAY_FONT }}>{scenario ? scenarioName(config.scenarios.indexOf(scenario)) : 'Overview'}</h1>}
        {!scenario ? <div style={{ display: 'grid', gap: 26 }}>{renderRich(config.introDoc, config.introBody, { color: C.muted })}{resourceList}</div>
          : task ? renderTask(task, scenario.tasks.indexOf(task), opens)
          : renderRich(scenario.doc, scenario.description, { color: C.muted })}
      </div>
    );
  }

  function renderTask(task: AssignmentTask, index: number, underTitle: boolean) {
    const name = taskName(task, index);
    // A plain question is its own heading, in place of a title such as "Question 1".
    const question = task.type === 'mcq' && !/<(img|table|ul|ol|pre|code|a|h[1-6])\b/i.test(task.description ?? '') ? toPlainText(task.description) : '';
    const Heading = underTitle ? 'h2' : 'h1';
    const heading = <Heading data-step-heading tabIndex={-1} style={{ fontSize: underTitle ? 19 : 21, lineHeight: '30px', fontWeight: 700, color: C.text, margin: 0, outline: 'none', fontFamily: DISPLAY_FONT }}>{question || name}</Heading>;
    const instructions = renderRich(task.doc, task.description, { color: C.muted });
    return (
      <>
        {task.type === 'mcq' ? (
          <>{heading}<div style={{ margin: '8px 0 20px' }}>{!question && instructions}</div>{renderTaskBody(task)}</>
        ) : (
          // An AI review's report needs the full width, so it goes under the instructions.
          <div className={answers[task.id]?.report ? undefined : 'sa-split'}>
            <div style={{ minWidth: 0 }}>{heading}{instructions && <div style={{ marginTop: 10 }}>{instructions}</div>}</div>
            <div className="sa-answer" style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 15, lineHeight: '30px', fontWeight: 700, color: C.text, margin: '0 0 8px' }}>{TASK_TYPE_LABEL[task.type]}</h3>
              {renderTaskBody(task)}
            </div>
          </div>
        )}
      </>
    );
  }

  function renderReview() {
    const missing = answeredCount < total;
    return (
      <>
        <h1 data-step-heading tabIndex={-1} style={{ fontSize: 24, lineHeight: '32px', fontWeight: 700, color: C.text, margin: 0, outline: 'none', fontFamily: DISPLAY_FONT }}>Review and submit</h1>
        <p style={{ margin: '6px 0 0', fontSize: 15, color: C.muted }}>{missing ? 'Some tasks are not answered. Complete them now, or submit without them.' : 'Every task is answered. Check your work, then submit.'}</p>
        {config.scenarios.map((section, sIdx) => section.tasks.length > 0 && (
          <section key={section.id} style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: 16, lineHeight: '24px', fontWeight: 700, color: C.text, margin: 0 }}>{scenarioName(sIdx)}</h2>
            <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0 }}>
              {section.tasks.map((task, tIdx) => {
                const done = isAnswered(task);
                const name = (task.type === 'mcq' && toPlainText(task.description)) || taskName(task, tIdx);
                return (
                  <li key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 60, padding: '8px 0', borderBottom: `1px solid ${C.divider}` }}>
                    {tick(done, 24)}
                    <span style={{ flex: 1, minWidth: 0, fontSize: 15, overflowWrap: 'anywhere', color: C.text }}>{name}</span>
                    <button type="button" onClick={() => show('work', steps.findIndex(s => s.task === task))} aria-label={`${done ? 'Edit' : 'Answer'}: ${name}`}
                      style={done ? { ...btnBase, background: 'none', color: C.muted, cursor: 'pointer' } : ghostBtn}>{done ? 'Edit' : 'Answer'}</button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {participants && <div style={{ marginTop: 28 }}>{participants}</div>}
      </>
    );
  }

  const saveLabel = alreadyFinal ? (unsaved ? 'Resubmit to send your changes' : 'Submitted')
    : saveState === 'failed' ? 'Not saved' : unsaved || saveState === 'saving' ? 'Saving' : started ? 'Saved' : '';

  function renderWork() {
    const busy = submitting || anyUploading;
    const answered = !atReview && active && (!active.task || isAnswered(active.task));
    const last = current >= steps.length - 1;
    return (
      <>
        <header style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 44, marginBottom: 14 }}>
          <button type="button" className="sa-item" onClick={() => show('overview')} aria-label="Close" title="Close" style={{ ...iconBtn, marginLeft: -10 }}><X weight="bold" style={{ width: 20, height: 20 }} /></button>
          {progressBar()}
          {!readOnly && !previewMode && saveLabel && (
            <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: saveState === 'failed' ? '#ef4444' : C.muted }}>
              {saveState === 'failed' ? <WarningCircle weight="duotone" style={{ width: 20, height: 20 }} /> : <CloudCheck style={{ width: 20, height: 20 }} />} {saveLabel}
            </span>
          )}
          {saveState === 'failed' && !alreadyFinal && <button type="button" onClick={() => void saveDraft()} className={btnSmClass} style={btnStyle('sec', C)}>Try again</button>}
          {isMobile && <button type="button" className="sa-item" onClick={() => setPanel('sections')} aria-label="All scenarios" style={iconBtn}><ListChecks style={{ width: 22, height: 22 }} /></button>}
        </header>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0,1fr)' : '260px minmax(0,1fr)', gap: 18, alignItems: 'start' }}>
          {!isMobile && <nav aria-label="Scenarios" className="sticky top-3" style={{ borderRadius: 12, background: C.card, padding: '12px 10px', maxHeight: 'calc(100vh - 24px)', overflowY: 'auto' }}>{sectionList}</nav>}
          <main style={{ ...card, minWidth: 0, containerType: 'inline-size' }}>
            {/* Opened pages stay mounted, so a chosen file or a running review survives moving on. */}
            {steps.map((page, at) => visited.includes(page.id) && renderStep(page, at))}
            {atReview && renderReview()}
            {submitError && (
              <p role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 0 0', fontSize: 13, color: '#ef4444' }}>
                <WarningCircle weight="duotone" style={{ width: 15, height: 15, flexShrink: 0 }} /> {submitError}
              </p>
            )}
            {previewMode && atReview && <p style={{ margin: '20px 0 0', fontSize: 13, color: C.muted }}>Preview - submissions are disabled.</p>}
            <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
              {current > 0 && <button type="button" onClick={() => show('work', current - 1)} style={ghostBtn}><ArrowLeft weight="bold" style={{ width: 16, height: 16 }} /> Back</button>}
              {atReview ? (
                <button type="button" disabled={busy || previewMode} onClick={() => (answeredCount < total ? setPanel('confirm') : void handleSubmit())} style={{ ...primaryBtn(busy || previewMode), marginLeft: 'auto', minWidth: 150 }}>
                  {submitting && <CircleNotch weight="bold" style={{ width: 16, height: 16 }} className="animate-spin" />}
                  {submitting ? 'Submitting...' : anyUploading ? 'Uploading...' : alreadyFinal ? 'Resubmit assignment' : 'Submit assignment'}
                </button>
              ) : (
                <button type="button" onClick={() => (readOnly && last ? show('overview') : show('work', current + 1))} style={{ ...(answered || readOnly ? primaryBtn() : ghostBtn), marginLeft: 'auto', minWidth: 130 }}>
                  {readOnly ? (last ? 'Return to assignment' : 'Next') : !answered ? 'Skip' : last ? 'Review and submit' : 'Continue'}
                </button>
              )}
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    // The scoped style overrides .rich-content, which otherwise pins Inter via --font-sans.
    <div ref={top} className="sa-scenario-font" style={{ fontFamily: "'Google Sans Text', 'Inter', sans-serif" }}>
      <style>{`
        .sa-scenario-font .rich-content, .sa-scenario-font .lesson-content { font-family: 'Google Sans Text', 'Inter', sans-serif; overflow-wrap: break-word; }
        .sa-scenario-font .rich-content a { color: ${C.cta}; }
        .sa-scenario-font .rich-content img, .sa-scenario-font .lesson-content img { max-width: 100%; height: auto; border-radius: 10px; }
        .sa-answer { margin-top: 20px; }
        @container (min-width: 720px) { .sa-split { display: grid; grid-template-columns: minmax(0,5fr) minmax(0,6fr); gap: 36px; align-items: start; } .sa-split > .sa-answer { margin-top: 0; } }
        .sa-item { background: none; } .sa-item:hover { background: ${C.pill} !important; }
      `}</style>

      {view === 'overview' && (
        <>
          {onBack && (
            <div className="mb-4">
              <button type="button" onClick={onBack} className={btnSmClass} style={btnStyle('sec', C)}>
                <ArrowLeft weight="bold" className="w-3.5 h-3.5"/> Assignments
              </button>
            </div>
          )}
          {renderOverview()}
        </>
      )}
      {/* Hidden, not removed: the opened tasks keep their state while the learner reads the overview. */}
      {!graded && (view === 'work' || visited.length > 0) && <div hidden={view !== 'work'}>{renderWork()}</div>}
      {view === 'done' && (
        <main style={{ minHeight: '70vh', display: 'grid', placeItems: 'center' }}>
          <section style={{ width: '100%', maxWidth: 480, padding: 36, borderRadius: 12, textAlign: 'center', background: C.card }}>
            <span style={{ width: 64, height: 64, margin: '0 auto 18px', borderRadius: '50%', display: 'grid', placeItems: 'center', background: doneGreen, color: '#ffffff' }}><Check weight="bold" style={{ width: 32, height: 32 }} /></span>
            <h1 data-step-heading tabIndex={-1} style={{ fontSize: 24, lineHeight: '32px', fontWeight: 700, color: C.text, margin: 0, outline: 'none', fontFamily: DISPLAY_FONT }}>Assignment submitted</h1>
            <p style={{ margin: '10px 0 0', fontSize: 15, color: C.muted }}>Your instructor will review your work. You can edit and resubmit until it is graded.</p>
            <div style={{ display: 'grid', gap: 10, marginTop: 24 }}>
              {onBack && <button type="button" onClick={onBack} style={primaryBtn()}>Return to assignments</button>}
              <button type="button" onClick={() => show('overview')} style={ghostBtn}>View submission</button>
            </div>
          </section>
        </main>
      )}

      {panel === 'sections' && <SidePanel C={C} label="All scenarios" onClose={() => setPanel(null)}>{sectionList}</SidePanel>}
      {panel === 'brief' && active && (
        <SidePanel C={C} label={active.scenario ? scenarioName(config.scenarios.indexOf(active.scenario)) : 'Overview'} onClose={() => setPanel(null)}>
          <div style={{ display: 'grid', gap: 26, padding: '0 10px' }}>
            {active.scenario ? renderRich(active.scenario.doc, active.scenario.description, { color: C.muted }) : renderRich(config.introDoc, config.introBody, { color: C.muted })}
            {resourceList}
          </div>
        </SidePanel>
      )}
      {panel === 'confirm' && (
        <SidePanel C={C} centered label="Submit with unanswered tasks?" onClose={() => setPanel(null)}>
          <p style={{ margin: '0 10px', fontSize: 15, color: C.muted }}>Unanswered tasks are submitted blank. You can edit and resubmit until your work is graded.</p>
          <div style={{ display: 'grid', gap: 10, margin: '20px 10px 6px' }}>
            <button type="button" onClick={() => setPanel(null)} style={primaryBtn()}>Return to review</button>
            <button type="button" onClick={() => void handleSubmit()} style={ghostBtn}>Submit anyway</button>
          </div>
        </SidePanel>
      )}
    </div>
  );
}

/** A dialog from the side of the page, or in its centre. Escape and the backdrop close it. */
function SidePanel({ label, centered, onClose, children, C }: { label: string; centered?: boolean; onClose: () => void; children: ReactNode; C: ReturnType<typeof useC> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ margin: centered ? 'auto' : '0 0 0 auto', width: centered ? 'min(420px, calc(100vw - 32px))' : 'min(440px, 100vw)', maxWidth: 'none', height: centered ? 'fit-content' : '100dvh', maxHeight: '100dvh', padding: 0, border: 'none', borderRadius: centered ? 12 : 0, background: C.card, color: C.text }}>
      <div style={{ padding: '16px 14px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <h2 style={{ fontSize: 19, lineHeight: '27px', fontWeight: 700, margin: 0, padding: '6px 10px', fontFamily: DISPLAY_FONT }}>{label}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="sa-item" style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 10, color: C.muted, cursor: 'pointer', flexShrink: 0 }}><X weight="bold" style={{ width: 18, height: 18 }} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
