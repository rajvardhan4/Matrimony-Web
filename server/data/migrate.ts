/* Makes and updates the tables. Every file in db/migrations runs once, in order. */
import fs from 'node:fs';
import path from 'node:path';
import { LIVE_VERCEL, ROOT, TIDB } from '../env.ts';
import { all, alone, exec, join, one, rawFile, sql } from '../db.ts';
import { SPLIT, STARS, total } from '../../lib/koot.ts';
import { birth } from '../kundali/sky.ts';
const DIR = () => path.join(/* turbopackIgnore: true */ ROOT, 'db', 'migrations');
export const files = () => fs.readdirSync(DIR()).filter(f => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
/** TiDB hands out numbers in blocks of 30000 unless told otherwise. Profile IDs must simply count up. */
export const text = (f: string) => { const s = fs.readFileSync(path.join(DIR(), f), 'utf8'); return TIDB ? s.replace(/CREATE TABLE[^;]*?\) ENGINE=InnoDB/g, m => /AUTO_INCREMENT/.test(m) ? m + ' AUTO_ID_CACHE=1' : m) : s; };
export const MIG = 'CREATE TABLE IF NOT EXISTS migration (name VARCHAR(80) NOT NULL PRIMARY KEY, at BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
export async function waiting(): Promise<string[]> {
  if (!await one(sql`SELECT 1 x FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'migration'`)) return files();
  const done = new Set((await all<{ name: string }>(sql`SELECT name FROM migration`)).map(x => x.name)); return files().filter(f => !done.has(f));
}
export const migrate = (say: (s: string) => void = () => { }): Promise<number> => alone('sambandh_migrate', async () => {
  await rawFile(MIG + ';\n'); const w = await waiting();
  for (const f of w) { say(f); await rawFile(text(f)); await exec(sql`INSERT INTO migration (name, at) VALUES (${f}, ${Date.now()})`); }
  if ((await one<{ n: number }>(sql`SELECT COUNT(*) n FROM guna`))!.n !== STARS * STARS) { say('kundali table'); for (let b = 0; b < STARS; b += 6) await exec(sql`REPLACE INTO guna (b, g, total) VALUES ${join(rows(b, Math.min(STARS, b + 6)).map(r => sql`(${r[0]}, ${r[1]}, ${r[2]})`), ', ')}`);
    for (const p of await all(sql`SELECT id, dob, tob, pob_lat lat, pob_lng lng, pob_tz tz FROM profile WHERE np IN (${SPLIT}) AND tob IS NOT NULL AND pob_lat IS NOT NULL AND pob_tz IS NOT NULL`)) await exec(sql`UPDATE profile SET np = ${birth(p.dob, p.tob, p.lat, p.lng, p.tz).np} WHERE id = ${p.id}`);
  }
  return w.length;
});
/** On Vercel nobody can run a command, so a new version brings its table updates with it: the first request of a new server waits for them. Only on the live site, and only after the setup page has made the first tables. */
let done: Promise<void> | undefined;
export const ready = () => LIVE_VERCEL ? done ||= update().catch(e => { console.error('The tables could not be updated:', (e as Error).message); setTimeout(() => { done = undefined; }, 60e3).unref(); }) : undefined;
export async function update() {
  const had = await all<{ name: string }>(sql`SELECT name FROM migration`).catch(e => { if ((e as { errno?: number }).errno === 1146) return []; throw e; }); // 1146: no tables yet
  if (had.length && files().some(f => !had.some(x => x.name === f))) console.log('Tables updated:', await migrate());
}
export function rows(from = 0, to = STARS) { const o: number[][] = []; for (let b = from; b < to; b++) for (let g = 0; g < STARS; g++) o.push([b, g, total(b, g)]); return o; }
