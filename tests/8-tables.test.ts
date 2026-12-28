/* The live site on Vercel updates its own tables: the first request after a new version waits for that. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { all, closePool, exec, one, rawFile, sql } from '../server/db.ts';
import { files, migrate, update, waiting } from '../server/data/migrate.ts';
after(closePool);
const column = async () => (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'profile' AND column_name = 'peek'`))!.n, LATE = '006_first_look.sql';

test('an empty database stays empty: the first tables are made on the setup page', async () => {
  await update(); assert.deepEqual(await waiting(), files()); assert.equal((await all(sql`SELECT table_name t FROM information_schema.tables WHERE table_schema = DATABASE()`)).length, 0);
});
test('a missing update is added, and only once when several requests come together', async () => {
  await migrate(); assert.equal(await column(), 1); await rawFile('ALTER TABLE profile DROP COLUMN peek;\n'); await exec(sql`DELETE FROM migration WHERE name = ${LATE}`); assert.deepEqual(await waiting(), [LATE]);
  await Promise.all([update(), update(), update()]); assert.deepEqual(await waiting(), []); assert.equal(await column(), 1);
  const at = (await one<{ at: number }>(sql`SELECT at FROM migration WHERE name = ${LATE}`))!.at; await update(); assert.equal((await one<{ at: number }>(sql`SELECT at FROM migration WHERE name = ${LATE}`))!.at, at); // nothing to do: nothing happens
});
