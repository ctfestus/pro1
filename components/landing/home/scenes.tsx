/**
 * The three animated screens beside the steps of "How learning works": a query checked, a chart
 * fixed and a certificate shared. Each is drawn twice, wide and for a phone, on a fixed grid whose
 * unit (--u) follows the width of the screen, and loops with CSS keyframes written from the times
 * below. A scene is built once, when this file loads, so its keyframe names are the same on the
 * server and in the browser.
 */
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import {
  Briefcase, Certificate, ChartBar, ChartBarHorizontal, ChartLine, ChartPieSlice, Check, CheckCircle,
  DownloadSimple, LinkedinLogo, LinkSimple, MonitorPlay, Play, SealCheck, type Icon,
} from '@phosphor-icons/react';
import { useTenant } from '@/components/TenantProvider';
import { useToolIcons } from '@/lib/use-tool-icons';

type Css = CSSProperties;
type Frame = [time: number, css: string];
type Place = [x: number, y: number, w: number, h: number];

const INK = '#101828', BLUE = '#3E93FF', GREEN = '#16A34A', TEXT = '#475467', FAINT = '#5F6B7A', DEEP_GREEN = '#166534';
const EASE_OUT = 'animation-timing-function:cubic-bezier(.2,.8,.2,1)';
const EDGE = '1px solid #E3E8EF';

/** A length on the scene's grid. */
const u = (v: number) => `calc(${v}*var(--u))`;
const pad = (...v: number[]) => v.map(u).join(' ');
const type = (size: number, line: number, weight = 400, color = INK): Css => ({ fontSize: u(size), lineHeight: u(line), fontWeight: weight, color });

const rules: string[] = [];
/** A looping animation of `loop` seconds through the given moments. */
function animate(loop: number, frames: Frame[]): Css {
  const name = `hp-k${rules.length}`;
  const steps = [...frames].sort((a, b) => a[0] - b[0]).map(([t, css]) => `${Math.max(0, Math.min(100, (t / loop) * 100)).toFixed(2)}%{${css}}`);
  rules.push(`@keyframes ${name}{${steps.join('')}}`);
  return { animation: `${name} ${loop}s linear infinite` };
}

/** Rises in at `from`, and leaves at `to` when it does not stay to the end of the loop. */
function enter(loop: number, from: number, to?: number, rise = 16): Css {
  const off = `opacity:0;transform:translateY(${rise}px)`, on = 'opacity:1;transform:none', gone = 'opacity:0;transform:translateY(-12px)';
  const frames: Frame[] = from > 0 ? [[0, off]] : [];
  frames.push([from, `${off};${EASE_OUT}`], [from + 0.5, on]);
  if (to) frames.push([to, on], [to + 0.3, gone], [loop, gone]);
  else frames.push([loop - 0.35, on], [loop, 'opacity:0;transform:none']);
  // Without motion a part that leaves stays out, so the scene rests on its last picture.
  return { ...(to ? { opacity: 0 } : {}), ...animate(loop, frames) };
}

/** Collects a scene's parts in drawing order. */
function canvas() {
  const parts: ReactNode[] = [];
  const add = (node: ReactNode) => { parts.push(<Fragment key={parts.length}>{node}</Fragment>); };
  const box = (x: number, y: number, w: number, h: number, children: ReactNode, style: Css = {}, motion: Css = {}) => add(
    <div className="hp-an" style={{ position: 'absolute', left: u(x), top: u(y), width: u(w), height: h ? u(h) : undefined, boxSizing: 'border-box', ...style, ...motion }}>{children}</div>);
  /** A button that lifts under the pointer and presses when it is clicked at `click`. */
  const button = (loop: number, [x, y, w, h]: Place, children: ReactNode, bg: string, color: string, click?: number, motion: Css = {}, style: Css = {}, size = 15) => {
    const rest = 'transform:scale(1);box-shadow:0 0 0 0 rgba(62,147,255,0)', ring = 'box-shadow:0 0 0 4px rgba(62,147,255,.32)';
    const press = click ? animate(loop, [[0, rest], [click - 0.35, rest], [click - 0.12, `transform:scale(1.03);${ring}`], [click + 0.06, `transform:scale(.93);${ring}`], [click + 0.32, rest], [loop, rest]]) : {};
    box(x, y, w, h, <div className="hp-an" style={{ width: '100%', height: '100%', borderRadius: u(8), background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: u(8), whiteSpace: 'nowrap', boxSizing: 'border-box', ...type(size, 20, 700, color), ...style, ...press }}>{children}</div>, {}, motion);
  };
  return { parts, add, box, button };
}
type Canvas = ReturnType<typeof canvas>;

const Ico = ({ as: As, size, color, weight = 'bold' }: { as: Icon; size: number; color?: string; weight?: 'bold' | 'fill' | 'duotone' }) =>
  <As weight={weight} color={color} style={{ flex: 'none', width: u(size), height: u(size) }} />;

/** The film pointer: travels on an arc, dips on each click and leaves a ripple. */
function pointer(c: Canvas, loop: number, w: number, h: number, stops: [click: number, x: number, y: number][], size: number) {
  type Point = [number, number];
  const away: Point = [w + 60, h + 50];
  const path: [number, Point][] = [];
  let at = away;
  const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
  const travel = (from: number, to: number, a: Point, b: Point, bow: number) => {
    for (let i = 0; i <= 12; i++) {
      const p = ease(i / 12), dx = b[0] - a[0], dy = b[1] - a[1], r = bow * Math.sin(Math.PI * p);
      path.push([from + ((to - from) * i) / 12, [a[0] + dx * p - dy * r, a[1] + dy * p + dx * r]]);
    }
  };
  stops.forEach(([click, x, y], i) => {
    const previous = i ? stops[i - 1][0] : -9, near = click - previous < 3.4;
    if (!near) {
      if (i) travel(previous + 0.9, previous + 1.7, at, away, -0.08);
      at = away;
    }
    travel(click - (near ? 1.35 : 1.25), click - 0.35, at, [x, y], 0.12);
    at = [x, y];
  });
  const last = stops[stops.length - 1][0];
  travel(last + 1.1, last + 1.95, at, away, -0.08);
  const place = ([x, y]: Point) => `transform:translate(${u(+x.toFixed(1))},${u(+y.toFixed(1))})`;
  const press: Frame[] = [[0, 'transform:scale(1)'], [loop, 'transform:scale(1)']];
  const ripple: Frame[] = [[0, 'opacity:0;transform:scale(.2)'], [loop, 'opacity:0;transform:scale(.2)']];
  for (const [click] of stops) {
    press.push([click - 0.1, 'transform:scale(1)'], [click + 0.03, 'transform:scale(.8)'], [click + 0.22, 'transform:scale(1)']);
    ripple.push([click, 'opacity:0;transform:scale(.2)'], [click + 0.02, `opacity:.95;transform:scale(.25);${EASE_OUT}`], [click + 0.6, 'opacity:0;transform:scale(1.2)']);
  }
  c.add(
    <div className="hp-an hp-ptr" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, zIndex: 5, ...animate(loop, [[0, place(away)], ...path.map(([t, p]): Frame => [t, place(p)]), [loop, place(away)]]) }}>
      <span className="hp-an" style={{ position: 'absolute', left: u(-size * 0.75), top: u(-size * 0.75), width: u(size * 1.5), height: u(size * 1.5), borderRadius: '50%', boxSizing: 'border-box', border: `3px solid ${BLUE}`, background: 'rgba(62,147,255,.2)', opacity: 0, ...animate(loop, ripple) }} />
      <svg className="hp-an" viewBox="0 0 40 44" style={{ position: 'absolute', left: u(-size * 0.15), top: u(-size * 0.1), width: u(size), height: u(size * 1.1), overflow: 'visible', transformOrigin: '15% 9%', filter: 'drop-shadow(0 8px 12px rgba(16,24,40,.32))', ...animate(loop, press) }}>
        <path d="M6 4 L6 33.5 Q6 37 8.8 34.8 L15.2 28.6 L20.6 40.6 Q21.6 42.8 23.8 41.8 L27.2 40.2 Q29.2 39.2 28.2 37 L22.8 25.6 L31.4 25.6 Q35 25.6 32.4 23 L9.4 2.2 Q6 -0.6 6 4 Z" fill={INK} stroke="#FFFFFF" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
    </div>);
}

function screen(phone: boolean, height: number, parts: ReactNode[], label: string) {
  return (
    <div className={phone ? 'hp-scm' : 'hp-scd'} role="img" aria-label={label}
      style={{ containerType: 'inline-size', borderRadius: 12, background: '#FFFFFF', boxShadow: '0 0 0 1px rgba(16,24,40,.05),0 2px 6px rgba(16,24,40,.04),0 34px 70px -22px rgba(16,24,40,.26)' }}>
      <div aria-hidden="true" style={{ '--u': `calc(100cqw/${phone ? 342 : 820})`, position: 'relative', height: u(height), overflow: 'hidden', borderRadius: 12 } as Css}>{parts}</div>
    </div>
  );
}

const resultBar = (c: Canvas, phone: boolean, y: number, motion: Css, text: string) =>
  c.box(phone ? 16 : 28, y, phone ? 310 : 764, 0, <><Ico as={CheckCircle} weight="fill" size={26} color={GREEN} /><span style={{ flex: 1 }}>{text}</span></>,
    { display: 'flex', alignItems: 'center', gap: u(12), minHeight: u(52), padding: pad(8, 16), borderRadius: u(10), background: '#DCFCE7', ...type(phone ? 14 : 16, phone ? 20 : 22, 700, DEEP_GREEN) }, motion);

// --- 1. A query is typed, run on the data and marked correct ---
const Key = ({ children }: { children: ReactNode }) => <span style={{ color: '#1D6FD8', fontWeight: 700 }}>{children}</span>;
const QUERY: [line: ReactNode, length: number][] = [
  [<><Key>SELECT</Key> country,</>, 15],
  [<>{'  '}<Key>SUM</Key>(unit_price * unit) <Key>AS</Key> revenue</>, 35],
  [<><Key>FROM</Key> transactions</>, 17],
  [<><Key>GROUP BY</Key> country</>, 16],
  [<><Key>ORDER BY</Key> revenue <Key>DESC</Key>;</>, 22],
];
const ROWS = [['Country', 'Revenue'], ['Togo', '25,685,020'], ['Senegal', '25,466,980'], ['Nigeria', '24,593,180']];

function SqlLogo() {
  const icon = useToolIcons()('SQL');
  return icon && <img src={icon} alt="" style={{ width: u(28), height: u(28), objectFit: 'contain', flex: 'none' }} />;
}

function lessonScene(phone: boolean) {
  const T = 13, L = phone ? 16 : 28, W = phone ? 310 : 764, c = canvas();
  c.box(L, phone ? 20 : 26, W, 0, <><SqlLogo /><span style={type(phone ? 18 : 22, 28, 700)}>Rank countries by revenue</span></>, { display: 'flex', alignItems: 'center', gap: u(12) });
  c.box(L, phone ? 54 : 62, W, 0, 'Show the total revenue of each country, highest first.', type(phone ? 15 : 17, phone ? 22 : 26, 400, TEXT));
  const [top, height, size, line] = phone ? [110, 204, 12.6, 24] : [102, 226, 18, 29];
  let t = 0.6;
  const lines = QUERY.map(([text, length], i) => {
    const from = t, to = t + length * 0.036;
    t = to + 0.08;
    return (
      <div key={i} style={{ height: u(line) }}>
        <span className="hp-an" style={{ display: 'inline-block', verticalAlign: 'top', overflow: 'hidden', whiteSpace: 'pre', width: `${length}ch`, ...animate(T, [[0, 'width:0;opacity:1'], [from, `width:0;opacity:1;animation-timing-function:steps(${length})`], [to, `width:${length}ch;opacity:1`], [T - 0.35, `width:${length}ch;opacity:1`], [T, `width:${length}ch;opacity:0`]]) }}>{text}</span>
      </div>
    );
  });
  c.box(L, top, W, height, <div style={{ fontFamily: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', ...type(size, line), padding: pad(14, phone ? 14 : 20) }}>{lines}</div>, { border: `${u(1.5)} solid #D5DEE9`, borderRadius: u(10) });
  const y = top + height - 54, small = phone ? 14 : 16;
  const run: Place = phone ? [L + W - 262, y, 112, 42] : [L + W - 302, y, 128, 42];
  const submit: Place = phone ? [L + W - 140, y, 126, 42] : [L + W - 162, y, 146, 42];
  c.button(T, run, <><Ico as={Play} weight="fill" size={14} />Run Code</>, '#EEF2F7', INK, 6, {}, {}, small);
  c.button(T, submit, 'Submit Answer', '#00B85C', '#FFFFFF', 8.9, {}, {}, small);
  const rowsTop = top + height + 14, rowH = phone ? 32 : 36;
  ROWS.forEach(([name, value], i) => c.box(L, rowsTop + i * rowH, W, rowH, <><span>{name}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span></>,
    { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${u(phone ? 14 : 20)}`, borderTop: i ? '1px solid #E8ECF1' : undefined, ...type(small, 22, i ? 500 : 700, i ? INK : FAINT) }, enter(T, 6.3 + i * 0.14)));
  c.box(L, rowsTop, W, rowH * 4 + 62, 'Your results will appear here', { display: 'grid', placeItems: 'center', border: '1.5px dashed #CBD3DD', borderRadius: u(10), ...type(small, 22, 500, '#667085') }, enter(T, 0, 6.05, 0));
  const barTop = rowsTop + rowH * 4 + 10, H = barTop + 52 + (phone ? 24 : 26);
  resultBar(c, phone, barTop, enter(T, 9.2, undefined, 24), 'Correct. Your result matches the expected output.');
  pointer(c, T, phone ? 342 : 820, H, [[6, run[0] + run[2] * 0.84, y + 31], [8.9, submit[0] + submit[2] * 0.86, y + 31]], phone ? 46 : 56);
  return screen(phone, H, c.parts, 'A query is typed, run on the data and marked correct');
}

// --- 2. A manager sends a chart that is hard to read, the learner fixes it and the fix passes ---
const PRODUCTS: [name: string, value: number, color: string][] = [
  ['Dynamics', 9006, '#0F766E'], ['Enterprise services', 8260, '#F59E0B'], ['LinkedIn', 19817, '#0EA5E9'], ['Microsoft 365 Commercial', 101997, '#F97316'],
  ['Microsoft 365 Consumer', 9175, '#84CC16'], ['Other', 109, '#64748B'], ['Search advertising', 15176, '#EF4444'], ['Server products and cloud', 129425, '#2563EB'],
  ['Windows and Devices', 17084, '#EAB308'], ['Xbox', 21790, '#22C55E'],
];
const LARGEST = 129425;
const RANKED = PRODUCTS.map((_, i) => i).sort((a, b) => PRODUCTS[b][1] - PRODUCTS[a][1]);
const SLICES = (() => {
  const total = PRODUCTS.reduce((sum, p) => sum + p[1], 0);
  const point = (angle: number) => `${(50 + 49 * Math.cos(angle)).toFixed(2)} ${(50 + 49 * Math.sin(angle)).toFixed(2)}`;
  let from = -Math.PI / 2;
  return PRODUCTS.map(([, value, color]) => {
    const to = from + (value / total) * 2 * Math.PI;
    const d = `M50 50L${point(from)}A49 49 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(to)}Z`;
    from = to;
    return { d, color };
  });
})();
const Pie = ({ size }: { size: number }) => (
  <svg viewBox="0 0 100 100" style={{ width: u(size), height: u(size), display: 'block' }}>{SLICES.map(s => <path key={s.d} d={s.d} fill={s.color} stroke="#FFFFFF" strokeWidth=".5" />)}</svg>
);
const Legend = ({ size, line }: { size: number; line: number }) => PRODUCTS.map(([name, , color]) => (
  <span key={name} style={{ display: 'flex', alignItems: 'center', gap: u(7), whiteSpace: 'nowrap', ...type(size, line, 400, TEXT) }}>
    <span style={{ width: u(10), height: u(10), borderRadius: 2, background: color, flex: 'none' }} />{name}
  </span>
));

function briefScene(phone: boolean) {
  const T = 21, L = phone ? 16 : 28, W = phone ? 310 : 764, H = phone ? 640 : 556, c = canvas(), opened = 4.8;
  // The clicks: open the task, chart type, sort, colours, data labels, submit.
  const cOpen = 4.3, cType = 6.8, cSort = 8.6, cColour = 10.4, cLabels = 12, cSubmit = 15.4;

  // The brief, with the chart that has to be fixed.
  c.box(L, 24, W, 0, <>
    <span style={{ width: u(48), height: u(48), borderRadius: '50%', background: '#DCEBFF', color: '#1D4ED8', display: 'grid', placeItems: 'center', flex: 'none' }}><Ico as={Briefcase} weight="duotone" size={26} /></span>
    <span><span style={{ display: 'block', ...type(17, 22, 700) }}>Reporting Manager</span><span style={{ display: 'block', ...type(14, 20, 400, FAINT) }}>Finance team</span></span>
  </>, { display: 'flex', alignItems: 'center', gap: u(14) }, enter(T, 0, opened));
  c.box(L, phone ? 92 : 104, phone ? W : 400, 0, 'Fix this chart before it goes to the client', { ...type(phone ? 21 : 27, phone ? 28 : 35, 700), letterSpacing: '-.02em' }, enter(T, 0.15, opened));
  c.box(L, phone ? 164 : 192, phone ? W : 390, 0, ['This chart comes from a draft client pack.', 'Clients need to see at a glance which product line is the largest and how far ahead it is.', 'Best,'].map(p => <p key={p} style={{ margin: `0 0 ${u(12)}` }}>{p}</p>),
    type(phone ? 16 : 18, phone ? 24 : 28, 400, '#344054'), enter(T, 0.35, opened));
  c.box(phone ? L : 470, phone ? 322 : 104, phone ? 310 : 322, phone ? 216 : 322, <>
    <span style={{ display: 'block', textAlign: 'center', ...(phone ? type(14, 20, 700) : type(16, 22, 700)) }}>Revenue by Product FY26</span>
    <span style={{ display: 'flex', justifyContent: 'center', marginTop: u(phone ? 10 : 14) }}><Pie size={phone ? 160 : 240} /></span>
  </>, { border: EDGE, borderRadius: u(10), padding: u(phone ? 12 : 16) }, enter(T, 0.6, opened));
  const open: Place = [L, H - 48 - (phone ? 24 : 40), 170, 48];
  c.button(T, open, 'Fix the chart', BLUE, '#FFFFFF', cOpen, enter(T, 0.9, opened), {}, 16);

  // The report window.
  const a = 5.1, z = 15.9;
  c.box(0, 0, phone ? 342 : 820, 52, <><Ico as={ChartBar} size={24} color="#1D4ED8" /><span>Fix the chart</span></>, { display: 'flex', alignItems: 'center', gap: u(10), padding: `0 ${u(L)}`, borderBottom: '1px solid #E8ECF1', ...type(17, 24, 700) }, enter(T, a, z, 0));
  c.box(L, phone ? 62 : 66, phone ? 310 : 520, 0, <>Revenue by Product FY26 <span style={type(phone ? 13 : 14, 22, 400, FAINT)}>$ million</span></>, type(phone ? 15 : 17, 22, 700), enter(T, a + 0.1, z));
  // The pie leaves when the chart type changes.
  c.box(L, phone ? 104 : 98, phone ? 310 : 520, 0, <><span style={{ flex: 'none' }}><Pie size={phone ? 134 : 262} /></span><span>{phone ? <Legend size={12} line={18} /> : <Legend size={14} line={25} />}</span></>,
    { display: 'flex', alignItems: 'center', gap: u(phone ? 12 : 28) }, enter(T, a + 0.2, cType + 0.05));
  const [rowH, barsTop, nameW, barW, size] = phone ? [20.5, 88, 144, 104, 12] : [28, 96, 184, 268, 14];
  PRODUCTS.forEach(([name, value, color], i) => {
    const rank = RANKED.indexOf(i), first = rank === 0, final = first ? BLUE : '#CBD3DD';
    const sorted = `transform:translateY(${u(+((rank - i) * rowH).toFixed(1))})`;
    const move = animate(T, [[0, 'transform:none;opacity:0'], [cType + 0.2, 'transform:none;opacity:0'], [cType + 0.5, 'transform:none;opacity:1'], [cSort + 0.1, 'transform:none;opacity:1;animation-timing-function:cubic-bezier(.5,0,.2,1)'], [cSort + 0.95, `${sorted};opacity:1`], [z, `${sorted};opacity:1`], [z + 0.3, `${sorted};opacity:0`], [T, `${sorted};opacity:0`]]);
    const grow = animate(T, [[0, `transform:scaleX(0);background:${color}`], [cType + 0.25 + i * 0.03, `transform:scaleX(0);background:${color};${EASE_OUT}`], [cType + 0.95 + i * 0.03, `transform:scaleX(1);background:${color}`], [cColour + 0.08, `transform:scaleX(1);background:${color}`], [cColour + 0.45, `transform:scaleX(1);background:${final}`], [T, `transform:scaleX(1);background:${final}`]]);
    const label = animate(T, [[0, 'opacity:0'], [cLabels + 0.1 + rank * 0.04, 'opacity:0'], [cLabels + 0.4 + rank * 0.04, 'opacity:1'], [T, 'opacity:1']]);
    c.box(L, barsTop + i * rowH, phone ? 310 : 520, rowH, <>
      <span style={{ width: u(nameW), flex: 'none', whiteSpace: 'nowrap', textAlign: 'right' }}>{name}</span>
      <span className="hp-an" style={{ width: u(+Math.max(2, (barW * value) / LARGEST).toFixed(1)), height: u(phone ? 14 : 19), borderRadius: `0 ${pad(3, 3)} 0`, background: final, transformOrigin: 'left', flex: 'none', ...grow }} />
      <span className="hp-an" style={{ marginLeft: u(-3), fontWeight: first ? 700 : 500, color: INK, fontVariantNumeric: 'tabular-nums', ...label }}>{value.toLocaleString('en-US')}</span>
    </>, { opacity: 0, display: 'flex', alignItems: 'center', gap: u(phone ? 9 : 11), ...type(size, 18, 500, TEXT) }, move);
  });

  // The controls. A choice is highlighted from `on` (0 = from the start) until `off`.
  const option = (place: Place, children: ReactNode, choice?: { on: number; off?: number }, click?: number, optionSize = 14) => {
    let mark: ReactNode = null;
    if (choice) {
      const { on, off } = choice;
      const frames: Frame[] = on ? [[0, 'opacity:0'], [on, 'opacity:0'], [on + 0.12, 'opacity:1']] : [[0, 'opacity:1']];
      if (off) frames.push([off, 'opacity:1'], [off + 0.12, 'opacity:0'], [T, 'opacity:0']);
      else frames.push([T, 'opacity:1']);
      mark = <span className="hp-an" style={{ position: 'absolute', inset: 0, borderRadius: u(8), background: 'rgba(62,147,255,.16)', boxShadow: `inset 0 0 0 ${u(2)} ${BLUE}`, opacity: off ? 0 : undefined, ...animate(T, frames) }} />;
    }
    c.button(T, place, <>{mark}<span style={{ position: 'relative', display: 'flex' }}>{children}</span></>, '#F4F7FA', INK, click, enter(T, a + 0.45, z, 8), { position: 'relative' }, optionSize);
  };
  const X = 584;
  if (!phone) c.box(562, 66, 1, 320, null, { background: '#E8ECF1' }, enter(T, a + 0.3, z, 0));
  const labels: [string, number, number][] = phone
    ? [['Chart type', L, 310], ['Sort', L, 354], ['Colours', L, 398], ['Data labels', L, 442]]
    : [['Chart type', X, 66], ['Sort', X, 150], ['Colours', X, 234], ['Data labels', X, 330]];
  labels.forEach(([text, x, y]) => c.box(x, y, 200, 0, text, type(14, 20, 700, TEXT), enter(T, a + 0.4, z, 8)));
  const kind = (i: number): Place => (phone ? [132 + i * 50.3, 302, 43, 36] : [X + i * 54, 92, 46, 42]);
  const sort: Place = phone ? [132, 346, 194, 36] : [X, 176, 208, 42];
  const colours: Place[] = phone ? [[132, 390, 56, 36], [192, 390, 76, 36], [272, 390, 54, 36]] : [[X, 260, 58, 42], [X + 62, 260, 82, 42], [X + 148, 260, 60, 42]];
  const toggle: Place = phone ? [280, 438, 46, 28] : [X + 160, 325, 48, 30];
  const icons: Icon[] = [ChartPieSlice, ChartBarHorizontal, ChartBar, ChartLine];
  icons.forEach((icon, i) => option(kind(i), <Ico as={icon} size={phone ? 20 : 24} />, i === 0 ? { on: 0, off: cType } : i === 1 ? { on: cType } : undefined, i === 1 ? cType : undefined));
  option(sort, 'Largest first', { on: cSort }, cSort);
  ['Mono', 'Highlight', 'Multi'].forEach((name, i) => option(colours[i], name, i === 1 ? { on: cColour } : i === 2 ? { on: 0, off: cColour } : undefined, i === 1 ? cColour : undefined, phone ? 13 : 14));
  const knob = toggle[3] - 6, slid = `transform:translateX(${u(toggle[2] - toggle[3])})`;
  c.box(...toggle, <>
    <span className="hp-an" style={{ position: 'absolute', inset: 0, borderRadius: 99, background: BLUE, ...animate(T, [[0, 'background:#CBD3DD'], [cLabels + 0.02, 'background:#CBD3DD'], [cLabels + 0.2, `background:${BLUE}`], [T, `background:${BLUE}`]]) }} />
    <span className="hp-an" style={{ position: 'absolute', left: u(3), top: u(3), width: u(knob), height: u(knob), borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 1px 3px rgba(16,24,40,.3)', transform: `translateX(${u(toggle[2] - toggle[3])})`, ...animate(T, [[0, 'transform:none'], [cLabels + 0.02, `transform:none;${EASE_OUT}`], [cLabels + 0.25, slid], [T, slid]]) }} />
  </>, {}, enter(T, a + 0.45, z, 8));
  c.box(L, phone ? 482 : 398, W, 0, <>
    <span style={{ display: 'block', ...type(phone ? 13 : 14, 18, 700, FAINT) }}>Your headline</span>
    <span className="hp-an" style={{ display: 'block', minHeight: u(phone ? 44 : 26), marginTop: u(3), ...animate(T, [[0, 'clip-path:inset(0 100% 0 0)'], [13, 'clip-path:inset(0 100% 0 0)'], [14.3, 'clip-path:inset(0 0 0 0)'], [T, 'clip-path:inset(0 0 0 0)']]) }}>Server products and cloud is the largest line, at $129.4 billion.</span>
  </>, { border: `${u(1.5)} solid #D5DEE9`, borderRadius: u(10), padding: pad(9, 14), ...type(phone ? 15 : 18, phone ? 22 : 26, 700) }, enter(T, a + 0.6, z));
  const submit: Place = phone ? [L + W - 120, H - 60, 120, 44] : [L + W - 130, H - 68, 130, 46];
  c.button(T, submit, 'Submit', BLUE, '#FFFFFF', cSubmit, enter(T, a + 0.7, z), {}, 16);

  // The result, with the two charts side by side.
  const r = 16.2;
  c.box(L, phone ? 22 : 26, W, 0, <><Ico as={CheckCircle} weight="fill" size={phone ? 34 : 40} color={GREEN} /><span>
    <span style={{ display: 'block', ...type(phone ? 21 : 27, phone ? 28 : 34, 700), letterSpacing: '-.02em' }}>Passed</span>
    <span style={{ display: 'block', ...type(phone ? 14 : 16, phone ? 20 : 24, 400, TEXT) }}>The client can now see the answer at a glance.</span>
  </span></>, { display: 'flex', alignItems: 'center', gap: u(12) }, enter(T, r));
  const bars = RANKED.map((i, rank) => (
    <span key={i} style={{ display: 'flex', alignItems: 'center', height: u(phone ? 15 : 20) }}>
      <span style={{ width: u(+Math.max(2, ((phone ? 118 : 330) * PRODUCTS[i][1]) / LARGEST).toFixed(1)), height: u(phone ? 10 : 14), borderRadius: `0 ${pad(2, 2)} 0`, background: rank ? '#CBD3DD' : BLUE }} />
    </span>
  ));
  const cardW = phone ? 147 : 374;
  [[phone ? 'You were sent' : 'What you were sent', <span key="before" style={{ display: 'flex', justifyContent: 'center', paddingTop: u(phone ? 12 : 0) }}><Pie size={phone ? 118 : 196} /></span>], ['Your version', bars]].forEach(([title, body], i) =>
    c.box(L + i * (cardW + 16), phone ? 106 : 112, cardW, phone ? 224 : 268, <><span style={{ display: 'block', marginBottom: u(12), ...type(phone ? 14 : 16, phone ? 20 : 24, 700, i ? DEEP_GREEN : FAINT) }}>{title}</span>{body}</>,
      { border: `${u(1.5)} solid ${i ? '#86D9A8' : '#E3E8EF'}`, borderRadius: u(10), padding: u(phone ? 12 : 18) }, enter(T, r + 0.3 + i * 0.35)));
  ['Easy to compare and rank', 'The largest line stands out', 'Every value is shown'].forEach((text, i) =>
    c.box(phone ? L : L + i * 256, phone ? 350 + i * 42 : 404, phone ? W : 252, 0, <><Ico as={CheckCircle} weight="fill" size={24} color={GREEN} /><span>{text}</span></>,
      { display: 'flex', alignItems: 'center', gap: u(9), whiteSpace: 'nowrap', ...type(16, 24, 500) }, enter(T, r + 1 + i * 0.25)));
  resultBar(c, phone, H - (phone ? 76 : 78), enter(T, r + 1.9, undefined, 24), 'Task complete. The next task is now open.');
  const on = ([x, y, w, h]: Place, fx: number, fy: number): [number, number] => [x + w * fx, y + h * fy];
  pointer(c, T, phone ? 342 : 820, H, [[cOpen, ...on(open, 0.88, 0.72)], [cType, ...on(kind(1), 0.72, 0.7)], [cSort, ...on(sort, 0.86, 0.72)], [cColour, ...on(colours[1], 0.8, 0.74)], [cLabels, ...on(toggle, 0.7, 0.7)], [cSubmit, ...on(submit, 0.82, 0.64)]], phone ? 46 : 56);
  return screen(phone, H, c.parts, 'A manager sends a chart that is hard to read, the learner fixes it and the fix passes review');
}

// --- 3. The course is passed, the certificate opens and its link is copied ---
const COURSE = 'SQL for Data Science and Analytics';

/** The site's own logo for dark backgrounds, or its name. */
function CertificateBrand({ s }: { s: number }) {
  const { logoDarkUrl, appName } = useTenant();
  return logoDarkUrl
    ? <img src={logoDarkUrl} alt="" style={{ position: 'absolute', left: u(44 * s), top: u(36 * s), height: u(38 * s), width: 'auto', maxWidth: 'none' }} />
    : <span style={{ position: 'absolute', left: u(44 * s), top: u(42 * s), ...type(20 * s, 26 * s, 700, '#FFFFFF') }}>{appName}</span>;
}

function certificateScene(phone: boolean) {
  const T = 13, L = phone ? 16 : 28, W = phone ? 310 : 764, full = phone ? 342 : 820, H = phone ? 596 : 470, c = canvas(), z = 4.3, mid = full / 2;
  const top = phone ? 96 : 48;
  const arc = 'M18 112a92 92 0 0 1 184 0';
  c.box(mid - 110, top, 220, 124, (
    <svg viewBox="0 0 220 124" style={{ width: '100%', height: '100%', display: 'block' }}>
      <path d={arc} fill="none" stroke="#E6EAEF" strokeWidth="18" strokeLinecap="round" />
      <path className="hp-an" d={arc} pathLength="100" fill="none" stroke={GREEN} strokeWidth="18" strokeLinecap="round" strokeDasharray="100" style={animate(T, [[0, 'stroke-dashoffset:100'], [0.9, `stroke-dashoffset:100;${EASE_OUT}`], [2.1, 'stroke-dashoffset:0'], [T, 'stroke-dashoffset:0']])} />
    </svg>
  ), {}, enter(T, 0, z, 0));
  const centred: Css = { textAlign: 'center', letterSpacing: '-.02em' };
  c.box(mid - 80, top + 62, 160, 0, '100%', { ...centred, ...type(42, 50, 700) }, enter(T, 1.6, z));
  c.box(L, top + 146, W, 0, 'You passed the course', { ...centred, ...type(phone ? 24 : 30, 36, 700) }, enter(T, 0, z));
  c.box(L, top + 190, W, 0, COURSE, { textAlign: 'center', ...type(phone ? 16 : 18, 26, 400, TEXT) }, enter(T, 0, z));
  const view: Place = [mid - 100, top + 250, 200, 52];
  c.button(T, view, 'View certificate', BLUE, '#FFFFFF', 3.8, enter(T, 1.3, z), {}, 17);

  // The certificate, in the site's own colours.
  const a = 4.6, [x, y, w] = phone ? [16, 16, 310] : [28, 28, 500], h = w * 0.7, s = w / 500;
  const line = (at: number, text: string, size: number, weight = 400) => <span style={{ position: 'absolute', left: u(44 * s), top: u(at * s), ...type(size * s, size * 1.3 * s, weight, '#FFFFFF'), whiteSpace: 'nowrap' }}>{text}</span>;
  c.box(x, y, w, h, <>
    <CertificateBrand s={s} />
    {line(104, 'Certificate of Completion', 19, 700)}{line(138, 'This is to certify that', 15)}{line(162, 'Your Name', 36, 700)}{line(216, 'has successfully completed', 15)}{line(238, COURSE, 21, 700)}
    <svg viewBox="0 0 500 60" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: u(54 * s), display: 'block' }}><path d="M0 14C110 -8 180 34 270 34S430 -6 500 12V60H0z" style={{ fill: 'var(--accent)' }} /></svg>
    <span className="hp-an" style={{ position: 'absolute', right: u(34 * s), top: u(34 * s), width: u(74 * s), height: u(74 * s), borderRadius: '50%', background: '#F5D77A', color: '#3D2E00', display: 'grid', placeItems: 'center', ...animate(T, [[0, 'transform:scale(0)'], [a + 0.6, 'transform:scale(0);animation-timing-function:cubic-bezier(.2,1.6,.4,1)'], [a + 1.1, 'transform:scale(1)'], [T, 'transform:scale(1)']]) }}><Ico as={Certificate} weight="duotone" size={42 * s} /></span>
  </>, { background: 'var(--brand)', borderRadius: u(10), overflow: 'hidden', boxShadow: '0 18px 36px -14px rgba(16,24,40,.4)' },
  animate(T, [[0, 'opacity:0;transform:scale(.86) rotate(-3deg)'], [a, 'opacity:0;transform:scale(.86) rotate(-3deg);animation-timing-function:cubic-bezier(.2,1.3,.4,1)'], [a + 0.7, 'opacity:1;transform:none'], [T - 0.35, 'opacity:1;transform:none'], [T, 'opacity:0;transform:none']]));

  const [rx, ry, rw] = phone ? [16, y + h + 16, 310] : [556, 28, 236];
  c.box(rx, ry, rw, 0, <><Ico as={SealCheck} weight="fill" size={22} color={GREEN} />Verified credential</>, { display: 'flex', alignItems: 'center', gap: u(8), ...type(phone ? 15 : 16, 24, 700, DEEP_GREEN) }, enter(T, a + 0.5));
  c.box(rx, ry + (phone ? 30 : 38), rw, 0, COURSE, { ...type(phone ? 19 : 23, phone ? 25 : 30, 700), letterSpacing: '-.02em' }, enter(T, a + 0.6));
  c.box(rx, ry + (phone ? 84 : 108), rw, 0, <>Awarded to <b>Your Name</b></>, type(phone ? 15 : 16, 22, 400, TEXT), enter(T, a + 0.7));
  const [download, share, copy]: Place[] = phone ? [[rx, ry + 120, 150, 46], [rx + 160, ry + 120, 150, 46], [rx, ry + 176, 310, 46]] : [156, 216, 276].map((dy): Place => [rx, ry + dy, rw, 48]);
  const outline: Css = { border: '1px solid #D5DEE9' };
  c.button(T, download, <><Ico as={DownloadSimple} size={18} />Download</>, BLUE, '#FFFFFF', undefined, enter(T, a + 0.85));
  c.button(T, share, <><Ico as={LinkedinLogo} weight="fill" size={20} color="#0A66C2" />{phone ? 'LinkedIn' : 'Add to LinkedIn'}</>, '#FFFFFF', INK, undefined, enter(T, a + 0.95), outline);
  const cCopy = 8.6;
  const state = (icon: Icon, text: string, before: boolean, color: string) => {
    const [first, then] = before ? [1, 0] : [0, 1];
    return <span className="hp-an" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: u(8), color, opacity: before ? 0 : undefined, ...animate(T, [[0, `opacity:${first}`], [cCopy + 0.12, `opacity:${first}`], [cCopy + 0.25, `opacity:${then}`], [T, `opacity:${then}`]]) }}><Ico as={icon} size={18} />{text}</span>;
  };
  c.button(T, copy, <>{state(LinkSimple, 'Copy link', true, INK)}{state(Check, 'Link copied', false, DEEP_GREEN)}</>, '#FFFFFF', INK, cCopy, enter(T, a + 1.05), { ...outline, position: 'relative' });
  resultBar(c, phone, H - 52 - (phone ? 18 : 24), enter(T, cCopy + 0.5, undefined, 24), 'Anyone with this link can confirm that the certificate is genuine.');
  pointer(c, T, full, H, [[3.8, view[0] + view[2] * 0.84, view[1] + 38], [cCopy, copy[0] + copy[2] * 0.82, copy[1] + 33]], phone ? 46 : 56);
  return screen(phone, H, c.parts, 'The course is passed, the certificate opens and its link is copied');
}

/** The short list under a step's text: each line lights up while its part of the scene plays. */
function moments(loop: number, items: [text: string, from: number][]) {
  return items.map(([text, from], i) => {
    const to = items[i + 1]?.[1] ?? loop;
    const during = (on: string, off: string): Frame[] => [
      ...(from ? [[0, off], [from, off]] as Frame[] : [[0, on]] as Frame[]), [from + 0.25, on], [to, on], ...(to < loop ? [[to + 0.25, off], [loop, off]] as Frame[] : []),
    ];
    return (
      <li key={text} className="hp-an relative flex min-h-[46px] items-center gap-3.5 text-[17px] font-bold" style={{ color: 'var(--ink)', ...animate(loop, during('color:var(--ink)', 'color:var(--faint)')) }}>
        <span className="hp-an relative z-[1] h-4 w-4 flex-none rounded-full" style={{ boxSizing: 'border-box', border: `2px solid ${BLUE}`, background: 'var(--card)', ...animate(loop, during(`background:${BLUE};border-color:${BLUE};transform:scale(1.15)`, 'background:var(--card);border-color:var(--track);transform:scale(1)')) }} />
        {text}
        {i < items.length - 1 && <span aria-hidden="true" className="absolute" style={{ left: 7, top: 33, height: 26, borderLeft: '2px dashed var(--track)' }} />}
      </li>
    );
  });
}

export type LearningStep = {
  icon: Icon; title: string; text: string; moments: ReactNode; screens: ReactNode;
  /** Where the scene waits, in milliseconds, until it is on screen: its first full picture. */
  waitsAt: number;
};

export const LEARNING_STEPS: LearningStep[] = [
  { icon: MonitorPlay, title: 'Learn the skill', text: 'Follow a short lesson, then practice it yourself on the same page.', waitsAt: 500,
    moments: moments(13, [['Write the query', 0], ['Run it on real data', 6], ['Get your answer checked', 8.9]]), screens: <>{lessonScene(false)}{lessonScene(true)}</> },
  { icon: Briefcase, title: 'Work through a real brief', text: 'Join a company in a job role and complete the work your manager asks for.', waitsAt: 1450,
    moments: moments(21, [['Read the brief', 0], ['Fix the chart', 4.8], ['Get feedback on your work', 15.9]]), screens: <>{briefScene(false)}{briefScene(true)}</> },
  { icon: Certificate, title: 'Earn a certificate', text: 'Each certificate has its own page, so an employer can confirm that it is genuine.', waitsAt: 600,
    moments: moments(13, [['Pass the course', 0], ['Receive your certificate', 4.3], ['Share the link', 8.6]]), screens: <>{certificateScene(false)}{certificateScene(true)}</> },
];

/** Written by the scenes above, so it has to be read after them. */
export const SCENE_KEYFRAMES = rules.join('\n');
