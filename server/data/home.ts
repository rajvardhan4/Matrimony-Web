/* The home page, "who am I", and the small "what is new" poll. */
import { one, sql } from '../db.ts';
import { code, day } from '../util.ts';

import { smsOn } from '../services/sms.ts';
import { PUSH, TEST_MODE } from '../env.ts';
import { fitsMe, mine } from './access.ts';
import { chats, typers, unread } from './chat.ts';
import { config } from './config.ts';
import { needOk, waiting } from './interest.ts';
import { feed } from './notify.ts';
import { myScore } from './own.ts';
import { people } from './people.ts';
import type { Viewer } from './session.ts';
import { cards, counts } from './view.ts';
import type { Room } from '../../lib/lists.ts';

export async function publicConfig() { const c = await config(); return { brand: c.brand, community: c.community, price: c.price, helpline: c.helpline, hours: c.hours, hours_hi: c.hours_hi, support: c.support, addons: c.addons, test: TEST_MODE, sms: smsOn('otp'), push: PUSH.pub }; }
export async function me(v: Viewer) {
  const w = (await people(v.pid, [v.mid])).get(v.mid)!, p = (await one(sql`SELECT review_note note, EXISTS (SELECT 1 FROM member WHERE profile_id = ${v.pid} AND rel = 'self' AND status = 'active') js FROM profile WHERE id = ${v.pid}`))!;
  const wait = await waiting(v, 0), un = await unread(v), nt = (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM notif WHERE member_id = ${v.mid} AND is_read = 0`))!.n;
  return { v: v.pulse, me: { ...w, name: v.name, self: v.self, rel: v.rel, lang: v.lang }, profile: { code: code(v.pid), first: v.kid, gender: v.gender, status: v.status, note: p.note as string, solo: v.solo, prem: v.prem, until: v.premUntil, joined: !!p.js }, can: v.can, badge: { in: wait.total, chat: un, notif: nt } };
}
export type MeData = Awaited<ReturnType<typeof me>>;
/** Asked every 2 to 3 seconds in an open chat and every 20 seconds elsewhere. Without news it is one indexed query. This is the only file to change if the site moves to WebSockets. */
export async function pulse(v: Viewer, chat: number, room: Room) { return { v: v.pulse, typing: chat ? await typers(v, chat, room) : [] }; }
export async function homePage(v: Viewer) {
  const m = await mine(v), [need, wait, un, c, ch, fd, sc] = [await needOk(v), await waiting(v, 4), await unread(v), await counts(v, ['visitors', 'short']), await chats(v, 30), await feed(v, 4), await myScore(v.pid)];
  const opp = sql`p.gender = ${v.gender === 'F' ? 'M' : 'F'} AND NOT EXISTS (SELECT 1 FROM interest i WHERE i.lo = LEAST(p.id, ${v.pid}) AND i.hi = GREATEST(p.id, ${v.pid})) AND NOT EXISTS (SELECT 1 FROM mark k WHERE k.profile_id = ${v.pid} AND k.other_id = p.id AND k.kind = 'ignore')`;
  const match = await cards(v, m, { where: opp, order: sql`${fitsMe(m)} DESC, pct DESC, p.last_active DESC, p.id`, limit: 6 });
  const ids = new Set([...new Set(ch.filter(x => x.last).map(x => x.id))].slice(0, 3)); // three people, each with both tabs
  return { day: day(), need, wait, counts: { in: wait.total, chat: un, visitors: c.visitors, short: c.short }, chats: ch.filter(x => ids.has(x.id)), match, feed: fd, score: sc };
}
export type HomeData = Awaited<ReturnType<typeof homePage>>;
