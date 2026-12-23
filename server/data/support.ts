/* Help desk and success stories. */
import { all, exec, one, sql } from '../db.ts';
import { gone } from '../errors.ts';
import { DAY, now, rid } from '../util.ts';
import { drop, put, read } from '../files.ts';
import { wide } from '../images.ts';
import { limit } from './limits.ts';
import type { Viewer } from './session.ts';
export async function ticket(v: Viewer, kind: string, text: string) { await limit('ticket:' + v.mid, 8, DAY); await exec(sql`INSERT INTO ticket (member_id, kind, text, created) VALUES (${v.mid}, ${kind}, ${text}, ${now()})`); }
export const tickets = async (v: Viewer) => (await all(sql`SELECT id, kind, text, status st, reply, created t FROM ticket WHERE member_id = ${v.mid} ORDER BY id DESC LIMIT 20`)) as { id: number; kind: string; text: string; st: 'open' | 'closed'; reply: string; t: number }[];
export interface Story { id: number; names: string; place: string; text: string; pic: string | null }
export const stories = async (): Promise<Story[]> => (await all(sql`SELECT id, names, place, text, photo FROM story WHERE status = 'ok' ORDER BY id DESC LIMIT 60`)).map(x => ({ id: x.id, names: x.names, place: x.place, text: x.text, pic: x.photo ? `/api/v1/stories/${x.id}/photo` : null }));
export async function addStory(v: Viewer, d: { names: string; place: string; text: string }, photo: Buffer | null) {
  await limit('story:' + v.pid, 3, DAY); let id: string | null = null; if (photo) { const b = await wide(photo); id = rid(); await put('story', id + '.jpg', b); }
  try { await exec(sql`INSERT INTO story (profile_id, names, place, text, photo, created) VALUES (${v.pid}, ${d.names}, ${d.place}, ${d.text}, ${id}, ${now()})`); } catch (e) { if (id) await drop('story', [id + '.jpg']); throw e; }
}
export async function storyPhoto(id: number, staff: boolean) { const s = await one(sql`SELECT photo FROM story WHERE id = ${id} AND photo IS NOT NULL ${staff ? sql`` : sql`AND status = 'ok'`}`); return s ? read('story', s.photo + '.jpg') : gone('This photo is not available', 'यह फ़ोटो उपलब्ध नहीं है'); }
