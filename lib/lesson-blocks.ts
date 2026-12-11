// Contract for AI-authored interactive lesson blocks.
//
// One shape, shared by every AI surface that writes into a lesson: the course/document
// generators (app/api/ai-course) and the inline "Ask AI" assistant (app/api/ai-assist ->
// components/lesson/LessonAiMenu). Before this existed each surface had its own private
// list of block types, so a node added to components/lesson/nodes/* was invisible to the
// AI until every list was updated by hand -- which is exactly how they drifted.
//
// The model returns a tree of `AiBlock`, and `buildLessonNodes` turns it into the
// ProseMirror/TipTap JSON that lesson.doc stores. Containers carry their sections in
// `parts`; a part holds either plain `body` text or nested `children` blocks, which is
// what lets the AI put a callout inside a tab or a knowledge check inside a step.
//
// DEPENDENCY-FREE (no TipTap, no @google/genai) so the server routes and the client
// editor can both import it. The Gemini schema + prompt guide live in lib/lesson-blocks-ai.

import type { LessonDoc } from '@/lib/lesson-doc';
import { resolveLessonIconKey, toolIconName } from '@/lib/lesson-icons';
import { DEFAULT_TOOL_ICONS } from '@/lib/tool-icons';
import { normalizeLessonChart, starterLessonChart } from '@/lib/lesson-chart';

/** One section of a container block (a tab, a slide, a step, an accordion section, a card). */
export interface AiBlockPart {
  /** tabs */
  label?: string;
  /** accordion, carousel, stepCards, guidedSteps */
  title?: string;
  /** timeline */
  date?: string;
  /** flipCards */
  front?: string;
  back?: string;
  /** A lib/lesson-icons key: flipCards, accordion, tabs, timeline, stepCards, guidedSteps, iconGrid. */
  icon?: string;
  /** Plain-text body, used when `children` is absent. */
  body?: string;
  /** Nested blocks, so a section can hold any other block type. */
  children?: AiBlock[];
}

export interface AiBlock {
  type?: string;
  text?: string;
  level?: number;
  items?: string[];
  variant?: string;
  /** callout: a lib/lesson-icons key. */
  icon?: string;
  /** iconGrid: "cards" or "compact". */
  style?: string;
  title?: string;
  question?: string;
  format?: string;
  options?: string[];
  correctIndex?: number;
  acceptedAnswers?: string[];
  expectedAnswer?: string;
  explanation?: string;
  language?: string;
  code?: string;
  setupSql?: string;
  setupPython?: string;
  prompt?: string;
  rows?: { cells?: string[] }[];
  parts?: AiBlockPart[];
  children?: AiBlock[];
  /** chart: one chart or two side by side, from one data table. */
  layout?: string;
  category?: string;
  unit?: string;
  series?: string[];
  data?: { label?: string; values?: number[] }[];
  charts?: AiChartPanel[];
  takeaway?: string;
}

/** One chart of a chart block: what it shows and the one setting the lesson is about. */
export interface AiChartPanel {
  caption?: string;
  chart?: string;
  axisMin?: number;
  colours?: string;
  focus?: string;
  note?: string;
  noteOn?: string;
  stacked?: boolean;
  refLine?: string;
}

/** Block types the AI may produce. Image, audio, and attachment need a real file, so they are out. */
export const AI_BLOCK_TYPES = [
  'paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'table',
  'callout', 'knowledgeCheck', 'runnableCode', 'promptBlock',
  'flipCards', 'accordion', 'tabs', 'carousel', 'timeline', 'stepCards', 'guidedSteps', 'iconGrid', 'chart',
] as const;

export type AiBlockType = typeof AI_BLOCK_TYPES[number];

// Names the model reaches for that mean an existing type. Cheaper than losing the whole
// block to the `default` case when it writes "stepper" or "flashcards".
const TYPE_ALIASES: Record<string, AiBlockType> = {
  flashcards: 'flipCards',
  flipcards: 'flipCards',
  flipCardDeck: 'flipCards',
  stepper: 'guidedSteps',
  steps: 'guidedSteps',
  guidedsteps: 'guidedSteps',
  stepcards: 'stepCards',
  icongrid: 'iconGrid',
  quiz: 'knowledgeCheck',
  knowledgecheck: 'knowledgeCheck',
  prompt: 'promptBlock',
  promptblock: 'promptBlock',
  code: 'runnableCode',
  runnablecode: 'runnableCode',
  sql: 'runnableCode',
  python: 'runnableCode',
  bulletlist: 'bulletList',
  orderedlist: 'orderedList',
  numberedList: 'orderedList',
  quote: 'blockquote',
  lessonChart: 'chart',
  barChart: 'chart',
};

const CALLOUT_VARIANTS = new Set(['note', 'tip', 'warning', 'info', 'success']);
const CHECK_FORMATS = new Set(['choice', 'fill', 'written']);
const CODE_LANGUAGES = new Set(['sql', 'python', 'javascript']);

// Depth guard for the recursive walk. The prompt asks for at most two levels of nesting;
// this only stops a malformed or adversarial response from recursing without end.
const MAX_DEPTH = 4;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const partArray = (v: unknown): AiBlockPart[] =>
  (Array.isArray(v) ? v.filter((p): p is AiBlockPart => !!p && typeof p === 'object') : []);

// An icon the AI wrote: a key from the set, or a logo of a built-in tool. The model cannot see a
// tenant's uploaded logos, so any other tool name is dropped rather than left as an empty badge.
function aiIcon(raw: unknown) {
  const value = resolveLessonIconKey(raw);
  const tool = toolIconName(value);
  return tool && !(tool in DEFAULT_TOOL_ICONS) ? '' : value;
}

const textNode = (t: string): LessonDoc => ({ type: 'text', text: t });
const paragraph = (t: string): LessonDoc => (t ? { type: 'paragraph', content: [textNode(t)] } : { type: 'paragraph' });
const listItems = (items: string[]): LessonDoc[] =>
  items.map((item) => ({ type: 'listItem', content: [paragraph(item)] }));

/**
 * The block content of one container section. Every container child in the lesson schema is
 * `block+`, so this never returns an empty array -- an empty section would make TipTap drop
 * the whole container.
 */
function sectionContent(part: AiBlockPart, depth: number): LessonDoc[] {
  const nested = buildLessonNodes(part.children, depth + 1);
  if (nested.length) return nested;
  return [paragraph(str(part.body))];
}

/** A container node built from `parts`, or null when the model sent no usable sections. */
function container(
  type: string,
  childType: string,
  parts: AiBlockPart[],
  attrsFor: (part: AiBlockPart, index: number) => Record<string, unknown>,
  depth: number,
): LessonDoc | null {
  if (!parts.length) return null;
  return {
    type,
    content: parts.map((part, i) => ({
      type: childType,
      attrs: attrsFor(part, i),
      content: sectionContent(part, depth),
    })),
  };
}

const PIE_LIKE = new Set(['pie', 'donut', 'treemap']);

/** A lessonChart node from a chart block, or null without at least two rows of numbers. Settings the
 *  model gets wrong fall back to defaults in normalizeLessonChart. */
function chartNode(b: AiBlock): LessonDoc | null {
  const cols = strArray(b.series).slice(0, 3);
  const names = cols.length ? cols : ['Value'];
  const rows = (Array.isArray(b.data) ? b.data : [])
    .map((r) => ({ label: str(r?.label), values: (Array.isArray(r?.values) ? r.values : []).map(Number) }))
    .filter((r) => r.label && r.values.length && r.values.every((v) => Number.isFinite(v) && v >= 0))
    .slice(0, 20);
  if (rows.length < 2) return null;
  const base = starterLessonChart().charts[1].spec;
  const panel = (p: AiChartPanel = {}) => {
    const type = str(p.chart) || 'column';
    return {
      caption: str(p.caption),
      stacked: p.stacked === true,
      spec: {
        ...base, type, title: str(b.title), axisMin: Number(p.axisMin) || 0, colours: str(p.colours) || 'one', focus: str(p.focus),
        note: str(p.note), noteOn: str(p.noteOn), refLine: str(p.refLine) || 'none', legend: names.length > 1,
        ...(PIE_LIKE.has(type) ? { colours: 'rainbow', labels: true, legend: type !== 'treemap' } : {}),
      },
    };
  };
  const panels = (Array.isArray(b.charts) ? b.charts : []).slice(0, 2).map(panel);
  const first = panels[0] ?? panel();
  return {
    type: 'lessonChart',
    attrs: {
      chart: normalizeLessonChart({
        layout: str(b.layout) === 'one' || panels.length < 2 ? 'one' : 'two',
        table: { id: 't0', name: 'Data', cat: str(b.category) || 'Category', columns: names.map((name) => ({ name, unit: str(b.unit) })),
          rows: rows.map((r) => ({ label: r.label, values: names.map((_, j) => r.values[j] ?? 0) })) },
        charts: [first, panels[1] ?? { ...first, caption: '' }],
        takeaway: str(b.takeaway),
      }),
    },
  };
}

/** A table node: the first row becomes the header row. */
function tableNode(rows: { cells?: string[] }[]): LessonDoc | null {
  const grid = rows
    .map((row) => (Array.isArray(row?.cells) ? row.cells.map((c) => str(c)) : []))
    .filter((cells) => cells.length);
  if (!grid.length) return null;
  const width = Math.max(...grid.map((cells) => cells.length));
  return {
    type: 'table',
    content: grid.map((cells, rowIndex) => ({
      type: 'tableRow',
      content: Array.from({ length: width }, (_, col) => ({
        type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
        content: [paragraph(cells[col] ?? '')],
      })),
    })),
  };
}

/**
 * Turn an AI block list into lesson (ProseMirror) nodes. Unknown types and blocks with
 * nothing usable in them are dropped rather than emitted empty, so a partial response
 * still produces a valid document.
 */
export function buildLessonNodes(blocks: unknown, depth = 0): LessonDoc[] {
  if (!Array.isArray(blocks) || depth > MAX_DEPTH) return [];

  const nodes: LessonDoc[] = [];
  for (const raw of blocks) {
    if (!raw || typeof raw !== 'object') continue;
    const b = raw as AiBlock;
    const rawType = str(b.type);
    const type = (AI_BLOCK_TYPES as readonly string[]).includes(rawType)
      ? rawType
      : TYPE_ALIASES[rawType] ?? TYPE_ALIASES[rawType.toLowerCase()] ?? '';
    const parts = partArray(b.parts);
    const text = str(b.text);
    const title = str(b.title);

    switch (type) {
      case 'paragraph': {
        if (text) nodes.push(paragraph(text));
        break;
      }
      case 'heading': {
        if (!text) break;
        const level = Math.min(4, Math.max(2, Number(b.level) || 4));
        nodes.push({ type: 'heading', attrs: { level }, content: [textNode(text)] });
        break;
      }
      case 'bulletList':
      case 'orderedList': {
        const items = strArray(b.items);
        if (items.length) nodes.push({ type, content: listItems(items) });
        break;
      }
      case 'blockquote': {
        if (text) nodes.push({ type: 'blockquote', content: [paragraph(text)] });
        break;
      }
      case 'table': {
        const table = tableNode(Array.isArray(b.rows) ? b.rows : []);
        if (table) nodes.push(table);
        break;
      }
      case 'callout': {
        const variant = CALLOUT_VARIANTS.has(str(b.variant)) ? str(b.variant) : 'note';
        const body = buildLessonNodes(b.children, depth + 1);
        if (!title && !text && !body.length) break;
        nodes.push({
          type: 'callout',
          attrs: { variant, title, icon: aiIcon(b.icon) },
          content: body.length ? body : [paragraph(text)],
        });
        break;
      }
      case 'knowledgeCheck': {
        const question = str(b.question);
        if (!question) break;
        const format = CHECK_FORMATS.has(str(b.format)) ? str(b.format) : 'choice';
        const options = strArray(b.options);
        const accepted = strArray(b.acceptedAnswers);
        if (format === 'choice' && options.length < 2) break;
        const correctIndex = Number(b.correctIndex ?? 0);
        nodes.push({
          type: 'knowledgeCheck',
          attrs: {
            question,
            format,
            options: format === 'choice' ? options : [],
            correctIndex: correctIndex >= 0 && correctIndex < options.length ? correctIndex : 0,
            acceptedAnswers: format === 'fill' ? accepted : [],
            expectedAnswer: format === 'written' ? str(b.expectedAnswer) : '',
            explanation: str(b.explanation),
          },
        });
        break;
      }
      case 'runnableCode': {
        const language = CODE_LANGUAGES.has(str(b.language)) ? str(b.language) : 'sql';
        const code = str(b.code);
        if (!code) break;
        nodes.push({
          type: 'runnableCode',
          attrs: { language, code, setupSql: str(b.setupSql), setupPython: str(b.setupPython) },
        });
        break;
      }
      case 'promptBlock': {
        const prompt = str(b.prompt) || text;
        if (!prompt) break;
        nodes.push({
          type: 'promptBlock',
          attrs: { title: title || 'Try this prompt', prompt, showChatGpt: true, showClaude: true },
        });
        break;
      }
      case 'flipCards': {
        const cards = parts
          .map((p) => ({ front: str(p.front) || str(p.title), back: str(p.back) || str(p.body), icon: aiIcon(p.icon) || 'none' }))
          .filter((c) => c.front && c.back);
        if (cards.length) {
          nodes.push({
            type: 'flipCardDeck',
            content: cards.map((c) => ({ type: 'flipCard', attrs: { front: c.front, back: c.back, icon: c.icon } })),
          });
        }
        break;
      }
      case 'accordion': {
        const node = container('accordion', 'accordionItem', parts,
          (p) => ({ title: str(p.title) || str(p.label), icon: aiIcon(p.icon), open: false }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'tabs': {
        const node = container('tabs', 'tabPanel', parts,
          (p, i) => ({ label: str(p.label) || str(p.title) || `Tab ${i + 1}`, icon: aiIcon(p.icon) }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'carousel': {
        const node = container('carousel', 'carouselSlide', parts,
          (p) => ({ title: str(p.title) || str(p.label) }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'timeline': {
        const node = container('timeline', 'timelineEntry', parts,
          (p) => ({ date: str(p.date), title: str(p.title) || str(p.label), icon: aiIcon(p.icon) }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'stepCards': {
        const node = container('stepCards', 'stepCard', parts,
          (p) => ({ title: str(p.title) || str(p.label), icon: aiIcon(p.icon), highlightTitle: '', highlightBody: '' }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'guidedSteps': {
        const node = container('stepper', 'step', parts,
          (p) => ({ title: str(p.title) || str(p.label), icon: aiIcon(p.icon) }), depth);
        if (node) nodes.push(node);
        break;
      }
      case 'iconGrid': {
        const items = parts
          .map((p) => ({ icon: aiIcon(p.icon), title: str(p.title) || str(p.label), text: str(p.body) }))
          .filter((item) => item.title);
        const style = str(b.style) === 'compact' ? 'compact' : 'cards';
        if (items.length) {
          nodes.push({
            type: 'iconGrid',
            // Compact rows read best two across; cards fill three, or two for an even pair or four.
            attrs: { title, style, columns: style === 'compact' || items.length === 2 || items.length === 4 ? '2' : '3' },
            content: items.map((attrs) => ({ type: 'iconGridItem', attrs })),
          });
        }
        break;
      }
      case 'chart': {
        const chart = chartNode(b);
        if (chart) nodes.push(chart);
        break;
      }
      default:
        break;
    }
  }
  return nodes;
}

/** Wrap AI blocks as a whole lesson document, for the course/document generators. */
export function buildLessonDoc(blocks: unknown): LessonDoc {
  const content = buildLessonNodes(blocks);
  return { type: 'doc', content: content.length ? content : [paragraph('')] };
}

/** Short human label for a block, used by the assistant preview. */
export function blockLabel(type: string | undefined): string {
  switch (str(type)) {
    case 'callout': return 'Callout';
    case 'knowledgeCheck': case 'quiz': return 'Knowledge check';
    case 'runnableCode': case 'code': case 'sql': case 'python': return 'Code playground';
    case 'promptBlock': case 'prompt': return 'AI prompt';
    case 'flipCards': case 'flashcards': return 'Flip cards';
    case 'accordion': return 'Collapsible sections';
    case 'tabs': return 'Tabs';
    case 'carousel': return 'Carousel';
    case 'timeline': return 'Timeline';
    case 'stepCards': return 'Step cards';
    case 'iconGrid': return 'Icon grid';
    case 'guidedSteps': case 'stepper': case 'steps': return 'Guided steps';
    case 'table': return 'Table';
    case 'chart': case 'lessonChart': return 'Chart';
    case 'heading': return 'Heading';
    case 'bulletList': case 'orderedList': return 'List';
    case 'blockquote': return 'Quote';
    default: return 'Text';
  }
}
