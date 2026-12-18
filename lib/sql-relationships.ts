import { executeQuery, type SQLRuntime } from '@/lib/sql-engine';
import type { CourseQuestion, SqlRelationship } from '@/lib/course-schema';

type RuntimeTable = SQLRuntime['tables'][number];

export interface TableLink {
  /** The side that points (orders.customer_id). Drawn as many: a sample cannot prove one. */
  many: { table: string; column: string };
  /** The side pointed at, whose values are unique (customers.customer_id). */
  one: { table: string; column: string };
}

interface Side { table: string; column: string }

function quoteIdent(name: string) {
  return `"${name.replace(/"/g, '""')}"`;
}

function singular(word: string) {
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
  if (/(ss|us)$/.test(word)) return word;
  if (/(xes|ches|shes|sses)$/.test(word)) return word.slice(0, -2);
  if (/s$/.test(word)) return word.slice(0, -1);
  return word;
}

// Only identifier columns can link: customer_id, order_key, country_code. A shared status, region or
// category is a description, not a join, even when one table happens to hold each value once.
const ID_COLUMN = /^(.+)_(id|key|code)$/i;

// The table a key column belongs to: customer_id belongs to customers (or customer).
function ownerOf(column: string, tables: RuntimeTable[]) {
  const prefix = column.match(ID_COLUMN)?.[1].toLowerCase();
  return prefix ? tables.find(t => singular(t.tableName.toLowerCase()) === prefix || t.tableName.toLowerCase() === prefix) : undefined;
}

// Pairs worth checking, each as [pointing side, side pointed at] where that is known from the names.
function candidates(tables: RuntimeTable[]): { a: Side; b: Side; fixed: boolean }[] {
  const out: { a: Side; b: Side; fixed: boolean }[] = [];
  for (let i = 0; i < tables.length; i += 1) {
    for (let j = i + 1; j < tables.length; j += 1) {
      const A = tables[i];
      const B = tables[j];
      for (const a of A.columns) {
        for (const b of B.columns) {
          const x = a.name.toLowerCase();
          const y = b.name.toLowerCase();
          const sa = { table: A.tableName, column: a.name };
          const sb = { table: B.tableName, column: b.name };
          // customer_id and customers.id
          if (y === 'id' && ownerOf(x, [B]) === B) out.push({ a: sa, b: sb, fixed: true });
          else if (x === 'id' && ownerOf(y, [A]) === A) out.push({ a: sb, b: sa, fixed: true });
          else if (x === y && ID_COLUMN.test(x)) {
            // A key links to the table it is named after, so salary.staff_id and performance.staff_id
            // each link to staff, never to each other.
            const owner = ownerOf(x, tables);
            if (owner === B) out.push({ a: sa, b: sb, fixed: true });
            else if (owner === A) out.push({ a: sb, b: sa, fixed: true });
            else if (!owner) out.push({ a: sa, b: sb, fixed: false });
          }
        }
      }
    }
  }
  return out;
}

async function stats(conn: any, table: string, column: string) {
  const c = quoteIdent(column);
  const out = await executeQuery(conn, `SELECT COUNT(${c}), COUNT(DISTINCT ${c}) FROM ${quoteIdent(table)}`, true);
  return { filled: Number(out.rows[0]?.[0] ?? 0), distinct: Number(out.rows[0]?.[1] ?? 0) };
}

// How many filled values of from.column are found in to.column. Compared as text, so an integer
// column and a text column of the same codes still match, and a type mismatch cannot error.
async function found(conn: any, from: Side, to: Side) {
  const fc = quoteIdent(from.column);
  const tc = quoteIdent(to.column);
  const out = await executeQuery(conn,
    `SELECT COUNT(*) FROM ${quoteIdent(from.table)} WHERE CAST(${fc} AS VARCHAR) IN ` +
    `(SELECT CAST(${tc} AS VARCHAR) FROM ${quoteIdent(to.table)} WHERE ${tc} IS NOT NULL)`, true);
  return Number(out.rows[0]?.[0] ?? 0);
}

async function detect(runtime: SQLRuntime): Promise<TableLink[]> {
  if (runtime.tables.length < 2) return [];
  const conn = runtime.conn;
  const known = new Map<string, { filled: number; distinct: number }>();
  const statsOf = async (s: Side) => {
    const k = `${s.table}.${s.column}`;
    if (!known.has(k)) known.set(k, await stats(conn, s.table, s.column));
    return known.get(k)!;
  };
  // A link points at a unique column, and most of the pointing values are found there. Most, not all:
  // lessons on LEFT JOIN and missing records leave some unmatched on purpose.
  const linksTo = async (from: Side, to: Side) => {
    const [f, t] = [await statsOf(from), await statsOf(to)];
    if (!f.filled || !t.filled || t.filled !== t.distinct) return false;
    return (await found(conn, from, to)) * 2 >= f.filled;
  };

  const links: TableLink[] = [];
  for (const { a, b, fixed } of candidates(runtime.tables)) {
    if (await linksTo(a, b)) links.push({ many: a, one: b });
    else if (!fixed && await linksTo(b, a)) links.push({ many: b, one: a });
  }
  return links;
}

const cache = new WeakMap<SQLRuntime, Promise<TableLink[]>>();

/**
 * Works out how a course's tables link, from their column names and data: no keys are declared,
 * since the tables come from CSV files. Every exercise of a course shares one runtime, so the
 * answer is worked out once per runtime. A failure is not kept, so the next call tries again.
 */
export function findTableLinks(runtime: SQLRuntime): Promise<TableLink[]> {
  let result = cache.get(runtime);
  if (!result) {
    result = detect(runtime);
    result.catch(() => cache.delete(runtime));
    cache.set(runtime, result);
  }
  return result;
}

/**
 * How many filled values of the pointing column are found in the column it points to, and whether
 * that column is a key (every value different). The diagram draws it as the 1 side, so repeats there
 * would teach the wrong thing: a join on it can return more rows than the pointing table has.
 */
export async function matchCount(runtime: SQLRuntime, link: TableLink) {
  const { filled } = await stats(runtime.conn, link.many.table, link.many.column);
  const target = await stats(runtime.conn, link.one.table, link.one.column);
  return {
    found: filled ? await found(runtime.conn, link.many, link.one) : 0,
    filled,
    unique: target.filled > 0 && target.filled === target.distinct,
  };
}

/** An author's correction: a relationship to add, or (hidden) one found automatically to leave out. */
export type RelationshipFix = TableLink & { hidden?: boolean };

export const sameLink = (a: TableLink, b: TableLink) =>
  a.many.table === b.many.table && a.many.column === b.many.column && a.one.table === b.one.table && a.one.column === b.one.column;

/** The corrections stored across a course's SQL tables, each once. */
export function relationshipFixes(questions: CourseQuestion[]): RelationshipFix[] {
  const out: RelationshipFix[] = [];
  for (const q of questions) {
    if (q.type !== 'sql_exercise') continue;
    for (const t of q.sqlTables ?? []) {
      for (const r of t.relationships ?? []) {
        const fix: RelationshipFix = { many: { table: t.tableName, column: r.column }, one: { table: r.toTable, column: r.toColumn }, ...(r.hidden ? { hidden: true } : {}) };
        if (!out.some(f => sameLink(f, fix) && !!f.hidden === !!fix.hidden)) out.push(fix);
      }
    }
  }
  return out;
}

/** Stores the corrections on every entry of the table that points, wherever the course lists it. */
export function withRelationshipFixes(questions: CourseQuestion[], fixes: RelationshipFix[]): CourseQuestion[] {
  return questions.map(q => {
    if (q.type !== 'sql_exercise' || !q.sqlTables?.length) return q;
    return {
      ...q,
      sqlTables: q.sqlTables.map(t => {
        const { relationships: _old, ...rest } = t;
        const mine: SqlRelationship[] = fixes
          .filter(f => f.many.table === t.tableName)
          .map(f => ({ column: f.many.column, toTable: f.one.table, toColumn: f.one.column, ...(f.hidden ? { hidden: true } : {}) }));
        return mine.length ? { ...rest, relationships: mine } : rest;
      }),
    };
  });
}

/**
 * The relationships learners see: those found automatically, less the ones the author hid, plus the
 * ones the author added. A correction naming a table or column the course no longer has is skipped.
 */
export function applyRelationshipFixes(found: TableLink[], fixes: RelationshipFix[], tables: RuntimeTable[]): TableLink[] {
  const has = (s: Side) => tables.some(t => t.tableName === s.table && t.columns.some(c => c.name === s.column));
  const shown = found.filter(l => !fixes.some(f => f.hidden && sameLink(f, l)));
  for (const f of fixes) {
    if (f.hidden || !has(f.many) || !has(f.one) || shown.some(l => sameLink(l, f))) continue;
    shown.push({ many: f.many, one: f.one });
  }
  return shown;
}
