/* Brand, community (empty = for everybody), price and switches. Kept in the database, changed in Admin > Settings. */
import { all, exec, sql } from '../db.ts';
import { ADDONS } from '../../lib/lists.ts';
import { parse } from '../util.ts';
export interface Config { brand: string; community: string; price: number; days: number; helpline: string; hours: string; hours_hi: string; support: string; addons: Record<string, boolean>; limit: number }
export const DEFAULTS: Config = { brand: 'Mahesh Milan', community: '', price: 3000, days: 365, helpline: '', hours: 'Every day, 9 am to 9 pm', hours_hi: 'हर दिन, सुबह 9 से रात 9', support: '', addons: Object.fromEntries(ADDONS.map(a => [a[0], true])), limit: 50 };
let mem: { t: number; v: Config } | null = null;
export async function config(): Promise<Config> {
  if (mem && Date.now() - mem.t < 5000) return mem.v;
  const l = await all<{ k: string; v: string }>(sql`SELECT k, v FROM config`).catch(e => { if ((e as { errno?: number }).errno === 1146) return []; throw e; }); // before the first setup there are no tables
  const r = Object.fromEntries(l.map(x => [x.k, parse<unknown>(x.v, null)]));
  const v = { ...DEFAULTS, ...r } as Config; v.addons = { ...DEFAULTS.addons, ...v.addons }; mem = { t: Date.now(), v }; return v;
}
export async function setConfig(k: keyof Config, v: unknown) { const s = JSON.stringify(v); await exec(sql`INSERT INTO config (k, v) VALUES (${k}, ${s}) ON DUPLICATE KEY UPDATE v = ${s}`); mem = null; }
