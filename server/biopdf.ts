/* The biodata as a one or two page PDF, with Hindi letters where the family wrote Hindi. Every page carries our logo and name at the top and at the bottom. */
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { ROOT, SITE_URL } from './env.ts';
import { height } from '../lib/lists.ts';
import type { Profile } from './data/view.ts';
const F: Record<string, Buffer> = {}; const font = (n: string) => F[n] ||= fs.readFileSync(path.join(/* turbopackIgnore: true */ ROOT, 'data', 'fonts', `mukta-${n}-normal.woff`));
type Contact = { name: string; phone: string; email: string; address: string } | null;
/** One page when the text fits with slightly smaller letters, otherwise two in the normal size. */
export async function biodataPdf(p: Profile, photo: Buffer | null, brand: string, contact: Contact): Promise<Buffer> { const a = await draw(p, photo, brand, contact, 1); if (a.pages < 2) return a.data; const b = await draw(p, photo, brand, contact, .9); return b.pages < a.pages ? b.data : a.data; }
async function draw(p: Profile, photo: Buffer | null, brand: string, contact: Contact, z: number): Promise<{ data: Buffer; pages: number }> {
  const d = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `${p.name}, ${p.code}`, Creator: brand } }), out: Buffer[] = []; d.on('data', b => out.push(b)); const done = new Promise<void>(ok => d.on('end', () => ok())); let pages = 1;
  for (const s of ['latin', 'devanagari']) for (const w of ['400', '600']) d.registerFont(s[0] + w, font(`${s}-${w}`));
  const W = 595 - 96, TOP = 82, END = 762, site = SITE_URL.replace(/^https?:\/\/(www\.)?/, ''), named = /[\u0900-\u097F]/.test(brand) ? 'd600' : 'l600';
  /* The wedding knot, the same drawing as on the website (ui/icons.tsx). */
  const knot = (x: number, y: number, w: number) => { d.save().translate(x, y).scale(w / 48).lineWidth(5.2).lineCap('round'); d.path('M4 35C13 35 17 27 24 20S34 6 40 9s3 12-4 13-11-2-12-2').stroke('#e2447c'); d.path('M44 35C35 35 31 27 24 20S14 6 8 9s-3 12 4 13 11-2 12-2').stroke('#2f62c9'); d.path('M20.5 23.7 24 20l3.3-3.6').stroke('#e2447c'); d.restore(); };
  const right = (t: string, y: number, size: number, color: string) => { d.font('l400').fontSize(size).fillColor(color); d.text(t, 547 - d.widthOfString(t), y, { lineBreak: false }); };
  const frame = () => {
    d.rect(0, 0, 595, 6).fill('#cc2a62'); knot(48, 19, 42); d.font(named).fontSize(20).fillColor('#2b1238').text(brand, 99, 21, { lineBreak: false }); right(site, 30, 9.5, '#665f7a'); d.moveTo(48, 64).lineTo(547, 64).lineWidth(.8).strokeColor('#f3c4d5').stroke();
    d.moveTo(48, 778).lineTo(547, 778).lineWidth(.8).strokeColor('#f3c4d5').stroke(); knot(48, 787, 27); d.font(named).fontSize(12.5).fillColor('#2b1238').text(brand, 82, 788, { lineBreak: false }); right(`Biodata ${p.code}, made on ${site}`, 790.5, 8.5, '#665f7a'); right("Please do not share without the family's permission.", 803, 8.5, '#8a839c'); d.rect(0, 836, 595, 6).fill('#cc2a62');
  };
  d.on('pageAdded', () => { pages++; frame(); }); frame();
  /* Each word gets the font that has its letters. Lines are broken here, because a line can use two fonts. */
  const write = (text: string, x: number, y: number, w: number, pt: number, bold = false, color = '#1d1730') => {
    const size = pt * z, wt = bold ? '600' : '400', use = (s: string) => d.font((/[\u0900-\u097F]/.test(s) ? 'd' : 'l') + wt).fontSize(size), lh = size * 1.42; d.fillColor(color); let cx = x, cy = y;
    for (const para of text.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/₹\s?/g, 'Rs ').replace(/′/g, "'").replace(/″/g, '"').split('\n')) { for (const word of para.split(/\s+/).filter(Boolean)) { const ww = use(word).widthOfString(word); if (cx > x && cx + ww > x + w) { cx = x; cy += lh; } if (cy + lh > END) { d.addPage(); cy = TOP; use(word); d.fillColor(color); } d.text(word, cx, cy, { lineBreak: false }); d.font('l' + wt).fontSize(size); cx += ww + size * .26; } cx = x; cy += lh; } return cy;
  };
  let y = TOP - 4; const tw = photo ? W - 150 : W; if (photo) d.image(photo, 547 - 130, TOP, { width: 130, height: 130 });
  y = write(p.name, 48, y, tw, 24, true, '#2b1238'); y = write(`${p.code}${p.ver ? ', ID verified' : ''}`, 48, y, tw, 10, false, '#665f7a'); y = write([`${p.age} yrs`, height(p.h), p.marital, [p.city, p.d.state, p.d.country].filter(Boolean).join(', ')].filter(Boolean).join('  |  '), 48, y + 4, tw, 12); y = write(`${p.d.edu}${p.d.edu && p.d.job ? '  |  ' : ''}${p.d.job}`, 48, y, tw, 12); const about = (w: number) => { y = write('About', 48, y + 4, w, 13, true, '#c02659'); y = write(p.d.about, 48, y, w, 11) + 2; }, beside = !!photo && !!p.d.about && p.d.about.length < 240; if (beside) about(tw); /* a short text fits next to the photo */ y = Math.max(y + 10 * z, photo ? TOP + 138 : 0);
  const sec = (t: string, l: [string, string][]) => { const r = l.filter(x => x[1]); if (!r.length) return; if (y + (32 + Math.min(4, r.length) * 17) * z > END) { d.addPage(); y = TOP; } y = write(t, 48, y + 6 * z, W, 13, true, '#c02659'); d.moveTo(48, y + 1).lineTo(547, y + 1).lineWidth(.7).strokeColor('#f3c4d5').stroke(); y += 7 * z; for (const [k, v] of r) { if (y + 16 > END) { d.addPage(); y = TOP; } const a = write(k, 48, y, 140, 10.5, false, '#665f7a'); y = Math.max(a, write(v, 196, y, W - 148, 10.5)) + 2 * z; } };
  if (p.d.about && !beside) about(W);
  const dob = new Date(p.born.dob).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  sec('Education and work', [['Education', p.d.edu], ['College', p.d.college], ['Work', p.d.job], ['Works at', p.d.employer], ['Yearly income', p.inc ? (p.inc >= 100 ? `Rs ${p.inc / 100} crore` : `Rs ${p.inc} lakh`) : '']]);
  sec('Birth and lifestyle', [['Date of birth', dob], ['Time of birth', p.born.tob || ''], ['Place of birth', p.born.pob], ['Religion', p.d.religion], ['Community', [p.d.community, p.d.culture].filter(Boolean).join(', ')], ['Gotra', p.d.gotra], ['Manglik', p.d.manglik], ['Mother tongue', p.d.mt], ['Food', p.d.diet], ['Drink, smoke', `${p.d.drink}, ${p.d.smoke}`], ['Complexion', p.d.complexion], ['Hobbies', p.hobbies.join(', ')]]);
  sec('Family', [['Father', [p.father, p.d.father_job].filter(Boolean).join(', ') || 'Not shared'], ['Mother', [p.mother, p.d.mother_job].filter(Boolean).join(', ') || 'Not shared'], ['Brothers and sisters', p.d.sibs], ['Family business', p.d.f_business], ['Family', [p.d.f_type, p.d.f_status, p.d.f_value].filter(Boolean).join(', ')], ['Native place', p.d.native], ['Relatives', p.d.relatives]]);
  if (contact) sec('Contact', [['Contact person', contact.name], ['Phone', contact.phone], ['Email', contact.email], ['Address', contact.address]]);
  d.end(); await done; return { data: Buffer.concat(out), pages };
}
