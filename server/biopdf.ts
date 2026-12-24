/* The biodata as a one or two page PDF, with Hindi letters where the family wrote Hindi. */
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { ROOT } from './env.ts';
import { height } from '../lib/lists.ts';
import type { Profile } from './data/view.ts';
const F: Record<string, Buffer> = {}; const font = (n: string) => F[n] ||= fs.readFileSync(path.join(/* turbopackIgnore: true */ ROOT, 'data', 'fonts', `mukta-${n}-normal.woff`));
export async function biodataPdf(p: Profile, photo: Buffer | null, brand: string, contact: { name: string; phone: string; email: string; address: string } | null): Promise<Buffer> {
  const d = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `${p.name}, ${p.code}`, Creator: brand } }), out: Buffer[] = []; d.on('data', b => out.push(b)); const done = new Promise<void>(ok => d.on('end', () => ok()));
  for (const s of ['latin', 'devanagari']) for (const w of ['400', '600']) d.registerFont(s[0] + w, font(`${s}-${w}`));
  const W = 595 - 96;
  /* Each word gets the font that has its letters. Lines are broken here, because a line can use two fonts. */
  const write = (text: string, x: number, y: number, w: number, size: number, bold = false, color = '#1d1730') => {
    const wt = bold ? '600' : '400', use = (s: string) => d.font((/[\u0900-\u097F]/.test(s) ? 'd' : 'l') + wt).fontSize(size), lh = size * 1.42; d.fillColor(color); let cx = x, cy = y;
    for (const para of text.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/₹\s?/g, 'Rs ').replace(/′/g, "'").replace(/″/g, '"').split('\n')) { for (const word of para.split(/\s+/).filter(Boolean)) { const ww = use(word).widthOfString(word); if (cx > x && cx + ww > x + w) { cx = x; cy += lh; } if (cy > 780) { d.addPage(); cy = 48; } d.text(word, cx, cy, { lineBreak: false }); d.font('l' + wt).fontSize(size); cx += ww + size * .26; } cx = x; cy += lh; } return cy;
  };
  d.rect(0, 0, 595, 8).fill('#cc2a62'); let y = 40; const tw = photo ? W - 150 : W; if (photo) d.image(photo, 595 - 48 - 130, 36, { width: 130, height: 130 });
  y = write(p.name, 48, y, tw, 24, true, '#2b1238'); y = write(`${p.code}${p.ver ? ', ID verified' : ''}`, 48, y, tw, 10, false, '#665f7a'); y = write([`${p.age} yrs`, height(p.h), p.marital, [p.city, p.d.state, p.d.country].filter(Boolean).join(', ')].filter(Boolean).join('  |  '), 48, y + 4, tw, 12); y = write(`${p.d.edu}${p.d.edu && p.d.job ? '  |  ' : ''}${p.d.job}`, 48, y, tw, 12); y = Math.max(y + 10, photo ? 182 : 0);
  const sec = (t: string, l: [string, string][]) => { const r = l.filter(x => x[1]); if (!r.length) return; if (y > 720) { d.addPage(); y = 48; } y = write(t, 48, y + 6, W, 13, true, '#c02659'); d.moveTo(48, y + 1).lineTo(547, y + 1).lineWidth(.7).strokeColor('#f3c4d5').stroke(); y += 7; for (const [k, v] of r) { if (y > 770) { d.addPage(); y = 48; } const a = write(k, 48, y, 140, 10.5, false, '#665f7a'); y = Math.max(a, write(v, 196, y, W - 148, 10.5)) + 2; } };
  if (p.d.about) { y = write('About', 48, y + 4, W, 13, true, '#c02659'); y = write(p.d.about, 48, y, W, 11) + 2; }
  const dob = new Date(p.born.dob).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  sec('Education and work', [['Education', p.d.edu], ['College', p.d.college], ['Work', p.d.job], ['Works at', p.d.employer], ['Yearly income', p.inc ? (p.inc >= 100 ? `Rs ${p.inc / 100} crore` : `Rs ${p.inc} lakh`) : '']]);
  sec('Birth and lifestyle', [['Date of birth', dob], ['Time and place', [p.born.tob, p.born.pob].filter(Boolean).join(', ')], ['Religion', p.d.religion], ['Community', [p.d.community, p.d.culture].filter(Boolean).join(', ')], ['Gotra', p.d.gotra], ['Manglik', p.d.manglik], ['Mother tongue', p.d.mt], ['Food', p.d.diet], ['Drink, smoke', `${p.d.drink}, ${p.d.smoke}`], ['Complexion', p.d.complexion], ['Hobbies', p.hobbies.join(', ')]]);
  sec('Family', [['Father', [p.father, p.d.father_job].filter(Boolean).join(', ') || 'Not shared'], ['Mother', [p.mother, p.d.mother_job].filter(Boolean).join(', ') || 'Not shared'], ['Brothers and sisters', p.d.sibs], ['Family business', p.d.f_business], ['Family', [p.d.f_type, p.d.f_status, p.d.f_value].filter(Boolean).join(', ')], ['Native place', p.d.native], ['Relatives', p.d.relatives]]);
  if (contact) sec('Contact', [['Name', contact.name], ['Phone', contact.phone], ['Email', contact.email], ['Address', contact.address]]);
  d.font('l400').fontSize(8.5).fillColor('#8a839c').text(`${brand}, ${p.code}. Please do not share without the family's permission.`, 48, 800, { lineBreak: false }); d.end(); await done; return Buffer.concat(out);
}
