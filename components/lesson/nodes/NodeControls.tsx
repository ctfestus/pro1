'use client';

import { ArrowsLeftRight, Trash } from '@phosphor-icons/react';
import type { NodeViewProps } from '@tiptap/react';
import { StyleMenu } from '@/components/lesson/nodes/StyleControls';
import { CONVERTIBLE_BLOCKS, conversionTargets, convertBlock } from '@/lib/lesson-convert';

interface NodeDeleteButtonProps {
  editor: NodeViewProps['editor'];
  getPos: NodeViewProps['getPos'];
  nodeSize: number;
  label: string;
  onDelete?: () => void;
}

/** Consistent editor-only removal action for a complete interactive block. */
export function NodeDeleteButton({ editor, getPos, nodeSize, label, onDelete }: NodeDeleteButtonProps) {
  if (!editor.isEditable) return null;

  const remove = () => {
    if (typeof getPos !== 'function') return;
    const pos = getPos();
    if (pos == null) return;
    const removed = editor.chain().focus().deleteRange({ from: pos, to: pos + nodeSize }).run();
    if (removed) onDelete?.();
  };

  return (
    <button
      type="button"
      className="lesson-block-delete"
      aria-label={`Delete ${label}`}
      title={`Delete ${label}`}
      contentEditable={false}
      onMouseDown={(event) => event.preventDefault()}
      onClick={remove}
    >
      <Trash weight="duotone" width={13} height={13} aria-hidden="true" />
    </button>
  );
}

/** Turns the block into another interactive type, keeping every item's title, icon and content. */
export function NodeConvertButton({ editor, getPos, node }: Pick<NodeViewProps, 'editor' | 'getPos' | 'node'>) {
  if (!editor.isEditable) return null;
  const targets = conversionTargets(node.toJSON());
  if (!targets.length) return null;

  const convert = (to: (typeof targets)[number]) => {
    if (typeof getPos !== 'function') return;
    const pos = getPos();
    if (pos == null) return;
    editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, convertBlock(node.toJSON(), to)).run();
  };

  return (
    <StyleMenu
      width={240}
      triggerTitle="Change to another block"
      trigger={<ArrowsLeftRight weight="bold" width={14} height={14} aria-hidden="true" />}
    >
      {(close) => (
        <div className="lesson-style-menu__row">
          <span className="lesson-style-menu__row-label">Change to</span>
          <div className="lesson-style-menu__row-control" style={{ gap: 6 }}>
            {targets.map((to) => (
              <button
                key={to}
                type="button"
                className="lesson-editor-toolbar__menu-button"
                onMouseDown={(event) => { event.preventDefault(); close(); convert(to); }}
              >
                {CONVERTIBLE_BLOCKS[to].label}
              </button>
            ))}
          </div>
        </div>
      )}
    </StyleMenu>
  );
}
