import { markedChecks, missingRefs, normalizeMakeover } from '@/lib/chart-makeover';

export interface VirtualExperienceIssue {
  message: string;
  section: 'overview' | 'brief' | 'curriculum' | 'branding' | 'delivery';
}

const plainText = (value: unknown) => typeof value === 'string'
  ? value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
  : '';

const nonEmpty = (value: unknown) => typeof value === 'string' && value.trim().length > 0;

// A link learners open (dataset, solution video) is empty or a web address, never another scheme.
const webLinkOrEmpty = (value: unknown) => !nonEmpty(value) || /^https?:\/\//i.test((value as string).trim());

/**
 * Shared publish boundary for Virtual Experiences. Drafts intentionally remain permissive,
 * but published experiences must contain enough structure for the learner player to render
 * and complete them without encountering an empty or impossible mission.
 */
export function validateVirtualExperienceForPublish(config: any): VirtualExperienceIssue[] {
  const issues: VirtualExperienceIssue[] = [];
  const modules = Array.isArray(config?.modules) ? config.modules : [];

  if (!nonEmpty(config?.company)) issues.push({ section: 'overview', message: 'Add the company or organization name.' });
  if (!nonEmpty(config?.role)) issues.push({ section: 'overview', message: 'Add the learner role.' });
  if (!nonEmpty(config?.tagline)) issues.push({ section: 'overview', message: 'Add a short experience tagline.' });
  if (!webLinkOrEmpty(config?.dataset?.url)) issues.push({ section: 'overview', message: 'The dataset link must be a web address (https://...).' });
  if (!modules.length) {
    issues.push({ section: 'curriculum', message: 'Add at least one module.' });
    return issues;
  }

  modules.forEach((module: any, moduleIndex: number) => {
    const moduleLabel = `Module ${moduleIndex + 1}`;
    if (!nonEmpty(module?.title)) issues.push({ section: 'curriculum', message: `${moduleLabel} needs a title.` });
    if (!webLinkOrEmpty(module?.solutionVideo)) issues.push({ section: 'curriculum', message: `${moduleLabel}'s solution link must be a web address (https://...).` });
    const lessons = Array.isArray(module?.lessons) ? module.lessons : [];
    if (!lessons.length) {
      issues.push({ section: 'curriculum', message: `${moduleLabel} needs at least one mission.` });
      return;
    }

    lessons.forEach((lesson: any, lessonIndex: number) => {
      const lessonLabel = `${moduleLabel}, mission ${lessonIndex + 1}`;
      if (!nonEmpty(lesson?.title)) issues.push({ section: 'curriculum', message: `${lessonLabel} needs a title.` });
      const requirements = Array.isArray(lesson?.requirements) ? lesson.requirements : [];
      const hasContent = plainText(lesson?.body).length > 0 || !!lesson?.doc || nonEmpty(lesson?.videoUrl);
      if (!hasContent && !requirements.length) {
        issues.push({ section: 'curriculum', message: `${lessonLabel} needs content or at least one task.` });
      }

      requirements.forEach((req: any, reqIndex: number) => {
        const taskLabel = `${lessonLabel}, task ${reqIndex + 1}`;
        if (!nonEmpty(req?.label)) issues.push({ section: 'curriculum', message: `${taskLabel} needs a title.` });

        if (req?.type === 'mcq') {
          const options = Array.isArray(req.options) ? req.options.filter(nonEmpty) : [];
          if (options.length < 2) issues.push({ section: 'curriculum', message: `${taskLabel} needs at least two answer options.` });
          if (!nonEmpty(req.correctAnswer) || !options.includes(req.correctAnswer)) {
            issues.push({ section: 'curriculum', message: `${taskLabel} needs a valid correct answer.` });
          }
        }

        if (req?.type === 'decision') {
          const options = Array.isArray(req.options) ? req.options.filter(nonEmpty) : [];
          if (options.length < 2) issues.push({ section: 'curriculum', message: `${taskLabel} needs at least two decision options.` });
          if (!nonEmpty(req.correctAnswer) || !options.includes(req.correctAnswer)) {
            issues.push({ section: 'curriculum', message: `${taskLabel} needs a recommended path.` });
          }
        }

        if (['dashboard_critique', 'code_review', 'excel_review', 'document_review', 'chart_story', 'chart_makeover'].includes(req?.type)) {
          const minScore = req?.minScore;
          // Every AI review scores 0-100 (lib/review-target reviewMinScore), so the pass mark does too.
          if (minScore !== undefined && minScore !== null && minScore !== '' && (!Number.isFinite(Number(minScore)) || Number(minScore) < 0 || Number(minScore) > 100)) {
            issues.push({ section: 'curriculum', message: `${taskLabel} has an invalid minimum score.` });
          }
        }

        if (req?.type === 'chart_story') {
          const series = Array.isArray(req.chartSeries) ? req.chartSeries : [];
          if (series.length < 1 || series.length > 4) issues.push({ section: 'curriculum', message: `${taskLabel} needs one to four value columns.` });
          else if (!series.every(nonEmpty)) issues.push({ section: 'curriculum', message: `${taskLabel}: Name every value column.` });
          const rows = Array.isArray(req.chartRows) ? req.chartRows : [];
          if (rows.length > 12) issues.push({ section: 'curriculum', message: `${taskLabel} can have at most 12 rows of data.` });
          const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
          const values = (r: any) => [r?.value, ...(Array.isArray(r?.values) ? r.values : [])];
          if (rows.some((r: any) => !values(r).every(finite))) {
            issues.push({ section: 'curriculum', message: `${taskLabel} has a data value that is not a number.` });
          } else if (rows.some((r: any) => values(r).some((v: number) => v < 0))) {
            issues.push({ section: 'curriculum', message: `${taskLabel}: Chart values must be zero or more.` });
          }
          const labelled = rows.filter((r: any) => nonEmpty(r?.label));
          const labels = labelled.map((r: any) => r.label.trim().toLowerCase());
          if (new Set(labels).size !== labels.length) issues.push({ section: 'curriculum', message: `${taskLabel}: Row labels must be different.` });
          if (req.chartSource === 'task') {
            // The optional answer key: labels with all-zero numbers mean it was started but never filled in.
            if (labelled.length && labelled.every((r: any) => values(r).every((v: unknown) => !Number(v)))) {
              issues.push({ section: 'curriculum', message: `${taskLabel}: Enter the correct numbers, or clear the labels to review the chart only.` });
            }
          } else if (!labelled.length) {
            issues.push({ section: 'curriculum', message: `${taskLabel} needs data to chart.` });
          }
        }

        if (req?.type === 'chart_makeover') {
          const m = req.makeover;
          const tables = Array.isArray(m?.tables) ? m.tables : [];
          if (!tables.length) issues.push({ section: 'curriculum', message: `${taskLabel} needs data to chart.` });
          tables.forEach((t: any) => {
            const name = nonEmpty(t?.name) ? t.name : 'A table';
            const rows = Array.isArray(t?.rows) ? t.rows : [];
            const cols = Array.isArray(t?.columns) ? t.columns : [];
            if (!cols.length || !cols.every((c: any) => nonEmpty(c?.name))) issues.push({ section: 'curriculum', message: `${taskLabel}: Name every number column in ${name}.` });
            if (!rows.length || rows.some((r: any) => !nonEmpty(r?.label))) issues.push({ section: 'curriculum', message: `${taskLabel}: Give every row in ${name} a label.` });
            const labels = rows.map((r: any) => String(r?.label ?? '').trim().toLowerCase());
            if (new Set(labels).size !== labels.length) issues.push({ section: 'curriculum', message: `${taskLabel}: Row labels in ${name} must be different.` });
            const values = rows.flatMap((r: any) => (Array.isArray(r?.values) ? r.values : []));
            if (values.some((v: unknown) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) issues.push({ section: 'curriculum', message: `${taskLabel}: Values in ${name} must be numbers of zero or more.` });
          });
          const visuals = m?.mode === 'dash' ? (Array.isArray(m?.tiles) ? m.tiles : []) : [m?.one].filter(Boolean);
          if (!visuals.length) issues.push({ section: 'curriculum', message: `${taskLabel} needs a chart for learners to fix.` });
          if (!nonEmpty(req.description)) issues.push({ section: 'curriculum', message: `${taskLabel} needs a brief.` });
          if (m?.headline === 'pick') {
            const heads = Array.isArray(m?.heads) ? m.heads : [];
            if (heads.filter(nonEmpty).length < 2 || !nonEmpty(heads[m.right])) issues.push({ section: 'curriculum', message: `${taskLabel} needs at least two headlines and a right one.` });
          }
          if (m?.headline === 'write' && !nonEmpty(m?.point)) issues.push({ section: 'curriculum', message: `${taskLabel}: Say what a good headline says.` });
          const nm = normalizeMakeover(m);
          missingRefs(nm).forEach(msg => issues.push({ section: 'curriculum', message: `${taskLabel}: ${msg}` }));
          // With no check marked and no headline, every learner would pass without changing anything.
          if (nm.headline === 'off' && !markedChecks(nm).length) issues.push({ section: 'curriculum', message: `${taskLabel} needs at least one check to mark, or a headline.` });
        }

      });
    });
  });

  return issues;
}
