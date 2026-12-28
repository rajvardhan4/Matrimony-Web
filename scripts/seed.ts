/* Sample families for this computer only. The same people as in the mockup, with its pictures. Every sample login has the password below. */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, localDb } from './local.ts';
loadEnv(); const { TEST_MODE, UPLOAD_DIR } = await import('../server/env.ts');
if (!TEST_MODE) { console.error('Sample families can be made only on your own computer, never on a live site.'); process.exit(1); }
await localDb();
const SAMPLE_PASSWORD = 'Sample-family-1', ADMIN = { email: 'admin@example.com', password: 'Sample-admin-1' };
const { all, closePool, exec, one, rawFile, sql } = await import('../server/db.ts'), { migrate } = await import('../server/data/migrate.ts'), { squares, wide } = await import('../server/images.ts'), { put, photoFiles } = await import('../server/files.ts');
const { hashPass, rid, DAY, day, now, pair } = await import('../server/util.ts'), { star } = await import('../server/data/own.ts'), { findPlace } = await import('../server/places.ts'), { placeOf, readersOf } = await import('../server/data/access.ts');
const D = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'sample.json'), 'utf8')), IMG = path.resolve(import.meta.dirname, '../../mockup/img'), T = now(), n = (c: string) => +c.slice(2);
const old = await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile`).catch(() => null);
if (old?.n && !process.argv.includes('--reset')) { console.log('There are already families in the local database. To delete them all and start again: npm run db:seed -- --reset'); await closePool(); process.exit(0); }
if (!fs.existsSync(IMG)) { console.error('The sample pictures are missing: ' + IMG); process.exit(1); }
const tables = (await all<{ t: string }>(sql`SELECT table_name t FROM information_schema.tables WHERE table_schema = DATABASE()`)).map(x => x.t);
if (tables.length) await rawFile('SET FOREIGN_KEY_CHECKS=0;\nDROP TABLE IF EXISTS ' + tables.map(t => '`' + t + '`').join(', ') + ';\nSET FOREIGN_KEY_CHECKS=1;\n');
for (const f of ['photo', 'voice', 'chat', 'bio', 'story']) fs.rmSync(path.join(UPLOAD_DIR, f), { recursive: true, force: true });
await migrate();
const pass = await hashPass(SAMPLE_PASSWORD), iso = (s: string) => new Date(s + ' UTC').toISOString().slice(0, 10), mid: Record<string, number> = {};
async function photo(file: string, pid: number, by: number, o: { face?: number; st?: string; main?: number } = {}) {
  const id = rid(), q = await squares(fs.readFileSync(path.join(IMG, file))), size = ['full', 'card', 'face', 'blur'] as const; for (const [i, f] of photoFiles(id).entries()) await put('photo', f, q[size[i]]);
  await exec(sql`INSERT INTO photo (id, profile_id, member_id, by_member, status, is_main, created) VALUES (${id}, ${pid}, ${o.face ?? null}, ${by}, ${o.st || 'ok'}, ${o.main || 0}, ${T - DAY})`);
}
for (const p of D.people) {
  const id = n(p.id), pl = findPlace(p.pob), made = T - p.joined * DAY, st = D.status[p.id] || 'active', wait = D.queue[p.id];
  await exec(sql`INSERT INTO profile (id, status, solo, gender, first, last, created_by, dob, tob, pob, pob_lat, pob_lng, pob_tz, manglik, height, marital, religion, community, gotra, mt, diet, drink, smoke, city, state, country, edu, edu_cat, job, job_cat, income, about, hobbies, father, father_job, mother, mother_job, sibs, native, f_type, f_status, f_value, contact_phone, contact_name, address, verified, flag, last_active, created, approved_at)
    VALUES (${id}, ${st}, ${D.solo[p.id] ? 1 : 0}, ${p.g}, ${p.first}, ${p.sur}, ${p.createdBy}, ${iso(p.dob)}, ${p.tob}, ${pl?.name || p.pob}, ${pl?.lat ?? null}, ${pl?.lng ?? null}, ${pl?.tz ?? null}, ${p.manglik}, ${p.h}, ${p.marital}, 'Hindu', 'Maheshwari', ${p.gotra}, ${p.mt}, ${p.diet}, ${p.drink}, ${p.smoke}, ${p.city}, ${p.state}, ${p.country}, ${p.edu}, ${p.eduCat}, ${p.job}, ${p.jobCat}, ${p.inc}, ${p.about}, ${p.hobbies.join(', ')}, ${`${p.father} ${p.sur}`}, ${p.fJob}, ${`${p.mother} ${p.sur}`}, ${p.mJob}, ${p.sibs}, ${p.native}, ${p.fType}, ${p.fStatus}, ${p.fValue}, ${`+9190000${id}3`}, ${`${p.father} ${p.sur}`}, ${`${p.city}, ${p.state}`}, ${p.ver ? 1 : 0}, ${wait?.flag || ''}, ${T - p.seen * 6e4}, ${wait ? T - wait.t : made}, ${st === 'active' ? made : 0})`);
  await star(id); const c = p.crit; await exec(sql`INSERT INTO criteria (profile_id, a1, a2, h1, h2, marital, gotra, strict, ex, diet, nri, inc) VALUES (${id}, ${c.a1}, ${c.a2}, ${c.h1}, ${c.h2}, ${c.marital.join(',')}, ${c.gotra ? 1 : 0}, ${c.strict ? 1 : 0}, ${c.ex.join(',')}, ${c.diet}, ${c.nri ? 1 : 0}, ${c.inc})`);
  for (const [i, m] of D.members.filter((x: any) => x.pid === p.id).entries()) {
    mid[m.id] = (await exec(sql`INSERT INTO member (profile_id, rel, first, name, phone, pass, status, last_active, created) VALUES (${id}, ${m.rel}, ${m.first}, ${m.name}, ${`+9190000${id}${i + 1}`}, ${pass}, ${D.solo[p.id] && m.rel !== 'self' ? 'closed' : 'active'}, ${T - p.seen * 6e4 - i * 36e5}, ${made})`)).id;
    if (m.rel !== 'self' && fs.existsSync(path.join(IMG, `${p.id}-${m.rel}.jpg`))) await photo(`${p.id}-${m.rel}.jpg`, id, mid[m.id], { face: mid[m.id] });
  }
  const by = mid[p.id + ':self']; await photo(p.id + '.jpg', id, by, { main: wait ? 2 : 1, st: wait ? 'new' : 'ok' }); for (const g of ['g1', 'g2']) if (fs.existsSync(path.join(IMG, p.id + g + '.jpg'))) await photo(p.id + g + '.jpg', id, by); process.stdout.write('.');
}
for (const x of D.photos) await photo(x.pid + '.jpg', n(x.pid), mid[x.by], { st: 'new' });
const chat: Record<string, number> = {};
const chatOf = async (a: string, b: string) => { const { lo, hi } = pair(n(a), n(b)); return chat[lo + '|' + hi] ||= (await exec(sql`INSERT INTO chat (lo, hi, created) VALUES (${lo}, ${hi}, ${T - 10 * DAY})`)).id; };
for (const i of [...D.interests].sort((a, b) => b.t - a.t)) {
  const { lo, hi } = pair(n(i.from), n(i.to)), w = i.wait; await exec(sql`INSERT INTO interest (lo, hi, from_id, to_id, by_member, status, msg, created, answer_by, answered, wait_by, wait_at) VALUES (${lo}, ${hi}, ${n(i.from)}, ${n(i.to)}, ${mid[i.by]}, ${i.status}, ${i.msg}, ${T - i.t}, ${i.rby ? mid[i.rby] : null}, ${i.rby ? T - i.t + 36e5 : null}, ${w ? mid[w.by] : null}, ${w ? T - w.t : null})`);
  if (i.status === 'accepted') await chatOf(i.from, i.to); if (i.status !== 'pending') continue;
  const self = i.by.endsWith(':self'), kid = D.people.find((p: any) => p.id === i.from).first; for (const m of D.members.filter((x: any) => x.pid === i.to && (!D.solo[i.to] || x.rel === 'self'))) await exec(sql`INSERT INTO notif (member_id, by_member, kind, data, route, is_read, created) VALUES (${mid[m.id]}, ${mid[i.by]}, 'in', ${JSON.stringify({ n: self ? '' : kid })}, ${'profile/' + i.from}, ${i.t > DAY ? 1 : 0}, ${T - i.t})`);
  if (w) await exec(sql`INSERT INTO notif (member_id, by_member, kind, data, route, created) VALUES (${mid[i.to + ':self']}, ${mid[w.by]}, 'needok', ${JSON.stringify({ n: D.people.find((p: any) => p.id === i.from).name })}, 'interests', ${T - w.t})`);
}
const side = (by: string) => ({ self: by.endsWith(':self'), pid: n(by.split(':')[0]) });
for (const m of [...D.msgs].sort((a, b) => b.t - a.t)) {
  if (m.kind !== 'text') continue; const c = await chatOf(m.from, m.to), a = n(m.from), b = n(m.to), place = placeOf(side(m.by), b, m.room), r = await exec(sql`INSERT INTO message (chat_id, room, from_id, by_member, kind, text, created) VALUES (${c}, ${place}, ${a}, ${mid[m.by]}, 'text', ${m.text}, ${T - m.t})`);
  for (const x of m.read) { const w = side(x); if (mid[x] && readersOf(place, w.pid, w.pid === a ? b : a) === (w.self ? 'self' : 'elders')) await exec(sql`INSERT INTO read_mark (chat_id, room, member_id, last_id, at) VALUES (${c}, ${place}, ${mid[x]}, ${r.id}, ${T - m.t + 6e5}) ON DUPLICATE KEY UPDATE last_id = ${r.id}, at = ${T - m.t + 6e5}`); }
}
let sun = T + DAY; while (new Date(day(sun)).getUTCDay() !== 0) sun += DAY;
for (const m of D.meets) { const c = await chatOf(m.from, m.to), r = await exec(sql`INSERT INTO meeting (chat_id, room, from_id, to_id, by_member, type, day, time, status, answer_by, created) VALUES (${c}, 'elders', ${n(m.from)}, ${n(m.to)}, ${mid[m.by]}, ${m.type}, ${day(sun)}, '15:30', ${m.status}, ${mid[m.rby]}, ${T - m.t})`); await exec(sql`INSERT INTO message (chat_id, room, from_id, by_member, kind, meet_id, created) VALUES (${c}, 'elders', ${n(m.from)}, ${mid[m.by]}, 'meet', ${r.id}, ${T - m.t})`); }
for (const [p, ks] of Object.entries<any>(D.marks)) for (const [k, l] of Object.entries<any>(ks)) for (const [o, by] of Object.entries<string>(l)) await exec(sql`INSERT INTO mark (profile_id, other_id, kind, by_member, created) VALUES (${n(p)}, ${n(o)}, ${k}, ${mid[by]}, ${T - 2 * DAY})`);
for (const [p, os] of Object.entries<any>(D.votes)) for (const [o, l] of Object.entries<any>(os)) for (const [by, v] of Object.entries<string>(l)) { await exec(sql`INSERT INTO vote (profile_id, other_id, member_id, v, at) VALUES (${n(p)}, ${n(o)}, ${mid[by]}, ${v}, ${T - DAY})`); await exec(sql`INSERT INTO activity (profile_id, by_member, kind, data, route, created) VALUES (${n(p)}, ${mid[by]}, 'vote', ${JSON.stringify({ v, n: D.people.find((x: any) => x.id === o).name })}, ${'profile/' + o}, ${T - DAY})`); }
for (const [p, os] of Object.entries<any>(D.notes)) for (const [o, l] of Object.entries<any>(os)) for (const x of l) await exec(sql`INSERT INTO note (profile_id, other_id, by_member, text, created) VALUES (${n(p)}, ${n(o)}, ${mid[x.by]}, ${x.text}, ${T - x.t})`);
for (const v of D.visits) await exec(sql`INSERT IGNORE INTO visit (member_id, from_id, to_id, at) VALUES (${mid[v.by]}, ${n(v.by.split(':')[0])}, ${n(v.to)}, ${T - v.t})`);
for (const [p, l] of Object.entries<any>(D.saved)) for (const x of l) await exec(sql`INSERT INTO saved_search (profile_id, by_member, name, q, created) VALUES (${n(p)}, ${mid[p + ':self']}, ${x.name}, ${JSON.stringify(x.q)}, ${T - 5 * DAY})`);
for (const x of D.reports) await exec(sql`INSERT INTO report (about_id, by_member, by_profile, reason, note, status, act, created) VALUES (${n(x.about)}, ${mid[x.by]}, ${n(x.by.split(':')[0])}, ${x.reason}, ${x.note || ''}, ${x.status}, ${x.act || ''}, ${T - x.t})`);
for (const x of D.tickets) await exec(sql`INSERT INTO ticket (member_id, kind, text, status, reply, created) VALUES (${mid[x.by]}, ${x.kind}, ${x.text}, ${x.status}, ${x.reply}, ${T - x.t})`);
for (const x of [...D.pays].reverse()) { const m = D.members.find((y: any) => y.id === x.by), paid = x.status === 'paid'; await exec(sql`INSERT INTO payment (profile_id, member_id, who, amount, provider, order_id, pay_id, method, status, created, paid_at) VALUES (${n(x.pid)}, ${mid[x.by]}, ${m.name}, ${x.amt}, 'test', ${'sample_' + x.id}, ${paid ? 'pay_' + x.id : null}, ${x.how.toLowerCase()}, ${x.status}, ${T - x.t}, ${paid ? T - x.t : null})`); if (paid) await exec(sql`UPDATE profile SET premium_until = ${T - x.t + 365 * DAY} WHERE id = ${n(x.pid)}`); }
await exec(sql`UPDATE profile SET premium_until = ${T + 300 * DAY} WHERE id = 1105`);
for (const [i, s] of D.stories.entries()) { const id = rid(); await put('story', id + '.jpg', await wide(fs.readFileSync(path.join(IMG, `couple${i + 1}.jpg`)))); await exec(sql`INSERT INTO story (names, place, text, photo, status, created) VALUES (${s[0]}, ${s[1]}, ${s[2]}, ${id}, 'ok', ${T - (i + 1) * 20 * DAY})`); }
for (const s of D.newStories) await exec(sql`INSERT INTO story (names, place, text, created) VALUES (${s[0]}, ${s[1]}, ${s[2]}, ${T - 36e5})`);
const boss = (await exec(sql`INSERT INTO staff (email, name, pass, created) VALUES (${ADMIN.email}, 'Site Admin', ${await hashPass(ADMIN.password)}, ${T})`)).id;
for (const x of D.news) await exec(sql`INSERT INTO announcement (title, text, aud, staff_id, created) VALUES (${x.title}, ${x.text}, ${x.to}, ${boss}, ${T - x.t})`); await exec(sql`INSERT INTO staff_log (staff_id, text, created) VALUES (${boss}, 'Warned Dev Daga after a report', ${T - 5 * DAY})`);
await closePool();
console.log(`\n${D.people.length} sample families are ready. Mobile numbers: 90000 + the four digits of the Profile ID + 1 (self), 2 (mother) or 3 (father). Example: Ananya 9000010421. The password for all of them, and the admin login, are at the top of scripts/seed.ts.`);
