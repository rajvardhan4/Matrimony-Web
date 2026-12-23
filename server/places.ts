/* Birth places with position and time zone. Source: GeoNames (geonames.org), CC BY 4.0. Read from a packed file, kept in memory as text to stay light. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './env.ts';
export interface Place { name: string; lat: number; lng: number; tz: string }
let D: { zones: string[]; text: string; low: string } | null = null, timer: NodeJS.Timeout | undefined;
function data() {
  if (!D) { const t = zlib.gunzipSync(fs.readFileSync(path.join(/* turbopackIgnore: true */ ROOT, 'data', 'places.tsv.gz'))).toString('utf8'), i = t.indexOf('\n'); const text = t.slice(i); D = { zones: t.slice(0, i).split('|'), text, low: fold(text) }; }
  clearTimeout(timer); timer = setTimeout(() => { D = null; }, 5 * 60e3); timer.unref?.(); return D; // give the memory back when nobody searches
}
const fold = (s: string) => s.toLowerCase(); // same length as the original, so positions match
const row = (d: NonNullable<typeof D>, at: number): Place => { const e = d.text.indexOf('\n', at), [n, c, s, la, lo, z] = d.text.slice(at, e < 0 ? undefined : e).split('\t'); return { name: [n, s, c].filter(Boolean).join(', '), lat: +la, lng: +lo, tz: d.zones[+z] }; };
export function places(q: string, n = 8): Place[] {
  const s = fold(q.trim()).replace(/[\t\n]/g, ' '), first = s.split(',')[0].trim(); if (first.length < 2) return [];
  const d = data(), o: Place[] = [], rest = s.split(',').slice(1).map(x => x.trim()).filter(Boolean);
  for (let i = d.low.indexOf('\n' + first); i >= 0 && o.length < n; i = d.low.indexOf('\n' + first, i + 1)) { const p = row(d, i + 1); if (rest.every(r => fold(p.name).includes(r)) && !o.some(x => x.name === p.name)) o.push(p); }
  return o;
}
/** Exact place as chosen from the list. A plain city name is also fine: the first (biggest, India first) one is taken. */
export function findPlace(q: string): Place | null { const s = fold(q.trim()); if (!s) return null; const l = places(q, 40); return l.find(p => fold(p.name) === s) || l.find(p => fold(p.name).split(',')[0] === s.split(',')[0].trim()) || null; }
