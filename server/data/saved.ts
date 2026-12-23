/* Saved searches of the family. */
import { all, exec, one, sql } from '../db.ts';
import { bad } from '../errors.ts';
import { now, parse } from '../util.ts';
import type { Viewer } from './session.ts';
import type { Query } from './view.ts';
export const saved = async (v: Viewer) => (await all(sql`SELECT id, name, q FROM saved_search WHERE profile_id = ${v.pid} ORDER BY id DESC`)).map(x => ({ id: x.id as number, name: x.name as string, q: parse<Query>(x.q, {}) }));
export async function save(v: Viewer, name: string, q: Query) { if ((await one<{ n: number }>(sql`SELECT COUNT(*) n FROM saved_search WHERE profile_id = ${v.pid}`))!.n >= 20) bad('You already have 20 saved searches', '20 खोज पहले से सहेजी हुई हैं'); return { id: (await exec(sql`INSERT INTO saved_search (profile_id, by_member, name, q, created) VALUES (${v.pid}, ${v.mid}, ${name}, ${JSON.stringify(Object.fromEntries(Object.entries(q).filter(([, x]) => x !== undefined)))}, ${now()})`)).id }; }
export const drop = (v: Viewer, id: number) => exec(sql`DELETE FROM saved_search WHERE id = ${id} AND profile_id = ${v.pid}`);
