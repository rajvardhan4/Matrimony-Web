/* Photos, voice notes and biodata in the database, for hosting without a folder that stays (Vercel). Used only through server/files.ts. */
import { exec, one, sql } from '../db.ts';
import { now } from '../util.ts';
export async function boxPut(kind: string, name: string, data: Buffer) { await exec(sql`INSERT INTO filebox (kind, name, data, created) VALUES (${kind}, ${name}, ${data}, ${now()}) ON DUPLICATE KEY UPDATE data = ${data}`); }
export async function boxRead(kind: string, name: string) { const r = await one<{ data: Buffer }>(sql`SELECT data FROM filebox WHERE kind = ${kind} AND name = ${name}`); return r ? Buffer.from(r.data) : null; }
export async function boxDrop(kind: string, names: string[]) { if (names.length) await exec(sql`DELETE FROM filebox WHERE kind = ${kind} AND name IN (${names})`); }
export const boxOk = async () => { try { await one(sql`SELECT 1 x FROM filebox LIMIT 1`); return true; } catch { return false; } };
