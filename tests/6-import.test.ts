/* Staff brings profiles in from a CSV file. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { all, closePool, exec, one, sql } from '../server/db.ts';
import { migrate } from '../server/data/migrate.ts';
import { csvRows, csvText } from '../server/csv.ts';
import { dateIn, readSheet, sample } from '../server/importrows.ts';
import { admin, approve, otpOf, PASS, Person, picture, register } from './kit.ts';
let boss: Person, mem: Person; const ok = (r: { s: number; b: any }) => { assert.equal(r.s, 200, JSON.stringify(r.b)); return r.b; };
const HEAD = 'Name,Bride or Groom,Date of birth,Height,Marital status,Mobile', csv = (...l: string[]) => Buffer.from([HEAD, ...l].join('\r\n')), count = async () => (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile`))!.n;
before(async () => { await migrate(); boss = await admin(); mem = await register(); }); after(closePool);

test('csv: quotes, separators, empty rows, Excel files', () => {
  assert.deepEqual(csvRows('a,"b, ""c""\nd",e\r\n\r\nf;g,,h'), [['a', 'b, "c"\nd', 'e'], [''], ['f;g', '', 'h']]); assert.deepEqual(csvRows('\ufeffa;b\n1;2,5\n'), [['a', 'b'], ['1', '2,5']]); assert.deepEqual(csvRows('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.equal(csvText(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('नाम', 'utf16le')])), 'नाम'); assert.throws(() => csvText(Buffer.from('PK\x03\x04')), /Excel/); assert.throws(() => csvRows('a,"b'), /never closed/);
});
test('dates: day first, unless the file shows that it is month first', () => {
  for (const [s, m, want] of [['14-03-1999', false, '1999-03-14'], ['3/4/1999', false, '1999-04-03'], ['3/4/1999', true, '1999-03-04'], ['1999-03-14', false, '1999-03-14'], ['14 Mar 1999', false, '1999-03-14'], ['14-Mar-99', false, '1999-03-14'], ['March 14, 1999', false, '1999-03-14'], ['31-02-1999', false, ''], ['3/14/1999', false, ''], ['36233', false, '']] as [string, boolean, string][]) assert.equal(dateIn(s, m), want, s);
  const s = readSheet(csv('Asha Rathi,F,03/14/1999,64,Single,9811100001', 'Usha Rathi,F,03/04/1999,64,Single,9811100002'), 'parent'); assert.equal(s.monthFirst, true); assert.deepEqual(s.rows.map(r => r.dob), ['1999-03-14', '1999-03-04']);
  const t = readSheet(csv('Asha Rathi,F,25/11/1999,64,Single,9811100001', 'Usha Rathi,F,11/25/1999,64,Single,9811100002'), 'parent'); assert.equal(t.monthFirst, false); assert.deepEqual(t.rows.map(r => r.st), ['ok', 'bad']);
});
test('rows: words are understood, unclear ones are told, nothing is guessed', () => {
  const one1 = (l: string) => readSheet(csv(l), 'parent').rows[0], bad = (l: string, re: RegExp) => { const r = one1(l); assert.equal(r.st, 'bad', l); assert.match(r.why.join(' '), re); };
  const r = one1('Asha Devi Rathi,वधू,14-03-1999,"5\'4""",अविवाहित,+91 98111 00001'); assert.equal(r.st, 'ok', r.why.join()); assert.equal(r.first, 'Asha Devi'); assert.equal(r.gender, 'F'); assert.equal(r.f.height, 64); assert.equal(r.f.marital, 'Unmarried'); assert.equal(r.phone, '+919811100001'); assert.equal(r.rel, 'parent');
  for (const [h, n] of [['5.4', 64], ['5 ft 10 in', 70], ['163', 64], ['163 cm', 64], ['64', 64], ["6'", 72]] as [string, number][]) assert.equal(one1(`A B,F,14-03-1999,"${h}",Single,9811100001`).f.height, n, h);
  bad('A B,F,14-03-1999,5.1,Single,9811100001', /5 ft 10 in/); bad('A,F,14-03-1999,64,Single,9811100001', /surname/); bad('A B,,14-03-1999,64,Single,9811100001', /Bride or Groom/); bad('A B,F,14-03-1999,64,Single,9.81E+09', /Excel/); bad('A B,F,14-03-1999,64,Single,12345', /not correct/); bad('A B,M,01-01-2010,64,Single,9811100001', /years old/); bad('A B,F,14-03-1999,64,maybe,9811100001', /not clear/); bad('A B,F,14-03-1999,64,,9811100001', /empty/);
  assert.throws(() => readSheet(Buffer.from('Name,City\nA B,Pune'), 'parent'), /Date of birth/); assert.throws(() => readSheet(csv(), 'parent'), /no profiles/); assert.deepEqual(readSheet(sample(), 'parent').rows.map(x => x.st), ['skip', 'skip']); assert.equal(readSheet(sample(), 'parent').unused.length, 0);
});
test('a phone number inside a text is taken out and told', () => {
  const r = readSheet(Buffer.from(HEAD + ',About,Address\nAsha Rathi,F,14-03-1999,64,Single,9811100001,Kind girl call 98290 12345,Jaipur 9829012345'), 'parent').rows[0]; assert.equal(r.st, 'ok'); assert.equal(r.f.about, 'Kind girl call'); assert.equal(r.f.address, 'Jaipur 9829012345'); assert.match(r.notes.join(), /phone number was taken out/i);
});
test('religion, community and mother tongue of every kind', () => {
  const r = readSheet(Buffer.from(HEAD + ',Religion,Caste,Sub caste,Mother tongue\nSimran Gill,F,14-03-1999,64,Single,9811100001,Sikhism,Jat,,Punjabi\nAisha Khan,F,14-03-1999,64,Single,9811100002,मुस्लिम,Pathan,,Urdu\nAsha Rao,F,14-03-1999,64,Single,9811100003,Something,Brahmin,Smartha,Kannada'), 'parent').rows;
  assert.deepEqual(r.map(x => [x.st, x.f.religion, x.f.community, x.f.culture, x.f.mt]), [['ok', 'Sikh', 'Jat', undefined, 'Punjabi'], ['ok', 'Muslim', 'Pathan', undefined, 'Urdu'], ['ok', undefined, 'Brahmin', 'Smartha', 'Kannada']]); assert.match(r[2].notes.join(), /not in our list/);
});
test('only staff can import', async () => {
  for (const p of [mem, new Person()]) { for (const u of ['admin/import/check', 'admin/import/save']) assert.equal((await p.post(u, csv('Asha Rathi,F,14-03-1999,64,Single,9811100001'))).s, 401); assert.equal((await p.get('admin/import/sample')).s, 401); assert.equal((await p.post(`admin/members/${mem.code}/photo`, await picture())).s, 401); }
});
test('check saves nothing, save makes waiting profiles once', async () => {
  const before = await count(), file = Buffer.from(['Full Name;Gender;DOB;Height;Marital;Phone no;Relation;Father Name;City;Birth place;Birth time;Income;Education;Diet;Shoe size', 'Megha Bangar;Female;14/03/1999;5\'4;Single;9811100001;Father;Suresh Bangar;Jaipur;Jaipur;10:20 am;12 LPA;CA;Veg;7', 'Nikhil Bangar;Male;02/05/1996;5\'10;Single;9811100001;;Suresh Bangar;Pune;Nowhereabad;;;;Fish;9', 'Megha Bangar;Female;14/03/1999;5\'4;Single;9811100001;;;;;;;;;', ';;;;;;;;;;;;;;', 'Broken Row;Female;;5\'4;Single;9811100009;;;;;;;;;', '<b>Ravi</b> O\'Brien;M;01/01/1990;70;Divorced;9811100003;Self;;;;;;;;'].join('\n'));
  const c = ok(await boss.post('admin/import/check?owner=parent', file)); assert.deepEqual(c.rows.map((r: any) => [r.row, r.st]), [[2, 'ok'], [3, 'ok'], [4, 'skip'], [6, 'bad'], [7, 'ok']]); assert.deepEqual(c.unused, ['Shoe size']); assert.equal(c.rows[1].notes.length, 2); assert.equal(await count(), before);
  const [a, b] = await Promise.all([boss.post('admin/import/save?owner=parent', file), boss.post('admin/import/save?owner=parent', file)]); assert.equal(ok(a).saved + ok(b).saved, 3, 'two clicks at once save once'); assert.equal(await count(), before + 3);
  const p = (await one(sql`SELECT * FROM profile WHERE last = 'Bangar' AND first = 'Megha'`))!; assert.equal(p.status, 'review'); assert.equal(p.state, 'Rajasthan'); assert.equal(p.country, 'India'); assert.equal(p.pob, 'Jaipur, Rajasthan, India'); assert.notEqual(p.np, null); assert.equal(p.income, 12); assert.equal(p.edu_cat, 'CA'); assert.equal(p.tob, '10:20'); assert.equal(p.created_by, 'Parents'); assert.equal((await one(sql`SELECT COUNT(*) n FROM criteria WHERE profile_id = ${p.id}`))!.n, 1);
  const m = await all(sql`SELECT m.rel, m.name, m.first, m.pass FROM member m JOIN profile p ON p.id = m.profile_id WHERE p.flag = 'import' ORDER BY p.id`); assert.deepEqual(m.map(x => [x.rel, x.first, x.pass]), [['father', 'Suresh', ''], ['parent', 'Suresh', ''], ['self', '<b>Ravi</b>', '']]);
  assert.equal((await one(sql`SELECT COUNT(*) n FROM test_outbox WHERE target IN ('+919811100001', '+919811100003')`))!.n, 0, 'no SMS'); assert.ok(ok(await boss.get('admin/queue')).profiles.filter((x: any) => /Imported/.test(x.flag)).length === 3); assert.deepEqual(ok(await boss.post('admin/import/check', file)).rows.map((r: any) => r.st), ['here', 'here', 'here', 'bad', 'here']);
});
test('an imported family: hidden until approved, no empty password, login by code', async () => {
  const id = 'SB' + (await one(sql`SELECT id FROM profile WHERE first = 'Nikhil'`))!.id; await approve(boss, mem); assert.equal((await mem.get('profiles/' + id)).s, 404); const x = new Person(); x.code = id;
  for (const password of ['', ' ', 's1$$']) assert.ok([400, 401].includes((await x.post('auth/login', { login: id, rel: 'parents', password })).s));
  await approve(boss, x); const c = ok(await mem.get('profiles/' + id)); assert.equal(c.card.seen ?? null, null, 'never logged in');
  const o = ok(await x.post('auth/otp', { for: 'reset', phone: '9811100001' })), l = ok(await x.post('auth/reset/check', { id: o.id, code: await otpOf('+919811100001') })); assert.equal(l.profiles.length, 2); ok(await x.post('auth/reset', { id: o.id, m: l.profiles.find((q: any) => q.code === id).m, password: PASS })); assert.equal(ok(await x.get('me')).me.r, 'parents');
});
test('a login link: only for a family that never logged in, works once, no SMS', async () => {
  ok(await boss.post('admin/import/save?owner=parent', csv('Link Mundra,M,14-03-1994,70,Single,9811100077'))); const id = 'SB' + (await one(sql`SELECT id FROM profile WHERE last = 'Mundra'`))!.id, u = `admin/members/${id}/login-link`, tok = (r: any) => /\/join\/([\w-]+)$/.exec(ok(r).link)![1];
  assert.equal((await mem.post(u)).s, 401); assert.equal((await new Person().post(u)).s, 401); assert.equal(ok(await boss.get('admin/members/' + id)).canLink, true); assert.equal(ok(await boss.get('admin/members/' + id)).logins[0].pass, undefined);
  const old = tok(await boss.post(u)), t = tok(await boss.post(u)), x = new Person(); assert.equal((await x.get('invites/' + old)).s, 404, 'a new link ends the old one'); assert.equal(ok(await x.get('invites/' + t)).by, '');
  const r = await Promise.all([x.post('invites/' + t, { name: 'Mohan Mundra', password: PASS }), new Person().post('invites/' + t, { name: 'Somebody Else', password: PASS })]); assert.equal(r.filter(q => q.s === 200).length, 1, 'works once');
  const m = await all(sql`SELECT name, rel FROM member WHERE profile_id = ${+id.slice(2)}`); assert.equal(m.length, 1); assert.equal(m[0].rel, 'parent'); ok(await new Person().post('auth/login', { login: '9811100077', password: PASS })); assert.equal((await new Person().get('invites/' + t)).s, 404);
  assert.equal(ok(await boss.get('admin/members/' + id)).canLink, false); assert.equal((await boss.post(u)).s, 400); assert.equal((await boss.post(`admin/members/${mem.code}/login-link`)).s, 400, 'never for a family that uses its profile');
  assert.equal((await one(sql`SELECT COUNT(*) n FROM test_outbox WHERE target = '+919811100077'`))!.n, 0);
  // somebody who logged in with a code in the meantime keeps the login
  ok(await boss.post('admin/import/save?owner=self', csv('Late Mundra,M,14-03-1994,70,Single,9811100078'))); const l = 'SB' + (await one(sql`SELECT id FROM profile WHERE first = 'Late'`))!.id, k = tok(await boss.post(`admin/members/${l}/login-link`)); await exec(sql`UPDATE member SET last_active = 5 WHERE phone = '+919811100078'`); assert.equal((await new Person().post('invites/' + k, { name: '', password: PASS })).s, 400);
});
test('staff adds a photo: public at once, the family is told, their own choice stays', async () => {
  const id = 'SB' + (await one(sql`SELECT id FROM profile WHERE first = 'Nikhil'`))!.id; ok(await boss.post(`admin/members/${id}/photo`, await picture())); assert.ok(ok(await mem.get('profiles/' + id)).card.pic); assert.ok(await one(sql`SELECT 1 x FROM notif n JOIN member m ON m.id = n.member_id WHERE m.profile_id = ${+id.slice(2)} AND n.kind = 'photo_team'`));
  const first = (await one(sql`SELECT id FROM photo WHERE profile_id = ${+id.slice(2)}`))!.id; ok(await boss.post(`admin/members/${id}/photo`, await picture('#204060'))); assert.equal((await one(sql`SELECT id FROM photo WHERE profile_id = ${+id.slice(2)} AND is_main = 2`))!.id, first); assert.equal((await boss.post(`admin/members/${id}/photo`, Buffer.from('no photo'))).s, 400); assert.equal((await boss.post('admin/members/SB999999/photo', await picture())).s, 404);
});
test('a large file is saved in steps', async () => {
  const L = (n: number) => 'ABCDEFGHIJ'[n / 26 | 0] + String.fromCharCode(97 + n % 26), file = csv(...Array.from({ length: 230 }, (_, i) => `Kid${L(i)} Loya,F,14-03-1998,64,Single,98222${String(i).padStart(5, '0')}`)), before = await count(), got: number[] = []; for (let left = 1; left;) { const r = ok(await boss.post('admin/import/save', file)); got.push(r.saved); left = r.left; } assert.deepEqual(got, [100, 100, 30]); assert.equal(await count(), before + 230);
  const five = csv(...Array.from({ length: 7 }, (_, i) => `Same${L(i)} Phone,F,14-03-1998,64,Single,9833300000`)); assert.equal(ok(await boss.post('admin/import/save', five)).saved, 5);
});
