/* The family's own profile: edit, partner criteria, completion score. */
import { all, exec, one, setAll, sql } from '../db.ts';
import { bad } from '../errors.ts';
import { ageOn, code, DAY, day, hasPhone, now, OPEN_TEXT } from '../util.ts';
import { birth } from '../kundali/sky.ts';
import { findPlace } from '../places.ts';
import { ageOk } from './auth.ts';
import { home, tell } from './notify.ts';
import { pic } from './people.ts';
import { bumpProfiles, type Viewer } from './session.ts';

export const FIELDS = ['dob', 'tob', 'pob', 'manglik', 'height', 'complexion', 'body', 'physical', 'religion', 'community', 'gotra', 'culture', 'mt', 'diet', 'drink', 'smoke', 'city', 'state', 'country', 'edu', 'edu_cat', 'college', 'job', 'job_cat', 'employer', 'income', 'about', 'hobbies', 'father', 'father_job', 'mother', 'mother_job', 'sibs', 'native', 'f_type', 'f_status', 'f_value', 'f_business', 'relatives', 'linkedin', 'instagram', 'contact_phone', 'contact_name', 'contact_email', 'address'] as const;
export type Edit = Partial<Record<typeof FIELDS[number], string | number | null>>;
export function score(p: Record<string, any>, photos: number) {
  const items: [string, boolean, string, string, number][] = [['about', String(p.about || '').length >= 40, 'More about you', 'अपने बारे में', 12], ['famocc', !!(p.father_job || p.mother_job || p.f_business), 'Family occupation', 'परिवार का काम', 6], ['social', !!(p.linkedin || p.instagram), 'Social profile', 'सोशल प्रोफ़ाइल', 6], ['contact', !!(p.contact_phone && p.address), 'Contact number and address', 'मोबाइल और पता', 6], ['photo', photos > 0, 'Photograph', 'फ़ोटो', 3]];
  const left = items.filter(i => !i[1]).map(i => ({ k: i[0], en: i[2], hi: i[3], n: i[4] })); return { pct: 100 - left.reduce((s, i) => s + i.n, 0), left };
}
const nPhotos = async (pid: number) => (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM photo WHERE profile_id = ${pid} AND member_id IS NULL AND status <> 'no'`))!.n;
export async function myScore(pid: number) { return score((await one(sql`SELECT * FROM profile WHERE id = ${pid}`))!, await nPhotos(pid)); }
export async function own(v: Viewer) {
  const p = (await one(sql`SELECT * FROM profile WHERE id = ${v.pid}`))!; const o: Record<string, unknown> = {}; for (const f of FIELDS) o[f] = p[f] ?? '';
  return { code: code(v.pid), first: p.first, last: p.last, gender: p.gender, marital: p.marital, status: p.status, note: p.review_note, age: ageOn(p.dob), created_by: p.created_by, f: o, score: score(p, await nPhotos(v.pid)), pic: pic((await one<{ id: string }>(sql`SELECT id FROM photo WHERE profile_id = ${v.pid} AND member_id IS NULL AND status <> 'no' ORDER BY is_main DESC, created LIMIT 1`))?.id || null, 'card'), kundali: p.np !== null, bonus: p.bonus_at > 0 };
}
/** Works out the birth star from date, time and place. Without all three there is no kundali. */
export async function star(pid: number) {
  const p = (await one(sql`SELECT dob, tob, pob_lat lat, pob_lng lng, pob_tz tz, manglik FROM profile WHERE id = ${pid}`))!;
  if (!p.tob || p.lat === null || !p.tz) { await exec(sql`UPDATE profile SET np = NULL WHERE id = ${pid}`); return; }
  const b = birth(p.dob, p.tob, p.lat, p.lng, p.tz); await exec(sql`UPDATE profile SET np = ${b.np}, manglik = IF(manglik = 'Not known', ${b.mangal ? 'Yes' : 'No'}, manglik) WHERE id = ${pid}`);
}
export async function edit(v: Viewer, d: Edit) {
  const set: Record<string, unknown> = {}; for (const k of FIELDS) if (d[k] !== undefined) set[k] = d[k] === '' && k === 'tob' ? null : d[k];
  if (OPEN_TEXT.some(k => typeof set[k] === 'string' && hasPhone(set[k] as string))) bad('Please do not write a phone number here. Families see it under Contact.', 'कृपया यहाँ फ़ोन नंबर न लिखें। परिवार इसे “संपर्क” में देखते हैं।');
  if (set.dob) ageOk(String(set.dob), v.gender);
  if (set.pob !== undefined) { const x = findPlace(String(set.pob)); if (set.pob && !x) bad('Please choose the place of birth from the list', 'कृपया जन्म स्थान सूची से चुनें'); set.pob = x?.name || ''; set.pob_lat = x?.lat ?? null; set.pob_lng = x?.lng ?? null; set.pob_tz = x?.tz ?? null; }
  if (!Object.keys(set).length) return; const was = v.status;
  await exec(sql`UPDATE profile SET ${setAll(set, [...FIELDS, 'pob_lat', 'pob_lng', 'pob_tz'])} WHERE id = ${v.pid}`);
  if ('dob' in set || 'tob' in set || 'pob' in set) {
    await star(v.pid);
    if ((await one<{ np: number | null }>(sql`SELECT np FROM profile WHERE id = ${v.pid}`))!.np !== null) { // the families that asked hear about it, once
      const l = await all<{ from_id: number }>(sql`SELECT a.from_id FROM birth_ask a WHERE a.to_id = ${v.pid} AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = a.from_id AND b.other_id = a.to_id) OR (b.profile_id = a.to_id AND b.other_id = a.from_id)))`);
      await exec(sql`DELETE FROM birth_ask WHERE to_id = ${v.pid}`); if (v.status === 'active') for (const x of l) await tell(x.from_id, 'all', v.mid, 'birth_add', {}, 'kundali/' + code(v.pid));
    }
  }
  if (was === 'rejected') await exec(sql`UPDATE profile SET status = 'review', created = ${now()} WHERE id = ${v.pid}`); // corrected and back in the queue
  await home(v, 'all', 'edit', {}, 'profile/' + code(v.pid)); await bumpProfiles([v.pid]); await bonus(v.pid);
}
/** 100% complete: one free month of Premium, once. */
export async function bonus(pid: number) {
  const s = await myScore(pid); if (s.pct < 100) return; const t = now();
  if ((await exec(sql`UPDATE profile SET bonus_at = ${t}, premium_until = GREATEST(premium_until, ${t}) + ${30 * DAY} WHERE id = ${pid} AND bonus_at = 0`)).n) await tell(pid, 'all', null, 'bonus', {}, 'plan');
}
export async function criteria(v: Viewer) { const c = (await one(sql`SELECT * FROM criteria WHERE profile_id = ${v.pid}`))!; return { a1: c.a1, a2: c.a2, h1: c.h1, h2: c.h2, marital: c.marital ? c.marital.split(',') : [], gotra: !!c.gotra, strict: !!c.strict, ex: c.ex ? c.ex.split(',') : [], diet: c.diet, religion: c.religion, community: c.community, nri: !!c.nri, inc: c.inc }; }
export async function setCriteria(v: Viewer, c: { a1: number; a2: number; h1: number; h2: number; marital: string[]; gotra: boolean; strict: boolean; ex: string[]; diet: string; religion: string; community: string; nri: boolean; inc: number }) {
  if (c.a1 > c.a2) bad('“Age from” must be smaller than “Age to”', '“उम्र से” छोटी होनी चाहिए'); if (c.h1 > c.h2) bad('“Height from” must be smaller than “Height to”', '“कद से” छोटा होना चाहिए');
  await exec(sql`UPDATE criteria SET a1 = ${c.a1}, a2 = ${c.a2}, h1 = ${c.h1}, h2 = ${c.h2}, marital = ${c.marital.join(',')}, gotra = ${c.gotra}, strict = ${c.strict}, ex = ${c.ex.join(',')}, diet = ${c.diet}, religion = ${c.religion}, community = ${c.community}, nri = ${c.nri}, inc = ${c.inc} WHERE profile_id = ${v.pid}`);
  await exec(sql`DELETE FROM daily_match WHERE profile_id = ${v.pid} AND day = ${day()}`); await home(v, 'all', 'crit', {}, 'criteria'); await bumpProfiles([v.pid]);
}
export { all };
