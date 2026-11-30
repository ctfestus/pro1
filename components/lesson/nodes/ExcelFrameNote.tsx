'use client';

// The note an instructor writes for one numbered frame on an Excel sheet: a small rich text
// field (bold, italic, underline, lists, highlight, link). It sits inside the lesson editor's
// own node view, so like NodeTextInput it only commits on blur: writing to the lesson document
// on every keystroke would pull focus back to the outer editor.

import { useEffect } from 'react';
import { Mark } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { HighlighterCircle, LinkSimple, ListBullets, ListNumbers, TextB, TextItalic, TextUnderline } from '@phosphor-icons/react';

/** A soft yellow highlight, the same fill as a highlighted cell. */
const NoteHighlight = Mark.create({
  name: 'highlight',
  parseHTML: () => [{ tag: 'mark' }],
  renderHTML: () => ['mark', 0],
});

export function ExcelFrameNote({ value, label, onCommit }: { value: string; label: string; onCommit: (html: string) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, link: { openOnClick: false, autolink: true, defaultProtocol: 'https' } }),
      NoteHighlight,
      Placeholder.configure({ placeholder: 'Optional. What should learners notice here?' }),
    ],
    content: value,
    editorProps: { attributes: { class: 'lesson-xl__rt-body', 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' } },
    onBlur: ({ editor: e }) => {
      const html = e.isEmpty ? '' : e.getHTML();
      if (html !== value) onCommit(html);
    },
  });

  // A saved note can change from outside, for example by undo in the lesson. Follow it unless the
  // instructor is typing in this note.
  useEffect(() => {
    if (editor && !editor.isFocused && editor.getHTML() !== value) editor.commands.setContent(value);
  }, [editor, value]);

  if (!editor) return <div className="lesson-xl__rt" />;
  const setLink = () => {
    const url = window.prompt('Link address', editor.getAttributes('link').href || 'https://');
    if (url === null) return;
    if (!url.trim() || url.trim() === 'https://') editor.chain().focus().unsetLink().run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  };
  const tools = [
    { label: 'Bold', Icon: TextB, weight: 'bold' as const, on: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    { label: 'Italic', Icon: TextItalic, on: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
    { label: 'Underline', Icon: TextUnderline, on: editor.isActive('underline'), run: () => editor.chain().focus().toggleUnderline().run() },
    null,
    { label: 'Bulleted list', Icon: ListBullets, on: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Numbered list', Icon: ListNumbers, on: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
    null,
    { label: 'Highlight', Icon: HighlighterCircle, on: editor.isActive('highlight'), run: () => editor.chain().focus().toggleMark('highlight').run() },
    { label: 'Link', Icon: LinkSimple, on: editor.isActive('link'), run: setLink },
  ];

  return (
    <div className="lesson-xl__rt">
      <div className="lesson-xl__rt-bar" role="toolbar" aria-label={`${label} formatting`}>
        {tools.map((t, i) => t === null
          ? <span key={i} className="lesson-xl__rt-sep" aria-hidden="true" />
          : (
            // mousedown is held back so the text keeps its selection while a tool applies.
            <button key={t.label} type="button" aria-label={t.label} title={t.label} aria-pressed={t.on} onMouseDown={(e) => e.preventDefault()} onClick={t.run}>
              <t.Icon weight={t.weight ?? 'regular'} width={15} height={15} aria-hidden="true" />
            </button>
          ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
