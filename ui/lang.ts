/* Language, dates and money. LG is set once per page view; private pages are drawn only in the browser, so it can never mix two people. */
import { HI } from '../lib/lists.ts';
export type Lang = 'en' | 'hi';
export let LG: Lang = 'en';
export const setLG = (l: Lang) => { LG = l; };
export const T = (en: string, hi?: string) => LG === 'hi' && hi ? hi : en;
/** The word for a choice from lib/lists.ts in the chosen language. */
export const W = (s: string) => LG === 'hi' ? HI[s] || s : s;
export const poss = (n: string) => n + (/s$/i.test(n) ? '’' : '’s');
const loc = () => LG === 'hi' ? 'hi-IN' : 'en-IN';
export function ago(t: number) {
  const m = Math.max(0, (Date.now() - t) / 6e4), hi = LG === 'hi'; if (m < 1) return hi ? 'अभी' : 'now'; if (m < 60) return Math.floor(m) + (hi ? ' मिनट पहले' : ' min ago'); if (m < 1440) return Math.floor(m / 60) + (hi ? ' घंटे पहले' : ' h ago');
  const d = Math.floor(m / 1440); return d === 1 ? (hi ? 'कल' : 'yesterday') : d < 60 ? d + (hi ? ' दिन पहले' : ' days ago') : new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' });
}
export const clock = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const longDay = (t = Date.now()) => new Date(t).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
export function dayOf(t: number) { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d === 0 ? T('Today', 'आज') : d === 1 ? T('Yesterday', 'कल') : longDay(t); }
/** 1998-08-12 becomes 12 Aug 1998 */
export const dstr = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString(loc(), { ...o, timeZone: 'UTC' }) : '';
export const tstr = (t: string | null) => t ? `${+t.slice(0, 2) % 12 || 12}:${t.slice(3, 5)} ${+t.slice(0, 2) < 12 ? 'am' : 'pm'}` : '';
const abroad = () => { try { return !/Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return false; } };
export const when = (d: string, t: string) => `${dstr(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${tstr(t)}${abroad() ? T(' (India time)', ' (भारत का समय)') : ''}`;
export const inr = (n: number) => !n ? T('Not shared', 'नहीं बताया') : n >= 100 ? `₹${n / 100} ${T('crore', 'करोड़')}` : `₹${n} ${T('lakh', 'लाख')}`;
export const rs = (n: number) => '₹' + n.toLocaleString('en-IN');
export const today = () => new Date(Date.now() + 198e5).toISOString().slice(0, 10);
export const phoneShow = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
