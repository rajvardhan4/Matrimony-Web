/* Staff brings in many profiles from one CSV file. They wait in Approvals like every new profile, and nobody gets an SMS.
   The owner of the mobile number logs in with a code by SMS and can then set a password. */
import { all, exec, setAll, sql, tx } from '../db.ts';
import { code, HR, now } from '../util.ts';
import { MAX_ROWS, readSheet, type Row } from '../importrows.ts';
import { log } from './access.ts';
import { partnerWish } from './auth.ts';
import { limit } from './limits.ts';
import { FIELDS, star } from './own.ts';
import type { Staff } from './session.ts';

export const IMPORTED = 'import'; // profile.flag
const STEP = 100, PER_PHONE = 5; // STEP: so many are saved in one request, the page asks again for the rest
const who = (first: string, last: string, dob: string) => `${first} ${last}|${dob}`.toLowerCase();
type Checked = Omit<Row, 'st'> & { st: Row['st'] | 'here'; id?: string };

/** Adds what only the database knows: who is here already, and how often a number is used. */
async function check(data: Buffer, owner: 'self' | 'parent') {
  const s = readSheet(data, owner), good = s.rows.filter(r => r.st === 'ok'), dobs = [...new Set(good.map(r => r.dob))], phones = [...new Set(good.map(r => r.phone))];
  const here = new Map((dobs.length ? await all(sql`SELECT id, first, last, dob FROM profile WHERE dob IN (${dobs})`) : []).map(p => [who(p.first, p.last, p.dob), code(p.id)]));
  const used = new Map((phones.length ? await all(sql`SELECT phone, COUNT(*) n FROM member WHERE phone IN (${phones}) AND status IN ('active', 'closed') GROUP BY phone`) : []).map(p => [p.phone as string, Number(p.n)])), seen = new Map<string, number>();
  const rows = s.rows.map((r): Checked => {
    if (r.st !== 'ok') return r; const k = who(r.first, r.last, r.dob), id = here.get(k), twin = seen.get(k), n = used.get(r.phone) || 0;
    if (id) return { ...r, st: 'here', id, why: ['Already on the website'] }; if (twin) return { ...r, st: 'skip', why: [`Same person as in row ${twin}`] }; if (n >= PER_PHONE) return { ...r, st: 'bad', why: [`This mobile number already has ${PER_PHONE} profiles`] };
    seen.set(k, r.row); used.set(r.phone, n + 1); return r;
  });
  return { ...s, rows };
}
export async function preview(s: Staff, data: Buffer, owner: 'self' | 'parent') {
  await limit('importlook:' + s.id, 120, HR); const c = await check(data, owner);
  return { unused: c.unused, monthFirst: c.monthFirst, rows: c.rows.map(r => ({ row: r.row, st: r.st, why: r.why, notes: r.notes, id: r.id, name: `${r.first} ${r.last}`.trim(), g: r.gender, dob: r.dob, city: String(r.f.city || ''), phone: r.phone, rel: r.rel })) };
}
/** Saves the next rows. Rows that are saved count as "already here" from then on, so sending the same file again never makes anybody twice. */
export async function save(s: Staff, data: Buffer, owner: 'self' | 'parent') {
  return tx(async () => {
    await limit('import', MAX_ROWS / STEP * 10, HR); // first, because its row lock also makes a second import wait for this one
    const c = await check(data, owner), ready = c.rows.filter(r => r.st === 'ok'), now1 = ready.slice(0, STEP), ids: number[] = []; for (const r of now1) ids.push(await add(r));
    if (ids.length) await log(s.id, `Imported ${ids.length} profile${ids.length > 1 ? 's' : ''} from a CSV file (${code(ids[0])}${ids.length > 1 ? ` to ${code(ids.at(-1)!)}` : ''})`); return { saved: ids.length, left: ready.length - ids.length };
  });
}
async function add(r: Checked) {
  const t = now(), by = r.rel === 'self' ? 'Self' : ['parent', 'mother', 'father'].includes(r.rel) ? 'Parents' : r.rel === 'other' ? 'Relative' : 'Siblings', h = Number(r.f.height), marital = String(r.f.marital);
  const p = await exec(sql`INSERT INTO profile (status, gender, first, last, created_by, dob, marital, flag, contact_phone, contact_name, created) VALUES ('review', ${r.gender}, ${r.first}, ${r.last}, ${by}, ${r.dob}, ${marital}, ${IMPORTED}, ${r.phone}, ${r.owner}, ${t})`);
  const { marital: _, ...f } = r.f, more = { ...f, ...(r.place ? { pob: r.place.name, pob_lat: r.place.lat, pob_lng: r.place.lng, pob_tz: r.place.tz } : {}) }; await exec(sql`UPDATE profile SET ${setAll(more, [...FIELDS, 'pob_lat', 'pob_lng', 'pob_tz'])} WHERE id = ${p.id}`);
  await partnerWish(p.id, r.gender, r.dob, h, marital); await exec(sql`INSERT INTO member (profile_id, rel, first, name, phone, email, created) VALUES (${p.id}, ${r.rel}, ${r.rel === 'self' ? r.first : r.owner.split(' ')[0].slice(0, 60)}, ${r.owner}, ${r.phone}, ${String(r.f.contact_email || '')}, ${t})`);
  if (r.place && r.f.tob) await star(p.id); return p.id;
}
