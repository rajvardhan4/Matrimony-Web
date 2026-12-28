/* The only door from the pages (app/) to the data. It uses the same login check and the same rules as the API. */
import { cookies, headers } from 'next/headers';
import { member, staff } from './api.ts';
import { SITE_URL, TEST_MODE } from './env.ts';
import { AppError } from './errors.ts';
import { me, publicConfig } from './data/home.ts';
import { open, openCodes as codes, shared } from './data/marks.ts';
import { ready } from './data/migrate.ts';
import { limit } from './data/limits.ts';
import { ipOf } from './util.ts';
const request = async () => { const h = await headers(); return new Request(SITE_URL, { headers: { cookie: h.get('cookie') || '' } }); };
export const lang = async (): Promise<'en' | 'hi'> => (await cookies()).get('lang')?.value === 'hi' ? 'hi' : 'en';
export async function start() { await ready(); const [cfg, v, l] = [await publicConfig(), await member(await request()), await lang()]; return { cfg, lang: v ? v.lang : l, me: v ? await me(v) : null }; }
export async function look() { await ready(); return { cfg: await publicConfig(), lang: await lang() }; }
export async function publicProfile(kind: 's' | 'p', id: string) {
  try { await ready(); await limit('open:' + ipOf(await headers()), 120, 36e5); return { ...await look(), p: kind === 's' ? await shared(id.slice(0, 64)) : await open(id.slice(0, 20)) }; } catch (e) { if (e instanceof AppError) return null; throw e; }
}
export const isStaff = async () => { await ready(); return !!await staff(await request()); };
export const openCodes = async () => { await ready(); return codes(); };
/** Name and community for titles. Works also before the tables exist, so the setup page can open. */
export async function brand() { try { await ready(); const c = await publicConfig(); return { name: c.brand, community: c.community }; } catch { return { name: 'MaheshMilan', community: '' }; } }
export { SITE_URL, TEST_MODE };
