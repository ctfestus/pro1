// The Scroll story lesson block: a pinned screen that changes as the learner scrolls. It opens on a
// title, shows a menu of topics, opens each topic on its chart or picture with notes one at a time, on
// lesson elements, or on a chart task, and can close by comparing two versions. Drawn by components/lesson/story/ScrollStoryPlayer.tsx.

import type { CourseQuestion } from '@/lib/course-schema';
import type { LessonDoc } from '@/lib/lesson-doc';
import { THEME_ACCENT_COLORS } from '@/lib/theme-types';
import { contrastRatio } from '@/lib/ve-accent';
import { CHART_TYPES, MAX_CHART_ROWS, MAX_CHART_SERIES } from '@/lib/chart';
import { DEFAULT_FIX_RULES, fixRulesAnswer } from '@/lib/chart-questions';
import { lessonChartText, normalizeLessonChart, starterLessonChart, type LessonChartData } from '@/lib/lesson-chart';

/** on: the chart item the note is about, highlighted while the note shows. */
export interface StoryNote { text: string; on: string }
/** A chart question the course player already has: fix a misleading chart, or click the answer on one.
 *  Marked on the spot, never scored. */
export type StoryTask = Pick<CourseQuestion, 'type' | 'question' | 'correctAnswer' | 'explanation' | 'chart' | 'chartTitle' | 'chartUnit' | 'chartSeries' | 'chartHideValues' | 'multiSelect'>;
export interface StoryTopic {
  name: string;
  /** A lesson icon key, or '' for none. */
  icon: string;
  color: string;
  /** Kept in the story but not shown to learners. */
  hidden: boolean;
  visual: 'chart' | 'image' | 'elements' | 'task';
  /** Always drawn as one chart. */
  chart: LessonChartData;
  image: string;
  /** What the picture shows, for learners who cannot see it. */
  alt: string;
  /** Lesson content, written in the lesson editor. */
  doc: LessonDoc | null;
  task: StoryTask | null;
  /** With a chart or a picture. */
  notes: StoryNote[];
}
export interface StorySide { name: string; image: string; title: string; text: string }
export interface ScrollStoryData {
  title: string;
  /** On the opening screen: a lesson icon key, or '' for the star. */
  icon: string;
  /** The opening screen's background. */
  color: string;
  heading: string;
  topics: StoryTopic[];
  compare: { on: boolean; sides: [StorySide, StorySide] };
}

export const MAX_TOPICS = 6;
export const MAX_STORY_NOTES = 5;
export const STORY_LIMITS = { title: 80, heading: 90, name: 40, note: 160, side: 40, cardTitle: 60, cardText: 160, alt: 160, task: 240 } as const;
const C = THEME_ACCENT_COLORS;
/** The course colors, in the order new topics take them. The first is also what the opening screen starts with. */
export const TOPIC_COLORS = [C.ocean, C.forest, C.amber, C.rose, C.emerald, C.lime];
/** Words on a story color: white, as on the platform's green buttons, or near-black on amber, lime and other pale colors. */
export const inkOn = (color: string) => (contrastRatio('#ffffff', color) >= 2.3 ? '#ffffff' : '#14202e');

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const paint = (v: unknown, or: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or);
/** A shortened address would not load, so one that is too long is left out. */
const link = (v: unknown) => (typeof v === 'string' && v.length <= 2000 ? v : '');
const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

/** A chart for a topic: one clean chart of one column of numbers. */
export function storyChart(type: string, title: string, cat: string, unit: string, rows: [string, number][], spec: Record<string, unknown> = {}, name = 'Sales'): LessonChartData {
  const base = starterLessonChart();
  return normalizeLessonChart({
    layout: 'one', takeaway: '',
    table: { id: 't0', name: 'Data', cat, columns: [{ name, unit }], rows: rows.map(([label, v]) => ({ label, values: [v] })) },
    charts: [{ caption: '', stacked: false, spec: { ...base.charts[1].spec, type, title, sort: 'data', markers: true, ...spec } }],
  });
}

export function newTopic(i: number): StoryTopic {
  return {
    name: `Topic ${i + 1}`, icon: 'chart-bar', color: TOPIC_COLORS[i % TOPIC_COLORS.length], hidden: false, visual: 'chart', image: '', alt: '', doc: null, task: null,
    chart: storyChart('column', '', 'Region', '$ thousand', [['Lakeside', 164], ['Capital', 119], ['Midlands', 103], ['Highlands', 38]]),
    notes: [{ text: '', on: '' }],
  };
}

/** What a new chart task starts with. */
export function newTask(type: 'chart_fix' | 'chart_find'): StoryTask {
  const data = [['Lakeside', 98], ['Capital', 95], ['Midlands', 93], ['Highlands', 91]].map(([label, value]) => ({ label: String(label), value: Number(value) }));
  const both = { type, chartTitle: 'Sales by region, June', chartUnit: '$ thousand' };
  return type === 'chart_fix'
    ? { ...both, question: 'This chart makes the gaps between the regions look larger than they are. Fix it so that the bars match the numbers.', chart: { type: 'column', zero: false, data }, correctAnswer: fixRulesAnswer(DEFAULT_FIX_RULES), explanation: 'With the axis at zero, you can see that the four regions are close to each other.' }
    : { ...both, question: 'Which region sold the least?', chart: { type: 'column', zero: true, data }, correctAnswer: 'Highlands', explanation: 'Highlands sold $91K, the lowest of the four regions.' };
}

/** The other kind of chart task on the same chart. Words the instructor has not changed become the new
 *  kind's sample words, or empty where the chart is their own. */
export function switchTask(t: StoryTask, type: 'chart_fix' | 'chart_find'): StoryTask {
  const from = newTask(t.type === 'chart_find' ? 'chart_find' : 'chart_fix'), to = newTask(type);
  const sample = JSON.stringify(t.chart?.data) === JSON.stringify(from.chart?.data);
  const words = (k: 'question' | 'explanation' | 'chartTitle' | 'chartUnit') => (t[k] !== from[k] ? t[k] : sample ? to[k] : '') ?? '';
  return {
    type, question: words('question'), explanation: words('explanation'), correctAnswer: sample || type === 'chart_fix' ? to.correctAnswer : '',
    chartTitle: words('chartTitle'), chartUnit: words('chartUnit'), chartSeries: t.chartSeries, chart: { ...to.chart!, ...t.chart, zero: to.chart!.zero },
  };
}

function normalizeTask(v: unknown): StoryTask | null {
  if (!v || typeof v !== 'object') return null;
  const q = obj(v), c = obj(q.chart), type = q.type === 'chart_find' ? 'chart_find' : 'chart_fix';
  const names = (Array.isArray(q.chartSeries) ? q.chartSeries : []).slice(0, MAX_CHART_SERIES).map(n => str(n, 40));
  const num = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0), flag = (x: unknown) => (typeof x === 'boolean' ? x : undefined);
  const data = (Array.isArray(c.data) ? c.data : []).slice(0, MAX_CHART_ROWS).map(r => ({ label: str(typeof obj(r).label === 'number' ? String(obj(r).label) : obj(r).label, 80), value: num(obj(r).value), ...(Array.isArray(obj(r).values) ? { values: (obj(r).values as unknown[]).slice(0, MAX_CHART_SERIES).map(num) } : {}) }));
  return {
    type, question: str(q.question, STORY_LIMITS.task), explanation: str(q.explanation, STORY_LIMITS.task), correctAnswer: str(q.correctAnswer, 2000),
    chartTitle: str(q.chartTitle, 120), chartUnit: str(q.chartUnit, 40), chartSeries: names.length > 1 ? names : undefined, chartHideValues: flag(q.chartHideValues), multiSelect: flag(q.multiSelect),
    chart: { type: CHART_TYPES.find(t => t.value === c.type)?.value ?? 'column', sorted: flag(c.sorted), zero: flag(c.zero), labels: flag(c.labels), stacked: flag(c.stacked), grid: flag(c.grid), axisLine: flag(c.axisLine), data },
  };
}

/** Lesson content for a topic. A story cannot hold another story. */
function normalizeDoc(v: unknown): LessonDoc | null {
  const d = obj(v) as LessonDoc;
  if (d.type !== 'doc' || !Array.isArray(d.content)) return null;
  const strip = (n: LessonDoc): LessonDoc => (Array.isArray(n.content) ? { ...n, content: n.content.filter(x => x && x.type !== 'scrollStory').map(strip) } : n);
  return strip(d);
}

/** Topics learners work in, rather than read note by note. */
export const isLive = (t: StoryTopic) => t.visual === 'elements' || t.visual === 'task';

export function normalizeScrollStory(v: unknown): ScrollStoryData {
  const d = obj(v), L = STORY_LIMITS;
  const topics = (Array.isArray(d.topics) ? d.topics : []).slice(0, MAX_TOPICS).map((x, i): StoryTopic => {
    const t = obj(x);
    const notes = (Array.isArray(t.notes) ? t.notes : []).slice(0, MAX_STORY_NOTES).map(n => ({ text: str(obj(n).text, L.note), on: str(obj(n).on, 80) }));
    return {
      name: str(t.name, L.name), icon: str(t.icon, 60),
      color: paint(t.color, TOPIC_COLORS[i]),
      hidden: t.hidden === true, visual: t.visual === 'image' || t.visual === 'elements' || t.visual === 'task' ? t.visual : 'chart',
      chart: t.chart ? { ...normalizeLessonChart(t.chart), layout: 'one' } : newTopic(i).chart,
      image: link(t.image), alt: str(t.alt, L.alt), doc: normalizeDoc(t.doc), task: normalizeTask(t.task), notes: notes.length ? notes : [{ text: '', on: '' }],
    };
  });
  if (!topics.length) topics.push(newTopic(0));
  // A story always has a topic to show.
  if (topics.every(t => t.hidden)) topics[0].hidden = false;
  const c = obj(d.compare), sides = Array.isArray(c.sides) ? c.sides : [];
  const side = (x: unknown): StorySide => { const s = obj(x); return { name: str(s.name, L.side), image: link(s.image), title: str(s.title, L.cardTitle), text: str(s.text, L.cardText) }; };
  return { title: str(d.title, L.title), icon: str(d.icon, 60), color: paint(d.color, TOPIC_COLORS[0]), heading: str(d.heading, L.heading), topics, compare: { on: c.on === true, sides: [side(sides[0]), side(sides[1])] } };
}

/** A topic's chart while one of its notes shows. Bars and slices put the note's item in colour and the
 *  rest in grey; other charts keep their colours, and the player marks the point instead. */
export function chartForNote(c: LessonChartData, on: string): LessonChartData {
  const [p, rest] = c.charts;
  if (!on || !HIGHLIGHT_TYPES.includes(p.spec.type) || !c.table.rows.some(r => r.label === on)) return c;
  return { ...c, charts: [{ ...p, also: [], spec: { ...p.spec, colours: 'focus', focus: on, fills: {} } }, rest] };
}
export const HIGHLIGHT_TYPES: string[] = ['column', 'bar', 'pie', 'donut', 'treemap', 'waterfall'];

/** A topic with a new chart. A note about an item that was renamed stays on that item. */
export function withChart(t: StoryTopic, chart: LessonChartData): StoryTopic {
  const was = t.chart.table.rows, now = chart.table.rows;
  const changed = was.length === now.length ? was.flatMap((r, k) => (r.label === now[k].label ? [] : [k])) : [];
  if (changed.length !== 1) return { ...t, chart };
  const from = was[changed[0]].label, on = now[changed[0]].label;
  return { ...t, chart, notes: t.notes.map(n => (n.on === from ? { ...n, on } : n)) };
}

/** What learners see on a topic's bar: never an empty button. */
export const topicName = (t: StoryTopic, i: number) => t.name.trim() || `Topic ${i + 1}`;

/** The notes learners see: empty ones take no step. */
export const shownNotes = (t: StoryTopic): StoryNote[] => t.notes.filter(n => n.text.trim());

/** The instructor's own pictures, for the asset clean-up. The examples' pictures ship with the platform. */
export const scrollStoryImages = (d: ScrollStoryData): string[] =>
  [...d.topics.map(t => t.image), ...d.compare.sides.map(s => s.image)].filter(url => url && !url.startsWith('/scroll-story/'));

/** The story as plain text, one entry per line: for the lesson tutor, screen readers and the HTML fallback.
 *  Lesson elements are left to lessonPlainText, which knows what each one says. */
export function scrollStoryText(d: ScrollStoryData): string {
  return [
    d.title, d.heading,
    ...d.topics.flatMap((t, i) => t.hidden ? [] : [topicName(t, i), ...(t.visual === 'elements' ? [] : t.visual === 'task' ? [t.task?.question ?? '', t.task?.chartTitle ?? ''] : [t.visual === 'chart' ? lessonChartText(t.chart) : t.alt, ...t.notes.map(n => n.text)])]),
    ...(d.compare.on ? d.compare.sides.flatMap(s => [s.name, s.title, s.text]) : []),
  ].filter(s => s.trim()).join('\n');
}

/* ---- Timing. A position in the story is a number of steps, set by how far the learner has scrolled. */
export const RISE = 0.75, NOTE = 1.15, BACK = 0.75, MENU = 3;
const REST = 0.35, /** an open topic, before its content starts to move */ SETTLE = 0.5;
interface TopicPlan { i: number; notes: number; /** opens */ a: number; /** the chart draws itself before the first note */ lead: number; /** how far its content moves up, where it is taller than the screen */ over: number; /** closes */ z: number }
interface StoryPlan { topics: TopicPlan[]; /** the comparison starts */ vs: number; end: number }

export function storyPlan(d: ScrollStoryData, tall: number[] = []): StoryPlan {
  let a = MENU;
  const topics: TopicPlan[] = [];
  d.topics.forEach((t, i) => {
    if (t.hidden) return;
    const live = isLive(t), lead = t.visual === 'chart' ? 0.6 : 0, over = live ? tall[i] ?? 0 : 0, notes = live ? 0 : Math.max(1, shownNotes(t).length);
    const z = a + RISE + lead + (live ? SETTLE + over + 0.65 : notes * NOTE);
    topics.push({ i, notes, a, lead, over, z });
    a = z + BACK + REST;
  });
  return { topics, vs: a, end: a + (d.compare.on ? 5.2 : 0.3) };
}

/** Where a topic is open, on its first note. */
export const topicStop = (q: TopicPlan) => q.a + RISE + q.lead + SETTLE;

/** The finished scenes: where the Space and Page keys stop, and the only scenes shown to learners who prefer less motion. */
export function storyHolds(p: StoryPlan, compare: boolean): number[] {
  return [0.9, MENU - 0.15,
    ...p.topics.flatMap(q => [...(q.notes ? Array.from({ length: q.notes }, (_, i) => q.a + RISE + q.lead + NOTE * (i + 0.6)) : Array.from({ length: Math.ceil(q.over) + 1 }, (_, i) => topicStop(q) + Math.min(i, q.over))), q.z + BACK + 0.15]),
    ...(compare ? [0.9, 2, 3.6, 5].map(x => p.vs + x) : [])];
}
