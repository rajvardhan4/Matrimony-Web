/* Browser notifications (Web Push). Free; the two keys are made once with a command. */
import * as webpush from 'web-push';
import { PUSH, SITE_URL, MAIL } from '../env.ts';
let ready = false;
export const pushOn = () => !!(PUSH.pub && PUSH.key);
/** Returns false when the browser has thrown this address away. */
export async function sendPush(sub: string, body: { title: string; body: string; url: string; tag: string }): Promise<boolean> {
  if (!pushOn()) return true;
  if (!ready) { webpush.setVapidDetails(MAIL.from ? 'mailto:' + MAIL.from : SITE_URL.startsWith('https') ? SITE_URL : 'mailto:admin@example.com', PUSH.pub, PUSH.key); ready = true; }
  try { await webpush.sendNotification(JSON.parse(sub), JSON.stringify(body), { TTL: 86400, timeout: 10000 }); return true; } catch (e) { const c = (e as { statusCode?: number }).statusCode; return !(c === 404 || c === 410); }
}
