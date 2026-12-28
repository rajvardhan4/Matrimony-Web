/* Who is asking? The answer comes only from the login session, never from what the browser says about itself. */
import { exec, one, all, sql, tx } from '../db.ts';
import { DAY, MIN, now, sha, token } from '../util.ts';
import type { Rel } from '../../lib/lists.ts';

export interface Viewer {
  hash: string; mid: number; pid: number; rel: Rel; self: boolean; first: string; name: string; lang: 'en' | 'hi'; pulse: number; joined: number;
  status: string; solo: boolean; gender: 'M' | 'F'; kid: string; prem: boolean; premUntil: number; /** The few profiles that are open before our team has approved this family. */ peek: number[];
  can: { send: boolean; answer: boolean; ask: boolean; contact: boolean }; visits: boolean; day?: string;
}
export interface Staff { hash: string; id: number; name: string; email: string; role: string }

export async function startSession(who: { member?: number; staff?: number }, kind: 'web' | 'app' | 'admin', ip: string, ua: string) {
  const t = token(), n = now(), life = kind === 'admin' ? DAY / 2 : 90 * DAY;
  await exec(sql`INSERT INTO session (hash, member_id, staff_id, kind, ip, ua, created, seen, expires) VALUES (${sha(t)}, ${who.member ?? null}, ${who.staff ?? null}, ${kind}, ${ip.slice(0, 45)}, ${ua.slice(0, 200)}, ${n}, ${n}, ${n + life})`);
  return { token: t, life };
}
export const peeked = (s: string) => s ? s.split(',').map(Number) : [];
const VIEW = sql`SELECT s.hash, s.seen, m.id mid, m.profile_id pid, m.rel, m.first, m.name, m.lang, m.pulse, m.created joined, m.last_active la, p.status, p.solo, p.gender, p.first kid, p.premium_until pu, p.fam_send, p.fam_answer, p.fam_ask, p.fam_contact, p.set_visits, p.peek
  FROM session s JOIN member m ON m.id = s.member_id JOIN profile p ON p.id = m.profile_id`;
/** One lookup by primary keys. Closed family logins and suspended profiles get nothing, whatever their cookie says. */
export async function viewer(tok: string): Promise<Viewer | null> {
  if (!tok || tok.length > 100) return null; const t = now(), h = sha(tok);
  const r = await one(sql`${VIEW} WHERE s.hash = ${h} AND s.expires > ${t} AND m.status = 'active' AND p.status <> 'suspended' AND (p.solo = 0 OR m.rel = 'self')`);
  if (!r) return null;
  if (t - r.la > 2 * MIN) { await exec(sql`UPDATE member SET last_active = ${t} WHERE id = ${r.mid}`); await exec(sql`UPDATE profile SET last_active = ${t} WHERE id = ${r.pid}`); }
  if (t - r.seen > DAY) await exec(sql`UPDATE session SET seen = ${t}, expires = ${t + 90 * DAY} WHERE hash = ${h}`);
  const self = r.rel === 'self';
  return { hash: h, mid: r.mid, pid: r.pid, rel: r.rel, self, first: r.first, name: r.name, lang: r.lang, pulse: r.pulse, joined: r.joined, status: r.status, solo: !!r.solo, gender: r.gender, kid: r.kid, prem: r.pu > t, premUntil: r.pu, can: { send: self || !!r.fam_send, answer: self || !!r.fam_answer, ask: !!r.fam_ask, contact: self || !!r.fam_contact }, visits: !!r.set_visits, peek: peeked(r.peek) };
}
export async function staffOf(tok: string): Promise<Staff | null> {
  if (!tok || tok.length > 100) return null;
  return one<Staff>(sql`SELECT s.hash, t.id, t.name, t.email, t.role FROM session s JOIN staff t ON t.id = s.staff_id WHERE s.hash = ${sha(tok)} AND s.kind = 'admin' AND s.expires > ${now()} AND t.active = 1`);
}
export const endSession = (hash: string) => exec(sql`DELETE FROM session WHERE hash = ${hash}`);
export const endOthers = (mid: number, keep: string) => exec(sql`DELETE FROM session WHERE member_id = ${mid} AND hash <> ${keep}`);
export const endMember = (mid: number) => exec(sql`DELETE FROM session WHERE member_id = ${mid}`);
export const endProfile = (pid: number, butSelf = false) => exec(sql`DELETE s FROM session s JOIN member m ON m.id = s.member_id WHERE m.profile_id = ${pid} ${butSelf ? sql`AND m.rel <> 'self'` : sql``}`);
/** Tells open pages of these people that something changed. They ask for it at their next small poll. */
export async function bump(ids: number[]) { if (ids.length) await exec(sql`UPDATE member SET pulse = pulse + 1 WHERE id IN (${ids})`); }
export const bumpProfiles = (ids: number[]) => exec(sql`UPDATE member SET pulse = pulse + 1 WHERE profile_id IN (${ids}) AND status = 'active'`);
export { all, tx };
