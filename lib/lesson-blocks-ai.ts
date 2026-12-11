

// Neutral response schema + prompt guide for the AI block contract in lib/lesson-blocks.
//
// Split from the client-side converter to keep generation contracts together. The course/document
// generators and the inline "Ask AI" assistant -- share the guide, so adding a lesson node
// to the library means editing ONE list here instead of hunting through prompt strings.
//
// The guide describes authoring intent while the shared AI layer validates the JSON contract.

import { LESSON_ICON_KEYS } from '@/lib/lesson-icons';
import { DEFAULT_TOOL_ICONS } from '@/lib/tool-icons';

/**
 * Every interactive block the AI can author, with its exact JSON shape and when to use it.
 * Keep in step with AI_BLOCK_TYPES + buildLessonNodes in lib/lesson-blocks.
 */
export const LESSON_BLOCK_GUIDE = `BLOCK LIBRARY -- a lesson is an ordered array of these blocks.

Text and layout:
- paragraph: {"type":"paragraph","text":"..."}
- heading: {"type":"heading","level":4,"text":"Sub-section title"}
- bulletList: {"type":"bulletList","items":["point 1","point 2"]}
- orderedList: {"type":"orderedList","items":["first","second"]}
- blockquote: {"type":"blockquote","text":"A standout rule or tip"}
- table: {"type":"table","rows":[{"cells":["Column A","Column B"]},{"cells":["value","value"]}]} -- the first row is the header. Use for comparisons and reference grids.

Interactive blocks (this is what makes the lesson worth reading on screen):
- callout: {"type":"callout","variant":"note|tip|warning|info|success","title":"Short label","text":"..."} -- highlight a rule, a pitfall, or why this matters.
- flipCards: {"type":"flipCards","parts":[{"front":"Term or question","back":"Definition or answer"}]} -- tap to reveal, 3 to 6 cards. Best for terminology and recall.
- accordion: {"type":"accordion","parts":[{"title":"Section title","body":"..."}]} -- collapsible sections for detail the learner opens on demand (FAQ, edge cases).
- tabs: {"type":"tabs","parts":[{"label":"Tab label","body":"..."}]} -- parallel options, comparisons, or the same task in two tools.
- carousel: {"type":"carousel","parts":[{"title":"Slide title","body":"..."}]} -- step through one idea per slide.
- timeline: {"type":"timeline","parts":[{"date":"2019","title":"Milestone","body":"..."}]} -- chronological events or stages.
- stepCards: {"type":"stepCards","parts":[{"title":"Step title","icon":"filter","body":"..."}]} -- scannable numbered instructions, all visible at once. Use for a procedure the learner follows while working.
- iconGrid: {"type":"iconGrid","title":"What you will learn","style":"cards|compact","parts":[{"icon":"chart-bar","title":"Short title","body":"One short line"}]} -- 2 to 6 items, each with an icon, for the outcomes at the top of a lesson, key ideas, or a set of tools. "compact" shows titles only, for a short list.
- guidedSteps: {"type":"guidedSteps","parts":[{"title":"Step title","body":"..."}]} -- the same idea as stepCards but revealed one step at a time, so the learner focuses on the current step.
- promptBlock: {"type":"promptBlock","title":"Try this prompt","prompt":"..."} -- a ready-made AI prompt the learner can copy or open in ChatGPT or Claude. Use when the skill is applied by prompting an AI tool.
- runnableCode: {"type":"runnableCode","language":"sql|python|javascript","code":"...","setupSql":"...","setupPython":"..."} -- an editable snippet the learner runs inside the lesson. SQL: always include setupSql with CREATE TABLE plus INSERT (3-5 rows) so the query actually runs. Python: put imports in setupPython.
- chart: {"type":"chart","layout":"two|one","title":"Sales by region, Q3 2026","category":"Region","unit":"GHS thousand","series":["Sales"],"data":[{"label":"Greater Accra","values":[62]},{"label":"Ashanti","values":[58]}],"charts":[{"caption":"Axis starts at 45","chart":"column","axisMin":45},{"caption":"Axis starts at zero","chart":"column","axisMin":0}],"takeaway":"One sentence on what the charts show"} -- a chart drawn from real numbers, to teach how to read or design one. Use layout "two" to put two versions side by side that differ in exactly ONE setting (axis cut vs from zero, a note or none, one item highlighted vs all in colour, clustered vs stacked), and name that difference in the captions and the takeaway; "one" with a single entry in charts to show one chart. 3 to 8 data rows, values zero or more, 1 to 3 series (one value per series in each row). Each chart: "chart" is column|bar|line|area|pie|donut|treemap|table; optional "colours" one|focus|rainbow ("focus" puts "focus":"row label" in colour and the rest in grey), "note" with "noteOn":"row label" to point at an item, "stacked":true to stack 2 or 3 series, "refLine":"average".
- knowledgeCheck: ungraded practice, one of three formats:
  - {"type":"knowledgeCheck","format":"choice","question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"one sentence on why"}
  - {"type":"knowledgeCheck","format":"fill","question":"A statement with ___ for the gap","acceptedAnswers":["answer","alternative"],"explanation":"..."}
  - {"type":"knowledgeCheck","format":"written","question":"An open question","expectedAnswer":"model answer","explanation":"..."}

NESTING -- put blocks inside blocks:
Every section in "parts" takes EITHER "body" (plain text) OR "children" (an array of blocks), and a callout takes "children" instead of "text". Use children whenever a section needs more than one paragraph or needs its own interactive block:
{"type":"tabs","parts":[
  {"label":"The rule","children":[{"type":"paragraph","text":"..."},{"type":"callout","variant":"warning","title":"Common mistake","text":"..."}]},
  {"label":"Practice","children":[{"type":"runnableCode","language":"sql","code":"SELECT ...","setupSql":"CREATE TABLE ..."},{"type":"knowledgeCheck","format":"choice","question":"...","options":["A","B"],"correctIndex":0,"explanation":"..."}]}
]}
Nest at most two levels deep, and never nest a block type inside itself.

ICONS -- an optional "icon" on a callout, and on each part of flipCards, stepCards, guidedSteps, timeline, tabs and accordion. Every iconGrid part needs one. It shows the learner at a glance what the item is about (a step that filters data, a tab for Excel, a milestone that is a launch). Use exactly one of these keys, or leave "icon" out:
${LESSON_ICON_KEYS.join(', ')}
For an item about one of these tools, its real logo is better than a generic icon: ${Object.keys(DEFAULT_TOOL_ICONS).map((name) => `tool:${name}`).join(', ')}
Pick the key that fits each item's content; give every part of one block an icon or none of them; never invent a key.

Choosing well: pick the block that fits the content, not the flashiest one. Terminology becomes flipCards, a procedure becomes stepCards or guidedSteps, alternatives become tabs, chronology becomes timeline, the outcomes or key ideas of a lesson become an iconGrid, optional detail becomes accordion, numbers to compare or a point about reading or designing a chart become a chart, and anything the learner should try becomes runnableCode, promptBlock, or a knowledgeCheck. Plain paragraphs are still correct for explanation.`;

const STR = { type: 'string' };
const ICON = { type: 'string', description: 'optional: one key from the ICONS list in the guide' };
const STR_ARRAY = { type: 'array', items: STR };

/**
 * One branch of the block union: the literal `type` plus only the fields that type uses,
 * with the content-bearing ones required.
 *
 * The `required` list is the whole point. Described as one object with every field optional,
 * the model answers a request for an AI prompt with
 * {"type":"promptBlock","title":"Try this prompt","variant":"warning"} -- a plausible field
 * from a different block type, and no prompt text -- and a tabs block with labels but no
 * bodies. Making `prompt` and `body` required in their own branch is what stops that.
 */
const branch = (
  type: string,
  properties: Record<string, unknown>,
  required: string[],
) => ({
  type: 'object',
  properties: { type: { type: 'string', enum: [type], description: `always "${type}"` }, ...properties },
  required: ['type', ...required],
});

/** A container branch: `parts` carrying one section shape. */
const containerBranch = (
  type: string,
  partProperties: Record<string, unknown>,
  partRequired: string[],
  description: string,
) => branch(type, {
  parts: {
    type: 'array',
    description,
    items: { type: 'object', properties: partProperties, required: partRequired },
  },
}, ['parts']);

const BODY = { type: 'string', description: 'the section body, one or two sentences of plain text' };

/**
 * Gemini response schema for one lesson block, as a discriminated union.
 *
 * Only for surfaces that cannot skip the schema -- the course/document generators, where
 * blocks are one field of a much larger response. A blocks-only call should pass no schema
 * at all and lean on LESSON_BLOCK_GUIDE, which lets the model nest blocks inside blocks;
 * this union is deliberately flat, since unrolling nesting through 17 branches would cost
 * more schema than the nesting is worth on a generated lesson.
 */
export function lessonBlockSchema(): Record<string, unknown> {
  return {
    anyOf: [
      branch('paragraph', { text: STR }, ['text']),
      branch('heading', { text: STR, level: { type: 'number', description: 'always 4' } }, ['text']),
      branch('bulletList', { items: { ...STR_ARRAY, description: 'the list items as plain strings' } }, ['items']),
      branch('orderedList', { items: { ...STR_ARRAY, description: 'the ordered items as plain strings' } }, ['items']),
      branch('blockquote', { text: STR }, ['text']),
      branch('table', {
        rows: {
          type: 'array',
          description: 'rows top to bottom, the first row is the header',
          items: { type: 'object', properties: { cells: { ...STR_ARRAY, description: 'cells left to right' } }, required: ['cells'] },
        },
      }, ['rows']),
      branch('callout', {
        variant: { type: 'string', enum: ['note', 'tip', 'warning', 'info', 'success'] },
        title: { type: 'string', description: 'short header label, 3-5 words' },
        text: { type: 'string', description: 'the callout body' },
        icon: ICON,
      }, ['variant', 'title', 'text']),
      // options and correctIndex are required even though only format "choice" uses them:
      // left optional the model omits them on a choice question, and a choice question with
      // no options is dropped on the way in. The converter ignores them for the other formats,
      // where the guide says to send an empty array.
      branch('knowledgeCheck', {
        format: { type: 'string', enum: ['choice', 'fill', 'written'] },
        question: STR,
        options: { ...STR_ARRAY, description: 'format choice: the answer options. Other formats: empty' },
        correctIndex: { type: 'number', description: 'format choice: 0-based index of the correct option. Other formats: 0' },
        acceptedAnswers: { ...STR_ARRAY, description: 'format fill: accepted answers for the gap' },
        expectedAnswer: { type: 'string', description: 'format written: model answer' },
        explanation: { type: 'string', description: 'one sentence shown after answering' },
      }, ['format', 'question', 'options', 'correctIndex', 'explanation']),
      branch('runnableCode', {
        language: { type: 'string', enum: ['sql', 'python', 'javascript'] },
        code: { type: 'string', description: 'the snippet the learner edits and runs' },
        setupSql: { type: 'string', description: 'sql only: CREATE TABLE + INSERT seeding 3-5 rows' },
        setupPython: { type: 'string', description: 'python only: imports and helper setup, no output' },
      }, ['language', 'code']),
      branch('promptBlock', {
        title: { type: 'string', description: 'the card title' },
        prompt: { type: 'string', description: 'the full prompt text the learner copies' },
      }, ['title', 'prompt']),
      containerBranch('flipCards', {
        front: { type: 'string', description: 'the term, question, or prompt' },
        back: { type: 'string', description: 'the definition or answer' },
        icon: ICON,
      }, ['front', 'back'], '3 to 6 cards'),
      containerBranch('accordion', { title: STR, body: BODY, icon: ICON }, ['title', 'body'], '2 to 6 collapsible sections'),
      containerBranch('tabs', { label: { type: 'string', description: 'the tab label' }, body: BODY, icon: ICON }, ['label', 'body'], '2 to 5 tabs'),
      containerBranch('carousel', { title: STR, body: BODY }, ['title', 'body'], '3 to 6 slides'),
      containerBranch('timeline', { date: { type: 'string', description: 'the date or period' }, title: STR, body: BODY, icon: ICON }, ['date', 'title', 'body'], 'entries in chronological order'),
      containerBranch('stepCards', { title: STR, body: BODY, icon: ICON }, ['title', 'body'], 'the steps in order'),
      branch('iconGrid', {
        title: { type: 'string', description: 'optional heading, e.g. What you will learn' },
        style: { type: 'string', enum: ['cards', 'compact'] },
        parts: {
          type: 'array',
          description: '2 to 6 items',
          items: { type: 'object', properties: { icon: ICON, title: STR, body: { type: 'string', description: 'one short line' } }, required: ['icon', 'title'] },
        },
      }, ['parts']),
      containerBranch('guidedSteps', { title: STR, body: BODY, icon: ICON }, ['title', 'body'], 'the steps in order'),
      branch('chart', {
        layout: { type: 'string', enum: ['two', 'one'] },
        title: { type: 'string', description: 'the chart title' },
        category: { type: 'string', description: 'what each row is, e.g. Region' },
        unit: { type: 'string', description: 'unit of the values, e.g. GHS thousand' },
        series: { ...STR_ARRAY, description: '1 to 3 value column names' },
        data: {
          type: 'array',
          description: '3 to 8 rows',
          items: { type: 'object', properties: { label: STR, values: { type: 'array', items: { type: 'number' }, description: 'one value per series, zero or more' } }, required: ['label', 'values'] },
        },
        charts: {
          type: 'array',
          description: 'two charts for layout two, differing in one setting; one chart for layout one',
          items: {
            type: 'object',
            properties: {
              caption: { type: 'string', description: 'names what this chart shows, e.g. Axis starts at zero' },
              chart: { type: 'string', enum: ['column', 'bar', 'line', 'area', 'pie', 'donut', 'treemap', 'table'] },
              axisMin: { type: 'number', description: 'where the value axis starts; above zero only to show a cut axis' },
              colours: { type: 'string', enum: ['one', 'focus', 'rainbow'] },
              focus: { type: 'string', description: 'colours focus: the row label in colour' },
              note: { type: 'string', description: 'optional annotation' },
              noteOn: { type: 'string', description: 'the row label the note points at' },
              stacked: { type: 'boolean' },
              refLine: { type: 'string', enum: ['none', 'average'] },
            },
            required: ['caption', 'chart'],
          },
        },
        takeaway: { type: 'string', description: 'one sentence on what the charts show' },
      }, ['layout', 'title', 'series', 'data', 'charts', 'takeaway']),
    ],
  };
}
