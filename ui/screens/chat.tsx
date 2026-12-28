/* Messages: the list of chats, the conversation, typing, seen, voice notes, photos, files and meeting cards.
   With every profile there are two separate chats, with the person and with the family. There is no group chat. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatRow, Meet, Msg, Thread } from '../../server/data/chat.ts';
import type { Who } from '../../server/data/people.ts';
import type { Room } from '../../lib/lists.ts';
import { api, refresh, useApi } from '../api.ts';
import { Ic } from '../icons.tsx';
import { clock, dayOf, T, W, when } from '../lang.ts';
import { chatOpen } from '../live.ts';
import { closeSheet, fail, go, openSheet, S, say } from '../store.ts';
import { A, Btn, byline, chatName, ChatPic, done, Empty, Head, Ib, LinkBtn, on, outside, pickFiles, Ready, relCls, relWord, shrink, speak, Tag, useAct, WFace } from '../parts.tsx';
import { MoreSheet, openMeet, whoMeets } from '../sheets.tsx';
import type { Card } from '../../server/data/view.ts';
import { ChatCards } from './home.tsx';

const ChatList = ({ cur }: { cur?: string }) => { const r = useApi<ChatRow[]>('chats'); return <nav className="clist" aria-label={T('Messages', 'संदेश')}><Ready of={r}>{l => l.length ? <ChatCards l={l} cur={cur} /> : <Empty t={T('No chats yet', 'अभी कोई बातचीत नहीं')} d={T('When an interest is accepted, you can write here to the person or to the family.', 'रिश्ता स्वीकार होने पर यहाँ उनसे या उनके परिवार से बात कर सकेंगे।')} />}</Ready></nav>; };
export function Chats() {
  const l = useApi<ChatRow[]>('chats').data;
  return S.narrow ? <><Head t={T('Messages', 'संदेश')} /><ChatList /></> : <div className="cw"><ChatList /><section className="thr none"><Empty t={T('Choose a conversation', 'बातचीत चुनें')} d={l?.length ? T('Write to the person, or to the family. Each chat is separate.', 'उनसे बात करें, या उनके परिवार से। दोनों बातचीत अलग हैं।') : T('Accept an interest to start.', 'रिश्ता स्वीकार करके शुरू करें।')} /></section></div>;
}
/** Old links used other names for the chats. */
const asRoom = (x: string): Room | '' => !x || x === 'person' || x === 'family' ? x as Room | '' : x === 'elders' || (x === 'all' && !S.me!.me.self) ? 'family' : 'person';
export const Chat = ({ id, room }: { id: string; room: string }) => { const want = asRoom(room), box = <ThreadBox key={id + want} id={id} want={want} />; return S.narrow ? box : <div className="cw"><ChatList cur={id + '/' + want} />{box}</div>; };

/* ---------- meeting card, also used on the Meetings page ---------- */
export function MeetState({ m }: { m: Meet }) {
  const say1 = (s: string, t: string) => async () => { await api('POST', `meets/${m.id}/${s}`); await done(t); };
  const off = !m.past && (m.st === 'ok' || (m.st === 'wait' && m.mine)) && <Btn cls="quiet" icon="x" act={say1('off', T('Meeting cancelled', 'मुलाक़ात रद्द की'))}>{T('Cancel', 'रद्द करें')}</Btn>;
  if (m.st === 'ok') return <><p className="st"><Ic n="check" /> <span>{T('Confirmed by', 'पक्का किया:')} {byline(m.ans)}</span></p>{off && <div className="acts">{off}</div>}</>;
  if (m.st === 'off') return <p className="st no"><Ic n="x" /> <span>{T('Cancelled by', 'रद्द किया:')} {byline(m.ans)}</span></p>;
  if (m.st === 'change') return <p className="st"><Ic n="clock" /> <span>{T(`Another time requested by ${byline(m.ans)}`, `दूसरा समय माँगा: ${byline(m.ans)}`)}</span></p>;
  if (m.past) return <p className="st">{T('This day has passed', 'यह दिन निकल गया')}</p>;
  return m.mine ? <><p className="st"><Ic n="clock" /> {T('Waiting for their answer', 'जवाब का इंतज़ार')}</p><div className="acts">{off}</div></> : <div className="acts"><Btn cls="pri" icon="check" act={say1('ok', T('Confirmed', 'पक्का किया'))}>{T('Confirm', 'पक्का करें')}</Btn><Btn act={say1('change', T('Asked for another time', 'दूसरा समय माँगा'))}>{T('Another time', 'दूसरा समय')}</Btn></div>;
}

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
/** A few words under the name: who sees this chat? */
function whoSees(t: Thread, room: Room) {
  const f = t.first, { me, profile: p } = S.me!; if (t.nobody) return T('Not joined yet', 'अभी जुड़े नहीं हैं');
  if (room === 'person') return me.self ? T('Only you two see this', 'सिर्फ़ आप दोनों को दिखता है') : T(`Only ${f} and your family`, `सिर्फ़ ${f} और आपका परिवार`);
  const not = [t.joined && f, !me.self && p.joined && p.first].filter(Boolean) as string[];
  return not.length ? T(`${not.join(' and ')} ${not.length > 1 ? 'do' : 'does'} not see this`, `${not.join(' और ')} को नहीं दिखता`) : T('Parents and family', 'माता-पिता और परिवार');
}
/** The same in one or two plain sentences, at the start of the chat. */
function whoReads(t: Thread, room: Room) {
  const f = t.first, self = S.me!.me.self, k = S.me!.profile.first, fam = chatName({ first: f }, 'family');
  if (t.nobody) return room === 'family' ? T(`${fam} has no login yet. They read this when they join.`, `${fam} अभी जुड़ा नहीं है। जुड़ने पर पढ़ेगा।`) : T(`${f} has no login at the moment.`, `${f} का लॉगिन अभी नहीं है।`);
  const who = self ? T(`you and ${room === 'person' ? f : fam}`, `आप और ${room === 'person' ? f : fam}`) : room === 'person' ? T(`${f} and your family`, `${f} और आपका परिवार`) : T('both families', 'दोनों परिवार');
  const not = [!self && room === 'person' && !t.solo && chatName({ first: f }, 'family', true), !self && S.me!.profile.joined && k, room === 'family' && t.joined && f].filter(Boolean) as string[]; // the family first: "Ananya and Aarav's family" would sound like one family
  return T(`Only ${who} read this chat.`, `यह बातचीत सिर्फ़ ${who} पढ़ते हैं।`) + (not.length ? ' ' + T(`${not.join(' and ')} ${not.length > 1 ? 'do' : 'does'} not see it.`, `${not.join(' और ')} को नहीं दिखती।`) : '');
}
const Bubble = memo(function Bubble({ m, w, cont, seen, first }: { m: Msg; w: Who; cont: boolean; seen: string[]; first: string }) {
  return <div className={`m ${m.mine ? 'our' : 'their'} ${relCls(w)} ${m.own ? 'own' : ''} ${cont ? 'cont' : ''}`}>{cont ? <span className="mfs" /> : <WFace w={w} s={38} />}<div className="bb">{!cont && <header><b>{m.own ? T('You', 'आप') : w.n}</b> <Tag w={w} t={m.own ? relWord(w.r) : undefined} /></header>}
    {m.kind === 'voice' ? <Voice m={m} /> : m.kind === 'meet' && m.meet ? <><div className="mc"><Ic n="cal" /><div><b>{W(m.meet.type)}</b><span>{when(m.meet.day, m.meet.time)}, {whoMeets(m.meet, first)}</span></div></div><MeetState m={m.meet} /></> : m.file ? <FileMsg id={m.id} f={m.file} /> : <p className="pre">{m.text}</p>}
    <footer><small>{clock(m.t)}</small>{m.own && <small className={'sn ' + (seen.length ? 'ok' : '')}><Ic n="check" s={15} /> {seen.length ? `${T('Seen by', 'देखा:')} ${seen.join(', ')}` : T('Sent', 'भेज दिया')}</small>}{!m.mine && m.kind === 'text' && on('voice') && <button type="button" className="lis" onClick={() => speak(m.text)}><Ic n="speaker" s={16} />{T('Listen', 'सुनें')}</button>}</footer></div></div>;
}, (a, b) => a.cont === b.cont && a.w === b.w && a.seen.join() === b.seen.join() && JSON.stringify(a.m) === JSON.stringify(b.m));

function ThreadBox({ id, want }: { id: string; want: Room | '' }) { const r = useApi<Thread>(`chats/${id}?room=${want}`); return <Ready of={r}>{t => <Conversation id={id} asked={want} t={t} />}</Ready>; }
function Conversation({ id, asked, t }: { id: string; asked: Room | ''; t: Thread }) {
  const room = t.room, [old, so] = useState<{ msgs: Msg[]; who: Record<number, Who>; more: boolean } | null>(null), [ty, sty] = useState<Who[]>([]), box = useRef<HTMLDivElement>(null), end = useRef(true), grow = useRef(0), me = S.me!.me;
  useEffect(() => { if (asked !== room) go(`/chat/${id}/${room}`, true); }, [asked, room, id]);
  useEffect(() => chatOpen({ chat: t.chat, room, typing: w => sty(o => o.length === w.length && o.every((x, i) => x.i === w[i].i) ? o : w) }), [t.chat, room]);
  const last = t.msgs.at(-1)?.id || 0; useEffect(() => { const f = () => { if (!document.hidden && t.rooms.find(x => x.k === room)?.unread) void api('POST', `chats/${id}/read`, { room }).then(refresh).catch(() => { }); }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [last, room, id]); // eslint-disable-line
  useLayoutEffect(() => { const b = box.current!; if (grow.current) { b.scrollTop += b.scrollHeight - grow.current; grow.current = 0; } else if (end.current) b.scrollTop = 1e7; });
  const first = t.msgs[0]?.id || 0, before = (old?.msgs || []).filter(m => m.id < first), msgs = [...before, ...t.msgs], who: Record<number, Thread['who'][number]> = { ...old?.who, ...t.who }, more = old ? old.more : t.more;
  const older = async () => { const o = await api<Thread>('GET', `chats/${id}?room=${room}&before=${msgs[0].id}`); grow.current = box.current!.scrollHeight; so({ msgs: [...o.msgs, ...before], who: { ...old?.who, ...o.who }, more: o.more }); };
  const lastSeen = Object.fromEntries(t.seen.map(s => [s.n, s.last])); let lastDay = '', prev: Msg | null = null; const info = t.rooms.find(x => x.k === room), alt = t.rooms.find(x => x.k !== room && !x.closed), name = chatName(t, room);
  return <section className="thr" aria-label={T(`Chat with ${name}`, `${chatName(t, room, true)} से बातचीत`)}><header className={'th ' + room}>{S.narrow && <Ib icon="back" label={T('Back', 'वापस')} act={() => go('/chats')} />}<A className="thn" to={'/profile/' + id}><ThreadPic id={id} room={room} s={46} /><span><b>{name}</b><small>{whoSees(t, room)}</small></span></A>
    {on('meet') && t.can && t.live && !info?.closed && <Ib icon="cal" label={T('Plan a meeting', 'समय तय करें')} act={() => openMeet(id, t.first, room)} />}<Ib icon="dots" label={T('More', 'और')} act={async () => { const c = (await api<{ card: Card }>('GET', 'profiles/' + id)).card; openSheet(name, <MoreSheet c={c} now={room} />); }} /></header>
    <div className="msgs" ref={box} tabIndex={0} role="log" aria-live="polite" aria-label={T('Messages', 'संदेश')} onScroll={e => { const b = e.currentTarget; end.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
      {more && <Btn cls="quiet" icon="undo" act={older}>{T('Show older messages', 'पुराने संदेश देखें')}</Btn>}{!more && !info?.closed && <Start id={id} t={t} room={room} empty={!msgs.length} />}
      {msgs.map(m => { const w = who[m.by], d = dayOf(m.t), sep = d !== lastDay, cont = !sep && !!prev && prev.by === m.by && m.t - prev.t < 3e5; lastDay = d; prev = m; return w && <div key={m.id} className="mw">{sep && <p className="day"><span>{d}</span></p>}<Bubble m={m} w={w} cont={cont} first={t.first} seen={m.own ? Object.keys(lastSeen).filter(n => n && lastSeen[n] >= m.id) : []} /></div>; })}
      {ty.map(w => <div key={w.i} className={'ty ' + relCls(w)}><WFace w={w} s={28} /><b>{byline(w)}</b> {T('is typing', 'लिख रहे हैं')}<i /><i /><i /></div>)}</div>
    {info?.closed ? <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {room === 'family' ? T(`${t.first} now uses this profile alone.`, `${t.first} अब यह प्रोफ़ाइल अकेले चलाते हैं।`) : T(`${t.first} no longer has a login.`, `${t.first} का लॉगिन अब नहीं है।`)}</p>{alt && <LinkBtn to={`/chat/${id}/${alt.k}`} cls="pri" icon={alt.k === 'family' ? 'users' : 'chat'}>{T(`Write to ${chatName(t, alt.k)}`, `${chatName(t, alt.k, true)} को लिखें`)}</LinkBtn>}</div>
      : !t.live ? <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {T('You can write as soon as our team approves your profile.', 'हमारी टीम आपका प्रोफ़ाइल मंज़ूर करते ही आप लिख सकेंगे।')}</p></div>
      : t.can ? <Composer key={id + room} id={id} room={room} first={t.first} sent={() => { end.current = true; }} me={me} /> : <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {T('Free members can reply once the other side writes. Premium members can start the chat.', 'मुफ़्त सदस्य जवाब दे सकते हैं। पहले लिखने के लिए प्रीमियम चाहिए।')}</p><LinkBtn to="/plan" cls="pri" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn></div>}</section>;
}
const ThreadPic = ({ id, room, s }: { id: string; room: Room; s: number }) => { const l = useApi<ChatRow[]>('chats').data?.find(x => x.id === id), p = useApi<{ card: Card | null }>(l || room === 'family' ? null : 'profiles/' + id).data; return <ChatPic room={room} src={l ? l.pic : p?.card?.pic || null} s={s} />; };
/** The start of every chat says in plain words who reads it, and with a family also who they are: name and relation. */
const Start = ({ id, t, room, empty }: { id: string; t: Thread; room: Room; empty: boolean }) => <div className="cin">{empty && <><ThreadPic id={id} room={room} s={84} /><b>{chatName(t, room)}</b></>}{room === 'family' && t.people.length > 0 && <ul>{t.people.map(w => <li key={w.i}><WFace w={w} s={28} /><span>{w.n} <small>{relWord(w.r)}</small></span></li>)}</ul>}<p>{whoReads(t, room)}</p>{empty && <p>{T('No messages here yet. Say namaste.', 'यहाँ अभी कोई संदेश नहीं। नमस्ते कहें।')}</p>}</div>;
const drafts = new Map<string, string>();
function Composer({ id, room, first, sent, me }: { id: string; room: Room; first: string; sent: () => void; me: Who }) {
  const k = `${S.me!.me.i}:${id}:${room}`, [v, sv] = useState(() => drafts.get(k) || ''), last = useRef(0), inp = useRef<HTMLTextAreaElement>(null), set = (x: string) => { drafts.set(k, x); sv(x); };
  const quick = me.r === 'self' && room === 'family' ? [T('Namaste ji', 'नमस्ते जी'), T('When can our families talk?', 'हमारे परिवार कब बात कर सकते हैं?')] : me.r === 'self' ? [T('Hi, how was your week?', 'नमस्ते, हफ़्ता कैसा रहा?'), T('Shall we talk this weekend?', 'इस वीकेंड बात करें?')] : [T('Namaste ji', 'नमस्ते जी'), T('We will discuss at home and tell you.', 'घर में बात करके बताएँगे।'), T('Please send the birth details.', 'कृपया जन्म की जानकारी भेजें।')];
  useLayoutEffect(() => { const fit = () => { const i = inp.current; if (i) { i.style.height = 'auto'; i.style.height = Math.min(150, i.scrollHeight + 2) + 'px'; } }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [v]);
  const rec = useRecorder(async (b, secs) => { await api('POST', `chats/${id}/voice?room=${room}&secs=${secs}`, b); sent(); await refresh(); });
  const { run, busy } = useAct(async () => { const x = v.trim(); if (!x) { inp.current?.focus(); return; } set(''); try { await api('POST', `chats/${id}/messages`, { room, text: x }); } catch (e) { set(x); throw e; } last.current = 0; sent(); await refresh(); inp.current?.focus(); });
  const type = (x: string) => { set(x); if (x && Date.now() - last.current > 3000) { last.current = Date.now(); void api('POST', `chats/${id}/typing`, { room }).catch(() => { }); } };
  const to = chatName({ first }, room, true);
  return <div className={'cmpz ' + relCls(me)}>{!v && rec.secs < 0 && <div className="qk">{quick.map(q => <button type="button" key={q} className="chip" onClick={() => { set(q); inp.current?.focus(); }}>{q}</button>)}</div>}
    <p className="as"><span>{T('They will see this from', 'उन्हें यह नाम दिखेगा:')} <b>{me.n}, {outside(me)}</b></span></p>
    <form className="ci" onSubmit={e => { e.preventDefault(); void run(); }}>{rec.secs >= 0 ? <><span className="recl" role="status"><i />{T('Recording', 'रिकॉर्ड हो रहा है')} {mmss(rec.secs)}</span><button type="button" className="ib" onClick={rec.cancel} aria-label={T('Throw away', 'हटाएँ')}><Ic n="x" /></button><button type="button" className="ib rec" onClick={rec.stop} aria-label={T('Stop and send', 'रोकें और भेजें')}><Ic n="send" /><span>{T('Stop and send', 'रोककर भेजें')}</span></button></>
      : <><button type="button" className="ib att" onClick={() => void chooseFile(id, room, first, sent).catch(fail)} aria-label={T('Send a photo or PDF', 'फ़ोटो या PDF भेजें')} title={T('Send a photo or PDF', 'फ़ोटो या PDF भेजें')}><Ic n="clip" /></button><textarea ref={inp} rows={1} value={v} maxLength={4000} enterKeyHint="send" placeholder={innerWidth < 1000 ? T('Message', 'संदेश') : T(`Write to ${to}`, `${to} को लिखें`)} aria-label={T(`Write to ${to}`, `${to} को लिखें`)} onChange={e => type(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void run(); } }} />{on('voice') && !v && <button type="button" className="ib" onClick={() => void rec.start()} aria-label={T('Voice note', 'आवाज़ से')} title={T('Voice note', 'आवाज़ से')}><Ic n="mic" /><span>{T('Speak', 'बोलें')}</span></button>}<button type="submit" className="ib sendb" aria-label={T('Send', 'भेजें')} aria-busy={busy}><Ic n="send" /><span>{T('Send', 'भेजें')}</span></button></>}</form></div>;
}
