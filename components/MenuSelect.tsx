'use client';

// A select drawn as a field and a floating menu: the filter bars (Explore), and with `field` a
// form question (application forms). Same keyboard behaviour as a native select: arrows move,
// Home and End jump, Enter or Space picks, Escape closes, and focus leaving the control closes it.
// With `searchable`, a box at the top of the list narrows it as you type, for long lists.

import { useId, useRef, useState, type ElementType, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { LIGHT_C } from '@/lib/theme';

// The selected option's tick and icon: the ocean blue the student menu uses.
const PICKED = '#3E93FF';

// `tag` is a short chip before the label, such as the type of the thing chosen.
export type MenuOption<V extends string> = { value: V; label: string; icon?: ElementType; tag?: string };

export function MenuSelect<V extends string>({ label, value, options, onChange, C, field = false, placeholder, disabled = false, autoFocus = false, className = '', searchable = false, fixed = false }: {
  /** What the control chooses, for screen readers ("Content type"). */
  label: string;
  value: V;
  options: readonly MenuOption<V>[];
  onChange: (value: V) => void;
  C: typeof LIGHT_C;
  /** A form field: full width, the input colours, and empty until something is chosen. */
  field?: boolean;
  /** Shown when nothing is chosen. Without it, the first option stands in. */
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Extra classes on the trigger, e.g. a form's own focus ring. */
  className?: string;
  /** A search box at the top of the list, for lists too long to scroll through. */
  searchable?: boolean;
  /** A filter with a set width (the full row on a phone): a long choice is cut short instead of the
   *  button growing and shrinking with it, and the list is as wide as the button. */
  fixed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  // The list opens toward the room: leftward from a button in the right half of the screen, and
  // above the button when there is not space for it below.
  const [alignRight, setAlignRight] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const term = query.trim().toLowerCase();
  const shown = term ? options.filter(o => o.label.toLowerCase().includes(term)) : options;
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = options.find(o => o.value === value) ?? (placeholder === undefined ? options[0] : undefined);
  const CurrentIcon = current?.icon;
  const isLight = C.page === LIGHT_C.page;
  const openBorder = field ? C.cta : isLight ? '#b6bcc6' : 'rgba(255,255,255,0.28)';

  const show = () => {
    if (disabled || !options.length) return;
    setQuery('');
    setActive(Math.max(0, options.findIndex(o => o.value === value)));
    const box = buttonRef.current?.getBoundingClientRect();
    if (box) {
      setAlignRight(box.left + box.width / 2 > window.innerWidth / 2);
      // Rows are about 54px with 12px of padding, and the list caps at 288px (max-h-72).
      const listHeight = Math.min(288, options.length * 54 + 12 + (searchable ? 52 : 0)) + 8;
      const below = window.innerHeight - box.bottom, above = box.top;
      setOpenUp(below < listHeight && above > below);
    }
    setOpen(true);
    // Safari does not focus a clicked button, and closing on outside click relies on blur.
    buttonRef.current?.focus();
  };
  const choose = (v: V) => {
    onChange(v);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { show(); return; }
      if (shown.length) setActive(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    } else if ((e.key === 'Home' || e.key === 'End') && open) {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : Math.max(0, shown.length - 1));
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if ((e.key === 'Enter' || (e.key === ' ' && e.currentTarget === buttonRef.current)) && open) {
      e.preventDefault();
      if (shown[active]) choose(shown[active].value);
    }
  };

  return (
    <div className={`relative ${fixed ? 'w-full sm:w-72' : ''}`} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        disabled={disabled || !options.length}
        autoFocus={autoFocus}
        className={`flex items-center gap-2.5 text-sm outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${field ? 'w-full rounded-[10px] px-3.5 py-3 text-left' : 'rounded-xl py-2 pl-3 pr-4 font-medium focus-visible:!outline-none'} ${fixed ? 'w-full text-left' : ''} ${className}`}
        style={{
          background: field ? C.input : C.card,
          color: current ? C.text : C.faint,
          border: `1px solid ${open ? openBorder : field ? C.inputBorder : C.cardBorder}`,
        }}
      >
        {CurrentIcon && <CurrentIcon className="h-4 w-4 flex-shrink-0" style={{ color: C.muted }} />}
        {current?.tag && <span className="flex-shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: field ? C.card : C.input, color: C.muted }}>{current.tag}</span>}
        <span className={field || fixed ? 'min-w-0 flex-1 truncate' : 'whitespace-nowrap'} title={fixed ? current?.label : undefined}>{current?.label ?? placeholder}</span>
        <ChevronDown className={`${field ? '' : 'ml-3'} h-4 w-4 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} style={{ color: open && field ? C.cta : C.faint }} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={listId}
            role="listbox"
            aria-label={label}
            initial={{ opacity: 0, y: openUp ? 4 : -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openUp ? 4 : -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute ${openUp ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]'} z-40 max-h-72 overflow-y-auto rounded-2xl p-1.5 ${field || fixed ? 'left-0 right-0' : alignRight ? 'right-0 min-w-[230px]' : 'left-0 min-w-[230px]'} ${openUp ? (alignRight ? 'origin-bottom-right' : 'origin-bottom-left') : (alignRight ? 'origin-top-right' : 'origin-top-left')}`}
            style={{
              background: C.card,
              border: `1px solid ${C.cardBorder}`,
              boxShadow: isLight ? '0 16px 40px rgba(15,23,42,0.14), 0 2px 6px rgba(15,23,42,0.06)' : '0 16px 40px rgba(0,0,0,0.5)',
            }}
          >
            {searchable && (
              <label className="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 mb-1.5 flex items-center gap-2 px-4 py-3" style={{ background: C.card, borderBottom: `1px solid ${C.cardBorder}` }}>
                <Search className="h-4 w-4 flex-shrink-0" style={{ color: C.faint }} />
                <input
                  autoFocus
                  value={query}
                  onChange={e => { setQuery(e.target.value); setActive(0); }}
                  onKeyDown={onKeyDown}
                  placeholder="Type to search"
                  aria-label={`Search ${label.toLowerCase()}`}
                  aria-controls={listId}
                  aria-activedescendant={shown.length ? `${listId}-${active}` : undefined}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:!outline-none"
                  style={{ color: C.text }}
                />
              </label>
            )}
            {searchable && !shown.length && <p className="px-3 py-3 text-sm" style={{ color: C.muted }}>No matches</p>}
            {shown.map((o, i) => {
              const selected = o.value === value;
              const Icon = o.icon;
              return (
                <button
                  key={o.value}
                  id={`${listId}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                  // Keep focus on the trigger while an option is pressed.
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => choose(o.value)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors"
                  style={{ background: i === active ? C.pill : 'transparent', color: C.text, fontWeight: selected ? 600 : 400 }}
                >
                  {Icon && (
                    <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg"
                      style={{ background: selected ? `${PICKED}1a` : C.pill, color: selected ? PICKED : C.muted }}>
                      <Icon className="h-4 w-4" />
                    </span>
                  )}
                  {o.tag && <span className="flex-shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: C.page, color: C.muted }}>{o.tag}</span>}
                  <span className={`min-w-0 flex-1 ${fixed ? 'break-words' : 'truncate'}`}>{o.label}</span>
                  {selected && <Check className="h-4 w-4 flex-shrink-0" strokeWidth={2.5} style={{ color: PICKED }} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
