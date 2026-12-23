/* Notifications. One row per person who is allowed to see it, so a private room can never leak through a notification. */
import { afterSave, all, exec, one, sql } from '../db.ts';
import { now, parse } from '../util.ts';
import { sendPush, pushOn } from '../services/push.ts';
import { notifText, type NData } from '../../lib/notif.ts';
import type { Room } from '../../lib/lists.ts';
import { config } from './config.ts';
import { bump, type Viewer } from './session.ts';
import { label, people } from './people.ts';

/** all = the whole family, self/us = only the candidate, elders = everyone except the candidate */
export type Aud = Room | 'self';
const audSql = (a: Aud) => a === 'all' ? sql`` : a === 'elders' ? sql`AND m.rel <> 'self'` : sql`AND m.rel = 'self'`;
export const listeners = async (pid: number, aud: Aud, but: number | null = null) => (await all<{ id: number }>(sql`SELECT m.id FROM member m JOIN profile p ON p.id = m.profile_id WHERE m.profile_id = ${pid} AND m.status = 'active' AND (p.solo = 0 OR m.rel = 'self') ${audSql(aud)} ${but ? sql`AND m.id <> ${but}` : sql``}`)).map(x => x.id);

export async function tellMembers(ids: number[], by: number | null, kind: string, data: NData, route: string, merge = false) {
  if (!ids.length) return; const t = now();
  for (const m of ids) {
    if (merge) { // several unread messages of one chat become one line
      const old = await one<{ id: number; data: string }>(sql`SELECT id, data FROM notif WHERE member_id = ${m} AND route = ${route} AND kind = ${kind} AND is_read = 0 ORDER BY id DESC LIMIT 1 FOR UPDATE`);
      if (old) { await exec(sql`UPDATE notif SET by_member = ${by}, data = ${JSON.stringify({ ...data, c: Number(parse<NData>(old.data, {}).c || 1) + 1 })}, created = ${t} WHERE id = ${old.id}`); continue; }
    }
    await exec(sql`INSERT INTO notif (member_id, by_member, kind, data, route, created) VALUES (${m}, ${by}, ${kind}, ${JSON.stringify(data).slice(0, 1500)}, ${route}, ${t})`);
  }
  await bump(ids); afterSave(() => void push(ids, by, kind, data, route).catch(e => console.error('push', (e as Error).message)));
}
export async function tell(pid: number, aud: Aud, by: number | null, kind: string, data: NData = {}, route = '', merge = false) { await tellMembers(await listeners(pid, aud, by), by, kind, data, route, merge); }
/** Something a family member did: goes into "At home" and to the others in the family. */
export async function home(v: Viewer, aud: 'all' | 'self' | 'elders', kind: string, data: NData = {}, route = '') {
  await exec(sql`INSERT INTO activity (profile_id, aud, by_member, kind, data, route, created) VALUES (${v.pid}, ${aud}, ${v.mid}, ${kind}, ${JSON.stringify(data)}, ${route}, ${now()})`);
  await tell(v.pid, aud, v.mid, kind, data, route);
}
/** Opening a page marks what it shows as read. */
export async function readRoute(mid: number, route: string) { const r = await exec(sql`UPDATE notif SET is_read = 1 WHERE member_id = ${mid} AND route = ${route} AND is_read = 0`); if (r.n) await bump([mid]); }

async function push(ids: number[], by: number | null, kind: string, data: NData, route: string) {
  if (!pushOn()) return;
  const s = await all(sql`SELECT s.hash, s.sub, m.id, m.lang, m.profile_id pid FROM push_sub s JOIN member m ON m.id = s.member_id WHERE m.id IN (${ids}) AND m.al_push = 1`); if (!s.length) return;
  const brand = (await config()).brand;
  for (const x of s) {
    const hi = x.lang === 'hi', w = by ? (await people(x.pid, [by])).get(by) : null;
    const ok = await sendPush(x.sub, { title: w ? `${w.n} (${label(w, hi)})` : brand, body: notifText(kind, data, hi), url: '/' + route, tag: route || kind });
    if (!ok) await exec(sql`DELETE FROM push_sub WHERE hash = ${x.hash}`);
  }
}
export async function notifs(v: Viewer, before = 0) {
  const l = await all(sql`SELECT id, by_member b, kind, data, route, is_read r, created t FROM notif WHERE member_id = ${v.mid} ${before ? sql`AND id < ${before}` : sql``} ORDER BY created DESC, id DESC LIMIT 40`), w = await people(v.pid, l.map(x => x.b));
  return { list: l.map(x => ({ id: x.id, by: w.get(x.b) || null, kind: x.kind, data: parse<NData>(x.data, {}), route: x.route, read: !!x.r, t: x.t })), more: l.length === 40 };
}
export async function markRead(v: Viewer, id?: number) { await exec(sql`UPDATE notif SET is_read = 1 WHERE member_id = ${v.mid} AND is_read = 0 ${id ? sql`AND id = ${id}` : sql``}`); await bump([v.mid]); }
export async function feed(v: Viewer, n = 4) {
  const l = await all(sql`SELECT id, by_member b, kind, data, route, created t FROM activity WHERE profile_id = ${v.pid} AND aud IN ('all', ${v.self ? 'self' : 'elders'}) AND created >= ${v.self ? 0 : v.joined - 864e5} ORDER BY id DESC LIMIT ${n}`), w = await people(v.pid, l.map(x => x.b));
  return l.map(x => ({ id: x.id, by: w.get(x.b) || null, kind: x.kind, data: parse<NData>(x.data, {}), route: x.route, t: x.t }));
}
export async function savePush(v: Viewer, sub: string, hash: string) { await exec(sql`INSERT INTO push_sub (hash, member_id, sub, created) VALUES (${hash}, ${v.mid}, ${sub}, ${now()}) ON DUPLICATE KEY UPDATE member_id = ${v.mid}, sub = ${sub}`); await exec(sql`UPDATE member SET al_push = 1 WHERE id = ${v.mid}`); }
