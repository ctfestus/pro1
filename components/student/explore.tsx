'use client';

/**
 * Explore: the whole catalogue, with a padlock on anything the student cannot open.
 *
 * Deliberately a SEPARATE section from My Learning. My Learning answers "what do I do next";
 * padlocks there would only clutter it. This answers "what else is there", which for a free
 * self-serve account is the upsell surface. No existing student's My Learning changes.
 *
 * "All" opens with one learning path at a time (FeaturedPath), then a few of each type with a link
 * to the rest. A tab lists one type in full. On desktop a preview grows out of the card
 * (useCataloguePreview, the same one the home page uses).
 *
 * The padlock is a HINT, not the enforcement. Locked content is refused by the database (RLS on
 * courses and virtual_experiences), and /api/student/catalogue returns display fields only, so a
 * locked card carries no course content to leak.
 */
import { VideoBadge } from '@/components/CoverVideoPlayer';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CaretLeft, CaretRight, Lock, MagnifyingGlass, Trophy } from '@phosphor-icons/react';
import { MenuSelect } from '@/components/MenuSelect';
import { useTenant } from '@/components/TenantProvider';
import { supabase } from '@/lib/supabase';
import { CardMeta, STILL_CARD } from '@/components/CardMeta';
import { FreeTag } from '@/components/FreeAccess';
import { useFreeAccess } from '@/lib/use-free-access';
import type { FreeAccess } from '@/lib/free-access';
import { TYPE_ICON, resolvedCover, type CatalogueItem, type CatalogueType } from '@/components/CataloguePreview';
import { useCataloguePreview } from '@/components/useCataloguePreview';
import { LIGHT_C } from '@/lib/theme';
import { matchesSearch, toPlainText } from '@/lib/plain-text';
import { useToolIcons } from '@/lib/use-tool-icons';
import { exploreTopics, groupCatalogue, matchesTopic, type ExploreAccess } from '@/lib/explore-filter';
import { PriceTag } from '@/components/books/store/PriceTag';
import { DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';

const ROW_TITLE: Record<CatalogueType, string> = {
  course:             'Courses',
  learning_path:      'Learning paths',
  virtual_experience: 'Virtual experiences',
  certification:      'Certifications',
  book:               'Digital products',
};

const TYPE_ORDER: CatalogueType[] = ['course', 'learning_path', 'virtual_experience', 'certification', 'book'];
/** Cards of each type under All: more courses than anything else, until something is searched. */
const PREVIEW = 6;
const PREVIEW_OTHERS = 3;
/** Cards on a type's own tab before "Load more", and how many that adds. */
const PAGE = 9;
/** The first items a learning path lists. */
const PATH_STEPS = 4;

const ACCESS_FILTERS: { value: ExploreAccess; label: string }[] = [
  { value: 'all',  label: 'All access' },
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
];

const LEVEL_FILTERS = ['', 'Beginner', 'Intermediate', 'Advanced'].map(level => ({ value: level, label: level || 'All levels' }));

// Every card is a real link, so middle-click, open-in-new-tab and copy-link work everywhere.
// Every type opens its detail page, the same one the landing page links to. A learning path links
// by id, as the landing page does; starting it from there opens it in My Learning.
// Books open their store page (/books/[slug]), where the learner can buy, read the sample, or
// download one they already have. A book they have only through their program is not in the
// store, so it opens My Books, where it is listed for download.
const directHref = (item: CatalogueItem) =>
  item.type === 'book'
    ? (item.inStore === false ? '/student#products' : `/products/${encodeURIComponent(item.slug || item.id)}`)
    : item.type === 'learning_path'
      ? `/${encodeURIComponent(item.id)}?catalogueType=learning_path`
      : `/${item.slug || item.id}?catalogueType=${encodeURIComponent(item.type)}`;

/** "5 courses", or "5 learning items" for a path that also holds experiences or certifications. */
const pathNote = (item: CatalogueItem) => {
  const list = item.pathItems ?? [];
  if (!list.length) return undefined;
  return `${list.length} ${list.every(i => i.type === 'course') ? 'course' : 'learning item'}${list.length === 1 ? '' : 's'}`;
};

const BLUE = { background: '#3E93FF', color: '#FFFFFF' };
const GRID = 'grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 min-[560px]:gap-6 min-[1100px]:grid-cols-3';
/** The tabs with the filter menus at their right, or under them where all six would not fit. */
const BAR = 'mt-5 flex flex-col-reverse gap-3 xl:flex-row xl:items-end xl:justify-between xl:gap-6 xl:border-b';
/** The filter menus, shaped like the search field; half the row each on a phone. */
const MENUS = 'flex flex-none gap-2 xl:pb-2 max-sm:[&>div]:flex-1';
const MENU_BUTTON = '!h-10 w-full justify-between !gap-0 !rounded-lg !px-3 !font-semibold';
/** The tabs and topics scroll sideways on a phone, without a scrollbar under them. */
const NO_SCROLLBAR = { scrollbarWidth: 'none' } as const;

export function ExploreSection({ C: theme }: { C: typeof LIGHT_C }) {
  const isLight = theme.page === LIGHT_C.page;
  // The catalogue's own ink, as on the public course pages: darker on white, brighter on dark.
  const C = useMemo<typeof LIGHT_C>(() => ({
    ...theme,
    text: isLight ? '#101828' : '#F3F5F8',
    muted: isLight ? '#475467' : '#A8B5C2',
    faint: isLight ? '#667085' : '#94A3B8',
    cardBorder: isLight ? '#E4E7EC' : 'rgba(255,255,255,0.1)',
  }), [theme, isLight]);

  const free = useFreeAccess();
  const [items,   setItems]   = useState<CatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [tab,     setTab]     = useState<'all' | CatalogueType>('all');
  const [topic,   setTopic]   = useState('');
  const [level,   setLevel]   = useState('');
  const [access,  setAccess]  = useState<ExploreAccess>('all');
  const [search,  setSearch]  = useState('');
  const [shown,   setShown]   = useState(PAGE);

  const { openHover, scheduleClose, close: closeHover, portal } = useCataloguePreview({ C });

  useEffect(() => {
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch('/api/student/catalogue', {
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Could not load the catalogue.');
        setItems(Array.isArray(json.items) ? json.items : []);
      } catch (e: any) {
        setError(e?.message || 'Could not load the catalogue.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Locked items used to be sorted to the end of every row. With only some cards shown before
  // "show more", a learner with eight free courses saw no paid ones at all -- not lower down,
  // clipped out -- so the catalogue looked like whatever they already had. The sort did nothing
  // for a subscriber, who has everything unlocked, and hid the rest from everyone else. Anyone
  // who only wants what they can start now picks Free above, which is a choice they can see.
  const grouped = useMemo(
    () => groupCatalogue(
      items.filter(i => matchesTopic(i, topic) && (!level || i.level === level)
        && matchesSearch(search, i.title, i.description, i.category, i.byline, ...(i.topics ?? []), ...(i.skills ?? []), ...(i.tools ?? []))),
      TYPE_ORDER, tab, access) as Map<CatalogueType, CatalogueItem[]>,
    [items, tab, topic, level, access, search],
  );

  const types = TYPE_ORDER.filter(type => items.some(i => i.type === type));
  const paths = items.filter(i => i.type === 'learning_path' && i.pathItems?.length);
  // An experience's category is its industry (Finance, Healthcare), so those stay on its own tab.
  const topics = exploreTopics(items.filter(i => tab === 'all' ? i.type !== 'virtual_experience' : i.type === tab));
  // A topic chosen under All stays on the list after "See all", so it can always be cleared.
  if (topic && !topics.includes(topic)) topics.push(topic);

  const filtered = !!(search.trim() || topic || level || access !== 'all');
  const featured = tab === 'all' && !filtered && paths.length > 0;
  const rows = [...grouped.entries()].filter(([type]) => !(featured && type === 'learning_path'));

  // Any change starts the list from the top, with no preview left over from the old one.
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setShown(PAGE); closeHover(); };
  const openTab = change<'all' | CatalogueType>(setTab);
  const clear = () => { setSearch(''); setTopic(''); setLevel(''); change(setAccess)('all'); };

  const field = {
    background: C.card,
    ['--explore-line' as string]: C.cardBorder,
    ['--explore-focus' as string]: C.faint,
  };

  return (
    <div style={{ color: C.text }}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 className="text-[28px] leading-9 font-bold" style={{ fontFamily: DISPLAY_FONT }}>Explore</h1>
          <p className="mt-1 text-[15px] leading-[22px]" style={{ color: C.muted }}>Find your next course, learning path or virtual experience.</p>
        </div>
        <label className="flex h-11 w-full items-center gap-2 rounded-lg border border-[var(--explore-line)] px-3.5 transition-colors focus-within:border-[var(--explore-focus)] lg:w-[300px]" style={field}>
          <MagnifyingGlass size={18} weight="bold" className="flex-shrink-0" style={{ color: C.faint }} />
          <input value={search} onChange={e => change(setSearch)(e.target.value)} placeholder="Search by title, skill or tool"
            aria-label="Search the catalogue" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none focus-visible:!outline-none" style={{ color: C.text }} />
        </label>
      </div>

      {loading ? <ExploreSkeleton C={C} /> : error ? (
        <p className="py-10 text-center text-sm" style={{ color: C.muted }}>{error}</p>
      ) : <>
        <div className={BAR} style={{ borderColor: C.cardBorder }}>
          <div role="group" aria-label="Content type" className={`flex min-w-0 overflow-x-auto border-b xl:border-b-0 ${types.length > 4 ? 'gap-4' : 'gap-7'}`} style={{ ...NO_SCROLLBAR, borderColor: C.cardBorder }}>
            {(['all', ...types] as const).map(type => {
              const on = tab === type;
              return (
                <button key={type} type="button" aria-pressed={on} onClick={() => { setTopic(''); openTab(type); }}
                  className="h-11 flex-none whitespace-nowrap text-[15px]"
                  style={{ color: on ? C.text : C.muted, fontWeight: on ? 700 : 500, boxShadow: on ? 'inset 0 -3px 0 #3E93FF' : 'none' }}>
                  {type === 'all' ? 'All' : ROW_TITLE[type]}
                </button>
              );
            })}
          </div>
          <div className={MENUS}>
            <MenuSelect label="Show by access" value={access} C={C} className={MENU_BUTTON} options={ACCESS_FILTERS} onChange={change(setAccess)} />
            <MenuSelect label="Show by level" value={level} C={C} className={MENU_BUTTON} options={LEVEL_FILTERS} onChange={change(setLevel)} />
          </div>
        </div>

        {(topics.length > 1 || topic) && (
          <div role="group" aria-label="Topic" className="mt-4 flex gap-2 overflow-x-auto" style={NO_SCROLLBAR}>
            {['', ...topics].map(t => {
              const on = topic === t;
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => change(setTopic)(t)}
                  className="h-9 flex-none whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold"
                  style={on ? BLUE : { background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.cardBorder}` }}>
                  {t || 'All topics'}
                </button>
              );
            })}
          </div>
        )}

        {featured && (
          <section className="mt-7">
            <RowHead title={ROW_TITLE.learning_path} onAll={() => openTab('learning_path')} />
            <FeaturedPath paths={paths} free={free} C={C} isLight={isLight} />
          </section>
        )}

        {rows.map(([type, list]) => {
          const max = tab !== 'all' ? shown : filtered || type === 'course' ? PREVIEW : PREVIEW_OTHERS;
          return (
            <section key={type} className="mt-10">
              <RowHead title={ROW_TITLE[type]} onAll={tab === 'all' && list.length > max ? () => openTab(type) : undefined} />
              <div className={GRID}>
                {list.slice(0, max).map(item => (
                  <div key={item.id} className="min-w-0" onMouseEnter={e => openHover(item, directHref(item), e.currentTarget)} onMouseLeave={scheduleClose}>
                    <ExploreCard item={item} freeUntil={free[item.id]} C={C} isLight={isLight} />
                  </div>
                ))}
              </div>
              {tab !== 'all' && list.length > shown && (
                <div className="mt-8 flex justify-center">
                  <button type="button" onClick={() => setShown(count => count + PAGE)} className="h-11 rounded-lg px-5 text-[15px] font-bold"
                    style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
                    Load more
                  </button>
                </div>
              )}
            </section>
          );
        })}

        {!rows.length && !featured && (
          <div className="mt-16 flex flex-col items-center gap-2 text-center">
            <MagnifyingGlass size={40} weight="duotone" style={{ color: C.faint }} />
            <p className="mt-2 text-lg leading-[26px] font-bold">{filtered ? 'Nothing matches your search' : 'Nothing has been published yet'}</p>
            {filtered && <>
              <p className="text-[15px] leading-[22px]" style={{ color: C.muted }}>Try another word, or remove a filter.</p>
              <button type="button" onClick={clear} className="mt-3 h-12 rounded-lg px-5 text-base font-bold" style={BLUE}>Clear filters</button>
            </>}
          </div>
        )}
      </>}

      {portal}
    </div>
  );
}

function RowHead({ title, onAll }: { title: string; onAll?: () => void }) {
  return (
    <div className="mb-3 flex min-h-11 items-center justify-between gap-4">
      <h2 className="text-[22px] leading-7 font-bold">{title}</h2>
      {onAll && (
        <button type="button" onClick={onAll} className="group inline-flex min-h-11 flex-none items-center gap-2 text-[15px] font-bold">
          <span>See all <span className="max-sm:sr-only">{title.toLowerCase()}</span></span>
          <ArrowRight size={16} weight="bold" className="transition-transform duration-200 group-hover:translate-x-1" />
        </button>
      )}
    </div>
  );
}

/** One learning path at a time: what it is on the left, what the learner completes on the right. */
function FeaturedPath({ paths, free, C, isLight }: { paths: CatalogueItem[]; free: FreeAccess; C: typeof LIGHT_C; isLight: boolean }) {
  const { primaryColor } = useTenant();
  const [index, setIndex] = useState(0);
  const path = paths[index];
  const list = path.pathItems ?? [];
  const cover = resolvedCover(path.coverImage);
  // The coloured header of the public path page: the site's colour, or the button blue on dark.
  const hero = isLight ? primaryColor : '#1A6CD4';
  const step = 'relative flex min-h-[68px] flex-1 items-center gap-3.5';
  const disc = 'grid h-8 w-8 flex-none place-items-center rounded-full text-sm font-bold';
  const thumb = 'h-[42px] w-[72px] flex-none rounded-md object-cover sm:h-12 sm:w-[84px]';
  const more = list.every(i => i.type === 'course') ? 'More courses' : 'More learning items';
  const turn = (by: number) => setIndex((index + by + paths.length) % paths.length);

  return (
    <div className="grid overflow-hidden rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.06),0_8px_24px_-12px_rgba(16,24,40,0.18)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]" style={{ background: C.card }}>
      <div className="relative flex flex-col justify-end overflow-hidden pt-[170px] lg:min-h-[440px] lg:pt-0" style={{ background: hero, color: '#FFFFFF' }}>
        {cover && <>
          <img src={cover} alt="" className="absolute left-0 top-0 h-[220px] w-full object-cover lg:h-[264px]" />
          <span aria-hidden="true" className="absolute -left-px -right-px top-[90px] h-[132px] lg:top-[114px] lg:h-[152px]" style={{ background: `linear-gradient(to bottom, transparent, ${hero})` }} />
        </>}
        <FreeTag until={free[path.id]} />
        <div className="relative px-5 pb-6 lg:px-7 lg:pb-7" aria-live="polite">
          <h3 className="line-clamp-2 text-[26px] leading-8 font-bold tracking-[-0.01em]" style={{ color: '#FFFFFF' }}>{path.title}</h3>
          <p className="mt-2 line-clamp-2 text-[15px] leading-[22px]" style={{ color: 'rgba(255,255,255,0.9)' }}>{toPlainText(path.description)}</p>
          <div className="mt-5 flex items-center justify-between gap-4">
            <Link href={directHref(path)} className="group inline-flex min-h-11 items-center gap-2.5 rounded-lg px-5 text-[15px] font-bold" style={{ background: '#FFFFFF', color: '#101828' }}>
              View path<ArrowRight size={16} weight="bold" className="transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            {paths.length > 1 && (
              <span className="flex gap-2">
                {([[-1, 'Previous learning path', CaretLeft], [1, 'Next learning path', CaretRight]] as const).map(([by, label, Icon]) => (
                  <button key={label} type="button" aria-label={label} onClick={() => turn(by)}
                    className="grid h-11 w-11 place-items-center rounded-lg bg-[rgba(255,255,255,0.16)] transition-colors hover:bg-[rgba(255,255,255,0.28)]" style={{ color: '#FFFFFF' }}>
                    <Icon size={18} weight="bold" />
                  </button>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col p-5 lg:px-7 lg:pb-7 lg:pt-6">
        <p className="mb-4 text-sm leading-5 font-semibold" style={{ color: C.muted }}>What you will complete</p>
        {list.slice(0, PATH_STEPS).map((item, i) => {
          const itemCover = resolvedCover(item.coverImage);
          const TypeIcon = TYPE_ICON[item.type];
          return (
            <div key={item.id} className={step}>
              <span className={disc} style={{ background: isLight ? '#EEF1F5' : '#2A2B34' }}>{i + 1}</span>
              <span aria-hidden="true" className="absolute left-[15px] top-[calc(50%+21px)] h-[calc(100%-42px)] border-l-2 border-dashed" style={{ borderColor: isLight ? '#B4BDC9' : '#4C5462' }} />
              {itemCover
                ? <img src={itemCover} alt="" loading="lazy" className={thumb} />
                : <span className={`grid place-items-center ${thumb}`} style={{ background: C.pill }}><TypeIcon className="h-5 w-5" style={{ color: C.faint }} /></span>}
              <span className="line-clamp-2 text-[15px] leading-5 font-semibold" style={{ textWrap: 'pretty' }}>{item.title}</span>
            </div>
          );
        })}
        <div className={step}>
          <span className={disc} style={{ background: '#F5D77A', color: '#3D2E00' }}><Trophy size={17} weight="fill" /></span>
          <span className="text-[15px] leading-5 font-semibold">{list.length > PATH_STEPS ? `${more}, then your path certificate` : 'Path certificate'}</span>
        </div>
      </div>
    </div>
  );
}

function ExploreCard({ item, freeUntil, C, isLight }: { item: CatalogueItem; freeUntil?: string | null; C: typeof LIGHT_C; isLight: boolean }) {
  const toolIcon = useToolIcons();
  const cover = resolvedCover(item.coverImage);
  const Icon = TYPE_ICON[item.type];
  const isPath = item.type === 'learning_path';
  return (
    <a href={directHref(item)} className={STILL_CARD} style={{ background: C.card, textDecoration: 'none' }}>
      <div className="relative aspect-video w-full overflow-hidden" style={{ background: cover ? '#0b0b0d' : C.pill }}>
        {cover
          ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
          // No cover: the tool's logo on soft grey, or the type's icon.
          : <div className="flex h-full w-full items-center justify-center">
              {item.category && toolIcon(item.category)
                ? <img src={toolIcon(item.category)!} alt="" className="h-12 w-12 object-contain" />
                : <Icon className="h-8 w-8" style={{ color: C.faint }} />}
            </div>}
        {item.category && (
          <span className="absolute left-0 top-3 max-w-[70%] truncate px-3 py-1 text-xs font-bold" style={{ background: '#F5D77A', color: '#3D2E00' }}>{item.category}</span>
        )}
        {item.locked && (
          <span role="img" aria-label="Locked" title="Locked" className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md" style={{ background: C.card, color: C.text }}>
            <Lock size={14} weight="bold" />
          </span>
        )}
        <FreeTag until={freeUntil} />
        {item.coverVideo && <VideoBadge video={item.coverVideo} />}
      </div>
      <div className="flex flex-1 flex-col px-4 pt-3.5 pb-[18px]">
        {/* Two lines kept for the title, so the details line up across a row. */}
        <p className="line-clamp-2 text-base leading-[22px] font-bold min-[560px]:min-h-11" style={{ color: C.text }}>{item.title}</p>
        {item.byline && <p className="mt-1 line-clamp-1 text-sm leading-5" style={{ color: C.muted }}>{item.byline}</p>}
        {item.locked && item.prices?.length ? (
          <PriceTag prices={item.prices} className="mt-1 block text-sm font-bold" style={{ color: C.text }} />
        ) : null}
        {/* A path shows its skills as tags and what it holds where the level goes. */}
        <CardMeta tags={isPath ? item.skills : item.topics} level={item.level} tools={item.tools} note={isPath ? pathNote(item) : undefined}
          isDark={!isLight} text={C.text} muted={C.muted} />
      </div>
    </a>
  );
}

/** The page's shape while the catalogue loads: the filters, the learning path, then cards. */
function ExploreSkeleton({ C }: { C: typeof LIGHT_C }) {
  const bar = { background: C.skeleton };
  const card = { background: C.card };
  return (
    <div className="animate-pulse motion-reduce:animate-none" aria-busy="true" aria-label="Loading the catalogue">
      <div className={BAR} style={{ borderColor: C.cardBorder }}>
        <div className="flex h-11 items-center gap-7 overflow-hidden border-b xl:border-b-0" style={{ borderColor: C.cardBorder }}>
          {[24, 60, 100, 132].map(width => <div key={width} className="h-3.5 flex-none rounded" style={{ ...bar, width }} />)}
        </div>
        <div className={MENUS}>{[0, 1].map(i => <div key={i} className="h-10 w-28 rounded-lg" style={bar} />)}</div>
      </div>
      <div className="mt-4 flex gap-2 overflow-hidden">{[88, 62, 82, 56, 48].map(width => <div key={width} className="h-9 flex-none rounded-lg" style={{ ...bar, width }} />)}</div>
      <div className="mt-7 mb-3 flex h-11 items-center"><div className="h-5 w-40 rounded" style={bar} /></div>
      <div className="grid overflow-hidden rounded-xl lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]" style={card}>
        <div className="h-[340px] lg:h-[440px]" style={bar} />
        <div className="flex flex-col p-5 lg:px-7 lg:py-6">
          <div className="mb-4 h-3.5 w-40 rounded" style={bar} />
          {Array.from({ length: PATH_STEPS + 1 }, (_, i) => (
            <div key={i} className="flex min-h-[68px] flex-1 items-center gap-3.5">
              <div className="h-8 w-8 flex-none rounded-full" style={bar} />
              {i < PATH_STEPS && <div className="h-[42px] w-[72px] flex-none rounded-md sm:h-12 sm:w-[84px]" style={bar} />}
              <div className="h-3.5 w-2/5 rounded" style={bar} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-10 mb-3 flex h-11 items-center"><div className="h-5 w-24 rounded" style={bar} /></div>
      <div className={GRID}>
        {[0, 1, 2].map(i => (
          <div key={i} className="overflow-hidden rounded-xl" style={card}>
            <div className="aspect-video w-full" style={bar} />
            <div className="grid gap-3 px-4 pt-3.5 pb-[18px]">
              <div className="h-4 w-3/4 rounded" style={bar} />
              <div className="h-6 w-1/2 rounded-md" style={bar} />
              <div className="h-3.5 w-1/3 rounded" style={bar} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
