/* Payment. Real version: Razorpay. The browser is never trusted: the signature is checked here, and a webhook confirms it again. */
import crypto from 'node:crypto';
import { RAZORPAY as R, TEST_MODE } from '../env.ts';
import { AppError } from '../errors.ts';
import { rid } from '../util.ts';
export const provider = (): 'razorpay' | 'test' => TEST_MODE && !R.id ? 'test' : 'razorpay';
const off = () => new AppError(503, 'pay_off', 'Online payment is not set up yet. Please contact the helpline.', 'ऑनलाइन भुगतान अभी चालू नहीं है। हेल्पलाइन से संपर्क करें।');
async function call(path: string, body: unknown) {
  if (!R.id || !R.secret) throw off();
  const r = await fetch('https://api.razorpay.com/v1' + path, { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(`${R.id}:${R.secret}`).toString('base64'), 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({})) as Record<string, any>;
  if (!r.ok) { console.error('Razorpay', r.status, j?.error?.code); throw new AppError(502, 'pay_failed', 'The payment service did not answer. No money was taken.', 'भुगतान सेवा से जवाब नहीं आया। पैसा नहीं कटा।'); }
  return j;
}
export async function newOrder(rupees: number, note: string) {
  if (provider() === 'test') return { id: 'order_test_' + rid(), key: '' };
  const o = await call('/orders', { amount: rupees * 100, currency: 'INR', receipt: note.slice(0, 40), notes: { profile: note } }); return { id: String(o.id), key: R.id };
}
export const refund = async (payId: string, rupees: number) => { if (payId.startsWith('pay_test_')) { if (!TEST_MODE) throw off(); return; } await call(`/payments/${encodeURIComponent(payId)}/refund`, { amount: rupees * 100 }); };
const hmac = (s: string | Buffer, k: string) => crypto.createHmac('sha256', k).update(s).digest('hex');
const eq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const signed = (order: string, pay: string, sig: string) => !!R.secret && eq(hmac(`${order}|${pay}`, R.secret), sig);
export const hookSigned = (raw: Buffer, sig: string) => !!R.hook && eq(hmac(raw, R.hook), sig);
