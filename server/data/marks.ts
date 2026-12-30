/* Favourites, shortlist, ignore, block, family opinion, notes, contact numbers, sharing and reports. */
import { all, exec, one, sql, tx } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { ageOn, code, DAY, idOf, monthStart, now, sha, token } from '../util.ts';
import { SITE_URL } from '../env.ts';
import { addon, familyMay, mustBeLive, needAddon, other, pairOnly, shownName } from './access.ts';
import { config } from './config.ts';
import { limit } from './limits.ts';
import { home, tell } from './notify.ts';
import { people } from './people.ts';
import { bumpProfiles, type Viewer } from './session.ts';
import { contactState } from './view.ts';

export const MARKS = ['fav', 'short', 'ignore', 'block'] as const;
export async function mark(v: Viewer, id: string, k: typeof MARKS[number], on: boolean) {
  if (!on && k === 'block') { await exec(sql`DELETE FROM mark WHERE profile_id = ${v.pid} AND other_id = ${idOf(id)} AND kind = 'block'`); await bumpProfiles([v.pid, idOf(id)]); return; }
  const o = await other(v, id);
  if (!on) await exec(sql`DELETE FROM mark WHERE profile_id = ${v.pid} AND other_id = ${o.id} AND kind = ${k}`);
  else {
    const n = await exec(sql`INSERT IGNORE INTO mark (profile_id, other_id, kind, by_member, created) VALUES (${v.pid}, ${o.id}, ${k}, ${v.mid}, ${now()})`);
    if (k === 'short' && n.n) await home(v, 'all', 'short', { n: nameFor(v, o.row, o.interest !== null) }, 'profile/' + o.code);
    if (k === 'block') { await exec(sql`UPDATE interest SET wait_by = NULL, wait_at = NULL WHERE lo = ${Math.min(v.pid, o.id)} AND hi = ${Math.max(v.pid, o.id)}`); await bumpProfiles([o.id]); }
  }
  await bumpProfiles([v.pid]);
}
const nameFor = (v: Viewer, p: Record<string, any>, known: boolean) => shownName(p as never, v.prem, known).name;
export async function vote(v: Viewer, id: string, x: 'yes' | 'maybe' | 'no') {
  await needAddon('vote'); if (v.solo) bad('You use this profile alone', 'यह प्रोफ़ाइल आप अकेले चलाते हैं'); const o = await other(v, id);
  await exec(sql`INSERT INTO vote (profile_id, other_id, member_id, v, at) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${x}, ${now()}) ON DUPLICATE KEY UPDATE v = ${x}, at = ${now()}`); await home(v, 'all', 'vote', { v: x, n: nameFor(v, o.row, o.interest !== null) }, 'profile/' + o.code);
}
export async function notes(v: Viewer, id: string) { const o = await other(v, id), l = await all(sql`SELECT id, by_member b, text, created t FROM note WHERE profile_id = ${v.pid} AND other_id = ${o.id} ORDER BY id`), w = await people(v.pid, l.map(x => x.b)); return l.map(x => ({ id: x.id, by: w.get(x.b)!, text: x.text, t: x.t })); }
export async function addNote(v: Viewer, id: string, text: string) { const o = await other(v, id); await exec(sql`INSERT INTO note (profile_id, other_id, by_member, text, created) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${text}, ${now()})`); await home(v, 'all', 'note', { n: nameFor(v, o.row, o.interest !== null) }, 'profile/' + o.code); }
export async function dropNote(v: Viewer, id: number) { await exec(sql`DELETE FROM note WHERE id = ${id} AND profile_id = ${v.pid} AND (by_member = ${v.mid} OR ${v.self})`); }

/* ---------- contact numbers ---------- */
export const usedViews = async (pid: number) => (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM contact_view WHERE profile_id = ${pid} AND at >= ${monthStart()}`))!.n;
export async function contactInfo(v: Viewer, id: string) { const o = await other(v, id), s = await contactState(v, o.id), max = (await config()).limit, used = await usedViews(v.pid); return { ...s, used, max, prem: v.prem, may: v.can.contact, live: v.status === 'active', connected: o.connected, details: (s.seen && v.can.contact) || s.shared ? details(o.row, o.solo) : null }; }
const details = (p: Record<string, any>, solo: boolean) => ({ solo, name: p.contact_name || `${p.first} ${p.last}`, phone: p.contact_phone as string, email: p.contact_email as string, address: p.address || [p.city, p.state].filter(Boolean).join(', ') });
/** Counts first, answers after. Two family members tapping at the same moment use one view, and the 51st is refused. */
export async function viewContact(v: Viewer, id: string) {
  mustBeLive(v); familyMay(v, 'contact'); const o = await other(v, id), max = (await config()).limit; pairOnly(v, o);
  await tx(async () => {
    const p = await one(sql`SELECT premium_until pu FROM profile WHERE id = ${v.pid} FOR UPDATE`); // one family at a time
    if (await one(sql`SELECT 1 x FROM contact_view WHERE profile_id = ${v.pid} AND other_id = ${o.id}`)) return;
    if (p!.pu <= now()) deny('Contact details need Premium', 'नंबर के लिए प्रीमियम चाहिए', 'premium');
    if (await usedViews(v.pid) >= max) deny(`You have used all ${max} contact views of this month. They start again on the 1st.`, `इस महीने के ${max} नंबर देख लिए। 1 तारीख़ से फिर मिलेंगे।`, 'limit');
    await exec(sql`INSERT INTO contact_view (profile_id, other_id, by_member, at) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${now()})`);
  });
  await bumpProfiles([v.pid]); return contactInfo(v, id);
}
export async function shareContact(v: Viewer, id: string, on: boolean) {
  familyMay(v, 'contact'); const o = await other(v, id); if (!o.connected) bad('You can share your number after the interest is accepted', 'रिश्ता स्वीकार होने के बाद ही नंबर दे सकते हैं');
  if (on) { const r = await exec(sql`INSERT IGNORE INTO contact_share (profile_id, other_id, by_member, at) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${now()})`); if (r.n) await tell(o.id, 'all', v.mid, 'shared', {}, 'profile/' + code(v.pid)); } else await exec(sql`DELETE FROM contact_share WHERE profile_id = ${v.pid} AND other_id = ${o.id}`);
  await bumpProfiles([v.pid]);
}
/** Asks a family once for the time and place of birth, so that the kundali can be matched. */
export async function askBirth(v: Viewer, id: string) {
  mustBeLive(v); const o = await other(v, id); if (!o.row.set_horo) deny('This family does not allow kundali matching', 'इस परिवार ने कुंडली मिलान की अनुमति नहीं दी है'); if (o.row.np !== null) return;
  const r = await exec(sql`INSERT IGNORE INTO birth_ask (from_id, to_id, by_member, created) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${now()})`); if (r.n) await tell(o.id, 'all', v.mid, 'ask_birth', {}, 'edit/birth');
}
export async function askPhoto(v: Viewer, id: string) { mustBeLive(v); const o = await other(v, id); if (await one(sql`SELECT 1 x FROM photo WHERE profile_id = ${o.id} AND member_id IS NULL AND status = 'ok' LIMIT 1`)) return; const r = await exec(sql`INSERT IGNORE INTO photo_ask (from_id, to_id, by_member, created) VALUES (${v.pid}, ${o.id}, ${v.mid}, ${now()})`); if (r.n) await tell(o.id, 'all', v.mid, 'ask_photo', {}, 'photos'); }

/* ---------- report ---------- */
export async function report(v: Viewer, id: string, reason: string, note: string) { const o = await other(v, id); await limit('report:' + v.mid, 10, DAY); if (await one(sql`SELECT 1 x FROM report WHERE about_id = ${o.id} AND by_member = ${v.mid} AND status = 'open'`)) bad('You already reported this profile. Our team is checking it.', 'आप पहले ही शिकायत कर चुके हैं। हमारी टीम देख रही है।'); await exec(sql`INSERT INTO report (about_id, by_member, by_profile, reason, note, created) VALUES (${o.id}, ${v.mid}, ${v.pid}, ${reason}, ${note}, ${now()})`); }

/* ---------- share with a relative: a secret link that shows the biodata without phone numbers ---------- */
export async function share(v: Viewer, id: string) {
  const own = idOf(id) === v.pid; if (own) mustBeLive(v); const o = own ? { id: v.pid } : await other(v, id); await limit('share:' + v.mid, 40, DAY);
  const t = token().slice(0, 32); await exec(sql`INSERT INTO share_link (hash, profile_id, by_profile, by_member, expires, created) VALUES (${sha(t)}, ${o.id}, ${v.pid}, ${v.mid}, ${now() + 30 * DAY}, ${now()})`); return { url: `${SITE_URL}/s/${t}` };
}
export type Public = Awaited<ReturnType<typeof publicView>>;
async function publicView(p: Record<string, any>, name: string, token: string, limited: boolean) {
  const blur = await addon('blur') && !!p.set_photo_priv, f = await one<{ id: string }>(sql`SELECT id FROM photo WHERE profile_id = ${p.id} AND member_id IS NULL AND status = 'ok' ORDER BY is_main DESC, created LIMIT 1`), hidden = name !== `${p.first} ${p.last}`;
  return { code: code(p.id), name, age: ageOn(p.dob), h: p.height as number, marital: p.marital as string, city: p.city as string, state: p.state as string, country: p.country as string, edu: p.edu as string, job: p.job as string, inc: limited ? 0 : p.income as number, religion: p.religion as string, community: p.community as string, gotra: p.gotra as string, mt: p.mt as string, diet: p.diet as string, about: String(p.about || ''), sibs: limited ? '' : p.sibs as string, native: p.native as string, f_type: p.f_type as string, f_value: p.f_value as string, father: limited || hidden ? '' : p.father as string, father_job: p.father_job as string, mother: limited || hidden ? '' : p.mother as string, mother_job: p.mother_job as string, dob: limited ? '' : p.dob as string, manglik: p.manglik as string, ver: !!p.verified, blur, gender: p.gender as string, pic: f ? `/api/v1/photos/${f.id}/card?${token ? 's=' + token : 'p=1'}${blur ? '&v=b' : ''}` : null };
}
/** The shared page works only while both profiles are live and neither has blocked the other. */
export async function shared(t: string) {
  const p = await one(sql`SELECT p.*, l.by_profile FROM share_link l JOIN profile p ON p.id = l.profile_id JOIN profile q ON q.id = l.by_profile WHERE l.hash = ${sha(t)} AND l.expires > ${now()} AND p.status = 'active' AND q.status = 'active' AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = p.id AND b.other_id = q.id) OR (b.profile_id = q.id AND b.other_id = p.id)))`);
  if (!p) return gone('This link is no longer valid', 'यह लिंक अब मान्य नहीं है'); const own = p.by_profile === p.id, con = !own && !!await one(sql`SELECT 1 x FROM interest WHERE lo = ${Math.min(p.id, p.by_profile)} AND hi = ${Math.max(p.id, p.by_profile)}`), prem = !!await one(sql`SELECT 1 x FROM profile WHERE id = ${p.by_profile} AND premium_until > ${now()}`);
  return publicView(p, shownName(p as never, prem, own || con).name, t, false);
}
/** The page for Google: only when the candidate switched on "Show in Google search". */
export async function open(id: string) { const p = await one(sql`SELECT * FROM profile WHERE id = ${idOf(id)} AND status = 'active' AND set_engine = 1 AND set_vis = 'all'`); if (!p) return gone(); return publicView(p, shownName(p as never, false, false).name, '', true); }
export const openCodes = async () => (await all<{ id: number }>(sql`SELECT id FROM profile WHERE status = 'active' AND set_engine = 1 AND set_vis = 'all' ORDER BY id DESC LIMIT 5000`)).map(x => code(x.id));
