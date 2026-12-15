// What still needs fixing in a course before learners can take it. Shared by the course editor
// (amber flags on each outline row, the publish readiness list) and the dashboard's Publish
// switch, so a course is judged the same way wherever it is published.
//
// Drafts may be incomplete; these checks decide only whether a course is ready to publish.

import { compareCardFilled } from '@/lib/compare';
import { answerCheckGaps } from '@/lib/answer-check';
import { itemNamesFor } from '@/lib/course-quizzes';
import { chartSettings, fixPasses, parseFixRules, splitLabels } from '@/lib/chart-questions';

export interface CourseIssue {
  /** The outline item the issue belongs to. */
  id: string;
  /** Short flag for the outline row, e.g. "Needs a title". */
  flag: string;
  /** Full sentence for the readiness list, e.g. "Q4 has no correct answer". */
  message: string;
}

const nonEmpty = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

const CHOICE_TYPES = ['multiple_choice', 'image_choice', 'code'];
const REVIEW_TYPES = ['code_review', 'excel_review', 'dashboard_critique', 'document_review', 'written_response'];

/** Items that are graded, in course order: these are numbered Q1, Q2 ... for learners. */
export function isNumberedQuestion(q: any): boolean {
  return !!q && !q.lessonOnly && !q.isSection && !q.isDownloads && !q.isLinkedInShare;
}

/** Q-number for every item (0 for items that are not questions), matching the learner's numbering. */
export function questionNumbers(questions: any[]): number[] {
  let n = 0;
  return (questions || []).map(q => (isNumberedQuestion(q) ? ++n : 0));
}

/**
 * Issues for one outline item. `qNo` names it in the messages: a Q-number (0 when it is not a
 * question), or a name such as "Quiz 1, Q2" or "Project 1".
 */
export function itemIssues(q: any, qNo: number | string = 0): CourseIssue[] {
  const id = String(q?.id ?? '');
  const out: CourseIssue[] = [];
  const add = (flag: string, message: string) => out.push({ id, flag, message });

  if (q?.isSection) {
    if (!nonEmpty(q.sectionTitle)) add('Needs a name', 'A module has no name');
    return out;
  }
  if (q?.lessonOnly) {
    if (!nonEmpty(q.lesson?.title)) add('Needs a title', 'A lesson has no title');
    return out;
  }
  if (q?.isDownloads) {
    const items: any[] = Array.isArray(q.downloadItems) ? q.downloadItems : [];
    if (!items.length) add('No files', 'A downloads page has no files');
    else if (items.some(i => !nonEmpty(i?.title))) add('Item needs a name', 'A downloads item has no name');
    else if (items.some(i => (i?.type === 'link' ? !nonEmpty(i?.linkUrl) : !nonEmpty(i?.fileUrl)))) add('Missing a file', 'A downloads item has no file or link');
    return out;
  }
  if (q?.isLinkedInShare) return out;

  const type = q?.type ?? 'multiple_choice';
  const name = typeof qNo === 'string' ? (qNo || 'A question') : qNo > 0 ? `Q${qNo}` : 'A question';
  if (!nonEmpty(q?.question)) add('No question text', `${name} has no question text`);
  const negative = (r: any) => Number(r?.value) < 0 || (Array.isArray(r?.values) && r.values.some((v: unknown) => Number(v) < 0));
  // Charts with several series: 2-4 named series, and no pie or donut (they show one series).
  const seriesIssues = (types: unknown[]) => {
    if (!Array.isArray(q.chartSeries)) return;
    const names = q.chartSeries.map((s: unknown) => String(s ?? '').trim());
    if (names.length < 2 || names.length > 4) add('Series count', `${name} needs two to four series, or one`);
    else if (names.some((s: string) => !s) || new Set(names).size < names.length) add('Series name', `${name} needs a different name for each series`);
    if (types.some(t => t === 'pie' || t === 'donut')) add('Pie with series', `${name} uses a pie or donut chart, which shows one series only`);
  };

  if (CHOICE_TYPES.includes(type)) {
    const options: unknown[] = Array.isArray(q.options) ? q.options : [];
    const filled = options.filter(nonEmpty);
    // Most important first: the row shows only the first flag.
    if (!nonEmpty(q.correctAnswer) || !filled.includes(q.correctAnswer)) add('No correct answer', `${name} has no correct answer`);
    if (filled.length < 2) add('Needs two options', `${name} needs at least two answer options`);
    if (options.length > filled.length) add('Empty option', `${name} has an empty answer option`);
  } else if (type === 'fill_blank') {
    if (!nonEmpty(q.correctAnswer)) add('No accepted answer', `${name} has no accepted answer`);
  } else if (type === 'arrange') {
    const items: unknown[] = Array.isArray(q.options) ? q.options : [];
    if (items.filter(nonEmpty).length < 2) add('Needs two items', `${name} needs at least two items to order`);
    if (items.some(i => !nonEmpty(i))) add('Empty item', `${name} has an empty item`);
  } else if (type === 'image') {
    const images: unknown[] = Array.isArray(q.optionImages) ? q.optionImages : [];
    if (images.filter(nonEmpty).length < 2) add('Needs two images', `${name} needs at least two images`);
  } else if (type === 'compare') {
    const cards: any[] = Array.isArray(q.compareCards) ? q.compareCards : [];
    if (!cards.some(c => c?.id === q.correctAnswer)) add('No correct answer', `${name} has no correct card`);
    if (cards.length < 2) add('Needs two cards', `${name} needs at least two cards to pick from`);
    else if (cards.some(c => !compareCardFilled(q.compareKind ?? 'code', c ?? {}))) add('Empty card', `${name} has an empty card`);
    if (q.compareKind === 'chart') {
      const rows: any[] = Array.isArray(q.compareChartData) ? q.compareChartData : [];
      if (rows.filter(r => String(r?.label ?? '').trim()).length < 2) add('Needs chart data', `${name} needs at least two rows of chart data`);
      const copies = (Array.isArray(q.compareCards) ? q.compareCards : []).flatMap((c: any) => (Array.isArray(c?.chart?.data) ? c.chart.data : []));
      if ([...rows, ...copies].some(negative)) add('Negative value', `${name} has a negative value, which the chart cannot draw`);
      seriesIssues(cards.map(c => c?.chart?.type));
    }
  } else if (type === 'chart_fix' || type === 'chart_find') {
    const rows: any[] = (Array.isArray(q.chart?.data) ? q.chart.data : []).filter((r: any) => String(r?.label ?? '').trim());
    const labels = rows.map(r => String(r.label).trim());
    if (rows.length < 2) add('Needs chart data', `${name} needs at least two rows of chart data`);
    else if (new Set(labels).size < labels.length) add('Repeated label', `${name} has two rows with the same label`);
    if (rows.some(negative)) add('Negative value', `${name} has a negative value, which the chart cannot draw`);
    const rules = parseFixRules(q.correctAnswer);
    seriesIssues(type === 'chart_fix' ? [q.chart?.type, ...rules.types] : [q.chart?.type]);
    if (type === 'chart_fix') {
      if (!rules.types.length) add('No chart type', `${name} has no chart type that counts as fixed`);
      else if (q.chart && fixPasses(rules, chartSettings(q.chart))) add('Nothing to fix', `${name} starts with a chart that already counts as fixed`);
    } else {
      const right = splitLabels(q.correctAnswer);
      if (!right.length || right.some(l => !labels.includes(l))) add('No correct answer', `${name} has no correct bar or point marked`);
    }
  } else if (type === 'answer_check') {
    for (const gap of answerCheckGaps(q)) add('Not finished', `${name} ${gap}`);
  } else if (REVIEW_TYPES.includes(type)) {
    const rubric: unknown[] = Array.isArray(q.rubric) ? q.rubric : [];
    if (!rubric.some(nonEmpty)) add('No rubric', `${name} has no rubric for the AI review`);
  }
  return out;
}

/** Every issue in a course, in outline order. Empty means it is ready to publish. */
export function courseIssues(config: any): CourseIssue[] {
  const out: CourseIssue[] = [];
  if (!nonEmpty(config?.title) || /^untitled (course|event|webinar|survey)$/i.test(String(config?.title).trim())) {
    out.push({ id: '', flag: 'Needs a title', message: 'The course needs a title' });
  }
  const questions: any[] = Array.isArray(config?.questions) ? config.questions : [];
  if (!questions.some(q => !q?.isSection)) out.push({ id: '', flag: 'No content', message: 'Add at least one lesson or question' });
  // Items are named as the editor and the player show them: by quiz, project or lab.
  const names = itemNamesFor(questions);
  let moduleNo = 0;
  questions.forEach((q, i) => {
    if (q?.isSection) moduleNo += 1;
    // One line per item (its most important issue); fixing it reveals the next, as on its row.
    const first = itemIssues(q, names[i])[0];
    if (!first) return;
    const where = moduleNo > 0 && !q?.isSection ? `Module ${moduleNo}: ` : '';
    out.push({ ...first, message: where ? `${where}${first.message.replace(/^A /, 'a ')}` : first.message });
  });
  return out;
}
