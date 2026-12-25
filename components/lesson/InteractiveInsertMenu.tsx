'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { BracketsCurly, CaretDown, ChartBar, CaretUpDown, ChatTeardropText, ClockCounterClockwise, Cube, CursorClick, GridFour, HandTap, Info, Layout, ListChecks, MagnifyingGlass, Question, Scroll, Slideshow, SquaresFour, Stack, TerminalWindow, MicrosoftExcelLogo, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { EXCEL_SHEET_STARTER } from '@/components/lesson/nodes/ExcelSheet';
import { LESSON_CHART_STARTER } from '@/components/lesson/nodes/LessonChart';
import { insertStepCards } from '@/lib/lesson-step-cards';
import { insertBlock } from '@/lib/lesson-insert';

type InsertCategory = 'Organize' | 'Engage' | 'Practice';

interface InsertItem {
  id: string;
  label: string;
  description: string;
  category: InsertCategory;
  Icon: PhosphorIcon;
  content?: Record<string, unknown>;
  action?: (editor: Editor) => void;
}

const ITEMS: InsertItem[] = [
  { id: 'accordion', label: 'Collapsible sections', description: 'Reveal supporting details on demand.', category: 'Organize', Icon: CaretUpDown, content: { type: 'accordion', content: [{ type: 'accordionItem', attrs: { title: '', open: false }, content: [{ type: 'paragraph' }] }] } },
  { id: 'tabs', label: 'Tabs', description: 'Organize related content into focused views.', category: 'Organize', Icon: SquaresFour, content: { type: 'tabs', content: [{ type: 'tabPanel', attrs: { label: 'Tab 1' }, content: [{ type: 'paragraph' }] }, { type: 'tabPanel', attrs: { label: 'Tab 2' }, content: [{ type: 'paragraph' }] }] } },
  { id: 'carousel', label: 'Carousel', description: 'Guide learners through a sequence of slides.', category: 'Organize', Icon: Slideshow, content: { type: 'carousel', content: [{ type: 'carouselSlide', content: [{ type: 'paragraph' }] }, { type: 'carouselSlide', content: [{ type: 'paragraph' }] }] } },
  { id: 'step-cards', label: 'Step cards', description: 'Show scan-friendly numbered instructions.', category: 'Organize', Icon: Layout, action: insertStepCards },
  { id: 'icon-grid', label: 'Icon grid', description: 'Show key ideas or outcomes as icons with a short line each.', category: 'Organize', Icon: GridFour, content: { type: 'iconGrid', attrs: { title: '', style: 'cards', columns: '3' }, content: [{ type: 'iconGridItem', attrs: { icon: '', title: '', text: '' } }, { type: 'iconGridItem', attrs: { icon: '', title: '', text: '' } }, { type: 'iconGridItem', attrs: { icon: '', title: '', text: '' } }] } },
  { id: 'guided-steps', label: 'Guided steps', description: 'Reveal a process one step at a time.', category: 'Organize', Icon: ListChecks, content: { type: 'stepper', content: [{ type: 'step', attrs: { title: '' }, content: [{ type: 'paragraph' }] }, { type: 'step', attrs: { title: '' }, content: [{ type: 'paragraph' }] }] } },
  { id: 'timeline', label: 'Timeline', description: 'Present milestones in chronological order.', category: 'Organize', Icon: ClockCounterClockwise, content: { type: 'timeline', content: [{ type: 'timelineEntry', attrs: { date: '', title: '' }, content: [{ type: 'paragraph' }] }, { type: 'timelineEntry', attrs: { date: '', title: '' }, content: [{ type: 'paragraph' }] }] } },
  { id: 'callout', label: 'Callout', description: 'Highlight a note, tip, warning, or insight.', category: 'Engage', Icon: Info, content: { type: 'callout', attrs: { variant: 'note' }, content: [{ type: 'paragraph' }] } },
  { id: 'flip-cards', label: 'Flip cards', description: 'Create tap-to-reveal terms and answers.', category: 'Engage', Icon: Stack, content: { type: 'flipCardDeck', content: [{ type: 'flipCard', attrs: { front: '', back: '' } }, { type: 'flipCard', attrs: { front: '', back: '' } }] } },
  { id: 'chart', label: 'Chart', description: 'Show one chart, or two side by side, to teach a chart design choice.', category: 'Engage', Icon: ChartBar, content: LESSON_CHART_STARTER },
  { id: 'scroll-story', label: 'Scroll story', description: 'Tell a story that moves as learners scroll: topics, charts and notes one at a time.', category: 'Engage', Icon: Scroll, content: { type: 'scrollStory' } },
  { id: 'prompt', label: 'AI prompt', description: 'Let learners copy or launch a prepared prompt.', category: 'Engage', Icon: ChatTeardropText, content: { type: 'promptBlock', attrs: { title: 'Try this prompt', prompt: '', showChatGpt: true, showClaude: true } } },
  { id: 'button', label: 'Button', description: 'Send learners to a link with one click.', category: 'Engage', Icon: CursorClick, content: { type: 'linkButton' } },
  { id: 'knowledge-check', label: 'Knowledge check', description: 'Add ungraded practice: multiple choice, fill in, or a written response.', category: 'Practice', Icon: Question, content: { type: 'knowledgeCheck', attrs: { question: '', format: 'choice', options: ['', ''], correctIndex: 0, explanation: '' } } },
  { id: 'sql', label: 'SQL playground', description: 'Add executable SQL with optional sample data.', category: 'Practice', Icon: TerminalWindow, content: { type: 'runnableCode', attrs: { language: 'sql', code: '', setupSql: '', setupPython: '' } } },
  { id: 'python', label: 'Python playground', description: 'Add executable Python directly in the lesson.', category: 'Practice', Icon: BracketsCurly, content: { type: 'runnableCode', attrs: { language: 'python', code: '', setupSql: '', setupPython: '' } } },
  { id: 'excel-sheet', label: 'Excel sheet', description: 'Show a spreadsheet the way Excel draws it, with formulas and numbered pointers.', category: 'Practice', Icon: MicrosoftExcelLogo, content: EXCEL_SHEET_STARTER },
];

const CATEGORY_META: Record<InsertCategory, { label: string; Icon: typeof Cube }> = {
  Organize: { label: 'Organize content', Icon: Cube },
  Engage: { label: 'Engage learners', Icon: HandTap },
  Practice: { label: 'Practice & apply', Icon: Question },
};

export function InteractiveInsertMenu({ editor, dark, accentColor, inStory }: { editor: Editor; dark: boolean; accentColor: string; inStory?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase(), items = inStory ? ITEMS.filter(item => item.id !== 'scroll-story') : ITEMS;
    return needle
      ? items.filter((item) => `${item.label} ${item.description} ${item.category}`.toLowerCase().includes(needle))
      : items;
  }, [query, inStory]);

  const grouped = useMemo(() => (['Organize', 'Engage', 'Practice'] as InsertCategory[])
    .map((category) => ({ category, items: filtered.filter((item) => item.category === category) }))
    .filter((group) => group.items.length > 0), [filtered]);

  const measurePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const gap = 8;
    const availableBelow = window.innerHeight - rect.bottom - gap;
    const availableAbove = rect.top - gap;
    const openAbove = availableBelow < 320 && availableAbove > availableBelow;
    const available = Math.max(220, openAbove ? availableAbove : availableBelow);
    const maxHeight = Math.min(560, available);
    return {
      top: openAbove ? Math.max(gap, rect.top - gap - maxHeight) : rect.bottom + gap,
      left: Math.max(gap, Math.min(rect.left, window.innerWidth - 376)),
      maxHeight,
    };
  };

  useEffect(() => {
    if (!open) return;
    const focusId = window.requestAnimationFrame(() => searchRef.current?.focus());
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const reposition = (event?: Event) => {
      const target = event?.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      const next = measurePosition();
      if (!next) return;
      setPosition((current) => current?.top === next.top && current.left === next.left && current.maxHeight === next.maxHeight ? current : next);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.cancelAnimationFrame(focusId);
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  const toggle = () => {
    if (open) { setOpen(false); return; }
    setPosition(measurePosition());
    setQuery('');
    setOpen(true);
  };

  const insert = (item: InsertItem) => {
    if (item.action) item.action(editor);
    else if (item.content) insertBlock(editor, item.content);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="lesson-insert-trigger"
        data-open={open ? 'true' : 'false'}
        data-theme={dark ? 'dark' : 'light'}
        aria-haspopup="dialog"
        aria-expanded={open}
        style={{ '--insert-accent': accentColor } as React.CSSProperties}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggle}
      >
        <Cube weight="duotone" width={14} height={14} aria-hidden="true" />
        <span>Add interactive</span>
        <CaretDown weight="bold" width={13} height={13} aria-hidden="true" />
      </button>
      {open && position && createPortal(
        <div
          ref={panelRef}
          className={`lesson-insert-menu ${dark ? 'dark' : ''}`}
          style={{ position: 'fixed', top: position.top, left: position.left, maxHeight: position.maxHeight, '--insert-accent': accentColor } as React.CSSProperties}
          role="dialog"
          aria-label="Add interactive content"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="lesson-insert-menu__header">
            <div>
              <strong>Add interactive content</strong>
              <span>Choose a learning experience</span>
            </div>
          </div>
          <label className="lesson-insert-menu__search">
            <MagnifyingGlass weight="bold" width={14} height={14} aria-hidden="true" />
            <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search interactions..." aria-label="Search interactive content" />
          </label>
          <div className="lesson-insert-menu__results">
            {grouped.map(({ category, items }) => {
              const MetaIcon = CATEGORY_META[category].Icon;
              return (
                <section key={category} className="lesson-insert-menu__group">
                  <div className="lesson-insert-menu__group-label"><MetaIcon weight="duotone" width={12} height={12} aria-hidden="true" /> {CATEGORY_META[category].label}</div>
                  <div className="lesson-insert-menu__grid">
                    {items.map((item) => {
                      const ItemIcon = item.Icon;
                      return (
                        <button key={item.id} type="button" className="lesson-insert-menu__item" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(item)}>
                          <span className="lesson-insert-menu__icon"><ItemIcon weight="duotone" width={17} height={17} aria-hidden="true" /></span>
                          <span className="lesson-insert-menu__copy"><strong>{item.label}</strong><small>{item.description}</small></span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            {filtered.length === 0 && <div className="lesson-insert-menu__empty">No interactive elements match &quot;{query}&quot;.</div>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
