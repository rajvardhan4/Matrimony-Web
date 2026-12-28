/* Chat. A login has two separate chats with another profile: with the person, and with the family. There is no group chat.
   Every read, count, typing line, meeting and file goes through the same place rule in access.ts. */
import { all, exec, one, sql, tx } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { code, day, DAY, MIN, now, pair, rid } from '../util.ts';
import { chatFiles, drop, put, read as readFile } from '../files.ts';
import { chatPic } from '../images.ts';
import type { Room } from '../../lib/lists.ts';
import { addon, mayRead, mine, mustBeLive, needAddon, other, pairOnly, placeOf, placeSql, readersOf, roomOf, shownName, visible, type Other, type Place } from './access.ts';
import { limit } from './limits.ts';
import { listeners, readRoute, tell } from './notify.ts';
import { people, pic, type Who } from './people.ts';
import { bump, type Viewer } from './session.ts';

export interface RoomInfo { k: Room; unread: number; closed: boolean }
const chatId = async (a: number, b: number) => { const { lo, hi } = pair(a, b); return (await one<{ id: number }>(sql`SELECT id FROM chat WHERE lo = ${lo} AND hi = ${hi}`))?.id || 0; };
const newChat = async (a: number, b: number) => { const { lo, hi } = pair(a, b); await exec(sql`INSERT IGNORE INTO chat (lo, hi, created) VALUES (${lo}, ${hi}, ${now()})`); return chatId(lo, hi); };
/** What somebody wrote before the first login of my family existed is new for them. What the others at home already read is not. */
const fresh = (v: Viewer) => sql`m.from_id <> ${v.pid} AND m.id > IFNULL(r.last_id, 0) AND (m.created >= ${v.joined} OR NOT EXISTS (SELECT 1 FROM read_mark q JOIN member w ON w.id = q.member_id WHERE q.chat_id = m.chat_id AND q.room = m.room AND w.profile_id = ${v.pid}))`;
const unreadRows = (v: Viewer, chat = 0) => all<{ chat: number; room: Place; n: number }>(sql`SELECT m.chat_id chat, m.room, COUNT(*) n FROM chat c JOIN message m ON m.chat_id = c.id LEFT JOIN read_mark r ON r.chat_id = m.chat_id AND r.room = m.room AND r.member_id = ${v.mid} WHERE (c.lo = ${v.pid} OR c.hi = ${v.pid}) ${chat ? sql`AND c.id = ${chat}` : sql``} AND ${mayRead(v)} AND ${fresh(v)} GROUP BY m.chat_id, m.room`);
/** The chats this login has with that profile. The first one opens when none was asked for. In a closed one the old messages stay readable, but nobody can write. */
async function rooms(v: Viewer, o: Other, chat: number): Promise<RoomInfo[]> {
  const un = chat ? await unreadRows(v, chat) : [], l: RoomInfo[] = [], add = (k: Room, closed = false) => l.push({ k, unread: un.find(x => x.room === placeOf(v, o.id, k))?.n || 0, closed });
  const had = async (k: Room) => !!chat && !!await one(sql`SELECT 1 x FROM message WHERE chat_id = ${chat} AND room = ${placeOf(v, o.id, k)} LIMIT 1`);
  if (o.joinedSelf) add('person'); else if (await had('person')) add('person', true);
  if (!o.solo) add('family'); else if (await had('family')) add('family', true);
  if (!l.length) add('person', true); return l;
}
/** After an accepted interest everybody can write. Before that Premium starts a chat, and whoever was written to can answer in the same chat. */
const mayWrite = async (v: Viewer, o: Other, chat: number, p: Place) => o.connected || o.gender !== v.gender && v.prem || !!await one(sql`SELECT 1 x FROM message WHERE chat_id = ${chat} AND from_id = ${o.id} AND room = ${p} LIMIT 1`);
/** Every write to a chat passes here: may this login write to this person, or to this family? */
async function writer(v: Viewer, id: string, to: Room) {
  mustBeLive(v); const o = await other(v, id); pairOnly(v, o); const c = await chatId(v.pid, o.id), r = (await rooms(v, o, c)).find(x => x.k === to), place = placeOf(v, o.id, to);
  if (!r || r.closed) return to === 'family' ? deny(`${o.first} uses this profile alone. Please write to ${o.first}.`, `${o.first} यह प्रोफ़ाइल अकेले चलाते हैं। कृपया ${o.first} को लिखें।`, 'closed') : deny(`${o.first} has no login yet. Please write to the family.`, `${o.first} का लॉगिन अभी नहीं है। कृपया परिवार को लिखें।`, 'closed');
  if (!await mayWrite(v, o, c, place)) deny('Free members can reply once the other side writes. Premium members can start the chat.', 'मुफ़्त सदस्य जवाब दे सकते हैं। पहले लिखने के लिए प्रीमियम चाहिए।', 'premium');
  return { o, chat: c, place };
}
export interface Msg { id: number; by: number; mine: boolean; own: boolean; kind: 'text' | 'voice' | 'meet' | 'file'; text: string; secs: number | null; meet: Meet | null; file: { name: string; size: number; pic: boolean } | null; t: number }
export interface Meet { id: number; type: string; day: string; time: string; who: Room; st: 'wait' | 'ok' | 'change' | 'off'; mine: boolean; by: Who; ans: Who | null; past: boolean }
const meetOf = (v: Viewer, x: Record<string, any>, w: Map<number, Who>): Meet => ({ id: x.id, type: x.type, day: x.day, time: x.time, who: roomOf(v, x.room), st: x.status, mine: x.from_id === v.pid, by: w.get(x.by_member)!, ans: w.get(x.answer_by) || null, past: x.day < day() });

export async function thread(v: Viewer, id: string, want: Room | '', before = 0) {
  const o = await other(v, id), c = await chatId(v.pid, o.id), rs = await rooms(v, o, c), room = (rs.find(r => r.k === want) || rs[0]).k, P = placeOf(v, o.id, room), n = 50;
  const ms = c ? (await all(sql`SELECT * FROM message WHERE chat_id = ${c} AND room = ${P} ${before ? sql`AND id < ${before}` : sql``} ORDER BY id DESC LIMIT ${n}`)).reverse() : [];
  const mt = ms.some(m => m.meet_id) ? await all(sql`SELECT * FROM meeting WHERE id IN (${ms.map(m => m.meet_id).filter(Boolean)})`) : [], theirs = await listeners(o.id, readersOf(P, o.id, v.pid)), marks = o.receipts && c && theirs.length ? await all(sql`SELECT member_id m, last_id l FROM read_mark WHERE chat_id = ${c} AND room = ${P} AND member_id IN (${theirs})`) : [];
  const known = o.interest !== null || ms.length > 0 || !!before && !!c && !!await one(sql`SELECT 1 x FROM message WHERE chat_id = ${c} AND room = ${P} LIMIT 1`), w = await people(v.pid, [v.mid, ...(known ? theirs : []), ...ms.map(m => m.by_member), ...mt.flatMap(m => [m.by_member, m.answer_by])]); // before any contact in this chat the other names stay hidden. That somebody wrote to the family is not told to the person.
  return {
    chat: c, id: o.code, ...pick(shownName(o.row as never, v.prem, known)), solo: o.solo, joined: o.joinedSelf, connected: o.connected, can: await mayWrite(v, o, c, P), live: v.status === 'active', room, rooms: rs, nobody: !theirs.length, people: theirs.map(x => w.get(x)!).filter(Boolean), who: Object.fromEntries(w), more: ms.length === n,
    seen: marks.map(x => ({ n: w.get(x.m)?.n || '', last: x.l as number })),
    msgs: ms.map((m): Msg => { const x = m.meet_id && mt.find(q => q.id === m.meet_id); return { id: m.id, by: m.by_member, mine: m.from_id === v.pid, own: m.by_member === v.mid, kind: m.kind, text: m.text, secs: m.secs, meet: x ? meetOf(v, x, w) : null, file: m.kind === 'file' ? { name: m.name, size: m.size, pic: m.file.endsWith('.jpg') } : null, t: m.created }; })
  };
}
export type Thread = Awaited<ReturnType<typeof thread>>;
async function post(v: Viewer, id: string, to: Room, m: { kind: Msg['kind']; text?: string; file?: string; secs?: number; meet?: number; name?: string; size?: number }, x = 'msg', data: Record<string, string> = {}, ready?: Awaited<ReturnType<typeof writer>>) {
  const w = ready || await writer(v, id, to), t = now(), c = w.chat || await newChat(v.pid, w.o.id);
  const r = await exec(sql`INSERT INTO message (chat_id, room, from_id, by_member, kind, text, file, secs, meet_id, name, size, created) VALUES (${c}, ${w.place}, ${v.pid}, ${v.mid}, ${m.kind}, ${m.text || ''}, ${m.file || null}, ${m.secs || null}, ${m.meet || null}, ${m.name || ''}, ${m.size || 0}, ${t})`);
  await exec(sql`DELETE FROM typing WHERE chat_id = ${c} AND member_id = ${v.mid}`); await mark(v, c, w.place, r.id);
  await tell(w.o.id, readersOf(w.place, w.o.id, v.pid), v.mid, x, m.text ? { text: m.text.slice(0, 80) } : data, `chat/${code(v.pid)}/${v.self ? 'person' : 'family'}`, x === 'msg'); await bump(await listeners(v.pid, readersOf(w.place, v.pid, w.o.id), v.mid)); return { id: r.id, t };
}
export const say = async (v: Viewer, id: string, to: Room, text: string) => { await limit('msg:' + v.mid, 40, MIN, 'You are writing very fast. Please wait a moment.', 'आप बहुत तेज़ लिख रहे हैं। ज़रा रुकें।'); return tx(() => post(v, id, to, { kind: 'text', text })); };

/** The row behind a voice note or a file, only for a login that may read that chat. */
async function sent(v: Viewer, id: number, kind: 'voice' | 'file') {
  const m = await one(sql`SELECT m.file, m.name, IF(c.lo = ${v.pid}, c.hi, c.lo) o FROM message m JOIN chat c ON c.id = m.chat_id WHERE m.id = ${id} AND m.kind = ${kind} AND (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND ${mayRead(v)}`);
  if (!m) return kind === 'voice' ? gone('This voice note is not available', 'यह आवाज़ संदेश उपलब्ध नहीं है') : gone('This file is not available', 'यह फ़ाइल उपलब्ध नहीं है'); await other(v, m.o); return m as { file: string; name: string };
}
/* ---------- voice notes ---------- */
export const AUDIO: Record<string, string> = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const sound = (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) ? 'webm' : b.subarray(0, 4).toString('latin1') === 'OggS' ? 'ogg' : b.subarray(4, 8).toString('latin1') === 'ftyp' ? 'm4a' : '';
export async function voice(v: Viewer, id: string, to: Room, secs: number, data: Buffer) {
  await needAddon('voice'); await limit('voice:' + v.mid, 60, DAY / 24); const w = await writer(v, id, to), ext = sound(data); if (!ext || data.length < 200) bad('This is not a voice note we can play', 'यह आवाज़ संदेश चल नहीं सकता');
  const f = `${rid()}.${ext}`; await put('voice', f, data); try { return await tx(() => post(v, id, to, { kind: 'voice', file: f, secs }, 'voice', {}, w)); } catch (e) { await drop('voice', [f]); throw e; }
}
export async function voiceFile(v: Viewer, id: number) { const m = await sent(v, id, 'voice'); return { data: await readFile('voice', m.file), mime: AUDIO[m.file.split('.').pop()!] }; }

/* ---------- photos and PDF files ---------- */
/** A photo is made new here (smaller, without the place where it was taken). A PDF is kept as it is and is only ever handed out as a download. */
export async function attach(v: Viewer, id: string, to: Room, name: string, data: Buffer) {
  await limit('cfile:' + v.mid, 60, DAY, 'That is enough files for today. Please try again tomorrow.', 'आज के लिए इतनी फ़ाइलें काफ़ी हैं। कल फिर कोशिश करें।'); const w = await writer(v, id, to), pdf = data.subarray(0, 5).toString('latin1') === '%PDF-', p = pdf ? null : await chatPic(data), k = rid(), file = k + (p ? '.jpg' : '.pdf');
  const title = pdf ? (name.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{M}\p{N}._() -]/gu, '').trim().slice(0, 120) || 'file') + '.pdf' : '';
  try { if (p) { await put('chat', file, p.full); await put('chat', k + '.small.jpg', p.small); } else await put('chat', file, data); return await tx(() => post(v, id, to, { kind: 'file', file, name: title, size: (p?.full || data).length }, 'file', p ? { pic: '1' } : {}, w)); } catch (e) { await drop('chat', chatFiles(file)); throw e; }
}
export async function chatFile(v: Viewer, id: number, small: boolean) { const m = await sent(v, id, 'file'), l = chatFiles(m.file), pdf = l.length < 2; return { data: await readFile('chat', small && !pdf ? l[1] : l[0]), mime: pdf ? 'application/pdf' : 'image/jpeg', name: pdf ? m.name : `photo-${id}.jpg`, pdf }; }

/* ---------- typing and seen ---------- */
export async function typing(v: Viewer, id: string, to: Room) { const o = await other(v, id), c = await chatId(v.pid, o.id); if (!c || !(await rooms(v, o, c)).some(r => r.k === to && !r.closed)) return; const P = placeOf(v, o.id, to), u = now() + 5000; await exec(sql`INSERT INTO typing (chat_id, member_id, room, \`until\`) VALUES (${c}, ${v.mid}, ${P}, ${u}) ON DUPLICATE KEY UPDATE room = ${P}, \`until\` = ${u}`); }
/** Who is typing in the open chat? One lookup by primary key, asked by the small poll. */
export async function typers(v: Viewer, chat: number, room: Room) { const r = await all<{ m: number }>(sql`SELECT t.member_id m FROM typing t JOIN chat c ON c.id = t.chat_id WHERE t.chat_id = ${chat} AND (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND t.member_id <> ${v.mid} AND t.\`until\` > ${now()} AND t.room = ${placeSql(v, room)} LIMIT 3`); return r.length ? [...(await people(v.pid, r.map(x => x.m))).values()] : []; }
const mark = (v: Viewer, c: number, p: Place, last: number) => exec(sql`INSERT INTO read_mark (chat_id, room, member_id, last_id, at) VALUES (${c}, ${p}, ${v.mid}, ${last}, ${now()}) ON DUPLICATE KEY UPDATE at = IF(last_id < ${last}, ${now()}, at), last_id = GREATEST(last_id, ${last})`);
export async function read(v: Viewer, id: string, room: Room) {
  const o = await other(v, id), c = await chatId(v.pid, o.id); if (!c || !(await rooms(v, o, c)).some(r => r.k === room)) return; const P = placeOf(v, o.id, room);
  const x = (await one(sql`SELECT MAX(m.id) l, IFNULL((SELECT r.last_id FROM read_mark r WHERE r.chat_id = ${c} AND r.member_id = ${v.mid} AND r.room = ${P}), 0) was FROM message m WHERE m.chat_id = ${c} AND m.room = ${P}`))!;
  await readRoute(v.mid, `chat/${o.code}/${room}`); if (!x.l || x.l <= x.was) return; await mark(v, c, P, x.l); await bump([v.mid, ...await listeners(o.id, readersOf(P, o.id, v.pid))]);
}

/* ---------- the chat list: one line for the person, one for the family ---------- */
export interface ChatRow { id: string; room: Room; name: string; first: string; solo: boolean; nobody: boolean; pic: string | null; last: { by: Who; kind: Msg['kind']; pic: boolean; text: string; t: number } | null; t: number; unread: number }
export async function chats(v: Viewer, n = 200): Promise<ChatRow[]> {
  const m = await mine(v), blurOn = await addon('blur'), last = (r: Room) => sql`(SELECT MAX(m.id) FROM message m WHERE m.chat_id = c.id AND m.room = ${placeSql(v, r)})`, login = (self: boolean) => sql`EXISTS (SELECT 1 FROM member w WHERE w.profile_id = p.id AND w.status = 'active' AND (w.rel = 'self') = ${self})`;
  const r = await all(sql`SELECT c.id chat, IFNULL(z.answered, c.created) since, p.id, p.first, p.last sur, p.set_name, p.solo, p.set_photo_priv priv, z.status ist, (SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status = 'ok' ORDER BY f.is_main DESC, f.created LIMIT 1) pic, ${login(true)} js, ${login(false)} fam,
      ${last('person')} lp, ${last('family')} lf FROM chat c JOIN profile p ON p.id = IF(c.lo = ${v.pid}, c.hi, c.lo) LEFT JOIN interest z ON z.lo = c.lo AND z.hi = c.hi
    WHERE (c.lo = ${v.pid} OR c.hi = ${v.pid}) AND ${visible(v, m)} HAVING lp IS NOT NULL OR lf IS NOT NULL OR ist = 'accepted' ORDER BY GREATEST(IFNULL(lp, 0), IFNULL(lf, 0)) DESC, since DESC LIMIT ${n}`);
  if (!r.length) return []; const ids = r.flatMap(x => [x.lp, x.lf]).filter(Boolean), ls = ids.length ? await all(sql`SELECT id, by_member b, kind, text, file, created t FROM message WHERE id IN (${ids})`) : [], w = await people(v.pid, ls.map(x => x.b)), un = await unreadRows(v);
  return r.flatMap(x => (['person', 'family'] as const).flatMap((room): ChatRow[] => {
    const l = ls.find(q => q.id === (room === 'person' ? x.lp : x.lf)); if (!l && (x.ist !== 'accepted' || !(room === 'person' ? x.js : !x.solo))) return []; // a new connection starts with both chats
    return [{ id: code(x.id), room, ...pick(shownName({ id: x.id, first: x.first, last: x.sur, set_name: x.set_name }, v.prem, !!x.ist || !!l)), solo: !!x.solo, nobody: !(room === 'person' ? x.js : x.fam), pic: pic(x.pic, 'face', blurOn && !!x.priv && x.ist !== 'accepted'), last: l ? { by: w.get(l.b)!, kind: l.kind, pic: l.kind === 'file' && l.file.endsWith('.jpg'), text: l.text.slice(0, 120), t: l.t } : null, t: l?.t || x.since, unread: un.find(q => q.chat === x.chat && q.room === placeOf(v, x.id, room))?.n || 0 }];
  })).sort((a, b) => b.t - a.t);
}
const pick = (n: { name: string; first: string }) => ({ name: n.name, first: n.first });
export async function unread(v: Viewer) { const m = await mine(v), l = await unreadRows(v); if (!l.length) return 0; const ok = new Set((await all<{ c: number }>(sql`SELECT c.id c FROM chat c JOIN profile p ON p.id = IF(c.lo = ${v.pid}, c.hi, c.lo) WHERE c.id IN (${l.map(x => x.chat)}) AND ${visible(v, m)}`)).map(x => x.c)); return l.filter(x => ok.has(x.chat)).reduce((s, x) => s + x.n, 0); }

/* ---------- meetings ---------- */
const when = (d: string, t: string) => `${new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${+t.slice(0, 2) % 12 || 12}:${t.slice(3)} ${+t.slice(0, 2) < 12 ? 'am' : 'pm'}`;
/** A meeting belongs to the chat in which it is proposed: with the person, or with the family. */
export async function propose(v: Viewer, id: string, d: { type: string; day: string; time: string; who: Room }) {
  await needAddon('meet'); if (d.day < day() || Date.parse(d.day) > now() + 366 * DAY) bad('Please choose a day from today up to one year', 'कृपया आज से एक साल के अंदर का दिन चुनें'); await limit('meet:' + v.mid, 20, DAY);
  return tx(async () => { const w = await writer(v, id, d.who); w.chat ||= await newChat(v.pid, w.o.id); const m = await exec(sql`INSERT INTO meeting (chat_id, room, from_id, to_id, by_member, type, day, time, created) VALUES (${w.chat}, ${w.place}, ${v.pid}, ${w.o.id}, ${v.mid}, ${d.type}, ${d.day}, ${d.time}, ${now()})`); return post(v, id, d.who, { kind: 'meet', meet: m.id }, 'meet', { type: d.type, when: when(d.day, d.time) }, w); });
}
/** Confirm and "another time" belong to the family that was asked, cancel to both. Only people who can read that chat may answer. */
export const meetAnswer = (v: Viewer, id: number, st: 'ok' | 'change' | 'off') => tx(async () => {
  await needAddon('meet'); const m = await one(sql`SELECT m.* FROM meeting m JOIN chat c ON c.id = m.chat_id WHERE m.id = ${id} AND (m.from_id = ${v.pid} OR m.to_id = ${v.pid}) AND ${mayRead(v)} FOR UPDATE`); if (!m) return gone('This meeting was not found', 'यह मुलाक़ात नहीं मिली'); const o = await other(v, m.from_id === v.pid ? m.to_id : m.from_id);
  if (st === 'off' ? !['wait', 'ok'].includes(m.status) : m.status !== 'wait') bad('This was already answered', 'इसका जवाब दिया जा चुका है'); if (st !== 'off' && m.from_id === v.pid) deny('The other family must answer this', 'इसका जवाब सामने वाले परिवार को देना है');
  await exec(sql`UPDATE meeting SET status = ${st}, answer_by = ${v.mid} WHERE id = ${id}`); await tell(o.id, readersOf(m.room, o.id, v.pid), v.mid, { ok: 'meet_ok', change: 'meet_change', off: 'meet_off' }[st], { type: m.type }, 'meets'); await bump([v.mid, ...await listeners(v.pid, readersOf(m.room, v.pid, o.id), v.mid)]);
});
export async function meets(v: Viewer, n = 60, open = false) {
  if (!await addon('meet')) return []; const m = await mine(v), r = await all(sql`SELECT x.*, p.id pid, p.first, p.solo, (SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status = 'ok' ORDER BY f.is_main DESC, f.created LIMIT 1) pic, p.set_photo_priv priv FROM meeting x JOIN chat c ON c.id = x.chat_id JOIN profile p ON p.id = IF(x.from_id = ${v.pid}, x.to_id, x.from_id) WHERE (x.from_id = ${v.pid} OR x.to_id = ${v.pid}) AND ${mayRead(v, sql`x.room`)} AND ${visible(v, m)} ${open ? sql`AND x.day >= ${day()} AND (x.status = 'ok' OR (x.status = 'wait' AND x.to_id = ${v.pid}))` : sql``} ORDER BY x.day < ${day()}, IF(x.day < ${day()}, 0, 1) * DATEDIFF(x.day, ${day()}), x.day DESC, x.time LIMIT ${n}`), w = await people(v.pid, r.flatMap(x => [x.by_member, x.answer_by]));
  if (!open) await readRoute(v.mid, 'meets'); return r.map(x => ({ ...meetOf(v, x, w), with: { id: code(x.pid), first: x.first as string, solo: !!x.solo, pic: pic(x.pic, 'face', !!x.priv) } }));
}
