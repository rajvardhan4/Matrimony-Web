/* Profiles as other families see them: rows, lists, search, the profile page. Everything here goes through visible() from the permission layer. */
import { all, and, exec, join, none, one, sql, tx, type Sql } from '../db.ts';
import { ageOn, code, DAY, day, idOf, MIN, now } from '../util.ts';
import { FREE_VISITORS, height } from '../../lib/lists.ts';
import { addon, fitsMe, gunaSql, iFit, mayRead, mine, missMe, other, PEEK, shownName, shutSql, visible, type Crit, type Me } from './access.ts';
import { tell } from './notify.ts';
import { people, pic, type Who } from './people.ts';
import { peeked, type Viewer } from './session.ts';

export interface Interest { id: number; mine: boolean; by: Who; st: 'pending' | 'accepted' | 'declined'; msg: string; t: number; ans: Who | null; at: number | null; wait: Who | null; rem: number }
export interface Card {
  id: string; name: string; first: string; g: string; age: number; h: number; marital: string; city: string; state: string; country: string; job: string; inc: number; edu: string; ver: boolean; solo: boolean; joined: boolean; alone: boolean; seen: number | null; made: number;
  pic: string | null; blur: boolean; asked: boolean; pct: number; guna: number | null; fav: boolean; short: boolean; ignore: boolean; block: boolean; votes: { w: Who; v: string }[]; i: Interest | null; /** Still closed, because our team has not approved the family that looks. */ locked: boolean;
}
const PIC = sql`(SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status = 'ok' ORDER BY f.is_main DESC, f.created LIMIT 1)`;
const pctSql = (m: Me) => sql`GREATEST(30, ROUND(100 - ${missMe(m)} * 14 - (36 - IFNULL(IF(p.set_horo = 1, ${gunaSql(m)}, NULL), 26)) * 0.9))`;
const markSql = (v: Viewer, k: string) => sql`EXISTS (SELECT 1 FROM mark k WHERE k.profile_id = ${v.pid} AND k.other_id = p.id AND k.kind = ${k})`;
const noIgnore = (v: Viewer) => sql`NOT ${markSql(v, 'ignore')}`;
const hasInt = (v: Viewer) => sql`EXISTS (SELECT 1 FROM interest i WHERE i.lo = LEAST(p.id, ${v.pid}) AND i.hi = GREATEST(p.id, ${v.pid}))`;

const opp = (v: Viewer) => sql`p.gender = ${v.gender === 'F' ? 'M' : 'F'}`;
/** Picks the open profiles of a family that waits for approval: the best matches with a photo. A pick is kept, so changing the wishes never opens more. Free places are filled when new families join. */
async function firstLook(v: Viewer, m: Me) {
  if (v.peek.length >= PEEK) return;
  const l = await all<{ id: number }>(sql`SELECT p.id, ${fitsMe(m)} fit, ${PIC} IS NOT NULL photo, ${pctSql(m)} pct FROM profile p WHERE ${visible(v, m)} AND ${opp(v)} AND ${noIgnore(v)} AND ${shutSql(v)} ORDER BY fit DESC, photo DESC, pct DESC, p.id LIMIT ${PEEK - v.peek.length}`); if (!l.length) return;
  const next = [...v.peek, ...l.map(x => x.id)], r = await exec(sql`UPDATE profile SET peek = ${next.join(',')} WHERE id = ${v.pid} AND peek = ${v.peek.join(',')}`);
  v.peek = r.n ? next : peeked((await one<{ peek: string }>(sql`SELECT peek FROM profile WHERE id = ${v.pid}`))!.peek); // two pages at the same moment: the first one wins
}
export interface Ask { where: Sql; order: Sql; limit: number; offset?: number; join?: Sql; base?: Sql }
/** The one query that makes rows. `where` can only make the result smaller, never larger, than what this family may see. */
export async function cards(v: Viewer, m: Me, a: Ask): Promise<Card[]> {
  const wait = v.status !== 'active'; if (wait) await firstLook(v, m);
  const r = await all(sql`SELECT p.*, ${PIC} pic, ${pctSql(m)} pct, IF(p.set_horo = 1, ${gunaSql(m)}, NULL) guna, EXISTS (SELECT 1 FROM photo_ask q WHERE q.from_id = ${v.pid} AND q.to_id = p.id) asked, EXISTS (SELECT 1 FROM member w WHERE w.profile_id = p.id AND w.rel = 'self' AND w.status = 'active') js, ${shutSql(v)} shut,
      (SELECT GROUP_CONCAT(k.kind) FROM mark k WHERE k.profile_id = ${v.pid} AND k.other_id = p.id) marks
    FROM profile p ${a.join || none} WHERE ${a.base || visible(v, m)} AND ${a.where} ORDER BY ${wait ? sql`shut,` : none} ${a.order} LIMIT ${a.limit} OFFSET ${a.offset || 0}`);
  if (!r.length) return [];
  const ids = r.map(x => x.id as number), int = await interestsWith(v, ids), votes = await votesOn(v, ids), blurOn = await addon('blur');
  return r.map(x => {
    if (x.shut) return { id: code(x.id), name: code(x.id), first: code(x.id), g: x.gender, age: ageOn(x.dob), h: x.height, marital: '', city: x.country === 'India' ? x.state : x.country, state: '', country: '', job: '', inc: 0, edu: '', ver: false, solo: false, joined: false, alone: false, seen: null, made: x.approved_at || x.created, pic: pic(x.pic, 'card', true), blur: true, asked: false, pct: x.pct, guna: null, fav: false, short: false, ignore: false, block: false, votes: [], i: null, locked: true };
    const i = int.get(x.id) || null, n = shownName(x as never, v.prem, !!i), mk = String(x.marks || '').split(','), con = i?.st === 'accepted', blur = blurOn && !!x.set_photo_priv && !con;
    return { id: code(x.id), name: n.name, first: n.first, g: x.gender, age: ageOn(x.dob), h: x.height, marital: x.marital, city: x.city, state: x.state, country: x.country, job: x.job, inc: x.income, edu: x.edu, ver: !!x.verified, solo: !!x.solo, joined: !!x.js, alone: !!x.solo, seen: x.set_hide_login || !x.last_active ? null : x.last_active, made: x.approved_at || x.created,
      pic: pic(x.pic, 'card', blur), blur, asked: !!x.asked, pct: x.pct, guna: x.guna === null ? null : Number(x.guna), fav: mk.includes('fav'), short: mk.includes('short'), ignore: mk.includes('ignore'), block: mk.includes('block'), votes: votes.get(x.id) || [], i, locked: false };
  });
}
export async function count(v: Viewer, m: Me, where: Sql, j: Sql = none) { return (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile p ${j} WHERE ${visible(v, m)} AND ${where}`))!.n; }

/** The interest between my family and each of these. The other side never learns that a yes is waiting for the candidate. */
export async function interestsWith(v: Viewer, ids: number[]): Promise<Map<number, Interest>> {
  if (!ids.length) return new Map();
  const r = await all(sql`SELECT i.*, (SELECT COUNT(*) FROM interest_remind r WHERE r.interest_id = i.id) rem FROM interest i WHERE (i.lo = ${v.pid} AND i.hi IN (${ids})) OR (i.hi = ${v.pid} AND i.lo IN (${ids}))`), w = await people(v.pid, r.flatMap(x => [x.by_member, x.answer_by, x.to_id === v.pid ? x.wait_by : null]));
  return new Map(r.map(x => { const own = x.from_id === v.pid; return [own ? x.to_id : x.from_id, { id: x.id, mine: own, by: w.get(x.by_member)!, st: x.status, msg: x.msg, t: x.created, ans: w.get(x.answer_by) || null, at: x.answered, wait: own ? null : w.get(x.wait_by) || null, rem: x.rem }]; }));
}
async function votesOn(v: Viewer, ids: number[]) {
  const o = new Map<number, { w: Who; v: string }[]>(); if (v.solo || !ids.length || !await addon('vote')) return o;
  const r = await all(sql`SELECT t.other_id o, t.member_id m, t.v FROM vote t JOIN member m ON m.id = t.member_id AND m.status = 'active' WHERE t.profile_id = ${v.pid} AND t.other_id IN (${ids}) ORDER BY FIELD(m.rel, 'self', 'parent', 'mother', 'father', 'brother', 'sister', 'other')`), w = await people(v.pid, r.map(x => x.m));
  for (const x of r) (o.get(x.o) || o.set(x.o, []).get(x.o)!).push({ w: w.get(x.m)!, v: x.v }); return o;
}

/* ---------- lists ---------- */
const SORT = (v: Viewer, m: Me, s: string, first: Sql = none) => s === 'active' ? sql`IF(p.set_hide_login = 1, 0, p.last_active) DESC, p.id` : s === 'new' ? sql`GREATEST(p.approved_at, p.created) DESC, p.id` : sql`${first} ${pctSql(m)} DESC, p.last_active DESC, p.id`;
/** The first ten families that opened a profile: these are free to see. A query of its own, because MariaDB ignores a LIMIT inside a grouped table that is joined. */
const firstVisitors = async (pid: number) => (await all<{ x: number }>(sql`SELECT n.from_id x FROM visit n JOIN profile q ON q.id = n.from_id AND q.status = 'active' WHERE n.to_id = ${pid} AND n.shared = 1 GROUP BY n.from_id ORDER BY MIN(n.since), n.from_id LIMIT ${FREE_VISITORS}`)).map(r => r.x);
const visJoin = (v: Viewer, to: boolean, only?: number[]) => to ? sql`JOIN (SELECT from_id x, MAX(at) at FROM visit WHERE to_id = ${v.pid} AND shared = 1 ${only ? sql`AND from_id IN (${only.length ? only : [0]})` : none} GROUP BY from_id) z ON z.x = p.id` : sql`JOIN (SELECT to_id x, MAX(at) at FROM visit WHERE from_id = ${v.pid} GROUP BY to_id) z ON z.x = p.id`;
const markJoin = (v: Viewer, k: string) => sql`JOIN mark z ON z.profile_id = ${v.pid} AND z.other_id = p.id AND z.kind = ${k}`;
function rule(v: Viewer, m: Me, k: string, only?: number[]): { where: Sql; join?: Sql; order?: Sql; base?: Sql } {
  switch (k) {
    case 'partner': return { where: sql`${opp(v)} AND ${noIgnore(v)} AND ${fitsMe(m)}`, order: sql`${hasInt(v)},` };
    case 'reverse': return { where: sql`${opp(v)} AND ${noIgnore(v)} AND ${iFit(m)}` };
    case 'recent': return { where: sql`${opp(v)} AND ${noIgnore(v)} AND p.approved_at > ${now() - 60 * DAY}`, order: sql`p.approved_at DESC,` };
    case 'newphoto': return { where: sql`${opp(v)} AND ${noIgnore(v)} AND p.photo_at > ${now() - 45 * DAY} AND ${PIC} IS NOT NULL`, order: sql`p.photo_at DESC,` };
    case 'visitors': return v.visits ? { where: sql`1=1`, join: visJoin(v, true, only), order: sql`z.at DESC,` } : { where: sql`1=0` };
    case 'visited': return { where: sql`1=1`, join: visJoin(v, false), order: sql`z.at DESC,` };
    case 'contacts': return { where: sql`1=1`, join: sql`JOIN contact_view z ON z.profile_id = ${v.pid} AND z.other_id = p.id`, order: sql`z.at DESC,` };
    case 'daily': return { where: noIgnore(v), join: sql`JOIN daily_match z ON z.profile_id = ${v.pid} AND z.other_id = p.id AND z.day = ${v.day!}` };
    case 'block': return { where: sql`1=1`, join: markJoin(v, 'block'), order: sql`z.created DESC,`, base: sql`(p.status = 'active' AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND b.profile_id = p.id AND b.other_id = ${v.pid}))` };
    case 'fav': case 'short': case 'ignore': return { where: sql`1=1`, join: markJoin(v, k), order: sql`z.created DESC,` };
    default: return { where: sql`${opp(v)} AND ${noIgnore(v)}` };
  }
}
/** Suggestions are picked once per day, week or month (their own setting) and then stay the same. */
export async function daily(v: Viewer, m: Me) {
  const s = (await one(sql`SELECT set_sugg s, set_freq f FROM profile WHERE id = ${v.pid}`))!, d = day(); v.day = s.f === 'month' ? d.slice(0, 8) + '01' : s.f === 'week' ? day(Date.parse(d) - ((new Date(d).getUTCDay() + 6) % 7) * DAY) : d;
  if (s.s === 'none') { v.day = '1970-01-01'; return 0; }
  const has = (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM daily_match WHERE profile_id = ${v.pid} AND day = ${v.day}`))!.n; if (has) return 0;
  const l = await all<{ id: number }>(sql`SELECT p.id, EXISTS (SELECT 1 FROM daily_match d WHERE d.profile_id = ${v.pid} AND d.other_id = p.id) seen, ${pctSql(m)} fit FROM profile p WHERE ${visible(v, m)} AND ${opp(v)} AND ${noIgnore(v)} AND NOT ${hasInt(v)} AND ${fitsMe(m)} ${s.s === 'selected' ? sql`AND ${missMe(m)} = 0` : none} ORDER BY seen, fit DESC, p.last_active DESC LIMIT 5`);
  if (l.length) await exec(sql`INSERT IGNORE INTO daily_match (profile_id, day, other_id) VALUES ${join(l.map(x => sql`(${v.pid}, ${v.day}, ${x.id})`), ', ')}`); return l.length;
}
export const PAGE = 20;
export async function list(v: Viewer, k: string, sort = 'fit', page = 0) {
  const m = await mine(v); if (k === 'daily') await daily(v, m);
  const some = k === 'visitors' && !v.prem, r = rule(v, m, k, some ? await firstVisitors(v.pid) : undefined), unseen = sort === 'unseen' ? sql`AND NOT EXISTS (SELECT 1 FROM visit w WHERE w.from_id = ${v.pid} AND w.to_id = p.id)` : none, where = sql`${r.where} ${unseen}`;
  const many = async (j: Sql = none) => (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile p ${j} WHERE ${r.base || visible(v, m)} AND ${where}`))!.n, n = await many(r.join), hidden = some && v.visits ? Math.max(0, await many(rule(v, m, k).join) - n) : 0;
  return { total: n + hidden, hidden, page, list: n ? await cards(v, m, { where, join: r.join, base: r.base, order: SORT(v, m, sort, r.order), limit: PAGE, offset: page * PAGE }) : [] };
}
/** The little numbers beside the names of the lists: one pass over the visible profiles. */
export async function counts(v: Viewer, only?: string[]) {
  const m = await mine(v); if (!only) await daily(v, m); const o: Record<string, number> = {};
  const plain = ['partner', 'reverse', 'recent', 'newphoto'].filter(k => !only || only.includes(k)), joined = ['daily', 'visitors', 'visited', 'contacts', 'fav', 'short', 'ignore', 'block'].filter(k => !only || only.includes(k));
  if (plain.length) { const r = (await one(sql`SELECT ${join(plain.map((k, i) => sql`IFNULL(SUM(${rule(v, m, k).where}), 0) ${[sql`c0`, sql`c1`, sql`c2`, sql`c3`][i]}`), ', ')} FROM profile p WHERE ${visible(v, m)}`))!; plain.forEach((k, i) => { o[k] = Number(r['c' + i]); }); }
  for (const k of joined) { const r = rule(v, m, k); o[k] = (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile p ${r.join || none} WHERE ${r.base || visible(v, m)} AND ${r.where}`))!.n; }
  return o;
}

/* ---------- search ---------- */
export interface Query {
  text?: string; g?: 'M' | 'F'; marital?: string; a1?: number; a2?: number; h1?: number; h2?: number; edu?: string[]; job?: string[]; inc?: number; country?: string; state?: string; city?: string; in?: string[]; out?: string[]; nri?: boolean;
  f_type?: string; f_status?: string; f_value?: string; mt?: string; religion?: string; community?: string; culture?: string; native?: string; ex?: string[]; diet?: string; drink?: string; smoke?: string; complexion?: string; body?: string; physical?: string; manglik?: string; guna?: number; gotra?: boolean; photo?: boolean; ver?: boolean; joined?: number; login?: number; by?: string; year?: number;
}
const like = (s: string) => s.replace(/[\\%_]/g, c => '\\' + c);
function find(v: Viewer, m: Me, q: Query): Sql {
  const w: Sql[] = [], eq: [unknown, Sql][] = [[q.country, sql`p.country`], [q.state, sql`p.state`], [q.f_type, sql`p.f_type`], [q.f_status, sql`p.f_status`], [q.f_value, sql`p.f_value`], [q.mt, sql`p.mt`], [q.religion, sql`p.religion`], [q.community, sql`p.community`], [q.culture, sql`p.culture`], [q.diet, sql`p.diet`], [q.drink, sql`p.drink`], [q.smoke, sql`p.smoke`], [q.complexion, sql`p.complexion`], [q.body, sql`p.body`], [q.physical, sql`p.physical`], [q.manglik, sql`p.manglik`], [q.by, sql`p.created_by`]];
  const t = (q.text || '').trim();
  if (t) { // a hidden name cannot be found by typing it, nor the name of a profile that is still closed
    const id = idOf(t) || (/^\d{3,9}$/.test(t) ? +t : 0), any = '%' + like(t) + '%', start = like(t.split(/\s+/)[0]) + '%';
    w.push(sql`(p.id = ${id} OR (NOT ${shutSql(v)} AND (((p.set_name = 'all' ${v.prem ? sql`OR p.set_name = 'premium'` : none} OR ${hasInt(v)}) AND CONCAT(p.first, ' ', p.last) LIKE ${any}) OR (p.set_name = 'premium' AND p.first LIKE ${start} AND ${!/\s/.test(t)}))))`);
  } else w.push(sql`p.gender = ${q.g || (v.gender === 'F' ? 'M' : 'F')}`);
  if (q.a1) w.push(sql`TIMESTAMPDIFF(YEAR, p.dob, ${day()}) >= ${q.a1}`); if (q.a2) w.push(sql`TIMESTAMPDIFF(YEAR, p.dob, ${day()}) <= ${q.a2}`); if (q.h1) w.push(sql`p.height >= ${q.h1}`); if (q.h2) w.push(sql`p.height <= ${q.h2}`);
  if (q.marital) w.push(q.marital === 'again' ? sql`p.marital <> 'Unmarried'` : sql`p.marital = ${q.marital}`);
  for (const [x, c] of eq) if (x) w.push(sql`${c} = ${x}`);
  if (q.edu?.length) w.push(sql`p.edu_cat IN (${q.edu})`); if (q.job?.length) w.push(sql`p.job_cat IN (${q.job})`); if (q.inc) w.push(sql`p.income >= ${q.inc}`);
  if (q.city) w.push(sql`p.city LIKE ${like(q.city.split(',')[0].trim()) + '%'}`); if (q.native) w.push(sql`p.native LIKE ${like(q.native.split(',')[0].trim()) + '%'}`);
  if (q.in?.length) w.push(sql`(p.state IN (${q.in}) OR p.country IN (${q.in}))`); if (q.out?.length) w.push(sql`(p.state NOT IN (${q.out}) AND p.country NOT IN (${q.out}))`);
  if (q.nri) w.push(sql`p.country <> 'India'`); if (q.ex?.length) w.push(sql`p.last NOT IN (${q.ex})`); if (q.guna) w.push(sql`p.set_horo = 1 AND ${gunaSql(m)} >= ${q.guna}`); if (q.gotra && m.who.gotra) w.push(sql`p.gotra <> ${m.who.gotra}`);
  if (q.photo) w.push(sql`${PIC} IS NOT NULL`); if (q.ver) w.push(sql`p.verified = 1`); if (q.joined) w.push(sql`p.created >= ${now() - q.joined * DAY}`); if (q.login) w.push(sql`p.set_hide_login = 0 AND p.last_active >= ${now() - q.login * MIN}`); if (q.year) w.push(sql`p.dob BETWEEN ${q.year + '-01-01'} AND ${q.year + '-12-31'}`);
  return and(w);
}
export async function search(v: Viewer, q: Query, sort = 'fit', page = 0) { const m = await mine(v), where = find(v, m, q), n = await count(v, m, where); return { total: n, page, list: n ? await cards(v, m, { where, order: SORT(v, m, sort), limit: PAGE, offset: page * PAGE }) : [] }; }

/* ---------- the profile page ---------- */
export interface Why { ok: boolean; en: string; hi: string }
function why(c: Crit, me: Me['who'], p: Record<string, any>, g: number | null, age: number): Why[] {
  const w: Why[] = [], add = (ok: boolean, en: string, hi: string, no: string) => w.push({ ok, en: ok ? en : no, hi });
  add(age >= c.a1 && age <= c.a2, `Age ${age}, inside your range`, `उम्र ${age}`, `Age ${age}, outside ${c.a1} to ${c.a2}`); add(p.height >= c.h1 && p.height <= c.h2, `Height ${height(p.height)}`, `कद ${height(p.height)}`, `Height ${height(p.height)}, outside your range`);
  add(!c.marital || c.marital.split(',').includes(p.marital), p.marital, `=${p.marital}`, p.marital); if (p.gotra) add(!c.gotra || !me.gotra || p.gotra.toLowerCase() !== me.gotra.toLowerCase(), `Different gotra (${p.gotra})`, `गोत्र: ${p.gotra}`, `Same gotra (${p.gotra})`);
  if (p.religion || c.religion !== 'Any') add(c.religion === 'Any' || p.religion === c.religion, p.religion || 'Religion not shared', p.religion ? '~' + p.religion : 'धर्म नहीं बताया', p.religion || 'Religion not shared'); if (p.community || c.community) add(!c.community || p.community.toLowerCase() === c.community.toLowerCase(), p.community || 'Community not shared', p.community || 'समाज नहीं बताया', p.community || 'Community not shared');
  add(c.diet === 'Any' || p.diet === c.diet, p.diet, `=${p.diet}`, p.diet); add(!!c.nri || p.country === 'India', `Lives in ${p.city}`, `${p.city} में रहते हैं`, `Lives in ${p.city}`); if (c.inc) add(p.income >= c.inc, `Income ₹${p.income} lakh`, `आय ₹${p.income} लाख`, `Income ₹${p.income} lakh`);
  if (g !== null) w.push({ ok: g >= 18, en: `Kundali ${g}/36`, hi: `कुंडली ${g}/36` }); return w;
}
const DETAILS = ['religion', 'community', 'mt', 'diet', 'drink', 'smoke', 'complexion', 'body', 'physical', 'culture', 'college', 'employer', 'job_cat', 'edu', 'job', 'sibs', 'native', 'f_type', 'f_status', 'f_value', 'f_business', 'father_job', 'mother_job', 'relatives', 'about', 'gotra', 'manglik', 'state', 'country'] as const;
/** Remembers the visit and tells the other family, at most once a week for the same two families. Somebody who may not see the visitor gets only a number. */
async function visited(v: Viewer, to: number) {
  const t = now(), shared = v.visits && v.status === 'active', last = shared ? (await one<{ at: number | null }>(sql`SELECT MAX(at) at FROM visit WHERE from_id = ${v.pid} AND to_id = ${to} AND shared = 1`))!.at : t;
  await exec(sql`INSERT INTO visit (member_id, from_id, to_id, shared, at, since) VALUES (${v.mid}, ${v.pid}, ${to}, ${shared}, ${t}, ${t}) ON DUPLICATE KEY UPDATE at = ${t}, shared = ${shared}`);
  if (last && last > t - 7 * DAY) return;
  const p = await one<{ on: number; pu: number }>(sql`SELECT set_visits \`on\`, premium_until pu FROM profile WHERE id = ${to} AND status = 'active'`); if (!p?.on) return;
  const open = p.pu > t || (await firstVisitors(to)).includes(v.pid);
  await tx(() => open ? tell(to, 'all', v.mid, 'view', {}, `profile/${code(v.pid)}`) : tell(to, 'all', null, 'viewx', {}, 'matches/visitors', true));
}
export async function profile(v: Viewer, id: string) {
  const own = idOf(id) === v.pid, m = await mine(v);
  const o = own ? null : await other(v, id), p = o ? o.row : (await one(sql`SELECT * FROM profile WHERE id = ${v.pid}`))!;
  const c = o ? (await cards(v, m, { where: sql`p.id = ${o.id}`, order: sql`p.id`, limit: 1 }))[0] : null, con = !!o?.connected, full = own || con || v.prem, blur = !!c?.blur;
  const ph = await all<{ id: string; status: string }>(sql`SELECT id, status FROM photo WHERE profile_id = ${p.id} AND member_id IS NULL AND ${own ? sql`status <> 'no'` : sql`status = 'ok'`} ORDER BY is_main DESC, created`), show = blur || !full ? ph.slice(0, 1) : ph;
  const known = own || !!o?.interest, n = own ? { first: p.first, last: p.last, name: `${p.first} ${p.last}` } : shownName(p as never, v.prem, known), sur = known || n.last === p.last ? ' ' + p.last : '', horo = own || !!p.set_horo;
  if (o) await visited(v, o.id);
  const d = Object.fromEntries(DETAILS.map(k => [k, p[k] ?? ''])) as Record<typeof DETAILS[number], string>;
  const crit = !own && p.set_show_crit ? await one(sql`SELECT * FROM criteria WHERE profile_id = ${p.id}`) : null, contact = o ? await contactState(v, o.id) : null;
  return {
    own, card: c, code: code(p.id), name: n.name, first: n.first, age: ageOn(p.dob), h: p.height as number, city: p.city as string, marital: p.marital as string, inc: p.income as number, ver: !!p.verified, solo: !!p.solo, joined: o ? o.joinedSelf : true, by: p.created_by as string, seen: own ? now() : p.set_hide_login || !p.last_active ? null : p.last_active as number, status: own ? p.status as string : 'active', note: own ? p.review_note as string : '',
    photos: show.map(x => ({ id: x.id, full: pic(x.id, 'full', blur)!, face: pic(x.id, 'card', blur)!, wait: x.status === 'new' })), nphotos: ph.length, blur, connected: con,
    d, father: p.father ? p.father + (/\s/.test(p.father) ? '' : sur) : '', mother: p.mother ? p.mother + (/\s/.test(p.mother) ? '' : sur) : '', hobbies: String(p.hobbies || '').split(',').map((s: string) => s.trim()).filter(Boolean), born: { dob: p.dob as string, tob: horo ? p.tob as string : null, pob: horo ? p.pob as string : '' },
    social: { any: !!(p.linkedin || p.instagram), linkedin: full ? p.linkedin as string : '', instagram: full ? p.instagram as string : '', locked: !full && !!(p.linkedin || p.instagram) },
    /** Why there is no guna score: this family has no birth details ('me'), the other one has none ('them'), or it does not allow matching ('off'). */
    noguna: !o || !c || c.guna !== null || c.g === v.gender ? '' : m.who.np === null ? 'me' as const : !p.set_horo ? 'off' as const : 'them' as const,
    askedBirth: !!o && !!await one(sql`SELECT 1 x FROM birth_ask WHERE from_id = ${v.pid} AND to_id = ${o.id}`),
    why: c ? why(m.crit, m.who, p, c.guna, c.age) : [], crit: crit && { a1: crit.a1, a2: crit.a2, h1: crit.h1, h2: crit.h2, marital: crit.marital, diet: crit.diet, religion: crit.religion, community: crit.community, inc: crit.inc, nri: !!crit.nri }, contact,
    family: v.solo ? [] : [...(await people(v.pid, (await all<{ id: number }>(sql`SELECT id FROM member WHERE profile_id = ${v.pid} AND status = 'active' ORDER BY FIELD(rel, 'self', 'parent', 'mother', 'father', 'brother', 'sister', 'other'), id`)).map(x => x.id))).values()], notes: o ? (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM note WHERE profile_id = ${v.pid} AND other_id = ${o.id}`))!.n : 0
  };
}
export type Profile = Awaited<ReturnType<typeof profile>>;
export async function contactState(v: Viewer, id: number) { const r = (await one(sql`SELECT EXISTS (SELECT 1 FROM contact_view WHERE profile_id = ${v.pid} AND other_id = ${id}) seen, EXISTS (SELECT 1 FROM contact_share WHERE profile_id = ${id} AND other_id = ${v.pid}) shared, EXISTS (SELECT 1 FROM contact_share WHERE profile_id = ${v.pid} AND other_id = ${id}) gave`))!; return { seen: !!r.seen, shared: !!r.shared, gave: !!r.gave }; }

export async function history(v: Viewer, id: string) {
  const o = await other(v, id), i = (await interestsWith(v, [o.id])).get(o.id), ev: { t: number; k: string; w: Who | null; n?: number }[] = [];
  if (i) { ev.push({ t: i.t, k: 'sent', w: i.by }); const r = await all(sql`SELECT by_member b, at FROM interest_remind WHERE interest_id = ${i.id}`), w = await people(v.pid, r.map(x => x.b)); r.forEach(x => ev.push({ t: x.at, k: 'remind', w: w.get(x.b)! })); if (i.ans && i.at) ev.push({ t: i.at, k: i.st, w: i.ans }); }
  const seen = v.visits && (v.prem || (await firstVisitors(v.pid)).includes(o.id)), vs = await all(sql`SELECT member_id b, at FROM visit WHERE (from_id = ${v.pid} AND to_id = ${o.id}) OR (from_id = ${o.id} AND to_id = ${v.pid} AND shared = 1 AND ${seen})`), w = await people(v.pid, vs.map(x => x.b)); vs.forEach(x => ev.push({ t: x.at, k: 'visit', w: w.get(x.b)! }));
  const ms = await one(sql`SELECT COUNT(*) n, MAX(m.created) t FROM message m JOIN chat c ON c.id = m.chat_id WHERE c.lo = ${Math.min(o.id, v.pid)} AND c.hi = ${Math.max(o.id, v.pid)} AND ${mayRead(v)}`); if (ms?.n) ev.push({ t: ms.t, k: 'msgs', w: null, n: ms.n });
  return ev.sort((a, b) => b.t - a.t);
}
