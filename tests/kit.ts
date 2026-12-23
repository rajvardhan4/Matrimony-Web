/* Helpers for the tests: several separate logins at the same time, all through the real API code. */
import sharp from 'sharp';
import { handle } from '../server/api.ts';
import { one, sql, exec } from '../server/db.ts';
export interface Ans { s: number; b: any; h: Headers; raw: Buffer }
let ip = 1;
export class Person {
  jar: Record<string, string> = {}; ip = `10.0.${ip >> 8}.${ip++ & 255}`; code = ''; mid = 0; tok = '';
  async go(m: string, path: string, body?: unknown, h: Record<string, string> = {}): Promise<Ans> {
    const u = new URL('http://localhost:3100/api/v1/' + path), bin = body instanceof Buffer, form = body instanceof FormData;
    const req = new Request(u, { method: m, headers: { ...(m === 'GET' ? {} : { 'x-app': '1' }), ...(this.tok ? { authorization: 'Bearer ' + this.tok, 'x-client': 'app' } : { cookie: Object.entries(this.jar).map(x => x.join('=')).join('; ') }), 'x-forwarded-for': this.ip, ...(body === undefined || form ? {} : { 'content-type': bin ? 'application/octet-stream' : 'application/json' }), ...h }, body: body === undefined ? undefined : bin ? new Uint8Array(body as Buffer) : form ? body as FormData : JSON.stringify(body) });
    const r = await handle(req, u.pathname.replace('/api/v1/', '').split('/')); for (const c of r.headers.getSetCookie()) { const [n, v] = c.split(';')[0].split('='); if (v) this.jar[n] = v; else delete this.jar[n]; }
    const raw = Buffer.from(await r.arrayBuffer()); let b: any = null; if (r.headers.get('content-type')?.includes('json')) b = JSON.parse(raw.toString()); return { s: r.status, b, h: r.headers, raw };
  }
  get = (p: string) => this.go('GET', p); post = (p: string, b: unknown = {}) => this.go('POST', p, b); put = (p: string, b: unknown) => this.go('PUT', p, b); patch = (p: string, b: unknown) => this.go('PATCH', p, b); del = (p: string) => this.go('DELETE', p);
}
/** The SMS is sent after the answer (server/later.ts), so on a fast computer it can arrive a moment later. */
const sms = async (phone: string, like: string) => { for (let i = 0; ; i++) { const r = await one<{ id: number; text: string }>(sql`SELECT id, text FROM test_outbox WHERE target = ${phone} AND text LIKE ${like} AND id > ${seen.get(phone + like) || 0} ORDER BY id DESC LIMIT 1`); if (r) { seen.set(phone + like, r.id); return r.text; } if (i > 100) throw new Error('No SMS for ' + phone); await new Promise(x => setTimeout(x, 30)); } };
const seen = new Map<string, number>();
export const otpOf = async (phone: string) => /code is (\d{6})/.exec(await sms(phone, '%code is%'))![1];
export const linkOf = async (phone: string) => /join\/([\w-]+)/.exec(await sms(phone, '%/join/%'))![1];
let ph = 9000000000; export const newPhone = () => String(++ph);
export const PASS = 'Correct-horse-7';
export const REG = { for: 'Daughter', rel: 'mother', me: 'Sunita Rathi', name: 'Ananya Rathi', gender: 'F', dob: '1999-03-14', height: 64, marital: 'Unmarried', city: 'Jaipur', state: 'Rajasthan', country: 'India', edu: 'CA', edu_cat: 'CA', job: 'Analyst', job_cat: 'Private Service', income: 18, gotra: 'Kashyap', solo: false, password: PASS, agree: true };
export async function verified(p: Person, phone: string) { const a = await p.post('auth/otp', { for: 'register', phone }); if (a.s !== 200) throw new Error(JSON.stringify(a.b)); const c = await p.post('auth/otp/check', { id: a.b.id, code: await otpOf('+91' + phone) }); if (c.s !== 200) throw new Error(JSON.stringify(c.b)); return a.b.id as string; }
export async function register(over: Record<string, unknown> = {}, phone = newPhone()) {
  const p = new Person(), otp = await verified(p, phone), r = await p.post('auth/register', { ...REG, ...over, otp }); if (r.s !== 200) throw new Error(JSON.stringify(r.b)); p.code = r.b.code; if (!r.b.invited) p.mid = (await p.get('me')).b.me.i; return p;
}
export async function join(by: Person, rel: string, name: string, phone = newPhone()) {
  const a = await by.post('family', { rel, name, phone }); if (a.s !== 200) throw new Error(JSON.stringify(a.b)); const p = new Person(), t = await linkOf('+91' + phone), r = await p.post('invites/' + t, { name, password: PASS }); if (r.s !== 200) throw new Error(JSON.stringify(r.b)); p.code = r.b.code; p.mid = (await p.get('me')).b.me.i; return p;
}
export async function admin() { const a = new Person(), s = await a.post('admin/setup', { key: 'test-setup-key-1234567890', email: 'boss@example.com', name: 'Test Admin', password: 'Long-admin-pass-1' }); if (s.s !== 200) throw new Error(JSON.stringify(s.b)); const l = await a.post('admin/login', { email: 'boss@example.com', password: 'Long-admin-pass-1' }); if (l.s !== 200) throw new Error(JSON.stringify(l.b)); return a; }
export const approve = async (a: Person, ...p: Person[]) => { for (const x of p) { const r = await a.post(`admin/members/${x.code}/decide`, { ok: true, note: '' }); if (r.s !== 200) throw new Error(JSON.stringify(r.b)); } };
export const premium = (p: Person, on = true) => exec(sql`UPDATE profile SET premium_until = ${on ? Date.now() + 864e5 * 30 : 0} WHERE id = ${+p.code.slice(2)}`);
export const picture = (color = '#a04060', exif = false) => { const s = sharp({ create: { width: 900, height: 1200, channels: 3, background: color } }).composite([{ input: Buffer.from('<svg width="900" height="1200"><circle cx="450" cy="480" r="220" fill="#ffe0c0"/><rect x="380" y="400" width="40" height="30" fill="#000"/></svg>') }]).jpeg({ quality: 95 }); return (exif ? s.withExif({ IFD0: { ImageDescription: 'SECRETPLACE' }, IFD3: { GPSLatitude: '26/1 54/1 0/1', GPSLatitudeRef: 'N' } }) : s).toBuffer(); };
export const sound = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(900, 5)]);
