'use client';

/**
 * The learning paths each plan opens. With one plan and a few paths, a photo card per path; with
 * several plans, plan tabs over compact cards that open to their courses. A phone gets one list
 * that opens in place either way. Courses light up along the route as the visitor scrolls.
 */
import { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import { CaretDown, Certificate } from '@phosphor-icons/react';
import type { ProgrammeItem } from '@/lib/get-landing-page-data';
import type { PricingPlan } from '@/lib/pricing-contract';
import { durationLabel, formatMoney, priceForLength } from '@/lib/pricing-offer';
import { toPlainText } from '@/lib/plain-text';
import { useToolIcons } from '@/lib/use-tool-icons';
import { EnrollButton, type PlanActions } from '@/components/pricing/PricingSection';
import { BLUE, FAINT, FOCUS, GOLD, H2, INK, PRESS, SECTION, SHADOW, SHADOW_SMALL, SUB, TEXT } from '@/components/pricing/style';

export interface PlanPath {
  item: ProgrammeItem;
  /** The plans that open it, in the order the page lists them. */
  plans: PricingPlan[];
}

const SEARCH_FROM = 7;

export function PlanPaths({ paths, plans, everyPath, freeIds, view, onView, hFont, ...actions }: PlanActions & {
  paths: PlanPath[];
  plans: PricingPlan[];
  /** Whether the only plan opens every path on offer. */
  everyPath: boolean;
  freeIds: Set<string>;
  /** The plan the tabs are showing. */
  view: PricingPlan;
  onView: (id: string) => void;
  hFont?: string;
}) {
  const solo = plans.length === 1;
  const compact = !solo || paths.length >= SEARCH_FROM;
  // Opened by hand plays the route; the first path on a phone starts open and follows the scroll.
  const [open, setOpen] = useState<{ id: string; played: boolean }>({ id: compact ? '' : paths[0].item.id, played: false });
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const seen = useInView(listRef, { once: true, margin: '0px 0px -30% 0px' });

  const word = query.trim().toLowerCase();
  const shown = paths.filter(({ item }) => !word
    || [item.title, ...(item.tools ?? []), ...(item.pathCourses ?? []).map(course => course.title)].join(' ').toLowerCase().includes(word));
  const toggle = (id: string) => setOpen(current => (current.id === id ? { id: '', played: false } : { id, played: true }));
  const price = priceForLength(view.prices, actions.selectedDuration);

  const cardProps = (path: PlanPath) => ({
    path, freeIds, hFont, compact,
    included: path.plans.some(plan => plan.id === view.id),
    where: path.plans.some(plan => plan.id === view.id) ? `Included in ${view.name}` : `Available in ${path.plans[0].name}`,
    open: open.id === path.item.id,
    play: open.played,
    onToggle: () => toggle(path.item.id),
  });

  return (
    <section id="paths" className={SECTION}>
      <h2 className={H2} style={{ color: INK, fontFamily: hFont }}>
        {solo ? `${view.name} includes all of these learning paths` : 'Learning paths in each plan'}
      </h2>
      <p className={SUB} style={{ color: TEXT }}>
        {!solo ? 'Choose a plan to see which paths it includes.'
          : `One payment gives you ${everyPath ? 'every path' : 'these paths'} and all the courses inside.`}
      </p>

      {compact && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {!solo && (
            <div role="group" aria-label="Show paths by plan" className="flex flex-[1_1_100%] gap-1 rounded-lg p-1 min-[900px]:flex-none" style={{ background: '#F1F4F7' }}>
              {plans.map(plan => (
                <button key={plan.id} type="button" onClick={() => onView(plan.id)} aria-pressed={plan.id === view.id}
                  className={`min-h-11 flex-1 rounded-md px-1 text-[15px] font-bold min-[900px]:flex-none min-[900px]:px-[22px] ${PRESS} ${FOCUS}`}
                  style={plan.id === view.id ? { background: BLUE, color: '#FFFFFF' } : { color: INK }}>{plan.name}</button>
              ))}
            </div>
          )}
          {paths.length >= SEARCH_FROM && (
            <label className="block flex-[1_1_100%] min-[900px]:flex-[0_1_280px]">
              <span className="sr-only">Search paths and tools</span>
              <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search paths or tools"
                className={`h-12 w-full rounded-lg border bg-white px-3.5 ${FOCUS}`} style={{ borderColor: '#98A2B3', color: INK }} />
            </label>
          )}
        </div>
      )}

      <div ref={listRef} className={compact ? 'mt-5' : 'mt-6 min-[900px]:mt-7'}>
        <div className={`hidden min-[900px]:grid min-[900px]:grid-cols-3 ${compact ? 'items-start gap-4' : 'gap-5'}`}>
          {shown.map((path, index) => (
            <div key={path.item.id}
              className="flex motion-reduce:!translate-y-0 motion-reduce:!opacity-100 motion-reduce:!transition-none"
              style={{
                transform: seen ? 'none' : 'translateY(44px)', opacity: seen ? 1 : 0.35,
                transition: `transform 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) ${(index % 3) * 0.12}s, opacity 0.6s ease ${(index % 3) * 0.12}s`,
              }}>
              {compact ? <CompactCard {...cardProps(path)} /> : <PhotoCard {...cardProps(path)} />}
            </div>
          ))}
        </div>
        <div className="grid gap-2.5 min-[900px]:hidden">
          {shown.map(path => <PathRow key={path.item.id} {...cardProps(path)} />)}
        </div>
        {shown.length === 0 && <p className="my-3" style={{ color: TEXT }}>No path matches that search.</p>}
      </div>

      {!solo && price && (
        <div aria-live="polite" className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-[10px] px-6 py-4" style={{ background: '#FFF9E6' }}>
          <p className="text-[17px]" style={{ color: INK }}><strong>{view.name}</strong>, {formatMoney(price.currency, price.amount)} for {durationLabel(price.durationMonths)}</p>
          <EnrollButton plan={view} price={price} busyPriceId={actions.busyPriceId} onBuy={actions.onBuy} main className="w-full min-[900px]:w-auto" />
        </div>
      )}
    </section>
  );
}

interface CardProps {
  path: PlanPath;
  included: boolean;
  where: string;
  open: boolean;
  play: boolean;
  onToggle: () => void;
  freeIds: Set<string>;
  compact: boolean;
  hFont?: string;
}

const pathText = (item: ProgrammeItem) => toPlainText(item.description);

function ToolLogo({ item, size, muted }: { item: ProgrammeItem; size: number; muted?: boolean }) {
  const icon = useToolIcons()(item.tools?.[0] ?? '');
  if (!icon) return null;
  return <img src={icon} alt="" className="object-contain transition-[filter,opacity] duration-300" style={{ width: size, height: size, ...(muted ? { filter: 'grayscale(1)', opacity: 0.55 } : {}) }} />;
}

function PhotoCard({ path: { item }, included, freeIds, hFont }: CardProps) {
  return (
    <article className="flex w-full flex-col overflow-hidden rounded-xl bg-white" style={{ boxShadow: SHADOW }}>
      <div className="relative">
        <div className="aspect-video overflow-hidden" style={{ background: '#EEF1F5' }}>
          {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className="block h-full w-full object-cover" />}
        </div>
        {(item.tools?.length ?? 0) > 0 && (
          <span className="absolute -bottom-[26px] left-6 grid h-[52px] w-[52px] place-items-center rounded-lg bg-white" style={{ boxShadow: '0 4px 14px rgba(16,24,40,0.16)' }}>
            <ToolLogo item={item} size={30} />
          </span>
        )}
      </div>
      <div className="px-6 pt-10 pb-[26px]">
        <h3 className="min-h-[52px] text-xl leading-[26px] font-bold tracking-[-0.01em]" style={{ color: INK, fontFamily: hFont }}>{item.title}</h3>
        <p className="mt-2 mb-5 line-clamp-2 min-h-11 text-[15px] leading-[22px]" style={{ color: TEXT }}>{pathText(item)}</p>
        <Route item={item} included={included} play={false} freeIds={freeIds} />
      </div>
    </article>
  );
}

function CompactCard({ path: { item }, included, where, open, play, onToggle, freeIds, hFont }: CardProps) {
  return (
    <article className="flex w-full flex-col gap-3.5 rounded-xl p-5 transition-[transform,background-color,box-shadow] duration-300 hover:-translate-y-1.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      style={included ? { background: '#FFFFFF', boxShadow: SHADOW } : { background: '#FAFBFC', boxShadow: '0 0 0 1px #EEF1F4' }}>
      <div className="flex min-h-[52px] items-center gap-3.5">
        <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-lg bg-white" style={{ boxShadow: SHADOW_SMALL }}><ToolLogo item={item} size={30} muted={!included} /></span>
        <h3 className="text-[17px] leading-[23px] font-bold" style={{ color: INK, fontFamily: hFont, textWrap: 'wrap' }}>{item.title}</h3>
      </div>
      <p className="line-clamp-2 min-h-11 text-[15px] leading-[22px]" style={{ color: TEXT }}>{pathText(item)}</p>
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-lg px-2.5 text-sm leading-[26px] font-bold" style={included ? { background: '#DCFCE7', color: '#166534' } : { background: '#EEF1F5', color: TEXT }}>{where}</span>
        <button type="button" onClick={onToggle} aria-expanded={open} className={`inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold whitespace-nowrap ${PRESS} ${FOCUS}`} style={{ color: INK }}>
          {open ? 'Hide courses' : 'See courses'}
          <CaretDown size={14} weight="bold" aria-hidden="true" className={`transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && <div className="pt-1 pb-1.5"><Route item={item} included={included} play={play} freeIds={freeIds} /></div>}
    </article>
  );
}

function PathRow({ path: { item }, included, where, open, play, onToggle, freeIds, compact, hFont }: CardProps) {
  return (
    <article className="rounded-[10px] bg-white" style={{ boxShadow: SHADOW_SMALL }}>
      <h3 style={{ fontFamily: hFont, textWrap: 'wrap' }}>
        <button type="button" onClick={onToggle} aria-expanded={open} className={`flex w-full items-center gap-3.5 rounded-[10px] p-3 text-left ${FOCUS}`} style={{ color: INK }}>
          {compact
            ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white" style={{ boxShadow: SHADOW_SMALL }}><ToolLogo item={item} size={30} muted={!included} /></span>
            : item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className="aspect-[4/3] w-[88px] shrink-0 rounded-lg object-cover" />}
          <span className="flex-1">
            <span className="block text-base leading-[22px] font-bold">{item.title}</span>
            {compact && <span className="block text-sm leading-5 font-normal" style={{ color: included ? '#166534' : FAINT }}>{where}</span>}
          </span>
          <CaretDown size={18} weight="bold" aria-hidden="true" className={`shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && (
        <div className="px-[18px] pt-1.5 pb-5">
          <p className="mb-4 text-[15px] leading-[22px]" style={{ color: TEXT }}>{pathText(item)}</p>
          <Route item={item} included={included} play={play} freeIds={freeIds} />
        </div>
      )}
    </article>
  );
}

const STEP_MS = 170;

/**
 * How many stops of the route are lit. `play` runs through them once; otherwise each lights as it
 * scrolls past a line near the bottom of the screen, and none goes dark again on the way up.
 */
function useLitStops(stops: number, play: boolean) {
  const ref = useRef<HTMLOListElement>(null);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const now = setTimeout(() => setLit(stops), 0);
      return () => clearTimeout(now);
    }
    if (play) {
      let count = 0;
      const timer = setInterval(() => { count += 1; setLit(count); if (count >= stops) clearInterval(timer); }, STEP_MS);
      return () => clearInterval(timer);
    }
    const update = () => {
      const list = ref.current;
      // Not measured while its layout (wide or phone) is the hidden one.
      if (!list?.offsetParent) return;
      const line = window.innerHeight * 0.82;
      const passed = [...list.children].filter(stop => stop.getBoundingClientRect().top < line).length;
      setLit(current => Math.max(current, passed));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [stops, play]);
  return { ref, lit };
}

/** The path's courses in order, along a dashed line that ends in its certificate. */
function Route({ item, included, play, freeIds }: { item: ProgrammeItem; included: boolean; play: boolean; freeIds: Set<string> }) {
  const steps = item.pathCourses ?? [];
  const { ref, lit: passed } = useLitStops(steps.length + 1, play);
  // A path the chosen plan does not open stays grey all the way down.
  const lit = included ? passed : 0;
  const done = lit > steps.length;
  return (
    <ol ref={ref}>
      {steps.map((step, index) => (
        <li key={step.id} className="relative flex gap-3 pb-3 text-[15px] leading-[22px]">
          <span aria-hidden="true" className="absolute top-[11px] left-[5px] h-full border-l-2 border-dashed" style={{ borderColor: '#D5DBE3' }} />
          <span aria-hidden="true" className="absolute top-[11px] left-[5px] h-full border-l-2 border-dashed transition-[clip-path] duration-200 ease-linear motion-reduce:transition-none"
            style={{ borderColor: BLUE, clipPath: lit > index + 1 ? 'inset(0 0 0 0)' : 'inset(0 0 100% 0)' }} />
          <span aria-hidden="true" className="relative mt-[5px] h-3 w-3 shrink-0 rounded-full border-2 bg-white transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none"
            style={{ borderColor: lit > index ? BLUE : '#98A2B3', boxShadow: lit === index + 1 ? '0 0 0 6px rgba(62,147,255,0.22)' : '0 0 0 0 rgba(62,147,255,0)' }} />
          <span className="flex-1 transition-[color,transform] duration-300 motion-reduce:transition-none"
            style={{ color: lit > index ? INK : FAINT, transform: lit > index || !included ? 'none' : 'translateX(6px)' }}>{step.title}</span>
          {freeIds.has(step.id) && <span className="self-start rounded-[5px] px-2 text-[13px] leading-[22px] font-bold" style={{ background: '#DCFCE7', color: '#166534' }}>Free</span>}
        </li>
      ))}
      <li className="relative flex gap-3 text-[15px] leading-6 font-bold" style={{ color: included ? INK : FAINT }}>
        <span aria-hidden="true" className="relative -ml-1.5 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-all duration-500 motion-reduce:transition-none"
          style={done
            ? { background: GOLD, color: '#3D2E00', transform: 'scale(1.12)', boxShadow: '0 0 0 5px rgba(245,215,122,0.35)' }
            : { background: '#EEF1F5', color: FAINT }}>
          <Certificate size={15} weight="fill" />
        </span>
        <span className="-ml-1.5">Path certificate</span>
      </li>
    </ol>
  );
}
