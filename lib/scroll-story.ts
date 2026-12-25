// The Scroll story lesson block: a pinned screen that changes as the learner scrolls. It opens on a
// title, shows a menu of topics, opens each topic on its chart or picture with notes one at a time,
// and can close by comparing two versions. Drawn by components/lesson/story/ScrollStoryPlayer.tsx.

import { lessonChartText, normalizeLessonChart, starterLessonChart, type LessonChartData } from '@/lib/lesson-chart';

/** on: the chart item the note is about, highlighted while the note shows. */
export interface StoryNote { text: string; on: string }
export interface StoryTopic {
  name: string;
  /** A lesson icon key, or '' for none. */
  icon: string;
  color: string;
  /** Kept in the story but not shown to learners. */
  hidden: boolean;
  visual: 'chart' | 'image';
  /** Always drawn as one chart. */
  chart: LessonChartData;
  image: string;
  /** What the picture shows, for learners who cannot see it. */
  alt: string;
  notes: StoryNote[];
}
export interface StorySide { name: string; image: string; title: string; text: string }
export interface ScrollStoryData {
  title: string;
  heading: string;
  topics: StoryTopic[];
  compare: { on: boolean; sides: [StorySide, StorySide] };
}

export const MAX_TOPICS = 6;
export const MAX_STORY_NOTES = 5;
export const STORY_LIMITS = { title: 80, heading: 90, name: 40, note: 160, side: 40, cardTitle: 60, cardText: 160, alt: 160 } as const;
export const TOPIC_COLORS = ['#1f6fdb', '#0d8a62', '#a86a00', '#c42f42', '#0e7490', '#0f3f86'] as const;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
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
    name: `Topic ${i + 1}`, icon: 'chart-bar', color: TOPIC_COLORS[i % TOPIC_COLORS.length], hidden: false, visual: 'chart', image: '', alt: '',
    chart: storyChart('column', '', 'Region', '$ thousand', [['Lakeside', 164], ['Capital', 119], ['Midlands', 103], ['Highlands', 38]]),
    notes: [{ text: '', on: '' }],
  };
}

export function normalizeScrollStory(v: unknown): ScrollStoryData {
  const d = obj(v), L = STORY_LIMITS;
  const topics = (Array.isArray(d.topics) ? d.topics : []).slice(0, MAX_TOPICS).map((x, i): StoryTopic => {
    const t = obj(x);
    const notes = (Array.isArray(t.notes) ? t.notes : []).slice(0, MAX_STORY_NOTES).map(n => ({ text: str(obj(n).text, L.note), on: str(obj(n).on, 80) }));
    return {
      name: str(t.name, L.name), icon: str(t.icon, 60),
      color: typeof t.color === 'string' && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : TOPIC_COLORS[i],
      hidden: t.hidden === true, visual: t.visual === 'image' ? 'image' : 'chart',
      chart: t.chart ? { ...normalizeLessonChart(t.chart), layout: 'one' } : newTopic(i).chart,
      image: link(t.image), alt: str(t.alt, L.alt), notes: notes.length ? notes : [{ text: '', on: '' }],
    };
  });
  if (!topics.length) topics.push(newTopic(0));
  // A story always has a topic to show.
  if (topics.every(t => t.hidden)) topics[0].hidden = false;
  const c = obj(d.compare), sides = Array.isArray(c.sides) ? c.sides : [];
  const side = (x: unknown): StorySide => { const s = obj(x); return { name: str(s.name, L.side), image: link(s.image), title: str(s.title, L.cardTitle), text: str(s.text, L.cardText) }; };
  return { title: str(d.title, L.title), heading: str(d.heading, L.heading), topics, compare: { on: c.on === true, sides: [side(sides[0]), side(sides[1])] } };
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

/** The story as plain text, one entry per line: for the lesson tutor, screen readers and the HTML fallback. */
export function scrollStoryText(d: ScrollStoryData): string {
  return [
    d.title, d.heading,
    ...d.topics.flatMap((t, i) => t.hidden ? [] : [topicName(t, i), t.visual === 'chart' ? lessonChartText(t.chart) : t.alt, ...t.notes.map(n => n.text)]),
    ...(d.compare.on ? d.compare.sides.flatMap(s => [s.name, s.title, s.text]) : []),
  ].filter(s => s.trim()).join('\n');
}

/* ---- Timing. A position in the story is a number of steps, set by how far the learner has scrolled. */
export const RISE = 0.75, NOTE = 1.15, BACK = 0.75, MENU = 3;
const REST = 0.35;
interface TopicPlan { i: number; notes: number; /** opens */ a: number; /** the chart draws itself before the first note */ lead: number; /** closes */ z: number }
interface StoryPlan { topics: TopicPlan[]; /** the comparison starts */ vs: number; end: number }

export function storyPlan(d: ScrollStoryData): StoryPlan {
  let a = MENU;
  const topics: TopicPlan[] = [];
  d.topics.forEach((t, i) => {
    if (t.hidden) return;
    const lead = t.visual === 'chart' ? 0.6 : 0, notes = Math.max(1, shownNotes(t).length), z = a + RISE + lead + notes * NOTE;
    topics.push({ i, notes, a, lead, z });
    a = z + BACK + REST;
  });
  return { topics, vs: a, end: a + (d.compare.on ? 5.2 : 0.3) };
}

/** Where a topic is open, on its first note. */
export const topicStop = (q: TopicPlan) => q.a + RISE + q.lead + 0.5;

/** The finished scenes: where the Space and Page keys stop, and the only scenes shown to learners who prefer less motion. */
export function storyHolds(p: StoryPlan, compare: boolean): number[] {
  return [0.9, MENU - 0.15,
    ...p.topics.flatMap(q => [...Array.from({ length: q.notes }, (_, i) => q.a + RISE + q.lead + NOTE * (i + 0.6)), q.z + BACK + 0.15]),
    ...(compare ? [0.9, 2, 3.6, 5].map(x => p.vs + x) : [])];
}
