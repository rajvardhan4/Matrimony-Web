/* The only file that talks to the database. Only files in server/data may import it (tests/static.test.ts checks this).
   Every value goes in through sql`...`, which turns ${x} into a bound value, so no SQL is ever built from text. */
import { AsyncLocalStorage } from 'node:async_hooks';
import mariadb, { type Pool, type PoolConnection } from 'mariadb';
import { DB, POOL, TIDB, VERCEL } from './env.ts';

export interface Sql { readonly t: string; readonly v: readonly unknown[] }
const made = new WeakSet<object>();
const isSql = (x: unknown): x is Sql => typeof x === 'object' && x !== null && made.has(x);
const mk = (t: string, v: unknown[]): Sql => { const s = Object.freeze({ t, v }); made.add(s); return s; };

export function sql(s: TemplateStringsArray, ...vals: unknown[]): Sql {
  let t = s[0]; const v: unknown[] = [];
  vals.forEach((x, i) => {
    if (isSql(x)) { t += x.t; v.push(...x.v); }
    else if (Array.isArray(x)) { t += x.length ? x.map(() => '?').join(',') : 'NULL'; v.push(...x.map(plain)); }
    else { t += '?'; v.push(plain(x)); }
    t += s[i + 1];
  });
  return mk(t, v);
}
function plain(x: unknown) {
  if (x === undefined || x === null) return null;
  if (typeof x === 'boolean') return x ? 1 : 0;
  if (Buffer.isBuffer(x)) return x;
  if (typeof x === 'string' || typeof x === 'number' || typeof x === 'bigint') return x;
  throw new Error('Only simple values can go into a query');
}
export const none = mk('', []);
export function join(l: Sql[], sep: ' AND ' | ' OR ' | ', ' | ' ' = ' AND '): Sql { return mk(l.map(x => x.t).join(sep), l.flatMap(x => [...x.v])); }
export const and = (l: Sql[]): Sql => l.length ? join(l) : sql`1=1`;
/** A column name, only from a fixed list in our own code. */
export function col(name: string, allowed: readonly string[]): Sql { if (!allowed.includes(name) || !/^[a-z0-9_]+$/.test(name)) throw new Error('Unknown column'); return mk('`' + name + '`', []); }
export const setAll = (o: Record<string, unknown>, allowed: readonly string[]): Sql => join(Object.keys(o).map(k => sql`${col(k, allowed)} = ${o[k]}`), ', ');

type Conn = PoolConnection;
const G = globalThis as unknown as { __pool?: Pool };
/* One small shared pool for the whole app: the Hostinger plans allow 25 to 75 connections per user. */
const pool = () => G.__pool ||= mariadb.createPool({
  ...DB, connectionLimit: POOL, minimumIdle: VERCEL ? 0 : 1, idleTimeout: 60, acquireTimeout: 15000, connectTimeout: 10000, charset: 'utf8mb4', collation: 'UTF8MB4_UNICODE_CI',
  dateStrings: true, bigIntAsNumber: true, insertIdAsNumber: true, decimalAsNumber: true, multipleStatements: false, allowPublicKeyRetrieval: true,
  // TiDB freezes what a transaction can read at BEGIN, MySQL and MariaDB at the first read. With this setting a waiting request sees what the first one saved.
  ...(TIDB ? { initSql: ["SET SESSION transaction_isolation = 'READ-COMMITTED'", "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'"] } : {})
});
const als = new AsyncLocalStorage<{ c: Conn; after: (() => void)[] }>();

async function run(s: Sql): Promise<unknown> {
  if (!isSql(s)) throw new Error('Use sql`...`');
  const t = als.getStore();
  return t ? t.c.query(s.t, [...s.v]) : pool().query(s.t, [...s.v]);
}
export async function all<T = Record<string, any>>(s: Sql): Promise<T[]> { const r = await run(s); return Array.isArray(r) ? r as T[] : []; }
export async function one<T = Record<string, any>>(s: Sql): Promise<T | null> { return (await all<T>(s))[0] ?? null; }
export async function exec(s: Sql): Promise<{ n: number; id: number }> { const r = await run(s) as { affectedRows?: number; insertId?: number }; return { n: r?.affectedRows ?? 0, id: Number(r?.insertId ?? 0) }; }

/** All queries inside `f` run in one transaction. If two people act at the same moment and the database asks us to try again, we do. */
export async function tx<T>(f: () => Promise<T>): Promise<T> {
  if (als.getStore()) return f();
  for (let i = 0; ; i++) {
    const c = await pool().getConnection(); const after: (() => void)[] = [];
    try {
      await c.beginTransaction(); const r = await als.run({ c, after }, f); await c.commit(); c.release();
      after.forEach(x => x()); return r;
    } catch (e) {
      await c.rollback().catch(() => { }); c.release();
      const no = (e as { errno?: number }).errno; if ((no === 1213 || no === 1205 || no === 1020) && i < 3) { await new Promise(r => setTimeout(r, 20 + Math.random() * 60)); continue; }
      throw e;
    }
  }
}
/** Runs after the transaction is saved (email, SMS, push), or right away when there is none. */
export function afterSave(f: () => void) { const t = als.getStore(); if (t) t.after.push(f); else f(); }
export const isDup = (e: unknown) => (e as { errno?: number })?.errno === 1062;

/** Only one computer at a time runs `f` for this database. The lock is taken and given back on one connection, because it belongs to that connection. */
export async function alone<T>(name: string, f: () => Promise<T>): Promise<T> {
  const c = await pool().getConnection(), k = `${name}:${DB.database}`.slice(0, 64), end = Date.now() + 30000;
  try {
    for (; ;) {
      let got = 0; try { got = Number((await c.query('SELECT GET_LOCK(?, 5) x', [k]) as { x: number }[])[0]?.x); } catch (e) { if ((e as { errno?: number }).errno !== 1105) throw e; } // 1105: TiDB when several ask in the same moment
      if (got === 1) break; if (Date.now() > end) throw new Error('Another update is running'); await new Promise(r => setTimeout(r, 200));
    }
    try { return await f(); } finally { await c.query('SELECT RELEASE_LOCK(?) x', [k]).catch(() => { }); }
  } finally { c.release(); }
}
/* Migrations: only text from db/migrations, never from a person. */
export async function rawFile(text: string) {
  const c = await pool().getConnection();
  try { for (const s of text.split(/;\s*(?:\r?\n|$)/).map(x => x.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) await c.query(s); } finally { c.release(); }
}
export async function closePool() { await G.__pool?.end(); G.__pool = undefined; }
