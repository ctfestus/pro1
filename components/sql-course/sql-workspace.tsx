'use client';

// The SQL editor, result grid and CSV export shared by the SQL exercise players
// (SQLExercisePlayer and AnswerCheckPlayer).

import { useEffect, useId, useState } from 'react';
import { Database } from '@phosphor-icons/react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';
import { acceptCompletion, autocompletion, completionKeymap, completionStatus, moveCompletionSelection, selectedCompletion } from '@codemirror/autocomplete';
import { PostgreSQL, sql, type SQLNamespace } from '@codemirror/lang-sql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import type { SQLResult } from '@/lib/sql-engine';

const vscDarkHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword,             color: '#569cd6', fontWeight: '600' },
  { tag: tags.string,              color: '#ce9178' },
  { tag: tags.number,              color: '#b5cea8' },
  { tag: tags.comment,             color: '#6a9955', fontStyle: 'italic' },
  { tag: tags.lineComment,         color: '#6a9955', fontStyle: 'italic' },
  { tag: tags.blockComment,        color: '#6a9955', fontStyle: 'italic' },
  { tag: tags.bool,                color: '#569cd6' },
  { tag: tags.null,                color: '#569cd6' },
  { tag: tags.special(tags.string),color: '#ce9178' },
  // identifiers stay default (#d4d4d4) -- set via editor theme
]));

const vscLightHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword,             color: '#0000ff', fontWeight: '600' },
  { tag: tags.string,              color: '#a31515' },
  { tag: tags.number,              color: '#098658' },
  { tag: tags.comment,             color: '#008000', fontStyle: 'italic' },
  { tag: tags.lineComment,         color: '#008000', fontStyle: 'italic' },
  { tag: tags.blockComment,        color: '#008000', fontStyle: 'italic' },
  { tag: tags.bool,                color: '#0000ff' },
  { tag: tags.null,                color: '#0000ff' },
  { tag: tags.special(tags.string),color: '#a31515' },
  // identifiers stay default (#1e1e1e) -- set via editor theme
]));

export function exportToCsv(result: SQLResult, filename: string) {
  const escape = (v: unknown) => {
    const s = formatCell(v);
    if (s === '') return '';
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const header = result.columns.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',');
  const body = result.rows.map(row => row.map(escape).join(',')).join('\n');
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function quoteIdent(name: string) {
  if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) return name;
  return `"${name.replace(/"/g, '""')}"`;
}

export function formatCell(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
    }
    const s = String(value);
    return s === '[object Object]' ? JSON.stringify(value) : formatCell(s);
  }
  if (typeof value !== 'string') return String(value);

  let text = value.trim();
  for (let i = 0; i < 6; i += 1) {
    const unescaped = text.replace(/\\"/g, '"').replace(/\\'/g, "'");
    if (unescaped !== text) {
      text = unescaped.trim();
      continue;
    }
    if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
      text = text.slice(1, -1).trim();
      continue;
    }
    if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
      text = text.slice(1, -1).trim();
      continue;
    }
    break;
  }
  return text;
}

// ---- DataGrid ----
export function DataGrid({
  result, isDark, emptyMessage, onCellOpen, format = formatCell,
}: {
  result: SQLResult | null;
  isDark: boolean;
  emptyMessage: string;
  onCellOpen?: (title: string, value: unknown) => void;
  format?: (value: unknown, column: string) => string;
}) {
  const divider = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.055)';
  const headerBg = isDark ? '#1b1b1f' : '#f8fafc';
  const rowBg = isDark ? '#1E1F26' : '#ffffff';
  const numColor = isDark ? '#2e3355' : '#cbd5e1';
  const visibleRows = result?.rows.slice(0, 100) ?? [];

  if (!result || visibleRows.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3">
        <Database weight="duotone" className="w-5 h-5" style={{ color: isDark ? '#252840' : '#d8ddef' }} />
        <p className="text-[12px] font-mono" style={{ color: isDark ? '#6b7a89' : '#888888' }}>{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="min-w-max w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky top-0 left-0 z-20 w-10 px-3 py-2.5 text-right font-mono text-[10px]"
              style={{ background: headerBg, borderBottom: `1px solid ${divider}`, color: numColor }}>
              #
            </th>
            {result.columns.map((col, ci) => (
              <th key={`${ci}:${col}`}
                className="sticky top-0 z-10 px-4 py-2.5 text-left text-[10px] font-bold tracking-widest uppercase whitespace-nowrap"
                style={{ background: headerBg, borderBottom: `1px solid ${divider}`, color: isDark ? '#7c85b8' : '#475569' }}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row, i) => (
            <tr key={i}>
              <td className="sticky left-0 z-10 px-3 py-2.5 text-right font-mono text-[10px] tabular-nums"
                style={{ background: rowBg, color: numColor, borderBottom: `1px solid ${divider}` }}>
                {i + 1}
              </td>
              {row.map((cell, j) => {
                const val = format(cell, result.columns[j] ?? '');
                return (
                  <td key={j} className="px-4 py-2.5 align-top max-w-[300px]"
                    style={{ background: rowBg, borderBottom: `1px solid ${divider}` }}>
                    <button type="button"
                      disabled={!onCellOpen}
                      onClick={() => onCellOpen?.(result.columns[j] ?? 'Value', cell)}
                      className="block w-full text-left truncate transition-opacity hover:opacity-60"
                      title={val}>
                      {val
                        ? <span className="font-mono text-[12.5px]">{val}</span>
                        : <span className="font-mono text-[11px] italic" style={{ color: numColor }}>NULL</span>
                      }
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Accepts the highlighted completion on Tab; if nothing is state-selected yet,
// selects the first item first so acceptCompletion doesn't return false.
const tabAcceptCompletion = (view: EditorView): boolean => {
  if (!completionStatus(view.state)) return false;
  if (selectedCompletion(view.state) === null) moveCompletionSelection(true)(view);
  return acceptCompletion(view);
};

// ---- CodeMirror ----
export function CodeMirrorEditor({
  value,
  onChange,
  isDark,
  bg,
  accentColor,
  schema,
  defaultTable,
}: {
  value: string;
  onChange: (v: string) => void;
  isDark: boolean;
  bg: string;
  accentColor: string;
  schema: SQLNamespace;
  defaultTable?: string;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const reactId = useId();
  const uid = `cm-sql-${reactId.replace(/:/g, '')}`;

  useEffect(() => {
    if (!host) return;
    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          keymap.of([
            { key: 'Tab', run: tabAcceptCompletion },
            ...completionKeymap.filter(b => b.key !== 'Tab'),
            ...defaultKeymap,
          ]),
          sql({
            dialect: PostgreSQL,
            schema,
            defaultTable,
            upperCaseKeywords: true,
          }),
          autocompletion({
            activateOnTyping: true,
            closeOnBlur: false,
            maxRenderedOptions: 12,
          }),
          EditorView.lineWrapping,
          EditorView.theme({
            '&': { fontSize: '13.5px', height: '100%', background: bg, color: isDark ? '#d4d4d4' : '#1e1e1e' },
            '.cm-content': { padding: '14px 0 24px', caretColor: accentColor, color: isDark ? '#d4d4d4' : '#1e1e1e' },
            '.cm-line': { padding: '0 20px', lineHeight: '1.75' },
            '.cm-scroller': { fontFamily: 'var(--font-mono),"JetBrains Mono","Fira Code",ui-monospace,monospace' },
            '.cm-gutters': {
              borderRight: 'none',
              background: bg,
              color: isDark ? '#262a44' : '#c8d0e4',
              fontSize: '11px',
              minWidth: '44px',
            },
            '.cm-activeLine': { background: isDark ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.018)' },
            '.cm-activeLineGutter': { background: isDark ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.018)' },
            '.cm-tooltip': {
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.10)'}`,
              backgroundColor: isDark ? '#13152a' : '#ffffff',
              color: isDark ? '#e2e8f6' : '#1a1d2e',
              borderRadius: '10px',
              overflow: 'hidden',
              boxShadow: 'none',
            },
            '.cm-tooltip-autocomplete': {
              padding: '4px',
            },
            '.cm-tooltip-autocomplete ul': {
              fontFamily: 'var(--font-mono),"JetBrains Mono","Fira Code",ui-monospace,monospace',
              fontSize: '12.5px',
              maxHeight: '220px',
              padding: '0',
            },
            '.cm-tooltip-autocomplete ul li': {
              display: 'flex',
              alignItems: 'center',
              padding: '5px 10px',
              borderRadius: '6px',
              lineHeight: '1.4',
              color: isDark ? '#c9d1e8' : '#2d3a52',
              transition: 'background 0.1s',
            },
            '.cm-tooltip-autocomplete ul li[aria-selected]': {
              backgroundColor: `${accentColor}22`,
              color: isDark ? '#ffffff' : '#0f1a2e',
            },
            '.cm-completionIcon': {
              display: 'none',
            },
            '.cm-completionLabel': {
              fontFamily: 'var(--font-mono),"JetBrains Mono","Fira Code",ui-monospace,monospace',
              fontSize: '12.5px',
              letterSpacing: '0.01em',
            },
            '.cm-completionMatchedText': {
              color: accentColor,
              fontWeight: '700',
              textDecoration: 'none',
            },
            '.cm-completionDetail': {
              marginLeft: '8px',
              fontSize: '11px',
              opacity: '0.45',
              fontStyle: 'normal',
              fontFamily: 'ui-sans-serif,system-ui,sans-serif',
            },
          }),
          EditorView.updateListener.of(u => { if (u.docChanged) onChange(u.state.doc.toString()); }),
          isDark ? vscDarkHighlight : vscLightHighlight,
        ],
      }),
      parent: host,
    });
    return () => view.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  return (
    <div id={uid} className="h-full [&_.cm-editor]:h-full">
      <style>{`
        #${uid} .cm-cursor,
        #${uid} .cm-dropCursor {
          border-left-color: ${accentColor} !important;
          border-left-width: 2px !important;
        }
        #${uid} .cm-editor.cm-focused .cm-selectionBackground,
        #${uid} .cm-selectionBackground {
          background: ${accentColor}30 !important;
        }
      `}</style>
      <div ref={setHost} className="h-full" />
    </div>
  );
}
