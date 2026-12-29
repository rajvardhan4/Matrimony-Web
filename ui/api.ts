/* The only file of the website that talks to the API. Reads are cached per address, so going back is instant. */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { T } from './lang.ts';
export class ApiError extends Error { status: number; code: string; hi: string; data: unknown; constructor(status: number, code: string, en: string, hi = '', data: unknown = null) { super(en); this.status = status; this.code = code; this.hi = hi; this.data = data; } }
export const words = (e: unknown) => e instanceof ApiError ? T(e.message, e.hi) : T('Something went wrong. Please try again.', 'कुछ गड़बड़ हुई। फिर कोशिश करें।');
let onOut: (e: ApiError) => void = () => { };
/** Called when the login is no longer valid, for example because the candidate now uses the profile alone. */
export const whenLoggedOut = (f: (e: ApiError) => void) => { onOut = f; };
export async function api<R = { ok: true }>(method: string, path: string, body?: unknown): Promise<R> {
  const raw = body instanceof Blob || body instanceof FormData; let r: Response;
  const h: Record<string, string> = { 'x-app': '1' }; if (body !== undefined && !raw) h['content-type'] = 'application/json'; else if (body instanceof Blob) h['content-type'] = body.type || 'application/octet-stream';
  try { r = await fetch('/api/v1/' + path, { method, headers: h, body: body === undefined ? undefined : raw ? body as BodyInit : JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' }); }
  catch { throw new ApiError(0, 'offline', 'No internet connection. Please check and try again.', 'इंटरनेट नहीं है। जाँचकर फिर कोशिश करें।'); }
  const j = await r.json().catch(() => null) as (R & { error?: { code: string; en: string; hi: string; data: unknown } }) | null;
  if (r.ok && j !== null) return j; const e = new ApiError(r.status, j?.error?.code || 'error', j?.error?.en || r.status === 413 && 'This file is too big. Please choose one below 4 MB.' || 'The site is busy. Please try again in a moment.', j?.error?.hi || r.status === 413 && 'फ़ाइल बहुत बड़ी है। 4 MB से छोटी चुनें।' || 'साइट अभी व्यस्त है। थोड़ी देर में फिर कोशिश करें।', j?.error?.data);
  if (r.status === 401 && e.code === 'login') onOut(e); throw e;
}
interface Entry { data?: unknown; err?: unknown; t: number; busy?: Promise<void>; again?: boolean; subs: Set<() => void>; snap: Got<unknown>; run: () => Promise<unknown> }
export interface Got<R> { data?: R; err?: unknown }
const cache = new Map<string, Entry>(), NONE: Got<never> = {};
function load(e: Entry): Promise<void> {
  if (e.busy) { e.again = true; return e.busy; }
  const p = e.run().then(d => { e.data = d; e.err = undefined; }, x => { e.err = x; }).then(() => { e.t = Date.now(); e.busy = undefined; e.snap = { data: e.data, err: e.err }; e.subs.forEach(f => f()); if (e.again) { e.again = false; return load(e); } });
  e.busy = p; return p;
}
const entry = (key: string, run: () => Promise<unknown>) => { let e = cache.get(key); if (!e) { e = { t: 0, subs: new Set(), snap: NONE, run }; cache.set(key, e); if (cache.size > 150) for (const [k, x] of cache) if (!x.subs.size && k !== key) { cache.delete(k); break; } } return e; };
/** Reads an address and keeps it fresh. `body` turns it into a POST read (used by search). null = nothing to read yet. */
export function useApi<R>(path: string | null, body?: unknown): Got<R> & { reload: () => Promise<void> } {
  const b = body === undefined ? '' : JSON.stringify(body), key = path === null ? '' : path + '|' + b, get = useCallback(() => entry(key, () => api(b ? 'POST' : 'GET', path!, b ? JSON.parse(b) : undefined)), [key, path, b]);
  const sub = useCallback((f: () => void) => { if (!key) return () => { }; const e = get(); e.subs.add(f); return () => { e.subs.delete(f); }; }, [key, get]);
  const s = useSyncExternalStore(sub, () => key ? get().snap : NONE, () => NONE) as Got<R>;
  useEffect(() => { if (key) { const e = get(); if (!e.busy && Date.now() - e.t > 1500) void load(e); } }, [key, get]);
  return { ...s, reload: () => key ? load(get()) : Promise.resolve() };
}
/** Reads an address ahead, so that it opens at once later. */
export const warm = (path: string) => { const e = entry(path + '|', () => api('GET', path)); if (e.data === undefined && !e.busy) void load(e); };
export const seed = (path: string, data: unknown) => { const e = entry(path + '|', () => api('GET', path)); e.data = data; e.t = Date.now(); e.snap = { data }; e.subs.forEach(f => f()); };
export const peekData = <R,>(path: string) => cache.get(path + '|')?.data as R | undefined;
/** After every action and whenever the server says something changed: everything on the screen is read again. */
export async function refresh() { const l: Promise<void>[] = []; for (const e of cache.values()) if (e.subs.size) l.push(load(e)); else e.t = 0; await Promise.all(l); }
export const forget = () => { for (const [k, e] of cache) { if (!e.subs.size) cache.delete(k); else { e.data = undefined; e.err = undefined; e.t = 0; e.snap = NONE; } } };
