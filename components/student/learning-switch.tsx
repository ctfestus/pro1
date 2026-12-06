'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, CaretDown, Check, MonitorPlay, Stack, type Icon } from '@phosphor-icons/react';
import { DARK_C, type LIGHT_C } from '@/lib/theme';

type LearningId = 'courses' | 'learning_paths' | 'virtual_experiences';

const SECTIONS: { id: LearningId; label: string; line: string; Icon: Icon }[] = [
  { id: 'courses',             label: 'Courses',             line: 'Self-paced lessons and quizzes',     Icon: MonitorPlay },
  { id: 'learning_paths',      label: 'Learning paths',      line: 'Courses grouped into a track',       Icon: Stack },
  { id: 'virtual_experiences', label: 'Virtual experiences', line: 'Workplace projects with real tasks', Icon: Briefcase },
];

// My Learning's section switch. From sm up: the white tab row, the open tab in blue. On a phone
// the three names do not fit one row, so it becomes one full-width selector that opens a sheet
// from the bottom listing each section with a line on what it is.
export function LearningSwitch({ active, onPick, C }: { active: LearningId; onPick: (id: LearningId) => void; C: typeof LIGHT_C }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const dark = C.page === DARK_C.page;
  const tile = dark ? { background: 'rgba(62,147,255,0.15)', color: DARK_C.cta } : { background: '#e6f9ef', color: '#00994f' };
  const current = SECTIONS.find(s => s.id === active) ?? SECTIONS[0];

  useEffect(() => {
    if (!open) return;
    selectedRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function pick(id: LearningId) {
    close();
    if (id !== active) onPick(id);
  }

  return (
    <>
      <div role="tablist" aria-label="My Learning sections" className="hidden gap-1 justify-self-start rounded-[14px] p-1 sm:inline-flex sm:max-w-full sm:overflow-x-auto"
        style={{ background: C.card }}>
        {SECTIONS.map(({ id, label }) => {
          const selected = active === id;
          return (
            <button key={id} role="tab" aria-selected={selected} onClick={() => pick(id)}
              className="h-9 whitespace-nowrap rounded-[10px] px-4 text-center text-[13px] font-semibold leading-5"
              style={selected ? { background: DARK_C.cta, color: '#ffffff' } : { color: C.muted }}>
              {label}
            </button>
          );
        })}
      </div>

      <button ref={triggerRef} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(true)}
        className="flex h-[52px] w-full items-center gap-3 rounded-[14px] px-4 text-left sm:hidden"
        style={{ background: C.card }}>
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px]" style={tile}>
          <current.Icon size={20} />
        </span>
        <span className="flex-1 text-[15px] font-bold" style={{ color: C.text }}>{current.label}</span>
        <CaretDown size={18} weight="bold" style={{ color: C.muted }} />
      </button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[60] sm:hidden">
            <motion.button type="button" aria-label="Close" tabIndex={-1} onClick={close}
              className="absolute inset-0 h-full w-full"
              style={{ background: 'rgba(17,17,17,0.45)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
            <motion.div role="listbox" aria-label="My Learning sections"
              className="absolute inset-x-0 bottom-0 rounded-t-[20px] px-3 pt-2.5 pb-[calc(28px+env(safe-area-inset-bottom))]"
              style={{ background: C.card }}
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.22, ease: 'easeOut' }}>
              <div className="mx-auto mb-3 h-1 w-10 rounded-sm" style={{ background: dark ? 'rgba(255,255,255,0.15)' : '#d9dde3' }} />
              <div className="px-3 pb-2 text-[13px] font-bold" style={{ color: C.muted }}>Show</div>
              {SECTIONS.map(({ id, label, line, Icon }) => {
                const selected = active === id;
                return (
                  <button key={id} ref={selected ? selectedRef : undefined} type="button" role="option" aria-selected={selected}
                    onClick={() => pick(id)}
                    className="flex min-h-[60px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left"
                    style={{ background: selected ? C.page : 'transparent' }}>
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px]" style={tile}>
                      <Icon size={20} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-bold" style={{ color: C.text }}>{label}</span>
                      <span className="text-[13px]" style={{ color: C.muted }}>{line}</span>
                    </span>
                    <span className="flex w-5 justify-center">{selected && <Check size={20} weight="bold" style={{ color: tile.color }} />}</span>
                  </button>
                );
              })}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
