'use client';

// Button: one labelled button that opens a link. Learners see it only once it has both a label and
// a link that is safe to open, so a half-finished button never reaches them.

import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { LinkSimple } from '@phosphor-icons/react';
import { NodeTextInput } from '@/components/lesson/nodes/NodeTextInput';
import { NodeDeleteButton } from '@/components/lesson/nodes/NodeControls';
import { ColorField, MenuRow, Segmented, StyleMenu } from '@/components/lesson/nodes/StyleControls';
import { safeCalloutActionUrl } from '@/lib/lesson-callout';

type ButtonAlign = 'left' | 'center' | 'right';
type ButtonTarget = 'new' | 'same';

const ALIGN_OPTIONS: { value: ButtonAlign; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];
const TARGET_OPTIONS: { value: ButtonTarget; label: string }[] = [
  { value: 'new', label: 'New tab' },
  { value: 'same', label: 'Same tab' },
];

/** "example.com/page" typed without its https:// still works. Platform paths ("/...") stay as typed. */
const completeUrl = (raw: string) => {
  const value = raw.trim();
  return !value || /^\/|\s|^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
};

const linkProps = (href: string, target: ButtonTarget) =>
  (target === 'same' ? { href } : { href, target: '_blank', rel: 'noopener noreferrer' });

function LinkButtonView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const label = (node.attrs.label as string) || '';
  const url = (node.attrs.url as string) || '';
  const color = (node.attrs.color as string) || '';
  const align = node.attrs.align as ButtonAlign;
  const target = node.attrs.target as ButtonTarget;
  const href = safeCalloutActionUrl(url);
  const face = {
    className: 'lesson-link-button__face',
    'data-color': color ? 'true' : undefined,
    style: color ? ({ '--button-color': color } as React.CSSProperties) : undefined,
  };

  if (!editor.isEditable) {
    return (
      <NodeViewWrapper className="lesson-link-button" data-align={align}>
        {label && href && <a {...face} {...linkProps(href, target)}>{label}</a>}
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className="lesson-link-button" data-align={align} contentEditable={false}>
      <span {...face}>
        <NodeTextInput className="lesson-link-button__label" value={label} placeholder="Button text" onCommit={(v) => updateAttributes({ label: v.trim() })} />
      </span>
      <div className="lesson-block-footer">
        <label className="lesson-link-button__url" data-invalid={url && !href ? 'true' : undefined}>
          <LinkSimple weight="bold" width={14} height={14} aria-label="Link" />
          <NodeTextInput value={url} placeholder="Paste the link, e.g. https://example.com" onCommit={(v) => updateAttributes({ url: completeUrl(v) })} />
        </label>
        <span className="lesson-block-actions">
          <StyleMenu width={240}>
            <MenuRow label="Position"><Segmented<ButtonAlign> value={align} onChange={(v) => updateAttributes({ align: v })} options={ALIGN_OPTIONS} /></MenuRow>
            <MenuRow label="Opens in"><Segmented<ButtonTarget> value={target} onChange={(v) => updateAttributes({ target: v })} options={TARGET_OPTIONS} /></MenuRow>
            <MenuRow label="Color"><ColorField value={color} onChange={(v) => updateAttributes({ color: v })} title="Button color" /></MenuRow>
          </StyleMenu>
          <NodeDeleteButton editor={editor} getPos={getPos} nodeSize={node.nodeSize} label="button" />
        </span>
      </div>
      {url && !href && <p className="lesson-link-button__error">This link will not work. Use a web address such as https://example.com.</p>}
    </NodeViewWrapper>
  );
}

export const LinkButton = Node.create({
  name: 'linkButton',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      label: { default: '' },
      url: { default: '' },
      align: { default: 'left' },
      target: { default: 'new' },
      // Empty = the standard blue.
      color: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-link-button]' }];
  },

  // Fallback HTML: a plain link, readable once the sanitizer drops the wrapper.
  renderHTML({ node, HTMLAttributes }) {
    const label = (node.attrs.label as string) || '';
    const href = safeCalloutActionUrl((node.attrs.url as string) || '');
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-link-button': '' }),
      ...(label && href ? [['p', ['a', linkProps(href, node.attrs.target as ButtonTarget), label]]] : []),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkButtonView);
  },
});
