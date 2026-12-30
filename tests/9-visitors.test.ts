/* Who viewed my profile: ten families are free to see, all of them with Premium. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { closePool } from '../server/db.ts';
import { migrate } from '../server/data/migrate.ts';
import sharp from 'sharp';
import { admin, approve, Person, premium, register } from './kit.ts';
let boss: Person; const M = (o: Record<string, unknown>) => ({ for: 'Son', rel: 'father', me: 'Papa Daga', gender: 'M', dob: '1996-02-11', height: 70, gotra: 'Vatsa', ...o }), ok = (r: { s: number; b: any }) => { assert.equal(r.s, 200, JSON.stringify(r.b)); return r.b; };
before(async () => { await migrate(); boss = await admin(); }); after(closePool);
test('visitors: ten are free, all with Premium, and a notification for each family', async () => {
  const girl = await register({ name: 'Mira Soni', me: 'Asha Soni' }), son = await register(M({ name: 'Dev Soni' })); await approve(boss, girl, son);
  const come: Person[] = []; for (let i = 0; i < 12; i++) come.push(await register(M({ name: `Guest${'abcdefghijkl'[i]} Rathi`, me: `Host${'abcdefghijkl'[i]}` }))); await approve(boss, ...come);
  for (const c of come) { ok(await c.get('profiles/' + girl.code)); ok(await c.get('profiles/' + girl.code)); }
  const l = ok(await girl.get('lists/visitors')); assert.equal(l.list.length, 10); assert.equal(l.hidden, 2); assert.equal(l.total, 12); assert.deepEqual(new Set(l.list.map((x: any) => x.id)), new Set(come.slice(0, 10).map(c => c.code)), 'the first ten');
  const n = (await girl.get('notifs')), v = n.b.list.filter((x: any) => x.kind === 'view'), x = n.b.list.filter((y: any) => y.kind === 'viewx'); assert.equal(v.length, 10, 'one for each family, not for each click'); assert.equal(x.length, 1); assert.equal(x[0].data.c, 2); assert.equal(x[0].by, null); assert.equal(x[0].route, 'matches/visitors');
  for (const c of come.slice(10)) { for (const u of ['notifs', 'lists/visitors', 'home']) { const raw = (await girl.get(u)).raw.toString(); assert.ok(u === 'home' || !raw.includes(c.code), `${u} names a hidden visitor`); } assert.ok(!ok(await girl.get(`profiles/${c.code}/history`)).some((e: any) => e.k === 'visit' && e.w.n.startsWith('Host')), 'history tells it'); }
  assert.ok(ok(await girl.get(`profiles/${come[0].code}/history`)).some((e: any) => e.k === 'visit' && e.w.n.startsWith('Host')));
  await premium(girl); const p = ok(await girl.get('lists/visitors')); assert.equal(p.list.length, 12); assert.equal(p.hidden, 0); assert.ok(ok(await girl.get(`profiles/${come[11].code}/history`)).some((e: any) => e.k === 'visit' && e.w.n.startsWith('Host')));
  await premium(girl, false); assert.equal(ok(await girl.get('lists/visitors')).list.length, 10);
  ok(await son.put('settings', { k: 'visits', v: false })); ok(await son.get('profiles/' + girl.code)); assert.equal(ok(await girl.get('lists/visitors')).total, 12, 'who does not share visits is not counted'); ok(await girl.get('profiles/' + son.code)); assert.ok(!(ok(await son.get('notifs')).list.some((y: any) => y.kind.startsWith('view')))); assert.equal(ok(await son.get('lists/visitors')).total, 0);
});
test('kundali form: the own side is filled in from the profile', async () => {
  const girl = await register({ name: 'Nina Lal' }), man = await register(M({ name: 'Rohit Lahoti' })); await approve(boss, girl, man); ok(await man.patch('own', { tob: '06:05', pob: 'Pune, Maharashtra, India' }));
  const k = ok(await girl.get('kundali')); assert.equal(k.ready, false); assert.equal(k.own.tob, '');
  ok(await girl.patch('own', { tob: '10:20', pob: 'Jaipur, Rajasthan, India' })); const f = ok(await girl.get('kundali')); assert.equal(f.ready, true); assert.equal(f.own.tob.slice(0, 5), '10:20'); assert.equal(f.own.pob, 'Jaipur, Rajasthan, India'); assert.ok(ok(await girl.get('kundali/' + man.code)).total >= 0);
});
test('kundali on a profile: why there is no score, asking for the birth details, and the answer', async () => {
  const B = { tob: '10:20', pob: 'Jaipur, Rajasthan, India' }, girl = await register({ name: 'Gita Soni' }), man = await register(M({ name: 'Mohan Soni' })); const see = async () => ok(await girl.get('profiles/' + man.code)), kinds = async (p: Person, k: string) => ok(await p.get('notifs')).list.filter((x: any) => x.kind === k);
  assert.equal((await girl.post(`profiles/${man.code}/ask-birth`)).s >= 400, true, 'not before approval'); await approve(boss, girl, man);
  assert.equal((await see()).noguna, 'me'); ok(await girl.patch('own', B)); assert.equal((await see()).noguna, 'them'); assert.equal((await see()).askedBirth, false);
  ok(await girl.post(`profiles/${man.code}/ask-birth`)); ok(await girl.post(`profiles/${man.code}/ask-birth`)); assert.equal((await see()).askedBirth, true); const a = await kinds(man, 'ask_birth'); assert.equal(a.length, 1, 'asked once'); assert.equal(a[0].route, 'edit/birth');
  ok(await man.patch('own', { tob: '06:05' })); assert.equal((await kinds(girl, 'birth_add')).length, 0, 'the place is still missing'); ok(await man.patch('own', { pob: 'Pune, Maharashtra, India' })); const d = await kinds(girl, 'birth_add'); assert.equal(d.length, 1); assert.equal(d[0].route, 'kundali/' + man.code);
  const p = await see(); assert.equal(p.noguna, ''); assert.equal(p.askedBirth, false); assert.ok(p.card.guna >= 0); ok(await man.put('settings', { k: 'horo', v: false })); assert.equal((await see()).noguna, 'off'); assert.equal((await girl.post(`profiles/${man.code}/ask-birth`)).s, 403);
});
test('register with time and place of birth gives a kundali at once', async () => {
  const g = await register({ name: 'Tara Soni', extra: { tob: '10:20', pob: 'Bikaner, Rajasthan, India' } }), k = ok(await g.get('kundali')); assert.equal(k.ready, true); assert.equal(k.own.pob, 'Bikaner, Rajasthan, India');
  await assert.rejects(register({ name: 'Tina Soni', extra: { tob: '10:20', pob: 'Nowhereville Xyz' } }), /place of birth/); assert.equal(ok(await (await register({ name: 'Tanu Soni' })).get('kundali')).ready, false);
});
test('photo request: asked once, stays while the photo is checked, and the family that asked is told', async () => {
  const girl = await register({ name: 'Rina Soni' }), man = await register(M({ name: 'Rohan Soni' })); await approve(boss, girl, man); const kinds = async (p: Person, k: string) => ok(await p.get('notifs')).list.filter((x: any) => x.kind === k), asked = async () => ok(await girl.get('profiles/' + man.code)).card.asked;
  ok(await girl.post(`profiles/${man.code}/ask-photo`)); ok(await girl.post(`profiles/${man.code}/ask-photo`)); const a = await kinds(man, 'ask_photo'); assert.equal(a.length, 1); assert.equal(a[0].route, 'photos');
  const pic = await sharp({ create: { width: 600, height: 700, channels: 3, background: '#884422' } }).jpeg().toBuffer(), one = ok(await man.post('photos', pic)).id; assert.equal(await asked(), true, 'not approved yet'); assert.equal((await kinds(girl, 'photo_got')).length, 0);
  ok(await boss.post(`admin/photos/${one}/decide`, { ok: false, note: 'Not clear' })); assert.equal(await asked(), true, 'declined, still open'); const two = ok(await man.post('photos', pic)).id; ok(await boss.post(`admin/photos/${two}/decide`, { ok: true }));
  const g = await kinds(girl, 'photo_got'); assert.equal(g.length, 1); assert.equal(g[0].route, 'profile/' + man.code); assert.equal(await asked(), false); ok(await girl.post(`profiles/${man.code}/ask-photo`)); assert.equal((await kinds(man, 'ask_photo')).length, 1, 'there is a photo now');
});
