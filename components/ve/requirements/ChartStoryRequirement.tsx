'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChartBar, PaperPlaneRight, UploadSimple } from '@phosphor-icons/react';
import AiReviewLockOverlay from '@/components/AiReviewLockOverlay';
import AiReviewUpgradePrompt, { AiReviewDailyLimitNotice } from '@/components/AiReviewUpgradePrompt';
import { MailCard, type MailAttachment } from '@/components/ve/MailCard';
import { firstNameOf, workStamp } from '@/components/ve/workplace';
import { MAX_CHART_ROWS, MAX_CHART_SERIES } from '@/lib/chart';
import { ChartStudio } from '@/components/charts/ChartStudio';
import { Worksheet } from '@/components/charts/Worksheet';
import { cellsFromTable, padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { ReviewLayer, ReviewPane } from '@/components/ve/chart-story/ReviewLayer';
import { REVIEWERS } from '@/components/ve/chart-story/StoryChartView';
import { PICK, initialsOf, isStoryRow } from '@/components/ve/chart-story/shared';
import { AI_REVIEW_UPGRADE_URL } from '@/lib/ai-review-upgrade';
import { defaultStoryChart, normalizeStoryChart, storyData, type StoryAttempt, type StoryChart, type StoryReview } from '@/lib/chart-story';
import type { ChartRow } from '@/lib/course-schema';
import { applyNameTags } from '@/lib/merge-tags';
import { buildReviewNotes, isFullReport, parseReviewNotes } from '@/lib/reviewRecord';
import { sanitizeEmailContent } from '@/lib/sanitize';
import { refreshAiReviewEntitlement } from '@/lib/use-ai-review-entitlement';
import { onAccent } from '@/lib/ve-accent';
import type { RequirementProps, VeRequirementContext } from './types';
import { AiNote, TaskHeader, taskTheme } from './TaskCard';
import { tableFileCells } from '@/lib/chart-file';

/** How long the reviewers' cursors walk over the chart at the least, so the moment reads. */
const REVIEW_MS = 6500;
const NOTE_MAX = 600;

const cellText = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const isNum = (s: string | undefined) => !!s && s.trim() !== '' && Number.isFinite(Number(s));

/** Sheet rows to chart rows: every value a number (empty reads as 0 on the chart). */
function rowsOf(cells: Cells, n: number): ChartRow[] {
  return cells.filter(r => r[0]?.trim()).map(r => {
    const vals = Array.from({ length: n }, (_, k) => (isNum(r[k + 1]) ? Number(r[k + 1]) : 0));
    return n > 1 ? { label: r[0].trim(), value: vals[0], values: vals } : { label: r[0].trim(), value: vals[0] };
  });
}

/** Chart rows back to the sheet, for a saved attempt. */
function cellsOf(rows: ChartRow[], n: number): Cells {
  return rows.map(r => [r.label, ...Array.from({ length: n }, (_, k) => cellText(n > 1 ? r.values?.[k] ?? (k ? undefined : r.value) : r.value))]);
}

/** A saved attempt, if the notes hold one this task can show. */
function savedAttempt(notes: string | undefined, n: number): StoryAttempt | null {
  const rep = parseReviewNotes(notes)?.report;
  if (!isFullReport('chart_story', rep)) return null;
  // isFullReport checks the chart is an object and rows an array; each row must be usable too.
  if (!rep.rows.every(isStoryRow)) return null;
  return { chart: normalizeStoryChart(rep.chart, n), rows: rep.rows, note: typeof rep.note === 'string' ? rep.note : '', review: rep.review };
}

/** What the chart task reads from its player. The VE player passes its whole context; the
 *  assignment player builds just these, plus the assignment the work belongs to. */
export type ChartStoryContext = Pick<VeRequirementContext,
  'isDark' | 'accentColor' | 'manager' | 'studentName' | 'meEmail' | 'formId' | 'authHeader' | 'flatIdx' | 'reviewMode' | 'previewMode'
  | 'entitlement' | 'progress' | 'setProgress' | 'saveProgress' | 'currentModId' | 'currentLesId'>
  & { config: { company?: string }; assignmentId?: string };

/** AI review: chart. The learner builds one chart from a small table and sends it to the manager
 *  with a note; reviewers pin numbered comments on it. Built to the approved VeStory mockup. */
export function ChartStoryRequirement({ req, qi, rowStyle, ctx }: Omit<RequirementProps, 'ctx'> & { ctx: ChartStoryContext }) {
  const {
    isDark, accentColor, config, manager, studentName, meEmail, formId, authHeader, flatIdx, reviewMode,
    entitlement, progress, setProgress, saveProgress, currentModId, currentLesId, assignmentId, previewMode,
  } = ctx;
  const series = useMemo(() => (req.chartSeries?.length ? req.chartSeries.slice(0, MAX_CHART_SERIES) : ['Value']), [req.chartSeries]);
  const n = series.length;
  const fromTask = req.chartSource === 'task';
  const first = firstNameOf(manager.name) || manager.name;

  // Learners who bring their own data start from an empty sheet; the task's rows are then only the answer key.
  const startCells = (): Cells => (fromTask ? padCells([], n) : cellsOf(req.chartRows ?? [], n));
  const saved = useMemo(() => savedAttempt(progress[req.id]?.notes, n), [progress, req.id, n]);

  const [opening] = useState<StoryChart>(() => defaultStoryChart(n, req.chartLabel && n === 1 ? `${series[0]} by ${req.chartLabel}` : series.slice(0, 2).join(' and ')));
  // The chart as stored, so undoing everything leaves the chart as it was sent.
  const [work, setWork] = useState(() => (saved ? JSON.stringify(saved.chart) : ''));
  const chart = useMemo(() => (work ? normalizeStoryChart(JSON.parse(work), n) : opening), [work, opening, n]);
  const [cells, setCells] = useState<Cells>(() => (saved ? (fromTask ? padCells(cellsOf(saved.rows, n), n) : cellsOf(saved.rows, n)) : startCells()));
  const [note, setNote] = useState(saved?.note ?? '');
  const [review, setReview] = useState<StoryReview | null>(saved?.review ?? null);
  const [sentAt, setSentAt] = useState<number | null>(saved ? 0 : null);
  const [now, setNow] = useState(0);
  const [round, setRound] = useState(1);
  const [pin, setPin] = useState(0);
  const [error, setError] = useState('');
  const [upgradeUrl, setUpgradeUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const rows = useMemo(() => rowsOf(cells, n), [cells, n]);
  const filled = cells.filter(r => r[0]?.trim());
  const hasData = filled.some(r => r.slice(1, n + 1).some(isNum));
  const complete = filled.length >= 1 && filled.length <= 12 && filled.every(r => Array.from({ length: n }, (_, k) => r[k + 1]).every(isNum));
  const negative = rows.some(r => (r.values ?? [r.value]).some(v => v < 0));
  const names = filled.map(r => r[0].trim().toLowerCase());
  const repeated = names.some((x, i) => names.indexOf(x) !== i);
  const ready = complete && !negative && !repeated && !!note.trim();
  const hint = negative ? 'Use values of zero or more.'
    : repeated ? 'Give every row a different name.'
    : !complete && hasData ? 'Fill every number cell in the sheet before you send.' : '';

  const sent = sentAt !== null;
  const elapsed = sent && sentAt ? now - sentAt : REVIEW_MS;
  const reviewing = sent && (!review || elapsed < REVIEW_MS);
  const done = sent && !reviewing && !!review;
  const points = review?.points ?? [];

  // Repaint the progress bar while the cursors walk.
  useEffect(() => {
    if (!sent || !sentAt) return;
    const id = setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      if (ts - sentAt > REVIEW_MS && review) clearInterval(id);
    }, 120);
    return () => clearInterval(id);
  }, [sent, sentAt, review]);

  async function importFile(f: File) {
    setUploadError('');
    try {
      // Tab-separated, so quoted commas and several columns survive the table parser.
      const next = cellsFromTable((await tableFileCells(f)).map(r => r.join('\t')).join('\n'), n);
      if (!next) { setUploadError('No rows with a label and a number were found in that file.'); return; }
      setCells(next);
    } catch {
      setUploadError('That file could not be read. Try a CSV or an .xlsx file.');
    }
  }

  async function send() {
    if (!ready || sent || inFlight.current) return;
    if (!formId && !previewMode) { setError('Save this experience before sending the chart for review.'); return; }
    inFlight.current = true;
    setError(''); setUpgradeUrl('');
    const start = Date.now();
    const sentChart = chart, sentRows = rows, sentNote = note.trim().slice(0, NOTE_MAX);
    setSentAt(start); setNow(start); setReview(null); setPin(0);
    try {
      const res = await fetch('/api/chart-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          reviewTarget: { source: 'virtual_experience', contentId: formId, itemId: req.id, ...(assignmentId ? { assignmentId } : {}) },
          chart: sentChart, rows: sentRows, note: sentNote,
          // Staff previewing a step that is not saved yet: the server grades with these instead.
          ...(previewMode ? { preview: {
            label: req.label, description: req.description, chartRows: req.chartRows, chartSeries: req.chartSeries, chartLabel: req.chartLabel, chartUnit: req.chartUnit,
            chartSource: req.chartSource, chartMessage: req.chartMessage, chartChecks: req.chartChecks, minScore: req.minScore, managerName: manager.name,
          } } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json || !Array.isArray(json.points)) {
        if (res.status === 402 || json?.code === 'paid_plan_required') setUpgradeUrl(String(json?.upgradeUrl || AI_REVIEW_UPGRADE_URL));
        throw new Error(json?.error || 'The review could not run right now. Please try again in a moment. Your chart has not been lost.');
      }
      const result = json as StoryReview;
      const attempt: StoryAttempt = { chart: sentChart, rows: sentRows, note: sentNote, review: result };
      setReview(result);
      setProgress(prev => {
        const next = { ...prev, [req.id]: { completed: result.passed, notes: buildReviewNotes('chart_story', attempt, prev[req.id]?.notes) } };
        saveProgress(next, currentModId, currentLesId);
        return next;
      });
      refreshAiReviewEntitlement();
    } catch (err: any) {
      setSentAt(null);
      setError(err?.message || 'The review could not run right now. Please try again in a moment.');
    } finally {
      inFlight.current = false;
    }
  }

  const revise = () => { setSentAt(null); setReview(null); setRound(r => r + 1); setPin(0); };

  const passed = !!review?.passed;
  // The pass mark the server scores against: the step's own, or 70 when it has none.
  const passMark = req.minScore === undefined || req.minScore === null || String(req.minScore).trim() === '' || !Number.isFinite(Number(req.minScore)) ? 70 : Number(req.minScore);
  const savedScore = saved?.review?.score;
  const doneText = progress[req.id]?.completed ? (typeof savedScore === 'number' ? `Reviewed ${Math.round(savedScore)} / 100` : 'Reviewed') : null;
  const reqLine = fromTask
    ? `Build the chart from the numbers you worked out, then send it to ${first} with a short note.`
    : `Build the chart from the attached data, then send it to ${first} with a short note.`;
  const people = [{ name: manager.name, initials: initialsOf(manager.name), avatar: PICK }, ...REVIEWERS];
  const locked = entitlement.locked && !sent;
  const exhausted = !entitlement.locked && entitlement.exhausted && !sent;

  const attachments: MailAttachment[] = (req.attachments || []).map(a => ({ name: a.name, url: a.url }));
  const mailBody = req.emailBody || req.description;

  const head = [req.chartLabel || 'Label', ...series];
  const order = storyData(chart, rows, n).map(d => d.label);
  const sendable = ready && !exhausted && !reviewMode;
  const tool = (
    <>
      <ChartStudio key={round} dark={isDark} chart={chart} value={work} onChange={setWork} rows={hasData ? rows : []} series={series} label={req.chartLabel} unit={req.chartUnit} axisLine
        startOn={fromTask && round === 1 && !saved ? 'data' : 'chart'}
        sheet={onRow => <Worksheet onRow={onRow} rows={[head, ...cells]}
          edit={fromTask ? { set: setCells, max: MAX_CHART_ROWS, note: `Columns set by ${first}`, onFile: f => void importFile(f) } : undefined} />}
        sheetTools={fromTask && <>
          {uploadError && <span role="alert" className="cx-no-t">{uploadError}</span>}
          <button type="button" className="cx-ib cx-tx" onClick={() => fileRef.current?.click()}><UploadSimple size={17} aria-hidden /> Upload a file</button>
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
        </>}
        sent={sent ? {
          pane: <ReviewPane manager={manager.name} first={first} people={people} progress={Math.min(100, elapsed / REVIEW_MS * 100)} review={done ? review : null} passMark={passMark} pin={pin} setPin={setPin}
            onRevise={!passed && !reviewMode ? revise : undefined} accent={accentColor} onAccent={onAccent(accentColor)} />,
          layer: (spots, width) => <ReviewLayer spots={spots} width={width} order={order} people={reviewing ? people : []} points={done ? points : []} pin={pin} setPin={setPin} />,
        } : undefined}
        foot={<>
          <label htmlFor={`ve-story-note-${req.id}`}>Reply to {first}</label>
          {sent ? <p className="cx-bs-said">{note}</p> : (
            <div className="cx-bs-say">
              <textarea id={`ve-story-note-${req.id}`} rows={2} value={note} maxLength={NOTE_MAX} onChange={e => setNote(e.target.value)} placeholder="Write a short note to send with your chart" />
              <button type="button" className="cx-bt" onClick={send} disabled={!sendable} style={sendable ? { background: accentColor, color: onAccent(accentColor) } : undefined}>
                <PaperPlaneRight size={17} weight="fill" aria-hidden /> {round > 1 ? `Resend to ${first}` : `Send to ${first}`}
              </button>
            </div>
          )}
          {!sent && (error && !upgradeUrl ? <p role="alert" className="cx-no-t">{error}</p> : hint && <p className={negative || repeated ? 'cx-no-t' : 'cx-ch-s'}>{hint}</p>)}
        </>} />
      {!sent && exhausted && <AiReviewDailyLimitNotice accentColor={accentColor} isDark={isDark} resetsInSeconds={entitlement.resetsInSeconds} priceLabel={entitlement.priceLabel} limit={entitlement.limit} canUpgrade={entitlement.canUpgrade} upgradeUrl={entitlement.upgradeUrl} />}
      {!sent && upgradeUrl && <AiReviewUpgradePrompt accentColor={accentColor} isDark={isDark} planName={entitlement.planName} priceLabel={entitlement.priceLabel} canUpgrade={entitlement.canUpgrade} message={error} upgradeUrl={upgradeUrl} />}
    </>
  );

  return (
    <div style={rowStyle} className="px-4 sm:px-8 py-5">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {req.emailFrame && mailBody && (
          <MailCard isDark={isDark} accent={accentColor} reqId={req.id} subject={req.label || 'Chart'} sender={manager} toName={studentName} toEmail={meEmail}
            stamp={workStamp(flatIdx, qi, req.id)} bodyHtml={sanitizeEmailContent(applyNameTags(mailBody, studentName))}
            attachments={attachments.length ? attachments : undefined} company={config.company} done={!!progress[req.id]?.completed} muteArrival={reviewMode} />
        )}
        <div className="space-y-2">
          <TaskHeader t={taskTheme(isDark, accentColor)} icon={<ChartBar weight="duotone" className="w-3.5 h-3.5" />} label={`Chart - for ${first}`}
            title={req.label} description={req.emailFrame ? reqLine : req.description || reqLine} done={doneText} />
          <AiNote t={taskTheme(isDark, accentColor)} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%', maxWidth: 1120, margin: '0 auto' }}>
        {locked ? (
          <AiReviewLockOverlay locked accentColor={accentColor} isDark={isDark} planName={entitlement.planName} upgradeUrl={entitlement.upgradeUrl}
            priceLabel={entitlement.priceLabel} canUpgrade={entitlement.canUpgrade} message="Chart reviews are part of a paid plan. Upgrade to send your chart and get feedback.">
            {tool}
          </AiReviewLockOverlay>
        ) : tool}
        </div>
      </div>
    </div>
  );
}
