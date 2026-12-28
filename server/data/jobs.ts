/* Timed work, started by Hostinger cron jobs. Every step leaves a mark in job_mark first, so running it twice does nothing twice. */
import { all, exec, sql } from '../db.ts';
import { DAY, day, HR, now } from '../util.ts';
import { drop } from '../files.ts';
import { sendMail } from '../services/mail.ts';
import { sendSms } from '../services/sms.ts';
import { SITE_URL } from '../env.ts';
import { mine, readersOf } from './access.ts';
import { config } from './config.ts';
import { EXT, wipe } from './family.ts';
import { tell } from './notify.ts';
import { till } from './premium.ts';
import type { Viewer } from './session.ts';
import { daily } from './view.ts';
const once = async (k: string) => (await exec(sql`INSERT IGNORE INTO job_mark (k, at) VALUES (${k.slice(0, 120)}, ${now()})`)).n > 0;
const each = async <T>(l: T[], f: (x: T) => Promise<void>) => { let n = 0; for (const x of l) try { await f(x); n++; } catch (e) { console.error('job', (e as Error).message); } return n; };
const fmt = (t: string) => `${+t.slice(0, 2) % 12 || 12}:${t.slice(3)} ${+t.slice(0, 2) < 12 ? 'am' : 'pm'}`;

export async function hourly() {
  const t = now(), d = day(), out: Record<string, number> = {};
  out.meetings = await each(await all(sql`SELECT x.*, a.first af, b.first bf FROM meeting x JOIN profile a ON a.id = x.from_id JOIN profile b ON b.id = x.to_id WHERE x.status = 'ok' AND x.day BETWEEN ${d} AND ${day(t + DAY)} LIMIT 500`), async x => { if (!await once(`meet:${x.id}:${x.day}`)) return; const when = `${x.day === d ? 'today' : 'tomorrow'}, ${fmt(x.time)}`; await tell(x.from_id, readersOf(x.room, x.from_id, x.to_id), null, 'meet_soon', { type: x.type, when, n: x.bf }, 'meets'); await tell(x.to_id, readersOf(x.room, x.to_id, x.from_id), null, 'meet_soon', { type: x.type, when, n: x.af }, 'meets'); });
  out.premium = await each(await all(sql`SELECT id, premium_until u FROM profile WHERE premium_until BETWEEN ${t} AND ${t + 7 * DAY} LIMIT 1000`), async x => { const step = x.u - t < DAY ? 'last' : 'week'; if (await once(`prem:${x.id}:${x.u}:${step}`)) await tell(x.id, 'all', null, 'prem_end', { till: till(x.u) }, 'plan'); });
  out.ended = await each(await all(sql`SELECT id, premium_until u FROM profile WHERE premium_until BETWEEN ${t - 3 * DAY} AND ${t} LIMIT 1000`), async x => { if (await once(`premoff:${x.id}:${x.u}`)) await tell(x.id, 'all', null, 'prem_off', {}, 'plan'); });
  out.waiting = await each(await all(sql`SELECT i.id, i.to_id, p.first FROM interest i JOIN profile p ON p.id = i.from_id AND p.status = 'active' WHERE i.status = 'pending' AND i.created BETWEEN ${t - 10 * DAY} AND ${t - 3 * DAY} AND NOT EXISTS (SELECT 1 FROM mark b WHERE b.kind = 'block' AND ((b.profile_id = i.to_id AND b.other_id = i.from_id) OR (b.profile_id = i.from_id AND b.other_id = i.to_id))) LIMIT 1000`), async x => { if (await once(`int:${x.id}`)) await tell(x.to_id, 'all', null, 'pending', { n: x.first }, 'interests'); });
  out.alerts = await alerts(); await exec(sql`DELETE FROM rate WHERE \`until\` < ${t}`); await exec(sql`DELETE FROM otp WHERE expires < ${t - DAY}`); await exec(sql`DELETE FROM session WHERE expires < ${t}`); await exec(sql`DELETE FROM typing WHERE \`until\` < ${t}`); return out;
}
/** Email and SMS only say that something is new, with a link. They never carry the text of a private message. */
async function alerts() {
  const t = now(), c = await config(), l = await all(sql`SELECT m.id, m.first, m.email, m.phone, m.lang, m.al_email, m.al_sms, m.mailed_at, m.texted_at, COUNT(*) n, SUM(n.kind IN ('in', 'yes_in', 'needok')) big FROM notif n JOIN member m ON m.id = n.member_id JOIN profile p ON p.id = m.profile_id
    WHERE n.is_read = 0 AND n.kind <> 'daily' AND n.created BETWEEN ${t - 2 * DAY} AND ${t - HR / 2} AND m.status = 'active' AND m.last_active < ${t - HR / 2} AND p.status = 'active' AND (p.solo = 0 OR m.rel = 'self') AND n.created > GREATEST(m.mailed_at, m.texted_at) GROUP BY m.id LIMIT 300`);
  return each(l, async m => {
    const hi = m.lang === 'hi';
    if (m.al_email && m.email && m.mailed_at < t - 20 * HR && (await exec(sql`UPDATE member SET mailed_at = ${t} WHERE id = ${m.id} AND mailed_at = ${m.mailed_at}`)).n) await sendMail(m.email, c.brand, hi ? `${m.n} नई सूचनाएँ आपकी राह देख रही हैं` : `${m.n} new ${m.n === 1 ? 'update is' : 'updates are'} waiting for you`, hi ? [`नमस्ते ${m.first},`, `${c.brand} पर आपके लिए ${m.n} नई सूचनाएँ हैं।`, 'ये ईमेल सेटिंग में बंद कर सकते हैं।'] : [`Namaste ${m.first},`, `You have ${m.n} new ${m.n === 1 ? 'notification' : 'notifications'} on ${c.brand}.`, 'You can switch these emails off in Settings.'], { text: hi ? 'खोलें' : 'Open', path: '/notifs' });
    else if (m.al_sms && m.phone && Number(m.big) && m.texted_at < t - 3 * DAY && (await exec(sql`UPDATE member SET texted_at = ${t} WHERE id = ${m.id} AND texted_at = ${m.texted_at}`)).n) await sendSms(m.phone, 'alert', { LINK: SITE_URL });
  });
}
export async function nightly() {
  const t = now(), d = day(), out: Record<string, number> = {};
  out.daily = await each(await all(sql`SELECT p.*, (SELECT MIN(id) FROM member m WHERE m.profile_id = p.id AND m.status = 'active') mid FROM profile p WHERE p.status = 'active' AND p.set_sugg <> 'none' AND p.last_active > ${t - 45 * DAY} ORDER BY p.id LIMIT 5000`), async p => { if (!await once(`daily:${p.id}:${d}`)) return; const v = { pid: p.id, mid: p.mid, gender: p.gender } as Viewer, n = await daily(v, await mine(v)); if (n) await tell(p.id, 'all', null, 'daily', { c: n }, 'matches/daily'); });
  const b = await all(sql`SELECT id, mime FROM biodata WHERE profile_id IS NULL AND created < ${t - 2 * DAY}`); await exec(sql`DELETE FROM biodata WHERE profile_id IS NULL AND created < ${t - 2 * DAY}`); await drop('bio', b.map(x => `${x.id}.${EXT[x.mime] || 'bin'}`)); out.biodata = b.length;
  await exec(sql`UPDATE payment SET status = 'failed' WHERE status = 'created' AND created < ${t - 3 * DAY}`); await exec(sql`DELETE FROM notif WHERE created < ${t - 180 * DAY}`); await exec(sql`DELETE FROM activity WHERE created < ${t - 365 * DAY}`); await exec(sql`DELETE FROM share_link WHERE expires < ${t}`); await exec(sql`DELETE FROM job_mark WHERE at < ${t - 120 * DAY}`); await exec(sql`DELETE FROM daily_match WHERE day < ${day(t - 60 * DAY)}`); await exec(sql`DELETE FROM invite WHERE expires < ${t - 30 * DAY}`);
  const empty = await all<{ id: number }>(sql`SELECT p.id FROM profile p WHERE p.created < ${t - 21 * DAY} AND NOT EXISTS (SELECT 1 FROM member m WHERE m.profile_id = p.id AND m.status <> 'removed') AND NOT EXISTS (SELECT 1 FROM invite i WHERE i.profile_id = p.id AND i.status = 'sent') AND NOT EXISTS (SELECT 1 FROM payment y WHERE y.profile_id = p.id AND y.status = 'paid') LIMIT 50`); out.empty = await each(empty, x => wipe(x.id)); return out; // registered for a candidate who never opened the invite
}
