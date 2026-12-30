/* Kundali match with members and with people who are not here. The maths is in server/kundali/sky.ts and lib/koot.ts. */
import { all, exec, one, sql } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { DAY, idOf, now } from '../util.ts';
import { birth } from '../kundali/sky.ts';
import { findPlace } from '../places.ts';
import { doshas, koots, quarter, total } from '../../lib/koot.ts';
import { mine, other, shownName, shutSql, type Me } from './access.ts';
import { limit } from './limits.ts';
import type { Viewer } from './session.ts';
import { cards } from './view.ts';

const ready = (m: Me) => m.who.np === null ? bad('Please fill in the date, time and place of birth in “Edit profile” first', 'पहले “प्रोफ़ाइल बदलें” में जन्म तिथि, समय और स्थान भरें', 'birth') : m.who.np;
export async function kundali(v: Viewer) {
  const m = await mine(v), saved = await all(sql`SELECT id, name, dob, np FROM kundali_saved WHERE profile_id = ${v.pid} ORDER BY id DESC LIMIT 50`);
  const best = m.who.np === null ? [] : await cards(v, m, { where: sql`p.gender = ${v.gender === 'F' ? 'M' : 'F'} AND p.np IS NOT NULL AND p.set_horo = 1 AND NOT ${shutSql(v)}`, order: sql`guna DESC, p.id`, limit: 6 });
  const own = (await one(sql`SELECT first, last, dob, tob, pob FROM profile WHERE id = ${v.pid}`))!;
  /* Whom the form can fill in by itself: accepted families first, then the best points. */
  const pick = await cards(v, m, { where: sql`p.gender = ${v.gender === 'F' ? 'M' : 'F'} AND p.np IS NOT NULL AND p.set_horo = 1 AND NOT ${shutSql(v)}`, order: sql`EXISTS (SELECT 1 FROM interest i WHERE i.lo = LEAST(p.id, ${v.pid}) AND i.hi = GREATEST(p.id, ${v.pid}) AND i.status = 'accepted') DESC, guna DESC, p.id`, limit: 60 });
  const born = new Map((pick.length ? await all(sql`SELECT id, dob, tob, pob FROM profile WHERE id IN (${pick.map(c => idOf(c.id))})`) : []).map(x => [x.id as number, { dob: x.dob as string, tob: x.tob as string, pob: x.pob as string }]));
  return { ready: m.who.np !== null, own: { name: `${own.first} ${own.last}`, dob: own.dob as string, tob: (own.tob || '') as string, pob: (own.pob || '') as string }, pick: pick.map(c => ({ id: c.id, name: c.name, ...born.get(idOf(c.id))! })), saved: saved.map(x => ({ id: x.id as number, name: x.name as string, dob: x.dob as string, total: m.who.np === null ? 0 : total(...pairOf(v, m.who.np, x.np)) })), best };
}
export async function match(v: Viewer, d: { name: string; date: string; time: string; place: string }) {
  ready(await mine(v)); await limit('kundali:' + v.pid, 60, DAY); const p = findPlace(d.place); if (!p) return bad('Please choose the place of birth from the list', 'कृपया जन्म स्थान सूची से चुनें'); if (d.date < '1930-01-01' || Date.parse(d.date) > now()) bad('Please check the date of birth', 'कृपया जन्म तिथि जाँचें');
  const b = birth(d.date, d.time, p.lat, p.lng, p.tz), me = (await mine(v)).who.np!, t = koots(...pairOf(v, me, b.np)).reduce((a, x) => a + x, 0);
  return { id: (await exec(sql`INSERT INTO kundali_saved (profile_id, by_member, name, dob, tob, place, np, mangal, total, created) VALUES (${v.pid}, ${v.mid}, ${d.name}, ${d.date}, ${d.time}, ${p.name}, ${b.np}, ${b.mangal}, ${t}, ${now()})`)).id };
}
const pairOf = (v: Viewer, me: number, them: number): [number, number] => v.gender === 'F' ? [me, them] : [them, me];
/** Total for everyone, all eight tests with Premium or after the interest is accepted. */
export async function result(v: Viewer, id: string) {
  const me = ready(await mine(v)), mm = (await one(sql`SELECT manglik FROM profile WHERE id = ${v.pid}`))!.manglik as string; let np: number, name: string, first: string, mang: string, full = v.prem, pid = '';
  if (idOf(id)) { const o = await other(v, id); if (!o.row.set_horo) deny('This family does not allow kundali matching', 'इस परिवार ने कुंडली मिलान की अनुमति नहीं दी है'); if (o.row.np === null) bad('This family has not filled in the birth details yet', 'इस परिवार ने जन्म की जानकारी अभी नहीं भरी है', 'their_birth'); np = o.row.np; const n = shownName(o.row as never, v.prem, o.interest !== null); name = n.name; first = n.first; mang = o.row.manglik; full ||= o.connected; pid = o.code; }
  else { const k = await one(sql`SELECT * FROM kundali_saved WHERE id = ${+id || 0} AND profile_id = ${v.pid}`); if (!k) return gone('This result was not found', 'यह नतीजा नहीं मिला'); np = k.np; name = first = k.name; mang = k.mangal ? 'Yes' : 'No'; full = true; }
  const two = pairOf(v, me, np), p = koots(...two); return { profile: pid, name, first, me: v.kid, total: p.reduce((a, b) => a + b, 0), parts: full ? p : null, dosha: doshas(...two), stars: { me: { np: quarter(me), manglik: mm }, them: { np: quarter(np), manglik: mang } } };
}
export const dropSaved = (v: Viewer, id: number) => exec(sql`DELETE FROM kundali_saved WHERE id = ${id} AND profile_id = ${v.pid}`);
