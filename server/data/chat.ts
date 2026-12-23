/* Chat. Three rooms, and every read, count, typing line and file goes through the same room rule. */
import { all, exec, one, sql, tx, type Sql } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { code, day, DAY, MIN, now, pair, rid } from '../util.ts';
import { drop, put, read as readFile } from '../files.ts';
import type { Room } from '../../lib/lists.ts';
import { addon, mine, mustBeLive, needAddon, other, pairOnly, readable, shownName, visible, type Other } from './access.ts';
import { limit } from './limits.ts';
import { listeners, readRoute, tell } from './notify.ts';
import { people, pic, type Who } from './people.ts';
import { bump, type Viewer } from './session.ts';

export interface RoomInfo { k: Room; unread: number; closed: boolean }
/** Both candidates alone: one room. It is stored as the private room, so a family that joins later cannot read it. */
const both = (v: Viewer, o: { solo: boolean }) => v.solo && o.solo;
const stored = (v: Viewer, o: { solo: boolean }, r: Room): Room[] => both(v, o) ? ['all', 'us'] : [r];
const chatId = async (a: number, b: number) => { const { lo, hi } = pair(a, b); return (await one<{ id: number }>(sql`SELECT id FROM chat WHERE lo = ${lo} AND hi = ${hi}`))?.id || 0; };
async function rooms(v: Viewer, o: Other, chat: number): Promise<RoomInfo[]> {
  const un = Object.fromEntries((await all(sql`SELECT m.room, COUNT(*) n FROM message m LEFT JOIN read_mark r ON r.chat_id = m.chat_id AND r.room = m.room AND r.member_id = ${v.mid} WHERE m.chat_id = ${chat} AND m.from_id <> ${v.pid} AND m.room IN (${readable(v)}) AND m.id > IFNULL(r.last_id, 0) AND m.created >= ${v.joined} GROUP BY m.room`)).map(x => [x.room, x.n])) as Record<string, number>;
  const r = (k: Room, closed = false): RoomInfo => ({ k, unread: un[k] || 0, closed });
  if (both(v, o)) return [{ k: 'all', unread: (un.all || 0) + (un.us || 0), closed: false }]; if (!await addon('rooms')) return [r('all')];
  if (v.self) return o.joinedSelf ? [r('all'), r('us')] : [r('all')];
  const theirs = o.solo ? 0 : (await listeners(o.id, 'elders')).length; if (theirs) return [r('all'), r('elders')];
  return await one(sql`SELECT 1 x FROM message WHERE chat_id = ${chat} AND room = 'elders' LIMIT 1`) ? [r('all'), r('elders', true)] : [r('all')]; // old messages stay readable, nobody can write
}
async function mayWrite(v: Viewer, o: Other, chat: number) { return o.connected || o.gender !== v.gender && v.prem || !!await one(sql`SELECT 1 x FROM message WHERE chat_id = ${chat} AND from_id = ${o.id} AND room IN (${readable(v)}) LIMIT 1`); }
/** Every write to a chat passes here: may this login write to this family, in this room? */
async function writer(v: Viewer, id: string, room: Room) {
  mustBeLive(v); const o = await other(v, id); pairOnly(v, o); const c = await chatId(v.pid, o.id), rs = await rooms(v, o, c), r = rs.find(x => x.k === room); if (!r) return deny('You are not in this room', 'आप इस कमरे में नहीं हैं', 'room');
  if (r.closed) deny(o.solo ? `${o.first} now uses this profile alone. Please write under Person.` : 'Please write under Person.', o.solo ? `${o.first} अब यह प्रोफ़ाइल अकेले चलाते हैं। कृपया “व्यक्ति” में लिखें।` : 'कृपया “व्यक्ति” में लिखें।', 'closed');
  if (!await mayWrite(v, o, c)) deny('Free members can reply once the other family writes. Premium members can start the chat.', 'मुफ़्त सदस्य जवाब दे सकते हैं। पहले लिखने के लिए प्रीमियम चाहिए।', 'premium');
  return { o, chat: c, to: both(v, o) ? 'us' as Room : room, shown: room };
}
export interface Msg { id: number; by: number; mine: boolean; own: boolean; kind: 'text' | 'voice' | 'meet'; text: string; secs: number | null; meet: Meet | null; t: number }
export interface Meet { id: number; type: string; day: string; time: string; who: Room; st: 'wait' | 'ok' | 'change' | 'off'; mine: boolean; by: Who; ans: Who | null; past: boolean }
const meetOf = (v: Viewer, x: Record<string, any>, w: Map<number, Who>, one1 = false): Meet => ({ id: x.id, type: x.type, day: x.day, time: x.time, who: one1 ? 'us' : x.room, st: x.status, mine: x.from_id === v.pid, by: w.get(x.by_member)!, ans: w.get(x.answer_by) || null, past: x.day < day() });

export async function thread(v: Viewer, id: string, want: Room, before = 0) {
  const o = await other(v, id), c = await chatId(v.pid, o.id), rs = await rooms(v, o, c), room = rs.some(r => r.k === want) ? want : 'all', S = stored(v, o, room), n = 50;
  const ms = c ? (await all(sql`SELECT * FROM message WHERE chat_id = ${c} AND room IN (${S}) ${before ? sql`AND id < ${before}` : sql``} ORDER BY id DESC LIMIT ${n}`)).reverse() : [];
  const mt = ms.some(m => m.meet_id) ? await all(sql`SELECT * FROM meeting WHERE id IN (${ms.map(m => m.meet_id).filter(Boolean)})`) : [], theirs = await listeners(o.id, room === 'all' ? 'all' : room), marks = o.receipts && c ? await all(sql`SELECT r.member_id m, MAX(r.last_id) l FROM read_mark r WHERE r.chat_id = ${c} AND r.room IN (${S}) AND r.member_id IN (${theirs}) GROUP BY r.member_id`) : [];
  const known = o.interest !== null || c > 0, w = await people(v.pid, [v.mid, ...(known ? theirs : []), ...ms.map(m => m.by_member), ...mt.flatMap(m => [m.by_member, m.answer_by])]); // before any contact the other family's names stay hidden
  return {
    chat: c, id: o.code, ...pick(shownName(o.row as never, v.prem, known)), solo: o.solo, joined: o.joinedSelf, connected: o.connected, can: await mayWrite(v, o, c), live: v.status === 'active', room, rooms: rs, both: both(v, o), people: theirs.map(x => w.get(x)!).filter(Boolean), who: Object.fromEntries(w), more: ms.length === n,
    seen: marks.map(x => ({ n: w.get(x.m)?.n || '', last: x.l as number })),
    msgs: ms.map((m): Msg => { const x = m.meet_id && mt.find(q => q.id === m.meet_id); return { id: m.id, by: m.by_member, mine: m.from_id === v.pid, own: m.by_member === v.mid, kind: m.kind, text: m.text, secs: m.secs, meet: x ? meetOf(v, x, w, both(v, o)) : null, t: m.created }; })
  };
}
export type Thread = Awaited<ReturnType<typeof thread>>;
async function post(v: Viewer, id: string, room: Room, m: { kind: 'text' | 'voice' | 'meet'; text: string; file?: string; secs?: number; meet?: number }, x = 'msg', data: Record<string, string> = {}, ready?: Awaited<ReturnType<typeof writer>>) {
  const w = ready || await writer(v, id, room), t = now(), { lo, hi } = pair(v.pid, w.o.id); let c = w.chat;
  if (!c) { await exec(sql`INSERT IGNORE INTO chat (lo, hi, created) VALUES (${lo}, ${hi}, ${t})`); c = await chatId(lo, hi); }
  const r = await exec(sql`INSERT INTO message (chat_id, room, from_id, by_member, kind, text, file, secs, meet_id, created) VALUES (${c}, ${w.to}, ${v.pid}, ${v.mid}, ${m.kind}, ${m.text}, ${m.file || null}, ${m.secs || null}, ${m.meet || null}, ${t})`);
  await exec(sql`DELETE FROM typing WHERE chat_id = ${c} AND member_id = ${v.mid}`); await mark(v, c, [w.to], r.id);
  await tell(w.o.id, w.to, v.mid, x, m.kind === 'text' ? { text: m.text.slice(0, 80) } : data, `chat/${code(v.pid)}/${w.shown}`, x === 'msg'); await bump(await listeners(v.pid, w.to, v.mid)); return { id: r.id, t };
}
export const say = async (v: Viewer, id: string, room: Room, text: string) => { await limit('msg:' + v.mid, 40, MIN, 'You are writing very fast. Please wait a moment.', 'आप बहुत तेज़ लिख रहे हैं। ज़रा रुकें।'); return tx(() => post(v, id, room, { kind: 'text', text })); };

/* ---------- voice notes ---------- */
export const AUDIO: Record<string, string> = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const sound = (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) ? 'webm' : b.subarray(0, 4).toString('latin1') === 'OggS' ? 'ogg' : b.subarray(4, 8).toString('latin1') === 'ftyp' ? 'm4a' : '';
export async function voice(v: Viewer, id: string, room: Room, secs: number, data: Buffer) {
  await needAddon('voice'); await limit('voice:' + v.mid, 60, DAY / 24); const w = await writer(v, id, room), ext = sound(data); if (!ext || data.length < 200) bad('This is not a voice note we can play', 'यह आवाज़ संदेश चल नहीं सकता');
  const f = `${rid()}.${ext}`; await put('voice', f, data); try { return await tx(() => post(v, id, room, { kind: 'voice', text: '', file: f, secs }, 'voice', {}, w)); } catch (e) { await drop('voice', [f]); throw e; }
}
export async function voiceFile(v: Viewer, id: number) {
  const m = await one(sql`SELECT m.file, m.room, IF(c.lo = ${v.pid}, c.hi, c.lo) o FROM message m JOIN chat c ON c.id = m.chat_id WHERE m.id = ${id} AND m.kind = 'voice' AND (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND m.room IN (${readable(v)})`); if (!m) return gone('This voice note is not available', 'यह आवाज़ संदेश उपलब्ध नहीं है');
  await other(v, m.o); return { data: await readFile('voice', m.file), mime: AUDIO[m.file.split('.').pop()!] };
}

/* ---------- typing and seen ---------- */
export async function typing(v: Viewer, id: string, room: Room) { const o = await other(v, id), c = await chatId(v.pid, o.id); if (!c || !(await rooms(v, o, c)).some(r => r.k === room && !r.closed)) return; const R = both(v, o) ? 'us' : room, u = now() + 5000; await exec(sql`INSERT INTO typing (chat_id, member_id, room, \`until\`) VALUES (${c}, ${v.mid}, ${R}, ${u}) ON DUPLICATE KEY UPDATE room = ${R}, \`until\` = ${u}`); }
/** Who is typing in the open room? One lookup by primary key, asked by the small poll. */
export async function typers(v: Viewer, chat: number, room: Room, two: boolean) { const r = await all<{ m: number }>(sql`SELECT t.member_id m FROM typing t JOIN chat c ON c.id = t.chat_id WHERE t.chat_id = ${chat} AND (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND t.member_id <> ${v.mid} AND t.\`until\` > ${now()} AND t.room IN (${readable(v).filter(x => two || x === room)}) LIMIT 3`); return r.length ? [...(await people(v.pid, r.map(x => x.m))).values()] : []; }
const mark = (v: Viewer, c: number, rs: Room[], last: number) => Promise.all(rs.map(r => exec(sql`INSERT INTO read_mark (chat_id, room, member_id, last_id, at) VALUES (${c}, ${r}, ${v.mid}, ${last}, ${now()}) ON DUPLICATE KEY UPDATE at = IF(last_id < ${last}, ${now()}, at), last_id = GREATEST(last_id, ${last})`)));
export async function read(v: Viewer, id: string, room: Room) {
  const o = await other(v, id), c = await chatId(v.pid, o.id); if (!c || !(await rooms(v, o, c)).some(r => r.k === room)) return; const S = stored(v, o, room);
  const x = (await one(sql`SELECT MAX(m.id) l, IFNULL((SELECT MIN(r.last_id) FROM read_mark r WHERE r.chat_id = ${c} AND r.member_id = ${v.mid} AND r.room IN (${S})), 0) was FROM message m WHERE m.chat_id = ${c} AND m.room IN (${S})`))!;
  await readRoute(v.mid, `chat/${o.code}/${room}`); if (!x.l || x.l <= x.was) return; await mark(v, c, S, x.l); await bump([v.mid, ...await listeners(o.id, room === 'all' ? 'all' : room)]);
}

/* ---------- the chat list ---------- */
const roomSql = async (v: Viewer): Promise<Sql> => { const on = await addon('rooms'); return v.self ? sql`(m.room = 'all' OR (m.room = 'us' AND ${on || v.solo}))` : sql`(m.room = 'all' OR (m.room = 'elders' AND ${on}))`; };
export interface ChatRow { id: string; name: string; first: string; solo: boolean; pic: string | null; last: { by: Who; kind: string; text: string; t: number } | null; t: number; unread: number }
export async function chats(v: Viewer, n = 200): Promise<ChatRow[]> {
  const m = await mine(v), R = await roomSql(v), blurOn = await addon('blur');
  const r = await all(sql`SELECT c.id chat, c.created, p.id, p.first, p.last sur, p.set_name, p.solo, p.set_photo_priv priv, z.status ist, (SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status = 'ok' ORDER BY f.is_main DESC, f.created LIMIT 1) pic,
      (SELECT MAX(m.id) FROM message m WHERE m.chat_id = c.id AND ${R}) lastid FROM chat c JOIN profile p ON p.id = IF(c.lo = ${v.pid}, c.hi, c.lo) LEFT JOIN interest z ON z.lo = c.lo AND z.hi = c.hi
    WHERE (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND ${visible(v, m)} HAVING lastid IS NOT NULL OR ist = 'accepted' ORDER BY IFNULL((SELECT created FROM message WHERE id = lastid), c.created) DESC LIMIT ${n}`);
  if (!r.length) return []; const ls = await all(sql`SELECT id, by_member b, kind, text, created t FROM message WHERE id IN (${r.map(x => x.lastid).filter(Boolean)})`), w = await people(v.pid, ls.map(x => x.b)), un = new Map((await unreadRows(v, R)).map(x => [x.c, x.n]));
  return r.map(x => { const l = ls.find(q => q.id === x.lastid); return { id: code(x.id), ...pick(shownName({ id: x.id, first: x.first, last: x.sur, set_name: x.set_name }, v.prem, !!x.ist || !!l)), solo: !!x.solo, pic: pic(x.pic, 'face', blurOn && !!x.priv && x.ist !== 'accepted'), last: l ? { by: w.get(l.b)!, kind: l.kind, text: l.text.slice(0, 120), t: l.t } : null, t: l?.t || x.created, unread: un.get(x.chat) || 0 }; });
}
const pick = (n: { name: string; first: string }) => ({ name: n.name, first: n.first });
const unreadRows = (v: Viewer, R: Sql) => all<{ c: number; n: number }>(sql`SELECT m.chat_id c, COUNT(*) n FROM chat h JOIN message m ON m.chat_id = h.id LEFT JOIN read_mark r ON r.chat_id = m.chat_id AND r.room = m.room AND r.member_id = ${v.mid} WHERE (h.lo = ${v.pid} OR h.hi = ${v.pid}) AND m.from_id <> ${v.pid} AND ${R} AND m.id > IFNULL(r.last_id, 0) AND m.created >= ${v.joined} GROUP BY m.chat_id`);
export async function unread(v: Viewer) { const m = await mine(v), l = await unreadRows(v, await roomSql(v)); if (!l.length) return 0; const ok = new Set((await all<{ c: number }>(sql`SELECT c.id c FROM chat c JOIN profile p ON p.id = IF(c.lo = ${v.pid}, c.hi, c.lo) WHERE c.id IN (${l.map(x => x.c)}) AND ${visible(v, m)}`)).map(x => x.c)); return l.filter(x => ok.has(x.c)).reduce((s, x) => s + x.n, 0); }

/* ---------- meetings ---------- */
const when = (d: string, t: string) => `${new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${+t.slice(0, 2) % 12 || 12}:${t.slice(3)} ${+t.slice(0, 2) < 12 ? 'am' : 'pm'}`;
export async function propose(v: Viewer, id: string, d: { type: string; day: string; time: string; who: Room }) {
  await needAddon('meet'); if (d.day < day() || Date.parse(d.day) > now() + 366 * DAY) bad('Please choose a day from today up to one year', 'कृपया आज से एक साल के अंदर का दिन चुनें'); await limit('meet:' + v.mid, 20, DAY);
  return tx(async () => { const w = await writer(v, id, d.who); const c = w.chat || (await (async () => { const { lo, hi } = pair(v.pid, w.o.id); await exec(sql`INSERT IGNORE INTO chat (lo, hi, created) VALUES (${lo}, ${hi}, ${now()})`); return chatId(lo, hi); })()); w.chat = c; const m = await exec(sql`INSERT INTO meeting (chat_id, room, from_id, to_id, by_member, type, day, time, created) VALUES (${c}, ${w.to}, ${v.pid}, ${w.o.id}, ${v.mid}, ${d.type}, ${d.day}, ${d.time}, ${now()})`); return post(v, id, d.who, { kind: 'meet', text: '', meet: m.id }, 'meet', { type: d.type, when: when(d.day, d.time) }, w); });
}
/** Confirm and "another time" belong to the family that was asked, cancel to both. Only people who can read that room may answer. */
export const meetAnswer = (v: Viewer, id: number, st: 'ok' | 'change' | 'off') => tx(async () => {
  await needAddon('meet'); const m = await one(sql`SELECT * FROM meeting WHERE id = ${id} AND (from_id = ${v.pid} OR to_id = ${v.pid}) AND room IN (${readable(v)}) FOR UPDATE`); if (!m) return gone('This meeting was not found', 'यह मुलाक़ात नहीं मिली'); const o = await other(v, m.from_id === v.pid ? m.to_id : m.from_id);
  if (st === 'off' ? !['wait', 'ok'].includes(m.status) : m.status !== 'wait') bad('This was already answered', 'इसका जवाब दिया जा चुका है'); if (st !== 'off' && m.from_id === v.pid) deny('The other family must answer this', 'इसका जवाब सामने वाले परिवार को देना है');
  await exec(sql`UPDATE meeting SET status = ${st}, answer_by = ${v.mid} WHERE id = ${id}`); await tell(o.id, m.room, v.mid, { ok: 'meet_ok', change: 'meet_change', off: 'meet_off' }[st], { type: m.type }, 'meets'); await bump([v.mid, ...await listeners(v.pid, m.room, v.mid)]);
});
export async function meets(v: Viewer, n = 60, open = false) {
  if (!await addon('meet')) return []; const m = await mine(v), r = await all(sql`SELECT x.*, p.id pid, p.first, p.solo, (SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status = 'ok' ORDER BY f.is_main DESC, f.created LIMIT 1) pic, p.set_photo_priv priv FROM meeting x JOIN profile p ON p.id = IF(x.from_id = ${v.pid}, x.to_id, x.from_id) WHERE (x.from_id = ${v.pid} OR x.to_id = ${v.pid}) AND x.room IN (${readable(v)}) AND ${visible(v, m)} ${open ? sql`AND x.day >= ${day()} AND (x.status = 'ok' OR (x.status = 'wait' AND x.to_id = ${v.pid}))` : sql``} ORDER BY x.day < ${day()}, IF(x.day < ${day()}, 0, 1) * DATEDIFF(x.day, ${day()}), x.day DESC, x.time LIMIT ${n}`), w = await people(v.pid, r.flatMap(x => [x.by_member, x.answer_by]));
  if (!open) await readRoute(v.mid, 'meets'); return r.map(x => ({ ...meetOf(v, x, w, v.solo && !!x.solo), with: { id: code(x.pid), first: x.first as string, solo: !!x.solo, pic: pic(x.pic, 'face', !!x.priv) } }));
}
