/* Email through a normal SMTP mailbox (for example a Hostinger mailbox). Local version: a table on this computer. */
import nodemailer, { type Transporter } from 'nodemailer';
import { MAIL, SITE_URL, TEST_MODE } from '../env.ts';
import { AppError } from '../errors.ts';
import { keep } from '../data/outbox.ts';
let t: Transporter | null = null;
const e = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export async function sendMail(to: string, brand: string, subject: string, lines: string[], link?: { text: string; path: string }) {
  const url = link && SITE_URL + link.path, text = [...lines, url || ''].filter(Boolean).join('\n\n'), sub = subject.replace(/[\r\n]+/g, ' ').slice(0, 150);
  if (TEST_MODE) return keep('email', to, `${sub}\n${text}`);
  if (!MAIL.host || !MAIL.user) throw new AppError(503, 'mail_off', 'Email is not set up yet. Please contact the helpline.', 'ईमेल अभी चालू नहीं है।');
  t ||= nodemailer.createTransport({ host: MAIL.host, port: MAIL.port, secure: MAIL.port === 465, auth: { user: MAIL.user, pass: MAIL.pass }, pool: true, maxConnections: 1 });
  await t.sendMail({ from: { name: brand, address: MAIL.from }, to, subject: sub, text, html: `<div style="font:16px/1.5 Arial,sans-serif;color:#1d1730;max-width:520px;margin:auto;padding:20px"><h2 style="color:#cc2a62;margin:0 0 12px">${e(brand)}</h2>${lines.map(l => `<p>${e(l)}</p>`).join('')}${url ? `<p><a href="${e(url)}" style="background:#cc2a62;color:#fff;padding:12px 20px;border-radius:12px;text-decoration:none;display:inline-block">${e(link!.text)}</a></p>` : ''}</div>` });
}
