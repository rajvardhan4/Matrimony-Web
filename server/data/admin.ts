/* The staff side. Every action writes a line in the staff log, in the same transaction. There is no function here that reads chat messages. */
import { all, and, exec, isDup, one, sql, tx, type Sql } from '../db.ts';
import { AppError, bad, gone } from '../errors.ts';
import { ageOn, checkPass, code, DAY, hashPass, HR, idOf, MIN, monthStart, now, same } from '../util.ts';
import { missing, SETUP_KEY, TEST_MODE } from '../env.ts';
import { read as readFile, folderOk } from '../files.ts';
import { refund as payRefund } from '../services/pay.ts';
import { MARITAL } from '../../lib/lists.ts';
import { log } from './access.ts';
import { goodPass, invite } from './auth.ts';
import { config, setConfig, type Config } from './config.ts';
import { clearLimit, limit } from './limits.ts';
import { migrate, waiting as waitingUpdates } from './migrate.ts';
import { tell, tellMembers } from './notify.ts';
import { demoCount } from './demo.ts';
import { IMPORTED } from './import.ts';
import { NO_CODE } from './auth.ts';
import { answerAsked, staffPhoto } from './photos.ts';
import { people, group, type Who } from './people.ts';
import { till } from './premium.ts';
import { bumpProfiles, endProfile, startSession, type Staff } from './session.ts';
import type { Rel } from '../../lib/lists.ts';

const apic = (id: string | null, size = 'card') => id ? `/api/v1/admin/photos/${id}/${size}` : null;
const PIC = sql`(SELECT f.id FROM photo f WHERE f.profile_id = p.id AND f.member_id IS NULL AND f.status <> 'no' ORDER BY f.is_main DESC, f.created LIMIT 1)`;
/* ---------- log in ---------- */
export async function adminLogin(email: string, pass: string, ip: string, ua: string) {
  const e = email.toLowerCase().trim().slice(0, 160); await limit('admin:' + e, 6, 15 * MIN); await limit('adminip:' + ip, 20, 15 * MIN);
  const s = await one(sql`SELECT id, pass FROM staff WHERE email = ${e} AND active = 1`); if (!await checkPass(pass, s?.pass || '') || !s) throw new AppError(401, 'wrong_login', 'The details do not match');
  await clearLimit('admin:' + e); const t = await startSession({ staff: s.id }, 'admin', ip, ua); await log(s.id, 'Logged in'); return t;
}
export async function createStaff(email: string, name: string, pass: string) { goodPass(pass); if (pass.length < 10) bad('Use at least 10 characters for the admin password'); try { await exec(sql`INSERT INTO staff (email, name, pass, created) VALUES (${email.toLowerCase()}, ${name}, ${await hashPass(pass)}, ${now()})`); } catch (e) { if (isDup(e)) bad('This email already has a staff login'); throw e; } }
/** The one-time setup page: makes the tables and the first admin. It needs ADMIN_SETUP_KEY and stops working for good once an admin exists. */
export async function setupOpen() { if (SETUP_KEY.length < 16) return false; try { return !await one(sql`SELECT 1 x FROM staff LIMIT 1`); } catch (e) { if ((e as { errno?: number }).errno === 1146) return true; throw e; } }
const tries: number[] = [];
export async function setup(key: string, email: string, name: string, pass: string) {
  while (tries.length && tries[0] < now() - 15 * MIN) tries.shift(); if (tries.length >= 8) throw new AppError(429, 'slow_down', 'Too many tries. Please wait 15 minutes.'); tries.push(now()); // the rate table may not exist yet
  if (!await setupOpen() || !same(key, SETUP_KEY)) throw new AppError(403, 'denied', 'The setup key is wrong, or an admin already exists'); goodPass(pass); await migrate(); if (await one(sql`SELECT 1 x FROM staff LIMIT 1`)) throw new AppError(403, 'denied', 'An admin already exists'); await createStaff(email, name, pass);
}
export async function staffPassword(s: Staff, old: string, pass: string) { await limit('spass:' + s.id, 6, 15 * MIN); if (!await checkPass(old, (await one(sql`SELECT pass FROM staff WHERE id = ${s.id}`))!.pass)) throw new AppError(403, 'wrong_password', 'Your password is not correct'); goodPass(pass); if (pass.length < 10) bad('Use at least 10 characters for the admin password'); await exec(sql`UPDATE staff SET pass = ${await hashPass(pass)} WHERE id = ${s.id}`); await exec(sql`DELETE FROM session WHERE staff_id = ${s.id} AND hash <> ${s.hash}`); await log(s.id, 'Changed the admin password'); }

/* ---------- dashboard ---------- */
const n1 = async (s: Sql) => Number((await one<{ n: number }>(s))!.n || 0);
export async function badges() { const [p, f, s, r, t] = [await n1(sql`SELECT COUNT(*) n FROM profile WHERE status = 'review'`), await n1(sql`SELECT COUNT(*) n FROM photo f JOIN profile p ON p.id = f.profile_id WHERE f.status = 'new' AND p.status <> 'review'`), await n1(sql`SELECT COUNT(*) n FROM story WHERE status = 'new'`), await n1(sql`SELECT COUNT(*) n FROM report WHERE status = 'open'`), await n1(sql`SELECT COUNT(*) n FROM ticket WHERE status = 'open'`)]; return { profiles: p, photos: f, stories: s, reports: r, tickets: t }; }
export async function dashboard() {
  const b = await badges(), t = now(); return { badge: b, members: await n1(sql`SELECT COUNT(*) n FROM profile WHERE status = 'active'`), joined: await n1(sql`SELECT COUNT(*) n FROM profile WHERE created > ${t - 7 * DAY}`), premium: await n1(sql`SELECT COUNT(*) n FROM profile WHERE premium_until > ${t}`), income: await n1(sql`SELECT IFNULL(SUM(amount), 0) n FROM payment WHERE status = 'paid' AND paid_at >= ${monthStart()}`), queue: (await queue()).slice(0, 4), reports: (await reports()).filter(r => r.st === 'open').slice(0, 3), log: await staffLog(5), missing: TEST_MODE ? [] : missing(), folder: await folderOk(), updates: await waitingUpdates() };
}
export const staffLog = async (n = 100) => (await all(sql`SELECT l.text, l.created t, s.name FROM staff_log l JOIN staff s ON s.id = l.staff_id ORDER BY l.id DESC LIMIT ${n}`)) as { text: string; t: number; name: string }[];

/* ---------- approvals ---------- */
export async function queue() {
  return (await all(sql`SELECT p.*, ${PIC} pic, (SELECT COUNT(*) FROM profile q WHERE q.id <> p.id AND q.dob = p.dob AND q.last = p.last AND q.first = p.first) twin FROM profile p WHERE p.status = 'review' ORDER BY p.created LIMIT 100`)).map(p => ({ id: code(p.id), name: `${p.first} ${p.last}`, age: ageOn(p.dob), h: p.height as number, city: p.city as string, job: p.job as string, by: p.created_by as string, t: p.created as number, pic: apic(p.pic), flag: [p.flag === IMPORTED ? 'Imported, the mobile number is not verified yet' : p.flag === NO_CODE ? 'Registered without an SMS code. Call the number before you approve' : '', p.twin ? 'Another profile has the same name and birth date' : '', !p.pic ? 'No photo yet' : '', /\d{8,}|@|https?:/i.test(p.about || '') ? 'Phone number, email or link in “About”' : ''].filter(Boolean).join('. ') }));
}
/** Approving a profile also approves the photos that came with it, because staff sees them together. */
export async function decide(s: Staff, id: string, ok: boolean, note: string) {
  await tx(async () => {
    const p = await one(sql`SELECT id, status, first, last FROM profile WHERE id = ${idOf(id)} FOR UPDATE`); if (!p) return gone('Profile not found'); if (!['review', 'rejected'].includes(p.status)) bad('This profile was already checked'); const t = now();
    await exec(sql`UPDATE profile SET status = ${ok ? 'active' : 'rejected'}, review_note = ${ok ? '' : note}, approved_at = ${ok ? t : 0} WHERE id = ${p.id}`);
    if (ok) { const f = await exec(sql`UPDATE photo SET status = 'ok', checked = ${t} WHERE profile_id = ${p.id} AND status = 'new'`); if (f.n) await exec(sql`UPDATE profile SET photo_at = ${t} WHERE id = ${p.id}`); }
    await tell(p.id, 'all', null, ok ? 'live' : 'sent_back', ok ? {} : { text: note }, ok ? '' : 'edit'); await log(s.id, `${ok ? 'Approved' : 'Sent back'} the profile of ${p.first} ${p.last} (${code(p.id)})`); await bumpProfiles([p.id]);
  });
}
export async function photoQueue() {
  const l = await all(sql`SELECT f.id, f.member_id mem, f.by_member b, f.created t, p.id pid, p.first, p.last, m.name mname FROM photo f JOIN profile p ON p.id = f.profile_id LEFT JOIN member m ON m.id = f.member_id WHERE f.status = 'new' AND p.status <> 'review' ORDER BY f.created LIMIT 100`), w = await people(0, l.map(x => x.b));
  return l.map(x => ({ id: x.id as string, pic: apic(x.id, 'card')!, full: apic(x.id, 'full')!, name: (x.mname || `${x.first} ${x.last}`) as string, face: !!x.mem, pid: code(x.pid), by: w.get(x.b) || null, t: x.t as number }));
}
export async function addPhoto(s: Staff, id: string, data: Buffer) {
  const p = await one(sql`SELECT id, first, last FROM profile WHERE id = ${idOf(id)}`); if (!p) return gone('Profile not found'); await staffPhoto(p.id, data); await tell(p.id, 'all', null, 'photo_team', {}, 'photos'); await log(s.id, `Added a photo of ${p.first} ${p.last} (${code(p.id)})`);
}
export async function decidePhoto(s: Staff, id: string, ok: boolean, note: string) {
  await tx(async () => { const f = await one(sql`SELECT f.*, p.first, p.last, m.rel mrel FROM photo f JOIN profile p ON p.id = f.profile_id LEFT JOIN member m ON m.id = f.member_id WHERE f.id = ${id} FOR UPDATE`); if (!f) return gone('This photo was removed by the family'); const t = now(); await exec(sql`UPDATE photo SET status = ${ok ? 'ok' : 'no'}, note = ${ok ? '' : note}, checked = ${t} WHERE id = ${id}`); if (ok && !f.member_id) await exec(sql`UPDATE profile SET photo_at = ${t} WHERE id = ${f.profile_id}`); if (ok && !f.member_id) await answerAsked(f.profile_id); if (f.member_id) await tellMembers([f.member_id], null, ok ? 'photo_ok' : 'photo_no', {}, 'family'); else await tell(f.profile_id, 'all', null, ok ? 'photo_ok' : 'photo_no', {}, 'photos'); await log(s.id, `${ok ? 'Approved' : 'Declined'} a photo of ${f.first} ${f.last} (${code(f.profile_id)})`); await bumpProfiles([f.profile_id]); });
}
export const storyQueue = async (all1 = false) => (await all(sql`SELECT id, names, place, text, photo, status st, created t FROM story ${all1 ? sql`` : sql`WHERE status = 'new'`} ORDER BY status = 'new' DESC, id DESC LIMIT 100`)).map(x => ({ id: x.id as number, names: x.names as string, place: x.place as string, text: x.text as string, st: x.st as string, t: x.t as number, pic: x.photo ? `/api/v1/admin/stories/${x.id}/photo` : null }));
export async function decideStory(s: Staff, id: number, ok: boolean) { await tx(async () => { const x = await one(sql`SELECT * FROM story WHERE id = ${id} FOR UPDATE`); if (!x) return gone('Story not found'); await exec(sql`UPDATE story SET status = ${ok ? 'ok' : 'no'} WHERE id = ${id}`); if (x.profile_id) await tell(x.profile_id, 'all', null, ok ? 'story_ok' : 'story_no', {}, 'stories'); await log(s.id, `${ok ? 'Published' : 'Declined'} the story of ${x.names}`); }); }

/* ---------- members ---------- */
export async function members(q: string, f: string, page: number) {
  const w: Sql[] = [], t = q.trim(), id = idOf(t); if (t) { const l = '%' + t.replace(/[\\%_]/g, c => '\\' + c) + '%'; w.push(id ? sql`p.id = ${id}` : sql`(CONCAT(p.first, ' ', p.last) LIKE ${l} OR p.city LIKE ${l} OR EXISTS (SELECT 1 FROM member m WHERE m.profile_id = p.id AND m.phone LIKE ${l}))`); }
  if (f === 'premium') w.push(sql`p.premium_until > ${now()}`); else if (['active', 'review', 'suspended', 'rejected'].includes(f)) w.push(sql`p.status = ${f}`);
  const total = await n1(sql`SELECT COUNT(*) n FROM profile p WHERE ${and(w)}`), l = await all(sql`SELECT p.*, ${PIC} pic, (SELECT COUNT(*) FROM member m WHERE m.profile_id = p.id AND m.status = 'active') logins FROM profile p WHERE ${and(w)} ORDER BY p.created DESC, p.id DESC LIMIT 30 OFFSET ${page * 30}`);
  return { total, page, list: l.map(p => ({ id: code(p.id), name: `${p.first} ${p.last}`, age: ageOn(p.dob), job: p.job as string, city: p.city as string, st: p.status as string, prem: p.premium_until > now(), logins: p.logins as number, solo: !!p.solo, pic: apic(p.pic, 'face') })) };
}
/** Nobody in the family has ever logged in. Only then may the team hand out a login: afterwards the profile and its chats belong to the family alone. */
const unused = (m: Record<string, any>[]) => m.length === 1 && m[0].status === 'active' && !!m[0].phone && !m[0].pass && !m[0].la;
/** For profiles from a CSV file: a link with which the family chooses its own password, without an SMS. It works once, for 14 days, and a new one ends the old one. */
export async function loginLink(s: Staff, id: string) {
  return tx(async () => {
    const p = await one(sql`SELECT id, first, last, status FROM profile WHERE id = ${idOf(id)} FOR UPDATE`); if (!p) return gone('Profile not found'); if (p.status === 'suspended') bad('This profile is suspended. Restore it first.');
    const m = await all(sql`SELECT rel, name, phone, status, pass, last_active la FROM member WHERE profile_id = ${p.id} AND status <> 'removed' FOR UPDATE`); if (!unused(m)) bad('This family has already logged in. They can use “Forgot password” if they need a new one.', undefined, 'already');
    const link = await invite(p.id, null, m[0].rel, m[0].name, m[0].phone, '', false); await log(s.id, `Made a login link for ${p.first} ${p.last} (${code(p.id)})`); return { link, who: m[0].name as string, phone: m[0].phone as string };
  });
}
export async function member(id: string) {
  const p = await one(sql`SELECT p.*, ${PIC} pic FROM profile p WHERE p.id = ${idOf(id)}`); if (!p) return gone('Profile not found');
  const m = await all(sql`SELECT id, rel, name, phone, status, pass, last_active la FROM member WHERE profile_id = ${p.id} AND status <> 'removed' ORDER BY FIELD(rel, 'self', 'parent', 'mother', 'father', 'brother', 'sister', 'other'), id`), i = (await one(sql`SELECT COUNT(*) n, IFNULL(SUM(status = 'accepted'), 0) ok FROM interest WHERE lo = ${p.id} OR hi = ${p.id}`))!, r = await all(sql`SELECT reason, status st, act FROM report WHERE about_id = ${p.id} ORDER BY id DESC`), ph = await all(sql`SELECT id, status st, member_id mem FROM photo WHERE profile_id = ${p.id} ORDER BY created`);
  return { id: code(p.id), name: `${p.first} ${p.last}`, first: p.first as string, last: p.last as string, gender: p.gender as string, by: p.created_by as string, st: p.status as string, note: p.review_note as string, pic: apic(p.pic), prem: p.premium_until > now(), until: p.premium_until as number, solo: !!p.solo, canLink: p.status !== 'suspended' && unused(m), ver: !!p.verified, created: p.created as number, dob: p.dob as string, age: ageOn(p.dob), pob: p.pob as string, edu: p.edu as string, job: p.job as string, inc: p.income as number, city: p.city as string, state: p.state as string, marital: p.marital as string, about: String(p.about || ''), father: p.father as string, mother: p.mother as string, religion: p.religion as string, community: p.community as string, gotra: p.gotra as string, phone: p.contact_phone as string,
    logins: m.map(x => ({ id: x.id as number, name: x.name as string, r: group(x.rel as Rel), phone: x.phone as string, closed: x.status === 'closed', active: x.la as number })), interests: Number(i.n), accepted: Number(i.ok), reports: r as { reason: string; st: string; act: string }[], photos: ph.map(x => ({ id: x.id as string, url: apic(x.id)!, st: x.st as string, face: !!x.mem })) };
}
export async function suspend(s: Staff, id: string, on: boolean) {
  await tx(async () => { const p = await one(sql`SELECT id, first, last, status FROM profile WHERE id = ${idOf(id)} FOR UPDATE`); if (!p) return gone('Profile not found'); if (on === (p.status === 'suspended')) return; await exec(sql`UPDATE profile SET status = ${on ? 'suspended' : 'active'}, approved_at = IF(approved_at = 0, ${now()}, approved_at) WHERE id = ${p.id}`); if (on) await endProfile(p.id); await log(s.id, `${on ? 'Suspended' : 'Restored'} ${p.first} ${p.last} (${code(p.id)})`); await touchPartners(p.id); });
}
const touchPartners = async (pid: number) => { const o = (await all<{ o: number }>(sql`SELECT IF(lo = ${pid}, hi, lo) o FROM interest WHERE lo = ${pid} OR hi = ${pid} UNION SELECT IF(lo = ${pid}, hi, lo) FROM chat WHERE lo = ${pid} OR hi = ${pid}`)).map(x => x.o); await bumpProfiles([pid, ...o]); };
export async function givePremium(s: Staff, id: string, days: number) {
  await tx(async () => { const p = await one(sql`SELECT id, first, last FROM profile WHERE id = ${idOf(id)} FOR UPDATE`); if (!p) return gone('Profile not found'); const t = now(); await exec(days ? sql`UPDATE profile SET premium_until = GREATEST(premium_until, ${t}) + ${days * DAY} WHERE id = ${p.id}` : sql`UPDATE profile SET premium_until = 0 WHERE id = ${p.id}`); await tell(p.id, 'all', null, days ? 'prem_on' : 'prem_off', days ? { till: till((await one(sql`SELECT premium_until u FROM profile WHERE id = ${p.id}`))!.u) } : {}, 'plan'); await log(s.id, `${days ? 'Gave' : 'Removed'} Premium for ${p.first} ${p.last} (${code(p.id)})${days ? `, ${days} days` : ''}`); await bumpProfiles([p.id]); });
}
/** Name, gender and marital status are changed only here, after an ID check. */
export async function correct(s: Staff, id: string, d: { first: string; last: string; gender: 'M' | 'F'; marital: string; ver: boolean }) {
  if (!MARITAL.includes(d.marital as never)) bad('Please choose the marital status'); await tx(async () => { const p = await one(sql`SELECT * FROM profile WHERE id = ${idOf(id)} FOR UPDATE`); if (!p) return gone('Profile not found'); if (ageOn(p.dob) < (d.gender === 'F' ? 18 : 21)) bad('Women must be 18 and men 21 or older');
    const ch = [p.first !== d.first || p.last !== d.last ? `name to ${d.first} ${d.last}` : '', p.gender !== d.gender ? `gender to ${d.gender}` : '', p.marital !== d.marital ? `marital status to ${d.marital}` : '', !!p.verified !== d.ver ? (d.ver ? 'ID check done' : 'ID check removed') : ''].filter(Boolean); if (!ch.length) return;
    await exec(sql`UPDATE profile SET first = ${d.first}, last = ${d.last}, gender = ${d.gender}, marital = ${d.marital}, verified = ${d.ver} WHERE id = ${p.id}`); await exec(sql`UPDATE member SET first = ${d.first}, name = ${`${d.first} ${d.last}`} WHERE profile_id = ${p.id} AND rel = 'self'`); await tell(p.id, 'all', null, 'account', {}, 'profile/' + code(p.id)); await log(s.id, `Changed ${code(p.id)}: ${ch.join(', ')}`); await bumpProfiles([p.id]); });
}

/* ---------- reports, payments, support, announcements ---------- */
export async function reports() {
  const l = await all(sql`SELECT r.*, p.first, p.last, p.city, p.status ps, ${PIC} pic FROM report r JOIN profile p ON p.id = r.about_id ORDER BY r.status = 'open' DESC, r.created DESC LIMIT 100`), w = await people(0, l.map(x => x.by_member));
  return l.map(x => ({ id: x.id as number, about: code(x.about_id), name: `${x.first} ${x.last}`, city: x.city as string, pic: apic(x.pic, 'face'), reason: x.reason as string, note: x.note as string, by: w.get(x.by_member) || null, st: x.status as string, act: x.act as string, t: x.created as number }));
}
export async function act(s: Staff, id: number, a: 'Warned' | 'Suspended' | 'Closed') {
  await tx(async () => { const r = await one(sql`SELECT r.*, p.first, p.last FROM report r JOIN profile p ON p.id = r.about_id WHERE r.id = ${id} FOR UPDATE`); if (!r) return gone('Report not found'); if (r.status !== 'open') bad('This report is already closed'); await exec(sql`UPDATE report SET status = 'closed', act = ${a} WHERE id = ${id}`);
    if (a === 'Suspended') await suspend(s, code(r.about_id), true); if (a === 'Warned') await tell(r.about_id, 'all', null, 'warn', {}, 'help'); await tellMembers([r.by_member], null, 'report_done', { n: r.first }, 'notifs'); await log(s.id, a === 'Closed' ? `Closed the report about ${r.first} ${r.last}` : `${a} ${r.first} ${r.last} after a report`); });
}
export async function payments(page: number) {
  const l = await all(sql`SELECT y.*, p.first, p.last, ${PIC} pic, m.rel FROM payment y LEFT JOIN profile p ON p.id = y.profile_id LEFT JOIN member m ON m.id = y.member_id WHERE y.status <> 'created' ORDER BY y.id DESC LIMIT 30 OFFSET ${page * 30}`);
  return { total: await n1(sql`SELECT COUNT(*) n FROM payment WHERE status <> 'created'`), page, paid: await n1(sql`SELECT COUNT(*) n FROM payment WHERE status = 'paid' AND paid_at > ${now() - 30 * DAY}`), list: l.map(x => ({ id: x.id as number, pid: code(x.profile_id), name: x.first ? `${x.first} ${x.last}` : 'Deleted profile', gone: !x.first, pic: apic(x.pic, 'face'), who: x.who as string, r: x.rel ? group(x.rel as Rel) : null, how: x.method as string, amt: x.amount as number, st: x.status as string, t: (x.paid_at || x.created) as number })) };
}
/** First marked as "refunding", so a second click can never send the money twice. */
export async function refund(s: Staff, id: number) {
  const p = await one(sql`SELECT * FROM payment WHERE id = ${id}`); if (!p?.pay_id) return gone('Payment not found'); if (!(await exec(sql`UPDATE payment SET status = 'refunding' WHERE id = ${id} AND status = 'paid'`)).n) bad('This payment was already refunded');
  try { await payRefund(p.pay_id, p.amount); } catch (e) { await exec(sql`UPDATE payment SET status = 'paid' WHERE id = ${id} AND status = 'refunding'`); throw e; }
  await tx(async () => { await exec(sql`UPDATE payment SET status = 'refunded' WHERE id = ${id}`); await exec(sql`UPDATE profile SET premium_until = GREATEST(0, CAST(premium_until AS SIGNED) - ${p.days * DAY}) WHERE id = ${p.profile_id}`); if (await one(sql`SELECT 1 x FROM profile WHERE id = ${p.profile_id}`)) { await tell(p.profile_id, 'all', null, 'prem_off', {}, 'plan'); await bumpProfiles([p.profile_id]); } await log(s.id, `Refunded ₹${p.amount.toLocaleString('en-IN')} to ${p.who} (${code(p.profile_id)})`); });
}
export async function supportList() { const l = await all(sql`SELECT * FROM ticket ORDER BY status = 'open' DESC, id DESC LIMIT 100`), w = await people(0, l.map(x => x.member_id)); return l.map(x => ({ id: x.id as number, by: w.get(x.member_id) as Who, kind: x.kind as string, text: x.text as string, st: x.status as string, reply: x.reply as string, t: x.created as number })); }
export async function reply(s: Staff, id: number, text: string) { await tx(async () => { const x = await one(sql`SELECT t.*, m.name FROM ticket t JOIN member m ON m.id = t.member_id WHERE t.id = ${id} FOR UPDATE`); if (!x) return gone('Not found'); if (x.status !== 'open') bad('This was already answered'); await exec(sql`UPDATE ticket SET status = 'closed', reply = ${text} WHERE id = ${id}`); await tellMembers([x.member_id], null, 'reply', { text: text.slice(0, 600) }, 'help'); await log(s.id, `Replied to ${x.name}`); }); }
export const news = async () => (await all(sql`SELECT id, title, text, aud, created t FROM announcement ORDER BY id DESC LIMIT 30`)) as { id: number; title: string; text: string; aud: string; t: number }[];
export async function announce(s: Staff, d: { title: string; text: string; aud: string }) {
  await limit('news:' + s.id, 10, HR); return tx(async () => { await exec(sql`INSERT INTO announcement (title, text, aud, staff_id, created) VALUES (${d.title}, ${d.text}, ${d.aud}, ${s.id}, ${now()})`); const t = now(), to = sql`FROM member m JOIN profile p ON p.id = m.profile_id WHERE m.status = 'active' AND p.status <> 'suspended' AND (p.solo = 0 OR m.rel = 'self') ${d.aud === 'Premium members' ? sql`AND p.premium_until > ${t}` : d.aud === 'Free members' ? sql`AND p.premium_until <= ${t}` : sql``}`;
    const r = await exec(sql`INSERT INTO notif (member_id, kind, data, route, created) SELECT m.id, 'news', ${JSON.stringify({ title: d.title, text: d.text })}, 'notifs', ${t} ${to}`); await exec(sql`UPDATE member m JOIN profile p ON p.id = m.profile_id SET m.pulse = m.pulse + 1 WHERE m.status = 'active'`); await log(s.id, `Announced “${d.title}” to ${d.aud.toLowerCase()}`); return { n: r.n }; });
}

/* ---------- settings ---------- */
export async function adminSettings() { return { cfg: await config(), missing: missing(), test: TEST_MODE, updates: await waitingUpdates(), folder: await folderOk(), demo: await demoCount(), log: await staffLog(100) }; }
export async function saveSetting(s: Staff, k: keyof Config, v: unknown, words: string) { await tx(async () => { await setConfig(k, v); await exec(sql`UPDATE member SET pulse = pulse + 1 WHERE status = 'active'`); await log(s.id, words); }); }
export async function update(s: Staff) { const n = await migrate(); await log(s.id, `Updated the database (${n} step${n === 1 ? '' : 's'})`); return { n }; }
export async function adminPhoto(id: string, size: 'full' | 'card' | 'face') { if (!await one(sql`SELECT 1 x FROM photo WHERE id = ${id}`)) return gone('Photo not found'); return readFile('photo', `${id}.${size}.jpg`); }
