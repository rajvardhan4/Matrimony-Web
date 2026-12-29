/* "Who wrote this?" Every message, interest, vote and notification carries one of these, made here from the login that did it. */
import { all, sql } from '../db.ts';
import { code } from '../util.ts';
import { addon } from './access.ts';
import type { Rel } from '../../lib/lists.ts';
/** i = login, n = first name, r = the side of the family (mother and father are both "parents"), e = mother or father, when they have said which, p = profile, k = the candidate's first name, f = face photo */
export interface Who { i: number; n: string; r: 'self' | 'parents' | 'brother' | 'sister' | 'other'; e?: 'mother' | 'father'; p: string; k: string; f: string | null }
export const group = (r: Rel): Who['r'] => r === 'parent' || r === 'mother' || r === 'father' ? 'parents' : r;
export type Size = 'full' | 'card' | 'face';
export const pic = (id: string | null, size: Size, blur = false) => id ? `/api/v1/photos/${id}/${size}${blur ? '?v=b' : ''}` : null;
/** pid = the profile that is looking. Faces follow the same rules as photos: approved only, blurred when the family wants that. */
export async function people(pid: number, ids: (number | null | undefined)[]): Promise<Map<number, Who>> {
  const l = [...new Set(ids.filter((x): x is number => !!x))]; if (!l.length) return new Map();
  const blurOn = await addon('blur');
  const r = await all(sql`SELECT m.id, m.first, m.rel, m.profile_id pid, p.first kid, p.set_photo_priv priv,
      IF(m.rel = 'self', NULL, (SELECT f.id FROM photo f WHERE f.profile_id = m.profile_id AND f.member_id = m.id AND (f.status = 'ok' OR (f.status = 'new' AND m.profile_id = ${pid})) ORDER BY f.created DESC LIMIT 1)) mf,
      IF(m.rel = 'self', (SELECT f.id FROM photo f WHERE f.profile_id = m.profile_id AND f.member_id IS NULL AND (f.status = 'ok' OR (f.status = 'new' AND m.profile_id = ${pid})) ORDER BY f.is_main DESC, f.created LIMIT 1), NULL) sf,
      EXISTS (SELECT 1 FROM interest i WHERE i.lo = LEAST(m.profile_id, ${pid}) AND i.hi = GREATEST(m.profile_id, ${pid}) AND i.status = 'accepted') con
    FROM member m JOIN profile p ON p.id = m.profile_id WHERE m.id IN (${l})`);
  return new Map(r.map(x => [x.id, { i: x.id, n: x.first, r: group(x.rel), ...(x.rel === 'mother' || x.rel === 'father' ? { e: x.rel } : {}), p: code(x.pid), k: x.kid, f: pic(x.mf || x.sf, 'face', !!x.sf && blurOn && !!x.priv && !x.con && x.pid !== pid) }]));
}
export const label = (w: Who, hi: boolean) => w.r === 'self' ? (hi ? 'स्वयं' : 'Self') : hi ? `${w.k}: ${{ parents: 'माता-पिता', mother: 'माता', father: 'पिता', brother: 'भाई', sister: 'बहन', other: 'रिश्तेदार' }[w.e || w.r]}` : `${w.k}${/s$/i.test(w.k) ? '’' : '’s'} ${{ parents: 'Parents', mother: 'Mother', father: 'Father', brother: 'Brother', sister: 'Sister', other: 'Relative' }[w.e || w.r]}`;
