/* Reads the text of a normal PDF biodata and guesses which line is what. Free, and nothing leaves this server.
   Scans and photos have no text, so there the person fills in the form. */
import { getDocumentProxy } from 'unpdf';
import { phone } from './util.ts';
import { findPlace } from './places.ts';
export interface Bio { name?: string; gender?: 'M' | 'F'; dob?: string; tob?: string; pob?: string; height?: number; gotra?: string; edu?: string; edu_cat?: string; job?: string; income?: number; city?: string; state?: string; country?: string; father?: string; father_job?: string; mother?: string; mother_job?: string; sibs?: string; native?: string; address?: string; phone?: string; marital?: string; complexion?: string; diet?: string; manglik?: string; about?: string }

export async function pdfText(data: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(data)), out: string[] = [], end = Date.now() + 15000;
  for (let n = 1; n <= Math.min(6, pdf.numPages) && Date.now() < end; n++) {
    const c = await (await pdf.getPage(n)).getTextContent(), rows: { y: number; w: { x: number; s: string; e: number }[] }[] = [];
    for (const i of c.items) { if (!('str' in i) || !i.str) continue; const y = i.transform[5], x = i.transform[4], r = rows.find(q => Math.abs(q.y - y) < 3); const w = { x, s: i.str, e: x + i.width }; if (r) r.w.push(w); else rows.push({ y, w: [w] }); }
    for (const r of rows.sort((a, b) => b.y - a.y)) { let s = '', e = 0; for (const w of r.w.sort((a, b) => a.x - b.x)) { s += (s && w.x - e > 14 ? '  ' : s && w.x - e > 1.2 && !s.endsWith(' ') ? ' ' : '') + w.s; e = w.e; } out.push(s); }
    if (out.join('').length > 40000) break;
  }
  return out.join('\n').normalize('NFC').slice(0, 40000);
}
/* label words -> field. The longer labels come first, so "father's name" is not read as "name". */
const L: [RegExp, string][] = [
  [/father'?s?\s*(?:'s)?\s*(?:occupation|profession|job|business|work)|पिता का (?:व्यवसाय|काम|पेशा)/, 'father_job'], [/mother'?s?\s*(?:occupation|profession|job|work)|माता का (?:व्यवसाय|काम|पेशा)/, 'mother_job'], [/(?:name of )?father'?s?(?:\s*name)?|पिता(?:जी)?(?: का नाम)?/, 'father'], [/(?:name of )?mother'?s?(?:\s*name)?|माता(?:जी)?(?: का नाम)?/, 'mother'],
  [/(?:date|day) of birth|birth ?date|d\.?o\.?b\.?|born on|जन्म ?(?:तिथि|दिनांक|तारीख़?)/, 'dob'], [/(?:time of birth|birth ?time)|जन्म (?:का )?समय/, 'tob'], [/(?:place of birth|birth ?place)|जन्म ?स्थान/, 'pob'], [/height|कद|ऊ[ँं]चाई|लंबाई/, 'height'],
  [/(?:self )?gotra|गोत्र/, 'gotra'], [/(?:educational )?qualifications?|education|degree|शिक्षा|शैक्षणिक योग्यता|पढ़ाई/, 'edu'], [/(?:annual |yearly )?(?:income|package|salary|ctc)|(?:वार्षिक )?आय/, 'income'], [/occupation|profession|job|working (?:as|at)|work|service|designation|व्यवसाय|नौकरी|पेशा/, 'job'],
  [/brothers? ?(?:and|&|\/) ?sisters?|siblings?|भाई[- ]?बहन/, 'sibs'], [/brothers?|भाई/, 'bro'], [/sisters?|बहन/, 'sis'], [/native(?: place)?|मूल ?निवास(?:ी)?/, 'native'], [/(?:permanent |residential |current )?address|residence|पता/, 'address'], [/(?:contact|mobile|phone|cell)(?: ?(?:no|number|details)\.?)?|मोबाइल(?: नंबर)?|संपर्क/, 'phone'],
  [/marital status|वैवाहिक स्थिति/, 'marital'], [/complexion|colou?r|रंग/, 'complexion'], [/diet|food(?: habits?)?|खान-?पान/, 'diet'], [/mang(?:a)?lik|मांगलिक/, 'manglik'], [/gender|sex|लिंग/, 'gender'], [/(?:current |present )?(?:city|location)|शहर/, 'city'], [/(?:about (?:me|myself))|अपने बारे में/, 'about'], [/(?:full |candidate'?s? )?name(?: of (?:the )?(?:girl|boy|candidate))?|नाम/, 'name']
];
const ANY = new RegExp(`^(?:[•▪●*\\-–\\d.)]*\\s*)(${L.map(l => l[0].source).join('|')})\\s*(?:[:：=]|\\s[-–]\\s?|\\s{2,}|-(?=\\s?\\S))\\s*[:\\-–]?\\s*(.*)$`, 'i');
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateOf(s: string) { let m = /(\d{1,2})\s*[./\-\s]\s*(\d{1,2})\s*[./\-\s]\s*(\d{4}|\d{2})\b/.exec(s), d = 0, o = 0, y = 0; if (m) { d = +m[1]; o = +m[2]; y = +m[3]; } else if ((m = /(\d{1,2})(?:st|nd|rd|th)?[\s\-.,]*([a-z]{3,9})[\s\-.,]*(\d{4})/i.exec(s))) { d = +m[1]; o = MON.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; y = +m[3]; } else if ((m = /([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})/i.exec(s))) { d = +m[2]; o = MON.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; y = +m[3]; } if (y && y < 100) y += y > 30 ? 1900 : 2000; if (!d || !o || o > 12 || d > 31 || y < 1940) return; const r = `${y}-${String(o).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return new Date(r).getUTCDate() === d ? r : undefined; }
export function timeOf(s: string) { const m = /(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*[:.]\s*\d{2})?\s*(a\.?m|p\.?m)?/i.exec(s); if (!m) return; let h = +m[1]; if (/p/i.test(m[3] || '') && h < 12) h += 12; if (/a/i.test(m[3] || '') && h === 12) h = 0; return h < 24 && +m[2] < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : undefined; }
export function heightOf(s: string) { let m = /([4-7])\s*(?:'|’|′|ft\.?|feet|foot|फ[ुी]ट)\s*(\d{1,2})?/i.exec(s) || /^\s*([4-7])\s*[.\-]\s*(\d{1,2})\b(?!\s*c)/.exec(s); if (m) { const h = +m[1] * 12 + Math.min(11, +(m[2] || 0)); return h >= 48 && h <= 84 ? h : undefined; } m = /(1[2-9]\d|20\d|21\d)\s*c/i.exec(s); return m ? Math.round(+m[1] / 2.54) : undefined; }
export const eduCat = (s: string) => /\b(ca|c\.a\.?|chartered|company secretary)\b/i.test(s) ? 'CA' : /\bm\.?b\.?a\b|pgdm/i.test(s) ? 'MBA' : /mbbs|\bmd\b|\bbds\b|bams|bhms|doctor/i.test(s) ? 'Doctor' : /b\.?\s?tech|b\.?\s?e\b|engineer/i.test(s) ? 'B.E./B.Tech' : /\bcs\b/i.test(s) ? 'CA' : /ll\.?b|law/i.test(s) ? 'Lawyer' : /\bm\.?\s?(?:sc|com|a|tech|s|ed|des|arch|phil|ca)\b|ph\.?d|post ?grad|master/i.test(s) ? 'Post Graduate' : /\bb\.?\s?(?:sc|com|a|ba|ca|ed|des|arch)\b|graduat|bachelor/i.test(s) ? 'Graduate' : /diploma/i.test(s) ? 'Diploma' : undefined;
/** Yearly income in lakh rupees. */
export function incomeOf(s: string) { const m = /(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|lpa|l\b|cr(?:ore)?s?|लाख|करोड़)?/i.exec(s.replace(/,/g, '')); if (!m) return; let n = +m[1]; if (/cr|करोड़/i.test(m[2] || '')) n *= 100; else if (n > 5000) n /= 1e5; return n >= 1 && n <= 5000 ? Math.round(n) : undefined; }
export function readBio(text: string): Bio {
  const got: Record<string, string> = {}, lines = text.split('\n').map(l => l.replace(/[’`]/g, "'").trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const m = ANY.exec(lines[i]); if (!m) continue; const f = L.find(l => new RegExp(`^(?:${l[0].source})$`, 'i').test(m[1])); if (!f) continue; let v = m.at(-1)!.replace(/^[:\-–\s]+/, '').trim();
    if (!v && lines[i + 1] && !ANY.test(lines[i + 1])) v = lines[++i].replace(/^[:\-–\s]+/, ''); if (['address', 'about', 'edu'].includes(f[1])) while (lines[i + 1] && !ANY.test(lines[i + 1]) && !/^[A-Z\s&]{6,}$/.test(lines[i + 1]) && v.length < 220 && !/details|information|background|विवरण/i.test(lines[i + 1])) v += ', ' + lines[++i];
    if (v && !got[f[1]]) got[f[1]] = v.replace(/\s{2,}/g, ' ').slice(0, 400);
  }
  const b: Bio = {}, clean = (s?: string, n = 80) => s?.replace(/^(?:mr|mrs|ms|miss|kum|kumari|km|smt|shri|sri|sh|dr|late|श्री(?:मती)?|कु)\.?\s+/i, '').replace(/^(?:mr|mrs|smt|shri|dr|late)\.?\s+/i, '').replace(/\s*[,(;].*$/, '').trim().slice(0, n) || undefined;
  b.name = clean(got.name); b.father = clean(got.father); b.mother = clean(got.mother); const after = (s?: string) => /[,(]\s*([^)]{3,80})\)?/.exec(s || '')?.[1]?.trim(); b.father_job = got.father_job?.slice(0, 120) || after(got.father); b.mother_job = got.mother_job?.slice(0, 120) || after(got.mother);
  b.dob = dateOf(got.dob || ''); b.tob = timeOf(got.tob || '') || timeOf((got.dob || '').replace(/^\S+/, '')); b.height = heightOf(got.height || ''); b.gotra = clean(got.gotra, 60); b.edu = got.edu?.slice(0, 160); b.edu_cat = eduCat(got.edu || ''); b.job = got.job?.slice(0, 120); b.sibs = (got.sibs || [got.bro && `Brother: ${got.bro}`, got.sis && `Sister: ${got.sis}`].filter(Boolean).join(', ')).slice(0, 200) || undefined;
  b.native = clean(got.native); b.address = got.address?.slice(0, 300); b.about = got.about?.slice(0, 400); b.phone = (got.phone || text).match(/(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}/g)?.map(phone).find(Boolean);
  b.income = incomeOf(got.income || '');
  if (got.pob) { const p = findPlace(got.pob.replace(/[()]/g, ',')); if (p) b.pob = p.name; } const town = got.city || got.address?.split(',').map(s => s.replace(/[-\d]+/g, '').trim()).reverse().find(s => s.length > 2 && findPlace(s)); if (town) { const p = findPlace(town)?.name.split(', '); if (p) { b.city = p[0]; b.country = p.at(-1); b.state = p.length > 2 ? p[1] : ''; } }
  if (/male|boy|पुरुष|लड़का|female|girl|महिला|लड़की|वर|वधू/i.test(got.gender || '')) b.gender = /female|girl|महिला|लड़की|वधू/i.test(got.gender) ? 'F' : 'M'; else if (/^(?:miss|ms|kum|kumari|km|कु)\.?\s/i.test(got.name || '')) b.gender = 'F';
  if (got.marital) b.marital = /divorc|तलाक/i.test(got.marital) ? 'Divorcee' : /widow|विधुर|विधवा/i.test(got.marital) ? 'Widower' : 'Unmarried'; if (got.complexion) b.complexion = /very fair/i.test(got.complexion) ? 'Very fair' : /wheat|गेहुँ|गेहुं/i.test(got.complexion) ? 'Wheatish' : /fair|गोरा/i.test(got.complexion) ? 'Fair' : undefined; if (got.diet) b.diet = /jain/i.test(got.diet) ? 'Jain' : /egg/i.test(got.diet) ? 'Eggetarian' : /non/i.test(got.diet) ? 'Non Vegetarian' : /veg|शाका/i.test(got.diet) ? 'Vegetarian' : undefined; if (got.manglik) b.manglik = /no|non|नहीं/i.test(got.manglik) ? 'No' : /yes|हाँ|हां/i.test(got.manglik) ? 'Yes' : undefined;
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined && v !== '')) as Bio;
}
