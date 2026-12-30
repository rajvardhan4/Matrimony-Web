/* The JSON API: /api/v1/... The website uses it now, the phone app will use it later (with a token instead of a cookie).
   Every route says who may call it: public, member, candidate, staff, cron or hook. No route touches the database itself. */
import { shape, str, int, bool, oneOf, list, date, time, opt, sent, EMAIL, type Out, type Check } from './check.ts';
import { AppError, bad, deny } from './errors.ts';
import { CRON_KEY, HTTPS, SITE_URL, TEST_MODE } from './env.ts';
import { same, sha, ipOf } from './util.ts';
import * as L from '../lib/lists.ts';
import { COLUMNS, sample } from './importrows.ts';
import { places } from './places.ts';
import { endOthers, endSession, staffOf, viewer, type Staff, type Viewer } from './data/session.ts';
import * as access from './data/access.ts';
import * as admin from './data/admin.ts';
import * as auth from './data/auth.ts';
import * as bio from './data/biodata.ts';
import * as chat from './data/chat.ts';
import * as fam from './data/family.ts';
import * as homeD from './data/home.ts';
import * as demo from './data/demo.ts';
import * as imp from './data/import.ts';
import * as inter from './data/interest.ts';
import * as jobs from './data/jobs.ts';
import * as kund from './data/kundali.ts';
import { limit } from './data/limits.ts';
import * as marks from './data/marks.ts';
import { ready } from './data/migrate.ts';
import * as notify from './data/notify.ts';
import { peek } from './data/outbox.ts';
import * as own from './data/own.ts';
import * as photos from './data/photos.ts';
import * as premium from './data/premium.ts';
import * as saved from './data/saved.ts';
import * as support from './data/support.ts';
import * as view from './data/view.ts';

type Who = 'public' | 'member' | 'candidate' | 'staff' | 'cron' | 'hook';
interface Ctx { req: Request; p: Record<string, string>; q: URLSearchParams; body: unknown; raw: Buffer; form: FormData | null; v: Viewer; s: Staff; ip: string; ua: string; app: boolean; out: Headers }
type Run = (c: Ctx) => Promise<unknown>;
interface Route { m: string; path: string[]; who: Who; run: Run; max: number }
export const routes: Route[] = [];
const R = (m: string, path: string, who: Who, run: Run, max = 64e3) => { routes.push({ m, path: path.split('/'), who, run, max }); };
const MB = 1048576;
class File { data: Buffer; mime: string; cache: string; name?: string; constructor(data: Buffer, mime: string, cache = 'private, no-store', name?: string) { this.data = data; this.mime = mime; this.cache = cache; this.name = name; } }
const B = <S extends Record<string, Check<unknown>>>(c: Ctx, s: S): Out<S> => shape(s, c.body);
const Q = <S extends Record<string, Check<unknown>>>(c: Ctx, s: S): Out<S> => shape(s, Object.fromEntries(c.q));
const OK = { ok: true };

/* ---------- cookies ---------- */
const NAME = (HTTPS ? '__Host-' : '') + 'sid', ANAME = (HTTPS ? '__Host-' : '') + 'asid';
const cookie = (n: string, v: string, ms: number) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${HTTPS ? '; Secure' : ''}`;
const jar = (r: Request) => Object.fromEntries((r.headers.get('cookie') || '').split(/;\s*/).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
const net = (c: Ctx): auth.Net => ({ ip: c.ip, ua: c.ua, client: c.app ? 'app' : 'web' });
/** The website gets a cookie that scripts cannot read, the app gets the token itself. */
function entered(c: Ctx, a: auth.LoginAnswer | { invited: string; code: string }) { if ('token' in a) { const two = a.other ? { other: a.other, link: a.link } : {}; if (c.app) return { token: a.token, code: a.code, ...two }; c.out.append('set-cookie', cookie(NAME, a.token, a.life)); return { code: a.code, ...two }; } return a; }

/* ---------- shapes that are used more than once ---------- */
const room = oneOf(['person', 'family'] as const, 'person'), PASS = str(200, 1), NEWPASS = str(200, 1), REL = oneOf(L.RELS), LANG = oneOf(['en', 'hi'] as const, 'en'), CODE = str(8, 4, /^\d+$/), OTP = str(40, 10, /^[a-f0-9]+$/);
const heightC = int(48, 84), cat = (l: readonly string[]) => oneOf(['', ...l] as string[], ''), URLC = str(200, 0, /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/i);
const id = (c: Ctx) => c.p.id, num = (c: Ctx, k = 'id') => int(1, 2 ** 48)(c.p[k], 'id'), page = int(0, 500, 0), SORTS = oneOf(['fit', 'active', 'new', 'unseen'] as const, 'fit');
const PDF = { about: str(4000), hobbies: str(400), relatives: str(2000) };
const EDIT = {
  dob: sent(date), tob: sent((x: unknown, n: string) => x === '' || x === null ? '' : time(x, n)), pob: sent(str(120)), manglik: sent(oneOf(L.MANGLIK)), height: sent(heightC), complexion: sent(cat(L.COMPLEXION)), body: sent(cat(L.BODY)), physical: sent(oneOf(L.PHYSICAL)), religion: sent(cat(L.RELIGION)), community: sent(str(60)), gotra: sent(str(60)), culture: sent(str(40)), mt: sent(oneOf(L.TONGUE)), diet: sent(oneOf(L.DIET)), drink: sent(oneOf(L.YNO)), smoke: sent(oneOf(L.YNO)),
  city: sent(str(80)), state: sent(str(80)), country: sent(str(80)), edu: sent(str(160)), edu_cat: sent(cat(L.EDU)), college: sent(str(160)), job: sent(str(120)), job_cat: sent(cat(L.JOB)), employer: sent(str(120)), income: sent(int(0, 5000, 0)), about: sent(PDF.about), hobbies: sent(PDF.hobbies), father: sent(str(80)), father_job: sent(str(120)), mother: sent(str(80)), mother_job: sent(str(120)), sibs: sent(str(200)), native: sent(str(80)), f_type: sent(cat(L.FTYPE)), f_status: sent(cat(L.FSTATUS)), f_value: sent(cat(L.FVALUE)), f_business: sent(str(160)), relatives: sent(PDF.relatives),
  linkedin: sent(URLC), instagram: sent(URLC), contact_phone: sent(str(20, 0, /^\+?[\d\s-]{8,18}$/)), contact_name: sent(str(80)), contact_email: sent(str(160, 0, EMAIL)), address: sent(str(300))
};
const QUERY = {
  text: opt(str(80)), g: opt(oneOf(['M', 'F'] as const)), marital: opt(oneOf([...L.MARITAL, 'again'])), a1: opt(int(18, 80)), a2: opt(int(18, 80)), h1: opt(heightC), h2: opt(heightC), edu: opt(list(L.EDU)), job: opt(list(L.JOB)), inc: opt(int(0, 5000)), country: opt(str(80)), state: opt(str(80)), city: opt(str(80)), in: opt(list(null, 30)), out: opt(list(null, 30)), nri: opt(bool),
  f_type: opt(oneOf(L.FTYPE)), f_status: opt(oneOf(L.FSTATUS)), f_value: opt(oneOf(L.FVALUE)), mt: opt(oneOf(L.TONGUE)), religion: opt(oneOf(L.RELIGION)), community: opt(str(60)), culture: opt(str(40)), native: opt(str(80)), ex: opt(list(null, 60)), diet: opt(oneOf(L.DIET)), drink: opt(oneOf(L.YNO)), smoke: opt(oneOf(L.YNO)), complexion: opt(oneOf(L.COMPLEXION)), body: opt(oneOf(L.BODY)), physical: opt(oneOf(L.PHYSICAL)), manglik: opt(oneOf(L.MANGLIK)), guna: opt(int(0, 36)), gotra: opt(bool), photo: opt(bool), ver: opt(bool), joined: opt(int(1, 3650)), login: opt(int(1, 525600)), by: opt(oneOf(L.MADEBY)), year: opt(int(1940, 2010))
};

/* ---------- open to everybody ---------- */
R('GET', 'config', 'public', async () => homeD.publicConfig());
R('GET', 'places', 'public', async c => { await limit('places:' + c.ip, 300, 6e4); return places(Q(c, { q: str(60) }).q).map(p => p.name); });
R('GET', 'stories', 'public', async () => support.stories());
R('GET', 'stories/:id/photo', 'public', async c => new File(await support.storyPhoto(num(c), false), 'image/jpeg', 'public, max-age=86400'));
R('GET', 'shared/:token', 'public', async c => { await limit('shared:' + c.ip, 120, 36e5); return marks.shared(c.p.token.slice(0, 64)); });
R('GET', 'open/:id', 'public', async c => marks.open(id(c)));
R('POST', 'auth/otp', 'public', async c => { const b = B(c, { for: oneOf(['register', 'login', 'reset'] as const), phone: str(20, 1) }); return auth.askCode(b.for, b.phone, net(c)); });
R('POST', 'auth/otp/check', 'public', async c => { const b = B(c, { id: OTP, code: CODE }); return auth.verifyCode(b.id, b.code, 'register'); });
R('POST', 'auth/login', 'public', async c => { const b = B(c, { login: str(160, 1), rel: opt(oneOf(['self', 'parents', 'brother', 'sister', 'other'] as const)), password: PASS }); return entered(c, await auth.login(b.login, b.rel, b.password, net(c))); });
R('POST', 'auth/login/code', 'public', async c => { const b = B(c, { id: OTP, code: CODE, rel: opt(oneOf(['self', 'parents'] as const)) }); return entered(c, await auth.loginCode(b.id, b.code, net(c), b.rel)); });
R('POST', 'auth/choose', 'public', async c => { const b = B(c, { ticket: OTP, m: int(1, 2 ** 40) }); return entered(c, await auth.choose(b.ticket, b.m, net(c))); });
R('POST', 'auth/reset/check', 'public', async c => { const b = B(c, { id: OTP, code: CODE }); return auth.resetList(b.id, b.code); });
R('POST', 'auth/reset', 'public', async c => { const b = B(c, { id: OTP, m: int(1, 2 ** 40), password: NEWPASS }); return entered(c, await auth.reset(b.id, b.m, b.password, net(c))); });
R('POST', 'auth/biodata', 'public', async c => bio.uploadBio(null, c.raw, c.q.get('name') || '', c.ip), 10 * MB);
R('POST', 'auth/register', 'public', async c => {
  const b = B(c, { otp: opt(OTP), phone: str(20), email: opt(str(160, 0, EMAIL)), for: oneOf(L.FOR), rel: oneOf(L.RELS, 'self'), me: str(80), name: str(100, 2), gender: oneOf(['M', 'F'] as const), dob: date, height: heightC, marital: oneOf(L.MARITAL), city: str(80, 2), state: str(80), country: str(80, 2), edu: str(160, 1), edu_cat: cat(L.EDU), job: str(120, 1), job_cat: cat(L.JOB), income: int(0, 5000, 0), religion: cat(L.RELIGION), community: str(60), gotra: str(60), solo: bool, kid_phone: str(20), other_name: str(80), other_phone: str(20), password: NEWPASS, lang: LANG, biodata: opt(str(22, 22, /^[\w-]+$/)), agree: bool, extra: (x: unknown) => x });
  if (!b.agree) bad('Please accept the terms and the privacy policy', 'कृपया नियम और निजता नीति स्वीकार करें'); const e = shape({ mt: opt(oneOf(L.TONGUE)), diet: opt(oneOf(L.DIET)), father: opt(str(80)), father_job: opt(str(120)), mother: opt(str(80)), mother_job: opt(str(120)), sibs: opt(str(200)), native: opt(str(80)), about: opt(str(4000)), tob: opt(time), pob: opt(str(120)), address: opt(str(300)), complexion: opt(oneOf(L.COMPLEXION)), college: opt(str(160)) }, b.extra);
  return entered(c, await auth.register({ ...b, extra: e }, net(c)));
});
R('GET', 'invites/:token', 'public', async c => { await limit('inv:' + c.ip, 60, 36e5); return auth.inviteInfo(c.p.token.slice(0, 64)); });
R('POST', 'invites/:token', 'public', async c => { await limit('inv:' + c.ip, 60, 36e5); const b = B(c, { name: str(80), password: NEWPASS, lang: LANG, rel: opt(oneOf(['mother', 'father'] as const)) }); return entered(c, await auth.acceptInvite(c.p.token.slice(0, 64), b.name, b.password, b.lang, net(c), b.rel)); });

/* ---------- me ---------- */
R('GET', 'me', 'member', async c => homeD.me(c.v));
R('GET', 'pulse', 'member', async c => { const b = Q(c, { chat: int(0, 2 ** 40, 0), room }); return homeD.pulse(c.v, b.chat, b.room); });
R('GET', 'home', 'member', async c => homeD.homePage(c.v));
R('POST', 'logout', 'member', async c => { await endSession(c.v.hash); c.out.append('set-cookie', cookie(NAME, '', 0)); return OK; });
R('POST', 'logout/others', 'member', async c => { await endOthers(c.v.mid, c.v.hash); return OK; });
R('GET', 'notifs', 'member', async c => notify.notifs(c.v, Q(c, { before: int(0, 2 ** 48, 0) }).before));
R('POST', 'notifs/read', 'member', async c => { await notify.markRead(c.v, B(c, { id: opt(int(1, 2 ** 48)) }).id); return OK; });
R('POST', 'push', 'member', async c => { const b = B(c, { sub: (x: unknown) => { const s = shape({ endpoint: str(600, 10, /^https:\/\/[a-z0-9.-]+\.(googleapis\.com|mozilla\.com|windows\.com|apple\.com|mozaws\.net)\//i), keys: (k: unknown) => shape({ p256dh: str(200, 10), auth: str(60, 10) }, k) }, x); return s; } }); await notify.savePush(c.v, JSON.stringify(b.sub), sha(b.sub.endpoint)); return OK; });

/* ---------- profiles, lists, search ---------- */
const KINDS = oneOf(L.LISTS.map(l => l[0]));
R('GET', 'lists', 'member', async c => view.counts(c.v));
R('GET', 'lists/:kind', 'member', async c => { const b = Q(c, { sort: SORTS, page }); return view.list(c.v, KINDS(c.p.kind, 'list'), b.sort, b.page); });
R('POST', 'search', 'member', async c => { const b = B(c, { q: x => shape(QUERY, x), sort: SORTS, page }); await limit('search:' + c.v.mid, 120, 6e4); return view.search(c.v, b.q as view.Query, b.sort, b.page); });
R('GET', 'saved', 'member', async c => saved.saved(c.v));
R('POST', 'saved', 'member', async c => { const b = B(c, { name: str(120, 1), q: x => shape(QUERY, x) }); return saved.save(c.v, b.name, b.q as view.Query); });
R('DELETE', 'saved/:id', 'member', async c => { await saved.drop(c.v, num(c)); return OK; });
R('GET', 'profiles/:id', 'member', async c => view.profile(c.v, id(c)));
R('GET', 'profiles/:id/history', 'member', async c => view.history(c.v, id(c)));
R('GET', 'profiles/:id/biodata.pdf', 'member', async c => { await limit('pdf:' + c.v.mid, 40, 36e5); const f = await bio.pdf(c.v, id(c)); return new File(f.data, 'application/pdf', 'private, no-store', f.name); });
R('POST', 'profiles/:id/mark', 'member', async c => { const b = B(c, { k: oneOf(marks.MARKS), on: bool }); await marks.mark(c.v, id(c), b.k, b.on); return OK; });
R('POST', 'profiles/:id/vote', 'member', async c => { await marks.vote(c.v, id(c), B(c, { v: oneOf(['yes', 'maybe', 'no'] as const) }).v); return OK; });
R('GET', 'profiles/:id/notes', 'member', async c => marks.notes(c.v, id(c)));
R('POST', 'profiles/:id/notes', 'member', async c => { await marks.addNote(c.v, id(c), B(c, { text: str(2000, 1) }).text); return OK; });
R('DELETE', 'notes/:id', 'member', async c => { await marks.dropNote(c.v, num(c)); return OK; });
R('GET', 'profiles/:id/contact', 'member', async c => marks.contactInfo(c.v, id(c)));
R('POST', 'profiles/:id/contact', 'member', async c => marks.viewContact(c.v, id(c)));
R('POST', 'profiles/:id/contact/share', 'member', async c => { await marks.shareContact(c.v, id(c), B(c, { on: bool }).on); return OK; });
R('POST', 'profiles/:id/ask-birth', 'member', async c => { await marks.askBirth(c.v, id(c)); return OK; });
R('POST', 'profiles/:id/ask-photo', 'member', async c => { await marks.askPhoto(c.v, id(c)); return OK; });
R('POST', 'profiles/:id/report', 'member', async c => { const b = B(c, { reason: oneOf(L.REASONS), note: str(2000) }); await marks.report(c.v, id(c), b.reason, b.note); return OK; });
R('POST', 'profiles/:id/share', 'member', async c => marks.share(c.v, id(c)));

/* ---------- interests ---------- */
R('GET', 'interests', 'member', async c => { const b = Q(c, { tab: oneOf(['in', 'out', 'ok', 'no'] as const, 'in'), page }); return inter.interests(c.v, b.tab, b.page); });
R('POST', 'interests', 'member', async c => { const b = B(c, { to: str(12, 3), msg: str(1000) }); await limit('interest:' + c.v.pid, 60, 864e5, 'You sent many interests today. Please continue tomorrow.', 'आज बहुत रिश्ते भेज दिए। कल फिर भेजें।'); await inter.send(c.v, b.to, b.msg); return OK; });
R('POST', 'interests/:id/cancel', 'member', async c => { await inter.cancel(c.v, num(c)); return OK; });
R('POST', 'interests/:id/remind', 'member', async c => { await inter.remind(c.v, num(c)); return OK; });
R('POST', 'interests/:id/accept', 'member', async c => ({ result: await inter.answer(c.v, num(c), true) }));
R('POST', 'interests/:id/decline', 'member', async c => ({ result: await inter.answer(c.v, num(c), false) }));

/* ---------- chat ---------- */
R('GET', 'chats', 'member', async c => chat.chats(c.v));
R('GET', 'chats/:id', 'member', async c => { const b = Q(c, { room: oneOf(['person', 'family', ''] as const, ''), before: int(0, 2 ** 48, 0) }); return chat.thread(c.v, id(c), b.room, b.before); });
R('POST', 'chats/:id/messages', 'member', async c => { const b = B(c, { room, text: str(4000, 1) }); return chat.say(c.v, id(c), b.room, b.text); });
R('POST', 'chats/:id/voice', 'member', async c => { const b = Q(c, { room, secs: int(1, 300, 1) }); return chat.voice(c.v, id(c), b.room, b.secs, c.raw); }, 4 * MB);
R('POST', 'chats/:id/files', 'member', async c => { const b = Q(c, { room, name: str(200, 0) }); return chat.attach(c.v, id(c), b.room, b.name, c.raw); }, 4 * MB);
R('POST', 'chats/:id/react', 'member', async c => { const b = B(c, { room, msg: int(1, 2 ** 48), e: str(40, 0) }); await chat.react(c.v, id(c), b.room, b.msg, b.e); return OK; });
R('POST', 'chats/:id/typing', 'member', async c => { await chat.typing(c.v, id(c), B(c, { room }).room); return OK; });
R('POST', 'chats/:id/read', 'member', async c => { await chat.read(c.v, id(c), B(c, { room }).room); return OK; });
R('GET', 'voice/:id', 'member', async c => { const f = await chat.voiceFile(c.v, num(c)); return new File(f.data, f.mime, 'private, max-age=600'); });
R('GET', 'files/:id', 'member', async c => { const b = Q(c, { small: bool, save: bool }), f = await chat.chatFile(c.v, num(c), b.small); return new File(f.data, f.mime, 'private, max-age=600', f.pdf || b.save ? f.name : undefined); });

/* ---------- kundali ---------- */
R('GET', 'kundali', 'member', async c => kund.kundali(c.v));
R('POST', 'kundali', 'member', async c => kund.match(c.v, B(c, { name: str(80, 1), date, time, place: str(120, 2) })));
R('GET', 'kundali/:id', 'member', async c => kund.result(c.v, id(c)));
R('DELETE', 'kundali/:id', 'member', async c => { await kund.dropSaved(c.v, num(c)); return OK; });

/* ---------- own profile, photos, family, settings ---------- */
R('GET', 'own', 'member', async c => ({ ...await own.own(c.v), bio: await bio.myBio(c.v) }));
R('PATCH', 'own', 'member', async c => { await own.edit(c.v, B(c, EDIT) as own.Edit); return OK; });
R('POST', 'own/biodata', 'member', async c => bio.uploadBio(c.v, c.raw, c.q.get('name') || '', c.ip), 10 * MB);
R('GET', 'own/biodata', 'member', async c => { const f = await bio.myBioFile(c.v); return new File(f.data, f.mime, 'private, no-store', f.name); });
R('GET', 'criteria', 'member', async c => ({ ...await own.criteria(c.v), fit: (await view.counts(c.v, ['partner'])).partner }));
R('PUT', 'criteria', 'member', async c => { await own.setCriteria(c.v, B(c, { a1: int(18, 80), a2: int(18, 80), h1: heightC, h2: heightC, marital: list(L.MARITAL), gotra: bool, strict: bool, ex: list(null, 60), diet: oneOf(['Any', ...L.DIET]), religion: oneOf(['Any', ...L.RELIGION], 'Any'), community: str(60), nri: bool, inc: int(0, 5000, 0) })); return { fit: (await view.counts(c.v, ['partner'])).partner }; });
R('GET', 'photos', 'member', async c => photos.photos(c.v));
R('POST', 'photos', 'member', async c => photos.upload(c.v, c.raw, c.q.get('face') === '1'), 15 * MB);
R('POST', 'photos/:id/main', 'member', async c => { await photos.makeMain(c.v, id(c)); return OK; });
R('DELETE', 'photos/:id', 'member', async c => { await photos.remove(c.v, id(c)); return OK; });
const SIZE = oneOf(['full', 'card', 'face'] as const);
R('GET', 'photos/:id/:size', 'public', async c => {
  const z = SIZE(c.p.size, 'size'), k = c.q.get('s'); if (k || c.q.get('p')) { const f = await photos.photoOpen(id(c), z, (k || '').slice(0, 64)); return new File(f.data, 'image/jpeg', 'private, max-age=300'); }
  const v = await member(c.req); if (!v) throw new AppError(401, 'login', 'Please log in', 'कृपया लॉगिन करें'); const f = await photos.photoFor(v, id(c), z); return new File(f.data, 'image/jpeg', f.blur && c.q.get('v') !== 'b' ? 'private, no-store' : 'private, max-age=600');
});
R('GET', 'family', 'member', async c => fam.family(c.v));
R('POST', 'family', 'member', async c => { const r = await fam.addMember(c.v, B(c, { rel: REL, name: str(80), phone: str(20, 8) })); return TEST_MODE || !r.sms ? { link: r.link } : OK; });
R('DELETE', 'family/:id', 'member', async c => { await fam.removeMember(c.v, num(c)); return OK; });
R('DELETE', 'invites/:id', 'member', async c => { await fam.cancelInvite(c.v, id(c)); return OK; });
R('PUT', 'family/me', 'member', async c => { await fam.setParent(c.v, B(c, { rel: oneOf(['mother', 'father'] as const) }).rel); return OK; });
R('PUT', 'family/rules', 'candidate', async c => { const b = B(c, { k: oneOf(['send', 'answer', 'ask', 'contact'] as const), on: bool }); await fam.setRule(c.v, b.k, b.on); return OK; });
R('PUT', 'family/solo', 'candidate', async c => { await fam.setSolo(c.v, B(c, { on: bool }).on); return OK; });
R('GET', 'settings', 'member', async c => fam.settings(c.v));
const SET: Record<string, Check<unknown>> = { vis: oneOf(['all', 'filtered']), name: oneOf(['premium', 'all', 'nobody']), sugg: oneOf(['all', 'selected', 'none']), freq: oneOf(['day', 'week', 'month']), lang: oneOf(['en', 'hi']) };
R('PUT', 'settings', 'member', async c => { const b = B(c, { k: oneOf([...fam.PSETTINGS, ...fam.MSETTINGS]), v: x => x }); await fam.setSetting(c.v, b.k, (SET[b.k] || bool)(b.v, b.k)); return OK; });
R('POST', 'settings/password', 'member', async c => { const b = B(c, { old: PASS, password: NEWPASS }); await fam.setPassword(c.v, b.old, b.password); return OK; });
R('POST', 'settings/change', 'member', async c => { const b = B(c, { kind: oneOf(['email', 'phone'] as const), to: str(160, 3), password: PASS }); if (b.kind === 'email' && !EMAIL.test(b.to)) bad('Please enter a correct email address', 'कृपया सही ईमेल डालें'); return fam.askChange(c.v, b.kind, b.to, b.password); });
R('POST', 'settings/change/confirm', 'member', async c => { const b = B(c, { kind: oneOf(['email', 'phone'] as const), id: OTP, code: CODE }); await fam.confirmChange(c.v, b.kind, b.id, b.code); return OK; });
R('POST', 'settings/delete', 'member', async c => { await fam.deleteProfile(c.v, B(c, { password: PASS }).password); c.out.append('set-cookie', cookie(NAME, '', 0)); return OK; });

/* ---------- Premium, help, stories ---------- */
R('GET', 'plan', 'member', async c => premium.plan(c.v));
R('POST', 'plan/order', 'member', async c => premium.order(c.v));
R('POST', 'plan/verify', 'member', async c => { await premium.verify(c.v, B(c, { order: str(60, 5), pay: str(60, 5), sig: str(128, 20) })); return OK; });
R('POST', 'plan/test', 'member', async c => { const b = B(c, { order: str(60, 5), ok: bool }); await premium.testPay(c.v, b.order, b.ok); return OK; });
R('POST', 'hooks/razorpay', 'hook', async c => { await premium.webhook(c.raw, c.req.headers.get('x-razorpay-signature') || ''); return OK; }, MB);
R('GET', 'tickets', 'member', async c => { await notify.readRoute(c.v.mid, 'help'); return support.tickets(c.v); });
R('POST', 'tickets', 'member', async c => { const b = B(c, { kind: oneOf(L.TICKETS), text: str(4000, 3) }); await support.ticket(c.v, b.kind, b.text); return OK; });
R('POST', 'stories', 'member', async c => { const g = (k: string) => c.form?.get(k), b = shape({ names: str(120, 3), place: str(120, 2), text: str(3000, 20) }, { names: g('names'), place: g('place'), text: g('text') }), f = g('photo'); await support.addStory(c.v, b, f && typeof f !== 'string' && f.size ? Buffer.from(await f.arrayBuffer()) : null); return OK; }, 12 * MB);
if (TEST_MODE) R('GET', 'test/outbox', 'public', async () => peek());

/* ---------- timed work ---------- */
R('GET', 'cron/:job', 'cron', async c => c.p.job === 'hourly' ? jobs.hourly() : c.p.job === 'daily' ? jobs.nightly() : bad('Unknown job'));

/* ---------- staff ---------- */
R('GET', 'admin/setup', 'public', async () => ({ open: await admin.setupOpen() }));
R('POST', 'admin/setup', 'public', async c => { const b = B(c, { key: str(200, 1), email: str(160, 5, EMAIL), name: str(80, 2), password: NEWPASS }); await admin.setup(b.key, b.email, b.name, b.password); return OK; });
R('POST', 'admin/login', 'public', async c => { const b = B(c, { email: str(160, 3), password: PASS }), t = await admin.adminLogin(b.email, b.password, c.ip, c.ua); c.out.append('set-cookie', cookie(ANAME, t.token, t.life)); return OK; });
R('POST', 'admin/logout', 'staff', async c => { await endSession(c.s.hash); c.out.append('set-cookie', cookie(ANAME, '', 0)); return OK; });
R('GET', 'admin/me', 'staff', async c => ({ name: c.s.name, role: c.s.role, badge: await admin.badges(), brand: (await homeD.publicConfig()).brand }));
R('GET', 'admin/home', 'staff', async () => admin.dashboard());
R('GET', 'admin/queue', 'staff', async () => ({ total: (await admin.badges()).profiles, profiles: await admin.queue(), photos: await admin.photoQueue(), stories: await admin.storyQueue() }));
R('POST', 'admin/members/:id/decide', 'staff', async c => { const b = B(c, { ok: bool, note: str(300) }); await admin.decide(c.s, id(c), b.ok, b.note); return OK; });
R('POST', 'admin/photos/:id/decide', 'staff', async c => { const b = B(c, { ok: bool, note: str(200) }); await admin.decidePhoto(c.s, id(c), b.ok, b.note); return OK; });
R('GET', 'admin/photos/:id/:size', 'staff', async c => new File(await admin.adminPhoto(id(c), SIZE(c.p.size, 'size')), 'image/jpeg', 'private, max-age=300'));
R('GET', 'admin/stories/:id/photo', 'staff', async c => new File(await support.storyPhoto(num(c), true), 'image/jpeg', 'private, max-age=300'));
R('POST', 'admin/stories/:id/decide', 'staff', async c => { await admin.decideStory(c.s, num(c), B(c, { ok: bool }).ok); return OK; });
R('GET', 'admin/members', 'staff', async c => { const b = Q(c, { q: str(80), f: oneOf(['all', 'active', 'review', 'suspended', 'rejected', 'premium'] as const, 'all'), page }); return admin.members(b.q, b.f, b.page); });
R('GET', 'admin/members/:id', 'staff', async c => admin.member(id(c)));
R('POST', 'admin/members/:id/suspend', 'staff', async c => { await admin.suspend(c.s, id(c), B(c, { on: bool }).on); return OK; });
R('POST', 'admin/members/:id/premium', 'staff', async c => { await admin.givePremium(c.s, id(c), B(c, { days: int(0, 1100) }).days); return OK; });
R('POST', 'admin/members/:id/correct', 'staff', async c => { await admin.correct(c.s, id(c), B(c, { first: str(60, 1), last: str(60, 1), gender: oneOf(['M', 'F'] as const), marital: oneOf(L.MARITAL), ver: bool })); return OK; });
R('POST', 'admin/members/:id/login-link', 'staff', async c => admin.loginLink(c.s, id(c)));
R('POST', 'admin/members/:id/photo', 'staff', async c => { await admin.addPhoto(c.s, id(c), c.raw); return OK; }, 15 * MB);
const OWNER = { owner: oneOf(['parent', 'self'] as const, 'parent') };
R('GET', 'admin/import', 'staff', async () => ({ columns: COLUMNS }));
R('GET', 'admin/import/sample', 'staff', async () => new File(sample(), 'text/csv; charset=utf-8', 'no-store', 'profiles-sample.csv'));
R('POST', 'admin/import/check', 'staff', async c => imp.preview(c.s, c.raw, Q(c, OWNER).owner), 4 * MB);
R('POST', 'admin/import/save', 'staff', async c => imp.save(c.s, c.raw, Q(c, OWNER).owner), 4 * MB);
R('POST', 'admin/demo', 'staff', async c => B(c, { on: bool }).on ? demo.addDemo(c.s) : demo.removeDemo(c.s));
R('GET', 'admin/reports', 'staff', async () => admin.reports());
R('POST', 'admin/reports/:id', 'staff', async c => { await admin.act(c.s, num(c), B(c, { act: oneOf(['Warned', 'Suspended', 'Closed'] as const) }).act); return OK; });
R('GET', 'admin/pays', 'staff', async c => admin.payments(Q(c, { page }).page));
R('POST', 'admin/pays/:id/refund', 'staff', async c => { await admin.refund(c.s, num(c)); return OK; });
R('GET', 'admin/tickets', 'staff', async () => admin.supportList());
R('POST', 'admin/tickets/:id', 'staff', async c => { await admin.reply(c.s, num(c), B(c, { text: str(2000, 1) }).text); return OK; });
R('GET', 'admin/news', 'staff', async () => admin.news());
R('POST', 'admin/news', 'staff', async c => admin.announce(c.s, B(c, { title: str(120, 2), text: str(1000, 2), aud: oneOf(['Everyone', 'Premium members', 'Free members'] as const) })));
R('GET', 'admin/settings', 'staff', async () => admin.adminSettings());
R('PUT', 'admin/settings', 'staff', async c => {
  const b = B(c, { k: oneOf(['brand', 'community', 'price', 'days', 'helpline', 'hours', 'hours_hi', 'support', 'limit', 'addon'] as const), v: x => x, addon: opt(oneOf(L.ADDONS.map(a => a[0]))) });
  if (b.k === 'addon') { const on = bool(b.v, 'addon'), a = { ...(await homeD.publicConfig()).addons, [b.addon!]: on }; if (!b.addon) bad('Unknown add-on'); await admin.saveSetting(c.s, 'addons', a, `Switched ${on ? 'on' : 'off'} “${L.ADDONS.find(x => x[0] === b.addon)![1]}”`); return OK; }
  const chk: Record<string, Check<unknown>> = { price: int(1, 500000), days: int(1, 1100), limit: int(1, 1000), brand: str(40, 2), community: str(60), support: str(160, 0, EMAIL), helpline: str(30, 0, /^\+?[\d\s-]{6,20}$/) }, x = (chk[b.k] || str(120))(b.v, b.k); await admin.saveSetting(c.s, b.k, x, `Changed ${{ brand: 'the brand name', community: 'the community', price: 'the Premium price', days: 'the length of Premium', helpline: 'the helpline number', hours: 'the helpline hours', hours_hi: 'the helpline hours (Hindi)', support: 'the support email', limit: 'the monthly contact limit' }[b.k]} to ${b.k === 'price' ? '₹' + Number(x).toLocaleString('en-IN') : x}`); return OK;
});
R('POST', 'admin/password', 'staff', async c => { const b = B(c, { old: PASS, password: NEWPASS }); await admin.staffPassword(c.s, b.old, b.password); return OK; });
R('POST', 'admin/update', 'staff', async c => admin.update(c.s));

/* ---------- the door ---------- */
const bearer = (r: Request) => /^Bearer ([\w-]{20,100})$/.exec(r.headers.get('authorization') || '')?.[1] || '';
export const member = (r: Request) => viewer(bearer(r) || jar(r)[NAME] || '');
export const staff = (r: Request) => staffOf(jar(r)[ANAME] || '');
function match(m: string, path: string[]) {
  let other = false; for (const r of routes) { if (r.path.length !== path.length) continue; const p: Record<string, string> = {}; if (!r.path.every((s, i) => s[0] === ':' ? (p[s.slice(1)] = path[i], true) : s === path[i])) continue; if (r.m === m) return { r, p }; other = true; }
  throw new AppError(other ? 405 : 404, 'not_found', 'Not found', 'नहीं मिला');
}
async function bytes(req: Request, max: number) {
  const big = () => new AppError(413, 'too_big', `This file is too big. At most ${Math.round(max / MB) || 1} MB.`, `फ़ाइल बहुत बड़ी है। ज़्यादा से ज़्यादा ${Math.round(max / MB) || 1} MB।`); if (+(req.headers.get('content-length') || 0) > max) throw big(); if (!req.body) return Buffer.alloc(0);
  const l: Uint8Array[] = []; let n = 0; for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) { n += c.length; if (n > max) throw big(); l.push(c); } return Buffer.concat(l);
}
const SAFE = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; sandbox", 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin' };
const fail = (e: AppError, h: Headers) => new Response(JSON.stringify({ error: { code: e.code, en: e.message, hi: e.hi, data: e.data } }), { status: e.status, headers: new Headers([...h, ...Object.entries({ ...SAFE, 'content-type': 'application/json', 'cache-control': 'no-store' })]) });
export async function handle(req: Request, path: string[]): Promise<Response> {
  const out = new Headers();
  try {
    await ready();
    const url = new URL(req.url), { r, p } = match(req.method === 'HEAD' ? 'GET' : req.method, path.map(s => { try { return decodeURIComponent(s); } catch { return s; } })), write = !['GET', 'HEAD'].includes(req.method), tok = bearer(req);
    /* Forged requests: another website can make a browser send our cookie, but it cannot add this header or fake the Origin. */
    if (write && r.who !== 'hook' && !tok) { const o = req.headers.get('origin'); if (req.headers.get('x-app') !== '1' || (o && new URL(o).host !== (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host) && o !== SITE_URL)) deny('This request did not come from our website', 'यह अनुरोध हमारी वेबसाइट से नहीं आया', 'forged'); }
    const c = { req, p, q: url.searchParams, body: null, raw: Buffer.alloc(0), form: null, ip: ipOf(req.headers), ua: (req.headers.get('user-agent') || '').slice(0, 200), app: req.headers.get('x-client') === 'app', out } as unknown as Ctx;
    if (r.who === 'member' || r.who === 'candidate') { const v = await member(req); if (!v) throw new AppError(401, 'login', 'Please log in again', 'कृपया फिर से लॉगिन करें'); c.v = v; if (r.who === 'candidate') access.onlyCandidate(v); }
    if (r.who === 'staff') { const s = await staff(req); if (!s) throw new AppError(401, 'login', 'Please log in as staff'); c.s = s; }
    if (r.who === 'cron') { const k = req.headers.get('x-cron-key') || url.searchParams.get('key') || tok || ''; /* Vercel sends its key as a bearer token */ if (CRON_KEY.length < 16 || !same(k, CRON_KEY)) deny('Wrong key'); }
    if (write) { const t = req.headers.get('content-type') || ''; if (t.startsWith('multipart/form-data')) { const b = await bytes(req, r.max); try { c.form = await new Response(new Uint8Array(b), { headers: { 'content-type': t } }).formData(); } catch { bad('This form could not be read'); } } else { c.raw = await bytes(req, r.max); if (t.startsWith('application/json') && r.who !== 'hook') try { c.body = JSON.parse(c.raw.toString('utf8') || '{}'); } catch { bad('This request could not be read'); } } }
    const x = await r.run(c); if (x instanceof File) { const et = `"${sha(x.data.toString('latin1')).slice(0, 24)}"`, h = new Headers([...out, ...Object.entries({ ...SAFE, 'content-type': x.mime, 'cache-control': x.cache, etag: et })]); if (x.name) h.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(x.name)}`); if (req.headers.get('if-none-match') === et) return new Response(null, { status: 304, headers: h }); return range(req, x, h); }
    return new Response(JSON.stringify(x ?? OK), { headers: new Headers([...out, ...Object.entries({ ...SAFE, 'content-type': 'application/json', 'cache-control': 'no-store' })]) });
  } catch (e) {
    if (e instanceof AppError) return fail(e, out); const no = (e as { errno?: number }).errno; console.error('api', req.method, path.join('/'), (e as Error).message?.split('\n')[0], no || ''); if (TEST_MODE) console.error((e as Error).stack);
    return fail(new AppError(500, 'server', 'Something went wrong on our side. Please try again.', 'हमारी तरफ़ कुछ गड़बड़ हुई। कृपया फिर कोशिश करें।'), out);
  }
}
/** Safari plays voice notes only when the server can send a part of the file. */
function range(req: Request, x: File, h: Headers) { h.set('accept-ranges', 'bytes'); const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''), n = x.data.length; if (!m || (!m[1] && !m[2])) return new Response(new Uint8Array(x.data), { headers: h }); const a = m[1] ? +m[1] : Math.max(0, n - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (a > b || a >= n) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${n}` } }); h.set('content-range', `bytes ${a}-${b}/${n}`); return new Response(new Uint8Array(x.data.subarray(a, b + 1)), { status: 206, headers: h }); }
