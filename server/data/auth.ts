/* Register, log in, forgot password, invites. The answers never tell a stranger whether a number or Profile ID exists. */
import { afterSave, all, exec, isDup, one, setAll, sql, tx } from '../db.ts';
import { AppError, bad } from '../errors.ts';
import { EMAIL } from '../check.ts';
import { ageOn, cap, checkPass, cleanText, code, DAY, hashPass, HR, idOf, mac, MIN, now, otp6, phone, rid, same, sha, token } from '../util.ts';
import { needSms, sendSms, smsOn } from '../services/sms.ts';
import { SITE_URL } from '../env.ts';
import { later } from '../later.ts';
import { clearLimit, limit } from './limits.ts';
import { readersOf, type Place } from './access.ts';
import { home, tell } from './notify.ts';
import { star } from './own.ts';
import { findPlace } from '../places.ts';
import { startSession, endMember, type Viewer } from './session.ts';
import type { Rel } from '../../lib/lists.ts';

export interface Net { ip: string; ua: string; client: 'web' | 'app' }
export type LoginAnswer = { token: string; life: number; code: string; other?: string; link?: string } | { choose: { m: number; name: string; code: string }[]; ticket: string };
const wrong = () => new AppError(401, 'wrong_login', 'The details do not match. Please check and try again.', 'जानकारी मेल नहीं खाती। कृपया जाँचकर फिर कोशिश करें।');
const wrongCode = () => new AppError(400, 'wrong_code', 'This code is not correct or too old. Please check it, or ask for a new one.', 'यह कोड सही नहीं है या पुराना है। जाँचें, या नया कोड माँगें।');
const usable = (r: Record<string, any>) => { // told only after the password or code was right
  if (r.ps === 'suspended') throw new AppError(403, 'suspended', 'This profile has been closed by our team. Please call the helpline.', 'यह प्रोफ़ाइल हमारी टीम ने बंद किया है। हेल्पलाइन पर फ़ोन करें।');
  if (r.solo && r.rel !== 'self') throw new AppError(403, 'solo', `${r.kid} now uses this profile alone, so family logins are closed.`, `${r.kid} अब यह प्रोफ़ाइल अकेले चलाते हैं, इसलिए परिवार के लॉगिन बंद हैं।`);
};
const MEMBERS = sql`SELECT m.id, m.rel, m.first, m.pass, m.phone, m.profile_id pid, p.status ps, p.solo, p.first kid FROM member m JOIN profile p ON p.id = m.profile_id WHERE m.status IN ('active', 'closed')`; // closed = the family of a candidate who uses the profile alone; usable() turns them away
const byPhone = (ph: string) => all(sql`${MEMBERS} AND m.phone = ${ph} ORDER BY m.id LIMIT 6`);
const byEmail = (e: string) => all(sql`${MEMBERS} AND m.email = ${e} ORDER BY m.id LIMIT 6`); // only together with a password: nobody has proved an email from the register form, so it never opens or resets a login by itself

/* ---------- codes by SMS or email ---------- */
/** While no SMS service is connected, registration takes this fixed code, and the page says so. It proves nothing, so the team sees a note (NO_CODE), and it never works for logging in, a new password or a changed number. It stops by itself as soon as SMS is on. */
export const TRIAL_CODE = '999999';
export async function makeCode(target: string, purpose: string, member: number | null = null) {
  const id = sha(token()).slice(0, 32), c = purpose === 'register' && !smsOn('otp') ? TRIAL_CODE : otp6(), t = now();
  await exec(sql`INSERT INTO otp (id, target, purpose, hash, member_id, expires, created) VALUES (${id}, ${target}, ${purpose}, ${mac(id + c)}, ${member}, ${t + 10 * MIN}, ${t})`); return { id, code: c };
}
export async function askCode(purpose: 'register' | 'login' | 'reset', raw: string, net: Net) {
  const ph = phone(raw); if (!ph) bad('Please enter a correct mobile number', 'कृपया सही मोबाइल नंबर डालें'); const trial = purpose === 'register' && !smsOn('otp'); if (!trial) needSms('otp');
  await limit('otp:' + ph, 4, HR, 'You asked for too many codes. Please try again after an hour.', 'बहुत बार कोड माँगा गया। एक घंटे बाद फिर कोशिश करें।'); await limit('otpip:' + net.ip, 30, HR);
  const o = await makeCode(ph, purpose);
  if (trial) return { id: o.id }; if (purpose === 'register') await sendSms(ph, 'otp', { OTP: o.code }); // here the person must know if the SMS failed
  else if ((await byPhone(ph)).length) later(sendSms(ph, 'otp', { OTP: o.code }), 'otp sms'); // not awaited: the same speed for unknown numbers
  return { id: o.id };
}
/** Checks a code. Five tries, ten minutes. */
export async function checkCode(id: string, given: string, purposes: string[]) {
  await exec(sql`UPDATE otp SET tries = tries + 1 WHERE id = ${id} AND used = 0 AND tries < 100`);
  const o = await one(sql`SELECT * FROM otp WHERE id = ${id} AND used = 0 AND expires > ${now()} AND tries <= 5`);
  if (!o || !purposes.includes(o.purpose) || !same(o.hash, mac(id + given))) throw wrongCode();
  return o;
}
export async function useCode(id: string) { if (!(await exec(sql`UPDATE otp SET used = 1 WHERE id = ${id} AND used = 0`)).n) throw wrongCode(); }
export async function verifyCode(id: string, given: string, purpose: string) { const o = await checkCode(id, given, [purpose]); await exec(sql`UPDATE otp SET ok = 1, tries = 0, expires = ${now() + 60 * MIN} WHERE id = ${id}`); return { phone: o.target }; }
const verified = async (id: string, purpose: string) => { const o = await one(sql`SELECT * FROM otp WHERE id = ${id} AND purpose = ${purpose} AND ok = 1 AND used = 0 AND expires > ${now()}`); if (!o) throw wrongCode(); return o; };

/* ---------- log in ---------- */
/** The candidate and the family have separate logins. Whoever picked the wrong one is told so, but only after the password or code was right. */
function ofKind(l: Record<string, any>[], rel?: string) {
  if (!rel) return l; const self = rel === 'self', r = l.filter(x => (x.rel === 'self') === self); if (r.length) return r; const k = l[0].kid;
  throw self ? new AppError(403, 'other_login', `This is a family login of ${k}. Please choose “Parents / Family” above.`, `यह ${k} के परिवार का लॉगिन है। कृपया ऊपर “माता-पिता / परिवार” चुनें।`) : new AppError(403, 'other_login', `This is ${k}’s own login. Please choose “Son / Daughter” above.`, `यह ${k} का अपना लॉगिन है। कृपया ऊपर “बेटा / बेटी” चुनें।`);
}
async function enter(l: Record<string, any>[], net: Net): Promise<LoginAnswer> {
  if (l.length > 1) { // one parent with two children: ask which profile, only after the password or code was right
    const ticket = sha(token()).slice(0, 32), t = now(); await exec(sql`INSERT INTO otp (id, target, purpose, hash, ok, expires, created) VALUES (${ticket}, ${l.map(x => x.id).join(',')}, 'choose', '', 1, ${t + 10 * MIN}, ${t})`);
    return { choose: l.map(x => ({ m: x.id, name: x.kid, code: code(x.pid) })), ticket };
  }
  usable(l[0]); const s = await startSession({ member: l[0].id }, net.client, net.ip, net.ua); await exec(sql`UPDATE member SET last_active = ${now()} WHERE id = ${l[0].id}`); return { ...s, code: code(l[0].pid) };
}
export async function login(who: string, rel: 'self' | 'parents' | 'brother' | 'sister' | 'other' | undefined, pass: string, net: Net): Promise<LoginAnswer> {
  const mail = EMAIL.test(who.trim()) ? who.trim().toLowerCase() : '', pid = mail ? 0 : idOf(who), ph = pid || mail ? '' : phone(who), key = pid ? 'SB' + pid + ':' + (rel || '') : ph || (mail ? 'mail:' + sha(mail).slice(0, 32) : who.toLowerCase().slice(0, 60));
  await limit('login:' + key, 8, 15 * MIN, 'Too many wrong tries. Please wait 15 minutes.', 'बहुत बार ग़लत कोशिश हुई। 15 मिनट रुकें।'); await limit('loginip:' + net.ip, 60, 15 * MIN);
  if (pid && !rel) bad('Please choose who you are', 'कृपया चुनें कि आप कौन हैं');
  const l = pid ? await all(sql`${MEMBERS} AND m.profile_id = ${pid} AND m.rel IN (${rel === 'parents' ? ['parent', 'mother', 'father'] : [rel]}) ORDER BY m.id LIMIT 3`) : mail ? await byEmail(mail) : ph ? await byPhone(ph) : [];
  const ok: Record<string, any>[] = []; for (let i = 0; i < Math.max(rel === 'self' ? 1 : 2, l.length); i++) if (await checkPass(pass, l[i]?.pass || '') && l[i]) ok.push(l[i]); // the same work for unknown people
  if (!ok.length) throw wrong(); await clearLimit('login:' + key); return enter(pid ? ok.slice(0, 1) : ofKind(ok, rel), net);
}
export async function loginCode(id: string, given: string, net: Net, rel?: 'self' | 'parents'): Promise<LoginAnswer> { const o = await checkCode(id, given, ['login']), a = await byPhone(o.target); if (!a.length) throw wrongCode(); const l = ofKind(a, rel); await useCode(id); return enter(l, net); }
export async function choose(ticket: string, m: number, net: Net): Promise<LoginAnswer> {
  const o = await verified(ticket, 'choose'); if (!o.target.split(',').includes(String(m))) throw wrong();
  const r = await one(sql`${MEMBERS} AND m.id = ${m}`); if (!r) throw wrong(); usable(r); await useCode(ticket); return enter([r], net);
}
/** Forgot ID or password: after the code we show the Profile IDs of this number and set a new password. */
export async function resetList(id: string, given: string) { const o = await checkCode(id, given, ['reset']), l = await byPhone(o.target); if (!l.length) throw wrongCode(); await exec(sql`UPDATE otp SET ok = 1, tries = 0, expires = ${now() + 15 * MIN} WHERE id = ${id}`); return { profiles: l.map(x => ({ m: x.id, name: x.kid, code: code(x.pid) })) }; }
export async function reset(id: string, m: number, pass: string, net: Net): Promise<LoginAnswer> {
  const o = await verified(id, 'reset'), r = await one(sql`${MEMBERS} AND m.id = ${m} AND m.phone = ${o.target}`); if (!r) throw wrong();
  goodPass(pass); const h = await hashPass(pass); await useCode(id); await exec(sql`UPDATE member SET pass = ${h} WHERE id = ${m}`); await endMember(m); return enter([r], net);
}
export function goodPass(p: string) { if (p.length < 8) bad('The password needs at least 8 characters', 'पासवर्ड में कम से कम 8 अक्षर रखें'); if (p.length > 128) bad('The password is too long'); if (/^(.)\1+$/.test(p) || /^(12345678|123456789|1234567890|password|password1|qwertyui|sambandh|mahesh ?milan)$/i.test(p)) bad('This password is too easy to guess', 'यह पासवर्ड बहुत आसान है'); }

/* ---------- register ---------- */
export interface Reg {
  otp?: string; phone: string; email?: string; for: 'Myself' | 'Son' | 'Daughter' | 'Brother' | 'Sister' | 'Relative'; rel: Rel; me: string; name: string; gender: 'M' | 'F'; dob: string; height: number; marital: string; city: string; state: string; country: string;
  edu: string; edu_cat: string; job: string; job_cat: string; income: number; religion: string; community: string; gotra: string; solo: boolean; kid_phone: string; other_name?: string; other_phone?: string; password: string; lang: 'en' | 'hi'; biodata?: string; extra: Record<string, unknown>;
}
export function ageOk(dob: string, g: string) { const a = ageOn(dob); if (a < (g === 'F' ? 18 : 21)) bad('Women must be 18 and men 21 or older to have a profile', 'प्रोफ़ाइल के लिए लड़की की उम्र 18 और लड़के की 21 साल होनी चाहिए', 'too_young'); if (a > 80) bad('Please check the date of birth', 'कृपया जन्म तिथि जाँचें'); return a; }
export const split = (n: string) => { const w = cap(n).split(' '); return { first: w.slice(0, Math.max(1, w.length - 1)).join(' ').slice(0, 60), last: w.length > 1 ? w.at(-1)!.slice(0, 60) : '' }; };
/** The first partner criteria, from the usual difference in age and height. The family can change them. */
export async function partnerWish(pid: number, g: string, dob: string, h: number, marital: string) {
  const a = ageOn(dob), c = g === 'F' ? { a1: Math.max(21, a), a2: Math.min(80, a + 7), h1: Math.min(84, h + 1), h2: Math.min(84, h + 12) } : { a1: Math.max(18, a - 7), a2: Math.max(18, a + 1), h1: Math.max(48, h - 12), h2: Math.max(48, h) };
  await exec(sql`INSERT INTO criteria (profile_id, a1, a2, h1, h2, marital, diet) VALUES (${pid}, ${c.a1}, ${c.a2}, ${c.h1}, ${c.h2}, ${marital === 'Unmarried' ? 'Unmarried' : 'Unmarried,Divorcee,Widower,Annulled'}, 'Any')`);
}
const EXTRA = ['mt', 'diet', 'father', 'father_job', 'mother', 'mother_job', 'sibs', 'native', 'about', 'tob', 'address', 'complexion', 'college'] as const;
export const NO_CODE = 'nocode'; // profile.flag: registered while SMS was off, so nobody has proved the number
/** While the SMS service is not connected the code is always TRIAL_CODE: and the team sees a note before it approves. As soon as SMS is on, real codes are sent. */
export async function register(given: Reg, net: Net): Promise<LoginAnswer | { invited: string; code: string; link?: string }> {
  const r = { ...cleanText(given as Reg & Record<string, unknown>), extra: cleanText(given.extra) };
  await limit('reg:' + net.ip, 20, DAY); const free = !smsOn('otp'), ph = (await verified(r.otp || '', 'register')).target as string, n = split(r.name), my = r.for === 'Myself';
  if (free) await limit('regph:' + ph, 6, DAY);
  if (!n.last) bad('Please write the full name with surname', 'कृपया सरनेम के साथ पूरा नाम लिखें'); const g = { Son: 'M', Brother: 'M', Daughter: 'F', Sister: 'F' }[r.for as string] || r.gender; ageOk(r.dob, g);
  const rel: Rel = my ? 'self' : r.rel, allowed = { Myself: ['self'], Son: ['parent', 'mother', 'father'], Daughter: ['parent', 'mother', 'father'], Brother: ['brother', 'sister'], Sister: ['brother', 'sister'], Relative: ['parent', 'mother', 'father', 'brother', 'sister', 'other'] }[r.for]; if (!allowed.includes(rel)) bad('Please choose your relation', 'कृपया अपना रिश्ता चुनें');
  goodPass(r.password); const kidPh = r.solo && !my ? phone(r.kid_phone) : ''; if (r.solo && !my && !kidPh) bad(`Please write the mobile number of ${n.first}`, `कृपया ${n.first} का मोबाइल नंबर लिखें`);
  if ((await byPhone(ph)).length >= 5) bad('This number already has five profiles', 'इस नंबर पर पहले से पाँच प्रोफ़ाइल हैं');
  const mail = (r.email || '').trim().toLowerCase(); if (mail && (await byEmail(mail)).length >= 5) bad('This email already has five profiles', 'इस ईमेल पर पहले से पाँच प्रोफ़ाइल हैं');
  const me = my ? { first: n.first, name: `${n.first} ${n.last}` } : (() => { const x = split(r.me); if (!x.first) bad('Please write your own name', 'कृपया अपना नाम लिखें'); return { first: x.first, name: `${x.first} ${x.last || n.last}`.trim() }; })();
  const h = await hashPass(r.password), t = now(), by = my ? 'Self' : r.for === 'Son' || r.for === 'Daughter' || ['parent', 'mother', 'father'].includes(rel) ? 'Parents' : rel === 'other' ? 'Relative' : 'Siblings';
  if (kidPh && !free) needSms('invite');
  const pob = String((r.extra as Record<string, unknown>).pob || ''), born = pob ? findPlace(pob) : null; if (pob && !born) bad('Please choose the place of birth from the list', 'कृपया जन्म स्थान सूची से चुनें');
  // The second login, for the other side of the family: the son or daughter when a parent registers, a parent when they register themselves.
  const two = !r.solo && !!r.other_phone, ph2 = two ? phone(r.other_phone!) : '', rel2: Rel = my ? 'parent' : 'self', n2 = my ? cap((r.other_name || '').trim()) : `${n.first} ${n.last}`;
  if (two) { if (!ph2) bad('Please check the second mobile number', 'कृपया दूसरा मोबाइल नंबर जाँचें'); if (ph2 === ph) bad('Each login needs its own mobile number. Please write a different number for the second login.', 'हर लॉगिन का अपना मोबाइल नंबर होता है। दूसरे लॉगिन के लिए अलग नंबर लिखें।'); if (my && !n2) bad('Please write the name of your parent', 'कृपया माता या पिता का नाम लिखें'); if (!my && !free) needSms('invite'); }
  return tx(async () => {
    await useCode(r.otp!);
    const p = await exec(sql`INSERT INTO profile (status, solo, gender, first, last, created_by, dob, height, marital, city, state, country, edu, edu_cat, job, job_cat, income, religion, community, gotra, flag, contact_phone, contact_name, created, last_active)
      VALUES ('review', ${r.solo}, ${g}, ${n.first}, ${n.last}, ${by}, ${r.dob}, ${r.height}, ${r.marital}, ${r.city}, ${r.state}, ${r.country}, ${r.edu}, ${r.edu_cat}, ${r.job}, ${r.job_cat}, ${r.income}, ${r.religion}, ${r.community}, ${r.gotra}, ${free ? NO_CODE : ''}, ${kidPh || ph}, ${kidPh ? n.first + ' ' + n.last : me.name}, ${t}, ${t})`);
    const ex = Object.fromEntries(EXTRA.filter(k => typeof r.extra[k] === 'string' && r.extra[k]).map(k => [k, r.extra[k]])); if (Object.keys(ex).length) await exec(sql`UPDATE profile SET ${setAll(ex, EXTRA)} WHERE id = ${p.id}`);
    if (born) { await exec(sql`UPDATE profile SET pob = ${born.name}, pob_lat = ${born.lat}, pob_lng = ${born.lng}, pob_tz = ${born.tz} WHERE id = ${p.id}`); await star(p.id); }
    await partnerWish(p.id, g, r.dob, r.height, r.marital);
    if (r.biodata) await exec(sql`UPDATE biodata SET profile_id = ${p.id} WHERE id = ${r.biodata} AND profile_id IS NULL`);
    if (kidPh) { const text = smsOn('invite'), link = await invite(p.id, null, 'self', `${n.first} ${n.last}`, kidPh, me.first, text); return { invited: n.first, code: code(p.id), ...(text ? {} : { link }) }; }
    const m = await exec(sql`INSERT INTO member (profile_id, rel, first, name, phone, email, al_email, pass, lang, last_active, created) VALUES (${p.id}, ${rel}, ${me.first}, ${me.name}, ${ph}, ${mail}, ${!mail}, ${h}, ${r.lang}, ${t}, ${t})`); // no alerts to an address that nobody has confirmed, until the family switches them on
    const text = smsOn('invite'), link = ph2 ? await invite(p.id, m.id, rel2, n2, ph2, me.first, text) : '';
    return { ...await startSession({ member: m.id }, net.client, net.ip, net.ua), code: code(p.id), ...(ph2 ? { other: my ? n2.split(' ')[0] : n.first, ...(text ? {} : { link }) } : {}) };
  });
}

/* ---------- invites: every family member gets a login of their own ---------- */
export async function invite(pid: number, by: number | null, rel: Rel, name: string, ph: string, from: string, text = true) {
  const t = token(), n = now(); await exec(sql`UPDATE invite SET status = 'cancelled' WHERE profile_id = ${pid} AND phone = ${ph} AND status = 'sent'`);
  await exec(sql`INSERT INTO invite (hash, profile_id, rel, name, phone, by_member, expires, created) VALUES (${sha(t)}, ${pid}, ${rel}, ${name}, ${ph}, ${by}, ${n + 14 * DAY}, ${n})`);
  const link = `${SITE_URL}/join/${t}`; if (text) afterSave(() => later(sendSms(ph, 'invite', { NAME: from, LINK: link }), 'invite sms')); return link;
}
async function openInvite(t: string) {
  const i = await one(sql`SELECT i.*, p.first kid, p.last, p.solo, p.status ps, m.first bf FROM invite i JOIN profile p ON p.id = i.profile_id LEFT JOIN member m ON m.id = i.by_member WHERE i.hash = ${sha(t)} AND i.status = 'sent' AND i.expires > ${now()}`);
  if (!i || i.ps === 'suspended' || (i.solo && i.rel !== 'self')) throw new AppError(404, 'no_invite', 'This invite is no longer valid. Please ask the family to send a new one.', 'यह न्योता अब मान्य नहीं है। परिवार से नया भेजने को कहें।'); return i;
}
/** The link was sent to this phone, so it may show the first name and relation. */
export async function inviteInfo(t: string) { const i = await openInvite(t); return { kid: i.kid, rel: i.rel, name: i.name, by: i.bf || '', phone: '••••••' + i.phone.slice(-4) }; }
/** which = a parent who was invited simply as "parent" says here whether they are the mother or the father. */
export async function acceptInvite(t: string, name: string, pass: string, lang: 'en' | 'hi', net: Net, which?: 'mother' | 'father'): Promise<LoginAnswer> {
  goodPass(pass); const h = await hashPass(pass);
  try {
    return await tx(async () => {
      const i = await openInvite(t), self = i.rel === 'self', n = self ? { first: i.kid, last: i.last } : split(name); if (!n.first) bad('Please write your name', 'कृपया अपना नाम लिखें'); const full = `${n.first} ${n.last || i.last}`.trim(), at = now(), rel: Rel = i.rel === 'parent' && which ? which : i.rel;
      if (!(await exec(sql`UPDATE invite SET status = 'done' WHERE hash = ${sha(t)} AND status = 'sent'`)).n) throw wrong();
      // A login that the team brought in from a file and that nobody has used yet is taken over, not made a second time.
      const w = await one<{ id: number }>(sql`SELECT id FROM member WHERE profile_id = ${i.profile_id} AND phone = ${i.phone} AND rel = ${i.rel} AND status = 'active' AND pass = '' AND last_active = 0 FOR UPDATE`);
      if (w) await exec(sql`UPDATE member SET rel = ${rel}, first = ${n.first}, name = ${full}, pass = ${h}, lang = ${lang}, last_active = ${at} WHERE id = ${w.id}`);
      const m = w || await exec(sql`INSERT INTO member (profile_id, rel, first, name, phone, pass, lang, last_active, created) VALUES (${i.profile_id}, ${rel}, ${n.first}, ${full}, ${i.phone}, ${h}, ${lang}, ${at}, ${at})`);
      const v = { pid: i.profile_id, mid: m.id } as Viewer; await home(v, 'all', 'joined', {}, 'family');
      // Only those hear it who know about the contact: everyone after an interest, otherwise just the side that has talked with this family.
      if (self) for (const c of await all(sql`SELECT IF(c.lo = ${i.profile_id}, c.hi, c.lo) o, EXISTS (SELECT 1 FROM interest z WHERE z.lo = c.lo AND z.hi = c.hi) known, (SELECT GROUP_CONCAT(DISTINCT m.room) FROM message m WHERE m.chat_id = c.id) rooms FROM chat c WHERE c.lo = ${i.profile_id} OR c.hi = ${i.profile_id}`)) {
        const who = new Set((String(c.rooms || '').split(',').filter(x => x && x !== 'all') as Place[]).map(p => readersOf(p, c.o, i.profile_id))); if (c.known || who.size) await tell(c.o, c.known || who.size > 1 ? 'all' : [...who][0], m.id, 'joined', {}, `chat/${code(i.profile_id)}`);
      }
      return { ...await startSession({ member: m.id }, net.client, net.ip, net.ua), code: code(i.profile_id) };
    });
  } catch (e) { if (isDup(e)) bad('This person already has a login on this profile. Please log in.', 'इस व्यक्ति का लॉगिन पहले से है। कृपया लॉगिन करें।', 'already'); throw e; }
}
export { rid };
