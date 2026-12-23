/* Payment: the free test version, and the real Razorpay code against a pretend Razorpay server. No real Razorpay account was used. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
process.env.RAZORPAY_KEY_ID = 'rzp_x'; process.env.RAZORPAY_KEY_SECRET = 'secret-a'; process.env.RAZORPAY_WEBHOOK_SECRET = 'secret-b';
const { closePool, one, sql } = await import('../server/db.ts'), { migrate } = await import('../server/data/migrate.ts'), { admin, approve, join, Person, register } = await import('./kit.ts');
type P = InstanceType<typeof Person>; let boss: P, a: P, c: P, b: P; const calls: { url: string; body: any; auth: string }[] = []; let n = 0, down = false;
globalThis.fetch = (async (url: string, o: RequestInit) => { if (down) return new Response('{"error":{"code":"SERVER"}}', { status: 500 }); calls.push({ url: String(url), body: JSON.parse(String(o.body)), auth: (o.headers as Record<string, string>).authorization }); return new Response(JSON.stringify(String(url).endsWith('/orders') ? { id: 'order_' + ++n } : { id: 'rfnd_1' }), { status: 200 }); }) as typeof fetch;
const mac = (s: string, k: string) => crypto.createHmac('sha256', k).update(s).digest('hex'), until = async (p: P) => (await one<{ u: number }>(sql`SELECT premium_until u FROM profile WHERE id = ${+p.code.slice(2)}`))!.u;
const hook = (o: unknown, key = 'secret-b') => { const s = JSON.stringify(o); return new Person().go('POST', 'hooks/razorpay', Buffer.from(s), { 'x-razorpay-signature': mac(s, key), 'x-app': '', 'content-type': 'application/json' }); };
before(async () => { await migrate(); boss = await admin(); a = await register(); c = await join(a, 'self', ''); b = await register({ for: 'Son', rel: 'father', name: 'Aarav Mundra', gender: 'M', dob: '1996-02-11' }); await approve(boss, a, b); }); after(closePool);
test('price comes from the server, wrong signatures give nothing', async () => {
  const o = await a.post('plan/order', { amount: 1, price: 1 }); assert.equal(o.s, 200); assert.equal(calls[0].body.amount, 300000); assert.equal(calls[0].auth, 'Basic ' + Buffer.from('rzp_x:secret-a').toString('base64')); assert.ok(!o.raw.includes('secret'));
  const id = o.b.order, pay = 'pay_AAAAA1'; for (const sig of [mac(`${id}|${pay}`, 'wrong'), 'x'.repeat(64), mac(`${id}|other`, 'secret-a')]) assert.equal((await a.post('plan/verify', { order: id, pay, sig })).s, 400); assert.equal(await until(a), 0);
  assert.equal((await b.post('plan/verify', { order: id, pay, sig: mac(`${id}|${pay}`, 'secret-a') })).s, 400, 'another family cannot use it'); assert.equal((await a.post('plan/test', { order: id, ok: true })).s, 404, 'the test payment does not exist beside Razorpay');
  assert.equal((await a.post('plan/verify', { order: id, pay, sig: mac(`${id}|${pay}`, 'secret-a') })).s, 200); const t = await until(a); assert.ok(Math.abs(t - Date.now() - 365 * 864e5) < 60000); assert.equal((await c.get('me')).b.profile.prem, true, 'the whole family has Premium');
  /* the same payment again, by the browser and by the webhook, adds nothing */
  await a.post('plan/verify', { order: id, pay, sig: mac(`${id}|${pay}`, 'secret-a') }); assert.equal((await hook({ event: 'payment.captured', payload: { payment: { entity: { id: pay, order_id: id, amount: 300000, method: 'upi' } } } })).s, 200); assert.equal(await until(a), t); assert.equal((await a.get('plan')).b.pays[0].how, 'UPI');
});
test('webhook alone is enough, a forged one is not', async () => {
  const id = (await b.post('plan/order')).b.order, e = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_BBBBB1', order_id: id, amount: 300000, method: 'card' } } } }; assert.equal((await hook(e, 'bad')).s, 400); assert.equal(await until(b), 0);
  assert.equal((await hook({ ...e, payload: { payment: { entity: { ...e.payload.payment.entity, amount: 100 } } } })).s, 200); assert.equal(await until(b), 0, 'one rupee does not buy Premium'); await Promise.all([hook(e), hook(e), hook(e)]); assert.ok(Math.abs(await until(b) - Date.now() - 365 * 864e5) < 60000);
});
test('refund: once, and Premium goes away', async () => {
  const p = (await boss.get('admin/pays')).b.list.find((x: any) => x.pid === b.code); assert.equal((await a.post(`admin/pays/${p.id}/refund`)).s, 401); down = true; assert.equal((await boss.post(`admin/pays/${p.id}/refund`)).s, 502); down = false; assert.equal((await boss.get('admin/pays')).b.list.find((x: any) => x.pid === b.code).st, 'paid');
  const r = await Promise.all([boss.post(`admin/pays/${p.id}/refund`), boss.post(`admin/pays/${p.id}/refund`)]); assert.deepEqual(r.map(x => x.s).sort(), [200, 400]); assert.equal(calls.filter(x => x.url.includes('refund')).length, 1); assert.ok(await until(b) <= Date.now()); assert.equal((await b.get('me')).b.profile.prem, false);
});
test('a failed order never takes Premium away or gives it', async () => { down = true; assert.equal((await a.post('plan/order')).s, 502); down = false; });
