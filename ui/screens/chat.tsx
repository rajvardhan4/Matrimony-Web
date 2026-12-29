/* Messages: the list of chats, the conversation, typing, voice notes, photos and files.
   With every profile there are two separate chats, with the person and with the family, as two tabs under one name. There is no group chat. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatRow, Msg, Thread } from '../../server/data/chat.ts';
import type { Who } from '../../server/data/people.ts';
import type { Room } from '../../lib/lists.ts';
import { api, peekData, refresh, useApi, warm } from '../api.ts';
import { Ic } from '../icons.tsx';
import { clock, dayOf, T } from '../lang.ts';
import { chatOpen } from '../live.ts';
import { closeSheet, fail, go, openSheet, S, say } from '../store.ts';
import { A, Btn, chatName, ChatPic, Empty, Head, Ib, LinkBtn, on, pickFiles, Ready, relCls, relWord, shrink, TabIn, useAct, WFace } from '../parts.tsx';
import { MoreSheet } from '../sheets.tsx';
import { EmojiBox, FAST, onlyEmoji } from '../emoji.tsx';
import type { Card } from '../../server/data/view.ts';
import { ChatCards } from './home.tsx';

const ChatList = ({ cur }: { cur?: string }) => { const r = useApi<ChatRow[]>('chats'); return <nav className="clist" aria-label={T('Messages', 'संदेश')}><Ready of={r}>{l => l.length ? <ChatCards l={l} cur={cur} /> : <Empty t={T('No chats yet', 'अभी कोई बातचीत नहीं')} d={T('When an interest is accepted, you can write here to the person or to the family.', 'रिश्ता स्वीकार होने पर यहाँ उनसे या उनके परिवार से बात कर सकेंगे।')} />}</Ready></nav>; };
export function Chats() {
  const l = useApi<ChatRow[]>('chats').data; useEffect(() => chatOpen({ chat: 0, room: 'person', typing: () => { } }), []); // new numbers appear in the list as quickly as in an open chat
  return S.narrow ? <><Head t={T('Messages', 'संदेश')} /><ChatList /></> : <div className="cw"><ChatList /><section className="thr none"><NoChat any={!!l?.length} /></section></div>;
}
/** Nothing is open: what the two tabs mean, and the ways on. */
const NoChat = ({ any }: { any: boolean }) => <div className="nochat"><div className="nccard"><span className="ncart" aria-hidden="true"><i className="a"><Ic n="user" /></i><i className="b"><Ic n="users" /></i></span><h2>{any ? T('Choose a name to chat', 'बात करने के लिए नाम चुनें') : T('No chats yet', 'अभी कोई बातचीत नहीं')}</h2>
  {any ? <ul><li className="person"><b>{T('Self', 'स्वयं')}</b> {T('You talk to the person', 'सीधे उनसे बात')}</li><li className="family"><b>{T('Family', 'परिवार')}</b> {T('You talk to their parents', 'उनके माता-पिता से बात')}</li></ul> : <p>{T('Accept an interest to start.', 'रिश्ता स्वीकार करके शुरू करें।')}</p>}</div>
  <div className="ncgo">{([['matches', 'users', T('Matches', 'रिश्ते')], ['interests', 'heart', T('Interests', 'इंटरेस्ट')], ['search', 'search', T('Search', 'खोजें')], ['help', 'help', T('Help', 'मदद')]] as const).map(([to, i, t]) => <A key={to} to={'/' + to}><i><Ic n={i} /></i>{t}</A>)}</div></div>;
/** Escape closes the open chat, as people know it from WhatsApp. An open window, the emoji and other fields use Escape for themselves first. */
function useEsc() { useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.isComposing || e.repeat || document.querySelector('.sheet,.emo,.rxb')) return; const f = document.activeElement; if (f?.matches('input,textarea,select') && !f.closest('.thr')) return; go('/chats'); }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, []); }
/** Old links used other names for the chats. */
const asRoom = (x: string): Room | '' => !x || x === 'person' || x === 'family' ? x as Room | '' : x === 'elders' || (x === 'all' && !S.me!.me.self) ? 'family' : 'person';
export const Chat = ({ id, room }: { id: string; room: string }) => { useEsc(); const want = asRoom(room), box = <ThreadBox key={id} id={id} want={want} />; return S.narrow ? box : <div className="cw"><ChatList cur={id + '/' + want} />{box}</div>; };

/* ---------- voice notes ---------- */
let playing: HTMLAudioElement | null = null; const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function Voice({ m }: { m: Msg }) {
  const a = useRef<HTMLAudioElement | null>(null), [run, sr] = useState(false), [at, sa] = useState(0), len = m.secs || 1; useEffect(() => () => { a.current?.pause(); }, []);
  const tap = async () => {
    if (!a.current) { const x = a.current = new Audio('/api/v1/voice/' + m.id); x.ontimeupdate = () => sa(x.currentTime); x.onended = () => { sr(false); sa(0); }; x.onpause = () => sr(false); x.onplay = () => sr(true); x.onerror = () => { sr(false); say(T('This voice note could not be played', 'यह आवाज़ संदेश नहीं चल सका'), true); a.current = null; }; }
    if (run) { a.current.pause(); return; } if (playing && playing !== a.current) playing.pause(); playing = a.current; try { await a.current.play(); } catch { /* onerror tells the reason */ }
  };
  return <div className="vn"><button type="button" className="ib" onClick={tap} aria-label={run ? T('Pause', 'रोकें') : T(`Play voice note, ${len} seconds`, `आवाज़ संदेश सुनें, ${len} सेकंड`)}><Ic n={run ? 'pause' : 'play'} /></button><span className="wave" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} className={i / 22 < at / len ? 'pd' : ''} style={{ height: 5 + ((i * 7 + m.id * 3) % 17) }} />)}</span><small>{mmss(run || at ? at : len)}</small></div>;
}
function useRecorder(send: (b: Blob, secs: number) => Promise<void>) {
  const [secs, set] = useState(-1), r = useRef<{ rec: MediaRecorder; t: number; int: ReturnType<typeof setInterval>; drop: boolean } | null>(null); useEffect(() => () => { if (r.current) { r.current.drop = true; r.current.rec.stop(); } }, []);
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { say(T('This browser cannot record. Please type your message.', 'यह ब्राउज़र रिकॉर्ड नहीं कर सकता। कृपया लिखकर भेजें।'), true); return; }
    let st: MediaStream; try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { say(T('Please allow the microphone in your browser, then try again.', 'ब्राउज़र में माइक की अनुमति दें, फिर कोशिश करें।'), true); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(x => MediaRecorder.isTypeSupported(x)), rec = new MediaRecorder(st, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }), parts: Blob[] = [], t = Date.now(); rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => { const x = r.current!; clearInterval(x.int); st.getTracks().forEach(k => k.stop()); r.current = null; set(-1); const s = (Date.now() - t) / 1000; if (!x.drop && s >= .8) void send(new Blob(parts, { type: (rec.mimeType || 'audio/webm').split(';')[0] }), Math.max(1, Math.round(s))).catch(fail); else if (!x.drop) say(T('Too short. Press, speak, then press Stop.', 'बहुत छोटा है। दबाएँ, बोलें, फिर “रोकें” दबाएँ।')); };
    r.current = { rec, t, drop: false, int: setInterval(() => { const s = Math.floor((Date.now() - t) / 1000); set(s); if (s >= 180) rec.stop(); }, 250) }; rec.start(1000); set(0);
  }
  return { secs, start, stop: () => r.current?.rec.stop(), cancel: () => { if (r.current) { r.current.drop = true; r.current.rec.stop(); } } };
}

/* ---------- photos and files ---------- */
const FILES = 'image/jpeg,image/png,image/webp,application/pdf', MAX = 4 * 1024 * 1024, fsize = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
const openPic = (id: number) => openSheet(T('Photo', 'फ़ोटो'), <><img className="cbig" src={'/api/v1/files/' + id} alt={T('Photo from the chat', 'बातचीत की फ़ोटो')} /><div className="acts"><a className="btn pri big" href={`/api/v1/files/${id}?save=1`} download><Ic n="download" /><span>{T('Save photo', 'फ़ोटो सहेजें')}</span></a><Btn cls="big" act={closeSheet}>{T('Close', 'बंद करें')}</Btn></div></>);
const FileMsg = ({ id, f }: { id: number; f: NonNullable<Msg['file']> }) => f.pic ? <button type="button" className="cpic" onClick={() => openPic(id)} aria-label={T('Open photo', 'फ़ोटो खोलें')}><img src={`/api/v1/files/${id}?small=1`} alt="" loading="lazy" decoding="async" /></button>
  : <a className="cfl" href={'/api/v1/files/' + id} download={f.name}><Ic n="file" /><span><b>{f.name}</b><small>PDF, {fsize(f.size)}</small></span><Ic n="download" /></a>;
/** Nothing leaves at the moment of choosing: the person first sees what goes, and to whom. */
async function chooseFile(id: string, room: Room, first: string, sent: () => void) {
  const f = (await pickFiles(false, FILES))[0]; if (!f) return; const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name); let b: Blob = f;
  if (!pdf) try { b = await shrink(f, 1600); } catch { say(T('Please choose a photo (JPG, PNG, WebP) or a PDF', 'कृपया फ़ोटो (JPG, PNG, WebP) या PDF चुनें'), true); return; }
  if (b.size > MAX) { say(T('This file is too big. Please choose one below 4 MB.', 'फ़ाइल बहुत बड़ी है। 4 MB से छोटी चुनें।'), true); return; }
  openSheet(pdf ? T('Send this file?', 'यह फ़ाइल भेजें?') : T('Send this photo?', 'यह फ़ोटो भेजें?'), <SendFile {...{ id, room, first, sent, b, pdf }} name={f.name} />);
}
function SendFile({ id, room, first, sent, b, pdf, name }: { id: string; room: Room; first: string; sent: () => void; b: Blob; pdf: boolean; name: string }) {
  const [src, set] = useState(''); useEffect(() => { if (pdf) return; const u = URL.createObjectURL(b); set(u); return () => URL.revokeObjectURL(u); }, [b, pdf]);
  return <>{pdf ? <p className="cfl"><Ic n="file" /><span><b>{name}</b><small>PDF, {fsize(b.size)}</small></span></p> : src && <img className="cbig" src={src} alt={T('The photo you chose', 'आपकी चुनी हुई फ़ोटो')} />}<p className="mut">{T(`It goes to ${chatName({ first }, room)}.`, `यह ${chatName({ first }, room, true)} को जाएगी।`)}</p>
    <div className="acts"><Btn cls="pri big" icon="send" act={async () => { await api('POST', `chats/${id}/files?room=${room}&name=${encodeURIComponent(name.slice(0, 150))}`, b); closeSheet(); sent(); await refresh(); }}>{T('Send', 'भेजें')}</Btn><Btn cls="big" act={closeSheet}>{T('Not now', 'अभी नहीं')}</Btn></div></>;
}

/* ---------- the conversation ---------- */
/** Who reads this chat, in one or two plain sentences. Shown the first time only. */
function whoReads(t: Thread, room: Room) {
  const f = t.first, self = S.me!.me.self, k = S.me!.profile.first, fam = chatName({ first: f }, 'family');
  if (t.nobody) return room === 'family' ? T(`${fam} has no login yet. They read this when they join.`, `${fam} अभी जुड़ा नहीं है। जुड़ने पर पढ़ेगा।`) : T(`${f} has no login at the moment.`, `${f} का लॉगिन अभी नहीं है।`);
  const who = self ? T(`you and ${room === 'person' ? f : fam}`, `आप और ${room === 'person' ? f : fam}`) : room === 'person' ? T(`${f} and your family`, `${f} और आपका परिवार`) : T('both families', 'दोनों परिवार');
  const not = [!self && room === 'person' && !t.solo && chatName({ first: f }, 'family', true), !self && S.me!.profile.joined && k, room === 'family' && t.joined && f].filter(Boolean) as string[]; // the family first: "Ananya and Aarav's family" would sound like one family
  return T(`Only ${who} read this chat.`, `यह बातचीत सिर्फ़ ${who} पढ़ते हैं।`) + (not.length ? ' ' + T(`${not.join(' and ')} ${not.length > 1 ? 'do' : 'does'} not see it.`, `${not.join(' और ')} को नहीं दिखती।`) : '');
}
/** What a bubble can ask for. One object for the whole conversation, so that bubbles need not be drawn again. */
interface Acts { bar: (id: number, up: boolean) => void; set: (m: Msg, e: string) => void; more: (m: Msg) => void; who: (m: Msg) => void }
const myRe = (m: Msg) => m.re.find(x => x.by === S.me!.me.i)?.e || '';
/** The quick answers over a message, and + for every other emoji. */
function Quick6({ m, up, acts, can }: { m: Msg; up: boolean; acts: Acts; can: boolean }) {
  const copy = async () => { acts.bar(0, up); try { await navigator.clipboard.writeText(m.text); say(T('Copied', 'कॉपी हो गया')); } catch { say(T('This browser cannot copy here', 'यह ब्राउज़र कॉपी नहीं कर सकता'), true); } };
  const mine = myRe(m), l = !mine || FAST.includes(mine) ? FAST : [mine, ...FAST.slice(0, 5)], box = useRef<HTMLDivElement>(null);
  useEffect(() => { const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.parentElement?.contains(e.target as Node)) acts.bar(0, up); }; addEventListener('keydown', off); addEventListener('pointerdown', off); return () => { removeEventListener('keydown', off); removeEventListener('pointerdown', off); }; }, [acts, up]);
  return <div ref={box} className={'rxb' + (up ? ' up' : '')} role="group" aria-label={T('Message options', 'संदेश के विकल्प')}>{can && <div>{l.map(e => <button key={e} type="button" className={e === mine ? 'on' : ''} aria-pressed={e === mine} aria-label={e === mine ? T(`Take back ${e}`, `${e} हटाएँ`) : T(`React with ${e}`, `${e} से रिएक्ट करें`)} onClick={() => acts.set(m, e === mine ? '' : e)}>{e}</button>)}<button type="button" className="pl" aria-label={T('More emoji', 'और इमोजी')} onClick={() => acts.more(m)}><Ic n="plus" /></button></div>}{m.kind === 'text' && <button type="button" className="cp" onClick={copy}>{T('Copy message', 'संदेश कॉपी करें')}</button>}</div>;
}
/** Press and hold: the time beside the bubble and the quick answers. A finger that moves is scrolling, and the tap that ends the hold opens nothing. */
function useHold(f: (el: HTMLElement) => void) {
  const t = useRef(0), at = useRef([0, 0]), held = useRef(false), off = () => { clearTimeout(t.current); t.current = 0; }; useEffect(() => () => clearTimeout(t.current), []);
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { off(); held.current = false; if (e.button) return; const el = e.currentTarget; at.current = [e.clientX, e.clientY]; t.current = window.setTimeout(() => { t.current = 0; held.current = true; f(el); }, 420); },
    onPointerMove: (e: React.PointerEvent) => { if (t.current && Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 9) off(); },
    onPointerUp: off, onPointerCancel: off, onPointerLeave: off,
    onClickCapture: (e: React.MouseEvent) => { if (held.current) { held.current = false; e.preventDefault(); e.stopPropagation(); } },
    onContextMenu: (e: React.MouseEvent) => { if (held.current || t.current) e.preventDefault(); },
  };
}
/** Text that breaks into lines leaves an empty strip on the right, because a box keeps the full width it was given. This makes every text as wide as its longest line. The lines and the height stay the same. */
function fit(box: HTMLElement) {
  const l = [...box.querySelectorAll<HTMLElement>('.mw p.pre')]; for (const p of l) p.style.width = '';
  const w = l.map(p => { const r = document.createRange(); r.selectNodeContents(p); const c = [...r.getClientRects()]; return c.length < 2 ? 0 : Math.ceil(Math.max(...c.map(x => x.right)) - Math.min(...c.map(x => x.left))) + 1; });
  l.forEach((p, i) => { if (w[i]) p.style.width = w[i] + 'px'; });
}
const Bubble = memo(function Bubble({ m, w, name, cont, last, acts, can, bar }: { m: Msg; w: Who; name: boolean; cont: boolean; last: boolean; acts: Acts; can: boolean; bar: '' | 'up' | 'down' }) {
  const kinds = [...new Set(m.re.map(x => x.e))], open = (el: HTMLElement) => acts.bar(m.id, el.getBoundingClientRect().top - el.closest('.msgs')!.getBoundingClientRect().top > 70), hold = useHold(open);
  return <div className={`m ${m.re.length ? 'hasre' : ''} ${m.mine ? 'our' : 'their'} ${cont ? 'cont' : ''} ${last ? 'last' : ''} ${bar ? 'held' : ''}`}>{last ? <WFace w={w} s={34} /> : <span className="mfs" />}<div className={'bb' + (m.file ? m.file.pic ? ' pic' : ' pdf' : m.kind === 'text' && onlyEmoji(m.text) ? ' bare' : '') + (name ? ' named' : '')} {...hold}>
    {name && <b className="mn">{w.n} <i>{relWord(w.r, w.e)}</i></b>}{m.kind === 'voice' ? <Voice m={m} /> : m.file ? <FileMsg id={m.id} f={m.file} /> : <p className={'pre' + (onlyEmoji(m.text) ? ' bigem' : '')}>{m.text}</p>}
    {kinds.length > 0 && <button type="button" className={'rch' + (myRe(m) ? ' me' : '')} aria-label={T(`Reactions: ${kinds.join(' ')}. See who`, `रिएक्शन: ${kinds.join(' ')}। किसने किया, देखें`)} onClick={() => acts.who(m)}>{kinds.slice(0, 4).join('')}{m.re.length > 1 && <small>{m.re.length}</small>}</button>}<time className="mt">{clock(m.t)}</time></div>
    <span className="rbt">{can && <button type="button" aria-label={T('React', 'रिएक्ट करें')} title={T('React', 'रिएक्ट करें')} aria-expanded={!!bar} onClick={e => { if (bar) acts.bar(0, true); else open(e.currentTarget); }}><Ic n="smile" /></button>}{bar && (can || m.kind === 'text') && <Quick6 m={m} up={bar === 'up'} acts={acts} can={can} />}</span></div>;
}, (a, b) => a.cont === b.cont && a.last === b.last && a.w === b.w && a.bar === b.bar && a.can === b.can && a.name === b.name && JSON.stringify(a.m) === JSON.stringify(b.m));

/** What the name and the tabs were a moment ago, so that they stay in place while the other tab loads. */
const heads = new Map<string, Thread>();
function ThreadBox({ id, want }: { id: string; want: Room | '' }) {
  const r = useApi<Thread>(`chats/${id}?room=${want}`), t = r.data || heads.get(id), room = r.data?.room || want || t?.room, [moved, sm] = useState(false); useEffect(() => { if (r.data) heads.set(id, r.data); }, [id, r.data]);
  const next = r.data?.rooms.find(x => x.k !== room)?.k; useEffect(() => { if (next) warm(`chats/${id}?room=${next}`); }, [id, next]); // the other tab opens without waiting
  /* Opening a chat reads it at once. The number stays on its tab for a few seconds, so that it is clear who wrote: the person or the family. */
  const [news, sn] = useState<{ r: Room; n: number } | null>(null), n = Math.max(peekData<ChatRow[]>('chats')?.find(x => x.id === id && x.room === room)?.unread || 0, r.data?.rooms.find(x => x.k === room)?.unread || 0);
  useEffect(() => { if (room && n) sn({ r: room, n }); }, [room, !!r.data]); // eslint-disable-line
  useEffect(() => { if (!news) return; const x = setTimeout(() => sn(null), 6000); return () => clearTimeout(x); }, [news]);
  /* The tab and the colour answer the finger at once. The messages of the other chat are drawn two frames later, when the slide is already running, so a slow phone does not hold it up. */
  const [tap, st] = useState<Room | ''>(''), show = tap || room, turn = (x: Room) => { sm(true); st(x); requestAnimationFrame(() => requestAnimationFrame(() => go(`/chat/${id}/${x}`, true))); };
  useEffect(() => { if (!tap) return; if (want === tap) { st(''); return; } const x = setTimeout(() => st(''), 1500); return () => clearTimeout(x); }, [tap, want]);
  if (!t || !room || r.err && !r.data) return <Ready of={r}>{() => null}</Ready>;
  return <section className={'thr ' + show} aria-label={T(`Chat with ${chatName(t, room)}`, `${chatName(t, room, true)} से बातचीत`)}><ThreadHead id={id} t={t} room={show!} news={news && news.r === show ? news.n : 0} go2={turn} /><div className={'pane' + (moved ? ' mv' : '') + (tap && tap !== room ? ' off' : '')}><Ready of={r}>{x => <Conversation key={x.room} id={id} asked={want} t={x} />}</Ready></div></section>;
}
/** One row: the name, and on the right two folder tabs of the same width with the number of new messages in each. The open tab slides, and it is one piece with the box below it. */
function ThreadHead({ id, t, room, news, go2 }: { id: string; t: Thread; room: Room; news: number; go2: (r: Room) => void }) {
  const none = (r: Room) => say(r === 'family' ? T(`${t.first} uses this profile alone.`, `${t.first} यह प्रोफ़ाइल अकेले चलाते हैं।`) : T(`${t.first} has no login yet. Please write to the family.`, `${t.first} का लॉगिन अभी नहीं है। कृपया परिवार को लिखें।`));
  return <div className="thh"><header className="th">{S.narrow && <Ib icon="back" label={T('Back', 'वापस')} act={() => go('/chats')} />}<A className="thn" to={'/profile/' + id}><ThreadPic id={id} room="person" s={46} /><span><b>{t.name}</b><small>{T('See profile', 'प्रोफ़ाइल देखें')}</small></span></A>
    <div className="rtabs" role="group" aria-label={T('Whom do you write to?', 'किसे लिखना है?')}><i className={'rsl a ' + room} aria-hidden="true" /><i className={'rsl b ' + room} aria-hidden="true" />{(['person', 'family'] as const).map(r => { const x = t.rooms.find(q => q.k === r); return <button key={r} type="button" className={`rtab ${r} ${r === room ? 'on' : ''} ${x ? '' : 'none'}`} aria-pressed={r === room} title={chatName(t, r)} onClick={() => { if (!x) none(r); else if (r !== room) go2(r); }}><TabIn r={r} n={r === room ? news : x?.unread || 0} lock={!x} /></button>; })}</div>
    <Ib icon="dots" label={T('More', 'और')} act={async () => { const c = (await api<{ card: Card }>('GET', 'profiles/' + id)).card; openSheet(t.name, <MoreSheet c={c} inChat />); }} /></header></div>;
}
function Conversation({ id, asked, t }: { id: string; asked: Room | ''; t: Thread }) {
  const room = t.room, [old, so] = useState<{ msgs: Msg[]; who: Record<number, Who>; more: boolean } | null>(null), [ty, sty] = useState<Who[]>([]), box = useRef<HTMLDivElement>(null), end = useRef(true), grow = useRef(0);
  useEffect(() => { if (asked !== room) go(`/chat/${id}/${room}`, true); }, [asked, room, id]);
  useEffect(() => chatOpen({ chat: t.chat, room, typing: w => sty(o => o.length === w.length && o.every((x, i) => x.i === w[i].i) ? o : w) }), [t.chat, room]);
  const last = t.msgs.at(-1)?.id || 0; useEffect(() => { const f = () => { if (!document.hidden && t.rooms.find(x => x.k === room)?.unread) void api('POST', `chats/${id}/read`, { room }).then(refresh).catch(() => { }); }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [last, room, id]); // eslint-disable-line
  useLayoutEffect(() => { const b = box.current!; if (grow.current) { b.scrollTop += b.scrollHeight - grow.current; grow.current = 0; } else if (end.current) b.scrollTop = 1e7; });
  const first = t.msgs[0]?.id || 0, before = (old?.msgs || []).filter(m => m.id < first), msgs = [...before, ...t.msgs], who: Record<number, Thread['who'][number]> = { ...old?.who, ...t.who }, more = old ? old.more : t.more;
  const older = async () => { const o = await api<Thread>('GET', `chats/${id}?room=${room}&before=${msgs[0].id}`); grow.current = box.current!.scrollHeight; so({ msgs: [...o.msgs, ...before], who: { ...old?.who, ...o.who }, more: o.more }); };
  const lastId = msgs.at(-1)?.id, firstId = msgs[0]?.id; useLayoutEffect(() => { fit(box.current!); }, [firstId, lastId, msgs.length]);
  useEffect(() => { const b = box.current!; let w = b.clientWidth; const o = new ResizeObserver(() => { if (b.clientWidth !== w) { w = b.clientWidth; fit(b); } }); o.observe(b); void document.fonts?.ready.then(() => { if (b.isConnected) fit(b); }); return () => o.disconnect(); }, []);
  const groups = msgs.map((m, i) => { const p = msgs[i - 1], sep = !p || dayOf(p.t) !== dayOf(m.t); return { m, sep, cont: !sep && p.by === m.by && m.t - p.t < 3e5 }; }), info = t.rooms.find(x => x.k === room), alt = t.rooms.find(x => x.k !== room && !x.closed);
  const [bar, sbar] = useState<{ id: number; up: boolean }>({ id: 0, up: true }), [pick, spick] = useState<Msg | null>(null), can = t.live && t.can && !info?.closed, acts = useRef<Acts>(null!), stable = useRef<Acts>({ bar: (i, u) => acts.current.bar(i, u), set: (m, e) => acts.current.set(m, e), more: m => acts.current.more(m), who: m => acts.current.who(m) });
  acts.current = {
    bar: (i, up) => { if (i) end.current = false; sbar({ id: i, up }); }, more: m => { sbar({ id: 0, up: true }); spick(m); },
    set: (m, e) => { const b = box.current; if (b) end.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; sbar({ id: 0, up: true }); void api('POST', `chats/${id}/react`, { room, msg: m.id, e }).then(async () => { if (m.id < first) so(o => o && { ...o, msgs: o.msgs.map(x => x.id === m.id ? { ...x, re: [...x.re.filter(q => q.by !== S.me!.me.i), ...(e ? [{ by: S.me!.me.i, e }] : [])] } : x), who: { ...o.who, [S.me!.me.i]: S.me!.me } }); await refresh(); }).catch(fail); },
    who: m => openSheet(T('Reactions', 'रिएक्शन'), <><ul className="rwho">{m.re.map(x => who[x.by] && <li key={x.by}><WFace w={who[x.by]} s={40} /><b>{x.by === S.me!.me.i ? T('You', 'आप') : who[x.by].n}</b><i>{x.e}</i></li>)}</ul>{can && myRe(m) && <div className="acts"><Btn cls="big" icon="x" act={() => { closeSheet(); acts.current.set(m, ''); }}>{T('Take mine back', 'मेरा हटाएँ')}</Btn></div>}</>)
  };
  return <>
    <div className="msgs" ref={box} tabIndex={0} role="log" aria-live="polite" aria-label={T('Messages', 'संदेश')} onScroll={e => { const b = e.currentTarget; end.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
      {more && <Btn cls="quiet" icon="undo" act={older}>{T('Show older messages', 'पुराने संदेश देखें')}</Btn>}{!more && !info?.closed && <Start id={id} t={t} room={room} empty={!msgs.length} />}
      {groups.map(({ m, sep, cont }, i) => { const w = who[m.by]; return w && <div key={m.id} className={`mw ${m.mine ? 'our' : 'their'} ${cont ? 'cont' : ''}`}>{sep && <p className="day"><span>{dayOf(m.t)}</span></p>}<Bubble m={m} w={w} name={!m.own && w.r !== 'self' && msgs[i - 1]?.by !== m.by} cont={cont} last={!groups[i + 1]?.cont} acts={stable.current} can={can} bar={bar.id !== m.id ? '' : bar.up ? 'up' : 'down'} /></div>; })}
      {ty.map(w => <div key={w.i} className={'ty ' + relCls(w)}><WFace w={w} s={28} /><b>{w.n}</b> {T('is typing', 'लिख रहे हैं')}<i /><i /><i /></div>)}</div>
    {info?.closed ? <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {room === 'family' ? T(`${t.first} now uses this profile alone.`, `${t.first} अब यह प्रोफ़ाइल अकेले चलाते हैं।`) : T(`${t.first} no longer has a login.`, `${t.first} का लॉगिन अब नहीं है।`)}</p>{alt && <LinkBtn to={`/chat/${id}/${alt.k}`} cls="pri" icon={alt.k === 'family' ? 'users' : 'chat'}>{T(`Write to ${chatName(t, alt.k)}`, `${chatName(t, alt.k, true)} को लिखें`)}</LinkBtn>}</div>
      : !t.live ? <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {T('You can write as soon as our team approves your profile.', 'हमारी टीम आपका प्रोफ़ाइल मंज़ूर करते ही आप लिख सकेंगे।')}</p></div>
      : t.can ? <Composer key={id + room} id={id} room={room} first={t.first} sent={() => { end.current = true; }} react={pick ? e => { acts.current.set(pick, e); spick(null); } : null} done={() => spick(null)} /> : <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {T('Free members can reply once the other side writes. Premium members can start the chat.', 'मुफ़्त सदस्य जवाब दे सकते हैं। पहले लिखने के लिए प्रीमियम चाहिए।')}</p><LinkBtn to="/plan" cls="pri" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn></div>}</>;
}
const ThreadPic = ({ id, room, s }: { id: string; room: Room; s: number }) => { const l = useApi<ChatRow[]>('chats').data?.find(x => x.id === id), p = useApi<{ card: Card | null }>(l || room === 'family' ? null : 'profiles/' + id).data; return <ChatPic room={room} src={l ? l.pic : p?.card?.pic || null} s={s} />; };
/** Who reads this chat is said once, the first time a login opens it on this device, and as long as nobody on the other side can read it. */
function firstTime(id: string, room: Room) { const k = `met:${S.me!.me.i}:${id}:${room}`; try { if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); } catch { /* private window */ } return true; }
function Start({ id, t, room, empty }: { id: string; t: Thread; room: Room; empty: boolean }) {
  const [first, set] = useState(false), done = useRef(false); useEffect(() => { if (!done.current) { done.current = true; if (firstTime(id, room)) set(true); } }, [id, room]);
  const tell = first || t.nobody; if (!tell && !empty) return null;
  return <div className="cin">{empty && <><ThreadPic id={id} room={room} s={84} /><b>{chatName(t, room)}</b></>}{room === 'family' && t.people.length > 0 && <ul>{t.people.map(w => <li key={w.i}><WFace w={w} s={28} /><span>{w.n} <small>{relWord(w.r, w.e)}</small></span></li>)}</ul>}{tell && <p>{whoReads(t, room)}{!empty && ' ' + T('Press and hold a message to see its time.', 'समय देखने के लिए संदेश को दबाकर रखें।')}</p>}{empty && <p>{T('No messages here yet. Say namaste.', 'यहाँ अभी कोई संदेश नहीं। नमस्ते कहें।')}</p>}</div>;
}
const drafts = new Map<string, string>();
function Composer({ id, room, first, sent, react, done }: { id: string; room: Room; first: string; sent: () => void; react: ((e: string) => void) | null; done: () => void }) {
  const k = `${S.me!.me.i}:${id}:${room}`, [v, sv] = useState(() => drafts.get(k) || ''), last = useRef(0), inp = useRef<HTMLTextAreaElement>(null), set = (x: string) => { drafts.set(k, x); sv(x); }, [emo, semo] = useState(false), caret = useRef<number | null>(null);
  useLayoutEffect(() => { const fit = () => { const i = inp.current; if (i) { i.style.height = 'auto'; i.style.height = Math.min(150, i.scrollHeight + 2) + 'px'; } }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [v]);
  const rec = useRecorder(async (b, secs) => { await api('POST', `chats/${id}/voice?room=${room}&secs=${secs}`, b); sent(); await refresh(); });
  const { run, busy } = useAct(async () => { const x = v.trim(); if (!x) { inp.current?.focus(); return; } set(''); semo(false); try { await api('POST', `chats/${id}/messages`, { room, text: x }); } catch (e) { set(x); throw e; } last.current = 0; sent(); await refresh(); inp.current?.focus(); });
  const type = (x: string) => { set(x); if (x && Date.now() - last.current > 3000) { last.current = Date.now(); void api('POST', `chats/${id}/typing`, { room }).catch(() => { }); } };
  const put = (e: string) => { const i = inp.current, a = i?.selectionStart ?? v.length, b = i?.selectionEnd ?? a; if (v.length + e.length > 4000) return; caret.current = a + e.length; type(v.slice(0, a) + e + v.slice(b)); };
  useLayoutEffect(() => { const i = inp.current; if (caret.current === null || !i) return; i.setSelectionRange(caret.current, caret.current); caret.current = null; }, [v]);
  const to = chatName({ first }, room, true);
  return <div className="cmpz">{react ? <EmojiBox key="r" react pick={react} close={done} /> : emo && rec.secs < 0 && <EmojiBox key="t" pick={put} close={() => { semo(false); if (!matchMedia('(pointer:coarse)').matches) inp.current?.focus(); }} />}
    <form className="ci" onSubmit={e => { e.preventDefault(); void run(); }}>{rec.secs >= 0 ? <><span className="recl" role="status"><i />{T('Recording', 'रिकॉर्ड हो रहा है')} {mmss(rec.secs)}</span><button type="button" className="ib" onClick={rec.cancel} aria-label={T('Throw away', 'हटाएँ')}><Ic n="x" /></button><button type="button" className="ib rec" onClick={rec.stop} aria-label={T('Stop and send', 'रोकें और भेजें')}><Ic n="send" /><span>{T('Stop and send', 'रोककर भेजें')}</span></button></>
      : <><button type="button" className="ib att" onClick={() => void chooseFile(id, room, first, sent).catch(fail)} aria-label={T('Send a photo or PDF', 'फ़ोटो या PDF भेजें')} title={T('Send a photo or PDF', 'फ़ोटो या PDF भेजें')}><Ic n="clip" /></button><span className="wr"><button type="button" className={'emb' + (emo ? ' on' : '')} onClick={() => { done(); semo(!emo); }} aria-expanded={emo} aria-label={T('Emoji', 'इमोजी')} title={T('Emoji', 'इमोजी')}><Ic n="smile" /></button><textarea ref={inp} rows={1} value={v} maxLength={4000} enterKeyHint="send" placeholder={innerWidth < 1000 ? T('Message', 'संदेश') : T(`Write to ${to}`, `${to} को लिखें`)} aria-label={T(`Write to ${to}`, `${to} को लिखें`)} onChange={e => type(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void run(); } }} /></span>{on('voice') && !v && <button type="button" className="ib micb" onClick={() => void rec.start()} aria-label={T('Voice note', 'आवाज़ से')} title={T('Voice note', 'आवाज़ से')}><Ic n="mic" /><span>{T('Speak', 'बोलें')}</span></button>}<button type="submit" className="ib sendb" aria-label={T('Send', 'भेजें')} aria-busy={busy}><Ic n="send" /><span>{T('Send', 'भेजें')}</span></button></>}</form></div>;
}
