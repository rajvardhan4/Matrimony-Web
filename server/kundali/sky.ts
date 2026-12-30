/* Where the Moon, Mars and the rising sign stood at birth. Astronomy: "astronomy-engine" (MIT licence, free for paid sites).
   Zodiac: sidereal, Lahiri (Chitrapaksha) ayanamsa, the one used in Indian government almanacs. */
import * as A from 'astronomy-engine';
import { SPLIT } from '../../lib/koot.ts';

/** Lahiri ayanamsa in degrees: 23.857 at the year 2000, growing with the precession of the equinoxes. */
export function lahiri(d: Date) { const T = (d.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5 / 36525; return 23.85709 + (5028.796195 * T + 1.1054348 * T * T) / 3600; }
const mod = (x: number) => ((x % 360) + 360) % 360;
export const moon = (d: Date) => mod(A.EclipticGeoMoon(d).lon - lahiri(d));
export const mars = (d: Date) => mod(A.Ecliptic(A.GeoVector(A.Body.Mars, d, true)).elon - lahiri(d));
export function lagna(d: Date, lat: number, lng: number) {
  const r = Math.PI / 180, th = mod(A.SiderealTime(d) * 15 + lng) * r, e = A.e_tilt(A.MakeTime(d)).tobl * r;
  return mod(Math.atan2(Math.cos(th), -(Math.sin(th) * Math.cos(e) + Math.tan(lat * r) * Math.sin(e))) / r - lahiri(d));
}
/** Local clock time at the birth place, with its real time zone (and old summer times), to one moment in time. */
export function moment(date: string, time: string, tz: string): Date {
  const want = Date.parse(`${date}T${time}:00Z`); let t = want;
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  for (let i = 0; i < 3; i++) { const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, x.value])); t += want - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`); }
  return new Date(t);
}
export interface Birth { np: number; nak: number; pada: number; rashi: number; mangal: boolean; lagna: number; moon: number }
export function birth(date: string, time: string, lat: number, lng: number, tz: string): Birth {
  const d = moment(date, time, tz), m = moon(d), np = Math.floor(m / (360 / 108)), L = Math.floor(lagna(d, lat, lng) / 30), house = (Math.floor(mars(d) / 30) - L + 12) % 12 + 1;
  const late = m % 30 >= 15 ? SPLIT.indexOf(np) : -1; // the part of the quarter after the middle of the sign, see lib/koot.ts
  return { np: late < 0 ? np : 108 + late, nak: np >> 2, pada: np % 4, rashi: Math.floor(np / 9), mangal: [1, 4, 7, 8, 12].includes(house), lagna: L, moon: m };
}
