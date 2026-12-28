/* Turns an uploaded picture into safe square JPEG files. Re-encoding removes location data and anything hidden in the file.
   One picture at a time, because the hosting plan has little memory. */
import sharp from 'sharp';
import { bad } from './errors.ts';
sharp.concurrency(1); sharp.cache(false);
let line: Promise<unknown> = Promise.resolve();
const oneByOne = <T>(f: () => Promise<T>): Promise<T> => { const r = line.then(f, f); line = r.catch(() => { }); return r; };
export interface Pics { full: Buffer; card: Buffer; face: Buffer; blur: Buffer }
export function squares(input: Buffer): Promise<Pics> {
  return oneByOne(async () => {
    let W = 0, H = 0;
    try {
      const m = await sharp(input, { limitInputPixels: 60e6, failOn: 'error' }).metadata(); if (!['jpeg', 'png', 'webp'].includes(m.format || '')) return bad('Please choose a JPG, PNG or WebP photo', 'कृपया JPG, PNG या WebP फ़ोटो चुनें');
      const turned = (m.orientation || 1) >= 5; W = turned ? m.height! : m.width!; H = turned ? m.width! : m.height!;
    } catch (e) { if ((e as { status?: number }).status) throw e; return bad('This file is not a photo we can read. Please choose a JPG, PNG or WebP.', 'यह फ़ोटो पढ़ी नहीं जा सकी। JPG, PNG या WebP चुनें।'); }
    if (Math.min(W, H) < 160) return bad('This photo is too small. It must be at least 160 pixels.', 'यह फ़ोटो बहुत छोटी है। कम से कम 160 पिक्सेल चाहिए।');
    const s = Math.min(W, H), left = Math.round((W - s) / 2), top = Math.round((H - s) * .15), n = Math.min(1080, s);
    const full = await sharp(input, { limitInputPixels: 60e6 }).rotate().extract({ left, top, width: s, height: s }).resize(n, n).flatten({ background: '#ffffff' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
    const small = (x: number, q: number) => sharp(full).resize(x, x).jpeg({ quality: q }).toBuffer();
    // Blurred file: first made 14 pixels wide, so the face cannot be brought back from it.
    const tiny = await sharp(full).resize(14, 14).png().toBuffer();
    return { full, card: await small(480, 82), face: await small(160, 82), blur: await sharp(tiny).resize(240, 240, { kernel: 'cubic' }).blur(9).jpeg({ quality: 70 }).toBuffer() };
  });
}
/** A photo sent in a chat keeps its shape: one to open, and a small one for the conversation. */
export const chatPic = (input: Buffer) => oneByOne(async () => {
  const no = () => bad('Please choose a photo (JPG, PNG, WebP) or a PDF', 'कृपया फ़ोटो (JPG, PNG, WebP) या PDF चुनें');
  try { const m = await sharp(input, { limitInputPixels: 60e6 }).metadata(); if (!['jpeg', 'png', 'webp'].includes(m.format || '')) return no(); const at = (n: number, q: number) => sharp(input, { limitInputPixels: 60e6 }).rotate().resize(n, n, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true }).toBuffer(); return { full: await at(1600, 82), small: await at(520, 76) }; }
  catch (e) { if ((e as { status?: number }).status) throw e; return no(); }
});
export const wide = (input: Buffer) => oneByOne(async () => { // couple photos in success stories keep their shape
  try { const m = await sharp(input, { limitInputPixels: 60e6 }).metadata(); if (!['jpeg', 'png', 'webp'].includes(m.format || '') || Math.min(m.width!, m.height!) < 200) return bad('Please choose a larger JPG, PNG or WebP photo', 'कृपया बड़ी JPG, PNG या WebP फ़ोटो चुनें'); return await sharp(input, { limitInputPixels: 60e6 }).rotate().resize(1000, 1000, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer(); }
  catch (e) { if ((e as { status?: number }).status) throw e; return bad('This photo could not be read', 'यह फ़ोटो पढ़ी नहीं जा सकी'); }
});
