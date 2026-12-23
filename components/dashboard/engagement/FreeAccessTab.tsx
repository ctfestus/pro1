'use client';

// The Free access tab on the Promotions page: every published course, virtual experience, learning
// path and certification with its free state, and two actions for many items at once, Make free
// (with an optional last free day) and End free access. Cohorts and plans keep their access
// throughout (migration 265); the hourly sweep ends a dated promotion by itself.

import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Briefcase, Check, CheckCircle, Minus, MonitorPlay, SealCheck, Stack, Sun, Warning, X, XCircle } from '@phosphor-icons/react';
import { DateField, formatDateKey } from '@/components/DatePicker';
import { MenuSelect } from '@/components/MenuSelect';
import { SearchBox } from '@/components/dashboard/cohorts/StudentsTab';
import { getJson, sendJson } from '@/components/dashboard/subscriptions/api';
import { DISPLAY_FONT, Pill, btnClass, btnStyle, palette } from '@/components/dashboard/subscriptions/ui';
import { modalStyle, type ThemeColors } from '@/lib/theme';
import type { PromotableTable } from '@/lib/free-promotions';

// Ticks, the selected end-date choice and Make free: the shared selection blue in both themes.
const BLUE = '#3E93FF';

type Item = {
  table: PromotableTable;
  id: string;
  title: string;
  free: boolean;
  freeUntil: string | null;
  editable: boolean;
  keeps: string[];
  viaPaths: string[];
  // Ids of the free published learning paths that include it: they open it to everyone too.
  freeVia: string[];
};

const TYPES: Record<PromotableTable, { label: string; plural: string; Icon: ComponentType<{ className?: string }> }> = {
  courses: { label: 'Course', plural: 'Courses', Icon: MonitorPlay },
  virtual_experiences: { label: 'Virtual experience', plural: 'Virtual experiences', Icon: Briefcase },
  learning_paths: { label: 'Learning path', plural: 'Learning paths', Icon: Stack },
  certifications: { label: 'Certification', plural: 'Certifications', Icon: SealCheck },
};
const TYPE_ORDER: PromotableTable[] = ['courses', 'virtual_experiences', 'learning_paths', 'certifications'];

const keyOf = (item: Item) => `${item.table}:${item.id}`;
const shortDay = (key: string) => formatDateKey(key).replace(/ \d{4}$/, '');
const freeLabel = (item: Item) => (item.free ? (item.freeUntil ? `Free until ${formatDateKey(item.freeUntil)}` : 'Free, no end date') : 'Not free');
const openToAll = (item: Item) => item.free || item.freeVia.length > 0;
const keepsAccess = (item: Item) => item.keeps.length > 0 || item.viaPaths.length > 0;
function keepsLabel(item: Item) {
  if (item.keeps.length) return item.keeps.join(', ');
  if (item.viaPaths.length) return `Through the learning path${item.viaPaths.length === 1 ? '' : 's'} ${item.viaPaths.join(', ')}`;
  return 'None. Only free access opens it.';
}

function TypeIcon({ table, size, C }: { table: PromotableTable; size: 'sm' | 'md'; C: ThemeColors }) {
  const { Icon } = TYPES[table];
  return (
    <span aria-hidden="true" className={`${size === 'md' ? 'w-9 h-9 rounded-xl' : 'w-7 h-7 rounded-lg'} grid place-items-center flex-shrink-0`} style={{ background: C.pill, color: C.muted }}>
      <Icon className={size === 'md' ? 'w-[18px] h-[18px]' : 'w-[15px] h-[15px]'} />
    </span>
  );
}

function Tick({ state, C }: { state: 'on' | 'off' | 'mixed'; C: ThemeColors }) {
  return (
    <span aria-hidden="true" className="w-[18px] h-[18px] rounded-md grid place-items-center" style={state === 'off' ? { boxShadow: `inset 0 0 0 2px ${C.faint}` } : { background: BLUE, color: '#FFFFFF' }}>
      {state === 'on' && <Check weight="bold" className="w-3 h-3" />}
      {state === 'mixed' && <Minus weight="bold" className="w-3 h-3" />}
    </span>
  );
}

function Tag({ children, color, background, ring }: { children: string; color: string; background: string; ring?: string }) {
  return (
    <span title={children} className="max-w-[240px] truncate rounded-full px-2 text-xs font-semibold leading-5 whitespace-nowrap"
      style={{ color, background, boxShadow: ring ? `inset 0 0 0 1px ${ring}` : undefined }}>
      {children}
    </span>
  );
}

function Dialog({ title, onClose, C, children }: { title: string; onClose: () => void; C: ThemeColors; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto px-4 pt-28 pb-4"
      style={{ background: 'rgba(15,23,42,0.45)' }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[520px] rounded-2xl p-6 grid gap-5" style={modalStyle(C)}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" autoFocus className="w-9 h-9 -my-1.5 -mr-2 rounded-[10px] grid place-items-center" style={{ color: C.muted }}>
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ItemRow({ item, tag, C }: { item: Item; tag?: ReactNode; C: ThemeColors }) {
  return (
    <div className="flex items-center gap-3 py-2.5" style={{ borderBottom: `1px solid ${C.divider}` }}>
      <TypeIcon table={item.table} size="sm" C={C} />
      <span className="flex-1 min-w-0 text-sm font-semibold" style={{ color: C.text }}>{item.title}</span>
      {tag}
    </div>
  );
}

function TabSkeleton({ C }: { C: ThemeColors }) {
  const bar = (className: string, light = false) => <div className={`rounded-lg ${className}`} style={{ background: C.skeleton, opacity: light ? 0.6 : 1 }} />;
  return (
    <div className="grid gap-5 animate-pulse motion-reduce:animate-none" aria-hidden="true">
      <div className="flex flex-wrap items-center gap-3">
        <div className="h-10 flex-1 min-w-[220px] rounded-xl" style={{ background: C.card }} />
        {bar('h-8 w-28 rounded-full')}
        {bar('h-8 w-28 rounded-full')}
      </div>
      <div className="rounded-2xl" style={{ background: C.card }}>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3.5" style={i ? { borderTop: `1px solid ${C.divider}` } : undefined}>
            {bar('h-[18px] w-[18px] rounded-md', true)}
            {bar('h-9 w-9 rounded-xl')}
            <div className="grid gap-2 flex-1">
              {bar('h-3.5 w-2/5')}
              {bar('h-3 w-24', true)}
            </div>
            {bar('hidden sm:block h-5 w-28 rounded-full', true)}
            {bar('hidden md:block h-3.5 w-48', true)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function FreeAccessTab({ C }: { C: ThemeColors }) {
  const P = palette(C);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'good' | 'warn' | 'bad'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | PromotableTable>('all');
  const [access, setAccess] = useState<'any' | 'free' | 'not'>('any');
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'free' | 'end' | null>(null);
  const [mode, setMode] = useState<'none' | 'date'>('date');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await getJson('/api/free-access', 'Could not load the content list.');
      setItems(data.items ?? []);
    } catch (err: any) {
      setNotice({ tone: 'bad', text: err.message });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const term = search.trim().toLowerCase();
  const shown = items.filter((item) => (type === 'all' || item.table === type)
    && (access === 'any' || (access === 'free') === openToAll(item))
    && (!term || item.title.toLowerCase().includes(term)));
  const pickable = shown.filter((item) => item.editable);
  const allOn = pickable.length > 0 && pickable.every((item) => selected.includes(keyOf(item)));
  const someOn = !allOn && pickable.some((item) => selected.includes(keyOf(item)));
  const chosen = items.filter((item) => selected.includes(keyOf(item)));
  const chosenFree = chosen.filter((item) => item.free);
  const pathTitle = new Map(items.filter((item) => item.table === 'learning_paths').map((item) => [item.id, item.title]));
  const pathNames = (ids: string[]) => ids.map((id) => pathTitle.get(id)).filter(Boolean).join(', ');

  // End free access: a free path that is not being ended in the same action keeps its items open.
  const endingPaths = new Set(chosenFree.filter((item) => item.table === 'learning_paths').map((item) => item.id));
  function endTag(item: Item) {
    const stillVia = item.freeVia.filter((id) => !endingPaths.has(id));
    if (stillVia.length) return <Tag color={P.good} background={C.card} ring={P.goodSoft}>{`Still free via ${pathNames(stillVia)}`}</Tag>;
    return keepsAccess(item) ? null : <Tag color={P.bad} background={P.badSoft}>Nobody keeps access</Tag>;
  }

  // Make free: the end date every chosen item gets, once it is decided.
  const target = mode === 'none' ? '' : until;
  const decided = mode === 'none' || !!until;
  const unchanged = (item: Item) => item.free && (item.freeUntil ?? '') === target;
  const toChange = decided ? chosen.filter((item) => !unchanged(item)) : [];
  function changeTag(item: Item) {
    if (!decided) return null;
    if (unchanged(item)) return <Tag color={C.muted} background={C.pill}>No change</Tag>;
    if (!item.free) return null;
    const label = !item.freeUntil ? 'Gets an end date' : !target ? 'End date removed' : `Was until ${shortDay(item.freeUntil)}`;
    return <Tag color={P.warn} background={P.warnSoft}>{label}</Tag>;
  }

  function toggle(item: Item) {
    const key = keyOf(item);
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }
  function toggleAll() {
    const keys = pickable.map(keyOf);
    setSelected((prev) => (allOn ? prev.filter((k) => !keys.includes(k)) : [...new Set([...prev, ...keys])]));
  }
  function close() {
    if (!busy) setDialog(null);
  }

  function openMakeFree() {
    setMode('date');
    setUntil('');
    setDialog('free');
  }

  async function apply(free: boolean) {
    const changing = free ? toChange : chosenFree;
    setBusy(true);
    try {
      const { changed, skipped } = await sendJson('/api/free-access', 'POST', {
        items: changing.map(({ table, id }) => ({ table, id })),
        free,
        freeUntil: free ? target || null : null,
      }, 'Could not update free access.');
      const itemCount = (n: number) => `${n} item${n === 1 ? '' : 's'}`;
      const done = !free ? `Free access ended for ${itemCount(changed)}. Cohorts and plans keep their access.`
        : target ? `${itemCount(changed)} ${changed === 1 ? 'is' : 'are'} now free until ${formatDateKey(target)} (UTC).`
        : `${itemCount(changed)} ${changed === 1 ? 'is' : 'are'} now free with no end date.`;
      setNotice(skipped > 0
        ? { tone: 'warn', text: `${changed ? `${done} ` : ''}${itemCount(skipped)} could not be changed: ${skipped === 1 ? 'it is' : 'they are'} no longer published or not yours.` }
        : { tone: 'good', text: done });
      setSelected([]);
      setDialog(null);
    } catch (err: any) {
      setNotice({ tone: 'bad', text: err.message });
      setDialog(null);
    } finally {
      setBusy(false);
      load();
    }
  }

  if (loading) return <TabSkeleton C={C} />;

  const today = new Date().toISOString().slice(0, 10);
  const segment = (on: boolean) => (on ? { background: BLUE, color: '#FFFFFF' } : { background: 'transparent', color: C.muted });

  return (
    <div className="grid gap-5">
      {notice && (
        <div role={notice.tone === 'good' ? 'status' : 'alert'} className="rounded-2xl px-4 py-3 text-sm flex items-center gap-3"
          style={notice.tone === 'good' ? { background: C.successBg, color: C.successText }
            : notice.tone === 'warn' ? { background: P.warnSoft, color: P.warn } : { background: C.errorBg, color: C.errorText }}>
          {notice.tone === 'good' ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
            : notice.tone === 'warn' ? <Warning className="w-4 h-4 flex-shrink-0" /> : <XCircle className="w-4 h-4 flex-shrink-0" />}
          <span className="flex-1">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="w-8 h-8 -my-1 grid place-items-center rounded-lg flex-shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by title" C={C} />
        <MenuSelect
          label="Content type"
          value={type}
          onChange={setType}
          options={[{ value: 'all', label: 'All content' }, ...TYPE_ORDER.map((table) => ({ value: table, label: TYPES[table].plural }))]}
          className="!h-8 !py-0 !pl-3 !pr-2.5 !rounded-full !text-xs !font-semibold"
          C={C}
        />
        <MenuSelect
          label="Free access"
          value={access}
          onChange={setAccess}
          options={[{ value: 'any', label: 'Any access' }, { value: 'free', label: 'Free' }, { value: 'not', label: 'Not free' }]}
          className="!h-8 !py-0 !pl-3 !pr-2.5 !rounded-full !text-xs !font-semibold"
          C={C}
        />
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3" style={{ background: C.card }}>
          <span className="text-sm font-semibold" style={{ color: C.text }}>{selected.length} selected</span>
          <button type="button" onClick={() => setSelected([])} className="h-8 px-2.5 rounded-[10px] text-xs font-semibold" style={{ color: C.muted }}>Clear selection</button>
          <div className="flex-1" />
          <button type="button" onClick={() => setDialog('end')} disabled={chosenFree.length === 0}
            title={chosenFree.length ? undefined : 'None of the selected items is free.'}
            className={btnClass} style={btnStyle('danger', C)}>
            End free access
          </button>
          <button type="button" onClick={openMakeFree} className={btnClass} style={{ background: BLUE, color: '#FFFFFF' }}>
            <Sun className="w-4 h-4" />
            Make free
          </button>
        </div>
      )}

      <div className="rounded-2xl overflow-x-auto" style={{ background: C.card }}>
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-[6%] px-4 py-3 text-left" style={{ borderBottom: `1px solid ${C.divider}` }}>
                <button type="button" role="checkbox" aria-checked={allOn ? true : someOn ? 'mixed' : false} aria-label="Select all shown" onClick={toggleAll}
                  disabled={pickable.length === 0} className="w-8 h-8 -m-1.5 grid place-items-center disabled:opacity-40">
                  <Tick state={allOn ? 'on' : someOn ? 'mixed' : 'off'} C={C} />
                </button>
              </th>
              {[['Content', 'w-[42%]'], ['Free access', 'w-[20%]'], ['Cohorts and plans', 'w-[32%]']].map(([label, width]) => (
                <th key={label} scope="col" className={`${width} px-4 py-3 text-left text-xs font-semibold whitespace-nowrap`} style={{ color: C.faint, borderBottom: `1px solid ${C.divider}` }}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((item, index) => {
              const on = selected.includes(keyOf(item));
              const cell = { background: on ? 'rgba(62,147,255,0.06)' : 'transparent', borderTop: index ? `1px solid ${C.divider}` : undefined };
              return (
                <tr key={keyOf(item)}>
                  <td className="px-4 py-3" style={cell}>
                    <button type="button" role="checkbox" aria-checked={on} aria-label={`Select ${item.title}`} onClick={() => toggle(item)}
                      disabled={!item.editable} className="w-8 h-8 -m-1.5 grid place-items-center disabled:opacity-40">
                      <Tick state={on ? 'on' : 'off'} C={C} />
                    </button>
                  </td>
                  <td className="px-4 py-3" style={cell}>
                    <div className="flex items-center gap-3 min-w-0">
                      <TypeIcon table={item.table} size="md" C={C} />
                      <div className="min-w-0">
                        <p className="font-semibold" style={{ color: C.text }}>{item.title}</p>
                        <p className="text-xs mt-0.5" style={{ color: C.muted }}>
                          {TYPES[item.table].label}{item.editable ? '' : ', owned by another instructor'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3" style={cell}>
                    <Pill tone={openToAll(item) ? 'good' : 'mute'} dot={openToAll(item)} C={C}>{item.free || !item.freeVia.length ? freeLabel(item) : 'Free via learning path'}</Pill>
                    {item.freeVia.length > 0 && (
                      <p className="text-xs mt-1" style={{ color: C.muted }}>{item.free ? 'Also free via ' : ''}{pathNames(item.freeVia)}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[13px]" style={{ ...cell, color: keepsAccess(item) ? C.text : C.faint }}>{keepsLabel(item)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-5 py-12 text-center text-sm" style={{ color: C.muted }}>No published content matches this filter.</p>
        )}
      </div>

      <p className="text-xs leading-[18px] max-w-[760px]" style={{ color: C.muted }}>
        Published content only. A free item ends by itself after its last free day (UTC), within the hour. Cohorts and plans keep their access throughout. You can change content you own; the rest is shown for reference.
      </p>

      {dialog === 'free' && (
        <Dialog title="Make free" onClose={close} C={C}>
          <div className="flex flex-wrap items-center gap-3">
            <div role="radiogroup" aria-label="End" className="inline-flex gap-1 p-1 rounded-xl" style={{ background: C.pill }}>
              <button type="button" role="radio" aria-checked={mode === 'none'} onClick={() => setMode('none')} className="h-9 px-3.5 rounded-[9px] text-[13px] font-semibold whitespace-nowrap" style={segment(mode === 'none')}>No end date</button>
              <button type="button" role="radio" aria-checked={mode === 'date'} onClick={() => setMode('date')} className="h-9 px-3.5 rounded-[9px] text-[13px] font-semibold whitespace-nowrap" style={segment(mode === 'date')}>End on a date</button>
            </div>
            {mode === 'date' && (
              <DateField label="Last free day" value={until} onChange={setUntil} min={today} utc clearable={false} suffix="UTC" className="w-56" C={C} />
            )}
          </div>
          <div className="max-h-[264px] overflow-y-auto" style={{ borderTop: `1px solid ${C.divider}` }}>
            {chosen.map((item) => <ItemRow key={keyOf(item)} item={item} tag={changeTag(item)} C={C} />)}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className={btnClass} style={btnStyle('sec', C)}>Cancel</button>
            <button type="button" onClick={() => apply(true)} disabled={busy || toChange.length === 0} className={btnClass} style={{ background: BLUE, color: '#FFFFFF' }}>
              {target ? `Make free until ${formatDateKey(target)}` : 'Make free'}
            </button>
          </div>
        </Dialog>
      )}

      {dialog === 'end' && (
        <Dialog title="End free access" onClose={close} C={C}>
          <div className="max-h-[300px] overflow-y-auto" style={{ borderTop: `1px solid ${C.divider}` }}>
            {chosenFree.map((item) => (
              <ItemRow key={keyOf(item)} item={item} C={C} tag={endTag(item)} />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} disabled={busy} className={btnClass} style={btnStyle('sec', C)}>Cancel</button>
            <button type="button" onClick={() => apply(false)} disabled={busy} className={btnClass} style={btnStyle('danger', C)}>End free access</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
