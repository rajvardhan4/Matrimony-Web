/* Before our team has approved a family: a few profiles are open, of all others the server sends a blurred photo and a few numbers. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { closePool, exec, one, sql } from '../server/db.ts';
import { migrate } from '../server/data/migrate.ts';
import { admin, approve, join, Person, picture, premium, register } from './kit.ts';
const ok = (r: { s: number; b: any }, m = '') => { assert.equal(r.s, 200, m + ' ' + JSON.stringify(r.b)); return r.b; }, no = (r: { s: number; b: any }, s: number, code: string) => { assert.equal(r.s, s, JSON.stringify(r.b)); assert.equal(r.b.error.code, code); };
let boss: Person, me: Person, kid: Person; const men: Person[] = [], shots: string[][] = [], NAMES = ['Aarav Zmundra', 'Kunal Zdaga', 'Harsh Zbangar', 'Dev Zloya', 'Nikhil Zsoni', 'Rohan Zkabra', 'Yash Zbajaj'], CITY = ['Pune', 'Surat', 'Indore', 'Nagpur', 'Kota', 'Ajmer', 'Udaipur'];
const hidden = (i: number) => [NAMES[i].split(' ')[1], 'Papa' + i, 'College' + i, 'Firm' + i, 'Work' + i, 'About' + i, 'Gotra' + i, 'Samaj' + i, CITY[i], 'Ma' + i];
before(async () => {
  await migrate(); boss = await admin(); me = await register(); kid = await join(me, 'self', ''); ok(await me.patch('own', { tob: '06:05', pob: 'Pune, Maharashtra, India' }));
  for (const [i, name] of NAMES.entries()) men.push(await register({ for: 'Son', rel: 'father', me: `Papa${i} Z`, name, gender: 'M', dob: `199${i % 5 + 3}-02-11`, height: 70, gotra: 'Gotra' + i, community: 'Samaj' + i, city: CITY[i], state: 'Rajasthan', edu: 'College' + i, job: 'Work' + i }));
  await Promise.all(men.map((m, i) => m.patch('own', { about: `About${i} is a kind man from a good family.`, employer: 'Firm' + i, college: 'College' + i, father: 'Papa' + i, mother: 'Ma' + i, tob: '10:20', pob: 'Jaipur, Rajasthan, India' }).then(r => ok(r))));
  for (const [i, m] of men.entries()) if (i !== 5) { shots[i] = []; for (const c of ['#335577', '#773355']) { const id = ok(await m.post('photos', await picture(c))).id; await exec(sql`UPDATE photo SET status = 'ok' WHERE id = ${id}`); shots[i].push(id); } }
}); after(closePool);
const partner = async (p = me) => ok(await p.get('lists/partner')).list as any[], open = async () => (await partner()).filter(c => !c.locked).map(c => c.id).sort();

test('the first profiles are chosen once, and free places are filled later', async () => {
  await approve(boss, men[0], men[1]); assert.deepEqual(await open(), [men[0].code, men[1].code].sort()); await approve(boss, ...men.slice(2)); const o = await open(); assert.equal(o.length, 3); assert.ok(o.includes(men[0].code) && o.includes(men[1].code)); assert.equal((await partner()).length, 7);
});
test('open ones come first, the others carry no name, no work, no family and no clear photo', async () => {
  const l = await partner(); assert.deepEqual(l.map(c => c.locked), [false, false, false, true, true, true, true]); for (const c of l.slice(3)) { assert.equal(c.name, c.id); assert.equal(c.state + c.job + c.edu + c.community + c.gotra + c.fam + c.fjob + c.marital, ''); assert.equal(c.city, 'Rajasthan'); assert.equal(c.guna, null); assert.equal(c.blur, true); assert.ok(c.age > 20 && c.h === 70 && c.pct >= 30); }
  const shut = l.filter(c => c.locked).map(c => men.findIndex(m => m.code === c.id)), ids = l.map(c => c.id).join(',');
  for (const p of [me, kid]) for (const [m, u, b] of [['GET', 'home'], ['GET', 'lists/partner'], ['GET', 'lists/partner?sort=new'], ['GET', 'lists/partner?sort=active'], ['GET', 'lists/recent'], ['GET', 'lists/newphoto'], ['GET', 'lists/reverse'], ['GET', 'lists/daily'], ['GET', 'lists/visitors'], ['GET', `compare?ids=${ids.split(',').slice(3, 6)}`], ['GET', 'kundali'], ['GET', 'notifs'], ['GET', 'me'], ['GET', 'chats'], ['GET', 'meets'], ['POST', 'search', { q: {} }], ['POST', 'search', { q: { city: CITY[shut[0]] } }], ['POST', 'search', { q: { text: l[3].id } }]] as [string, string, unknown?][]) { const r = await p.go(m, u, b), s = r.raw.toString(); ok(r, u); for (const i of shut) for (const w of hidden(i)) assert.ok(!s.includes(w), `${u} tells ${w}`); }
  const h = ok(await me.get('home')).match; assert.equal(h.length, 6); assert.deepEqual(h.map((c: any) => c.locked), [false, false, false, true, true, true]);
});
test('a closed profile answers on no other way either', async () => {
  const l = await partner(), c = l.find(x => x.locked && x.pic), i = men.findIndex(m => m.code === c.id), P = c.id; await premium(me); // Premium does not open it
  for (const u of [`profiles/${P}`, `profiles/${P}/history`, `profiles/${P}/notes`, `profiles/${P}/contact`, `profiles/${P}/biodata.pdf`, `chats/${P}`, `chats/${P}?room=family`, `kundali/${P}`]) { const r = await me.get(u); no(r, 403, 'locked'); for (const w of hidden(i)) assert.ok(!r.raw.includes(w)); }
  for (const [u, b] of [['mark', { k: 'fav', on: true }], ['vote', { v: 'yes' }], ['notes', { text: 'x' }], ['share', {}], ['report', { reason: 'Asked for money', note: '' }]] as const) no(await me.post(`profiles/${P}/${u}`, b), 403, 'locked'); no(await me.post('interests', { to: P }), 403, 'in_review'); no(await me.post(`chats/${P}/messages`, { room: 'person', text: 'hi' }), 403, 'in_review'); no(await me.post(`chats/${P}/files?room=person&name=a`, await picture()), 403, 'in_review'); no(await me.post(`profiles/${P}/contact`), 403, 'in_review'); await premium(me, false);
  const blur = await me.get(`photos/${shots[i][0]}/card`), first = c.pic.split('/').at(-2) as string, w = async (id: string, size: string) => (await sharp((await me.get(`photos/${id}/${size}`)).raw).metadata()).width; assert.equal(first === shots[i][0] || first === shots[i][1], true); for (const s of ['full', 'card', 'face']) assert.equal(await w(first, s), 240, 'always the blurred file'); assert.equal((await me.get(`photos/${shots[i].find(x => x !== first)}/full`)).s, 404); assert.ok([200, 404].includes(blur.s));
});
test('the open ones show everything, but writing waits for the approval', async () => {
  const o = (await open())[0], i = men.findIndex(m => m.code === o), r = await me.get('profiles/' + o); ok(r); for (const w of [CITY[i], 'About' + i, 'Work' + i, 'Papa' + i]) assert.ok(r.raw.includes(w), w); ok(await me.get(`profiles/${o}/history`)); assert.ok(ok(await me.get('kundali')).best.every((c: any) => !c.locked)); no(await me.post('interests', { to: o }), 403, 'in_review'); no(await me.post(`profiles/${o}/contact`), 403, 'in_review'); no(await me.post(`profiles/${o}/ask-photo`), 403, 'in_review');
  assert.ok(!(await men[i].get('lists/visitors')).raw.includes(me.code), 'they do not see a family that is still being checked');
});
test('nothing opens more than the first few: wishes, names, blocking', async () => {
  const a = await open(), shut = (await partner()).filter(c => c.locked).map(c => men.findIndex(m => m.code === c.id)), i = shut[0]; ok(await me.put('criteria', { a1: 18, a2: 60, h1: 48, h2: 84, marital: [], gotra: false, strict: true, ex: [], diet: 'Any', religion: 'Any', community: 'Samaj' + i, nri: true, inc: 0 })); const l = await partner(); assert.deepEqual(l.map(c => [c.id, c.locked]), [[men[i].code, true]]); ok(await me.put('criteria', { a1: 18, a2: 60, h1: 48, h2: 84, marital: [], gotra: false, strict: false, ex: [], diet: 'Any', religion: 'Any', community: '', nri: true, inc: 0 })); assert.deepEqual(await open(), a);
  const find = async (text: string) => ok(await me.post('search', { q: { text } })).list; for (const t of [NAMES[i], NAMES[i].split(' ')[0], NAMES[i].split(' ')[1]]) assert.equal((await find(t)).length, 0, t); assert.deepEqual((await find(men[i].code)).map((c: any) => c.locked), [true]); const k = men.findIndex(m => m.code === a[0]); assert.deepEqual((await find(NAMES[k].split(' ')[0])).map((c: any) => c.id), [a[0]]);
  ok(await me.post(`profiles/${a[0]}/mark`, { k: 'block', on: true })); assert.deepEqual(await open(), a.slice(1)); assert.equal((await partner()).filter(c => c.locked).length, 4); ok(await me.post(`profiles/${a[0]}/mark`, { k: 'block', on: false })); assert.deepEqual(await open(), a);
  await Promise.all(Array.from({ length: 6 }, () => me.get('home'))); assert.equal((await one<{ p: string }>(sql`SELECT peek p FROM profile WHERE id = ${+me.code.slice(2)}`))!.p.split(',').length, 3);
});
test('a family that was sent back sees the same, and after the approval everything is open', async () => {
  const a = await open(); ok(await boss.post(`admin/members/${me.code}/decide`, { ok: false, note: 'Please add your work' })); assert.deepEqual(await open(), a); ok(await me.patch('own', { job: 'Teacher' })); assert.deepEqual(await open(), a);
  await approve(boss, me); const l = await partner(); assert.equal(l.length, 7); assert.ok(l.every(c => !c.locked && c.name !== c.id && c.city)); const c = l.find(x => x.pic && !a.includes(x.id)), i = men.findIndex(m => m.code === c.id); ok(await me.get('profiles/' + c.id)); assert.equal((await sharp((await me.get(`photos/${c.pic.split('/').at(-2)}/card`)).raw).metadata()).width, 480); assert.ok(!c.pic.includes('v=b'), 'a new address, so the blurred copy in the browser is not used again'); assert.equal((await me.post('search', { q: { text: NAMES[i].split(' ')[0] } })).b.list.length, 1); ok(await me.post('interests', { to: c.id }));
  assert.match(ok(await kid.get('notifs')).list.find((n: any) => n.kind === 'live') ? 'yes' : 'no', /yes/);
});
test('families that already talked stay open for each other', async () => {
  const c = (await partner()).find(x => x.i), i = men.findIndex(m => m.code === c.id); await exec(sql`UPDATE profile SET status = 'review', peek = '' WHERE id = ${+me.code.slice(2)}`); await exec(sql`UPDATE session SET at = at`).catch(() => { }); const l = await partner(kid); assert.equal(l.find(x => x.id === men[i].code)?.locked ?? false, false); ok(await kid.get('profiles/' + men[i].code)); assert.equal(l.filter(x => !x.locked && x.id !== men[i].code).length, 3);
});
