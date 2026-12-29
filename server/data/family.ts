/* The family page and the account settings. */
import { all, exec, isDup, one, setAll, sql, tx } from '../db.ts';
import { AppError, bad, deny, gone } from '../errors.ts';
import { cap, checkPass, code, hashPass, HR, now, phone } from '../util.ts';
import { needSms, sendSms, smsOn } from '../services/sms.ts';
import { sendMail } from '../services/mail.ts';
import { chatFiles, drop, photoFiles } from '../files.ts';
import { candidateJoined, onlyCandidate } from './access.ts';
import { goodPass, invite, makeCode, checkCode, useCode } from './auth.ts';
import { config } from './config.ts';
import { limit } from './limits.ts';
import { home, tell } from './notify.ts';
import { group, people } from './people.ts';
import { bumpProfiles, endMember, endOthers, endProfile, type Viewer } from './session.ts';
import type { Rel } from '../../lib/lists.ts';

export async function family(v: Viewer) {
  const m = await all(sql`SELECT id, rel, name, last_active la FROM member WHERE profile_id = ${v.pid} AND status = 'active' ${v.solo ? sql`AND rel = 'self'` : sql``} ORDER BY FIELD(rel, 'self', 'parent', 'mother', 'father', 'brother', 'sister', 'other'), id`), w = await people(v.pid, m.map(x => x.id));
  const r = await one(sql`SELECT fam_send send, fam_answer answer, fam_ask ask, fam_contact contact FROM profile WHERE id = ${v.pid}`);
  const inv = v.solo && !v.self ? [] : await all(sql`SELECT LEFT(hash, 16) id, rel, name, phone, created t FROM invite WHERE profile_id = ${v.pid} AND status = 'sent' AND expires > ${now()} ORDER BY created`);
  return { solo: v.solo, joined: await candidateJoined(v.pid), members: m.map(x => ({ ...w.get(x.id)!, name: x.name, rel: x.rel as Rel, active: x.la })), rules: { send: !!r!.send, answer: !!r!.answer, ask: !!r!.ask, contact: !!r!.contact }, invites: inv.map(x => ({ id: x.id, rel: x.rel as Rel, r: group(x.rel), name: x.name, phone: '••••••' + String(x.phone).slice(-4), t: x.t })) };
}
/** A parent says whether they are the mother or the father. Only for the own login, and only between these words, so nobody becomes the candidate or a sibling this way. */
export async function setParent(v: Viewer, rel: 'mother' | 'father') {
  if (!(await one(sql`SELECT id FROM member WHERE id = ${v.mid} AND rel IN ('parent', 'mother', 'father')`))) deny('Only a parent can choose this', 'यह सिर्फ़ माता-पिता चुन सकते हैं');
  await exec(sql`UPDATE member SET rel = ${rel} WHERE id = ${v.mid} AND rel IN ('parent', 'mother', 'father')`); await bumpProfiles([v.pid]);
}
export async function addMember(v: Viewer, d: { rel: Rel; name: string; phone: string }) {
  if (v.solo) bad('This profile is used by one person only. Change that first on this page.', 'यह प्रोफ़ाइल सिर्फ़ एक व्यक्ति चलाता है। पहले इसी पेज पर बदलें।');
  if (d.rel === 'self' && (v.self || await candidateJoined(v.pid))) bad(`${v.kid} already has a login`, `${v.kid} का लॉगिन पहले से है`);
  const ph = phone(d.phone); if (!ph) bad('Please enter a correct mobile number', 'कृपया सही मोबाइल नंबर डालें'); await limit('invite:' + v.pid, 10, 24 * HR);
  if (await one(sql`SELECT 1 x FROM member WHERE profile_id = ${v.pid} AND phone = ${ph} AND status <> 'removed'`)) bad('This number already has a login on this profile', 'इस नंबर का लॉगिन इस प्रोफ़ाइल पर पहले से है');
  if ((await one<{ n: number }>(sql`SELECT COUNT(*) n FROM member WHERE profile_id = ${v.pid} AND status = 'active'`))!.n >= 10) bad('A profile can have ten logins at most', 'एक प्रोफ़ाइल पर ज़्यादा से ज़्यादा दस लॉगिन हो सकते हैं');
  // Without the invite SMS the member passes the link on. Not for the candidate: their number has to be proved, because the final yes is theirs. Only while no codes are sent at all, nothing is proved anyway and the candidate gets a link too.
  if (d.rel === 'self' && smsOn('otp')) needSms('invite'); const sms = smsOn('invite'), link = await invite(v.pid, v.mid, d.rel, cap(d.name), ph, v.first, sms); return { link, sms };
}
export async function cancelInvite(v: Viewer, id: string) { await exec(sql`UPDATE invite SET status = 'cancelled' WHERE profile_id = ${v.pid} AND LEFT(hash, 16) = ${id} AND status = 'sent'`); }
/** The candidate decides who stays. Before the candidate has joined, nobody can remove anybody else. */
export async function removeMember(v: Viewer, id: number) {
  if (id !== v.mid) onlyCandidate(v); else if (v.self) bad('The candidate’s own login cannot be removed. You can delete the profile in Settings.', 'अपना लॉगिन नहीं हटा सकते। सेटिंग में प्रोफ़ाइल हटा सकते हैं।');
  const m = await one(sql`SELECT id, rel FROM member WHERE id = ${id} AND profile_id = ${v.pid} AND status <> 'removed'`); if (!m || (m.rel === 'self')) return gone('This login was not found', 'यह लॉगिन नहीं मिला');
  if (id === v.mid && !await one(sql`SELECT 1 x FROM member WHERE profile_id = ${v.pid} AND id <> ${id} AND status = 'active'`)) bad('You are the only login. You can delete the profile in Settings.', 'आप अकेले लॉगिन हैं। सेटिंग में प्रोफ़ाइल हटा सकते हैं।');
  const f = await all<{ id: string }>(sql`SELECT id FROM photo WHERE member_id = ${id}`);
  await tx(async () => { await exec(sql`UPDATE member SET status = 'removed', phone = NULL, email = '', pass = '' WHERE id = ${id}`); await endMember(id); await exec(sql`DELETE FROM photo WHERE member_id = ${id}`); await exec(sql`DELETE FROM vote WHERE member_id = ${id}`); await exec(sql`DELETE FROM push_sub WHERE member_id = ${id}`); await exec(sql`DELETE FROM notif WHERE member_id = ${id}`); await exec(sql`UPDATE interest SET wait_by = NULL, wait_at = NULL WHERE wait_by = ${id}`); });
  await drop('photo', f.flatMap(x => photoFiles(x.id)));
}
const RULE = { send: 'fam_send', answer: 'fam_answer', ask: 'fam_ask', contact: 'fam_contact' } as const;
export async function setRule(v: Viewer, k: keyof typeof RULE, on: boolean) {
  onlyCandidate(v); await exec(sql`UPDATE profile SET ${setAll({ [RULE[k]]: on }, Object.values(RULE))} WHERE id = ${v.pid}`);
  if (k === 'ask' && !on) await exec(sql`UPDATE interest SET wait_by = NULL, wait_at = NULL WHERE to_id = ${v.pid} AND status = 'pending'`); // an old yes does not become final by itself
  await bumpProfiles([v.pid]);
}
/** "Only me" or "My family and I". Turning it on signs the family out everywhere, in the same moment. */
export async function setSolo(v: Viewer, on: boolean) {
  onlyCandidate(v); if (on === v.solo) return;
  await tx(async () => {
    await exec(sql`UPDATE profile SET solo = ${on} WHERE id = ${v.pid}`);
    if (on) { await exec(sql`UPDATE member SET status = 'closed' WHERE profile_id = ${v.pid} AND rel <> 'self' AND status = 'active'`); await endProfile(v.pid, true); await exec(sql`UPDATE invite SET status = 'cancelled' WHERE profile_id = ${v.pid} AND rel <> 'self' AND status = 'sent'`); await exec(sql`UPDATE interest SET wait_by = NULL, wait_at = NULL WHERE to_id = ${v.pid}`); await exec(sql`DELETE s FROM push_sub s JOIN member m ON m.id = s.member_id WHERE m.profile_id = ${v.pid} AND m.rel <> 'self'`); }
    else await exec(sql`UPDATE member SET status = 'active' WHERE profile_id = ${v.pid} AND status = 'closed'`);
    await home({ ...v, solo: on }, 'all', on ? 'solo' : 'open', {}, 'family');
    const others = (await all<{ o: number }>(sql`SELECT IF(lo = ${v.pid}, hi, lo) o FROM chat WHERE lo = ${v.pid} OR hi = ${v.pid}`)).map(x => x.o); if (others.length) await bumpProfiles(others);
  });
}

/* ---------- settings ---------- */
const PSET = { vis: 'set_vis', name: 'set_name', crit: 'set_show_crit', horo: 'set_horo', visits: 'set_visits', hide_login: 'set_hide_login', receipts: 'set_receipts', engine: 'set_engine', photo_priv: 'set_photo_priv', sugg: 'set_sugg', freq: 'set_freq' } as const;
const MSET = { push: 'al_push', email: 'al_email', sms: 'al_sms', lang: 'lang' } as const;
export const PSETTINGS = Object.keys(PSET) as (keyof typeof PSET)[], MSETTINGS = Object.keys(MSET) as (keyof typeof MSET)[];
export async function settings(v: Viewer) {
  const r = await one(sql`SELECT p.*, m.al_push, m.al_email, m.al_sms, m.lang, m.email, m.phone FROM profile p JOIN member m ON m.profile_id = p.id WHERE m.id = ${v.mid}`), p: Record<string, unknown> = {};
  for (const k of PSETTINGS) p[k] = typeof r![PSET[k]] === 'number' ? !!r![PSET[k]] : r![PSET[k]]; for (const k of MSETTINGS) p[k] = typeof r![MSET[k]] === 'number' ? !!r![MSET[k]] : r![MSET[k]];
  return { set: p, my: { email: r!.email as string, phone: r!.phone ? r!.phone.slice(0, 3) + '••••••' + r!.phone.slice(-4) : '' }, sessions: (await all(sql`SELECT hash = ${v.hash} me, kind, ua, seen FROM session WHERE member_id = ${v.mid} AND expires > ${now()} ORDER BY seen DESC LIMIT 12`)).map(x => ({ me: !!x.me, kind: x.kind, ua: x.ua, seen: x.seen })) };
}
/** Settings that need Premium. Switching them back off is always possible. */
export async function setSetting(v: Viewer, k: string, x: unknown) {
  if (k in MSET) { await exec(sql`UPDATE member SET ${setAll({ [MSET[k as keyof typeof MSET]]: x }, Object.values(MSET))} WHERE id = ${v.mid}`); if (k === 'push' && !x) await exec(sql`DELETE FROM push_sub WHERE member_id = ${v.mid}`); return; }
  if (!(k in PSET)) bad('Unknown setting');
  if (!v.prem && ((k === 'vis' && x === 'filtered') || (k === 'name' && x === 'nobody') || (k === 'hide_login' && x))) deny('This privacy setting needs Premium', 'इस निजता सेटिंग के लिए प्रीमियम चाहिए', 'premium');
  await exec(sql`UPDATE profile SET ${setAll({ [PSET[k as keyof typeof PSET]]: x }, Object.values(PSET))} WHERE id = ${v.pid}`); await bumpProfiles([v.pid]);
}
const myPass = async (v: Viewer, p: string) => { await limit('pass:' + v.mid, 8, HR / 4); if (!await checkPass(p, (await one(sql`SELECT pass FROM member WHERE id = ${v.mid}`))!.pass)) throw new AppError(403, 'wrong_password', 'Your password is not correct', 'आपका पासवर्ड सही नहीं है'); };
export async function setPassword(v: Viewer, old: string, pass: string) { await myPass(v, old); goodPass(pass); await exec(sql`UPDATE member SET pass = ${await hashPass(pass)} WHERE id = ${v.mid}`); await endOthers(v.mid, v.hash); }
export async function askChange(v: Viewer, kind: 'email' | 'phone', to: string, pass: string) {
  await myPass(v, pass); await limit('change:' + v.mid, 5, HR); const t = kind === 'phone' ? phone(to) : to.toLowerCase(); if (!t) bad('Please enter a correct mobile number', 'कृपया सही मोबाइल नंबर डालें');
  const o = await makeCode(t, kind, v.mid), brand = (await config()).brand;
  if (kind === 'phone') await sendSms(t, 'otp', { OTP: o.code }); else await sendMail(t, brand, `${o.code} is your ${brand} code`, [`Your code to confirm this email address is ${o.code}. It works for 10 minutes.`, 'If you did not ask for this, please ignore this email.']);
  return { id: o.id };
}
export async function confirmChange(v: Viewer, kind: 'email' | 'phone', id: string, given: string) {
  const o = await checkCode(id, given, [kind]); if (o.member_id !== v.mid) bad('This code is not for you'); await useCode(id);
  try { await exec(kind === 'phone' ? sql`UPDATE member SET phone = ${o.target} WHERE id = ${v.mid}` : sql`UPDATE member SET email = ${o.target} WHERE id = ${v.mid}`); } catch (e) { if (isDup(e)) bad('Another login of this profile already uses this number', 'इस प्रोफ़ाइल का दूसरा लॉगिन यह नंबर इस्तेमाल करता है'); throw e; }
}
/** Deletes everything about the family. Only the candidate can, or the parents while the candidate has not joined. */
export async function deleteProfile(v: Viewer, pass: string) {
  if (!v.self && await candidateJoined(v.pid)) onlyCandidate(v); await myPass(v, pass); await wipe(v.pid);
}
export async function wipe(pid: number) {
  const ph = await all<{ id: string }>(sql`SELECT id FROM photo WHERE profile_id = ${pid}`), vo = await all<{ kind: string; file: string }>(sql`SELECT m.kind, m.file FROM message m JOIN chat c ON c.id = m.chat_id WHERE (c.lo = ${pid} OR c.hi = ${pid}) AND m.file IS NOT NULL`), bi = await all(sql`SELECT id, mime FROM biodata WHERE profile_id = ${pid}`), others = (await all<{ o: number }>(sql`SELECT IF(lo = ${pid}, hi, lo) o FROM chat WHERE lo = ${pid} OR hi = ${pid}`)).map(x => x.o);
  await tx(async () => {
    await exec(sql`DELETE FROM notif WHERE by_member IN (SELECT id FROM member WHERE profile_id = ${pid})`); await exec(sql`DELETE FROM notif WHERE route IN (${['profile/' + code(pid), ...['person', 'family'].map(r => `chat/${code(pid)}/${r}`), 'chat/' + code(pid)]})`); await exec(sql`DELETE FROM activity WHERE route = ${'profile/' + code(pid)}`);
    await exec(sql`DELETE t FROM typing t JOIN chat c ON c.id = t.chat_id WHERE c.lo = ${pid} OR c.hi = ${pid}`); await exec(sql`DELETE FROM report WHERE about_id = ${pid} OR by_profile = ${pid}`); await exec(sql`UPDATE story SET profile_id = NULL WHERE profile_id = ${pid}`);
    await exec(sql`DELETE FROM profile WHERE id = ${pid}`); if (others.length) await bumpProfiles(others);
  });
  await drop('photo', ph.flatMap(x => photoFiles(x.id))); await drop('voice', vo.filter(x => x.kind === 'voice').map(x => x.file)); await drop('chat', vo.filter(x => x.kind === 'file').flatMap(x => chatFiles(x.file))); await drop('bio', bi.map(x => `${x.id}.${EXT[x.mime] || 'bin'}`));
}
export const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export { tell };
