/* Photos. The family sees a new one at once, everybody else only after our team approved it. */
import { all, exec, one, sql, tx } from '../db.ts';
import { bad, gone } from '../errors.ts';
import { code, DAY, now, rid, sha } from '../util.ts';
import { drop, photoFiles, put, read } from '../files.ts';
import { squares } from '../images.ts';
import { addon, other } from './access.ts';
import { limit } from './limits.ts';
import { home, tell } from './notify.ts';
import { bonus } from './own.ts';
import { pic, type Size } from './people.ts';
import { bumpProfiles, type Viewer } from './session.ts';

export async function photos(v: Viewer) {
  const l = await all(sql`SELECT id, status, is_main, note FROM photo WHERE profile_id = ${v.pid} AND member_id IS NULL ORDER BY is_main DESC, created`), main = l.filter(x => x.status !== 'no').sort((a, b) => b.is_main - a.is_main)[0]?.id, p = (await one(sql`SELECT set_photo_priv b FROM profile WHERE id = ${v.pid}`))!;
  const asked = (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM photo_ask WHERE to_id = ${v.pid}`))!.n; return { list: l.map(x => ({ id: x.id as string, url: pic(x.id, 'card')!, full: pic(x.id, 'full')!, st: x.status as 'new' | 'ok' | 'no', main: x.id === main, note: x.note as string })), priv: !!p.b, asked: l.length ? 0 : asked, max: 10 };
}
/** face = the login's own face, shown beside their messages. The candidate's face is the main photo of the profile. */
export async function upload(v: Viewer, data: Buffer, face: boolean) {
  await limit('photo:' + v.pid, 40, DAY); const own = face && !v.self;
  if (!own && (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM photo WHERE profile_id = ${v.pid} AND member_id IS NULL`))!.n >= 10) bad('You already have ten photos. Remove one first.', 'दस फ़ोटो हो चुकी हैं। पहले एक हटाएँ।');
  const s = await squares(data), id = rid(), f = photoFiles(id); await put('photo', f[0], s.full); await put('photo', f[1], s.card); await put('photo', f[2], s.face); await put('photo', f[3], s.blur);
  let old: string[] = [];
  try {
    await tx(async () => {
      await one(sql`SELECT id FROM profile WHERE id = ${v.pid} FOR UPDATE`);
      if (own) { old = (await all<{ id: string }>(sql`SELECT id FROM photo WHERE member_id = ${v.mid} AND status <> 'ok'`)).map(x => x.id); if (old.length) await exec(sql`DELETE FROM photo WHERE id IN (${old})`); }
      else { if ((await one<{ n: number }>(sql`SELECT COUNT(*) n FROM photo WHERE profile_id = ${v.pid} AND member_id IS NULL`))!.n >= 10) bad('You already have ten photos. Remove one first.', 'दस फ़ोटो हो चुकी हैं। पहले एक हटाएँ।'); await demote(v.pid); }
      await exec(sql`INSERT INTO photo (id, profile_id, member_id, by_member, is_main, created) VALUES (${id}, ${v.pid}, ${own ? v.mid : null}, ${v.mid}, ${own ? 0 : 2}, ${now()})`);
    });
  } catch (e) { await drop('photo', f); throw e; }
  await drop('photo', old.flatMap(photoFiles)); if (!own) { await home(v, 'all', 'photo_add', {}, 'photos'); await bonus(v.pid); } await bumpProfiles([v.pid]); return { id, url: pic(id, own ? 'face' : 'card') };
}
/** The first approved photo is there: the families that asked for one hear about it, once. A family that is blocked does not. */
export async function answerAsked(pid: number) {
  const l = await all<{ from_id: number }>(sql`SELECT a.from_id FROM photo_ask a WHERE a.to_id = ${pid} AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = a.from_id AND b.other_id = a.to_id) OR (b.profile_id = a.to_id AND b.other_id = a.from_id)))`);
  await exec(sql`DELETE FROM photo_ask WHERE to_id = ${pid}`); if (!l.length) return; const p = await one<{ first: string }>(sql`SELECT first FROM profile WHERE id = ${pid} AND status = 'active'`); if (!p) return;
  const m = await one<{ id: number }>(sql`SELECT id FROM member WHERE profile_id = ${pid} AND status = 'active' ORDER BY rel = 'self' DESC, id LIMIT 1`); for (const x of l) await tell(x.from_id, 'all', m?.id || null, 'photo_got', m ? {} : { n: p.first }, 'profile/' + code(pid));
}
/** Staff adds a photo, for example after an import. It is approved at once, and never replaces a main photo that the family chose. */
export async function staffPhoto(pid: number, data: Buffer) {
  const s = await squares(data), id = rid(), f = photoFiles(id), t = now(); await put('photo', f[0], s.full); await put('photo', f[1], s.card); await put('photo', f[2], s.face); await put('photo', f[3], s.blur);
  try {
    await tx(async () => {
      if (!await one(sql`SELECT id FROM profile WHERE id = ${pid} FOR UPDATE`)) gone('Profile not found'); const l = await all<{ st: string }>(sql`SELECT status st FROM photo WHERE profile_id = ${pid} AND member_id IS NULL`); if (l.length >= 10) bad('This profile already has ten photos');
      await exec(sql`INSERT INTO photo (id, profile_id, status, is_main, created, checked) VALUES (${id}, ${pid}, 'ok', ${l.some(x => x.st !== 'no') ? 0 : 2}, ${t}, ${t})`); await exec(sql`UPDATE profile SET photo_at = ${t} WHERE id = ${pid}`); await answerAsked(pid);
    });
  } catch (e) { await drop('photo', f); throw e; }
  await bonus(pid); await bumpProfiles([pid]);
}
/** 2 = the family's choice, 1 = the last approved main photo. Others keep seeing 1 until 2 is approved. */
async function demote(pid: number) { if (await one(sql`SELECT 1 x FROM photo WHERE profile_id = ${pid} AND is_main = 2 AND status = 'ok'`)) { await exec(sql`UPDATE photo SET is_main = 0 WHERE profile_id = ${pid} AND is_main = 1`); await exec(sql`UPDATE photo SET is_main = 1 WHERE profile_id = ${pid} AND is_main = 2`); } else await exec(sql`UPDATE photo SET is_main = 0 WHERE profile_id = ${pid} AND is_main = 2`); }
export async function makeMain(v: Viewer, id: string) { await tx(async () => { if (!await one(sql`SELECT 1 x FROM photo WHERE id = ${id} AND profile_id = ${v.pid} AND member_id IS NULL AND status <> 'no' FOR UPDATE`)) gone('This photo was not found', 'यह फ़ोटो नहीं मिली'); await demote(v.pid); await exec(sql`UPDATE photo SET is_main = 2 WHERE id = ${id}`); }); await bumpProfiles([v.pid]); }
export async function remove(v: Viewer, id: string) { const r = await exec(sql`DELETE FROM photo WHERE id = ${id} AND profile_id = ${v.pid} AND (member_id IS NULL OR member_id = ${v.mid})`); if (!r.n) gone('This photo was not found', 'यह फ़ोटो नहीं मिली'); await drop('photo', photoFiles(id)); await bumpProfiles([v.pid]); }

const ROW = (id: string) => one(sql`SELECT f.*, p.set_photo_priv priv, p.status ps FROM photo f JOIN profile p ON p.id = f.profile_id WHERE f.id = ${id}`);
const none = () => gone('This photo is not available', 'यह फ़ोटो उपलब्ध नहीं है');
const isFirst = async (r: Record<string, any>) => (await one<{ id: string }>(sql`SELECT id FROM photo WHERE profile_id = ${r.profile_id} AND member_id IS NULL AND status = 'ok' ORDER BY is_main DESC, created LIMIT 1`))?.id === r.id;
/** Decides which file this person gets. A blurred family always means the blurred file, whatever the address says. */
export async function photoFor(v: Viewer, id: string, size: Size) {
  const r = await ROW(id); if (!r) return none(); if (r.profile_id === v.pid) return { data: await read('photo', `${id}.${size}.jpg`), blur: false };
  if (r.status !== 'ok') return none(); const o = await other(v, r.profile_id, true).catch(none);
  if (o.shut) return !r.member_id && await isFirst(r) ? { data: await read('photo', `${id}.blur.jpg`), blur: true } : none(); // not approved yet: only the blurred main photo
  if (r.member_id) return { data: await read('photo', `${id}.${size === 'full' ? 'card' : size}.jpg`), blur: false };
  const blur = !!r.priv && !o.connected && await addon('blur'); if ((blur || (!v.prem && !o.connected)) && !await isFirst(r)) return none();
  return { data: await read('photo', `${id}.${blur ? 'blur' : size}.jpg`), blur };
}
/** The main photo on a shared link or on the public page. */
export async function photoOpen(id: string, size: Size, token: string) {
  const r = await ROW(id); if (!r || r.status !== 'ok' || r.member_id || r.ps !== 'active' || !await isFirst(r)) return none();
  const ok = token ? await one(sql`SELECT 1 x FROM share_link l JOIN profile q ON q.id = l.by_profile WHERE l.hash = ${sha(token)} AND l.profile_id = ${r.profile_id} AND l.expires > ${now()} AND q.status = 'active' AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = q.id AND b.other_id = l.profile_id) OR (b.profile_id = l.profile_id AND b.other_id = q.id)))`) : await one(sql`SELECT 1 x FROM profile WHERE id = ${r.profile_id} AND set_engine = 1 AND set_vis = 'all'`);
  if (!ok) return none(); const blur = !!r.priv && await addon('blur'); return { data: await read('photo', `${id}.${blur ? 'blur' : size}.jpg`), blur };
}
