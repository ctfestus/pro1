'use client';

// Scroll story: a pinned screen that changes as the learner scrolls. Learners see
// components/lesson/story/ScrollStoryPlayer; the instructor fills in ScrollStoryEditor.

import type { DragEvent } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { useMemo } from 'react';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { useLessonRuntime } from '@/components/lesson/LessonRuntimeContext';
import { ScrollStoryPlayer } from '@/components/lesson/story/ScrollStoryPlayer';
import { ScrollStoryEditor } from '@/components/lesson/story/ScrollStoryEditor';
import { lessonPlainText } from '@/lib/lesson-doc';
import { normalizeScrollStory, scrollStoryText } from '@/lib/scroll-story';

function ScrollStoryView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  // Null until the instructor chooses what to start from; learners see nothing until then.
  const d = useMemo(() => (node.attrs.story ? normalizeScrollStory(node.attrs.story) : null), [node.attrs.story]);
  const dark = useLessonRuntime()?.dark ?? false;
  return (
    <NodeViewWrapper className="lesson-story-block" contentEditable={false} onDragStartCapture={(e: DragEvent) => e.preventDefault()}>
      {editor.isEditable
        ? <ScrollStoryEditor d={d} save={story => updateAttributes({ story })} dark={dark}
            deleteButton={<NodeDeleteButton editor={editor} getPos={getPos} nodeSize={node.nodeSize} label="scroll story" />} />
        : d && <ScrollStoryPlayer d={d} dark={dark} />}
    </NodeViewWrapper>
  );
}

export const ScrollStory = Node.create({
  name: 'scrollStory',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      story: {
        default: null,
        parseHTML: (el) => { try { const story = JSON.parse(el.getAttribute('data-story') || 'null'); return story && normalizeScrollStory(story); } catch { return null; } },
        renderHTML: (attrs) => ({ 'data-story': JSON.stringify(attrs.story) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-scroll-story]' }];
  },

  // Fallback HTML for surfaces that only keep sanitized HTML: the words and numbers as text.
  renderHTML({ node, HTMLAttributes }) {
    const d = node.attrs.story ? normalizeScrollStory(node.attrs.story) : null;
    const elements = d?.topics.filter(t => t.visual === 'elements' && !t.hidden).map(t => lessonPlainText(t.doc)) ?? [];
    return ['div', mergeAttributes(HTMLAttributes, { 'data-scroll-story': '' }), ...(d ? [['pre', [scrollStoryText(d), ...elements].join('\n')]] : [])];
  },

  // The block handles its own events, so the lesson editor never treats a click or a key in its fields as its own.
  addNodeView() {
    return ReactNodeViewRenderer(ScrollStoryView, { stopEvent: () => true });
  },
});
