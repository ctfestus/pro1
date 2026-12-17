import { executeQuery, type SQLRuntime } from '@/lib/sql-engine';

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
