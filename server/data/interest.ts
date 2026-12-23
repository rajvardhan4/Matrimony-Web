/* Interests, with the consent rule: a parent's yes waits for the candidate, and the other family still sees "pending". */
import { exec, isDup, one, sql, tx } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { code, DAY, now, pair } from '../util.ts';
import { addon, candidateJoined, familyMay, mine, mustBeLive, other, visible } from './access.ts';
import { home, readRoute, tell } from './notify.ts';
import { bumpProfiles, type Viewer } from './session.ts';
import { cards, PAGE } from './view.ts';

export async function send(v: Viewer, id: string, msg: string) {
  mustBeLive(v); familyMay(v, 'send'); const o = await other(v, id); if (msg && !v.prem) deny('Personal messages need Premium. The interest itself is free.', 'संदेश के लिए प्रीमियम चाहिए। रिश्ता भेजना मुफ़्त है।', 'premium');
  if (o.gender === v.gender) bad(`This profile is also looking for a ${v.gender === 'F' ? 'groom' : 'bride'}`, `यह प्रोफ़ाइल भी ${v.gender === 'F' ? 'वर' : 'वधू'} ढूँढ रहा है`);
  const { lo, hi } = pair(v.pid, o.id), t = now();
  try {
    await tx(async () => {
      await exec(sql`INSERT INTO interest (lo, hi, from_id, to_id, by_member, msg, created) VALUES (${lo}, ${hi}, ${v.pid}, ${o.id}, ${v.mid}, ${msg}, ${t})`); await exec(sql`DELETE FROM mark WHERE profile_id = ${v.pid} AND other_id = ${o.id} AND kind = 'ignore'`);
      await tell(o.id, 'all', v.mid, 'in', { n: v.self ? '' : v.kid }, 'profile/' + code(v.pid)); await home(v, 'all', 'out', { n: `${o.first} ${o.last}` }, 'profile/' + o.code);
    });
  } catch (e) { if (isDup(e)) bad('There is already an interest between both families', 'दोनों परिवारों के बीच रिश्ते की बात पहले से है', 'exists'); throw e; }
}
/** Loads one interest of this family. Blocked and closed profiles are "not available" here too. */
async function mineOnly(v: Viewer, id: number, side: 'from' | 'to') {
  const i = await one(sql`SELECT * FROM interest WHERE id = ${id} AND ${side === 'from' ? sql`from_id` : sql`to_id`} = ${v.pid} FOR UPDATE`); if (!i) return gone('This interest is no longer there', 'यह रिश्ता अब नहीं है'); return { i, o: await other(v, side === 'from' ? i.to_id : i.from_id) };
}
export const cancel = (v: Viewer, id: number) => tx(async () => { familyMay(v, 'send'); const { i, o } = await mineOnly(v, id, 'from'); if (i.status !== 'pending') bad('This interest was already answered', 'इसका जवाब आ चुका है'); await exec(sql`DELETE FROM interest WHERE id = ${id}`); await home(v, 'all', 'cancelled', { n: `${o.first} ${o.last}` }, 'profile/' + o.code); await bumpProfiles([v.pid, o.id]); });
export const remind = (v: Viewer, id: number) => tx(async () => {
  familyMay(v, 'send'); const { i, o } = await mineOnly(v, id, 'from'); if (i.status !== 'pending') bad('This interest was already answered', 'इसका जवाब आ चुका है');
  const r = (await one<{ n: number; t: number | null }>(sql`SELECT COUNT(*) n, MAX(at) t FROM interest_remind WHERE interest_id = ${id}`))!; if (r.n >= 5) bad('You already sent five reminders', 'आप पाँच बार याद दिला चुके हैं'); if (r.t && r.t > now() - DAY) bad('You can send one reminder a day', 'दिन में एक ही बार याद दिला सकते हैं');
  await exec(sql`INSERT INTO interest_remind (interest_id, by_member, at) VALUES (${id}, ${v.mid}, ${now()})`); await tell(o.id, 'all', v.mid, 'remind', {}, 'profile/' + code(v.pid)); await home(v, 'all', 'reminded', { n: `${o.first} ${o.last}` }, 'profile/' + o.code);
});
export const answer = (v: Viewer, id: number, yes: boolean): Promise<'yes' | 'no' | 'wait'> => tx(async () => {
  mustBeLive(v); familyMay(v, 'answer'); const { i, o } = await mineOnly(v, id, 'to'), n = `${o.first} ${o.last}`, t = now(); if (i.status === 'accepted') return bad('This interest is already accepted', 'यह रिश्ता पहले से स्वीकार है');
  if (yes && !v.self && v.can.ask && !v.solo && await addon('vote') && await candidateJoined(v.pid)) { // the candidate has the final word
    if (i.wait_by) return 'wait';
    await exec(sql`UPDATE interest SET wait_by = ${v.mid}, wait_at = ${t} WHERE id = ${id}`); await exec(sql`INSERT INTO vote (profile_id, other_id, member_id, v, at) VALUES (${v.pid}, ${o.id}, ${v.mid}, 'yes', ${t}) ON DUPLICATE KEY UPDATE v = 'yes', at = ${t}`);
    await tell(v.pid, 'self', v.mid, 'needok', { n }, 'interests'); await home(v, 'elders', 'waits', { n, kid: v.kid }, 'interests'); await bumpProfiles([v.pid]); return 'wait';
  }
  if (!yes && i.status === 'declined') { await exec(sql`UPDATE interest SET wait_by = NULL, wait_at = NULL WHERE id = ${id}`); await bumpProfiles([v.pid]); return 'no'; }
  await exec(sql`UPDATE interest SET status = ${yes ? 'accepted' : 'declined'}, answer_by = ${v.mid}, answered = ${t}, wait_by = NULL, wait_at = NULL WHERE id = ${id}`);
  if (yes) await exec(sql`INSERT IGNORE INTO chat (lo, hi, created) VALUES (${i.lo}, ${i.hi}, ${t})`);
  await tell(o.id, 'all', v.mid, yes ? 'yes_in' : 'no_in', {}, 'profile/' + code(v.pid)); await home(v, 'all', yes ? 'yes' : 'no', { n }, 'profile/' + o.code); return yes ? 'yes' : 'no';
});
const TAB = (v: Viewer, k: string) => k === 'in' ? sql`z.to_id = ${v.pid} AND z.status = 'pending'` : k === 'out' ? sql`z.from_id = ${v.pid} AND z.status = 'pending'` : k === 'ok' ? sql`z.status = 'accepted'` : sql`z.status = 'declined'`;
const J = (v: Viewer) => sql`JOIN interest z ON z.lo = LEAST(p.id, ${v.pid}) AND z.hi = GREATEST(p.id, ${v.pid})`;
export async function interests(v: Viewer, tab: 'in' | 'out' | 'ok' | 'no', page = 0) {
  const m = await mine(v), c = (await one(sql`SELECT IFNULL(SUM(${TAB(v, 'in')}), 0) c_in, IFNULL(SUM(${TAB(v, 'out')}), 0) c_out, IFNULL(SUM(${TAB(v, 'ok')}), 0) c_ok, IFNULL(SUM(${TAB(v, 'no')}), 0) c_no FROM profile p ${J(v)} WHERE ${visible(v, m)}`))!;
  await readRoute(v.mid, 'interests');
  return { counts: { in: Number(c.c_in), out: Number(c.c_out), ok: Number(c.c_ok), no: Number(c.c_no) }, list: await cards(v, m, { where: TAB(v, tab), join: J(v), order: sql`z.wait_by IS NULL, IFNULL(z.answered, z.created) DESC`, limit: PAGE, offset: page * PAGE }), page };
}
export async function waiting(v: Viewer, n = 4) { const m = await mine(v); return { total: (await one<{ n: number }>(sql`SELECT COUNT(*) n FROM profile p ${J(v)} WHERE ${visible(v, m)} AND ${TAB(v, 'in')}`))!.n, list: await cards(v, m, { where: TAB(v, 'in'), join: J(v), order: sql`z.wait_by IS NULL, z.created DESC`, limit: n }) }; }
export async function needOk(v: Viewer) { if (!v.self || v.solo || !await addon('vote')) return null; const m = await mine(v); return (await cards(v, m, { where: sql`z.to_id = ${v.pid} AND z.wait_by IS NOT NULL AND z.status <> 'accepted'`, join: J(v), order: sql`z.wait_at`, limit: 1 }))[0] || null; }
