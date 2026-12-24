import crypto from 'node:crypto';
import { APP_SECRET, TEST_MODE } from './env.ts';
export const now = () => Date.now();
export const MIN = 60e3, HR = 3600e3, DAY = 864e5;
export const code = (id: number) => 'SB' + id;
export const idOf = (c: unknown): number => { const m = /^SB(\d{1,9})$/i.exec(String(c || '').trim()); return m ? +m[1] : 0; };
export const rid = () => crypto.randomBytes(16).toString('base64url');
export const token = () => crypto.randomBytes(32).toString('base64url');
export const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
/** Keyed hash, so a leaked table of six-digit codes cannot be guessed back. */
export const mac = (s: string) => { if (!APP_SECRET && !TEST_MODE) throw new Error('APP_SECRET is missing'); return crypto.createHmac('sha256', APP_SECRET || 'local-test-only').update(s).digest('hex'); };
export const same = (a: string, b: string) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return crypto.timingSafeEqual(x, y); };
/** The calendar day in India, as YYYY-MM-DD. */
export const day = (t = Date.now()) => new Date(t + 330 * MIN).toISOString().slice(0, 10);
export const monthStart = () => Date.parse(day().slice(0, 8) + '01T00:00:00+05:30');
export function ageOn(dob: string, t = Date.now()) { const a = day(t).split('-').map(Number), b = dob.split('-').map(Number); return a[0] - b[0] - (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2]) ? 1 : 0); }
export function phone(x: unknown): string { // Indian 10-digit numbers get +91; anything else must carry its country code
  const s = String(x ?? '').replace(/[^\d+]/g, ''); if (/^[6-9]\d{9}$/.test(s)) return '+91' + s; if (/^0[6-9]\d{9}$/.test(s)) return '+91' + s.slice(1); if (/^91[6-9]\d{9}$/.test(s)) return '+' + s;
  if (/^\+91/.test(s)) return /^\+91[6-9]\d{9}$/.test(s) ? s : ''; return /^\+\d{8,14}$/.test(s) ? s : '';
}
/* A phone number written inside a text: Indian mobile numbers with or without spaces, others with their country code. Hindi digits count too. Years and incomes do not. */
const NUMBER = /(?<!\d)(?:(?:\+|00)?91[\s.-]*|0)?[6-9](?:[\s.()-]*\d){9}(?!\d)|\+\d(?:[\s.()-]*\d){7,14}/g;
const latin = (s: string) => s.replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x966));
export const hasPhone = (s: string) => latin(s).search(NUMBER) >= 0;
/** The same text without the numbers. */
export function dropPhone(s: string) { const t = latin(s); if (!hasPhone(t)) return s; let out = '', at = 0; for (const m of t.matchAll(NUMBER)) { out += s.slice(at, m.index); at = m.index + m[0].length; } return (out + s.slice(at)).replace(/[ \t]{2,}/g, ' ').trim(); }
/** Every other family reads these texts, so a phone number does not belong in them: numbers are only shown under Contact, where each view is counted. */
export const OPEN_TEXT = ['about', 'hobbies', 'relatives', 'sibs', 'f_business', 'edu', 'college', 'job', 'employer', 'father', 'father_job', 'mother', 'mother_job', 'native', 'gotra', 'community', 'culture', 'city', 'state', 'country'] as const;
/** For texts that came from a biodata or a CSV file: the number is taken out and the rest stays. */
export function cleanText<T extends Record<string, unknown>>(f: T): T { const o: Record<string, unknown> = { ...f }; for (const k of OPEN_TEXT) if (typeof o[k] === 'string') o[k] = dropPhone(o[k] as string); return o as T; }
const SC = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const scrypt = (p: string, salt: Buffer) => new Promise<Buffer>((ok, no) => crypto.scrypt(p.normalize('NFKC'), salt, 32, SC, (e, k) => e ? no(e) : ok(k)));
export async function hashPass(p: string) { const s = crypto.randomBytes(16); return `s1$${s.toString('base64')}$${(await scrypt(p, s)).toString('base64')}`; }
const NOBODY = Buffer.alloc(16, 7);
/** Always takes the same time, also when the person does not exist. */
export async function checkPass(p: string, h: string) { const [v, s, k] = (h || '').split('$'); const real = v === 's1' && s && k; const d = await scrypt(p, real ? Buffer.from(s, 'base64') : NOBODY); return !!real && crypto.timingSafeEqual(d, Buffer.from(k, 'base64')); }
export const otp6 = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');
export const pair = (a: number, b: number) => a < b ? { lo: a, hi: b } : { lo: b, hi: a };
export const cap = (s: string) => s.trim().replace(/\s+/g, ' ');
export const parse = <T>(s: unknown, d: T): T => { if (s && typeof s === 'object') return s as T; try { return JSON.parse(String(s)) ?? d; } catch { return d; } };

/** The visitor's address. Each proxy adds one entry at the end of X-Forwarded-For; earlier entries can be made up by the visitor. PROXY_HOPS says how many proxies of ours stand in front (1 on Hostinger, 2 with its CDN). */
export const ipOf = (h: Headers) => { const l = (h.get('x-forwarded-for') || '').split(',').map(x => x.trim()).filter(Boolean); return (l.at(-Math.min(l.length || 1, Math.max(1, +(process.env.PROXY_HOPS || 1)))) || 'local').slice(0, 45); };
