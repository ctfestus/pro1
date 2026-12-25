/** Code in a question, coloured as the editor colours it. */
import { Fragment } from 'react';

const SQL = 'select from where group by having order limit offset join inner left right full outer cross on using as and or not in is null like ilike between case when then else end distinct union all intersect except with over partition insert into values update set delete create table asc desc interval exists true false qualify';
const PYTHON = 'def return import from as if elif else for while in not and or is lambda with try except finally raise class pass break continue yield global None True False';
const words = (list: string) => new Set(list.split(' '));
const KEYWORDS: Record<string, Set<string>> = { sql: words(SQL), python: words(PYTHON) };
const TOKEN = /(--.*|#.*)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=(\s*\()?)/g;

export function CodeText({ code, language = 'sql' }: { code: string; language?: string }) {
  const keywords = KEYWORDS[language];
  if (!keywords) return <>{code}</>;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const match of code.matchAll(TOKEN)) {
    const [text, note, string, number, word, call] = match;
    // A # starts a comment in Python only, and -- in SQL only.
    if (note && note.startsWith('#') !== (language === 'python')) continue;
    const kind = note ? 'note' : string ? 'str' : number ? 'lit'
      : keywords.has(language === 'sql' ? word.toLowerCase() : word) ? 'kw' : call ? 'fn' : '';
    if (!kind) continue;
    out.push(<Fragment key={match.index}>{code.slice(at, match.index)}<span className={kind}>{text}</span></Fragment>);
    at = match.index + text.length;
  }
  return <>{out}{code.slice(at)}</>;
}
