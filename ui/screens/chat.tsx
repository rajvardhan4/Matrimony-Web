/* Messages: the list of chats, the rooms, the conversation, typing, seen, voice notes and meeting cards. */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatRow, Meet, Msg, Thread } from '../../server/data/chat.ts';
import type { Who } from '../../server/data/people.ts';
import type { Room } from '../../lib/lists.ts';
import { api, refresh, useApi } from '../api.ts';
import { Ic } from '../icons.tsx';
import { clock, dayOf, T, W, when } from '../lang.ts';
import { chatOpen } from '../live.ts';
import { fail, go, openSheet, S, say } from '../store.ts';
import { A, Btn, byline, done, Empty, Face, Head, Ib, LinkBtn, on, outside, Ready, relCls, relWord, speak, Tag, useAct, WFace } from '../parts.tsx';
import { MoreSheet, openMeet, ROOMN } from '../sheets.tsx';
import type { Card } from '../../server/data/view.ts';
import { ChatLine } from './home.tsx';

const ChatList = ({ cur }: { cur?: string }) => { const r = useApi<ChatRow[]>('chats'); return <nav className="clist" aria-label={T('Messages', 'संदेश')}><Ready of={r}>{l => l.length ? <>{l.map(c => <ChatLine key={c.id} c={c} cur={cur === c.id} />)}</> : <Empty t={T('No chats yet', 'अभी कोई बातचीत नहीं')} d={T('When an interest is accepted, the chat opens here.', 'रिश्ता स्वीकार होने पर बातचीत यहाँ खुलेगी।')} />}</Ready></nav>; };
export function Chats() {
  const l = useApi<ChatRow[]>('chats').data;
  return S.narrow ? <><Head t={T('Messages', 'संदेश')} /><ChatList /></> : <div className="cw"><ChatList /><section className="thr none"><Empty t={T('Choose a conversation', 'बातचीत चुनें')} d={l?.length ? S.me!.profile.solo ? T('Every message shows who wrote it.', 'हर संदेश पर लिखने वाले का नाम दिखता है।') : T('Every message shows which family member wrote it.', 'हर संदेश पर लिखने वाले का नाम दिखता है।') : T('Accept an interest to start.', 'रिश्ता स्वीकार करके शुरू करें।')} /></section></div>;
}
export const Chat = ({ id, room }: { id: string; room: string }) => S.narrow ? <ThreadBox key={id} id={id} want={room} /> : <div className="cw"><ChatList cur={id} /><ThreadBox key={id} id={id} want={room} /></div>;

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
export const whoMeets = (m: Meet) => ROOMN(m.who, S.me!.profile.solo, false);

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

/* ---------- the conversation ---------- */
const sub = (r: Room, t: Thread) => { const me = S.me!.profile.solo; return r === 'us' ? T('Private, only you two read it', 'निजी, सिर्फ़ आप दोनों') : r === 'elders' ? T('Only the parents read it', 'सिर्फ़ माता-पिता पढ़ेंगे') : t.solo ? T(`${t.first} and your family read it`, `${t.first} और आपका परिवार पढ़ेंगे`) : me ? T(`${t.first} and family read it`, `${t.first} और परिवार पढ़ेंगे`) : T(`${t.first} and both families read it`, `${t.first} और दोनों परिवार पढ़ेंगे`); };
const ROOM = (r: Room): string => ({ all: T('Person', 'व्यक्ति'), us: T('Just us two', 'सिर्फ़ हम दोनों'), elders: T('Parents', 'माता-पिता') })[r];
const Bubble = memo(function Bubble({ m, w, cont, seen }: { m: Msg; w: Who; cont: boolean; seen: string[] }) {
  return <div className={`m ${m.mine ? 'our' : 'their'} ${relCls(w)} ${m.own ? 'own' : ''} ${cont ? 'cont' : ''}`}>{cont ? <span className="mfs" /> : <WFace w={w} s={38} />}<div className="bb">{!cont && <header><b>{m.own ? T('You', 'आप') : w.n}</b> <Tag w={w} t={m.own ? relWord(w.r) : undefined} /></header>}
    {m.kind === 'voice' ? <Voice m={m} /> : m.kind === 'meet' && m.meet ? <><div className="mc"><Ic n="cal" /><div><b>{W(m.meet.type)}</b><span>{when(m.meet.day, m.meet.time)}, {whoMeets(m.meet)}</span></div></div><MeetState m={m.meet} /></> : <p className="pre">{m.text}</p>}
    <footer><small>{clock(m.t)}</small>{m.own && <small className={'sn ' + (seen.length ? 'ok' : '')}><Ic n="check" s={15} /> {seen.length ? `${T('Seen by', 'देखा:')} ${seen.join(', ')}` : T('Sent', 'भेज दिया')}</small>}{!m.mine && m.kind === 'text' && on('voice') && <button type="button" className="lis" onClick={() => speak(m.text)}><Ic n="speaker" s={16} />{T('Listen', 'सुनें')}</button>}</footer></div></div>;
}, (a, b) => a.cont === b.cont && a.w === b.w && a.seen.join() === b.seen.join() && JSON.stringify(a.m) === JSON.stringify(b.m));

function ThreadBox({ id, want }: { id: string; want: string }) {
  const room = (['all', 'us', 'elders'].includes(want) ? want : 'all') as Room, r = useApi<Thread>(`chats/${id}?room=${room}`);
  return <Ready of={r}>{t => <Conversation key={room} id={id} room={room} t={t} />}</Ready>;
}
function Conversation({ id, room: asked, t }: { id: string; room: Room; t: Thread }) {
  const room = t.room, [old, so] = useState<{ msgs: Msg[]; who: Record<number, Who>; more: boolean } | null>(null), [ty, sty] = useState<Who[]>([]), box = useRef<HTMLDivElement>(null), end = useRef(true), grow = useRef(0), me = S.me!.me;
  useEffect(() => { if (asked !== room) go(`/chat/${id}/${room}`, true); }, [asked, room, id]);
  useEffect(() => chatOpen({ chat: t.chat, room, two: t.both, typing: w => sty(o => o.length === w.length && o.every((x, i) => x.i === w[i].i) ? o : w) }), [t.chat, room, t.both]);
  const last = t.msgs.at(-1)?.id || 0; useEffect(() => { const f = () => { if (!document.hidden && t.rooms.find(x => x.k === room)?.unread) void api('POST', `chats/${id}/read`, { room }).then(refresh).catch(() => { }); }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [last, room, id]); // eslint-disable-line
  useLayoutEffect(() => { const b = box.current!; if (grow.current) { b.scrollTop += b.scrollHeight - grow.current; grow.current = 0; } else if (end.current) b.scrollTop = 1e7; });
  const first = t.msgs[0]?.id || 0, before = (old?.msgs || []).filter(m => m.id < first), msgs = [...before, ...t.msgs], who: Record<number, Thread['who'][number]> = { ...old?.who, ...t.who }, more = old ? old.more : t.more;
  const older = async () => { const o = await api<Thread>('GET', `chats/${id}?room=${room}&before=${msgs[0].id}`); grow.current = box.current!.scrollHeight; so({ msgs: [...o.msgs, ...before], who: { ...old?.who, ...o.who }, more: o.more }); };
  const lastSeen = Object.fromEntries(t.seen.map(s => [s.n, s.last])); let lastDay = '', prev: Msg | null = null; const info = t.rooms.find(x => x.k === room);
  return <section className="thr" aria-label={T(`Chat with ${t.first}`, `${t.first} से बातचीत`)}><header className="th">{S.narrow && <Ib icon="back" label={T('Back', 'वापस')} act={() => go('/chats')} />}<A className="thn" to={'/profile/' + id}><ThreadFace id={id} /><span><b>{t.solo ? t.name : T(`${t.name} and family`, `${t.name} और परिवार`)}</b><small>{t.solo ? T('Uses this profile alone', 'यह प्रोफ़ाइल अकेले चलाते हैं') : t.people.map(m => m.r === 'self' ? m.n : `${m.n} (${relWord(m.r)})`).join(', ')}</small></span></A>
    {on('meet') && t.can && !info?.closed && <Ib icon="cal" label={T('Plan a meeting', 'समय तय करें')} act={() => openMeet(id, t.rooms.filter(x => !x.closed).map(x => x.k), room, S.me!.profile.solo, t.both)} />}<Ib icon="dots" label={T('More', 'और')} act={async () => { const c = (await api<{ card: Card }>('GET', 'profiles/' + id)).card; openSheet(c.name, <MoreSheet c={c} />); }} /></header>
    {t.rooms.length > 1 && <div className="rooms" role="group" aria-label={T('Who reads it', 'कौन पढ़ेगा')}>{t.rooms.map(x => <button type="button" key={x.k} className={room === x.k ? 'on' : ''} aria-pressed={room === x.k} onClick={() => go(`/chat/${id}/${x.k}`, true)}><Ic n={x.k === 'us' ? 'lock' : x.k === 'elders' ? 'users' : 'user'} /><span><b>{ROOM(x.k)}</b><small>{sub(x.k, t)}</small></span>{x.unread > 0 && room !== x.k && <i className="cnt">{x.unread}</i>}</button>)}</div>}
    <div className="msgs" ref={box} tabIndex={0} role="log" aria-live="polite" aria-label={T('Messages', 'संदेश')} onScroll={e => { const b = e.currentTarget; end.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
      {more && <Btn cls="quiet" icon="undo" act={older}>{T('Show older messages', 'पुराने संदेश देखें')}</Btn>}{!msgs.length && <p className="hello">{T('No messages here yet. Say namaste.', 'यहाँ अभी कोई संदेश नहीं। नमस्ते कहें।')}</p>}
      {msgs.map(m => { const w = who[m.by], d = dayOf(m.t), sep = d !== lastDay, cont = !sep && !!prev && prev.by === m.by && m.t - prev.t < 3e5; lastDay = d; prev = m; return w && <div key={m.id} className="mw">{sep && <p className="day"><span>{d}</span></p>}<Bubble m={m} w={w} cont={cont} seen={m.own ? Object.keys(lastSeen).filter(n => n && lastSeen[n] >= m.id) : []} /></div>; })}
      {ty.map(w => <div key={w.i} className={'ty ' + relCls(w)}><WFace w={w} s={28} /><b>{byline(w)}</b> {T('is typing', 'लिख रहे हैं')}<i /><i /><i /></div>)}</div>
    {info?.closed ? <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {t.solo ? T(`${t.first} now uses this profile alone. Please write under Person.`, `${t.first} अब यह प्रोफ़ाइल अकेले चलाते हैं। कृपया “व्यक्ति” में लिखें।`) : T('The other parents no longer have a login. Please write under Person.', 'उनके माता-पिता का लॉगिन अब नहीं है। कृपया “व्यक्ति” में लिखें।')}</p></div>
      : t.can ? <Composer key={id + room} id={id} room={room} sent={() => { end.current = true; }} me={me} /> : <div className="cmpz"><p className="lockrow"><Ic n="lock" /> {T('Free members can reply once the other family writes. Premium members can start the chat.', 'मुफ़्त सदस्य जवाब दे सकते हैं। पहले लिखने के लिए प्रीमियम चाहिए।')}</p><LinkBtn to="/plan" cls="pri" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn></div>}</section>;
}
const ThreadFace = ({ id }: { id: string }) => { const l = useApi<ChatRow[]>('chats').data?.find(x => x.id === id), p = useApi<{ card: Card | null }>(l ? null : 'profiles/' + id).data; return <Face src={l ? l.pic : p?.card?.pic || null} s={44} />; };
const drafts = new Map<string, string>();
function Composer({ id, room, sent, me }: { id: string; room: Room; sent: () => void; me: Who }) {
  const k = `${S.me!.me.i}:${id}:${room}`, [v, sv] = useState(() => drafts.get(k) || ''), last = useRef(0), inp = useRef<HTMLTextAreaElement>(null), set = (x: string) => { drafts.set(k, x); sv(x); };
  const quick = me.r === 'self' ? [T('Hi, how was your week?', 'नमस्ते, हफ़्ता कैसा रहा?'), T('Shall we talk this weekend?', 'इस वीकेंड बात करें?')] : [T('Namaste ji', 'नमस्ते जी'), T('We will discuss at home and tell you.', 'घर में बात करके बताएँगे।'), T('Please send the birth details.', 'कृपया जन्म की जानकारी भेजें।')];
  useLayoutEffect(() => { const fit = () => { const i = inp.current; if (i) { i.style.height = 'auto'; i.style.height = Math.min(150, i.scrollHeight + 2) + 'px'; } }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [v]);
  const rec = useRecorder(async (b, secs) => { await api('POST', `chats/${id}/voice?room=${room}&secs=${secs}`, b); sent(); await refresh(); });
  const { run, busy } = useAct(async () => { const x = v.trim(); if (!x) { inp.current?.focus(); return; } set(''); try { await api('POST', `chats/${id}/messages`, { room, text: x }); } catch (e) { set(x); throw e; } last.current = 0; sent(); await refresh(); inp.current?.focus(); });
  const type = (x: string) => { set(x); if (x && Date.now() - last.current > 3000) { last.current = Date.now(); void api('POST', `chats/${id}/typing`, { room }).catch(() => { }); } };
  return <div className={'cmpz ' + relCls(me)}>{!v && rec.secs < 0 && <div className="qk">{quick.map(q => <button type="button" key={q} className="chip" onClick={() => { set(q); inp.current?.focus(); }}>{q}</button>)}</div>}
    <div className="as"><WFace w={me} s={34} /><span>{T('They will see this from', 'उन्हें यह नाम दिखेगा')} <b>{me.n}, {outside(me)}</b></span></div>
    <form className="ci" onSubmit={e => { e.preventDefault(); void run(); }}>{rec.secs >= 0 ? <><span className="recl" role="status"><i />{T('Recording', 'रिकॉर्ड हो रहा है')} {mmss(rec.secs)}</span><button type="button" className="ib" onClick={rec.cancel} aria-label={T('Throw away', 'हटाएँ')}><Ic n="x" /></button><button type="button" className="ib rec" onClick={rec.stop} aria-label={T('Stop and send', 'रोकें और भेजें')}><Ic n="send" /><span>{T('Stop and send', 'रोककर भेजें')}</span></button></>
      : <><textarea ref={inp} rows={1} value={v} maxLength={4000} enterKeyHint="send" placeholder={T('Type your message here', 'यहाँ संदेश लिखें')} aria-label={T(`Write a message under ${ROOM(room)}`, `संदेश लिखें: ${ROOM(room)}`)} onChange={e => type(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void run(); } }} />{on('voice') && !v && <button type="button" className="ib" onClick={() => void rec.start()} aria-label={T('Voice note', 'आवाज़ से')} title={T('Voice note', 'आवाज़ से')}><Ic n="mic" /><span>{T('Speak', 'बोलें')}</span></button>}<button type="submit" className="ib sendb" aria-label={T('Send', 'भेजें')} aria-busy={busy}><Ic n="send" /><span>{T('Send', 'भेजें')}</span></button></>}</form></div>;
}
