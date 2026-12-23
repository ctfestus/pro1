'use client';

// The admin Reports page: student sign-ups and course completions by day, week, month and year.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CaretLeft, CaretRight, DownloadSimple, XCircle } from '@phosphor-icons/react';
import { reportExportCSV } from '@/lib/dashboard-export';
import { DARK_C, type ThemeColors } from '@/lib/theme';
import {
  addDays, axisFor, countStudents, inPeriod, longDay, periodName, periodStart, periodTick, periodsBetween, shiftPeriod, toDay,
  type Grouping, type ReportData, type ReportRow,
} from '@/lib/reports';
import { getJson } from '@/components/dashboard/subscriptions/api';
import { Card, CardHead, DISPLAY_FONT, btnClass, btnStyle, plural } from '@/components/dashboard/subscriptions/ui';

type Tab = 'signups' | 'completions';
const TABS: [Tab, string][] = [['signups', 'Sign-ups'], ['completions', 'Course completions']];
const GROUPINGS: [Grouping, string][] = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']];
/** Bars on screen at once. Years are few, so they all show. */
const SPAN = { day: 30, week: 12, month: 12 };
const TOTALS: [Grouping, string, string][] = [
  ['day', 'Today', 'Yesterday'], ['week', 'This week', 'Last week'], ['month', 'This month', 'Last month'], ['year', 'This year', 'Last year'],
];
const PLOT_HEIGHT = 250;
const LIST_STEP = 100;

function Segments<T extends string>({ label, options, value, onChange, C }: {
  label: string; options: [T, string][]; value: T; onChange: (value: T) => void; C: ThemeColors;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 p-1 rounded-xl" style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className="h-8 px-3 rounded-lg text-sm font-semibold whitespace-nowrap"
          style={value === id ? { background: C.cta, color: C.ctaText } : { color: C.muted }}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Chart({ by, periods, groups, noun, selected, onSelect, C }: {
  by: Grouping; periods: string[]; groups: ReportRow[][]; noun: string;
  selected: string | null; onSelect: (period: string) => void; C: ThemeColors;
}) {
  const [active, setActive] = useState<number | null>(null);
  const { step, top } = axisFor(Math.max(0, ...groups.map(g => g.length)));
  const lines = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  // Label every bar when they fit, otherwise every few, always including the latest.
  const labelled = (index: number, room: number) => (periods.length - 1 - index) % Math.ceil(periods.length / room) === 0;
  const at = active != null && active < periods.length ? active : null;
  const middle = at == null ? 0 : ((at + 0.5) / periods.length) * 100;

  return (
    <div className="mt-4 pl-9">
      <div className="relative" style={{ height: PLOT_HEIGHT }} onPointerLeave={() => setActive(null)}>
        {lines.map(v => (
          <div key={v} className="absolute inset-x-0" style={{ bottom: `${(v / top) * 100}%`, borderTop: `1px solid ${C.divider}` }}>
            <span className="absolute right-full mr-2 text-xs leading-4 tabular-nums" style={{ top: -8, color: C.faint }}>{v}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex gap-0.5">
          {periods.map((period, i) => (
            <button key={period} type="button" aria-pressed={selected === period} aria-label={`${periodName(by, period)}: ${plural(groups[i].length, noun)}`}
              onClick={() => onSelect(period)} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              className="flex-1 min-w-0 h-full flex items-end justify-center rounded" style={{ background: at === i ? C.pill : 'transparent' }}>
              <span className="block w-[78%] max-w-[52px] rounded-t transition-opacity"
                style={{ height: `${(groups[i].length / top) * 100}%`, background: C.cta, opacity: selected && selected !== period ? 0.35 : 1 }} />
            </button>
          ))}
        </div>
        {at != null && (
          <div role="status" className="absolute z-10 pointer-events-none rounded-[10px] px-3 py-2 text-xs whitespace-nowrap"
            style={{
              background: C.card, color: C.text, boxShadow: '0 6px 24px rgba(0,0,0,0.2)',
              left: `${middle}%`, transform: `translateX(-${middle}%)`,
              bottom: Math.min(PLOT_HEIGHT - 52, (groups[at].length / top) * PLOT_HEIGHT + 8),
            }}>
            <strong className="block text-sm font-semibold">{plural(groups[at].length, noun)}</strong>
            {periodName(by, periods[at])}
          </div>
        )}
      </div>
      <div className="flex gap-0.5 mt-2 h-4" aria-hidden="true">
        {periods.map((period, i) => (
          <span key={period} className="flex-1 min-w-0 flex justify-center text-xs leading-4 whitespace-nowrap" style={{ color: C.faint }}>
            <span className={labelled(i, 5) ? (labelled(i, 12) ? '' : 'md:hidden') : (labelled(i, 12) ? 'hidden md:inline' : 'hidden')}>{periodTick(by, period)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function ReportsSection({ C: theme }: { C: ThemeColors }) {
  // As on Students and Subscriptions: the dark-mode blue for buttons and selection controls.
  const C = useMemo(() => ({ ...theme, cta: DARK_C.cta }), [theme]);
  const [data, setData] = useState<ReportData | null>(null);
  const [today, setToday] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('signups');
  const [by, setBy] = useState<Grouping>('day');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [shown, setShown] = useState(LIST_STEP);

  const load = useCallback(() => getJson('/api/admin/reports', 'Could not load the reports.')
    .then((report: ReportData) => { setToday(toDay(Date.now())); setData(report); })
    .catch((err: any) => setError(err?.message || 'Could not load the reports.')), []);
  useEffect(() => { load(); }, [load]);

  const { signups, completions, names, titles } = useMemo(() => {
    const newestFirst = (a: { date: string }, b: { date: string }) => Date.parse(b.date) - Date.parse(a.date);
    return {
      signups: [...(data?.students ?? [])].sort(newestFirst).map((s): ReportRow => ({ studentId: s.id, day: toDay(s.date) })),
      completions: [...(data?.completions ?? [])].sort(newestFirst).map((c): ReportRow => ({ studentId: c.studentId, courseId: c.courseId, day: toDay(c.date) })),
      names: new Map((data?.students ?? []).map(s => [s.id, s.name])),
      titles: new Map((data?.courses ?? []).map(c => [c.id, c.title])),
    };
  }, [data]);

  const heading = (action?: React.ReactNode) => (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] leading-9 font-semibold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>Reports</h1>
        <p className="text-sm mt-1" style={{ color: C.muted }}>Student sign-ups and course completions over time.</p>
      </div>
      {action}
    </div>
  );

  if (!data) {
    return (
      <div className="space-y-5 pb-12">
        {heading()}
        {error ? (
          <div role="alert" className="rounded-2xl px-4 py-3 text-sm flex items-center gap-3" style={{ background: C.errorBg, color: C.errorText }}>
            <XCircle size={16} className="flex-shrink-0" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => { setError(''); load(); }} className="text-xs font-semibold">Try again</button>
          </div>
        ) : (
          <div className="space-y-5 animate-pulse" aria-label="Loading reports">
            <div className="h-10 w-60 rounded-xl" style={{ background: C.card }} />
            <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
              {[1, 2, 3, 4, 5].map(i => <div key={i} className="h-28 rounded-2xl last:col-span-2 xl:last:col-span-1" style={{ background: C.card }} />)}
            </div>
            <div className="h-[368px] rounded-2xl" style={{ background: C.card }} />
            <div className="h-72 rounded-2xl" style={{ background: C.card }} />
          </div>
        )}
      </div>
    );
  }

  const isCompletions = tab === 'completions';
  const rows = isCompletions ? completions : signups;
  const noun = isCompletions ? 'completion' : 'sign-up';
  // Rows run newest first, so the last one is the first on record.
  const first = rows.length ? rows[rows.length - 1].day : today;
  const pick = (change: () => void) => { change(); setSelected(null); setShown(LIST_STEP); };

  const totals = TOTALS.map(([grouping, label, before]) => {
    const start = periodStart(grouping, today);
    const now = inPeriod(rows, start, shiftPeriod(grouping, start, 1));
    const previous = inPeriod(rows, shiftPeriod(grouping, start, -1), start).length;
    return {
      label, n: now.length,
      sub: isCompletions ? `By ${plural(countStudents(now), 'student')}` : start <= first ? `First ${grouping} on record` : `${before}: ${previous}`,
    };
  });
  totals.push({
    label: 'All time', n: rows.length,
    sub: isCompletions
      ? `${countStudents(completions)} of ${plural(signups.length, 'student')} completed at least one course`
      : rows.length ? `Since ${longDay(first)}` : 'No sign-ups yet',
  });

  const span = by === 'year' ? periodsBetween('year', first, today).length : SPAN[by];
  const last = shiftPeriod(by, periodStart(by, today), -page * span);
  const periods = Array.from({ length: span }, (_, i) => shiftPeriod(by, last, i - span + 1));
  const from = periods[0];
  const before = shiftPeriod(by, last, 1);
  const rangeText = `${longDay(from)} to ${longDay(before > today ? today : addDays(before, -1))}`;
  const inRange = inPeriod(rows, from, before);
  const listed = selected ? inPeriod(rows, selected, shiftPeriod(by, selected, 1)) : inRange;
  const listedText = selected ? periodName(by, selected) : rangeText;

  const courseCounts = (list: ReportRow[]) => list.reduce((m, r) => m.set(r.courseId!, (m.get(r.courseId!) ?? 0) + 1), new Map<string, number>());
  const listedByCourse = courseCounts(listed);
  const byCourse = isCompletions
    ? [...courseCounts(completions)].map(([id, all]) => ({ id, all, period: listedByCourse.get(id) ?? 0 })).sort((a, b) => b.period - a.period || b.all - a.all)
    : [];

  /** The whole history at the chosen grouping, not only the bars on screen. */
  const exportCsv = () => reportExportCSV(
    isCompletions ? ['Period', 'Starts', 'Course completions', 'Students'] : ['Period', 'Starts', 'Sign-ups'],
    periodsBetween(by, first, today).map(period => {
      const list = inPeriod(rows, period, shiftPeriod(by, period, 1));
      return isCompletions ? [periodName(by, period), period, list.length, countStudents(list)] : [periodName(by, period), period, list.length];
    }),
    `${isCompletions ? 'course-completions' : 'sign-ups'}-by-${by}.csv`,
  );

  const th = 'px-5 py-3 text-xs font-semibold whitespace-nowrap';
  const td = 'px-5 py-3';
  const line = { borderTop: `1px solid ${C.divider}` };
  const empty = (text: string) => <p className="px-5 py-12 text-center text-sm" style={{ color: C.muted }}>{text}</p>;

  return (
    <div className="space-y-5 pb-12">
      {heading(
        <button type="button" onClick={exportCsv} disabled={!rows.length} className={btnClass} style={btnStyle('sec', C)}>
          <DownloadSimple size={16} />
          Export CSV
        </button>,
      )}

      <Segments label="Report" options={TABS} value={tab} onChange={v => pick(() => { setTab(v); setPage(0); })} C={C} />

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
        {totals.map(t => (
          <Card key={t.label} C={C} className="p-4 last:col-span-2 xl:last:col-span-1">
            <p className="text-[28px] leading-9 font-semibold tabular-nums" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{t.n.toLocaleString('en-GB')}</p>
            <p className="text-sm font-semibold" style={{ color: C.text }}>{t.label}</p>
            <p className="text-xs mt-1" style={{ color: C.muted }}>{t.sub}</p>
          </Card>
        ))}
      </div>

      <Card C={C} className="px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{isCompletions ? 'Course completions' : 'Sign-ups'} by {by}</h2>
            <p className="text-xs mt-1" style={{ color: C.muted }}>{inRange.length.toLocaleString('en-GB')} from {rangeText}. Select a bar to see who.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segments label="Group by" options={GROUPINGS} value={by} onChange={v => pick(() => { setBy(v); setPage(0); })} C={C} />
            <div className="flex gap-2">
              <button type="button" aria-label="Earlier" disabled={from <= first} onClick={() => pick(() => setPage(page + 1))} className="w-10 h-10 rounded-xl grid place-items-center disabled:opacity-40" style={btnStyle('sec', C)}><CaretLeft size={16} /></button>
              <button type="button" aria-label="Later" disabled={page === 0} onClick={() => pick(() => setPage(page - 1))} className="w-10 h-10 rounded-xl grid place-items-center disabled:opacity-40" style={btnStyle('sec', C)}><CaretRight size={16} /></button>
            </div>
          </div>
        </div>
        <Chart by={by} periods={periods} groups={periods.map(p => inPeriod(inRange, p, shiftPeriod(by, p, 1)))} noun={noun}
          selected={selected} onSelect={p => { setSelected(selected === p ? null : p); setShown(LIST_STEP); }} C={C} />
      </Card>

      <div className={isCompletions ? 'grid xl:grid-cols-2 gap-4 items-start' : ''}>
        {isCompletions && (
          <Card C={C} className="overflow-hidden">
            <CardHead title="Completions by course" sub={listedText} C={C} />
            {byCourse.length ? (
              <div className="max-h-[430px] overflow-auto">
                <table className="w-full text-sm" style={{ color: C.text }}>
                  <thead><tr style={{ color: C.faint }}><th className={`${th} text-left`}>Course</th><th className={`${th} text-right`}>This period</th><th className={`${th} text-right`}>All time</th></tr></thead>
                  <tbody>
                    {byCourse.map(c => (
                      <tr key={c.id} style={line}>
                        <td className={`${td} font-semibold`}>{titles.get(c.id) ?? 'Untitled course'}</td>
                        <td className={`${td} text-right tabular-nums`}>{c.period}</td>
                        <td className={`${td} text-right tabular-nums`}>{c.all}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : empty('No course has been completed yet.')}
          </Card>
        )}

        <Card C={C} className="overflow-hidden">
          <CardHead title={isCompletions ? 'Who completed a course' : 'Who signed up'} sub={listedText} C={C} />
          {listed.length ? (
            <div className="max-h-[430px] overflow-auto">
              <table className="w-full text-sm" style={{ color: C.text }}>
                <thead><tr style={{ color: C.faint }}><th className={`${th} text-left`}>Student</th>{isCompletions && <th className={`${th} text-left`}>Course</th>}<th className={`${th} text-right`}>{isCompletions ? 'Completed' : 'Signed up'}</th></tr></thead>
                <tbody>
                  {listed.slice(0, shown).map(r => (
                    <tr key={`${r.studentId}|${r.courseId ?? ''}`} style={line}>
                      <td className={`${td} font-semibold break-words`}>{names.get(r.studentId)}</td>
                      {isCompletions && <td className={td}>{titles.get(r.courseId!) ?? 'Untitled course'}</td>}
                      <td className={`${td} text-right whitespace-nowrap`}>{longDay(r.day)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {listed.length > shown && (
                <div className="p-4 text-center" style={line}>
                  <button type="button" onClick={() => setShown(shown + LIST_STEP)} className={btnClass} style={btnStyle('ghost', C)}>Show more</button>
                </div>
              )}
            </div>
          ) : empty(`No ${noun}s in this period.`)}
        </Card>
      </div>
    </div>
  );
}
