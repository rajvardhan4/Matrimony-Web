/* What the page knows about itself: who is logged in, the settings, the open sheet, messages, the compare list, moving between pages. */
import { useSyncExternalStore, type ReactNode } from 'react';
import type { MeData, publicConfig } from '../server/data/home.ts';
import type { Who } from '../server/data/people.ts';
import { ApiError, words } from './api.ts';
export type Cfg = Awaited<ReturnType<typeof publicConfig>>;
export interface Banner { id: number; by: Who | null; text: string; route: string }
interface State { toast: { n: number; t: string; bad?: boolean } | null; sheet: { title: string; body: ReactNode; n: number } | null; banner: Banner | null; cmp: string[] }
/** Set by App before anything below it is drawn. */
export const S: { me: MeData | null; cfg: Cfg; narrow: boolean } = { me: null, cfg: null as unknown as Cfg, narrow: false };
let st: State = { toast: null, sheet: null, banner: null, cmp: [] }; const subs = new Set<() => void>(), EMPTY = st;
const set = (x: Partial<State>) => { st = { ...st, ...x }; subs.forEach(f => f()); };
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => st, () => EMPTY);
let n = 0, tt: ReturnType<typeof setTimeout>, bt: ReturnType<typeof setTimeout>, opener: HTMLElement | null = null;
export const say = (t: string, bad = false) => { set({ toast: { n: ++n, t, bad } }); clearTimeout(tt); tt = setTimeout(() => set({ toast: null }), Math.max(3200, t.length * 60)); };
export const openSheet = (title: string, body: ReactNode) => { if (!st.sheet) opener = document.activeElement as HTMLElement; set({ sheet: { title, body, n: ++n } }); };
export const closeSheet = () => { if (!st.sheet) return; set({ sheet: null }); const o = opener; opener = null; setTimeout(() => o?.isConnected && o.focus({ preventScroll: true }), 0); };
export const showBanner = (b: Banner) => { set({ banner: b }); clearTimeout(bt); bt = setTimeout(() => set({ banner: null }), 6000); };
export const hideBanner = () => set({ banner: null });
let premium: () => void = () => { }; export const whenPremium = (f: () => void) => { premium = f; };
/** Shows why something did not work. A missing Premium opens the Premium sheet instead of a dead end. */
export const fail = (e: unknown) => { if (e instanceof ApiError && e.code === 'login') return; if (e instanceof ApiError && e.code === 'premium') { say(words(e), true); premium(); } else say(words(e), true); if (!(e instanceof ApiError)) console.error(e); };

/* ---------- compare: kept on this device, per profile ---------- */
const key = () => 'cmp:' + (S.me?.profile.code || '');
export const loadCmp = () => { try { set({ cmp: (JSON.parse(localStorage.getItem(key()) || '[]') as string[]).slice(0, 3) }); } catch { set({ cmp: [] }); } };
export const setCmp = (l: string[]) => { set({ cmp: l }); try { localStorage.setItem(key(), JSON.stringify(l)); } catch { /* private window */ } };

/* ---------- moving between pages: real addresses, no reload ---------- */
let depth = 0; export const pop = { is: false };
export function go(to: string, replace = false) { const u = to.startsWith('/') ? to : '/' + to; closeSheet(); hideBanner(); pop.is = false; if (u === location.pathname) return; if (replace) history.replaceState(null, '', u); else { depth++; history.pushState(null, '', u); } }
export function back(other = '/') { if (depth > 0) history.back(); else go(other, true); }
export const popped = () => { depth = Math.max(0, depth - 1); pop.is = true; closeSheet(); };
export const keep = { get: <R,>(k: string, d: R): R => { try { const x = sessionStorage.getItem(k); return x ? JSON.parse(x) as R : d; } catch { return d; } }, set: (k: string, v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
