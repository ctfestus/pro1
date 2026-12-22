'use client';

// Chart: one chart, or two versions of one, for teaching a point about chart design. Learners see
// components/charts/LessonChartBlock; the instructor clicks the block and edits it in
// components/charts/LessonChartEditor.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type RefObject } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { useLessonRuntime } from '@/components/lesson/LessonRuntimeContext';
import { ChartScope } from '@/components/charts/parts';
import { LessonChartBlock } from '@/components/charts/LessonChartBlock';
import { LessonChartEditor } from '@/components/charts/LessonChartEditor';
import { lessonChartText, normalizeLessonChart, starterLessonChart } from '@/lib/lesson-chart';

/** The course accent, read from the page once the block is on it (a block just inserted is not when it first renders). */
function useAccent(ref: RefObject<HTMLElement | null>) {
  const [accent, setAccent] = useState('#3E93FF');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { const v = getComputedStyle(el).getPropertyValue('--lesson-accent-base').trim(); if (v) setAccent(v); };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return accent;
}

function LessonChartView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const editable = editor.isEditable;
  const d = useMemo(() => normalizeLessonChart(node.attrs.chart), [node.attrs.chart]);
  const dark = useLessonRuntime()?.dark ?? false;
  const [active, setActive] = useState(false);
  const blockRef = useRef<HTMLDivElement>(null);
  const accent = useAccent(blockRef);
  useEffect(() => {
    if (!editable || !active) return;
    const close = (event: MouseEvent) => {
      // The path, not contains(): a click can swap what it landed on, so the target has already left
      // the page. The data window sits outside the block but belongs to it.
      if (event.composedPath().some(x => x === blockRef.current || (x instanceof Element && x.classList.contains('cx-md')))) return;
      setActive(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [editable, active]);

  return (
    <NodeViewWrapper ref={blockRef} className="lesson-ch-block" data-idle={editable && !active ? 'true' : 'false'} contentEditable={false}
      onMouseDownCapture={() => editable && setActive(true)} onFocusCapture={() => editable && setActive(true)}
      // Nothing in the block is dragged: a press and move in a field selects its text, never carries it into the lesson.
      onDragStartCapture={(e: DragEvent) => e.preventDefault()}>
      <ChartScope dark={dark}>
        {editable && active
          ? <LessonChartEditor d={d} save={chart => updateAttributes({ chart })} dark={dark} accent={accent}
              deleteButton={<NodeDeleteButton editor={editor} getPos={getPos} nodeSize={node.nodeSize} label="Chart" />} />
          : <LessonChartBlock d={d} dark={dark} accent={accent} />}
      </ChartScope>
    </NodeViewWrapper>
  );
}

export const LessonChart = Node.create({
  name: 'lessonChart',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      chart: {
        default: starterLessonChart(),
        parseHTML: (el) => { try { return normalizeLessonChart(JSON.parse(el.getAttribute('data-chart') || 'null')); } catch { return starterLessonChart(); } },
        renderHTML: (attrs) => ({ 'data-chart': JSON.stringify(attrs.chart) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-lesson-chart]' }];
  },

  // Legacy fallback for surfaces that only keep sanitized HTML: the captions and data as text.
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-lesson-chart': '' }), ['pre', lessonChartText(normalizeLessonChart(node.attrs.chart))]];
  },

  // The block handles its own events, so the lesson editor never treats a drag or a click in its fields as its own.
  addNodeView() {
    return ReactNodeViewRenderer(LessonChartView, { stopEvent: () => true });
  },
});

/** Inserted from the lesson insert menu: the axis lesson, ready to edit. */
export const LESSON_CHART_STARTER = { type: 'lessonChart', attrs: { chart: starterLessonChart() } };
