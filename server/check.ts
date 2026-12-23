/* Small checks for everything that comes from the browser. Fields that are not listed are dropped, so a fake "from" or "relation" never gets in. */
import { bad } from './errors.ts';
export type Check<T> = (x: unknown, name: string) => T;
export type Out<S> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never };
const L = (n: string) => n.replace(/_/g, ' ');
export const str = (max: number, min = 0, re?: RegExp): Check<string> => (x, n) => {
  const s = (typeof x === 'number' ? String(x) : typeof x === 'string' ? x : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (s.length < min) bad(`Please fill in: ${L(n)}`, `कृपया भरें: ${L(n)}`); if (s.length > max) bad(`Too long: ${L(n)} (at most ${max})`, `बहुत लंबा है: ${L(n)}`); if (s && re && !re.test(s)) bad(`Please check: ${L(n)}`, `कृपया जाँचें: ${L(n)}`); return s;
};
export const int = (lo: number, hi: number, d?: number): Check<number> => (x, n) => { if ((x === undefined || x === null || x === '') && d !== undefined) return d; const v = Number(x); if (typeof x === 'object' || !Number.isInteger(v) || v < lo || v > hi) bad(`Please check: ${L(n)}`, `कृपया जाँचें: ${L(n)}`); return v; };
export const bool: Check<boolean> = x => x === true || x === 1 || x === '1' || x === 'true';
export const oneOf = <const T extends readonly string[]>(l: T, d?: T[number]): Check<T[number]> => (x, n) => { if ((x === undefined || x === '' || x === null) && d !== undefined) return d; if (!l.includes(String(x))) bad(`Please choose: ${L(n)}`, `कृपया चुनें: ${L(n)}`); return String(x) as T[number]; };
export const list = (l: readonly string[] | null, max = 40): Check<string[]> => (x, n) => { const a = Array.isArray(x) ? x : typeof x === 'string' && x ? x.split(',') : []; if (a.length > max) bad(`Too many: ${L(n)}`); const o = a.map(v => String(v).trim().slice(0, 80)).filter(Boolean); if (l && o.some(v => !l.includes(v))) bad(`Please choose: ${L(n)}`); return [...new Set(o)]; };
export const date: Check<string> = (x, n) => { const s = String(x ?? ''); if (!/^\d{4}-\d\d-\d\d$/.test(s) || isNaN(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) bad(`Please check: ${L(n)}`, `कृपया तारीख़ जाँचें: ${L(n)}`); return s; };
export const time: Check<string> = (x, n) => { const s = String(x ?? ''); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) bad(`Please check: ${L(n)}`, `कृपया समय जाँचें: ${L(n)}`); return s; };
export const opt = <T>(c: Check<T>): Check<T | undefined> => (x, n) => x === undefined || x === null || x === '' ? undefined : c(x, n);
/** Keeps "not sent" (undefined) apart from "sent empty". For forms that save only some fields. */
export const sent = <T>(c: Check<T>): Check<T | undefined> => (x, n) => x === undefined ? undefined : c(x, n);
export function shape<S extends Record<string, Check<unknown>>>(s: S, x: unknown): Out<S> { const o = (x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as Record<string, unknown>, r: Record<string, unknown> = {}; for (const k of Object.keys(s)) r[k] = s[k](Object.hasOwn(o, k) ? o[k] : undefined, k); return r as Out<S>; }
export const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,20}$/i;
