/* Biodata: upload and read one, and make one as PDF. */
import { all, exec, one, sql } from '../db.ts';
import { bad, deny, gone } from '../errors.ts';
import { DAY, now, rid } from '../util.ts';
import { pdfText, readBio, type Bio } from '../bioread.ts';
import { biodataPdf } from '../biopdf.ts';
import { drop, put, read } from '../files.ts';
import { config } from './config.ts';
import { EXT } from './family.ts';
import { limit } from './limits.ts';
import { contactInfo } from './marks.ts';
import type { Viewer } from './session.ts';
import { profile } from './view.ts';
const kindOf = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : '';
export async function uploadBio(v: Viewer | null, data: Buffer, name: string, ip: string): Promise<{ id: string; fields: Bio; read: boolean; scan: boolean }> {
  await limit('bio:' + (v ? v.pid : ip), 15, DAY); const mime = kindOf(data); if (!mime) return bad('Please choose a PDF, JPG, PNG or WebP file', 'कृपया PDF, JPG, PNG या WebP फ़ाइल चुनें');
  let text = ''; if (mime === 'application/pdf') try { text = await pdfText(data); } catch { bad('This PDF could not be opened. It may be damaged or have a password.', 'यह PDF खुल नहीं सका। ख़राब हो सकता है या पासवर्ड लगा है।'); }
  const id = rid(), f = readBio(text); await put('bio', `${id}.${EXT[mime]}`, data); const old = v ? await all(sql`SELECT id, mime FROM biodata WHERE profile_id = ${v.pid}`) : [];
  await exec(sql`INSERT INTO biodata (id, profile_id, name, mime, created) VALUES (${id}, ${v?.pid ?? null}, ${name.replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 160) || 'biodata'}, ${mime}, ${now()})`);
  if (old.length) { await exec(sql`DELETE FROM biodata WHERE id IN (${old.map(x => x.id)})`); await drop('bio', old.map(x => `${x.id}.${EXT[x.mime]}`)); } return { id, fields: f, read: Object.keys(f).length >= 2, scan: text.replace(/\s/g, '').length < 40 };
}
export const myBio = async (v: Viewer) => { const b = await one(sql`SELECT name, created t FROM biodata WHERE profile_id = ${v.pid} ORDER BY created DESC LIMIT 1`); return b ? { name: b.name as string, t: b.t as number } : null; };
export async function myBioFile(v: Viewer) { const b = await one(sql`SELECT * FROM biodata WHERE profile_id = ${v.pid} ORDER BY created DESC LIMIT 1`); return b ? { data: await read('bio', `${b.id}.${EXT[b.mime]}`), mime: b.mime as string, name: b.name as string } : gone('No biodata uploaded yet', 'अभी कोई बायोडाटा नहीं है'); }
export async function pdf(v: Viewer, id: string) {
  const p = await profile(v, id); if (!p.own && !p.connected && !v.prem) deny('The full biodata needs Premium. After an accepted interest it is free.', 'पूरे बायोडाटा के लिए प्रीमियम चाहिए। रिश्ता स्वीकार होने पर मुफ़्त है।', 'premium');
  const f = p.photos[0]; let ph: Buffer | null = null; if (f && !p.blur) try { ph = await read('photo', `${f.id}.card.jpg`); } catch { /* file missing: PDF without a photo */ }
  let c = null; if (!p.own) { const i = await contactInfo(v, id); c = i.details; } else { const r = (await one(sql`SELECT contact_name name, contact_phone phone, contact_email email, address FROM profile WHERE id = ${v.pid}`))!; c = r as { name: string; phone: string; email: string; address: string }; }
  const { brand } = await config(), b = brand.replace(/[^A-Za-z0-9]+/g, ''); return { data: await biodataPdf(p, ph, brand, c), name: `${b ? b + '-' : ''}${p.code}.pdf` };
}
