/* Reads a CSV file from Excel, Google Sheets or another program into rows of text. */
import { bad } from './errors.ts';

export function csvText(data: Buffer): string {
  if (data[0] === 0x50 && data[1] === 0x4b || data[0] === 0xd0 && data[1] === 0xcf) bad('This is an Excel file. In Excel choose Save As, then “CSV UTF-8”, and upload that file.');
  if (data[0] === 0xff && data[1] === 0xfe) return data.subarray(2).toString('utf16le');
  if (data.includes(0)) bad('This file is not a CSV file. In Excel choose Save As, then “CSV UTF-8”.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { return new TextDecoder('windows-1252').decode(data); } // the plain "CSV" of older Excel
}
/** Every row is kept, empty ones too, so a row number here is the row number in Excel. */
export function csvRows(text: string): string[][] {
  let s = text.replace(/^\ufeff/, ''), sep = ''; const told = /^sep=(.)\r?\n/i.exec(s); if (told) { sep = told[1]; s = s.slice(told[0].length); }
  if (!sep) { const first = (s.split(/\r?\n/).find(l => l.trim()) || '').replace(/"[^"]*"/g, ''); sep = [',', ';', '\t'].map(c => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]; }
  const rows: string[][] = told ? [[]] : []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) bad('A quote mark (") is opened in this file but never closed. Please save the file again from Excel or Google Sheets.');
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows;
}
export const csvLine = (l: string[]) => l.map(x => /[",;\r\n\t]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x).join(',');
