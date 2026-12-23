/* The small "anything new?" question. The only place to change if the site moves to WebSockets later.
   Every 2.5 seconds in an open chat, every 20 seconds elsewhere, never while the tab is hidden. */
import { api, refresh } from './api.ts';
import type { Who } from '../server/data/people.ts';
import type { Room } from '../lib/lists.ts';
export interface OpenChat { chat: number; room: Room; two: boolean; typing: (w: Who[]) => void }
let v = -1, timer: ReturnType<typeof setTimeout> | undefined, open: OpenChat | null = null, on = false, busy = false, fails = 0, news: () => void = () => { };
const wait = () => fails ? Math.min(60e3, 5e3 * 2 ** fails) : open ? 2500 : 20e3;
async function ask() {
  clearTimeout(timer); if (!on || document.hidden || busy) return; busy = true; const o = open;
  try {
    const r = await api<{ v: number; typing: Who[] }>('GET', o?.chat ? `pulse?chat=${o.chat}&room=${o.room}${o.two ? '&two=1' : ''}` : 'pulse'); fails = 0;
    if (o && o === open) o.typing(r.typing); if (v !== -1 && r.v !== v) { v = r.v; await refresh(); news(); } v = r.v;
  } catch { fails = Math.min(4, fails + 1); } finally { busy = false; if (on && !document.hidden) timer = setTimeout(ask, wait()); }
}
const seen = () => { if (document.hidden) clearTimeout(timer); else void ask(); };
export function startLive(first: number, f: () => void) { v = first; news = f; on = true; document.addEventListener('visibilitychange', seen); clearTimeout(timer); timer = setTimeout(ask, wait()); return () => { on = false; v = -1; clearTimeout(timer); document.removeEventListener('visibilitychange', seen); }; }
export function chatOpen(o: OpenChat) { open = o; clearTimeout(timer); if (on) timer = setTimeout(ask, 1200); return () => { if (open === o) open = null; }; }
