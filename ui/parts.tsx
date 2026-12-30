/* Shared building blocks: buttons, sender tags, faces, photos, the profile row, form fields. */
import { useEffect, useId, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Card as C, Interest } from '../server/data/view.ts';
import type { Who } from '../server/data/people.ts';
import * as L from '../lib/lists.ts';
import { FREE_VISITORS, height, type Room } from '../lib/lists.ts';
import { api, refresh, useApi, words } from './api.ts';
import { Ic, Logo } from './icons.tsx';
import { ago, inr, LG, poss, T, W } from './lang.ts';
import { back, closeSheet, fail, go, openSheet, S, say } from './store.ts';
import { InterestSheet, MoreSheet } from './sheets.tsx';

/* ---------- buttons and links ---------- */
type Act = () => unknown;
/** Runs an action once, shows the reason if it fails, and reads the screen again. */
export function useAct(f?: Act) { const [busy, set] = useState(false), on = useRef(false), live = useRef(true); useEffect(() => { live.current = true; return () => { live.current = false; }; }, []); return { busy, run: async () => { if (!f || on.current) return; on.current = true; set(true); try { await f(); } catch (e) { fail(e); } finally { on.current = false; if (live.current) set(false); } } }; }
type BP = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { act?: Act; icon?: string; cls?: string };
export function Btn({ act, icon, cls = '', children, disabled, type = 'button', ...x }: BP) { const { busy, run } = useAct(act); return <button type={type} className={'btn ' + cls} onClick={act ? run : undefined} disabled={disabled} aria-busy={busy || undefined} {...x}>{icon && <Ic n={icon} />}<span>{children}</span></button>; }
export function Ib({ act, icon, label, cls = '', on, children, ...x }: BP & { label: string; icon: string; on?: boolean }) { const { run } = useAct(act); return <button type="button" className={`ib ${cls} ${on ? 'on' : ''}`} onClick={run} aria-label={label} title={label} aria-pressed={on} {...x}><Ic n={icon} />{children}</button>; }
/** A real link, so it can be opened in a new tab, but it moves without loading the page again. */
export const A = ({ to, children, onClick, ...x }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => <a href={to} onClick={e => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(to); }} {...x}>{children}</a>;
export const LinkBtn = ({ to, icon, cls = '', children }: { to: string; icon?: string; cls?: string; children: ReactNode }) => <A to={to} className={'btn ' + cls}>{icon && <Ic n={icon} />}<span>{children}</span></A>;
/** After an action: read everything on the screen again, then say what happened. */
export const done = async (t?: string) => { await refresh(); if (t) say(t); };

/* ---------- who wrote this: always icon, words and colour, never colour alone ---------- */
export const on = (k: string) => S.cfg.addons[k];
/** e = mother or father, when the parent has said which. */
export const relWord = (r: Who['r'], e?: Who['e']) => e === 'mother' ? T('Mother', 'माता') : e === 'father' ? T('Father', 'पिता') : r === 'self' ? T('Self', 'स्वयं') : { parents: T('Parents', 'माता-पिता'), brother: T('Brother', 'भाई'), sister: T('Sister', 'बहन'), other: T('Relative', 'रिश्तेदार') }[r];
export const relCls = (w: { r: Who['r'] } | null) => !w ? 'team' : w.r === 'self' ? 'self' : w.r === 'parents' ? 'parent' : 'sib';
export const ofKid = (w: { r: Who['r']; e?: Who['e']; k: string }) => T(`${poss(w.k)} ${relWord(w.r, w.e)}`, `${w.k} ${w.r === 'sister' || w.e === 'mother' ? 'की' : 'के'} ${relWord(w.r, w.e)}`);
export const outside = (w: { r: Who['r']; e?: Who['e']; k: string }) => w.r === 'self' ? T('Self', 'स्वयं') : ofKid(w);
export const tagText = (w: Who | null) => !w ? S.cfg.brand : w.i === S.me!.me.i ? T('You', 'आप') : w.p === S.me!.me.p ? relWord(w.r, w.e) : outside(w);
export const Tag = ({ w, t }: { w: Who | null; t?: string }) => <span className={'tag ' + relCls(w)}><Ic n={!w || w.r !== 'self' ? 'users' : 'user'} />{t || tagText(w)}</span>;
export const byline = (w: Who | null) => !w ? T(`${S.cfg.brand} team`, `${S.cfg.brand} टीम`) : w.i === S.me!.me.i ? T('you', 'आप') : `${w.n} (${tagText(w)})`;
export const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- faces and photos ---------- */
export const Img = ({ src, alt = '', eager }: { src: string; alt?: string; eager?: boolean }) => { const [bad, set] = useState(''); return bad === src ? <span className="ph nophoto"><Ic n="user" /></span> : <img className="pt" src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} onError={() => set(src)} />; };
export const Face = ({ src, cls = 'plain', s = 44 }: { src: string | null; cls?: string; s?: number }) => <span className={'face ' + cls} style={{ '--s': s + 'px' } as React.CSSProperties}>{src ? <Img src={src} /> : <span className="ph nophoto"><Ic n="user" /></span>}</span>;
export const WFace = ({ w, s = 36 }: { w: Who | null; s?: number }) => w ? <Face src={w.f} cls={relCls(w)} s={s} /> : <span className="face plain teamf" style={{ '--s': s + 'px' } as React.CSSProperties}><Logo s={s * .62} /></span>;
/** The sign of a chat, the same everywhere: the person is their own photo, the family is a blue circle, so the two are never mixed up. mini = the small photo of the son or daughter, where the family stands alone. */
export const ChatPic = ({ room, src, s = 52, mini }: { room: Room; src: string | null; s?: number; mini?: boolean }) => room === 'person' ? <Face src={src} s={s} /> : <span className="cfam" style={{ '--s': s + 'px' } as React.CSSProperties}><Ic n="users" />{mini && src && <Face src={src} s={Math.round(s * .46)} />}</span>;
export const famOf = (c: { first: string; solo: boolean }) => c.solo ? c.first : T(`${poss(c.first)} family`, `${c.first} का परिवार`);
/** The two tabs of a chat: Self is the bride or groom, Family is their family. */
export const tabName = (r: Room) => r === 'person' ? T('Self', 'स्वयं') : T('Family', 'परिवार');
export const TabIn = ({ r, n, lock }: { r: Room; n: number; lock?: boolean }) => <><Ic n={lock ? 'lock' : r === 'person' ? 'user' : 'users'} /><b>{tabName(r)}</b>{n > 0 && <i className="cnt" aria-label={T(`${n} new`, `${n} नए`)}>{n > 99 ? '99+' : n}</i>}</>;
/** The two chats have one name everywhere: the person, or the family. */
/** to = the Hindi form before को and से */
export const chatName = (c: { first: string; name?: string }, room: Room, to = false) => room === 'family' ? T(`${poss(c.first)} family`, `${c.first} ${to ? 'के' : 'का'} परिवार`) : c.name || c.first;
/** Which chats can be opened with this profile? Somebody who uses the profile alone has no family chat, and before the first login of the bride or groom only the family answers. */
export const chatsOf = (c: { solo: boolean; joined: boolean }): Room[] => c.solo ? ['person'] : c.joined ? ['person', 'family'] : ['family'];
/** big = the full button under the photo of a profile; without it the small one inside the picture of a card. */
export function AskPhoto({ c, big }: { c: { id: string; first: string; asked: boolean }; big?: boolean }) {
  if (c.asked) return big ? <p className="good"><Ic n="check" />{T('You have asked for a photo', 'आपने फ़ोटो माँगी है')}</p> : <span className="mini">{T('Photo requested', 'फ़ोटो माँगी गई')}</span>;
  return <Btn cls={big ? '' : 'mini'} icon={big ? 'camera' : undefined} act={async () => { await api('POST', `profiles/${c.id}/ask-photo`); await done(T('Photo request sent', 'फ़ोटो माँग ली')); }}>{T('Ask for a photo', 'फ़ोटो माँगें')}</Btn>;
}
const Lock = ({ shut }: { shut?: boolean }) => <span className="lockd"><Ic n="lock" />{shut ? T('Opens after approval', 'मंज़ूरी के बाद खुलेगी') : T('Shown after the interest is accepted', 'रिश्ता स्वीकार होने पर दिखेगी')}</span>;
export const Photo = ({ src, blur, alt, eager }: { src: string | null; blur?: boolean; alt?: string; eager?: boolean }) => src ? <span className={'ph' + (blur ? ' blur' : '')}><Img src={src} alt={alt} eager={eager} />{blur && <Lock />}</span> : <span className="ph nophoto"><Ic n="user" /></span>;
export const CardPic = ({ c, eager }: { c: C; eager?: boolean }) => <div className="pic"><A to={'/profile/' + c.id} className="pbt" aria-label={T(`Open profile of ${c.name}`, `प्रोफ़ाइल खोलें: ${c.name}`)}><Photo src={c.pic} blur={c.blur} eager={eager} /></A>{!c.pic && <AskPhoto c={c} />}</div>;

/* ---------- small texts ---------- */
export const seenTxt = (t: number | null) => t === null ? '' : Date.now() - t < 6e5 ? T('Online now', 'अभी ऑनलाइन') : T('Active ', 'सक्रिय: ') + ago(t);
export const facts = (c: { age: number; h: number; city: string }) => [`${c.age} ${T('yrs', 'वर्ष')}`, height(c.h), c.city].join(', ');
export const Ver = ({ v }: { v: boolean }) => v ? <span className="ver" title={T('ID verified', 'आईडी जाँची हुई')}><Ic n="shield" /><i>{T('Verified', 'सत्यापित')}</i></span> : null;
export const Head = ({ t, d, children }: { t: ReactNode; d?: ReactNode; children?: ReactNode }) => <div className="ph1"><div><h1>{t}</h1>{d && <p>{d}</p>}</div>{children}</div>;
export const Empty = ({ t, d, children }: { t: string; d: string; children?: ReactNode }) => <div className="empty"><Logo s={54} /><h3>{t}</h3><p>{d}</p>{children}</div>;
export const SeeMatches = () => <LinkBtn to="/matches/partner" cls="pri" icon="users">{T('See matches', 'रिश्ते देखें')}</LinkBtn>;
export const Loading = () => <div className="load" role="status"><Logo s={48} /><span className="sr">{T('Loading', 'खुल रहा है')}</span></div>;
/** Waiting, failed or ready: every page uses this, so nothing ever stays blank. */
export function Ready<R>({ of, children }: { of: { data?: R; err?: unknown; reload: () => Promise<void> }; children: (d: R) => ReactNode }) { if (of.data !== undefined) return <>{children(of.data)}</>; if (of.err) { const k = (of.err as { code?: string }).code; return <Empty t={k === 'locked' ? T('Opens after approval', 'मंज़ूरी के बाद खुलेगा') : T('This could not be opened', 'यह खुल नहीं सका')} d={words(of.err)}>{k === 'locked' ? <SeeMatches /> : k === 'birth' ? <LinkBtn to="/edit/birth" cls="pri" icon="edit">{T('Add birth details', 'जन्म की जानकारी भरें')}</LinkBtn> : k === 'premium' ? <LinkBtn to="/plan" cls="pri" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn> : <Btn act={of.reload} icon="undo">{T('Try again', 'फिर कोशिश करें')}</Btn>}</Empty>; } return <Loading />; }

/* ---------- one interest, one set of actions, the same on every screen and for every login ---------- */
const may = (k: 'send' | 'answer' | 'contact') => { if (S.me!.can[k]) return true; const n = S.me!.profile.first; say({ send: T(`${n} has switched off sending interests for the family`, `${n} ने परिवार के लिए रिश्ता भेजना बंद रखा है`), answer: T(`${n} has switched off answering interests for the family`, `${n} ने परिवार के लिए जवाब देना बंद रखा है`), contact: T(`${n} has switched off contact numbers for the family`, `${n} ने परिवार के लिए नंबर देखना बंद रखा है`) }[k], true); return false; };
export { may };
export const live = () => { if (S.me!.profile.status === 'active') return true; say(S.me!.profile.status === 'rejected' ? T('Please correct your profile first. See the note at the top.', 'पहले प्रोफ़ाइल ठीक करें। ऊपर का संदेश देखें।') : T('Our team is checking your profile. You can do this as soon as it is approved.', 'हमारी टीम आपका प्रोफ़ाइल जाँच रही है। मंज़ूर होते ही आप यह कर सकेंगे।'), true); return false; };
const answer = async (i: Interest, yes: boolean) => { if (!live() || !may('answer')) return; const r = await api<{ result: string }>('POST', `interests/${i.id}/${yes ? 'accept' : 'decline'}`), k = S.me!.profile.first; await done(r.result === 'wait' ? T(`Noted. ${k} will get a message to confirm.`, `ठीक है। ${k} से पक्की हाँ पूछी जाएगी।`) : r.result === 'yes' ? T('Accepted. You can chat now.', 'स्वीकार किया। अब बात कर सकते हैं।') : T('Declined politely', 'विनम्रता से मना किया')); };
export function Actions({ c, big }: { c: C; big?: boolean }) {
  const B = big ? 'big' : '', i = c.i, k = S.me!.profile.first, self = S.me!.me.self;
  if (c.block) return <div className="acts"><Btn cls={B} icon="block" act={() => mark(c, 'block', false)}>{T('Unblock', 'अनब्लॉक करें')}</Btn></div>;
  if (!i) return c.g === S.me!.profile.gender ? null : <div className="acts"><Btn cls={'pri ' + B} icon="heart" act={() => live() && may('send') && openSheet(T(`Send interest to ${c.first}`, `${c.first} को रिश्ता भेजें`), <InterestSheet c={c} />)}>{T('Send interest', 'रिश्ता भेजें')}</Btn></div>;
  if (i.st === 'accepted') return <div className="acts duo">{chatsOf(c).map(r => <LinkBtn key={r} to={`/chat/${c.id}/${r}`} cls={(r === 'family' ? 'fam ' : 'pri ') + B} icon={r === 'family' ? 'users' : 'chat'}>{r === 'family' ? T('Chat with family', 'परिवार से बात') : T(`Chat with ${c.first}`, `${c.first} से बात`)}</LinkBtn>)}</div>;
  if (i.mine) return i.st === 'declined' ? <p className="st no"><Ic n="x" /> {T('They declined politely', 'उन्होंने मना कर दिया')}, {byline(i.ans)}</p> : <><p className="st"><Ic n="clock" /> <span>{T(`Interest sent by ${byline(i.by)}, ${ago(i.t)}`, `${byline(i.by)} ने भेजा, ${ago(i.t)}`)}</span></p><div className="acts"><Btn cls={B} icon="bell" act={async () => { await api('POST', `interests/${i.id}/remind`); await done(T('Reminder sent', 'याद दिला दिया')); }}>{i.rem ? T(`Reminded ${i.rem}×`, `${i.rem} बार याद दिलाया`) : T('Send reminder', 'याद दिलाएँ')}</Btn><Btn cls={'quiet ' + B} icon="undo" act={async () => { await api('POST', `interests/${i.id}/cancel`); await done(T('Interest taken back', 'वापस ले लिया')); }}>{T('Cancel interest', 'वापस लें')}</Btn></div></>;
  if (i.st === 'declined') return <><p className="st no"><Ic n="x" /> {T('Declined by', 'मना किया:')} {byline(i.ans)}</p>{i.wait && !self ? <p className="st ask"><Ic n="clock" /> {T(`Waiting for ${poss(k)} OK.`, `${k} की हाँ बाकी है।`)}</p> : <div className="acts"><Btn cls={B} icon="undo" act={() => answer(i, true)}>{T('Accept again', 'फिर से स्वीकारें')}</Btn></div>}</>;
  if (i.wait && on('vote')) return self ? <><p className="st ask"><WFace w={i.wait} s={26} /> <span>{T(`${byline(i.wait)} said yes. The final word is yours.`, `${byline(i.wait)} ने हाँ कहा। आख़िरी फ़ैसला आपका।`)}</span></p><div className="acts"><Btn cls={'pri ' + B} icon="check" act={() => answer(i, true)}>{T('Yes, accept', 'हाँ, स्वीकार')}</Btn><Btn cls={B} icon="x" act={() => answer(i, false)}>{T('No', 'नहीं')}</Btn></div></>
    : <><p className="st ask"><Ic n="clock" /> <span>{T(`${cap1(byline(i.wait))} said yes. Waiting for ${poss(k)} OK.`, `${byline(i.wait)} ने हाँ कहा। ${k} की हाँ बाकी है।`)}</span></p><div className="acts"><Btn cls={'quiet ' + B} icon="x" act={() => answer(i, false)}>{T('Decline instead', 'मना करें')}</Btn></div></>;
  return <div className="acts"><Btn cls={'pri ' + B} icon="check" act={() => answer(i, true)}>{T('Accept', 'स्वीकार करें')}</Btn><Btn cls={B} icon="x" act={() => answer(i, false)}>{T('Decline', 'मना करें')}</Btn></div>;
}
export async function mark(c: { id: string; name: string }, k: 'fav' | 'short' | 'ignore' | 'block', o: boolean) {
  await api('POST', `profiles/${c.id}/mark`, { k, on: o }); closeSheet(); if (k === 'block' && o) go('/matches/partner');
  await done({ fav: o ? T('Added to favourites', 'मनपसंद में रखा') : T('Removed from favourites', 'मनपसंद से हटाया'), short: o ? S.me!.profile.solo ? T('Shortlisted', 'चुन लिया') : T('Shortlisted for the whole family', 'पूरे परिवार की सूची में रखा') : T('Removed from shortlist', 'सूची से हटाया'), ignore: o ? T('Moved to Ignored', 'छोड़े हुए में रखा') : T('Back in your matches', 'वापस आ गया'), block: o ? T('Blocked', 'ब्लॉक किया') : T('Unblocked', 'अनब्लॉक किया') }[k]);
}

/* ---------- family opinion ---------- */
export const VW = (v: string) => ({ yes: T('Yes', 'हाँ'), maybe: T('Thinking', 'सोच रहे'), no: T('No', 'नहीं') } as Record<string, string>)[v];
export const Votes = ({ c }: { c: C }) => on('vote') && c.votes.length ? <div className="vs">{c.votes.map(x => <span key={x.w.i} className={'v ' + x.v}><WFace w={x.w} s={24} />{x.w.i === S.me!.me.i ? T('You', 'आप') : x.w.n}: {VW(x.v)}</span>)}</div> : null;
export const Guna = ({ c }: { c: C }) => c.guna === null || c.g === S.me!.profile.gender ? null : <A to={'/kundali/' + c.id} className={'guna ' + (c.guna >= 24 ? 'hi' : c.guna >= 18 ? 'mid' : 'lo')}><Ic n="kundali" />{T('Guna', 'गुण')} {c.guna}/36</A>;

/* ---------- one profile is one horizontal row: photo, details, buttons ---------- */
/** Until our team has approved the own profile, most others look like this. The hidden words are not on this page at all: the server never sent them. */
const whyShut = () => openSheet(T('Opens after approval', 'मंज़ूरी के बाद खुलेगा'), <><p>{S.me!.profile.status === 'rejected' ? T('Please correct your profile first. As soon as our team approves it, all photos and details open.', 'पहले अपना प्रोफ़ाइल ठीक करें। हमारी टीम मंज़ूर करते ही सब फ़ोटो और जानकारी खुल जाएगी।') : T('Our team is checking your profile. As soon as it is approved, all photos and details open, and you can send interests.', 'हमारी टीम आपका प्रोफ़ाइल जाँच रही है। मंज़ूर होते ही सब फ़ोटो और जानकारी खुल जाएगी, और आप रिश्ता भेज सकेंगे।')}</p><div className="acts"><LinkBtn to="/edit" cls="pri big" icon="edit">{T('Complete my profile', 'मेरा प्रोफ़ाइल पूरा करें')}</LinkBtn><Btn cls="big" act={closeSheet}>{T('Close', 'बंद करें')}</Btn></div></>);
const ShutCard = ({ c, eager }: { c: C; eager?: boolean }) => <article className="pc closed"><div className="pic"><button type="button" className="pbt" onClick={whyShut} aria-label={T(`${c.id}, opens after approval`, `${c.id}, मंज़ूरी के बाद खुलेगा`)}><span className={'ph blur' + (c.pic ? '' : ' nophoto')}>{c.pic ? <Img src={c.pic} eager={eager} /> : <Ic n="user" />}<Lock shut /></span></button></div>
  <div className="pcb"><h3>{c.id}</h3><p className="fx">{c.age} {T('yrs', 'वर्ष')}, {height(c.h)}</p><ul className="pcl"><li><Ic n="pin" /><span>{c.city}</span></li><li aria-hidden="true"><Ic n="work" /><i className="hid" /></li><li aria-hidden="true"><Ic n="edu" /><i className="hid s" /></li></ul><div className="row"><span className="mpc">{c.pct}% {T('match', 'मेल')}</span></div></div>
  <footer><div className="acts"><Btn icon="lock" act={whyShut}>{T('Opens after approval', 'मंज़ूरी के बाद खुलेगा')}</Btn></div></footer></article>;
export const Card = (x: { c: C; best?: boolean; int?: boolean; eager?: boolean }) => x.c.locked ? <ShutCard c={x.c} eager={x.eager} /> : <OpenCard {...x} />;
function OpenCard({ c, best, int, eager }: { c: C; best?: boolean; int?: boolean; eager?: boolean }) {
  const i = int && c.i && !c.i.mine ? c.i : null, by = i?.by || null;
  return <article className={`pc ${i ? 'pi' : ''} ${best ? 'best' : ''}`}><CardPic c={c} eager={eager} />
    <div className="pcb">{best && <p className="bst"><Ic n="star" />{T('Best match today', 'आज का सबसे अच्छा रिश्ता')}</p>}<h3><A to={'/profile/' + c.id} className="lk">{c.name}</A> <Ver v={c.ver} /></h3>
      <p className="fx">{c.age} {T('yrs', 'वर्ष')}, {height(c.h)}{c.marital === 'Unmarried' ? '' : ', ' + W(c.marital)}</p>
      <ul className="pcl"><li><Ic n="pin" /><span>{c.city}</span></li><li><Ic n="work" /><span>{[c.job, c.inc ? inr(c.inc) : ''].filter(Boolean).join(', ')}</span></li>{!i && c.edu && <li><Ic n="edu" /><span>{c.edu}</span></li>}</ul>
      {i ? <div className={'from ' + relCls(by)}><WFace w={by} s={38} /><div><b>{by!.n}</b> <Tag w={by} /> <small>{ago(i.t)}</small>{i.msg ? <p>{i.msg}</p> : <p className="mut">{T('Sent an interest', 'रिश्ता भेजा है')}</p>}</div></div> : <><div className="row">{c.g !== S.me!.profile.gender && <span className="mpc">{c.pct}% {T('match', 'मेल')}</span>}<Guna c={c} /><span className="mut sm seen">{seenTxt(c.seen)}</span></div><Votes c={c} /></>}</div>
    <footer><Actions c={c} /><div className="marks"><Ib icon="bookmark" label={c.short ? T('Shortlisted', 'चुना हुआ') : T('Shortlist', 'चुनें')} on={c.short} act={() => mark(c, 'short', !c.short)} /><Ib icon="dots" label={T('More', 'और')} act={() => openSheet(c.name, <MoreSheet c={c} />)} /></div></footer></article>;
}
/** Long lists come in parts of 20 with one big "Show more" button. */
export function Pages({ path, body, int, none, total }: { path: (p: number) => string; body?: (p: number) => unknown; int?: boolean; none: ReactNode; total?: (n: number) => void }) {
  const [n, set] = useState(1); return <div className="list">{Array.from({ length: n }, (_, p) => <Page key={p} path={path(p)} body={body?.(p)} int={int} none={p ? null : none} total={p ? undefined : total} more={p === n - 1 ? () => set(n + 1) : undefined} />)}</div>;
}
interface PageData { total?: number; hidden?: number; counts?: Record<string, number>; page: number; list: C[] }
function Page({ path, body, int, none, total, more }: { path: string; body?: unknown; int?: boolean; none: ReactNode; total?: (n: number) => void; more?: () => void }) {
  const r = useApi<PageData>(path, body), t = r.data?.total; useEffect(() => { if (t !== undefined) total?.(t); }, [t]); // eslint-disable-line
  return <Ready of={r}>{d => <>{d.list.map((c, i) => <Card key={c.id} c={c} int={int} eager={i < 3} />)}{!d.list.length && !d.hidden && none}{!!d.hidden && <section className="box vmore"><span className="vfs" aria-hidden="true">{Array.from({ length: Math.min(3, d.hidden) }, (_, i) => <i key={i}><Ic n="user" /></i>)}</span><div><h3>{d.hidden > 1 ? T(`${d.hidden} more people viewed your profile`, `${d.hidden} और लोगों ने आपका प्रोफ़ाइल देखा`) : T('1 more person viewed your profile', 'एक और व्यक्ति ने आपका प्रोफ़ाइल देखा')}</h3><p className="mut">{T(`The first ${FREE_VISITORS} are free. Premium shows you everyone.`, `पहले ${FREE_VISITORS} लोग मुफ़्त दिखते हैं। प्रीमियम में सब दिखेंगे।`)}</p></div><LinkBtn to="/plan" cls="pri" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn></section>}{more && d.list.length === 20 && (d.total === undefined || d.total > (d.page + 1) * 20) && <div className="acts"><Btn cls="big" icon="down" act={more}>{T('Show more', 'और दिखाएँ')}</Btn></div>}</>}</Ready>;
}

/* ---------- form fields: big, with the label always visible ---------- */
export type Opt = string | [string | number, string];
const opt = (o: Opt): [string, string] => Array.isArray(o) ? [String(o[0]), o[1]] : [o, W(o)];
export const Fld = ({ label, wide, hint, err, children }: { label: ReactNode; wide?: boolean; hint?: ReactNode; err?: string; children: ReactNode }) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span>{children}{hint && <small className="hint">{hint}</small>}{err && <small className="err" role="alert"><Ic n="flag" s={15} />{err}</small>}</label>;
export const Sel = ({ label, v, set, o, hint, err, wide }: { label: string; v: string | number | null | undefined; set: (v: string) => void; o: Opt[]; hint?: string; err?: string; wide?: boolean }) => <Fld label={label} hint={hint} err={err} wide={wide}><select value={String(v ?? '')} onChange={e => set(e.target.value)} aria-invalid={!!err || undefined}>{o.map(opt).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Fld>;
type IP = { label: ReactNode; v: string | number | null | undefined; set: (v: string) => void; hint?: ReactNode; err?: string; wide?: boolean; type?: string; ph?: string; auto?: string; max?: number; mode?: 'numeric' | 'tel' | 'email' | 'text'; min?: string; maxv?: string; enter?: () => void; focus?: boolean; ro?: boolean; sugg?: readonly string[] };
export const Inp = ({ label, v, set, hint, err, wide, type = 'text', ph, auto = 'off', max = 200, mode, min, maxv, enter, focus, ro, sugg }: IP) => { const id = useId(); return <Fld label={label} hint={hint} err={err} wide={wide}><input type={type} list={sugg && id} value={v ?? ''} placeholder={ph} autoComplete={auto} maxLength={type === 'date' || type === 'time' ? undefined : max} inputMode={mode} min={min} max={maxv} autoFocus={focus} readOnly={ro} aria-invalid={!!err || undefined} onChange={e => set(e.target.value)} onKeyDown={enter ? e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } } : undefined} />{sugg && <datalist id={id}>{sugg.map(x => <option key={x} value={x} />)}</datalist>}</Fld>; };
export const Area = ({ label, v, set, ph, rows = 4, max = 4000, hint, err }: { label: string; v: string; set: (v: string) => void; ph?: string; rows?: number; max?: number; hint?: string; err?: string }) => <Fld label={label} wide hint={hint} err={err}><textarea rows={rows} value={v} placeholder={ph} maxLength={max} onChange={e => set(e.target.value)} /></Fld>;
export function Pass({ label, v, set, auto = 'current-password', hint, enter, err }: { label: string; v: string; set: (v: string) => void; auto?: string; hint?: string; enter?: () => void; err?: string }) { const [see, sset] = useState(false), id = useId(); return <div className="fld"><label className="lbl" htmlFor={id}>{label}</label><div className="pw"><input id={id} type={see ? 'text' : 'password'} value={v} autoComplete={auto} maxLength={128} aria-invalid={!!err || undefined} onChange={e => set(e.target.value)} onKeyDown={enter ? e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } } : undefined} /><button type="button" className="ib" aria-pressed={see} aria-label={see ? T('Hide password', 'पासवर्ड छिपाएँ') : T('Show password', 'पासवर्ड दिखाएँ')} onClick={() => sset(!see)}><Ic n="eye" /></button></div>{hint && <small className="hint">{hint}</small>}{err && <small className="err" role="alert">{err}</small>}</div>; }
export const Multi = ({ label, v, set, o }: { label: string; v: string[]; set: (v: string[]) => void; o: readonly string[] }) => <div className="fld wide" role="group" aria-label={label}><span>{label}</span><div className="chips">{o.map(x => <button key={x} type="button" className={'chip' + (v.includes(x) ? ' on' : '')} aria-pressed={v.includes(x)} onClick={() => set(v.includes(x) ? v.filter(y => y !== x) : [...v, x])}>{v.includes(x) && <Ic n="check" />}{W(x)}</button>)}</div></div>;
/** The religions as choices, in the chosen language. */
export const RELI = (): Opt[] => L.RELIGION.map((x): Opt => [x, L.religion(x, LG === 'hi')]);
export const relig = (x: string) => L.religion(x, LG === 'hi');
/** Surnames: suggestions while typing, but every name can be added. */
export function Names({ label, v, set, o, add }: { label: string; v: string[]; set: (v: string[]) => void; o: readonly string[]; add: string }) {
  const [t, st] = useState(''), put = (x = t) => { const n = x.replace(/,/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 60); if (n && !v.some(y => y.toLowerCase() === n.toLowerCase())) set([...v, n]); st(''); };
  return <div className="fld wide" role="group" aria-label={label}>{v.length > 0 && <div className="chips">{v.map(x => <button key={x} type="button" className="chip on" aria-label={T(`Remove ${x}`, `${x} हटाएँ`)} onClick={() => set(v.filter(y => y !== x))}>{x}<Ic n="x" /></button>)}</div>}<Inp label={label} v={t} set={x => o.includes(x) ? put(x) : st(x)} max={60} sugg={o.filter(x => !v.includes(x))} ph={add} enter={() => put()} />{t.trim() && <div className="acts"><button type="button" className="btn" onClick={() => put()}><Ic n="check" /><span>{T(`Leave out ${t.trim()}`, `${t.trim()} छोड़ें`)}</span></button></div>}</div>;
}
/** For long lists (states, countries): chosen ones as chips, one small select to add more. */
export const Pick = ({ label, v, set, o, add }: { label: string; v: string[]; set: (v: string[]) => void; o: readonly string[]; add: string }) => <div className="fld wide" role="group" aria-label={label}><span>{label}</span>{v.length > 0 && <div className="chips">{v.map(x => <button key={x} type="button" className="chip on" aria-label={T(`Remove ${x}`, `${x} हटाएँ`)} onClick={() => set(v.filter(y => y !== x))}>{W(x)}<Ic n="x" /></button>)}</div>}<select aria-label={add} value="" onChange={e => e.target.value && set([...v, e.target.value])}><option value="">{add}</option>{o.filter(x => !v.includes(x)).map(x => <option key={x} value={x}>{W(x)}</option>)}</select></div>;
export function Sw({ v, set, label, d, disabled }: { v: boolean; set: (v: boolean) => unknown; label: ReactNode; d?: ReactNode; disabled?: boolean }) { const { run } = useAct(() => set(!v)); return <button type="button" className="swr" role="switch" aria-checked={v} onClick={run} disabled={disabled}><span><b>{label}</b>{d && <small>{d}</small>}</span><i className={'sw' + (v ? ' on' : '')} /></button>; }
export const Seg = ({ v, set, o, label, tabs }: { v: string; set: (v: string) => unknown; o: [string, ReactNode][]; label?: string; tabs?: boolean }) => <div className={'seg' + (tabs ? ' tabs' : '')} role="group" aria-label={label}>{o.map(([k, t]) => <SegB key={k} on={v === k} act={() => set(k)}>{t}</SegB>)}</div>;
function SegB({ on: o, act, children }: { on: boolean; act: Act; children: ReactNode }) { const { run } = useAct(act); return <button type="button" className={o ? 'on' : ''} aria-pressed={o} onClick={run}>{children}</button>; }
/** City or birth place, chosen from the list so the position and time zone are known. */
export function Place({ label, v, set, hint, err, wide }: { label: string; v: string; set: (v: string, picked: boolean) => void; hint?: string; err?: string; wide?: boolean }) {
  const [l, setL] = useState<string[]>([]), [at, setAt] = useState(-1), id = useId(), t = useRef<ReturnType<typeof setTimeout>>(undefined), ask = useRef(0);
  const type = (x: string) => { set(x, false); clearTimeout(t.current); if (x.trim().length < 2) { setL([]); return; } const n = ++ask.current; t.current = setTimeout(() => { api<string[]>('GET', 'places?q=' + encodeURIComponent(x)).then(r => { if (n === ask.current) { setL(r); setAt(-1); } }).catch(() => { }); }, 180); };
  const pick = (x: string) => { ask.current++; setL([]); set(x, true); };
  return <div className={'fld plc' + (wide ? ' wide' : '')}><label className="lbl" htmlFor={id}>{label}</label><input id={id} role="combobox" aria-expanded={l.length > 0} aria-controls={id + 'l'} aria-activedescendant={at >= 0 ? id + at : undefined} aria-autocomplete="list" autoComplete="off" value={v} maxLength={120} placeholder={T('Type the city', 'शहर लिखें')} aria-invalid={!!err || undefined} onChange={e => type(e.target.value)} onBlur={() => setTimeout(() => setL([]), 200)}
    onKeyDown={e => { if (!l.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length); } else if (e.key === 'Enter') { e.preventDefault(); pick(l[Math.max(0, at)]); } else if (e.key === 'Escape') { e.stopPropagation(); setL([]); } }} />
    {l.length > 0 && <ul id={id + 'l'} role="listbox" className="plcl" aria-label={label}>{l.map((x, i) => <li key={x} id={id + i} role="option" aria-selected={i === at} onMouseDown={e => { e.preventDefault(); pick(x); }}>{x}</li>)}</ul>}{hint && <small className="hint">{hint}</small>}{err && <small className="err" role="alert"><Ic n="flag" s={15} />{err}</small>}</div>;
}
/** Who uses the profile: the same choice at registration and on the Family page. */
export const UseBy = ({ solo, set, name }: { solo: boolean; set: (s: boolean) => unknown; name?: string }) => <div className="use2" role="group" aria-label={T('Who uses this profile?', 'यह प्रोफ़ाइल कौन चलाता है?')}>{([[true, 'user', name ? T(`Only ${name}`, `सिर्फ़ ${name}`) : T('Only me', 'सिर्फ़ मैं'), T('No login for parents. Good if parents are not there or do not use the app.', 'माता-पिता का लॉगिन नहीं। अगर माता-पिता नहीं हैं या इस्तेमाल नहीं करते।')], [false, 'users', name ? T(`${name} and the family`, `${name} और परिवार`) : T('My family and I', 'मैं और मेरा परिवार'), T('Parents, brother or sister also get their own login.', 'माता-पिता, भाई या बहन को भी अपना लॉगिन मिलेगा।')]] as [boolean, string, string, string][]).map(x => <UseB key={String(x[0])} on={x[0] === solo} act={() => set(x[0])}><Ic n={x[1]} /><span><b>{x[2]}</b><small>{x[3]}</small></span></UseB>)}</div>;
function UseB({ on: o, act, children }: { on: boolean; act: Act; children: ReactNode }) { const { run } = useAct(act); return <button type="button" className={'use' + (o ? ' on' : '')} aria-pressed={o} onClick={run}>{children}</button>; }

/** A login link that the person passes on, while no SMS is sent. */
export const LinkOut = ({ link }: { link: string }) => <><Inp label={T('Link', 'लिंक')} v={link} set={() => { }} ro /><div className="acts"><a className="btn pri big" href={'https://wa.me/?text=' + encodeURIComponent(link)} target="_blank" rel="noopener noreferrer"><Ic n="chat" /><span>WhatsApp</span></a><Btn cls="big" act={async () => { try { await navigator.clipboard.writeText(link); say(T('Link copied', 'लिंक कॉपी हुआ')); } catch { say(T('Please copy the link from the box', 'लिंक बॉक्स से कॉपी करें'), true); } }}>{T('Copy link', 'लिंक कॉपी करें')}</Btn></div></>;

/* ---------- choosing photos ---------- */
export function pickFiles(many: boolean, accept = 'image/jpeg,image/png,image/webp'): Promise<File[]> { return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = many; i.onchange = () => ok([...i.files || []]); i.oncancel = () => ok([]); i.click(); }); }
/** Makes a big phone photo smaller before it is sent: faster, less data, and without the place where it was taken. The server cuts the square. */
export async function shrink(f: File, max = 1800): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error('type'); if (f.size < 9e5) return f;
  try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.min(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close(); return await new Promise<Blob>((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('blob')), 'image/jpeg', .9)); } catch { return f; }
}
export async function addPhotos(many: boolean, face = false, left = 10) {
  const l = (await pickFiles(many)).slice(0, left); let n = 0;
  for (const f of l) { let b: Blob; try { b = await shrink(f); } catch { say(T('Please choose a JPG, PNG or WebP photo', 'JPG, PNG या WebP फ़ोटो चुनें'), true); continue; } try { await api('POST', 'photos' + (face ? '?face=1' : ''), b); n++; } catch (e) { fail(e); } }
  if (n) await done(T('Photo added. Your family sees it now, others after our check.', 'फ़ोटो जुड़ गई। परिवार को अभी, बाकी को जाँच के बाद दिखेगी।'));
}

export { back, LG };
