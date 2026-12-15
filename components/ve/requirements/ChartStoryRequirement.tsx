'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowBendUpLeft, ChartBar, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import AiReviewLockOverlay from '@/components/AiReviewLockOverlay';
import AiReviewUpgradePrompt, { AiReviewDailyLimitNotice } from '@/components/AiReviewUpgradePrompt';
import { MailCard, type MailAttachment } from '@/components/ve/MailCard';
import { firstNameOf, workStamp } from '@/components/ve/workplace';
import { MAX_CHART_SERIES } from '@/lib/chart';
import { DataTab, cellsFromTable, padCells, type Cells } from '@/components/ve/chart-story/DataTab';
import { ChartTypeMenu, ReportFrame, menuBg, reportLook } from '@/components/ve/chart-story/VizPane';
import { PBFONT, workspaceTheme } from '@/components/ve/makeover/shared';
import { REVIEWERS, StoryChartView } from '@/components/ve/chart-story/StoryChartView';
import { PICK, initialsOf, isStoryRow, storyTheme, useCloseOutside } from '@/components/ve/chart-story/shared';
import { AI_REVIEW_UPGRADE_URL } from '@/lib/ai-review-upgrade';
import { REVIEW_TOPICS, defaultStoryChart, nextSelection, normalizeStoryChart, storyInk, type StoryAttempt, type StoryChart, type StoryReview } from '@/lib/chart-story';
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
  const t = storyTheme(isDark, accentColor);
  const ink = useMemo(() => storyInk(isDark, t.surface), [isDark, t.surface]);

  // Learners who bring their own data start from an empty sheet; the task's rows are then only the answer key.
  const startCells = (): Cells => (fromTask ? padCells([], n) : cellsOf(req.chartRows ?? [], n));
  const saved = useMemo(() => savedAttempt(progress[req.id]?.notes, n), [progress, req.id, n]);

  const [chart, setChartState] = useState<StoryChart>(() => saved?.chart ?? defaultStoryChart(n, req.chartLabel && n === 1 ? `${series[0]} by ${req.chartLabel}` : series.slice(0, 2).join(' and ')));
  const [cells, setCells] = useState<Cells>(() => (saved ? (fromTask ? padCells(cellsOf(saved.rows, n), n) : cellsOf(saved.rows, n)) : startCells()));
  const [note, setNote] = useState(saved?.note ?? '');
  const [review, setReview] = useState<StoryReview | null>(saved?.review ?? null);
  const [sentAt, setSentAt] = useState<number | null>(saved ? 0 : null);
  const [now, setNow] = useState(0);
  const [round, setRound] = useState(1);
  // Learners who enter their own numbers work in two steps: the sheet, then the chart.
  const [step, setStep] = useState<'data' | 'design'>(fromTask && !saved ? 'data' : 'design');
  // Where the Visualize menu opens: under the button pinned to the sheet's last row.
  const [visAt, setVisAt] = useState<{ x: number; y: number } | null>(null);
  const visRef = useCloseOutside<HTMLDivElement>(!!visAt, () => setVisAt(null));
  // The menu is placed on the screen, so it closes when the page scrolls away from the button.
  useEffect(() => {
    if (!visAt) return;
    const close = () => setVisAt(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [visAt]);
  const [sel, setSel] = useState<string | null>(null);
  // As in Excel, a click on anything but a mark drops the selection; the ribbon and the chart's
  // own panels (data-keep-sel) act on it, so clicks there keep it.
  useEffect(() => {
    if (!sel) return;
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest?.('[data-region], [data-keep-sel]')) setSel(null); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [sel]);
  const [pin, setPin] = useState(0);
  const [error, setError] = useState('');
  const [upgradeUrl, setUpgradeUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploaded, setUploaded] = useState(false);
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

  const setChart = (patch: Partial<StoryChart>) => { if (!sent) setChartState(c => ({ ...c, ...patch })); };

  const source = fromTask
    ? { label: 'Your own data', menuLabel: 'Type or paste', sub: 'Into the sheet', reset: () => setCells(startCells()) }
    : { label: `${first}'s file${req.chartFileName ? `, ${req.chartFileName}` : ''}`, menuLabel: `${first}'s file`, sub: req.chartFileName || 'The data you were sent', reset: () => setCells(startCells()) };

  async function importFile(f: File): Promise<boolean> {
    setUploadError('');
    try {
      // Tab-separated, so quoted commas and several columns survive the table parser.
      const next = cellsFromTable((await tableFileCells(f)).map(r => r.join('\t')).join('\n'), n);
      if (!next) { setUploadError('No rows with a label and a number were found in that file.'); return false; }
      setCells(next);
      setSel(null);
      return true;
    } catch {
      setUploadError('That file could not be read. Try a CSV or an .xlsx file.');
      return false;
    }
  }

  async function send() {
    if (!ready || sent || inFlight.current) return;
    if (!formId && !previewMode) { setError('Save this experience before sending the chart for review.'); return; }
    inFlight.current = true;
    setError(''); setUpgradeUrl('');
    const start = Date.now();
    const sentChart = chart, sentRows = rows, sentNote = note.trim().slice(0, NOTE_MAX);
    setSentAt(start); setNow(start); setReview(null); setSel(null); setPin(0);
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

  const revise = () => { setSentAt(null); setReview(null); setRound(r => r + 1); setPin(0); setStep('design'); };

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

  // Learners who enter their own numbers work in two steps, each with the room to itself: the sheet,
  // where Visualize (at the corner of the data, as Excel's Quick Analysis) picks a chart type and moves on,
  // then the chart with its ribbon.
  const withSheet = fromTask && !sent;
  const onData = withSheet && step === 'data';
  const pb = workspaceTheme(isDark), look = reportLook(isDark);
  const stepBtn = (k: 'data' | 'design', n: number, label: string) => (
    <button type="button" role="tab" aria-selected={step === k} onClick={() => setStep(k)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px 0 6px', borderRadius: 99, border: 0, background: step === k ? t.subtle : 'transparent', color: step === k ? t.text : t.muted, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
      <span style={{ width: 22, height: 22, borderRadius: '50%', background: step === k ? PICK : t.subtle, color: step === k ? '#ffffff' : t.muted, fontSize: 12, lineHeight: '22px', textAlign: 'center' }}>{n}</span>{label}
    </button>
  );
  const tool = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {withSheet && (
        <div role="tablist" aria-label="Chart task steps" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {stepBtn('data', 1, 'Data')}
          <span aria-hidden="true" style={{ width: 28, borderTop: `2px dashed ${t.line}` }} />
          {stepBtn('design', 2, 'Design')}
        </div>
      )}
      {onData ? (
        // The sheet as Power BI's Enter data window, on the report canvas.
        <div style={{ padding: 18, borderRadius: 8, background: look.canvas, ...(isDark ? {} : { boxShadow: '0 8px 32px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)' }) }}>
          <div style={{ maxWidth: 600, margin: '0 auto', boxSizing: 'border-box', padding: '18px 20px 20px', borderRadius: 6, background: t.surface, boxShadow: look.pageShadow }}>
            <p style={{ margin: '0 0 12px', fontFamily: PBFONT, fontSize: 18, fontWeight: 600, color: pb.text }}>Enter data</p>
            <DataTab t={t} cells={cells} setCells={setCells} series={series} labelName={req.chartLabel || 'Label'} setSel={setSel}
              source={source} uploaded={uploaded} setUploaded={setUploaded} onUpload={importFile} uploadError={uploadError} lockedBy={first}
              corner={hasData ? (
                <button type="button" onMouseDown={e => e.stopPropagation()}
                  onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setVisAt(at => (at ? null : { x: r.right, y: r.bottom })); }}
                  aria-haspopup="menu" aria-expanded={!!visAt}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 8, border: 0, background: t.accent, color: onAccent(t.accent), fontSize: 12.5, fontWeight: 700, boxShadow: '0 4px 12px rgba(0,0,0,.18)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <ChartBar weight="bold" size={14} aria-hidden /> Visualize
                </button>
              ) : undefined} />
          </div>
        </div>
      ) : (
        <ReportFrame t={t} ink={ink} chart={chart} setChart={setChart} sel={sel} labels={rows.map(r => r.label)} series={series} building={!sent}
          {...(withSheet ? { onData: () => setStep('data') } : {})}>
          <StoryChartView t={t} ink={ink} chart={chart} rows={rows} series={series} hasData={hasData} sel={sel}
            onPick={sent ? undefined : r => setSel(s => nextSelection(s, r))} sent={sent} done={done} passed={passed}
            points={points} pin={pin} setPin={setPin} cursors={reviewing ? people : []}
            engine="makeover" labelName={req.chartLabel} unit={req.chartUnit} onBlank={() => setSel(null)} />
        </ReportFrame>
      )}
      {!onData && (<>
      <div>
        <label htmlFor={`ve-story-note-${req.id}`} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontSize: 13, fontWeight: 600, color: t.muted }}>
          <ArrowBendUpLeft weight="bold" size={15} aria-hidden /> Reply to {first}
        </label>
        <textarea id={`ve-story-note-${req.id}`} rows={3} value={note} maxLength={NOTE_MAX} onChange={e => setNote(e.target.value)} disabled={sent}
          placeholder="Write a short note to send with your chart"
          style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1px solid ${t.fieldLine}`, background: t.surface, color: t.text, fontSize: 14, lineHeight: 1.5, resize: 'vertical' }} />
      </div>
      {!sent && (
        <>
          {exhausted && <AiReviewDailyLimitNotice accentColor={accentColor} isDark={isDark} resetsInSeconds={entitlement.resetsInSeconds} priceLabel={entitlement.priceLabel} limit={entitlement.limit} canUpgrade={entitlement.canUpgrade} upgradeUrl={entitlement.upgradeUrl} />}
          {upgradeUrl && <AiReviewUpgradePrompt accentColor={accentColor} isDark={isDark} planName={entitlement.planName} priceLabel={entitlement.priceLabel} canUpgrade={entitlement.canUpgrade} message={error} upgradeUrl={upgradeUrl} />}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 12 }}>
            {error && !upgradeUrl && <p role="alert" style={{ margin: 0, marginRight: 'auto', fontSize: 12.5, fontWeight: 600, color: t.bad }}>{error}</p>}
            {!error && hint && <p style={{ margin: 0, marginRight: 'auto', fontSize: 12.5, color: negative || repeated ? t.bad : t.muted }}>{hint}</p>}
            <button type="button" onClick={send} disabled={!ready || exhausted || reviewMode} aria-disabled={!ready}
              style={{ height: 46, padding: '0 24px', borderRadius: 12, border: 0, background: t.accent, color: onAccent(t.accent), fontSize: 14, fontWeight: 700, opacity: ready && !exhausted ? 1 : 0.45, cursor: ready ? 'pointer' : 'not-allowed' }}>
              {round > 1 ? `Resend to ${first}` : `Send to ${first}`}
            </button>
          </div>
        </>
      )}
      </>)}
      {onData && visAt && (
        <div ref={visRef} data-keep-sel style={{ position: 'fixed', zIndex: 70, top: visAt.y + 6, left: Math.max(8, Math.min(visAt.x - 560, window.innerWidth - 568)), width: 'min(560px, calc(100vw - 16px))', boxSizing: 'border-box', padding: 12, borderRadius: 8, background: menuBg(t), boxShadow: '0 14px 40px rgba(0,0,0,.22)' }}>
          <p style={{ margin: '2px 4px 8px', fontFamily: PBFONT, fontSize: 12.5, fontWeight: 600, color: pb.sub }}>Pick a chart to start from. You can change it in the next step.</p>
          <ChartTypeMenu t={t} two={chart.show.length > 1}
            onPick={(type, stacked) => { setChart({ type, stacked }); setVisAt(null); setStep('design'); }} />
        </div>
      )}
    </div>
  );

  return (
    <div style={rowStyle} className="px-4 sm:px-8 py-5">
      <style>{'.ve-story-cell:focus,.ve-story-cell:focus-visible{outline:2px solid #3E93FF!important;outline-offset:-2px}@keyframes ve-story-in{from{opacity:0;transform:translateY(6px)}}'}</style>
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

        {/* The strips, ribbon, chart and note share one centred column so their edges line up. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%', maxWidth: 960, margin: '0 auto' }}>
        {reviewing && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 14, background: t.subtle }} role="status">
            <span style={{ flex: 1, minWidth: 180, fontSize: 13.5, fontWeight: 600, color: t.text }}>{first} and three reviewers are looking at your chart</span>
            <span style={{ flex: '0 0 120px', height: 6, borderRadius: 99, background: t.surface, overflow: 'hidden' }}>
              <span style={{ display: 'block', width: `${Math.min(100, elapsed / REVIEW_MS * 100).toFixed(1)}%`, height: '100%', background: t.accent }} />
            </span>
          </div>
        )}

        {done && review && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 16px', borderRadius: 14, background: t.subtle, animation: 've-story-in .4s both' }}>
            <div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <p style={{ margin: 0, fontSize: 13, color: t.muted }}><span style={{ fontWeight: 700, color: t.text }}>{manager.name}</span>, after 5 seconds</p>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99, background: t.surface, color: review.read.landed ? t.ok : t.bad, fontSize: 12, fontWeight: 700 }}>
                    {review.read.landed ? <CheckCircle weight="fill" size={14} aria-hidden /> : <WarningCircle weight="fill" size={14} aria-hidden />}
                    {review.read.landed ? 'Message landed' : 'Message missed'}
                  </span>
                </div>
                <p style={{ margin: 0, padding: '10px 14px', borderRadius: 12, background: t.surface, fontSize: 14, lineHeight: 1.55, color: t.body }}>{review.read.said}</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {REVIEW_TOPICS.map(g => {
                const mine = points.filter(p => p.topic === g.value);
                if (!mine.length) return null;
                const good = mine.every(p => p.ok);
                const on = points[Math.min(pin, points.length - 1)]?.topic === g.value;
                return (
                  <button key={g.value} type="button" onClick={() => setPin(points.indexOf(mine[0]))} aria-pressed={on}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px', borderRadius: 99, border: 0, background: on ? t.surface : 'transparent', color: t.text, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: g.color }} />{g.label}
                    <span style={{ fontSize: 12, fontWeight: 700, color: good ? t.ok : t.bad }}>{good ? 'Good' : 'Fix'}</span>
                  </button>
                );
              })}
            </div>
            {/* The score against the pass mark, so a learner who has not passed knows what it takes. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <p style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: t.text }}>
                {passed ? <CheckCircle weight="fill" size={16} color={t.ok} aria-hidden /> : <WarningCircle weight="fill" size={16} color={t.bad} aria-hidden />}
                <span><span style={{ fontWeight: 700 }}>Score {Math.round(review.score)} / 100.</span> {passed ? 'Passed.' : `You need ${passMark} to finish this task.`}</span>
              </p>
              {!passed && !reviewMode && (
                <button type="button" onClick={revise}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 38, padding: '0 16px', borderRadius: 12, border: 0, background: t.accent, color: onAccent(t.accent), fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
                  <ArrowBendUpLeft weight="bold" size={15} aria-hidden /> Revise and resend
                </button>
              )}
            </div>
          </div>
        )}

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
