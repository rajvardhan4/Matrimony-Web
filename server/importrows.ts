/* What an import file may contain, and how each cell is understood. No database here. */
import { bad } from './errors.ts';
import { EMAIL } from './check.ts';
import { csvLine, csvRows, csvText } from './csv.ts';
import { eduCat, heightOf, incomeOf, timeOf } from './bioread.ts';
import { ageOn, cap, dropPhone, hasPhone, phone } from './util.ts';
import { findPlace, type Place } from './places.ts';
import * as L from '../lib/lists.ts';
import type { Rel } from '../lib/lists.ts';

export const MAX_ROWS = 2000;
/** key, heading in the sample file, other headings that are understood, two example cells */
const COLS: [string, string, string[], string, string][] = [
  ['name', 'Name', ['Full name', 'Candidate name', 'नाम'], 'Example Ananya Rathi', 'Example Aarav Mundra'], ['gender', 'Bride or Groom', ['Gender', 'Sex', 'Bride/Groom', 'Boy/Girl', 'लिंग'], 'Bride', 'Groom'],
  ['dob', 'Date of birth', ['DOB', 'Birth date', 'Birthdate', 'जन्म तिथि'], '14-03-1999', '25-11-1996'], ['height', 'Height', ['कद'], '5 ft 4 in', '5 ft 10 in'], ['marital', 'Marital status', ['Marital', 'वैवाहिक स्थिति'], 'Unmarried', 'Unmarried'],
  ['phone', 'Mobile', ['Mobile number', 'Mobile no', 'Phone', 'Phone number', 'Phone no', 'Contact', 'Contact number', 'Contact no', 'WhatsApp', 'मोबाइल'], '9000000001', '9000000002'],
  ['rel', 'Mobile belongs to', ['Relation', 'Relation with candidate', 'Contact relation', 'Profile created by', 'Created by'], 'Father', 'Self'], ['owner', 'Contact person', ['Contact name', 'Contact person name'], 'Mahesh Rathi', ''], ['email', 'Email', ['Email id', 'E-mail', 'Mail'], '', ''],
  ['tob', 'Time of birth', ['Birth time', 'TOB', 'जन्म समय'], '10:20 am', ''], ['pob', 'Place of birth', ['Birth place', 'POB', 'जन्म स्थान'], 'Jaipur', ''], ['manglik', 'Manglik', ['Mangalik', 'मांगलिक'], 'No', ''], ['religion', 'Religion', ['धर्म'], 'Hindu', 'Hindu'], ['community', 'Community', ['Caste', 'Community/Caste', 'Caste/Community', 'Samaj', 'समाज', 'जाति'], 'Maheshwari', 'Agarwal'], ['culture', 'Sub-community', ['Subcaste', 'Sub-caste', 'Sub caste', 'उपजाति'], '', ''], ['gotra', 'Gotra', ['Gotr', 'गोत्र'], 'Kashyap', 'Vatsa'],
  ['city', 'City', ['Current city', 'Location', 'शहर'], 'Jaipur', 'Pune'], ['state', 'State', ['राज्य'], 'Rajasthan', 'Maharashtra'], ['country', 'Country', ['देश'], 'India', 'India'], ['address', 'Address', ['पता'], '', ''], ['native', 'Native place', ['Native'], '', ''],
  ['edu', 'Education', ['Qualification', 'Degree', 'शिक्षा'], 'CA', 'MBA'], ['college', 'College', ['University'], '', ''], ['job', 'Job', ['Occupation', 'Profession', 'Designation', 'Work', 'व्यवसाय'], 'Analyst', 'Family business'], ['job_cat', 'Job type', ['Occupation type', 'Employed in'], 'Private Service', 'Medium Business'], ['employer', 'Company', ['Employer', 'Company name', 'Organisation'], '', ''], ['income', 'Yearly income in lakh', ['Income', 'Annual income', 'Yearly income', 'Salary', 'Package', 'आय'], '12', '30'],
  ['father', "Father's name", ['Father', 'Father name', 'पिता का नाम'], 'Mahesh Rathi', ''], ['father_job', "Father's work", ["Father's occupation", 'Father occupation', 'Father job'], 'Business', ''], ['mother', "Mother's name", ['Mother', 'Mother name', 'माता का नाम'], 'Sunita Rathi', ''], ['mother_job', "Mother's work", ["Mother's occupation", 'Mother occupation', 'Mother job'], '', ''], ['sibs', 'Brothers and sisters', ['Siblings', 'Brother/Sister'], '1 brother', ''],
  ['diet', 'Diet', ['Food'], 'Vegetarian', ''], ['drink', 'Drinks', ['Drinking', 'Drink'], '', ''], ['smoke', 'Smokes', ['Smoking', 'Smoke'], '', ''], ['complexion', 'Complexion', ['Colour', 'Color'], '', ''], ['body', 'Body type', ['Body'], '', ''], ['mt', 'Mother tongue', ['Language'], 'Hindi', ''], ['about', 'About', ['About me', 'Description', 'Bio', 'Remarks'], '', '']
];
const NEED = ['name', 'gender', 'dob', 'height', 'marital', 'phone'], title = (k: string) => COLS.find(c => c[0] === k)![1];
const key = (s: string) => s.toLowerCase().normalize('NFC').replace(/[\s'’`"._/\\()*:-]+/g, '');
const HEAD = new Map(COLS.flatMap(c => [c[1], ...c[2]].map(h => [key(h), c[0]] as const)).concat([['firstname', 'first'], ['surname', 'last'], ['lastname', 'last']]));
export const COLUMNS = COLS.map(c => ({ name: c[1], need: NEED.includes(c[0]) }));
/** Starts with the mark that tells Excel the file is UTF-8, so Hindi stays readable. */
export const sample = () => Buffer.from('\ufeff' + [COLS.map(c => c[1]), COLS.map(c => c[3]), COLS.map(c => c[4])].map(csvLine).join('\r\n') + '\r\n');

/* ---------- single cells ---------- */
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], SHORT = /^(\d{1,2})[-./\s]+(\d{1,2})[-./\s]+(\d{4}|\d{2})(?:\s+0?0?:.*)?$/;
export function dateIn(s: string, monthFirst: boolean): string {
  let y = 0, m = 0, d = 0, x = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s].*)?$/.exec(s); if (x) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = SHORT.exec(s))) { [d, m] = monthFirst ? [+x[2], +x[1]] : [+x[1], +x[2]]; y = +x[3]; }
  else if ((x = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-.,/]*([a-z]{3,9})[\s\-.,/]*(\d{4}|\d{2})$/i.exec(s))) { d = +x[1]; m = MON.indexOf(x[2].slice(0, 3).toLowerCase()) + 1; y = +x[3]; }
  else if ((x = /^([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})$/i.exec(s))) { m = MON.indexOf(x[1].slice(0, 3).toLowerCase()) + 1; d = +x[2]; y = +x[3]; }
  if (y < 100) y += y > 30 ? 1900 : 2000; const r = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = Date.parse(r); return y >= 1930 && !isNaN(t) && new Date(t).toISOString().slice(0, 10) === r ? r : '';
}
function heightIn(s: string): number | string {
  if (/^[4-7]\.1$/.test(s)) return `Height ${s} can mean ${s[0]} ft 1 in or ${s[0]} ft 10 in. Please write it as “${s[0]} ft 10 in”.`; // Excel turns 5.10 into 5.1
  const n = /^\d{2,3}(\.\d+)?$/.test(s) ? Math.round(+s) : 0, h = n >= 48 && n <= 84 ? n : n >= 122 && n <= 213 ? Math.round(n / 2.54) : heightOf(s); return h || `The height “${s}” is not clear. Write it as “5 ft 4 in”.`;
}
const HINDI = new Map(Object.entries(L.HI).map(([en, hi]) => [key(hi), key(en)]));
const SAME: Record<string, Record<string, string>> = {
  gender: { f: 'F', female: 'F', bride: 'F', girl: 'F', woman: 'F', daughter: 'F', वधू: 'F', लड़की: 'F', महिला: 'F', m: 'M', male: 'M', groom: 'M', boy: 'M', man: 'M', son: 'M', वर: 'M', लड़का: 'M', पुरुष: 'M' },
  religion: { हिंदू: 'Hindu', हिन्दू: 'Hindu', hinduism: 'Hindu', sanatan: 'Hindu', मुस्लिम: 'Muslim', islam: 'Muslim', सिख: 'Sikh', sikhism: 'Sikh', ईसाई: 'Christian', christianity: 'Christian', जैन: 'Jain', jainism: 'Jain', बौद्ध: 'Buddhist', buddhism: 'Buddhist', पारसी: 'Parsi', zoroastrian: 'Parsi', none: 'No religion' },
  marital: { nevermarried: 'Unmarried', single: 'Unmarried', notmarried: 'Unmarried', divorced: 'Divorcee', divorce: 'Divorcee', widow: 'Widower', widowed: 'Widower', awaitingdivorce: 'Awaiting Divorce' },
  rel: { self: 'self', candidate: 'self', bride: 'self', groom: 'self', स्वयं: 'self', parent: 'parent', parents: 'parent', guardian: 'parent', mother: 'mother', माता: 'mother', father: 'father', पिता: 'father', brother: 'brother', भाई: 'brother', sister: 'sister', बहन: 'sister', relative: 'other', other: 'other', uncle: 'other', aunt: 'other', friend: 'other', grandfather: 'other', grandmother: 'other' },
  manglik: { y: 'Yes', n: 'No', nonmanglik: 'No', manglik: 'Yes', dontknow: 'Not known', unknown: 'Not known' }, diet: { veg: 'Vegetarian', pureveg: 'Vegetarian', nonveg: 'Non Vegetarian', eggitarian: 'Eggetarian' }, yno: { y: 'Yes', n: 'No', never: 'No', sometimes: 'Occasionally', social: 'Occasionally', socially: 'Occasionally' },
  job_cat: { private: 'Private Service', privatejob: 'Private Service', service: 'Private Service', job: 'Private Service', government: 'Government Service', govt: 'Government Service', govtjob: 'Government Service', govtservice: 'Government Service', selfemployed: 'Self Employed', business: 'Medium Business', teacher: 'Academic' }, body: {}, complexion: { veryfair: 'Very fair' }, mt: {}
};
const pickOne = (v: string, l: readonly string[], same: Record<string, string> = {}) => { const k = key(v), e = HINDI.get(k) || k; return same[k] || same[e] || l.find(x => key(x) === e) || ''; };

/* ---------- the whole file ---------- */
export interface Row { row: number; st: 'ok' | 'bad' | 'skip'; why: string[]; notes: string[]; first: string; last: string; dob: string; gender: 'M' | 'F'; phone: string; rel: Rel; owner: string; f: Record<string, string | number>; place: Place | null }
export interface Sheet { rows: Row[]; unused: string[]; monthFirst: boolean }
const TEXT: [string, number][] = [['community', 60], ['culture', 40], ['gotra', 60], ['city', 80], ['state', 80], ['country', 80], ['address', 300], ['native', 80], ['edu', 160], ['college', 160], ['job', 120], ['employer', 120], ['father', 80], ['father_job', 120], ['mother', 80], ['mother_job', 120], ['sibs', 200], ['about', 4000]];
const PICK: [string, readonly string[], string][] = [['religion', L.RELIGION, 'religion'], ['manglik', L.MANGLIK, 'manglik'], ['job_cat', L.JOB, 'job_cat'], ['diet', L.DIET, 'diet'], ['drink', L.YNO, 'yno'], ['smoke', L.YNO, 'yno'], ['complexion', L.COMPLEXION, 'complexion'], ['body', L.BODY, 'body'], ['mt', L.TONGUE, 'mt']];
/** `owner` = whose mobile number it is when the file does not say. */
export function readSheet(data: Buffer, owner: 'self' | 'parent'): Sheet {
  const all = csvRows(csvText(data)).map(r => r.map(c => c.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\u00a0/g, ' ').trim())), h = all.findIndex(r => r.some(Boolean)); if (h < 0) bad('This file is empty');
  const at: Record<string, number> = {}, unused: string[] = []; all[h].forEach((t, i) => { const k = HEAD.get(key(t)); if (k && at[k] === undefined) at[k] = i; else if (t) unused.push(t.slice(0, 60)); });
  const lack = NEED.filter(k => at[k] === undefined && !(k === 'name' && at.first !== undefined && at.last !== undefined)).map(title); if (lack.length) bad(`The first row must hold the column names. Not found: ${lack.join(', ')}`);
  const body = all.map((c, i) => ({ c, row: i + 1 })).slice(h + 1).filter(r => r.c.some(Boolean)), get = (c: string[], k: string) => at[k] === undefined ? '' : c[at[k]] || ''; if (!body.length) bad('There are no profiles below the column names'); if (body.length > MAX_ROWS) bad(`At most ${MAX_ROWS} profiles in one file. Please split it.`);
  /* 25/11 can only be day first and 11/25 only month first, so the clear dates of the file settle the unclear ones. */
  const dates = body.map(r => SHORT.exec(get(r.c, 'dob'))).filter(x => !!x), dayFirst = dates.some(x => +x[1] > 12), monthFirst = !dayFirst && dates.some(x => +x[2] > 12);
  const towns = new Map<string, Place | null>(), town = (s: string) => { const k = s.toLowerCase(); if (!towns.has(k)) towns.set(k, findPlace(s)); return towns.get(k)!; };
  const rows = body.map(({ c, row }): Row => {
    const g = (k: string) => get(c, k), why: string[] = [], notes: string[] = [], f: Row['f'] = {}, w = cap(g('name') || `${g('first')} ${g('last')}`).split(' '), last = w.length > 1 ? w.pop()! : '', first = w.join(' ');
    const r: Row = { row, st: 'ok', why, notes, first: first.slice(0, 60), last: last.slice(0, 60), dob: '', gender: 'F', phone: '', rel: owner, owner: '', f, place: null }; if (/^example\b/i.test(first)) return { ...r, st: 'skip', why: ['Row of the sample file'] };
    if (!first) why.push('Name is empty'); else if (!last) why.push('Write the full name with surname'); else if (first.length > 60 || last.length > 60) why.push('The name is too long');
    const sex = pickOne(g('gender'), [], SAME.gender); if (sex) r.gender = sex as 'M' | 'F'; else why.push(g('gender') ? `Bride or Groom: “${g('gender').slice(0, 30)}” is not clear` : 'Bride or Groom is empty');
    r.dob = dateIn(g('dob'), monthFirst); if (!r.dob) why.push(g('dob') ? `The date of birth “${g('dob').slice(0, 30)}” is not clear. Write it as 14-03-1999.` : 'Date of birth is empty'); else { const a = ageOn(r.dob); if (sex && a < (sex === 'F' ? 18 : 21)) why.push(`Only ${a} years old. Women must be 18 and men 21.`); else if (a > 80) why.push('Please check the date of birth'); }
    const ht = g('height') ? heightIn(g('height')) : 'Height is empty'; if (typeof ht === 'number') f.height = ht; else why.push(ht);
    const ms = pickOne(g('marital'), L.MARITAL, SAME.marital); if (ms) f.marital = ms; else why.push(g('marital') ? `Marital status “${g('marital').slice(0, 30)}” is not clear. Use ${L.MARITAL.join(', ')}.` : 'Marital status is empty');
    const ph = g('phone'), nums = ph.split(/[,;/|\n]+/).map(phone).filter(Boolean); r.phone = nums[0] || ''; if (!r.phone) why.push(!ph ? 'Mobile is empty' : /e\+?\d/i.test(ph) ? 'Excel has shortened the mobile number. Format the column as Text and type it again.' : `The mobile number “${ph.slice(0, 30)}” is not correct`); else if (nums.length > 1) notes.push('Only the first mobile number is used');
    if (g('rel')) { const x = pickOne(g('rel'), [], SAME.rel); if (x) r.rel = x as Rel; else why.push(`Mobile belongs to: “${g('rel').slice(0, 30)}” is not clear. Use Self, Father, Mother, Parents, Brother, Sister or Relative.`); }
    for (const [k, max] of TEXT) { let v = g(k); if (k !== 'address' && hasPhone(v)) { v = dropPhone(v); notes.push(`A phone number was taken out of ${title(k)}`); } if (v.length > max) notes.push(`${title(k)} was shortened`); if (v) f[k] = v.slice(0, max); }
    for (const [k, l, s] of PICK) { const v = g(k); if (!v) continue; const x = pickOne(v, l, SAME[s]); if (x) f[k] = x; else notes.push(`${title(k)} “${v.slice(0, 30)}” is not in our list, left empty`); }
    if (g('income')) { const n = incomeOf(g('income')); if (n) f.income = n; else notes.push('Income is not clear, left empty'); } if (f.edu) f.edu_cat = eduCat(String(f.edu)) || pickOne(String(f.edu), L.EDU) || '';
    if (g('email')) { if (EMAIL.test(g('email')) && g('email').length <= 160) f.contact_email = g('email'); else notes.push('Email is not correct, left empty'); }
    if (g('tob')) { const t = timeOf(g('tob')); if (t) f.tob = t; else notes.push('Time of birth is not clear, left empty'); }
    if (g('pob')) { r.place = town(g('pob')); if (!r.place) notes.push(`Place of birth “${g('pob').slice(0, 40)}” was not found, left empty`); }
    if (f.city && (!f.state || !f.country)) { const p = town([f.city, f.state, f.country].filter(Boolean).join(', '))?.name.split(', '); if (p) { f.country ||= p.at(-1)!; if (p.length > 2) f.state ||= p[1]; } }
    r.owner = cap(g('owner') || (r.rel === 'self' ? `${first} ${last}` : r.rel === 'father' ? g('father') : r.rel === 'mother' ? g('mother') : r.rel === 'parent' ? g('father') || g('mother') : '') || `${last} family`).slice(0, 80); if (why.length) r.st = 'bad'; return r;
  });
  return { rows, unused, monthFirst };
}
