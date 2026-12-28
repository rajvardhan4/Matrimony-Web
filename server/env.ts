/* All settings that come from the environment. Keys are never printed. */
import fs from 'node:fs';
import path from 'node:path';

const E = process.env;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return ''; } };

/** On Vercel the address comes from Vercel itself, so SITE_URL is only needed for a domain of our own. */
export const VERCEL = E.VERCEL === '1';
/** The live site itself, not a preview of another branch. */
export const LIVE_VERCEL = VERCEL && E.VERCEL_ENV === 'production';
const VURL = VERCEL ? (E.VERCEL_ENV === 'production' && E.VERCEL_PROJECT_PRODUCTION_URL) || E.VERCEL_URL || '' : '';
export const SITE_URL = (E.SITE_URL || (VURL ? 'https://' + VURL : 'http://localhost:3100')).replace(/\/+$/, '');
export const HTTPS = SITE_URL.startsWith('https://');
export const ROOT = process.cwd();

function dbConfig() {
  if (E.DATABASE_URL) {
    const u = new URL(E.DATABASE_URL);
    return { host: u.hostname, port: +(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: u.pathname.slice(1) };
  }
  if (E.TIDB_HOST) return { host: E.TIDB_HOST, port: +(E.TIDB_PORT || 4000), user: E.TIDB_USER || '', password: E.TIDB_PASSWORD || '', database: E.TIDB_DATABASE || 'test' }; // names that the TiDB Cloud connection writes into Vercel
  return { host: E.DB_HOST || '127.0.0.1', port: +(E.DB_PORT || 3306), user: E.DB_USER || '', password: E.DB_PASSWORD || '', database: E.DB_NAME || '' };
}
const D = dbConfig();
/** TiDB Cloud: a database in the internet that speaks MySQL. It differs in a few points, see server/db.ts and server/data/migrate.ts. */
export const TIDB = !!E.TIDB_HOST && !E.DATABASE_URL || /\.tidbcloud\.com$/i.test(D.host) || E.DB_KIND === 'tidb';
/** A database in the internet is only used over an encrypted line, and its certificate is checked. */
export const DB = { ...D, ...(/\.tidbcloud\.com$/i.test(D.host) || E.DB_SSL === '1' ? { ssl: true } : {}) };

/* The free test versions of SMS, email and payment. All of these must be true, so a live server can never use them:
   1. LOCAL_TEST=1   2. the site address is this computer   3. the database is on this computer
   4. the folder .local/ exists. It is ignored by Git and left out of the upload ZIP, so it never reaches the server. */
export const TEST_MODE = E.LOCAL_TEST === '1' && LOCAL_HOSTS.includes(hostOf(SITE_URL)) && LOCAL_HOSTS.includes(DB.host) && fs.existsSync(/* turbopackIgnore: true */ path.join(ROOT, '.local', 'this-is-my-computer'));

export const UPLOAD_DIR = E.UPLOAD_DIR || (TEST_MODE ? path.join(ROOT, '.local', 'uploads') : '');
/** Vercel has no folder that stays, so there the photos, voice notes and biodata are kept in the database. */
export const FILES_IN_DB = !UPLOAD_DIR && VERCEL || E.UPLOAD_DIR === 'database';
export const APP_SECRET = E.APP_SECRET || '';
export const CRON_KEY = E.CRON_KEY || E.CRON_SECRET || '';
export const SETUP_KEY = E.ADMIN_SETUP_KEY || '';
export const POOL = Math.min(20, Math.max(2, +(E.DB_POOL || 5)));

export const MAIL = { host: E.SMTP_HOST || '', port: +(E.SMTP_PORT || 465), user: E.SMTP_USER || '', pass: E.SMTP_PASSWORD || '', from: E.MAIL_FROM || E.SMTP_USER || '' };
export const SMS = { key: E.MSG91_AUTH_KEY || '', otp: E.MSG91_OTP_TEMPLATE || '', invite: E.MSG91_INVITE_TEMPLATE || '', alert: E.MSG91_ALERT_TEMPLATE || '' };
export const RAZORPAY = { id: E.RAZORPAY_KEY_ID || '', secret: E.RAZORPAY_KEY_SECRET || '', hook: E.RAZORPAY_WEBHOOK_SECRET || '' };
export const PUSH = { pub: E.VAPID_PUBLIC_KEY || '', key: E.VAPID_PRIVATE_KEY || '' };

/** What is missing for a live site. Shown to the admin only, names and never values. */
export function missing(): string[] {
  const m: string[] = [];
  if (!UPLOAD_DIR && !FILES_IN_DB) m.push('UPLOAD_DIR'); if (APP_SECRET.length < 32) m.push('APP_SECRET'); if (CRON_KEY.length < 16) m.push(VERCEL ? 'CRON_SECRET' : 'CRON_KEY');
  if (!SMS.key || !SMS.otp) m.push('MSG91_AUTH_KEY, MSG91_OTP_TEMPLATE'); if (!SMS.invite) m.push('MSG91_INVITE_TEMPLATE');
  if (!MAIL.host || !MAIL.user) m.push('SMTP_HOST, SMTP_USER, SMTP_PASSWORD'); if (!RAZORPAY.id || !RAZORPAY.secret) m.push('RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET'); if (!RAZORPAY.hook) m.push('RAZORPAY_WEBHOOK_SECRET');
  if (!PUSH.pub) m.push('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (browser notifications)');
  return m;
}
