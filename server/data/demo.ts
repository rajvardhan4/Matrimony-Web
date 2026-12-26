/* Sample profiles, so that people who test the site see it full. Staff adds and removes them in Admin > Settings.
   They have no login and no phone number, and each one says in its own words that it is a sample. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { all, exec, one, setAll, sql, tx } from '../db.ts';
import { DAY, HR, MIN, now } from '../util.ts';
import { findPlace } from '../places.ts';
import { log } from './access.ts';
import { partnerWish } from './auth.ts';
import { wipe } from './family.ts';
import { limit } from './limits.ts';
import { FIELDS, star } from './own.ts';
import { staffPhoto } from './photos.ts';
import type { Staff } from './session.ts';

const DEMO = 'demo', STEP = 3, DIR = path.join(process.cwd(), 'data', 'demo'); // STEP: so many in one request, the page asks again for the rest
interface Sample extends Record<string, unknown> { g: 'M' | 'F'; first: string; last: string; dob: string; h: number; marital: string; by: string; inc: number; ver: boolean; seen: number; img: string; pob: string; tob: string }
const people = async () => JSON.parse(await fs.readFile(path.join(DIR, 'people.json'), 'utf8')) as Sample[];
const mine = () => all<{ id: number; first: string; last: string; dob: string; pic: number }>(sql`SELECT p.id, p.first, p.last, p.dob, EXISTS (SELECT 1 FROM photo f WHERE f.profile_id = p.id) pic FROM profile p WHERE p.flag = ${DEMO} ORDER BY p.id`);
const key = (p: { first: string; last: string; dob: string }) => `${p.first} ${p.last}|${p.dob}`;
export const demoCount = async () => ({ on: (await mine()).length, all: (await people()).length });

export async function addDemo(s: Staff) {
  const l = await people(), ready = await tx(async () => {
    await limit('demo', 200, HR); // first: its row lock makes a second click wait for this one
    const here = new Set((await mine()).map(key)), t = now(), todo = l.filter(p => !here.has(key(p)));
    for (const p of todo.slice(0, STEP)) {
      const n = l.indexOf(p), made = t - (2 + n) * DAY, seen = t - p.seen * MIN, pl = findPlace(p.pob), f = { ...p, height: p.h, income: p.inc, tob: p.tob, pob: pl?.name || p.pob, ...(pl ? { pob_lat: pl.lat, pob_lng: pl.lng, pob_tz: pl.tz } : {}) }, keys = [...FIELDS, 'pob_lat', 'pob_lng', 'pob_tz'];
      const r = await exec(sql`INSERT INTO profile (status, gender, first, last, created_by, dob, marital, flag, verified, last_active, created, approved_at) VALUES ('active', ${p.g}, ${p.first}, ${p.last}, ${p.by}, ${p.dob}, ${p.marital}, ${DEMO}, ${p.ver}, ${seen}, ${made}, ${made})`);
      await exec(sql`UPDATE profile SET ${setAll(Object.fromEntries(Object.entries(f).filter(([k]) => keys.includes(k))), keys)} WHERE id = ${r.id}`);
      await exec(sql`INSERT INTO member (profile_id, rel, first, name, last_active, created) VALUES (${r.id}, 'self', ${p.first}, ${`${p.first} ${p.last}`}, ${seen}, ${made})`); // no phone and no password: nobody can log in
      await partnerWish(r.id, p.g, p.dob, p.h, p.marital); await star(r.id);
    }
    if (todo.length === l.length) await log(s.id, `Added ${l.length} sample profiles`); return todo.length - Math.min(STEP, todo.length);
  });
  const img = new Map(l.map(p => [key(p), p.img])); for (const p of await mine()) { const f = img.get(key(p)); if (f && !Number(p.pic)) await staffPhoto(p.id, await fs.readFile(path.join(DIR, f + '.jpg'))); }
  return { left: ready, ...await demoCount() };
}
export async function removeDemo(s: Staff) {
  const l = await mine(); for (const p of l.slice(0, STEP * 2)) if (await one(sql`SELECT 1 x FROM profile WHERE id = ${p.id} AND flag = ${DEMO}`)) await wipe(p.id);
  const left = Math.max(0, l.length - STEP * 2); if (l.length && !left) await log(s.id, 'Removed the sample profiles'); return { left, ...await demoCount() };
}
