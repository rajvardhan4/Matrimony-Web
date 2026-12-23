/* Makes and updates the tables. Every file in db/migrations runs once, in order. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TIDB } from '../env.ts';
import { all, exec, join, one, rawFile, sql } from '../db.ts';
import { total } from '../../lib/koot.ts';
const DIR = () => path.join(/* turbopackIgnore: true */ ROOT, 'db', 'migrations');
export const files = () => fs.readdirSync(DIR()).filter(f => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
/** TiDB hands out numbers in blocks of 30000 unless told otherwise. Profile IDs must simply count up. */
export const text = (f: string) => { const s = fs.readFileSync(path.join(DIR(), f), 'utf8'); return TIDB ? s.replace(/CREATE TABLE[^;]*?\) ENGINE=InnoDB/g, m => /AUTO_INCREMENT/.test(m) ? m + ' AUTO_ID_CACHE=1' : m) : s; };
export const MIG = 'CREATE TABLE IF NOT EXISTS migration (name VARCHAR(80) NOT NULL PRIMARY KEY, at BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
export async function waiting(): Promise<string[]> {
  if (!await one(sql`SELECT 1 x FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'migration'`)) return files();
  const done = new Set((await all<{ name: string }>(sql`SELECT name FROM migration`)).map(x => x.name)); return files().filter(f => !done.has(f));
}
export async function migrate(say: (s: string) => void = () => { }): Promise<number> {
  await rawFile(MIG + ';\n'); const got = await one<{ x: number }>(sql`SELECT GET_LOCK('sambandh_migrate', 30) x`); if (!got?.x) throw new Error('Another update is running');
  const w = await waiting();
  for (const f of w) { say(f); await rawFile(text(f)); await exec(sql`INSERT INTO migration (name, at) VALUES (${f}, ${Date.now()})`); }
  if ((await one<{ n: number }>(sql`SELECT COUNT(*) n FROM guna`))!.n !== 108 * 108) { say('kundali table'); for (let b = 0; b < 108; b += 6) await exec(sql`REPLACE INTO guna (b, g, total) VALUES ${join(rows(b, b + 6).map(r => sql`(${r[0]}, ${r[1]}, ${r[2]})`), ', ')}`); }
  await one(sql`SELECT RELEASE_LOCK('sambandh_migrate') x`); return w.length;
}
export function rows(from = 0, to = 108) { const o: number[][] = []; for (let b = from; b < to; b++) for (let g = 0; g < 108; g++) o.push([b, g, total(b, g)]); return o; }
