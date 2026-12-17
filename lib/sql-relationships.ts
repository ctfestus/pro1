import { executeQuery, type SQLRuntime } from '@/lib/sql-engine';

type RuntimeTable = SQLRuntime['tables'][number];

export interface TableLink {
  /** The side whose values repeat (orders.customer_id). */
  many: { table: string; column: string };
  /** The side whose values are unique (customers.customer_id). */
  one: { table: string; column: string };
  /** Both columns are unique, so each row matches at most one row on the other side. */
  oneToOne: boolean;
}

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

// Two columns are worth checking when they share a name (customer_id and customer_id), or when one is
// named after the other's table and that table's column is plain `id` (customer_id and customers.id).
// A shared plain `id` is never a link: every table has one and they only overlap by chance.
function namesMatch(a: string, aTable: string, b: string, bTable: string) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return x !== 'id';
  const keyFor = (table: string) => {
    const t = table.toLowerCase();
    return [`${t}_id`, `${singular(t)}_id`];
  };
  return (y === 'id' && keyFor(bTable).includes(x)) || (x === 'id' && keyFor(aTable).includes(y));
}

interface ColumnStats { filled: number; distinct: number }

async function columnStats(conn: any, table: RuntimeTable): Promise<Map<string, ColumnStats>> {
  const parts = table.columns.flatMap((c, i) => [
    `COUNT(${quoteIdent(c.name)}) AS f${i}`,
    `COUNT(DISTINCT ${quoteIdent(c.name)}) AS d${i}`,
  ]);
  const out = await executeQuery(conn, `SELECT ${parts.join(', ')} FROM ${quoteIdent(table.tableName)}`, true);
  const row = out.rows[0] ?? [];
  return new Map(table.columns.map((c, i) => [c.name, { filled: Number(row[i * 2] ?? 0), distinct: Number(row[i * 2 + 1] ?? 0) }]));
}

// Does every filled value in from.column appear in to.column? Compared as text so an integer
// column and a text column of the same codes still match, and a type mismatch cannot error.
async function allFound(conn: any, from: { table: string; column: string }, to: { table: string; column: string }) {
  const fc = quoteIdent(from.column);
  const tc = quoteIdent(to.column);
  const out = await executeQuery(conn,
    `SELECT COUNT(*) FROM ${quoteIdent(from.table)} WHERE ${fc} IS NOT NULL AND CAST(${fc} AS VARCHAR) NOT IN ` +
    `(SELECT CAST(${tc} AS VARCHAR) FROM ${quoteIdent(to.table)} WHERE ${tc} IS NOT NULL)`, true);
  return Number(out.rows[0]?.[0] ?? 1) === 0;
}

async function detect(runtime: SQLRuntime): Promise<TableLink[]> {
  const tables = runtime.tables;
  if (tables.length < 2) return [];
  const stats = new Map<string, Map<string, ColumnStats>>();
  for (const t of tables) stats.set(t.tableName, await columnStats(runtime.conn, t));
  const unique = (table: string, column: string) => {
    const s = stats.get(table)?.get(column);
    return !!s && s.filled > 0 && s.filled === s.distinct;
  };

  const links: TableLink[] = [];
  for (let i = 0; i < tables.length; i += 1) {
    for (let j = i + 1; j < tables.length; j += 1) {
      const A = tables[i];
      const B = tables[j];
      for (const a of A.columns) {
        for (const b of B.columns) {
          if (!namesMatch(a.name, A.tableName, b.name, B.tableName)) continue;
          const sa = { table: A.tableName, column: a.name };
          const sb = { table: B.tableName, column: b.name };
          if (!stats.get(sa.table)?.get(sa.column)?.filled || !stats.get(sb.table)?.get(sb.column)?.filled) continue;
          // A link points at a unique column, and every value on the other side must be found there.
          const toB = unique(sb.table, sb.column) && await allFound(runtime.conn, sa, sb);
          const toA = unique(sa.table, sa.column) && await allFound(runtime.conn, sb, sa);
          if (toB && toA) links.push({ many: sa, one: sb, oneToOne: true });
          else if (toB) links.push({ many: sa, one: sb, oneToOne: unique(sa.table, sa.column) });
          else if (toA) links.push({ many: sb, one: sa, oneToOne: unique(sb.table, sb.column) });
        }
      }
    }
  }
  return links;
}

const cache = new WeakMap<SQLRuntime, Promise<TableLink[]>>();

/**
 * Works out how a course's tables link, from their column names and data: no keys are declared,
 * since the tables come from CSV files. Every exercise of a course shares one runtime, so the
 * answer is worked out once per runtime.
 */
export function findTableLinks(runtime: SQLRuntime): Promise<TableLink[]> {
  let found = cache.get(runtime);
  if (!found) {
    found = detect(runtime).catch(() => []);
    cache.set(runtime, found);
  }
  return found;
}
