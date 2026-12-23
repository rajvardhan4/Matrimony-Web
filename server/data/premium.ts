/* Premium: one plan for the whole family. It never renews by itself. */
import { all, exec, one, sql, tx } from '../db.ts';
import { AppError, gone } from '../errors.ts';
import { code, DAY, HR, now, rid } from '../util.ts';
import { TEST_MODE } from '../env.ts';
import { hookSigned, newOrder, provider, signed } from '../services/pay.ts';
import { config } from './config.ts';
import { limit } from './limits.ts';
import { tell } from './notify.ts';
import { bumpProfiles, type Viewer } from './session.ts';

export const till = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
export async function plan(v: Viewer) {
  const c = await config(), l = await all(sql`SELECT order_id, who, amount, method, status, paid_at t FROM payment WHERE profile_id = ${v.pid} AND status IN ('paid', 'refunding', 'refunded') ORDER BY id DESC LIMIT 20`);
  return { price: c.price, days: c.days, limit: c.limit, prem: v.prem, until: v.premUntil, provider: provider(), pays: l.map(x => ({ id: x.order_id as string, who: x.who as string, amount: x.amount as number, how: x.method as string, st: x.status as string, t: x.t as number })) };
}
export async function order(v: Viewer) {
  await limit('order:' + v.pid, 12, HR); const c = await config(), o = await newOrder(c.price, code(v.pid));
  await exec(sql`INSERT INTO payment (profile_id, member_id, who, amount, provider, order_id, days, created) VALUES (${v.pid}, ${v.mid}, ${v.name}, ${c.price}, ${provider()}, ${o.id}, ${c.days}, ${now()})`);
  return { provider: provider(), order: o.id, key: o.key, amount: c.price * 100, brand: c.brand, name: v.name };
}
/** Turns Premium on exactly once per payment, however often the browser and the webhook tell us about it. */
async function paid(orderId: string, payId: string, how: string, paise?: number) {
  const pid = await tx(async () => {
    const p = await one(sql`SELECT * FROM payment WHERE order_id = ${orderId} FOR UPDATE`); if (!p) return 0; if (['paid', 'refunding', 'refunded'].includes(p.status)) { if (how && !p.method) await exec(sql`UPDATE payment SET method = ${how} WHERE id = ${p.id}`); return 0; }
    if (paise !== undefined && paise !== p.amount * 100) { console.error('Payment with another amount', orderId); return 0; }
    await exec(sql`UPDATE payment SET status = 'paid', pay_id = ${payId}, method = ${how}, paid_at = ${now()} WHERE id = ${p.id}`); if (!await one(sql`SELECT 1 x FROM profile WHERE id = ${p.profile_id}`)) return 0;
    await exec(sql`UPDATE profile SET premium_until = GREATEST(premium_until, ${now()}) + ${p.days * DAY} WHERE id = ${p.profile_id}`);
    await tell(p.profile_id, 'all', null, 'prem_on', { till: till((await one(sql`SELECT premium_until u FROM profile WHERE id = ${p.profile_id}`))!.u) }, 'plan'); return p.profile_id as number;
  }); if (pid) await bumpProfiles([pid]);
}
const wrong = () => new AppError(400, 'bad_signature', 'This payment could not be confirmed. If money was taken, please call the helpline.', 'भुगतान की पुष्टि नहीं हुई। अगर पैसा कटा है तो हेल्पलाइन पर फ़ोन करें।');
export async function verify(v: Viewer, d: { order: string; pay: string; sig: string }) { if (!await one(sql`SELECT 1 x FROM payment WHERE order_id = ${d.order} AND profile_id = ${v.pid} AND provider = 'razorpay'`) || !signed(d.order, d.pay, d.sig)) throw wrong(); await paid(d.order, d.pay, ''); }
/** The free test payment. It does not exist outside this computer. */
export async function testPay(v: Viewer, id: string, ok: boolean) {
  if (!TEST_MODE || provider() !== 'test') return gone('Not found'); if (!await one(sql`SELECT 1 x FROM payment WHERE order_id = ${id} AND profile_id = ${v.pid} AND provider = 'test'`)) throw wrong();
  if (ok) await paid(id, 'pay_test_' + rid(), 'Test'); else await exec(sql`UPDATE payment SET status = 'failed' WHERE order_id = ${id} AND status = 'created'`);
}
/** Razorpay calls this. The signature is checked over the exact bytes that arrived. */
export async function webhook(raw: Buffer, sig: string) {
  if (!hookSigned(raw, sig)) throw wrong(); const e = JSON.parse(raw.toString('utf8')) as { event: string; payload: Record<string, { entity: Record<string, any> }> }, p = e.payload.payment?.entity, how = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' }[String(p?.method)] || String(p?.method || '');
  if ((e.event === 'payment.captured' || e.event === 'order.paid') && p?.order_id) await paid(p.order_id, p.id, how, p.amount);
  else if (e.event === 'payment.failed' && p?.order_id) await exec(sql`UPDATE payment SET status = 'failed', method = ${how} WHERE order_id = ${p.order_id} AND status = 'created'`);
  else if (e.event === 'refund.processed' && e.payload.refund?.entity.payment_id) await exec(sql`UPDATE payment SET status = 'refunded' WHERE pay_id = ${e.payload.refund.entity.payment_id} AND status IN ('paid', 'refunding')`);
}
