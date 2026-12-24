/* All dialogs ("sheets"). On the phone they come up from the bottom. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Card } from '../server/data/view.ts';
import type { contactInfo, notes } from '../server/data/marks.ts';
import type { Room } from '../lib/lists.ts';
import * as L from '../lib/lists.ts';
import { api, useApi } from './api.ts';
import { Ic } from './icons.tsx';
import { ago, dstr, longDay, phoneShow, poss, T, today, tstr, W } from './lang.ts';
import { closeSheet, go, openSheet, S, say } from './store.ts';
import { A, Area, Btn, byline, done, famOf, Fld, Inp, LinkBtn, live, mark, may, on, Pass, Ready, relCls, relWord, Sel, useAct, WFace, outside } from './parts.tsx';

type Ref = { id: string; name: string; first: string; solo: boolean };
const me = () => S.me!.me, prem = () => S.me!.profile.prem, solo = () => S.me!.profile.solo;
const Row = ({ icon, act, children }: { icon: string; act: () => unknown; children: ReactNode }) => { const { run } = useAct(act); return <button type="button" onClick={run}><Ic n={icon} />{children}</button>; };
export const AsMe = ({ to }: { to: string }) => { const w = me(); return <div className="asme"><WFace w={w} s={40} /><div><small>{T(`${to} will see this from`, 'उन्हें यह नाम दिखेगा')}</small><b>{w.name}</b> <span className={'tag ' + relCls(w)}><Ic n={w.self ? 'user' : 'users'} />{outside(w)}</span></div></div>; };
const NotNow = () => <Btn cls="big" act={closeSheet}>{T('Not now', 'अभी नहीं')}</Btn>;
export const PremiumSheet = () => <><p>{T('Interests stay free, and you can always answer when a family writes to you. Premium covers the whole family.', 'रिश्ता भेजना मुफ़्त है, और कोई परिवार लिखे तो आप हमेशा जवाब दे सकते हैं। प्रीमियम पूरे परिवार के लिए होता है।')}</p><div className="acts"><LinkBtn to="/plan" cls="pri big" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn><NotNow /></div></>;
export const openPremium = () => openSheet(T('This needs Premium', 'इसके लिए प्रीमियम चाहिए'), <PremiumSheet />);

export function InterestSheet({ c }: { c: Card }) {
  const [msg, set] = useState(''), quick = me().self ? [T('Hi! I liked your profile and would love to talk.', 'नमस्ते! आपका प्रोफ़ाइल अच्छा लगा।')] : [T('Namaste. We liked the profile. Please see ours.', 'नमस्ते। हमें प्रोफ़ाइल पसंद आया। कृपया हमारा भी देखें।')];
  return <><AsMe to={famOf(c)} />
    {prem() ? <><Area label={T('Add a message (optional)', 'संदेश लिखें (ज़रूरी नहीं)')} v={msg} set={set} max={1000} rows={3} ph={T('Say why you liked this profile', 'लिखें कि प्रोफ़ाइल क्यों पसंद आया')} /><div className="chips">{quick.map(q => <button key={q} type="button" className="chip" onClick={() => set(q)}>{q}</button>)}</div></> : <p className="lockrow"><Ic n="lock" /> {T('Personal messages need Premium. The interest itself is free.', 'संदेश के लिए प्रीमियम चाहिए। रिश्ता भेजना मुफ़्त है।')}</p>}
    <div className="acts"><Btn cls="pri big" icon="heart" act={async () => { await api('POST', 'interests', { to: c.id, msg: msg.trim() }); closeSheet(); await done(T(`Interest sent to ${famOf(c)}`, `${c.first} को रिश्ता भेजा`)); }}>{T('Send interest', 'रिश्ता भेजें')}</Btn><NotNow /></div></>;
}
export const MoreSheet = ({ c }: { c: Card }) => <div className="menu">
  <Row icon="star" act={() => mark(c, 'fav', !c.fav)}>{c.fav ? T('Remove from favourites', 'मनपसंद से हटाएँ') : T('Add to favourites', 'मनपसंद में रखें')}</Row>
  <Row icon="bookmark" act={() => mark(c, 'short', !c.short)}>{c.short ? T('Remove from shortlist', 'सूची से हटाएँ') : T('Shortlist', 'सूची में रखें')}</Row>
  <Row icon="note" act={() => openNotes(c)}>{solo() ? T('Add a note', 'नोट लिखें') : T('Add a family note', 'घर का नोट लिखें')}</Row>
  {c.g !== S.me!.profile.gender && <><Row icon="chat" act={() => go('/chat/' + c.id)}>{T('Message', 'संदेश')}</Row>
  <Row icon="phone" act={() => openContact(c)}>{T('Contact number', 'नंबर')}</Row></>}
  <Row icon="clock" act={() => openSheet(T('What has happened so far', 'अब तक क्या हुआ'), <HistSheet id={c.id} />)}>{T('History', 'अब तक क्या हुआ')}</Row>
  <Row icon="share" act={() => openShare(c)}>{T('Share profile', 'प्रोफ़ाइल भेजें')}</Row>
  <Row icon="x" act={() => mark(c, 'ignore', !c.ignore)}>{c.ignore ? T('Stop ignoring', 'वापस लाएँ') : T('Ignore', 'छोड़ें')}</Row>
  <Row icon="block" act={() => c.block ? mark(c, 'block', false) : openSheet(T(`Block ${c.name}?`, `${c.name} को ब्लॉक करें?`), <BlockSheet c={c} />)}>{c.block ? T('Unblock', 'अनब्लॉक करें') : T('Block', 'ब्लॉक करें')}</Row>
  <Row icon="flag" act={() => openSheet(T('Report misuse', 'शिकायत करें'), <ReportSheet id={c.id} />)}>{T('Report misuse', 'शिकायत करें')}</Row></div>;
const BlockSheet = ({ c }: { c: Card }) => <><p>{T('They can no longer see your profile, message or call anyone in your family. You can undo this from Blocked.', 'वे आपका प्रोफ़ाइल नहीं देख सकेंगे और संदेश नहीं भेज सकेंगे। इसे बाद में “ब्लॉक” सूची से बदला जा सकता है।')}</p><div className="acts"><Btn cls="pri big" icon="block" act={() => mark(c, 'block', true)}>{T('Block', 'ब्लॉक करें')}</Btn><Btn cls="big" act={closeSheet}>{T('Keep', 'रहने दें')}</Btn></div></>;

export const openNotes = (c: { id: string; first: string }) => openSheet(solo() ? T(`My notes on ${c.first}`, `${c.first} पर मेरे नोट`) : T(`Family notes on ${c.first}`, `${c.first} पर घर के नोट`), <NoteSheet id={c.id} />);
function NoteSheet({ id }: { id: string }) {
  const r = useApi<Awaited<ReturnType<typeof notes>>>(`profiles/${id}/notes`), [t, set] = useState('');
  return <><p className="mut">{T('The other family never sees these.', 'सामने वाला परिवार इन्हें नहीं देख सकता।')}</p><Ready of={r}>{l => <>{l.map(x => <div key={x.id} className="nt"><WFace w={x.by} s={30} /><div><b>{byline(x.by)}</b> <small className="mut">{ago(x.t)}</small><p className="pre">{x.text}</p></div>{(x.by.i === me().i || me().self) && <button type="button" className="ib" aria-label={T('Delete note', 'नोट हटाएँ')} onClick={async () => { await api('DELETE', 'notes/' + x.id); await done(T('Note deleted', 'नोट हटाया')); }}><Ic n="x" /></button>}</div>)}</>}</Ready>
    <Area label={T('New note', 'नया नोट')} v={t} set={set} rows={3} max={2000} ph={T('For example: ask about the job transfer', 'जैसे: नौकरी के तबादले के बारे में पूछना है')} /><div className="acts"><Btn cls="pri" icon="check" act={async () => { if (!t.trim()) { say(T('Write the note first', 'पहले नोट लिखें'), true); return; } await api('POST', `profiles/${id}/notes`, { text: t.trim() }); set(''); await done(T('Note saved', 'नोट रख लिया')); }}>{T('Save note', 'नोट रखें')}</Btn></div></>;
}
function HistSheet({ id }: { id: string }) {
  const r = useApi<{ t: number; k: string; w: Parameters<typeof byline>[0]; n?: number }[]>(`profiles/${id}/history`);
  const txt = (e: { k: string; w: Parameters<typeof byline>[0]; n?: number }) => { const b = byline(e.w); return ({ sent: T(`${b} sent an interest`, `${b} ने रिश्ता भेजा`), remind: T(`${b} sent a reminder`, `${b} ने याद दिलाया`), accepted: T(`${b} accepted it`, `${b}: स्वीकार`), declined: T(`${b} declined it`, `${b}: मना`), visit: T(`${b} viewed the profile`, `${b} ने प्रोफ़ाइल देखा`), msgs: T(`${e.n} messages so far`, `अब तक ${e.n} संदेश`) } as Record<string, string>)[e.k]; };
  return <Ready of={r}>{l => l.length ? <ol className="hist">{l.map((e, i) => <li key={i}><b>{txt(e)}</b><small>{ago(e.t)}</small></li>)}</ol> : <p>{T('Nothing yet. Send an interest to begin.', 'अभी कुछ नहीं। रिश्ता भेजकर शुरू करें।')}</p>}</Ready>;
}

/* ---------- share ---------- */
export const openShare = (c: { id: string; name: string }) => openSheet(T('Share profile', 'प्रोफ़ाइल भेजें'), <ShareSheet c={c} />);
function ShareSheet({ c }: { c: { id: string; name: string } }) {
  const [url, set] = useState(''), link = async () => { if (url) return url; const u = (await api<{ url: string }>('POST', `profiles/${c.id}/share`)).url; set(u); return u; };
  return <><p>{T('Send this profile to a relative. They see the biodata without phone numbers. The link works for 30 days.', 'यह प्रोफ़ाइल रिश्तेदार को भेजें। फ़ोन नंबर नहीं दिखेगा। लिंक 30 दिन चलेगा।')}</p><div className="menu">
    <Row icon="chat" act={async () => { const w = window.open('about:blank', '_blank'); try { const u = await link(); const to = 'https://wa.me/?text=' + encodeURIComponent(`${c.name}: ${u}`); if (w) { w.opener = null; w.location.href = to; } else location.href = to; } catch (e) { w?.close(); throw e; } }}>WhatsApp</Row>
    <Row icon="send" act={async () => { const u = await link(); try { await navigator.clipboard.writeText(u); say(T('Link copied', 'लिंक कॉपी हुआ')); } catch { say(T('Please copy the link below', 'नीचे से लिंक कॉपी करें')); } }}>{T('Copy link', 'लिंक कॉपी करें')}</Row>
    <Row icon="download" act={() => download(c.id)}>{T('Biodata PDF', 'बायोडाटा PDF')}</Row></div>
    {url && <Inp label={T('Link', 'लिंक')} v={url} set={() => { }} ro />}</>;
}
export async function download(id: string) {
  const r = await fetch(`/api/v1/profiles/${id}/biodata.pdf`, { credentials: 'same-origin' }); if (!r.ok) { const j = await r.json().catch(() => null), { ApiError } = await import('./api.ts'); throw new ApiError(r.status, j?.error?.code || 'error', j?.error?.en || 'The biodata could not be made', j?.error?.hi || 'बायोडाटा नहीं बन सका'); }
  const n = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get('content-disposition') || '')?.[1], u = URL.createObjectURL(await r.blob()), a = document.createElement('a'); a.href = u; a.download = n ? decodeURIComponent(n) : `${id}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3); say(T('Biodata downloaded', 'बायोडाटा डाउनलोड हुआ'));
}
function ReportSheet({ id }: { id: string }) {
  const [k, set] = useState(''), [t, st] = useState('');
  return <><p>{T('Our team checks every report. The member is not told who reported.', 'हमारी टीम हर शिकायत देखती है। आपका नाम नहीं बताया जाता।')}</p><div className="chips col" role="group" aria-label={T('Reason', 'कारण')}>{L.REASONS.map(x => <button key={x} type="button" className={'chip' + (k === x ? ' on' : '')} aria-pressed={k === x} onClick={() => set(x)}>{k === x && <Ic n="check" />}{W(x)}</button>)}</div><Area label={T('What happened? (optional)', 'क्या हुआ? (ज़रूरी नहीं)')} v={t} set={st} rows={3} max={2000} />
    <div className="acts"><Btn cls="pri big" icon="flag" act={async () => { if (!k) { say(T('Choose a reason first', 'पहले कारण चुनें'), true); return; } await api('POST', `profiles/${id}/report`, { reason: k, note: t.trim() }); closeSheet(); say(T('Thank you. Our team will check it.', 'धन्यवाद। हमारी टीम जाँचेगी।')); }}>{T('Send report', 'शिकायत भेजें')}</Btn></div></>;
}

/* ---------- contact number ---------- */
export const openContact = (c: Ref) => { if (!live()) return; openSheet(T('Contact details', 'संपर्क'), <ContactSheet c={c} />); };
function ContactSheet({ c }: { c: Ref }) {
  const r = useApi<Awaited<ReturnType<typeof contactInfo>>>(`profiles/${c.id}/contact`), url = `profiles/${c.id}/contact`;
  return <Ready of={r}>{x => { const d = x.details, left = Math.max(0, x.max - x.used); return <>
    {d ? <><dl className="kv big"><dt>{T('Name', 'नाम')}</dt><dd>{d.name}</dd><dt>{T('Phone', 'फ़ोन')}</dt><dd>{d.phone ? <a className="tel" href={'tel:' + d.phone}><Ic n="phone" /> {phoneShow(d.phone)}</a> : T('Not shared', 'नहीं बताया')}</dd>{d.email && <><dt>{T('Email', 'ईमेल')}</dt><dd><a href={'mailto:' + d.email}>{d.email}</a></dd></>}<dt>{T('Address', 'पता')}</dt><dd>{d.address || T('Not shared', 'नहीं बताया')}</dd></dl>{x.shared && !x.seen ? <p className="mut">{T('They shared this with you. It does not use your monthly limit.', 'यह उन्होंने ख़ुद दिया है। आपकी महीने की सीमा में नहीं गिना जाता।')}</p> : <p className="mut">{T(`${x.used} of ${x.max} contacts used this month.`, `इस महीने ${x.max} में से ${x.used} देखे।`)}</p>}</>
      : !x.may ? <p className="lockrow"><Ic n="lock" /> {T(`${S.me!.profile.first} has switched off contact numbers for the family.`, `${S.me!.profile.first} ने परिवार के लिए नंबर देखना बंद रखा है।`)}</p>
        : !x.prem ? <><h3>{T('Contact details need Premium', 'नंबर के लिए प्रीमियम चाहिए')}</h3><p>{T('Interests stay free. If the other family accepts, they can also share their number with you.', 'रिश्ता भेजना मुफ़्त है। स्वीकार होने पर वे ख़ुद भी नंबर दे सकते हैं।')}</p><LinkBtn to="/plan" cls="pri big" icon="crown">{T('See Premium', 'प्रीमियम देखें')}</LinkBtn></>
          : left ? <><p>{T(`This uses 1 of your ${x.max} views this month. ${left} left.`, `इस महीने के ${x.max} में से 1 इस्तेमाल होगा। ${left} बचे हैं।`)}</p><div className="acts"><Btn cls="pri big" icon="phone" act={async () => { await api('POST', url); await done(); }}>{T('View contact', 'नंबर देखें')}</Btn><NotNow /></div></> : <p>{T(`You have used all ${x.max} contact views of this month. They start again on the 1st.`, `इस महीने के ${x.max} नंबर देख लिए। 1 तारीख़ से फिर मिलेंगे।`)}</p>}
    {x.connected && x.may && <div className="setr"><span><b>{T('Your number', 'आपका नंबर')}</b><small>{x.gave ? T(`${famOf(c)} can see your number.`, `${c.first} को आपका नंबर दिखता है।`) : T(`Give your number to ${famOf(c)}, also when they have no Premium.`, `${c.first} को अपना नंबर दें, भले उनके पास प्रीमियम न हो।`)}</small></span><Btn icon={x.gave ? 'undo' : 'share'} act={async () => { await api('POST', url + '/share', { on: !x.gave }); await done(x.gave ? T('They no longer see your number', 'अब उन्हें आपका नंबर नहीं दिखेगा') : T('Your number was shared', 'आपका नंबर दे दिया')); }}>{x.gave ? T('Stop sharing', 'देना बंद करें') : T('Share my number', 'मेरा नंबर दें')}</Btn></div>}</>; }}</Ready>;
}

/* ---------- meeting ---------- */
export const ROOMN = (r: Room, one: boolean, both: boolean) => both || r === 'us' ? T('Just us two', 'सिर्फ़ हम दोनों') : r === 'elders' ? T('Parents', 'माता-पिता') : one ? T('With family', 'परिवार के साथ') : T('Both families', 'दोनों परिवार');
export const openMeet = (id: string, rooms: Room[], room: Room, one: boolean, both: boolean) => openSheet(T('Plan a meeting', 'मिलने का समय तय करें'), <MeetSheet {...{ id, rooms, room, one, both }} />);
function MeetSheet({ id, rooms, room, one, both }: { id: string; rooms: Room[]; room: Room; one: boolean; both: boolean }) {
  const days = Array.from({ length: 21 }, (_, i) => { const t = Date.now() + (i + 1) * 864e5, d = new Date(t + 198e5).toISOString().slice(0, 10); return [d, i ? dstr(d, { weekday: 'long', day: 'numeric', month: 'long' }) : T('Tomorrow', 'कल') + ', ' + dstr(d, { weekday: 'long', day: 'numeric', month: 'short' })] as [string, string]; });
  const [f, set] = useState({ type: 'Phone call', day: days[(6 - new Date(Date.now() + 198e5).getUTCDay() + 6) % 7][0], time: '16:00', who: room }), [other, so] = useState(false), times = Array.from({ length: 27 }, (_, i) => { const m = 480 + i * 30, t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; return [t, tstr(t)] as [string, string]; });
  return <><div className="grid2"><Sel label={T('What', 'कैसे')} v={f.type} set={type => set({ ...f, type })} o={[...L.MEET]} /><Sel label={T('Who', 'कौन')} v={f.who} set={who => set({ ...f, who: who as Room })} o={rooms.map(r => [r, ROOMN(r, one, both)])} />
    {other ? <Inp type="date" label={T('Day', 'दिन')} v={f.day} min={today()} set={day => set({ ...f, day })} /> : <Sel label={T('Day', 'दिन')} v={f.day} set={d => d ? set({ ...f, day: d }) : so(true)} o={[...days, ['', T('Another date…', 'कोई और तारीख़…')]]} />}<Sel label={T('Time', 'समय')} v={f.time} set={time => set({ ...f, time })} o={times} /></div>
    <p className="mut sm">{T('The other family confirms it or asks for another time.', 'सामने वाला परिवार पक्का करेगा या दूसरा समय माँगेगा।')}</p>
    <div className="acts"><Btn cls="pri big" icon="cal" act={async () => { await api('POST', `chats/${id}/meets`, f); closeSheet(); await done(T('Sent. You will hear when they answer.', 'भेज दिया। जवाब आते ही बताएँगे।')); }}>{T('Send for approval', 'पूछने के लिए भेजें')}</Btn></div></>;
}

/* ---------- family invite, password, email, delete ---------- */
export const openInvite = (rel = 'parent') => openSheet(T('Add a family member', 'घर का सदस्य जोड़ें'), <InviteSheet rel0={rel} />);
function InviteSheet({ rel0 }: { rel0: string }) {
  const [f, set] = useState({ rel: rel0, name: '', phone: '' }), [link, sl] = useState(''), kid = S.me!.profile.first, R: [string, string][] = [...(!me().self && !S.me!.profile.joined ? [['self', T(`${kid} (the candidate)`, `${kid} (उम्मीदवार)`)] as [string, string]] : []), ['parent', T('Parents', 'माता-पिता')], ['brother', T('Brother', 'भाई')], ['sister', T('Sister', 'बहन')], ['other', T('Other relative', 'अन्य रिश्तेदार')]];
  if (link && !S.cfg.test) return <><p>{T(`Send this link to ${f.name.trim() || 'your family member'} yourself. They choose their own password with it. It works once, for 14 days.`, `यह लिंक ${f.name.trim() || 'घर के सदस्य'} को ख़ुद भेजें। इससे वे अपना पासवर्ड चुनेंगे। लिंक एक ही बार, 14 दिन तक चलेगा।`)}</p><Inp label={T('Link', 'लिंक')} v={link} set={() => { }} ro /><div className="acts"><a className="btn pri big" href={'https://wa.me/?text=' + encodeURIComponent(link)} target="_blank" rel="noopener noreferrer"><Ic n="chat" /><span>WhatsApp</span></a><Btn cls="big" act={async () => { try { await navigator.clipboard.writeText(link); say(T('Link copied', 'लिंक कॉपी हुआ')); } catch { say(T('Please copy the link from the box', 'लिंक बॉक्स से कॉपी करें'), true); } }}>{T('Copy link', 'लिंक कॉपी करें')}</Btn></div></>;
  if (link) return <><p className="st"><Ic n="check" /> {T('Invite made. This is a test on your own computer, so no SMS was sent. Open this link in another browser window:', 'न्योता बन गया। यह आपके कंप्यूटर पर टेस्ट है, इसलिए SMS नहीं गया। यह लिंक दूसरी ब्राउज़र विंडो में खोलें:')}</p><Inp label={T('Link', 'लिंक')} v={link} set={() => { }} ro /><Btn act={closeSheet}>{T('Done', 'ठीक है')}</Btn></>;
  return <><p>{T('They get their own login. Their relation is shown on every message they send.', 'उन्हें अपना लॉगिन मिलेगा। हर संदेश पर उनका रिश्ता दिखेगा।')}</p><div className="grid2"><Sel label={T('Relation', 'रिश्ता')} v={f.rel} set={rel => set({ ...f, rel })} o={R} />{f.rel !== 'self' && <Inp label={T('Name', 'नाम')} v={f.name} max={80} set={name => set({ ...f, name })} />}<Inp label={T('Mobile number', 'मोबाइल नंबर')} type="tel" mode="tel" max={18} v={f.phone} set={phone => set({ ...f, phone })} /></div>
    <div className="acts"><Btn cls="pri big" icon="send" act={async () => { const r = await api<{ link?: string }>('POST', 'family', f); await done(r.link && !S.cfg.test ? T('Invite made', 'न्योता बन गया') : T('Invite sent', 'न्योता भेज दिया')); if (r.link) sl(r.link); else closeSheet(); }}>{T('Send invite', 'न्योता भेजें')}</Btn></div></>;
}
export function PasswordSheet() {
  const [a, sa] = useState(''), [b, sb] = useState(''); return <><Pass label={T('Current password', 'अभी का पासवर्ड')} v={a} set={sa} /><Pass label={T('New password', 'नया पासवर्ड')} v={b} set={sb} auto="new-password" hint={T('At least 8 letters or numbers.', 'कम से कम 8 अक्षर या अंक।')} /><p className="mut sm">{T('Your other phones and computers will be logged out.', 'आपके बाकी फ़ोन और कंप्यूटर से लॉगआउट हो जाएगा।')}</p><div className="acts"><Btn cls="pri big" icon="check" act={async () => { await api('POST', 'settings/password', { old: a, password: b }); closeSheet(); await done(T('Password changed', 'पासवर्ड बदल गया')); }}>{T('Change password', 'पासवर्ड बदलें')}</Btn></div></>;
}
export function ChangeSheet({ kind }: { kind: 'email' | 'phone' }) {
  const [to, st] = useState(''), [pass, sp] = useState(''), [id, si] = useState(''), [code, sc] = useState(''), mail = kind === 'email';
  if (id) return <><p>{T(`We sent a code to ${to}. It works for 10 minutes.`, `हमने ${to} पर कोड भेजा है। यह 10 मिनट चलेगा।`)}</p>{S.cfg.test && <TestCode />}<Code v={code} set={sc} /><div className="acts"><Btn cls="pri big" icon="check" act={async () => { await api('POST', 'settings/change/confirm', { kind, id, code }); closeSheet(); await done(mail ? T('Email changed', 'ईमेल बदल गया') : T('Mobile number changed', 'मोबाइल नंबर बदल गया')); }}>{T('Confirm', 'पक्का करें')}</Btn></div></>;
  return <>{mail ? <Inp label={T('New email', 'नया ईमेल')} type="email" mode="email" auto="email" max={160} v={to} set={st} /> : <Inp label={T('New mobile number', 'नया मोबाइल नंबर')} type="tel" mode="tel" auto="tel" max={18} v={to} set={st} />}<Pass label={T('Your password', 'आपका पासवर्ड')} v={pass} set={sp} /><div className="acts"><Btn cls="pri big" icon="send" act={async () => { si((await api<{ id: string }>('POST', 'settings/change', { kind, to: to.trim(), password: pass })).id); }}>{T('Send code', 'कोड भेजें')}</Btn></div></>;
}
/** One wide box for the six digits: works with paste, with SMS autofill and with a screen reader. */
export const Code = ({ v, set, enter }: { v: string; set: (v: string) => void; enter?: () => void }) => <Fld label={T('Six-digit code', 'छह अंकों का कोड')}><input className="otpi" value={v} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus onChange={e => set(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && enter) { e.preventDefault(); enter(); } }} /></Fld>;
/** Only on the developer's own computer: shows the SMS or email that would have been sent. */
export function TestCode() { const [t, set] = useState(''), done1 = useRef(false); useEffect(() => { if (done1.current) return; done1.current = true; void api<{ target: string; text: string }[]>('GET', 'test/outbox').then(l => set(l[0] ? `${l[0].target}: ${l[0].text}` : '')).catch(() => { }); }, []); return t ? <p className="note"><b>{T('Test on this computer, nothing was sent.', 'इस कंप्यूटर पर टेस्ट, असल में कुछ नहीं भेजा।')}</b><br />{t}</p> : null; }
export function DeleteSheet() {
  const [sure, ss] = useState(false), [p, sp] = useState('');
  return <><p>{T('If you found your match, tell us the story first. Deleting removes the profile, photos and messages for the whole family. It cannot be undone.', 'अगर रिश्ता मिल गया है तो पहले अपनी कहानी बताएँ। हटाने पर पूरे परिवार का प्रोफ़ाइल, फ़ोटो और संदेश हट जाएँगे। इसे वापस नहीं ला सकते।')}</p>
    {sure ? <><Pass label={T('Your password', 'आपका पासवर्ड')} v={p} set={sp} /><div className="acts"><Btn cls="pri" icon="x" act={async () => { await api('POST', 'settings/delete', { password: p }); location.href = '/'; }}>{T('Delete for ever', 'हमेशा के लिए हटाएँ')}</Btn><Btn act={closeSheet}>{T('Keep the profile', 'प्रोफ़ाइल रहने दें')}</Btn></div></> : <div className="acts"><LinkBtn to="/stories" cls="pri" icon="heart">{T('Share our story', 'कहानी बताएँ')}</LinkBtn><Btn icon="x" act={() => ss(true)}>{T('Delete profile', 'प्रोफ़ाइल हटाएँ')}</Btn></div>}</>;
}
export { A, longDay, may, on, poss, relWord };
