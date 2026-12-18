import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createRequire } from 'node:module';
import { applyRelationshipFixes, findTableLinks, matchCount, relationshipFixes, withRelationshipFixes, type TableLink } from '@/lib/sql-relationships';
import type { CourseQuestion } from '@/lib/course-schema';
import type { SQLRuntime } from '@/lib/sql-engine';

// DuckDB's Node build, so the link checks run the same SQL the browser does.
const dist = path.resolve('node_modules/@duckdb/duckdb-wasm/dist');
const duckdb = createRequire(import.meta.url)(path.join(dist, 'duckdb-node-blocking.cjs'));

async function runtimeFor(sql: string): Promise<SQLRuntime> {
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: path.join(dist, 'duckdb-node-mvp.worker.cjs') },
    eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: path.join(dist, 'duckdb-node-eh.worker.cjs') },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const conn = db.connect();
  for (const stmt of sql.split(';')) if (stmt.trim()) conn.query(stmt);
  const names: string[] = conn.query('SELECT table_name FROM information_schema.tables ORDER BY table_name').toArray().map((r: any) => r.table_name);
  const tables = names.map(n => ({
    tableName: n,
    rowCount: 0,
    columns: conn.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '${n}' ORDER BY ordinal_position`)
      .toArray().map((r: any) => ({ name: r.column_name, type: r.data_type })),
  }));
  return { db, conn, tables, close: async () => {} };
}

const brief = async (rt: SQLRuntime) => (await findTableLinks(rt))
  .map(l => `${l.many.table}.${l.many.column} -> ${l.one.table}.${l.one.column}`).sort();

describe('findTableLinks', () => {
  it('links key columns to the table they are named after', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE customers (customer_id INTEGER, name TEXT); INSERT INTO customers VALUES (1,'A'),(2,'B'),(3,'C');
      CREATE TABLE products (id INTEGER, name TEXT); INSERT INTO products VALUES (1,'P'),(2,'Q');
      CREATE TABLE orders (customer_id INTEGER, product_id INTEGER); INSERT INTO orders VALUES (1,1),(1,2),(3,2)`);
    expect(await brief(rt)).toEqual(['orders.customer_id -> customers.customer_id', 'orders.product_id -> products.id']);
  });

  it('never links two tables that both point at a third (one row each in the sample)', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE staff (staff_id INTEGER, name TEXT); INSERT INTO staff VALUES (1,'A'),(2,'B');
      CREATE TABLE salary (staff_id INTEGER, amount INTEGER); INSERT INTO salary VALUES (1,100),(2,200);
      CREATE TABLE performance (staff_id INTEGER, score INTEGER); INSERT INTO performance VALUES (1,4),(2,5)`);
    expect(await brief(rt)).toEqual(['performance.staff_id -> staff.staff_id', 'salary.staff_id -> staff.staff_id']);
  });

  it('ignores shared descriptive columns and shared plain ids', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE customers (id INTEGER, status TEXT); INSERT INTO customers VALUES (1,'active'),(2,'closed');
      CREATE TABLE orders (id INTEGER, status TEXT); INSERT INTO orders VALUES (1,'active'),(2,'active')`);
    expect(await brief(rt)).toEqual([]);
  });

  it('keeps a link when a few values have no match, and drops it when most do not', async () => {
    const kept = await runtimeFor(`
      CREATE TABLE customers (customer_id INTEGER); INSERT INTO customers VALUES (1),(2);
      CREATE TABLE orders (customer_id INTEGER); INSERT INTO orders VALUES (1),(2),(2),(9)`);
    expect(await brief(kept)).toEqual(['orders.customer_id -> customers.customer_id']);
    const dropped = await runtimeFor(`
      CREATE TABLE customers (customer_id INTEGER); INSERT INTO customers VALUES (1),(2);
      CREATE TABLE orders (customer_id INTEGER); INSERT INTO orders VALUES (1),(8),(9)`);
    expect(await brief(dropped)).toEqual([]);
  });

  it('tries again after a failure instead of keeping it', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE customers (customer_id INTEGER); INSERT INTO customers VALUES (1);
      CREATE TABLE orders (customer_id INTEGER); INSERT INTO orders VALUES (1)`);
    const real = rt.conn;
    rt.conn = { query: () => { throw new Error('engine busy'); } };
    await expect(findTableLinks(rt)).rejects.toThrow('engine busy');
    rt.conn = real;
    expect(await brief(rt)).toEqual(['orders.customer_id -> customers.customer_id']);
  });
});

const link = (many: string, one: string): TableLink => {
  const [mt, mc] = many.split('.');
  const [ot, oc] = one.split('.');
  return { many: { table: mt, column: mc }, one: { table: ot, column: oc } };
};
const table = (tableName: string, ...cols: string[]) => ({ tableName, rowCount: 0, columns: cols.map(name => ({ name, type: 'INTEGER' })) });

describe('author corrections to the table diagram', () => {
  const tables = [
    table('customers', 'customer_id'),
    table('orders', 'order_id', 'cust_ref'),
    table('payments', 'order_id', 'reference_id'),
    table('refunds', 'reference_id'),
  ];
  const found = [link('payments.order_id', 'orders.order_id'), link('refunds.reference_id', 'payments.reference_id')];

  it('hides what the author hid and adds what the author added', () => {
    const shown = applyRelationshipFixes(found, [
      { ...link('refunds.reference_id', 'payments.reference_id'), hidden: true },
      link('orders.cust_ref', 'customers.customer_id'),
    ], tables);
    expect(shown).toEqual([link('payments.order_id', 'orders.order_id'), link('orders.cust_ref', 'customers.customer_id')]);
  });

  it('skips a correction whose column is gone, and never draws one twice', () => {
    const shown = applyRelationshipFixes(found, [
      link('orders.customer_ref', 'customers.customer_id'),
      link('payments.order_id', 'orders.order_id'),
    ], tables);
    expect(shown).toEqual(found);
  });

  it('keeps corrections on every entry of the pointing table, and reads them back once', () => {
    const questions = [
      { id: 'q1', type: 'sql_exercise', sqlTables: [{ tableName: 'orders', seedSql: 'x' }, { tableName: 'refunds', seedSql: 'y' }] },
      { id: 'q2', type: 'sql_exercise', sqlTables: [{ tableName: 'orders', seedSql: 'x' }] },
      { id: 'q3', type: 'multiple_choice' },
    ] as unknown as CourseQuestion[];
    const fixes = [link('orders.cust_ref', 'customers.customer_id'), { ...link('refunds.reference_id', 'payments.reference_id'), hidden: true }];
    const saved = withRelationshipFixes(questions, fixes);
    expect(saved[0].sqlTables![0].relationships).toEqual([{ column: 'cust_ref', toTable: 'customers', toColumn: 'customer_id' }]);
    expect(saved[0].sqlTables![1].relationships).toEqual([{ column: 'reference_id', toTable: 'payments', toColumn: 'reference_id', hidden: true }]);
    expect(saved[1].sqlTables![0].relationships).toEqual(saved[0].sqlTables![0].relationships);
    expect(saved[2]).toBe(questions[2]);
    expect(relationshipFixes(saved)).toEqual(fixes);
    // Removing the last correction on a table clears the field.
    expect(withRelationshipFixes(saved, [])[0].sqlTables![0]).toEqual({ tableName: 'orders', seedSql: 'x' });
  });

  it('counts how many pointing values are found in the column pointed at', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE customers (customer_id INTEGER); INSERT INTO customers VALUES (1),(2),(3);
      CREATE TABLE orders (cust_ref INTEGER); INSERT INTO orders VALUES (1),(2),(9),(NULL)`);
    expect(await matchCount(rt, link('orders.cust_ref', 'customers.customer_id'))).toEqual({ found: 2, filled: 3, unique: true });
  });

  it('says when the column pointed at repeats values, so it is not a key', async () => {
    const rt = await runtimeFor(`
      CREATE TABLE customers (id INTEGER); INSERT INTO customers VALUES (1),(1),(2);
      CREATE TABLE orders (customer_id INTEGER); INSERT INTO orders VALUES (1),(2)`);
    expect(await matchCount(rt, link('orders.customer_id', 'customers.id'))).toEqual({ found: 2, filled: 2, unique: false });
  });
});
