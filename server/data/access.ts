/* THE PERMISSION LAYER. MariaDB has no row level security, so every rule about who may see or do what lives here,
   and every other file in server/data asks this one. */
import { and, exec, one, sql, type Sql } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { code, day, idOf, now, pair } from '../util.ts';
import { config } from './config.ts';
import type { Viewer } from './session.ts';
import type { Room } from '../../lib/lists.ts';

/* ---------- partner criteria, as SQL that can be used in both directions ---------- */
export interface Crit { a1: number; a2: number; h1: number; h2: number; marital: string; gotra: number; strict: number; ex: string; diet: string; religion: string; community: string; nri: number; inc: number }
type F<T> = { [K in keyof T]: Sql };
interface Who { dob: string; height: number; marital: string; gotra: string; diet: string; religion: string; community: string; country: string; income: number; last: string }
const V = <T extends object>(o: T, k: (keyof T)[]) => Object.fromEntries(k.map(x => [x, sql`${o[x]}`])) as F<T>;
const CK: (keyof Crit)[] = ['a1', 'a2', 'h1', 'h2', 'marital', 'gotra', 'strict', 'ex', 'diet', 'religion', 'community', 'nri', 'inc'], WK: (keyof Who)[] = ['dob', 'height', 'marital', 'gotra', 'diet', 'religion', 'community', 'country', 'income', 'last'];
export const ageSql = (dob: Sql) => sql`TIMESTAMPDIFF(YEAR, ${dob}, ${day()})`;
/** How many of the conditions in c does the person w not meet? */
function missSql(c: F<Crit>, w: F<Who>, gotraOf: Sql): Sql {
  return sql`((${ageSql(w.dob)} NOT BETWEEN ${c.a1} AND ${c.a2}) + (${w.height} NOT BETWEEN ${c.h1} AND ${c.h2}) + (${c.marital} <> '' AND FIND_IN_SET(${w.marital}, ${c.marital}) = 0) + (${c.gotra} = 1 AND ${gotraOf} <> '' AND ${w.gotra} = ${gotraOf}) + (${c.diet} <> 'Any' AND ${w.diet} <> ${c.diet}) + (${c.religion} <> 'Any' AND ${w.religion} <> ${c.religion}) + (${c.community} <> '' AND ${w.community} <> ${c.community}) + (${c.nri} = 0 AND ${w.country} <> 'India') + (${w.income} < ${c.inc}))`;
}
const okSql = (c: F<Crit>, w: F<Who>, g: Sql) => sql`(FIND_IN_SET(${w.last}, ${c.ex}) = 0 AND ${missSql(c, w, g)} <= IF(${c.strict} = 1, 0, 1))`;
const P: F<Who> = { dob: sql`p.dob`, height: sql`p.height`, marital: sql`p.marital`, gotra: sql`p.gotra`, diet: sql`p.diet`, religion: sql`p.religion`, community: sql`p.community`, country: sql`p.country`, income: sql`p.income`, last: sql`p.last` };
const C: F<Crit> = { a1: sql`c.a1`, a2: sql`c.a2`, h1: sql`c.h1`, h2: sql`c.h2`, marital: sql`c.marital`, gotra: sql`c.gotra`, strict: sql`c.strict`, ex: sql`c.ex`, diet: sql`c.diet`, religion: sql`c.religion`, community: sql`c.community`, nri: sql`c.nri`, inc: sql`c.inc` };
export interface Me { crit: Crit; who: Who & { np: number | null; gender: string } }
export async function mine(v: Viewer): Promise<Me> {
  const r = await one(sql`SELECT c.*, p.dob, p.height, p.marital pm, p.gotra pg, p.diet pd, p.religion prel, p.community pcom, p.country, p.income, p.last, p.np, p.gender FROM profile p JOIN criteria c ON c.profile_id = p.id WHERE p.id = ${v.pid}`);
  if (!r) return gone(); return { crit: r as unknown as Crit, who: { dob: r.dob, height: r.height, marital: r.pm, gotra: r.pg, diet: r.pd, religion: r.prel, community: r.pcom, country: r.country, income: r.income, last: r.last, np: r.np, gender: r.gender } };
}
/** p meets my criteria. */
export const fitsMe = (m: Me) => okSql(V(m.crit, CK), P, sql`${m.who.gotra}`);
export const missMe = (m: Me) => missSql(V(m.crit, CK), P, sql`${m.who.gotra}`);
/** I meet the criteria of p. */
export const iFit = (m: Me) => sql`EXISTS (SELECT 1 FROM criteria c WHERE c.profile_id = p.id AND ${okSql(C, V<Who>(m.who, WK), sql`p.gotra`)})`;
export const gunaSql = (m: Me) => m.who.np === null ? sql`NULL` : m.who.gender === 'F' ? sql`(SELECT total FROM guna WHERE b = ${m.who.np} AND g = p.np)` : sql`(SELECT total FROM guna WHERE b = p.np AND g = ${m.who.np})`;

/* ---------- who can see which profile ---------- */
const noBlock = (me: number) => sql`NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = ${me} AND b.other_id = p.id) OR (b.profile_id = p.id AND b.other_id = ${me})))`;
const talked = (me: number) => sql`(EXISTS (SELECT 1 FROM interest i WHERE i.lo = LEAST(p.id, ${me}) AND i.hi = GREATEST(p.id, ${me})) OR EXISTS (SELECT 1 FROM chat h WHERE h.lo = LEAST(p.id, ${me}) AND h.hi = GREATEST(p.id, ${me})))`;
/** Put this in every query on "profile p" that is about other people. Blocked, suspended, unapproved and restricted profiles drop out here. */
export const visible = (v: Viewer, m: Me) => sql`(p.id <> ${v.pid} AND p.status = 'active' AND ${noBlock(v.pid)} AND (p.set_vis = 'all' OR ${talked(v.pid)} OR ${iFit(m)}))`;
/** Before our team has approved a family, it sees only PEEK profiles in full. Of all others the server sends a blurred photo and a few numbers, nothing more (see cards in view.ts).
    Families that already talked with each other stay open. For an approved family this is always 0. */
export const PEEK = 3;
export const shutSql = (v: Viewer) => v.status === 'active' ? sql`0` : sql`(p.id NOT IN (${v.peek.length ? v.peek : [0]}) AND NOT ${talked(v.pid)})`;
export interface Other { id: number; code: string; first: string; last: string; gender: string; solo: boolean; connected: boolean; interest: number | null; joinedSelf: boolean; receipts: boolean; shut: boolean; row: Record<string, any> }
/** Loads one other profile, or answers "not available". It never says why. `shut` = also a profile that is still closed for a family waiting for approval. */
export async function other(v: Viewer, id: number | string, shut = false): Promise<Other> {
  const n = typeof id === 'number' ? id : idOf(id); if (!n || n === v.pid) return gone();
  const { lo, hi } = pair(n, v.pid);
  const r = await one(sql`SELECT p.*, (SELECT status FROM interest WHERE lo = ${lo} AND hi = ${hi}) ist, EXISTS (SELECT 1 FROM member WHERE profile_id = p.id AND rel = 'self' AND status = 'active') js, ${shutSql(v)} shut FROM profile p WHERE p.id = ${n} AND ${visible(v, await mine(v))}`);
  if (!r) return gone(); if (r.shut && !shut) deny('This profile opens as soon as our team has approved yours.', 'हमारी टीम आपका प्रोफ़ाइल मंज़ूर करते ही यह प्रोफ़ाइल खुल जाएगा।', 'locked');
  return { id: n, code: code(n), first: r.first, last: r.last, gender: r.gender, solo: !!r.solo, connected: r.ist === 'accepted', interest: r.ist ? 1 : null, joinedSelf: !!r.js, receipts: !!r.set_receipts, shut: !!r.shut, row: r };
}
/** Before a family can write to, or call, anyone, our team must have approved its own profile. */
export function mustBeLive(v: Viewer) { if (v.status !== 'active') deny('Our team is still checking your profile. You can do this as soon as it is live.', 'हमारी टीम आपका प्रोफ़ाइल जाँच रही है। मंज़ूरी मिलते ही यह कर सकेंगे।', 'in_review'); }
export function onlyCandidate(v: Viewer) { if (!v.self) deny(`Only ${v.kid} can change this`, `इसे सिर्फ़ ${v.kid} बदल सकते हैं`, 'candidate_only'); }
export function familyMay(v: Viewer, k: 'send' | 'answer' | 'contact') {
  const W = { send: ['sending interests', 'रिश्ता भेजना'], answer: ['answering interests', 'जवाब देना'], contact: ['contact numbers', 'नंबर देखना'] }[k];
  if (!v.can[k]) deny(`${v.kid} has switched off ${W[0]} for the family`, `${v.kid} ने परिवार के लिए यह बंद रखा है: ${W[1]}`, 'switched_off');
}
/** Is there a candidate who can give the final yes? If the candidate has not joined, the parents' yes counts. */
export async function candidateJoined(pid: number) { return !!await one(sql`SELECT 1 x FROM member WHERE profile_id = ${pid} AND rel = 'self' AND status = 'active'`); }

/* ---------- the two chats: with the person, with the family ---------- */
/** Where a message is kept. us = the two candidates. elders = the two families, without the candidates.
    lo and hi = the candidate of the profile with the lower (higher) number, with the family of the other profile. Nobody else can read it, also not the candidate whose family is written to. */
export type Place = 'us' | 'elders' | 'lo' | 'hi';
type Side = { self: boolean; pid: number };
export const placeOf = (v: Side, other: number, to: Room): Place => v.self ? to === 'person' ? 'us' : v.pid < other ? 'lo' : 'hi' : to === 'family' ? 'elders' : v.pid < other ? 'hi' : 'lo';
/** The same as SQL, for a query that has the chat as c. */
export const placeSql = (v: Side, to: Room): Sql => v.self ? to === 'person' ? sql`'us'` : sql`IF(c.lo = ${v.pid}, 'lo', 'hi')` : to === 'family' ? sql`'elders'` : sql`IF(c.lo = ${v.pid}, 'hi', 'lo')`;
/** How this login calls that place. */
export const roomOf = (v: { self: boolean }, p: Place): Room => (v.self ? p === 'us' : p !== 'elders') ? 'person' : 'family';
/** Who of profile `pid` reads this place: only the candidate, or everyone else in the family? */
export const readersOf = (p: Place, pid: number, other: number): 'self' | 'elders' => p === 'us' ? 'self' : p === 'elders' ? 'elders' : (p === 'lo') === (pid < other) ? 'self' : 'elders';
/** May this login read a row with this room? For every query on messages and meetings m of a chat c. */
export const mayRead = (v: Side, room = sql`m.room`): Sql => sql`${room} IN (${placeSql(v, 'person')}, ${placeSql(v, 'family')})`;
export async function addon(k: string) { return !!(await config()).addons[k]; }
export async function needAddon(k: string) { if (!await addon(k)) deny('This is switched off at the moment', 'यह सुविधा अभी बंद है', 'off'); }

/* ---------- names ---------- */
/** The full name, or a shorter one when that family keeps its name private. */
export function shownName(p: { id: number; first: string; last: string; set_name: string }, prem: boolean, known: boolean) {
  if (known || p.set_name === 'all' || (p.set_name === 'premium' && prem)) return { first: p.first, last: p.last, name: `${p.first} ${p.last}`.trim() };
  if (p.set_name === 'nobody') return { first: code(p.id), last: '', name: code(p.id) };
  const l = p.last ? p.last[0] + '.' : ''; return { first: p.first, last: l, name: `${p.first} ${l}`.trim() };
}
export async function log(staff: number, text: string) { await exec(sql`INSERT INTO staff_log (staff_id, text, created) VALUES (${staff}, ${text.slice(0, 400)}, ${now()})`); }
export { and };
/** Chats, contact numbers and interests are only for a bride's and a groom's family. Two brides (or two grooms) may only look. */
export const pairOnly = (v: Viewer, o: Other) => o.gender === v.gender && !o.connected ? bad(`This profile is also looking for a ${v.gender === 'F' ? 'groom' : 'bride'}`, `यह प्रोफ़ाइल भी ${v.gender === 'F' ? 'वर' : 'वधू'} ढूँढ रहा है`, 'pair') : undefined;
