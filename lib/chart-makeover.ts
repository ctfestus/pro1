// The virtual experience "Chart makeover" task: the instructor builds a bad chart or dashboard and
// fixes it themselves; each change can become a check the learner's own fix is marked against.
//
// This file is the shared contract: the saved task (ChartMakeover), the learner's version, the data
// each visual draws, number card values, and the checks. Pure, so it is unit tested.

export type MakeoverChartType = 'column' | 'bar' | 'line' | 'area' | 'waterfall' | 'funnel' | 'scatter' | 'pie' | 'donut' | 'treemap' | 'table';
export type MakeoverColours = 'rainbow' | 'one' | 'focus';
export type MakeoverSort = 'data' | 'desc' | 'asc';
export type CardAgg = 'sum' | 'avg' | 'min' | 'max' | 'count';
const AGGS: CardAgg[] = ['sum', 'avg', 'min', 'max', 'count'];
export type CardCompare = 'none' | 'growth' | 'target';
export type HeadlineMode = 'pick' | 'write' | 'off';

export interface MakeoverSpec {
  type: MakeoverChartType;
  sort: MakeoverSort;
  /** Where the value axis starts. */
  axisMin: number;
  colours: MakeoverColours;
  /** The one item in colour when colours is 'focus'. */
  focus: string;
  legend: boolean;
  grid: boolean;
  labels: boolean;
  frame: boolean;
  background: boolean;
  title: string;
  /** How numbers show on labels, the axis and tooltips. */
  fmt: MakeoverNumFmt;
  /** Data labels outside or inside the bars (bar, column and waterfall). */
  labelPos: 'outside' | 'inside';
  /** The legend above or below the plot (not pie and donut, whose legend sits beside them). */
  legendPos: 'top' | 'bottom';
  axisTitles: boolean;
  fontSize: 'small' | 'medium' | 'large';
  /** Line and area charts: line width and point markers. */
  lineW: 'thin' | 'medium' | 'thick';
  markers: boolean;
  /** The colour for One colour and for the highlighted item; empty is the default blue. */
  tint: string;
  /** Colours set on single items (by label) with a click on the chart, over the Colours setting: a FILLS value or a custom hex. */
  fills: Record<string, string>;
  /** With two or more series (number fields), columns and bars stack instead of standing side by side. */
  stacked: boolean;
  /** Colours set on series, by field name: a FILLS value or a custom hex. A series without one takes the
   *  main colour (the first) or the next colour of the palette. */
  seriesFills: Record<string, string>;
  /** The line under the title: left out it shows the unit, empty hides it. */
  subtitle?: string;
  /** The value axis numbers are left out (not scatter). */
  hideAxis: boolean;
  /** What a pie or donut's data labels say: the share inside each slice, or the category with its share or value around it. */
  pieLabel: 'pct' | 'catPct' | 'catVal';
  /** A text annotation on the chart, pinned beside one item (noteOn) or, with no item, free on the chart. */
  note: string;
  noteOn: string;
  /** A dashed reference line across the plot: the average of the values, or a value the author sets. */
  refLine: 'none' | 'average' | 'value';
  refValue: number;
  /** The reference line's name, such as Target; empty shows Average or Reference. */
  refLabel: string;
  /** The axis line. Left out, it follows the gridlines. */
  axisLine?: boolean;
}

export type MakeoverNumFmt = 'plain' | 'comma' | 'short';

/** A number column: its name and unit, e.g. Sales in GHS thousand. */
export interface MakeoverColumn { name: string; unit: string }
export interface MakeoverRow { label: string; values: number[] }
/** One table of data: a category column (text) and its number columns. */
export interface MakeoverTable { id: string; name: string; cat: string; columns: MakeoverColumn[]; rows: MakeoverRow[] }

/** How a number card looks: what can change between the bad, good and learner versions. */
export interface CardLook { label: string; style: 'box' | 'plain'; cmp: CardCompare; cmpValue: string; cmpLabel: string; textSize?: TextSize;
  /** The small trend chart on the card, and the table its points come from. */
  trend?: CardTrend; trendFrom?: string;
  /** How the card's column becomes one number, and the row it shows instead: a row's label, or LAST_ROW. */
  agg?: CardAgg; row?: string;
  /** What the comparison is worked out from: 'col:<column>', 'prev' or 'first' (rows). Unset, cmpValue holds a typed amount. */
  cmpFrom?: string;
  /** A lower number is the better one, as for costs. */
  lowGood?: boolean;
  /** Decimals shown. Unset, as many as the number needs. */
  dec?: number }
export type CardTrend = 'none' | 'line' | 'area' | 'column';
export type TextSize = 'small' | 'medium' | 'large';
/** A place on the report page, in page pixels inside its padding (lib/makeover-layout). */
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * A visual on the page: a chart or a number card, drawn from one table, or a text box. A text box
 * holds its words in label and its size in textSize, so each version changes it as it changes a
 * card. Text boxes are never marked.
 */
export interface MakeoverVisual extends Partial<CardLook> {
  id: string;
  kind: 'chart' | 'kpi' | 'text';
  /** Columns of a six-column grid. */
  w: number;
  /** Chart height in px; cards size to their content. */
  h?: number;
  /** Where the visual sits on the page. Unset on tasks saved before free placement: w and h place it then. */
  pos?: Rect;
  table: string;
  /** Chart: the fields ticked in the Data pane. Unset: the category and the first number column. */
  cols?: string[];
  spec?: MakeoverSpec;
  /** Number card: the field it shows; numbers are summed (or averaged, and so on), text is counted. */
  field?: string;
  agg?: CardAgg;
}

/** The instructor's own fix, kept as changes over the bad version. */
export interface MakeoverGood {
  specs: Record<string, MakeoverSpec>;
  cards: Record<string, Partial<CardLook>>;
  removed: Record<string, boolean>;
  /** The dashboard title in the instructor's fix, when renamed. Not marked. */
  title?: string;
  /** Text boxes the instructor added in the fix. Not marked. */
  added?: MakeoverVisual[];
  /** Where the instructor moved visuals in the fix, by id. Not marked. */
  pos?: Record<string, Rect>;
  /** The dashboard page's height, when changed. Not marked. */
  pageH?: number;
}

export interface ChartMakeover {
  mode: 'one' | 'dash';
  dashTitle: string;
  tables: MakeoverTable[];
  /** The bad chart, in one-chart mode. */
  one: MakeoverVisual;
  /** The bad dashboard, in dashboard mode. */
  tiles: MakeoverVisual[];
  /** The dashboard page's height, when changed from the usual one. */
  pageH?: number;
  good: MakeoverGood;
  /** Changes switched on or off as checks, by check key; unset follows the change's default. */
  marks: Record<string, boolean>;
  /** Other chart types accepted for a chart type check, by check key. */
  also: Record<string, MakeoverChartType[]>;
  headline: HeadlineMode;
  heads: string[];
  /** The right headline, an index into heads. */
  right: number;
  /** What a good headline says, for the AI review of a written one. */
  point: string;
  /** "You are done when", shown under the brief. */
  done: string;
}

/** What a learner changed, saved with their progress. */
export interface LearnerVersion {
  specs: Record<string, MakeoverSpec>;
  cards: Record<string, Partial<CardLook>>;
  removed: Record<string, boolean>;
  order: string[] | null;
  sizes: Record<string, { w: number; h: number }>;
  /** The dashboard title, when the learner renamed it. Not marked. */
  title?: string;
  /** Text boxes the learner added. Not marked. */
  added?: MakeoverVisual[];
  /** Where the learner moved visuals on the page, by id. Not marked. */
  pos?: Record<string, Rect>;
  /** The dashboard page's height, when changed. Not marked. */
  pageH?: number;
}

/** One check's result. `key` names the check (markKey, or HEADLINE_KEY), so a saved result stays matched to its check after the task changes. */
export interface MakeoverCheck { text: string; pass: boolean; key?: string }
export const HEADLINE_KEY = 'headline';

/** A learner's work in progress, saved on their progress entry as they go, until they submit. */
export interface MakeoverWork {
  version: LearnerVersion;
  pick: number;
  write: string;
}

/** A learner's submitted attempt, saved on their progress entry. */
export interface MakeoverAttempt {
  version: LearnerVersion;
  pick: number;
  write: string;
  score: number;
  passed: boolean;
  checks: MakeoverCheck[];
  /** The AI review of a written headline. */
  headlineFeedback?: string;
}

export const TYPE_L: Record<MakeoverChartType, string> = {
  column: 'Column', bar: 'Bar', line: 'Line', area: 'Area', waterfall: 'Waterfall', funnel: 'Funnel',
  scatter: 'Scatter', pie: 'Pie', donut: 'Donut', treemap: 'Treemap', table: 'Table',
};
export const CHART_TYPES = Object.keys(TYPE_L) as MakeoverChartType[];
export const NO_AXIS: MakeoverChartType[] = ['pie', 'donut', 'funnel', 'treemap', 'table'];
export const SORT_L: Record<MakeoverSort, string> = { data: 'as in the data', desc: 'largest first', asc: 'smallest first' };
export const SHOW: [keyof MakeoverSpec & ('legend' | 'grid' | 'labels' | 'frame' | 'background' | 'axisTitles' | 'markers'), string][] = [
  ['legend', 'Legend'], ['grid', 'Gridlines'], ['labels', 'Data labels'], ['axisTitles', 'Axis titles'], ['markers', 'Line markers'], ['frame', 'Border'], ['background', 'Background'],
];
export const FMT_L: Record<MakeoverNumFmt, string> = { plain: 'Plain (1840)', comma: 'With commas (1,840)', short: 'Short (1.8K)' };
/** The colours an instructor or learner can pick for One colour and Highlight. Empty is the default blue. */
export const TINTS: [string, string][] = [['', 'Blue'], ['#0F9D8A', 'Teal'], ['#E8730C', 'Orange'], ['#2E8B3E', 'Green'], ['#D64554', 'Red'], ['#4B5563', 'Charcoal'], ['#C79A00', 'Gold']];
/** A colour picked with the custom colour swatch: any hex that is not one of the standard colours. */
export const isCustomColour = (c: string) => /^#[0-9a-f]{6}$/i.test(c) && !TINTS.some(([v]) => v.toLowerCase() === c.toLowerCase());
export const tintName = (t: string) => (isCustomColour(t) ? 'Custom colour' : (TINTS.find(([v]) => v === t) || TINTS[0])[1]);
/** The colours one item can take: the same standard colours as Format > Colours, plus grey to push an item back. Shared hues, so the same colour reached either way counts as the same. */
export const FILLS: [string, string][] = [...TINTS, ['grey', 'Grey']];
const fillName = (f: string) => (isCustomColour(f) ? 'Custom colour' : (FILLS.find(([v]) => v === f) || FILLS[0])[1]);
/** What colour an item shows, as a token: its own fill, else what the Colours setting gives it (i is its place in the data). */
export function itemColour(s: MakeoverSpec, label: string, i: number): string {
  const f = s.fills?.[label];
  if (f !== undefined) return f;
  return s.colours === 'one' ? s.tint : s.colours === 'focus' ? (label === s.focus ? s.tint : 'grey') : `cat${i}`;
}
/** The format settings a chart starts with: how every chart looked before they existed. */
export const FORMAT_DEFAULTS: Pick<MakeoverSpec, 'fmt' | 'labelPos' | 'legendPos' | 'axisTitles' | 'fontSize' | 'lineW' | 'markers' | 'tint' | 'fills' | 'note' | 'noteOn' | 'refLine' | 'refValue' | 'refLabel' | 'hideAxis' | 'pieLabel' | 'stacked' | 'seriesFills'> = {
  fmt: 'plain', labelPos: 'outside', legendPos: 'top', axisTitles: false, fontSize: 'medium', lineW: 'medium', markers: true, tint: '', fills: {},
  note: '', noteOn: '', refLine: 'none', refValue: 0, refLabel: '', hideAxis: false, pieLabel: 'pct', stacked: false, seriesFills: {},
};
/** The chart types a reference line and a pinned note can be drawn on; on the others a note sits free. */
export const REF_TYPES: MakeoverChartType[] = ['column', 'bar', 'line', 'area', 'scatter'];

/** A number as the chart's number format shows it. */
export function fmtNum(v: number, fmt: MakeoverNumFmt): string {
  if (fmt === 'short') {
    const a = Math.abs(v);
    const [d, sfx] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, ''];
    const n = v / d;
    return `${Number(n.toFixed(Math.abs(n) >= 100 ? 0 : d === 1 ? 2 : 1))}${sfx}`;
  }
  if (fmt === 'comma') return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return String(Math.round(v * 100) / 100);
}
/** Chart types an instructor may also accept for a chart type check. */
export const ALSO: Record<MakeoverChartType, MakeoverChartType[]> = {
  bar: ['column'], column: ['bar'], line: ['area', 'column', 'bar'], area: ['line', 'column'], waterfall: ['column', 'bar'],
  funnel: ['bar'], pie: ['donut', 'bar'], donut: ['pie', 'bar'], treemap: ['bar', 'pie'], table: ['bar'], scatter: [],
};
export const AGG_L: Record<CardAgg, string> = { sum: 'Sum', avg: 'Average', min: 'Min', max: 'Max', count: 'Count' };

export const MAX_TABLES = 4;
export const MAX_ROWS = 20;
/** Number columns in a dashboard's table: enough for a value with its budget and last period beside it. */
export const MAX_COLUMNS = 6;
/** Text boxes: the most a version can add, and the most words in one. */
export const MAX_ADDED = 6;
/** The most visuals a dashboard can have. */
export const MAX_TILES = 24;
/** The tallest a dashboard page can grow, in page pixels. */
export const MAX_H = 3600;
export const TEXT_MAX = 600;

// ---- The example a new task starts from ----

export const MESSY: MakeoverSpec = {
  type: 'column', sort: 'data', axisMin: 20, colours: 'rainbow', focus: '', legend: true, grid: true, labels: true, frame: true, background: true,
  title: 'Sales by Region Q3 2026', ...FORMAT_DEFAULTS,
};
export const BRIEF_ONE = {
  msg: "Our analyst sent me this chart for Monday's board meeting, but nobody can read it. The board will ask one question: which region drove our Q3 sales? Please fix the chart so it answers that in five seconds. Use the same data and add nothing new.",
  done: 'A board member can look at your chart and say which region drove Q3 sales straight away.',
};
export const BRIEF_DASH = {
  msg: "Our analyst built this dashboard for Monday's board meeting, but it is hard to read. The board will ask two questions: how did Q3 sales compare with Q2, and which region drove them? Please tidy it so each number and chart answers that at a glance. Use the same data and add nothing new.",
  done: 'A board member can see Q3 sales, how they compare with Q2 and which region drove them, without hunting across the page.',
};

const table = (id: string, name: string, cat: string, unit: string, rows: [string, number, number][]): MakeoverTable => ({
  id, name, cat, columns: [{ name: 'Sales', unit }, { name: 'Orders', unit: 'Orders' }],
  rows: rows.map(([label, a, b]) => ({ label, values: [a, b] })),
});

export function exampleMakeover(): ChartMakeover {
  const tables = [
    table('region', 'Sales by region', 'Region', 'GHS thousand', [['Ashanti', 268, 1840], ['Volta', 49, 330], ['Greater Accra', 412, 2900], ['Northern', 61, 450], ['Central', 88, 600], ['Upper East', 27, 210], ['Western', 131, 880], ['Eastern', 104, 740]]),
    table('month', 'Sales by month', 'Month', 'GHS thousand', [['Jan', 352, 2410], ['Feb', 347, 2380], ['Mar', 361, 2470], ['Apr', 355, 2400], ['May', 370, 2530], ['Jun', 366, 2490], ['Jul', 372, 2550], ['Aug', 381, 2600]]),
  ];
  const heads = ['Sales by region, Q3 2026', 'Greater Accra brought in more than a third of Q3 sales', 'Regional sales performance overview'];
  return {
    mode: 'one', dashTitle: 'Kente Mart Sales Dashboard', tables,
    one: { id: 'c0', kind: 'chart', w: 4, table: 'region', spec: { ...MESSY } },
    tiles: [
      { id: 'k1', kind: 'kpi', w: 2, table: 'region', field: 'Sales', agg: 'sum', label: 'Q3 sales' },
      { id: 'k2', kind: 'kpi', w: 2, table: 'region', field: 'Orders', agg: 'sum', label: 'Q3 orders' },
      { id: 'k3', kind: 'kpi', w: 2, table: 'region', field: 'Sales', agg: 'max', label: 'Greater Accra, Q3 sales' },
      { id: 'c1', kind: 'chart', w: 3, table: 'region', spec: { ...FORMAT_DEFAULTS, type: 'pie', sort: 'data', axisMin: 0, colours: 'rainbow', focus: '', legend: true, grid: false, labels: true, frame: false, background: false, title: 'Sales by Region' } },
      { id: 'c2', kind: 'chart', w: 3, table: 'month', spec: { ...FORMAT_DEFAULTS, type: 'column', sort: 'data', axisMin: 300, colours: 'rainbow', focus: '', legend: true, grid: true, labels: true, frame: true, background: true, title: 'Monthly Sales Trend' } },
    ],
    good: { specs: {}, cards: { k1: { cmp: 'growth', cmpValue: '6%', cmpLabel: 'vs Q2' } }, removed: { k2: true } },
    marks: {}, also: {}, headline: 'pick', heads, right: 1, point: heads[1], done: BRIEF_ONE.done,
  };
}

export const emptyLearnerVersion = (): LearnerVersion => ({ specs: {}, cards: {}, removed: {}, order: null, sizes: {} });

// ---- Reading saved data ----

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
const bool = (v: unknown) => v === true;
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {});
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d);

/** Colours by name, keeping only standard ones and custom hexes. */
const colourMap = (v: unknown, max: number, count: number): Record<string, string> =>
  Object.fromEntries(Object.entries(obj(v)).filter(([l, f]) => l && l.length <= max && (FILLS.some(([c]) => c === f) || (typeof f === 'string' && isCustomColour(f)))).slice(0, count));

export function normalizeSpec(v: unknown): MakeoverSpec {
  const s = obj(v);
  return {
    type: oneOf(s.type, CHART_TYPES, 'column'), sort: oneOf(s.sort, ['data', 'desc', 'asc'] as const, 'data'), axisMin: num(s.axisMin),
    colours: oneOf(s.colours, ['rainbow', 'one', 'focus'] as const, 'rainbow'), focus: str(s.focus),
    legend: bool(s.legend), grid: bool(s.grid), labels: bool(s.labels), frame: bool(s.frame), background: bool(s.background), title: str(s.title),
    fmt: oneOf(s.fmt, ['plain', 'comma', 'short'] as const, 'plain'), labelPos: oneOf(s.labelPos, ['outside', 'inside'] as const, 'outside'),
    legendPos: oneOf(s.legendPos, ['top', 'bottom'] as const, 'top'), axisTitles: bool(s.axisTitles),
    fontSize: oneOf(s.fontSize, ['small', 'medium', 'large'] as const, 'medium'), lineW: oneOf(s.lineW, ['thin', 'medium', 'thick'] as const, 'medium'),
    markers: s.markers === undefined ? true : bool(s.markers), tint: typeof s.tint === 'string' && isCustomColour(s.tint) ? s.tint : oneOf(s.tint, TINTS.map(([v]) => v), ''),
    fills: colourMap(s.fills, 120, 60), stacked: bool(s.stacked), seriesFills: colourMap(s.seriesFills, 60, 12),
    ...(typeof s.subtitle === 'string' ? { subtitle: str(s.subtitle, 120) } : {}), hideAxis: bool(s.hideAxis), pieLabel: oneOf(s.pieLabel, ['pct', 'catPct', 'catVal'] as const, 'pct'),
    ...(typeof s.axisLine === 'boolean' ? { axisLine: s.axisLine } : {}),
    note: str(s.note, 140), noteOn: str(s.noteOn, 120), refLine: oneOf(s.refLine, ['none', 'average', 'value'] as const, 'none'), refValue: num(s.refValue), refLabel: str(s.refLabel, 40),
  };
}

function normalizeLook(v: unknown): Partial<CardLook> {
  const k = obj(v), out: Partial<CardLook> = {};
  if (typeof k.label === 'string') out.label = str(k.label);
  if (k.style === 'box' || k.style === 'plain') out.style = k.style;
  if (k.cmp === 'none' || k.cmp === 'growth' || k.cmp === 'target') out.cmp = k.cmp;
  if (typeof k.cmpValue === 'string') out.cmpValue = str(k.cmpValue, 40);
  if (typeof k.cmpLabel === 'string') out.cmpLabel = str(k.cmpLabel, 80);
  if (k.trend === 'none' || k.trend === 'line' || k.trend === 'area' || k.trend === 'column') out.trend = k.trend;
  if (typeof k.trendFrom === 'string') out.trendFrom = str(k.trendFrom, 40);
  if (AGGS.includes(k.agg)) out.agg = k.agg;
  if (typeof k.row === 'string') out.row = str(k.row, 80);
  if (typeof k.cmpFrom === 'string') out.cmpFrom = str(k.cmpFrom, 70);
  if (typeof k.lowGood === 'boolean') out.lowGood = k.lowGood;
  if (k.dec === 0 || k.dec === 1 || k.dec === 2) out.dec = k.dec;
  if (k.textSize === 'small' || k.textSize === 'medium' || k.textSize === 'large') out.textSize = k.textSize;
  return out;
}

function normalizeVisual(v: unknown, i: number): MakeoverVisual {
  const t = obj(v), kind = t.kind === 'kpi' || t.kind === 'text' ? t.kind : 'chart';
  const base: MakeoverVisual = {
    ...normalizeLook(t), id: str(t.id, 40) || `v${i}`, kind, w: Math.max(2, Math.min(6, Math.round(num(t.w, kind === 'chart' ? 3 : 2)))), table: str(t.table, 40),
    // Up to 660 tall: a single chart can be taller than a dashboard visual (which stops at 440 when resized).
    ...(typeof t.h === 'number' ? { h: Math.max(160, Math.min(660, num(t.h))) } : {}),
    ...(normalizeRect(t.pos) ? { pos: normalizeRect(t.pos) } : {}),
  };
  if (kind === 'chart') return { ...base, spec: normalizeSpec(t.spec), ...(Array.isArray(t.cols) ? { cols: t.cols.filter((c: unknown) => typeof c === 'string').slice(0, 4) } : {}) };
  if (kind === 'text') return { ...base, label: str(t.label, TEXT_MAX), table: '' };
  return { ...base, field: str(t.field), agg: oneOf(t.agg, ['sum', 'avg', 'min', 'max', 'count'] as const, 'sum') };
}

/** Text boxes a version added: at most MAX_ADDED, each a text box. */
const addedOf = (v: unknown): MakeoverVisual[] | undefined =>
  (Array.isArray(v) ? v.slice(0, MAX_ADDED).map((x, i) => normalizeVisual({ ...obj(x), kind: 'text' }, i)) : undefined);

/** The places a version gave its visuals, if it saved any. */
const rectsIn = (v: unknown): { pos?: Record<string, Rect> } =>
  (v && typeof v === 'object' ? { pos: Object.fromEntries(Object.entries(v).map(([k, r]) => [k, normalizeRect(r)]).filter((e): e is [string, Rect] => !!e[1])) } : {});
const pageIn = (v: unknown): { pageH?: number } => (typeof v === 'number' && Number.isFinite(v) ? { pageH: Math.max(80, Math.min(MAX_H, Math.round(v))) } : {});
/** A saved position, or none when it is not a usable one. */
function normalizeRect(v: unknown): Rect | undefined {
  const r = obj(v), n = [r.x, r.y, r.w, r.h];
  if (!n.every(x => typeof x === 'number' && Number.isFinite(x))) return undefined;
  return { x: Math.max(0, Math.min(1280, Math.round(r.x))), y: Math.max(0, Math.min(MAX_H, Math.round(r.y))), w: Math.max(24, Math.min(1280, Math.round(r.w))), h: Math.max(24, Math.min(MAX_H, Math.round(r.h))) };
}

const recordOf = <T>(v: unknown, f: (x: unknown) => T): Record<string, T> => Object.fromEntries(Object.entries(obj(v)).map(([k, x]) => [k, f(x)]));

/** A saved task as the editor and player use it, whatever was stored. */
export function normalizeTable(x: unknown, i = 0, max = MAX_COLUMNS): MakeoverTable {
  const t = obj(x);
  const columns = (Array.isArray(t.columns) ? t.columns : []).slice(0, max).map((c: unknown) => ({ name: str(obj(c).name, 60), unit: str(obj(c).unit, 60) }));
  const rows = (Array.isArray(t.rows) ? t.rows : []).slice(0, MAX_ROWS).map((r: unknown) => ({
    label: str(obj(r).label, 80), values: columns.map((_: unknown, k: number) => num((Array.isArray(obj(r).values) ? obj(r).values : [])[k])),
  }));
  return { id: str(t.id, 40) || `t${i}`, name: str(t.name, 80), cat: str(t.cat, 60) || 'Category', columns, rows };
}

export function normalizeMakeover(v: unknown): ChartMakeover {
  if (!v || typeof v !== 'object') return exampleMakeover();
  const m = obj(v);
  const tables = (Array.isArray(m.tables) ? m.tables : []).slice(0, MAX_TABLES).map((x, i) => normalizeTable(x, i));
  const good = obj(m.good);
  return {
    mode: m.mode === 'dash' ? 'dash' : 'one',
    dashTitle: str(m.dashTitle, 120),
    tables,
    one: { ...normalizeVisual(m.one, 0), id: 'c0', kind: 'chart' },
    tiles: (Array.isArray(m.tiles) ? m.tiles : []).slice(0, MAX_TILES).map(normalizeVisual),
    ...pageIn(m.pageH),
    good: { specs: recordOf(good.specs, normalizeSpec), cards: recordOf(good.cards, normalizeLook), removed: recordOf(good.removed, bool), ...(typeof good.title === 'string' ? { title: str(good.title, 120) } : {}), ...(addedOf(good.added) ? { added: addedOf(good.added) } : {}), ...rectsIn(good.pos), ...pageIn(good.pageH) },
    marks: recordOf(m.marks, bool),
    also: recordOf(m.also, x => (Array.isArray(x) ? x.filter((t): t is MakeoverChartType => CHART_TYPES.includes(t as MakeoverChartType)) : [])),
    headline: oneOf(m.headline, ['pick', 'write', 'off'] as const, 'pick'),
    heads: (Array.isArray(m.heads) ? m.heads : []).slice(0, 6).map((h: unknown) => str(h, 200)),
    right: Math.max(0, Math.round(num(m.right))),
    point: str(m.point, 400),
    done: str(m.done, 400),
  };
}

/**
 * The task fields the server's AI review reads for a written headline (app/api/ve-answer-review):
 * set when learners write one, cleared otherwise. The course editor and the MCP both save these.
 */
export function headlineReview(m: Pick<ChartMakeover, 'headline' | 'point'>) {
  const write = m.headline === 'write';
  return {
    aiReview: write || undefined,
    expectedAnswer: write ? m.point : undefined,
    context: write ? 'The learner fixed a chart and wrote a one-sentence headline that should say its main point. Review only the headline.' : undefined,
  };
}

export function normalizeLearnerVersion(v: unknown): LearnerVersion {
  const l = obj(v);
  return {
    specs: recordOf(l.specs, normalizeSpec), cards: recordOf(l.cards, normalizeLook), removed: recordOf(l.removed, bool),
    order: Array.isArray(l.order) ? l.order.filter((x: unknown): x is string => typeof x === 'string') : null,
    sizes: recordOf(l.sizes, x => ({ w: Math.max(2, Math.min(6, Math.round(num(obj(x).w, 3)))), h: Math.max(160, Math.min(660, num(obj(x).h, 220))) })),
    ...(typeof l.title === 'string' ? { title: str(l.title, 120) } : {}),
    ...(addedOf(l.added) ? { added: addedOf(l.added) } : {}),
    ...rectsIn(l.pos),
    ...pageIn(l.pageH),
  };
}

// ---- Data ----

export const tableOf = (m: Pick<ChartMakeover, 'tables'>, id: string): MakeoverTable | undefined => m.tables.find(t => t.id === id) ?? m.tables[0];

/** Fields ticked in the Data pane. Until changed: the category and the first number, plus the second on a scatter. */
export function colsOf(t: MakeoverVisual, tbl: MakeoverTable | undefined, type: MakeoverChartType): string[] {
  if (t.cols) return t.cols;
  if (!tbl) return [];
  const nums = tbl.columns.map(c => c.name);
  return [tbl.cat, ...nums.slice(0, type === 'scatter' ? 2 : 1)];
}

/** One row as a chart draws it: label, value, and the second value a scatter plots across. */
export interface DrawRow { l: string; v: number; x: number; i: number }
export interface VisualData { ok: boolean; rows: DrawRow[]; unit: string; valueName: string; xName: string; cat: string }

export function dataOf(t: MakeoverVisual, tbl: MakeoverTable | undefined, type: MakeoverChartType): VisualData {
  if (!tbl) return { ok: false, rows: [], unit: '', valueName: '', xName: '', cat: '' };
  const cols = colsOf(t, tbl, type);
  const picked = tbl.columns.map((c, k) => ({ ...c, k })).filter(c => cols.includes(c.name));
  const scatter = type === 'scatter';
  const ok = cols.includes(tbl.cat) && (scatter ? picked.length >= 2 : picked.length > 0);
  const y = picked[0], x = scatter ? picked[1] : picked[0];
  const rows = ok ? tbl.rows.map((r, i) => ({ l: r.label, v: r.values[y.k] ?? 0, x: r.values[x.k] ?? 0, i })) : [];
  return { ok, rows, unit: y?.unit ?? '', valueName: y?.name ?? '', xName: x?.name ?? '', cat: tbl.cat };
}

// ---- Number cards ----

/** Chart types that draw each ticked number field as its own series. */
export const SERIES_TYPES: MakeoverChartType[] = ['column', 'bar', 'line', 'area'];
export const MAX_SERIES = 3;

/** The series a visual draws: its number fields, when it shows two or more on a column, bar, line or area chart. */
export function seriesOf(t: MakeoverVisual, tbl: MakeoverTable | undefined, type: MakeoverChartType): { names: string[]; vals: number[][] } | null {
  if (!tbl || !SERIES_TYPES.includes(type)) return null;
  const cols = colsOf(t, tbl, type);
  const picked = tbl.columns.map((c, k) => ({ name: c.name, k })).filter(c => cols.includes(c.name)).slice(0, MAX_SERIES);
  if (picked.length < 2) return null;
  return { names: picked.map(c => c.name), vals: tbl.rows.map(r => picked.map(c => r.values[c.k] ?? 0)) };
}

/** Stacking adds the series into one total, so they must share a unit: GHS thousand and a count cannot be added. */
export const canStack = (tbl: MakeoverTable | undefined, names: string[]) => new Set(names.map(n => (tbl?.columns.find(c => c.name === n)?.unit ?? '').trim().toLowerCase())).size < 2;

/** A unit's currency (a three-letter code at its start) and scale (thousand or million). */
export function unitMoney(unit: string): { cur: string; scale: number } {
  const cur = /^([A-Z]{3}\b|[$\u00a3\u20ac\u20b5\u20a6])/.exec(unit.trim())?.[1] ?? '';
  if (/%|^per ?cent/i.test(unit.trim())) return { cur: '%', scale: 1 };
  const scale = /\bmillion/i.test(unit) ? 1e6 : /\bthousand/i.test(unit) ? 1e3 : 1;
  return { cur, scale };
}

/** An amount as a card shows it: $1.14m, 12.4%, 7,950. `cur` is a currency, '%' or nothing. */
export function fmtAmt(x: number, cur: string, dec?: number): string {
  const n = (v: number, auto: number) => v.toLocaleString('en-US', { minimumFractionDigits: dec ?? (auto === 2 ? 2 : 0), maximumFractionDigits: dec ?? auto });
  // Small numbers keep what rounding would lose: a rating of 4.6, a price of $4.60.
  const whole = Math.abs(x) >= 100 || Math.abs(x - Math.round(x)) < 0.005;
  if (!cur || cur === '%') return n(x, whole ? 0 : 1) + cur;
  // A code is set apart from the amount, a symbol is not: GHS 412k, $412k.
  const c = cur.length > 1 ? `${cur} ` : cur;
  if (Math.abs(x) >= 1e6) return `${c}${n(x / 1e6, 2)}m`;
  if (Math.abs(x) >= 1e3) return `${c}${n(x / 1e3, 0)}k`;
  return `${c}${n(x, whole ? 0 : 2)}`;
}

export function parseAmt(s: string): number | null {
  const m = String(s || '').toLowerCase().replace(/,|\s|%$/g, '').replace(/^([a-z]{2,3}|[$\u00a3\u20ac\u20b5\u20a6])(?=[\d.])/, '').match(/^(\d*\.?\d+)([km]?)$/);
  return m ? parseFloat(m[1]) * (m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1) : null;
}

/** `row` that follows the data: the last row, which is the latest period in a table by month or week. */
export const LAST_ROW = '@last';
const PERIOD = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]\b|(week|day|month|quarter|year|wk)\b|(19|20)\d\d\b)/i;
/** Whether a table's rows are periods, in order, so its rows can be compared with earlier ones. */
export const isTimed = (x: MakeoverTable) => /\b(day|date|week|month|quarter|year|period)s?\b/i.test(x.cat) || (x.rows.length > 1 && x.rows.every(r => PERIOD.test(r.label.trim())));

/** How a column becomes one number unless told: percentages do not add up. */
export const aggFor = (c: MakeoverColumn | undefined): CardAgg => (!c ? 'count' : unitMoney(c.unit).cur === '%' ? 'avg' : 'sum');

/** What a card's number is read from: its column, and one row of it (`at`) or all of them. */
function sourceOf(t: MakeoverVisual, tbl: MakeoverTable, look: Partial<CardLook>) {
  const k = tbl.columns.findIndex(c => c.name === t.field), row = look.row ?? t.row ?? '';
  const at = k < 0 || !row ? -1 : row === LAST_ROW ? tbl.rows.length - 1 : tbl.rows.findIndex(r => r.label === row);
  const agg: CardAgg = k < 0 ? 'count' : look.agg ?? t.agg ?? aggFor(tbl.columns[k]);
  const read = (col: number, i: number) => {
    const vals = i >= 0 ? [tbl.rows[i].values[col] ?? 0] : tbl.rows.map(r => (col >= 0 ? r.values[col] ?? 0 : 0)), tot = vals.reduce((a, b) => a + b, 0);
    const n = i >= 0 ? tot : agg === 'count' ? vals.length : !vals.length ? 0 : agg === 'sum' ? tot : agg === 'avg' ? tot / vals.length : agg === 'min' ? Math.min(...vals) : Math.max(...vals);
    return n * (col >= 0 && (agg !== 'count' || i >= 0) ? unitMoney(tbl.columns[col].unit).scale : 1);
  };
  const cur = k >= 0 && (agg !== 'count' || at >= 0) ? unitMoney(tbl.columns[k].unit).cur : '';
  return { k, at, agg, cur, read, counts: agg === 'count' && at < 0 };
}

export interface CompareOption { from: string; name: string; amt: number }
const TARGETS = /\b(budget|target|plan|planned|forecast|goal|quota)\b/i;
const EARLIER = /\b(last|previous|prior|earlier|ly|py|q[1-4]|(19|20)\d\d)\b/i;

/** What a card can be compared with in its table: other columns over the same rows, and for a change, earlier rows. */
export function compareOptions(t: MakeoverVisual, tbl: MakeoverTable | undefined, cmp: CardCompare, look: Partial<CardLook> = {}): CompareOption[] {
  if (!tbl || cmp === 'none') return [];
  const { k, at, cur, read, counts } = sourceOf(t, tbl, look);
  if (k < 0 || counts) return [];
  const likely = cmp === 'target' ? TARGETS : EARLIER;
  const cols = tbl.columns.map((c, i) => ({ from: `col:${c.name}`, name: c.name, amt: read(i, at), i })).filter(o => o.i !== k && unitMoney(tbl.columns[o.i].unit).cur === cur)
    .sort((a, b) => Number(likely.test(b.name)) - Number(likely.test(a.name))).map(({ from, name, amt }) => ({ from, name, amt }));
  const rows = cmp === 'growth' && at > 0 && isTimed(tbl) ? [{ from: 'prev', name: tbl.rows[at - 1].label, amt: read(k, at - 1) }, ...(at > 1 ? [{ from: 'first', name: tbl.rows[0].label, amt: read(k, 0) }] : [])] : [];
  return [...rows, ...cols];
}

/** The settings a comparison starts with: from the data when it clearly has what is needed, else to be typed. */
export function startCompare(t: MakeoverVisual, tbl: MakeoverTable | undefined, cmp: CardCompare, look: Partial<CardLook> = {}): Partial<CardLook> {
  const o = compareOptions(t, tbl, cmp, look)[0], clear = !!o && (o.from === 'prev' || (cmp === 'target' ? TARGETS : EARLIER).test(o.name));
  return { cmp, cmpValue: '', cmpFrom: clear ? o.from : '', cmpLabel: cmp === 'target' && !clear ? 'Target' : '' };
}

export interface CardValue { value: string; label: string; amt: number | null; cur: string; of?: string }

export function cardData(t: MakeoverVisual, tbl: MakeoverTable | undefined, look: Partial<CardLook> = {}): CardValue {
  const none = { value: '', label: 'Tick a field under Fields', amt: null, cur: '' };
  if (!t.field || !tbl) return none;
  const src = sourceOf(t, tbl, look), row = look.row ?? t.row ?? '';
  if (src.k < 0 && t.field !== tbl.cat) return none;
  if (row && src.k >= 0 && src.at < 0) return { ...none, label: `${row} is not in the data` };
  const amt = src.read(src.k, src.at);
  return { value: fmtAmt(amt, src.cur, look.dec ?? t.dec), amt, cur: src.cur, label: t.label || (src.at < 0 ? `${AGG_L[src.agg]} of ${t.field}` : t.field), ...(src.at >= 0 ? { of: tbl.rows[src.at].label } : {}) };
}

/** The tables a card's trend can be drawn from: those with its field, one with periods such as months first. */
export function trendTables(m: ChartMakeover, t: MakeoverVisual, row = t.row ?? ''): MakeoverTable[] {
  // One row of a table that is not by period, such as a region, has no trend of its own: another table's would be of every region.
  const own = tableOf(m, t.table);
  if (row && own && !isTimed(own)) return [];
  return m.tables.filter(x => x.rows.length > 2 && x.columns.some(c => c.name === t.field)).sort((a, b) => Number(isTimed(b)) - Number(isTimed(a)));
}
/** The points of a card's trend, oldest first, or none when no table has them. */
export function trendOf(m: ChartMakeover, t: MakeoverVisual, look: Pick<CardLook, 'trend' | 'trendFrom' | 'row'>): { l: string; v: number }[] | null {
  if (!look.trend || look.trend === 'none') return null;
  const all = trendTables(m, t, look.row ?? t.row), tbl = all.find(x => x.id === look.trendFrom) ?? all[0];
  if (!tbl) return null;
  const k = tbl.columns.findIndex(c => c.name === t.field);
  return tbl.rows.map(r => ({ l: r.label, v: r.values[k] ?? 0 }));
}

export interface CardView extends CardLook { value: string; amt: number | null; cur: string;
  /** The row's name when the card shows one row, such as Aug. */
  of?: string;
  /** What a comparison taken from the data comes to; null when the data no longer has it. */
  cmpAmt?: number | null }

/** A card with a version's changes over the visual. Its value, and a comparison taken from the data, always come from the table. */
export function cardOf(t: MakeoverVisual, tbl: MakeoverTable | undefined, look: Partial<CardLook> = {}): CardView {
  const d = cardData(t, tbl, look), from = (look.cmpFrom ?? t.cmpFrom) || '', cmp = look.cmp ?? t.cmp ?? 'none';
  const hit = from ? compareOptions(t, tbl, cmp, look).find(o => o.from === from) : undefined;
  return {
    ...d, label: look.label ?? d.label, style: look.style ?? t.style ?? 'box', cmp, cmpValue: look.cmpValue ?? t.cmpValue ?? '',
    cmpLabel: hit ? (cmp === 'target' ? hit.name : `vs ${hit.name}`) : from ? '' : look.cmpLabel ?? t.cmpLabel ?? '',
    cmpFrom: from, ...(from ? { cmpAmt: hit?.amt ?? null } : {}),
    trend: look.trend ?? t.trend ?? 'none', trendFrom: look.trendFrom ?? t.trendFrom,
    agg: look.agg ?? t.agg, row: look.row ?? t.row ?? '', lowGood: look.lowGood ?? t.lowGood ?? false, dec: look.dec ?? t.dec,
  };
}
/** A card as the bad version shows it. */
export const baseCard = (t: MakeoverVisual, tbl: MakeoverTable | undefined): CardView => cardOf(t, tbl);

type Compared = Pick<CardView, 'cmpValue'> & Partial<Pick<CardView, 'amt' | 'cur' | 'cmpFrom' | 'cmpAmt' | 'lowGood' | 'dec'>>;
/** Within this much of a target counts as close to it. */
const NEAR = 0.1;

/** How a card stands against its target: met, close, or missed. For a cost, met is at or under it. */
export function targetOf(k: Compared) {
  const tgt = k.cmpFrom ? k.cmpAmt : parseAmt(k.cmpValue);
  if (k.amt == null || !tgt || tgt < 0) return { ok: false as const };
  const share = k.amt / tgt, good = k.lowGood ? k.amt <= tgt : k.amt >= tgt, near = !good && Math.abs(1 - share) <= NEAR;
  return { ok: true as const, amt: tgt, txt: fmtAmt(tgt, k.cur ?? '', k.dec), pct: Math.round(share * 100), good, state: good ? 'good' as const : near ? 'near' as const : 'bad' as const };
}

/** The change: worked out from the data, or read from what was typed, where 6% is up and -4% is down. Percentages change by points. */
export function growthOf(k: Compared) {
  let n: number, unit = '%';
  if (k.cmpFrom) {
    if (k.amt == null || k.cmpAmt == null || (k.cur !== '%' && !k.cmpAmt)) return { ok: false as const };
    if (k.cur === '%') unit = ' points';
    n = Math.round((k.cur === '%' ? k.amt - k.cmpAmt : (k.amt - k.cmpAmt) / Math.abs(k.cmpAmt) * 100) * 10) / 10;
  } else {
    const m = String(k.cmpValue || '').replace(/[\s,+%]/g, '').match(/^-?\d*\.?\d+$/);
    if (!m) return { ok: false as const };
    n = parseFloat(m[0]);
  }
  const show = `${Math.abs(n)}${unit}`;
  return { ok: true as const, n, show, good: n !== 0 && n > 0 !== !!k.lowGood, txt: n === 0 ? 'No change' : `${show} ${n > 0 ? 'up' : 'down'}` };
}

// ---- Versions ----

export const goodSpec = (m: ChartMakeover, t: MakeoverVisual): MakeoverSpec => m.good.specs[t.id] || t.spec || MESSY;
export const learnSpec = (l: LearnerVersion, t: MakeoverVisual): MakeoverSpec => l.specs[t.id] || t.spec || MESSY;
export const goodCard = (m: ChartMakeover, t: MakeoverVisual) => cardOf(t, tableOf(m, t.table), m.good.cards[t.id]);
export const learnCard = (m: ChartMakeover, l: LearnerVersion, t: MakeoverVisual) => cardOf(t, tableOf(m, t.table), l.cards[t.id]);
export const visualsIn = (m: ChartMakeover): MakeoverVisual[] => (m.mode === 'one' ? [m.one] : m.tiles);

// ---- Checks: what changed between the bad and the good version ----

export interface Change { key: string; text: string; check: string; offByDefault?: boolean; alsoFor?: MakeoverChartType }
export interface ChangeGroup { id: string; name: string; items: Change[] }

const colourDesc = (s: MakeoverSpec) => (s.colours === 'focus' ? (s.focus ? `grey with ${s.focus} highlighted` : 'grey with one item highlighted') : s.colours === 'one' ? 'one colour' : 'a colour per item');
const boxName = (k: CardLook) => (k.style === 'plain' ? 'plain number' : 'coloured box');

const nz = (v: string) => String(v || '').trim().toLowerCase();
const fillsOf = (s: MakeoverSpec) => Object.entries(s.fills || {}).sort(([a], [b]) => a.localeCompare(b));
const fillDesc = (s: MakeoverSpec) => (fillsOf(s).length ? andList(fillsOf(s).map(([l, f]) => `${l} ${fillName(f).toLowerCase()}`)) : 'none');
const refDesc = (s: MakeoverSpec) => (s.refLine === 'none' ? 'none' : s.refLine === 'average' ? 'average' : `at ${s.refValue}`);

/** The visual type as the gallery names it: with series, columns and bars are stacked or clustered. */
const typeName = (s: MakeoverSpec, series: string[]) => (series.length > 1 && (s.type === 'column' || s.type === 'bar') ? `${s.stacked ? 'Stacked' : 'Clustered'} ${s.type}` : TYPE_L[s.type]);
/** The chart colours, light then dark: the blue, the grey and the palette a chart draws with. */
export const CHART_INK = {
  light: { blue: '#257de0', grey: '#c9ced6', cat: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#9a6a46', '#6f8a1f', '#5b9bd5', '#d94f4f', '#2bb3c0', '#b58900'] },
  dark: { blue: '#338ced', grey: '#4b515d', cat: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#b07a52', '#7d9b2f', '#5aa3f0', '#eb6263', '#2bb3c0', '#c9a227'] },
};
/** The colour a series is drawn in: its own, else the main colour for the first and the palette for the others. */
const seriesHex = (s: MakeoverSpec, name: string, j: number, ink: typeof CHART_INK.light) => {
  const f = s.seriesFills?.[name];
  return (f === undefined ? (j === 0 ? s.tint || ink.blue : ink.cat[j % ink.cat.length]) : f === 'grey' ? ink.grey : f || ink.blue).toLowerCase();
};
/** Two series look the same when they draw the same colour, however each was set: a custom pick of the default counts. */
const sameSeriesColour = (a: MakeoverSpec, b: MakeoverSpec, name: string, j: number) => [CHART_INK.light, CHART_INK.dark].some(ink => seriesHex(a, name, j, ink) === seriesHex(b, name, j, ink));
const seriesDesc = (s: MakeoverSpec, series: string[]) => andList(series.filter(n => s.seriesFills?.[n] !== undefined).map(n => `${n} ${fillName(s.seriesFills[n]).toLowerCase()}`)) || 'default';
/** With series, items keep their series colours: only Highlight changes the picture, so Multi reads as Mono
 *  and colours on single items are not drawn. */
const asDrawn = (s: MakeoverSpec, series: string[], stackOk = true): MakeoverSpec => (series.length > 1 ? { ...s, colours: s.colours === 'focus' ? 'focus' : 'one', fills: {}, stacked: s.stacked && stackOk } : s);

/** What changed from the bad to the good version. `series` names the number fields a chart with two or more draws. */
export function chartChanges(bad: MakeoverSpec, good: MakeoverSpec, series: string[] = [], stackOk = true): Change[] {
  const out: Change[] = [], b = asDrawn(bad, series, stackOk), g = asDrawn(good, series, stackOk);
  const bn = typeName(b, series), gn = typeName(g, series);
  if (bn !== gn) out.push({ key: 'type', text: `Visual type: ${bn} to ${gn}`, check: `Learners must use a ${gn.toLowerCase()} chart.`, alsoFor: g.type });
  if (b.sort !== g.sort) out.push({ key: 'sort', text: `Sort: ${SORT_L[b.sort]} to ${SORT_L[g.sort]}`, check: `Learners must sort ${SORT_L[g.sort]}.` });
  if (b.axisMin !== g.axisMin) out.push({ key: 'axis', text: `Value axis starts at: ${b.axisMin} to ${g.axisMin}`, check: g.axisMin === 0 ? 'Learners must start the axis at zero.' : `Learners must start the axis at ${g.axisMin}.` });
  // A highlighted item counts only in Highlight: a pick left over from trying it is not a change.
  if (b.colours !== g.colours || (g.colours === 'focus' && b.focus !== g.focus)) out.push({ key: 'colour', text: `Colours: ${colourDesc(b)} to ${colourDesc(g)}`, check: g.colours === 'focus' && g.focus ? `Learners must make ${g.focus} the only item in colour.` : `Learners must use ${colourDesc(g)}.` });
  SHOW.forEach(([k, l]) => { if (!!b[k] !== !!g[k]) out.push({ key: k, text: `${l} turned ${g[k] ? 'on' : 'off'}`, check: `Learners must turn the ${l.toLowerCase()} ${g[k] ? 'on' : 'off'}.` }); });
  if (b.fmt !== g.fmt) out.push({ key: 'fmt', text: `Number format: ${FMT_L[b.fmt]} to ${FMT_L[g.fmt]}`, check: `Learners must show numbers ${g.fmt === 'short' ? 'in short form, such as 1.8K' : g.fmt === 'comma' ? 'with commas, such as 1,840' : 'as plain numbers'}.` });
  if (b.labelPos !== g.labelPos) out.push({ key: 'labelPos', text: `Data labels: ${b.labelPos} to ${g.labelPos}`, check: `Learners must put the data labels ${g.labelPos === 'inside' ? 'inside' : 'outside'} the bars.` });
  if (b.legendPos !== g.legendPos) out.push({ key: 'legendPos', text: `Legend position: ${b.legendPos} to ${g.legendPos}`, check: `Learners must put the legend at the ${g.legendPos}.` });
  if (b.fontSize !== g.fontSize) out.push({ key: 'fontSize', text: `Text size: ${b.fontSize} to ${g.fontSize}`, check: `Learners must use ${g.fontSize} text.` });
  if (b.lineW !== g.lineW) out.push({ key: 'lineW', text: `Line width: ${b.lineW} to ${g.lineW}`, check: `Learners must use a ${g.lineW} line.` });
  if (JSON.stringify(fillsOf(b)) !== JSON.stringify(fillsOf(g))) out.push({ key: 'fills', text: `Item colours: ${fillDesc(b)} to ${fillDesc(g)}`, check: fillsOf(g).length ? `Learners must colour ${fillDesc(g)}.` : 'Learners must clear the colours set on single items.', ...(fillsOf(g).some(([, f]) => isCustomColour(f)) ? { offByDefault: true } : {}) });
  // A custom main colour cannot be matched by eye, so its check starts switched off.
  if (series.length > 1 && series.some((n, j) => !sameSeriesColour(b, g, n, j))) {
    out.push({ key: 'series', text: `Series colours: ${seriesDesc(b, series)} to ${seriesDesc(g, series)}`,
      check: seriesDesc(g, series) === 'default' ? 'Learners must use the default series colours.' : `Learners must colour ${seriesDesc(g, series)}.`,
      ...(series.some(n => isCustomColour(g.seriesFills?.[n] || '')) ? { offByDefault: true } : {}) });
  }
  if (b.tint !== g.tint) out.push({ key: 'tint', text: `Main colour: ${tintName(b.tint)} to ${tintName(g.tint)}`, check: `Learners must use ${tintName(g.tint).toLowerCase()} as the main colour.`, ...(isCustomColour(g.tint) ? { offByDefault: true } : {}) });
  // Likewise the item a note was pinned to counts only while there is a note.
  if (nz(b.note) !== nz(g.note) || (!!g.note.trim() && b.noteOn !== g.noteOn)) out.push({ key: 'note', text: `Note: ${b.note.trim() ? `"${b.note.trim()}"` : 'none'} to ${g.note.trim() ? `"${g.note.trim()}"${g.noteOn ? ` on ${g.noteOn}` : ''}` : 'none'}`, check: g.note.trim() ? `Learners must add a note${g.noteOn ? ` on ${g.noteOn}` : ' to the chart'}.` : 'Learners must remove the note.' });
  if (b.refLine !== g.refLine || (g.refLine === 'value' && b.refValue !== g.refValue)) out.push({ key: 'ref', text: `Reference line: ${refDesc(b)} to ${refDesc(g)}`, check: g.refLine === 'none' ? 'Learners must remove the reference line.' : g.refLine === 'average' ? 'Learners must add an average line.' : `Learners must add a reference line at ${g.refValue}.` });
  if ((b.title || '') !== (g.title || '')) out.push({ key: 'title', text: `Title: "${b.title || 'none'}" to "${g.title || 'none'}"`, check: 'Often better marked as the headline in the next step.', offByDefault: true });
  return out;
}

export function cmpDesc(k: CardView): string {
  if (k.cmp === 'growth') { const g = growthOf(k); return `growth of ${g.ok ? g.txt : '?'}${k.cmpLabel ? ' ' + k.cmpLabel : ''}`; }
  if (k.cmp === 'target') { const t = targetOf(k); return `a ${k.cmpLabel.trim().toLowerCase() || 'target'} of ${t.ok ? t.txt : '?'}`; }
  return 'no comparison';
}
/** Two comparisons match when they mean the same: +6% and 6 are one growth. */
export function cmpKey(k: CardView): string {
  if (k.cmp === 'growth') { const g = growthOf(k); return `g|${g.ok ? g.n : nz(k.cmpValue)}|${nz(k.cmpLabel)}`; }
  if (k.cmp === 'target') { const t = targetOf(k); return `t|${t.ok ? t.amt : nz(k.cmpValue)}`; }
  return 'none';
}

/** Whether a learner's comparison says what the good version's does, typed or taken from the data. */
function sameCompare(a: CardView, b: CardView): boolean {
  if (a.cmp !== b.cmp) return false;
  if (a.cmp === 'growth') { const x = growthOf(a), y = growthOf(b); return x.ok && y.ok ? Math.sign(x.n) === Math.sign(y.n) && Math.abs(x.n - y.n) <= 0.5 : cmpKey(a) === cmpKey(b); }
  if (a.cmp === 'target') { const x = targetOf(a), y = targetOf(b); return x.ok && y.ok ? Math.abs(x.amt - y.amt) <= y.amt * 0.005 : cmpKey(a) === cmpKey(b); }
  return true;
}

const hasTrend = (k: CardLook) => !!k.trend && k.trend !== 'none';

export function cardChanges(b: CardView, g: CardView): Change[] {
  const out: Change[] = [];
  if (g.amt !== b.amt) out.push({ key: 'value', text: `Number shown: ${b.value || 'none'} to ${g.value || 'none'}`, check: `Learners must show ${g.value}${g.of ? ` (${g.of})` : ''} on this card.` });
  if (g.label !== b.label) out.push({ key: 'text', text: `Wording: "${b.label}" to "${g.label}"`, check: 'Learners must reword this card to match.', offByDefault: true });
  if (cmpKey(g) !== cmpKey(b)) out.push({ key: 'cmp', text: `Comparison: ${cmpDesc(b)} to ${cmpDesc(g)}`, check: g.cmp === 'none' ? 'Learners must remove the comparison from this card.' : `Learners must show ${cmpDesc(g)} on this card.` });
  if (hasTrend(g) !== hasTrend(b)) out.push({ key: 'trend', text: `Trend ${hasTrend(g) ? 'added' : 'removed'}`, check: hasTrend(g) ? 'Learners must show the trend on this card.' : 'Learners must remove the trend from this card.' });
  if (g.cmp !== 'none' && !!g.lowGood !== !!b.lowGood) out.push({ key: 'low', text: `${g.lowGood ? 'Lower' : 'Higher'} is better`, check: `Learners must set ${g.lowGood ? 'lower' : 'higher'} as better on this card.` });
  if (g.style !== b.style) out.push({ key: 'style', text: `Style: ${boxName(b)} to ${boxName(g)}`, check: g.style === 'plain' ? 'Learners must show this number plainly, without the coloured box.' : 'Learners must show this number in a coloured box.' });
  return out;
}

export function visualName(m: ChartMakeover, t: MakeoverVisual): string {
  if (t.kind === 'chart') return `${t.spec?.title || 'Untitled chart'} (chart)`;
  if (t.kind === 'text') { const w = (t.label || '').trim().replace(/\s+/g, ' '); return `${w.length > 30 ? `${w.slice(0, 30).trim()}...` : w || 'Empty'} (text box)`; }
  const k = baseCard(t, tableOf(m, t.table));
  return `${[k.value, k.label].filter(Boolean).join(' ')} (number card)`;
}

// ---- References to the data: kept whole when the author renames, and checked before publishing ----

/** After the author renames a row label or a column of one table, points every visual and spec that
 *  named it at the new name, so no check is left asking for a name that is gone. */
export function renameInMakeover(m: ChartMakeover, tableId: string, kind: 'label' | 'column', from: string, to: string): ChartMakeover {
  if (from === to) return m;
  const on = (t: MakeoverVisual) => tableOf(m, t.table)?.id === tableId;
  const sw = (v: string) => (v === from ? to : v);
  const reSpec = (s: MakeoverSpec): MakeoverSpec => (kind === 'column' ? { ...s, seriesFills: Object.fromEntries(Object.entries(s.seriesFills || {}).map(([n, f]) => [sw(n), f])) } : {
    ...s, focus: sw(s.focus), noteOn: sw(s.noteOn),
    fills: Object.fromEntries(Object.entries(s.fills || {}).map(([l, f]) => [sw(l), f])),
  });
  const reLook = <T extends Partial<CardLook>>(k: T): T => (kind === 'column' ? (k.cmpFrom === `col:${from}` ? { ...k, cmpFrom: `col:${to}` } : k) : k.row === from ? { ...k, row: to } : k);
  const reVisual = (t: MakeoverVisual): MakeoverVisual => (!on(t) ? t : kind === 'column'
    ? { ...reLook(t), ...(t.cols ? { cols: t.cols.map(sw) } : {}), ...(t.field !== undefined ? { field: sw(t.field) } : {}) }
    : { ...reLook(t), ...(t.spec ? { spec: reSpec(t.spec) } : {}) });
  const visuals = visualsIn(m);
  const specs = Object.fromEntries(Object.entries(m.good.specs).map(([id, s]) => {
    const t = visuals.find(v => v.id === id);
    return [id, t && on(t) ? reSpec(s) : s];
  }));
  const cards = Object.fromEntries(Object.entries(m.good.cards).map(([id, k]) => {
    const t = visuals.find(v => v.id === id);
    return [id, t && on(t) ? reLook(k) : k];
  }));
  return { ...m, one: reVisual(m.one), tiles: m.tiles.map(reVisual), good: { ...m.good, specs, cards } };
}

/** Names a visual or spec uses that its table no longer has: each one would leave a blank chart or a check no one can pass. */
export function missingRefs(m: ChartMakeover): string[] {
  const out: string[] = [];
  visualsIn(m).forEach(t => {
    if (t.kind === 'text') return;
    const tbl = m.tables.find(x => x.id === t.table), name = visualName(m, t);
    if (!tbl) { out.push(`${name} uses a table that was removed.`); return; }
    const fields = [tbl.cat, ...tbl.columns.map(c => c.name)], labels = tbl.rows.map(r => r.label);
    const looks = t.kind === 'kpi' ? [baseCard(t, tbl), goodCard(m, t)] : [];
    looks.forEach(k => { if (k.row && k.row !== LAST_ROW && !labels.includes(k.row)) out.push(`${name} shows ${k.row}, which is not a row in ${tbl.name || 'its table'}.`); });
    const gone = [...(t.cols || []), ...(t.field ? [t.field] : []), ...looks.flatMap(k => (k.cmp !== 'none' && k.cmpFrom?.startsWith('col:') ? [k.cmpFrom.slice(4)] : []))].filter(f => !fields.includes(f));
    if (gone.length) out.push(`${name} uses ${andList([...new Set(gone)])}, which ${new Set(gone).size > 1 ? 'are' : 'is'} not in ${tbl.name || 'its table'}.`);
    [t.spec, m.good.specs[t.id]].forEach(s => {
      if (!s) return;
      const named = [...(s.colours === 'focus' && s.focus ? [s.focus] : []), ...(s.note.trim() && s.noteOn ? [s.noteOn] : []), ...Object.keys(s.fills || {})];
      const lost = [...new Set(named.filter(l => !labels.includes(l)))];
      if (lost.length) out.push(`${name} names ${andList(lost)}, which ${lost.length > 1 ? 'are' : 'is'} not a row in ${tbl.name || 'its table'}.`);
    });
  });
  return [...new Set(out)];
}

/** The series a chart draws in the good version, which learners cannot change: the fields are the author's. */
const seriesNames = (m: ChartMakeover, t: MakeoverVisual) => seriesOf(t, tableOf(m, t.table), goodSpec(m, t).type)?.names ?? [];
/** Whether the chart's series can be drawn stacked: fields in different units always draw clustered. */
const stackOkOf = (m: ChartMakeover, t: MakeoverVisual) => canStack(tableOf(m, t.table), seriesNames(m, t));

export function changeGroups(m: ChartMakeover): ChangeGroup[] {
  if (m.mode === 'one') return [{ id: 'c0', name: 'Chart', items: chartChanges(m.one.spec || MESSY, goodSpec(m, m.one), seriesNames(m, m.one), stackOkOf(m, m.one)) }];
  return m.tiles.filter(t => t.kind !== 'text').map(t => {
    if (m.good.removed[t.id]) return { id: t.id, name: visualName(m, t), items: [{ key: 'removed', text: 'Deleted from the good version', check: 'Learners must remove this visual.' }] };
    const items = t.kind === 'chart'
      ? chartChanges(t.spec || MESSY, goodSpec(m, t), seriesNames(m, t), stackOkOf(m, t))
      : cardChanges(baseCard(t, tableOf(m, t.table)), goodCard(m, t));
    return { id: t.id, name: visualName(m, t), items };
  }).filter(g => g.items.length);
}

export const markKey = (g: ChangeGroup, c: Change) => `${g.id}:${c.key}`;
export const isMarked = (m: ChartMakeover, g: ChangeGroup, c: Change) => (m.marks[markKey(g, c)] !== undefined ? m.marks[markKey(g, c)] : !c.offByDefault);

/** A check as learners read it: "Sales by Region: Start the axis at zero". */
export function checkLabel(m: ChartMakeover, g: ChangeGroup, c: Change): string {
  const t = (m.mode === 'dash' ? `${g.name.replace(/ \((chart|number card)\)$/, '')}: ` : '') + c.check.replace('Learners must ', '').replace(/\.$/, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** The checks learners are marked on, in order. */
export function markedChecks(m: ChartMakeover): { g: ChangeGroup; c: Change }[] {
  return changeGroups(m).flatMap(g => g.items.map(c => ({ g, c }))).filter(({ g, c }) => isMarked(m, g, c));
}

/** Whether a learner's version meets one check. */
export function passes(m: ChartMakeover, l: LearnerVersion, g: ChangeGroup, c: Change): boolean {
  const t = g.id === 'c0' && m.mode === 'one' ? m.one : m.tiles.find(x => x.id === g.id);
  if (!t) return false;
  if (c.key === 'removed') return !!l.removed[t.id];
  if (m.mode === 'dash' && l.removed[t.id]) return false;
  if (t.kind === 'kpi') {
    const a = learnCard(m, l, t), b = goodCard(m, t);
    if (c.key === 'cmp') return sameCompare(a, b);
    if (c.key === 'value') return a.amt === b.amt;
    if (c.key === 'low') return !!a.lowGood === !!b.lowGood;
    if (c.key === 'style') return a.style === b.style;
    if (c.key === 'trend') return hasTrend(a) === hasTrend(b);
    return nz(a.label) === nz(b.label);
  }
  const series = seriesNames(m, t), ok = stackOkOf(m, t), a = asDrawn(learnSpec(l, t), series, ok), b = asDrawn(goodSpec(m, t), series, ok);
  // With series, stacked or clustered is part of the type, as the gallery shows it.
  const stackable = (x: MakeoverSpec) => series.length > 1 && (x.type === 'column' || x.type === 'bar');
  if (c.key === 'type') return (a.type === b.type || (m.also[markKey(g, c)] || []).includes(a.type)) && (!stackable(a) || !stackable(b) || a.stacked === b.stacked);
  // A chart type that draws no series (a pie, say) cannot show the series colours.
  if (c.key === 'series') return SERIES_TYPES.includes(a.type) && series.every((n, j) => sameSeriesColour(a, b, n, j));
  if (c.key === 'sort') return a.sort === b.sort;
  if (c.key === 'axis') return Number(a.axisMin) === Number(b.axisMin);
  if (c.key === 'colour') {
    if (a.colours !== b.colours || (b.colours === 'focus' && a.focus !== b.focus)) return false;
    if (b.colours !== 'focus') return true;
    // A colour set on a single item draws over Highlight, so judge the picture: each item must be in
    // colour or grey as in the good version. Which hue is the main colour's own check.
    return (tableOf(m, t.table)?.rows || []).every((r, i) => (itemColour(a, r.label, i) === 'grey') === (itemColour(b, r.label, i) === 'grey'));
  }
  if (c.key === 'title') return nz(a.title) === nz(b.title);
  if (c.key === 'fills') {
    // Each item coloured on either side must show the same colour, however the learner got there.
    const idx = new Map((tableOf(m, t.table)?.rows || []).map((r, i) => [r.label, i]));
    return [...new Set([...Object.keys(a.fills || {}), ...Object.keys(b.fills || {})])].every(l => itemColour(a, l, idx.get(l) ?? -1) === itemColour(b, l, idx.get(l) ?? -1));
  }
  if (c.key === 'note') return b.note.trim() ? !!a.note.trim() && a.noteOn === b.noteOn : !a.note.trim();
  if (c.key === 'ref') return a.refLine === b.refLine && (b.refLine !== 'value' || Number(a.refValue) === Number(b.refValue));
  if (c.key === 'fmt' || c.key === 'labelPos' || c.key === 'legendPos' || c.key === 'fontSize' || c.key === 'lineW' || c.key === 'tint') return a[c.key] === b[c.key];
  const k = c.key as (typeof SHOW)[number][0];
  return !!a[k] === !!b[k];
}

export function fixChecks(m: ChartMakeover, l: LearnerVersion): MakeoverCheck[] {
  return markedChecks(m).map(({ g, c }) => ({ text: checkLabel(m, g, c), pass: passes(m, l, g, c), key: markKey(g, c) }));
}

/** The manager's reply to a submitted attempt, built from its checks: how it lands, what works, what
 *  is still off and what happens next. The fix checks come first in an attempt, the headline after. */
export interface ManagerReply { opening: string; works: string; headline: string; close: string }

/** What a check is about, as a manager would name it in praise ("I like the sort order"). */
const PRAISE: Record<string, string> = {
  type: 'the chart type', sort: 'the sort order', axis: 'the axis', colour: 'the colours', fills: 'the item colours', series: 'the series colours', tint: 'the main colour', title: 'the title',
  fmt: 'the number format', labelPos: 'where the labels sit', legendPos: 'where the legend sits', fontSize: 'the text size', lineW: 'the line width',
  legend: 'the legend', grid: 'the gridlines', labels: 'the data labels', axisTitles: 'the axis titles', markers: 'the line markers',
  frame: 'the border', background: 'the background', note: 'the note', ref: 'the reference line', cmp: 'the comparison', style: 'the card style', text: 'the number and its label',
};
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

const REPLY_LIST = 4;

export function managerReply(m: ChartMakeover, a: MakeoverAttempt): ManagerReply {
  const marked = markedChecks(m);
  // Results carry their check's key; older saved results without keys are matched by position.
  const keyed = a.checks.some(c => c.key);
  const fixes = keyed ? a.checks.filter(c => c.key !== HEADLINE_KEY) : a.checks.slice(0, marked.length);
  const head = keyed ? a.checks.filter(c => c.key === HEADLINE_KEY) : a.checks.slice(marked.length);
  const resultOf = (g: ChangeGroup, c: Change, i: number) => (keyed ? fixes.find(x => x.key === markKey(g, c)) : fixes[i]);
  // Praise grouped by visual on a dashboard: "the chart type and the sort order on Sales by Region".
  const byVisual = new Map<string, string[]>();
  const works: string[] = [];
  marked.forEach(({ g, c }, i) => {
    if (!resultOf(g, c, i)?.pass) return;
    const name = g.name.replace(/ \((chart|number card)\)$/, '');
    if (c.key === 'removed') { works.push(`taking ${name} off the page`); return; }
    const what = PRAISE[c.key] || 'the change';
    if (m.mode !== 'dash') { works.push(what); return; }
    if (!byVisual.has(name)) byVisual.set(name, []);
    byVisual.get(name)!.push(what);
  });
  byVisual.forEach((whats, name) => works.push(`${andList(whats)} on ${name}`));
  const todo = fixes.filter(c => !c.pass).length;
  const headOk = head.every(c => c.pass);
  const what = m.mode === 'dash' ? 'dashboard' : 'chart';
  // Changes the checks do not mark still count as work: only an untouched version is told it looks the same.
  const v = a.version, changed = works.length > 0 || Object.keys(v.specs).length > 0 || Object.keys(v.cards).length > 0
    || Object.values(v.removed).some(Boolean) || !!v.order || Object.keys(v.sizes).length > 0 || !!v.added?.length || Object.keys(v.pos || {}).length > 0 || v.pageH !== undefined;
  const opening = !todo && headOk ? `Thank you. This ${what} answers the question at a glance, and it is ready to send.`
    : a.passed ? 'Thank you. This is a real improvement, and it is good enough to send.'
    : changed ? 'Thank you for the changes. It is moving in the right direction, but it is not ready to send yet.'
    : `Thank you for sending this. It still reads much like the ${what} I sent you, so it is not ready to send yet.`;
  return {
    opening,
    works: works.length ? `I like ${andList(works.slice(0, REPLY_LIST))}${works.length > REPLY_LIST ? ', among other things' : ''}.` : '',
    headline: !head.length ? '' : headOk ? 'Your headline makes the point clearly.' : 'The headline does not make the point yet.',
    close: !todo ? '' : a.passed ? 'If you have a moment, the points still open in the checklist would make it even better.'
      : 'Please have another look at the points still open in the checklist and send it back to me.',
  };
}

/** The score: every check counts the same. */
export function scoreOf(checks: MakeoverCheck[]): number {
  return checks.length ? Math.round(checks.filter(x => x.pass).length / checks.length * 100) : 100;
}

// ---- Pasted or uploaded tables ----

const cellNum = (s: string) => {
  const t = s.replace(/[,\s]|%$/g, '').replace(/^([A-Za-z]{2,3}|[$\u00a3\u20ac\u20b5\u20a6])(?=[-\d.])/, '');
  return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null;
};

/** A table from rows of cells (a spreadsheet paste or a CSV): the first column is the category, the
 *  rest numbers. A first row that is not numbers is the header: "Sales (GHS thousand)" is a name and a unit. */
export function tableFromCells(cells: string[][], id: string, name: string, max = MAX_COLUMNS): MakeoverTable | null {
  const rows = cells.map(r => r.map(c => String(c ?? '').trim())).filter(r => r.some(Boolean));
  if (!rows.length) return null;
  const header = rows[0].slice(1).some(c => c && cellNum(c) === null) ? rows[0] : null;
  const body = (header ? rows.slice(1) : rows).filter(r => r[0]);
  const width = Math.min(max, Math.max(0, ...body.map(r => r.length - 1)));
  if (!body.length || width < 1) return null;
  const columns = Array.from({ length: width }, (_, k) => {
    const h = header?.[k + 1] || `Value ${k + 1}`, m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(h);
    return m ? { name: m[1].trim() || `Value ${k + 1}`, unit: m[2].trim() } : { name: h, unit: '' };
  });
  return {
    id, name, cat: header?.[0] || 'Category', columns,
    rows: body.slice(0, MAX_ROWS).map(r => ({ label: r[0].slice(0, 80), values: columns.map((_, k) => cellNum(r[k + 1] || '') ?? 0) })),
  };
}

/** Pasted spreadsheet text: tab-separated, or comma-separated when there are no tabs. */
export const cellsFromText = (text: string): string[][] =>
  text.split(/\r?\n/).map(line => (line.includes('\t') ? line.split('\t') : line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(c => c.replace(/^"(.*)"$/, '$1'))));
