/* Home, the lists of matches, and interests. */
import type { HomeData } from '../../server/data/home.ts';
import type { ChatRow } from '../../server/data/chat.ts';
import type { Card as C } from '../../server/data/view.ts';
import { CATS, LISTS } from '../../lib/lists.ts';
import { notifText, type NData } from '../../lib/notif.ts';
import { useState } from 'react';
import { api, useApi } from '../api.ts';
import { Ic, Logo } from '../icons.tsx';
import { ago, LG, longDay, T, when, W } from '../lang.ts';
import { go, keep, S } from '../store.ts';
import { A, Actions, Btn, byline, Card, CardPic, chatName, ChatPic, Empty, facts, famOf, Head, Ib, LinkBtn, on, Pages, Ready, relCls, relWord, Seg, SeeMatches, speak, Tag, Ver, Votes, WFace } from '../parts.tsx';

/** "Sunita (Parents): message". Who wrote last is always said, also in the list. */
function LastLine({ c }: { c: ChatRow }) {
  const l = c.last, w = l?.by; if (!l || !w) return <span className="clm">{c.nobody ? T('Not joined yet', 'अभी जुड़े नहीं हैं') : T('Connected. Say namaste.', 'जुड़ गए। नमस्ते कहें।')}</span>;
  return <span className="clm"><b className={relCls(w)}>{w.i === S.me!.me.i ? T('You', 'आप') : w.r === 'self' ? w.n : `${w.n} (${relWord(w.r)})`}:</b> {l.kind === 'voice' ? T('Voice note', 'आवाज़ संदेश') : l.kind === 'file' ? l.pic ? T('Photo', 'फ़ोटो') : T('PDF file', 'PDF फ़ाइल') : l.kind === 'meet' ? T('Proposed a meeting', 'मिलने का समय बताया') : l.text}</span>;
}
const ChatLine = ({ c, cur, alone }: { c: ChatRow; cur: boolean; alone: boolean }) => <A to={`/chat/${c.id}/${c.room}`} className={`cl ${c.room} ${cur ? 'on' : ''} ${c.unread ? 'un' : ''}`} aria-current={cur ? 'page' : undefined}><ChatPic room={c.room} src={c.pic} mini={alone} /><span className="clt"><span className="clr"><b>{chatName(c, c.room)}</b><small>{ago(c.t)}</small></span><span className="clr"><LastLine c={c} />{c.unread > 0 && <i className="cnt" aria-label={T(`${c.unread} unread`, `${c.unread} नए`)}>{c.unread}</i>}</span></span></A>;
/** One card for each profile: on top the person with their photo, below it their family with the blue family sign. The card with the newest message comes first. */
export function ChatCards({ l, cur }: { l: ChatRow[]; cur?: string }) {
  const m = new Map<string, ChatRow[]>(); for (const c of l) m.set(c.id, [...m.get(c.id) || [], c].sort(x => x.room === 'person' ? -1 : 1));
  return <>{[...m].map(([id, g]) => <div key={id} className="cg">{g.map(c => <ChatLine key={c.room} c={c} cur={cur === id + '/' + c.room} alone={g.length < 2} />)}</div>)}</>;
}

function NeedOk({ c }: { c: C }) {
  const w = c.i!.wait!; return <section className="box needok"><div className="row"><WFace w={w} s={48} /><div><h3>{T(`${w.n} said yes to ${c.first}`, `${w.n} ने ${c.first} को हाँ कहा`)}</h3><p>{T('It goes ahead only if you agree.', 'आपकी हाँ के बाद ही आगे बढ़ेगा।')}</p></div></div><div className="row"><LinkBtn to={'/profile/' + c.id} icon="eye">{T('See profile', 'प्रोफ़ाइल देखें')}</LinkBtn><Actions c={{ ...c, i: { ...c.i!, wait: c.i!.wait } }} /></div></section>;
}
function Feed({ l }: { l: HomeData['feed'] }) {
  return l.length ? <section className="box"><h3>{S.me!.profile.solo ? T('What you did', 'आपने क्या किया') : T('At home', 'घर में')}</h3><ul className="feed">{l.map(x => <li key={x.id}><button type="button" onClick={() => go('/' + (x.route || ''))}><WFace w={x.by} s={34} /><span><b>{x.by ? x.by.i === S.me!.me.i ? T('You', 'आप') : x.by.n : S.cfg.brand}</b> {notifText(x.kind, x.data as NData, LG === 'hi')}<small>{ago(x.t)}</small></span></button></li>)}</ul></section> : null;
}
export function ScoreBox({ s }: { s: HomeData['score'] }) {
  return s.left.length ? <section className="box"><h3>{T(`Profile ${s.pct}% complete`, `प्रोफ़ाइल ${s.pct}% पूरा`)}</h3><div className="bar" role="progressbar" aria-valuenow={s.pct} aria-valuemin={0} aria-valuemax={100} aria-label={T('Profile complete', 'प्रोफ़ाइल पूरा')}><i style={{ width: s.pct + '%' }} /></div><p className="mut">{T('Reach 100% for one free month of Premium.', '100% पर एक महीना प्रीमियम मुफ़्त।')}</p><div className="chips">{s.left.map(x => <A key={x.k} className="chip" to={x.k === 'photo' ? '/photos' : '/edit/' + x.k}>{T(x.en, x.hi)} +{x.n}%</A>)}</div></section> : null;
}
export function Home() {
  const r = useApi<HomeData>('home'), m = S.me!, k = m.profile.first, self = m.me.self, hr = new Date().getHours();
  return <Ready of={r}>{h => { const n = h.wait.total, st: [string, string, number, string][] = [['heart', T('New interests', 'नए रिश्ते'), n, '/interests'], ['chat', T('Unread messages', 'नए संदेश'), h.counts.chat, '/chats'], ['eye', T('Visitors', 'किसने देखा'), h.counts.visitors, '/matches/visitors'], ['bookmark', T('Shortlisted', 'चुने हुए'), h.counts.short, '/matches/short']];
    return <div className="home">{h.need && <NeedOk c={h.need} />}
      <section className="hb"><div className="hbk"><Logo s={520} /></div><p className="hd">{longDay()}, {m.profile.code}</p><h1>{T(hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening', 'नमस्ते')}, {m.me.n}</h1>
        <p className="hl">{n ? T(`${n} ${n > 1 ? 'families are' : 'family is'} waiting for ${self ? 'your answer' : `an answer about ${k}`}.`, `${n} परिवार ${self ? 'आपके' : k + ' के'} जवाब की राह देख रहे हैं।`) : T(`Everyone has an answer. New matches for ${self ? 'you' : k} are below.`, 'सबको जवाब मिल गया। नए रिश्ते नीचे हैं।')}</p>
        <div className="acts">{n > 0 && <LinkBtn to="/interests" cls="pri" icon="heart">{T('Answer interests', 'जवाब दें')}</LinkBtn>}<LinkBtn to="/matches/partner" cls="glass" icon="users">{T('See matches', 'रिश्ते देखें')}</LinkBtn></div>
        <div className="hst">{st.map(x => <A key={x[0]} to={x[3]}><Ic n={x[0]} /><b>{x[2]}</b><span>{x[1]}</span></A>)}</div></section>
      {h.chats.length > 0 && <section className="box"><div className="hrow"><h3>{T('Latest messages', 'नए संदेश')}</h3><A className="lk" to="/chats">{T('See all', 'सब देखें')}</A></div><div className="cmini"><ChatCards l={h.chats} /></div></section>}
      {n > 0 && <section className="sec"><div className="hrow"><h2>{T('Waiting for an answer', 'जवाब बाकी है')} <i className="cnt">{n}</i></h2><A className="lk" to="/interests">{T('See all', 'सब देखें')}</A></div><div className="list">{h.wait.list.map(c => <Card key={c.id} c={c} int />)}</div></section>}
      {h.meets.length > 0 && <section className="box nxt"><h3><Ic n="cal" />{T('Next meeting', 'अगली मुलाक़ात')}</h3>{h.meets.map(x => <A key={x.id} to="/meets"><b>{W(x.type)}, {when(x.day, x.time)}</b><span>{famOf(x.with)}, {x.st === 'ok' ? T('confirmed', 'पक्का') : T('needs your answer', 'जवाब बाकी')}</span></A>)}</section>}
      {h.match.length > 0 && <section className="sec"><div className="hrow"><h2>{T(`Matches for ${self ? 'you' : k}`, self ? 'आपके लिए रिश्ते' : `${k} के लिए रिश्ते`)}</h2><A className="lk" to="/matches/partner">{T('See all', 'सब देखें')}</A></div><div className="list">{h.match.slice(0, S.narrow ? 4 : 6).map((c, i) => <Card key={c.id} c={c} best={!i} />)}</div></section>}
      <Feed l={h.feed} /><ScoreBox s={h.score} /></div>; }}</Ready>;
}

/* ---------- lists ---------- */
export const SORTS = (): [string, string][] => [['fit', T('Best match', 'सबसे अच्छा मेल')], ['active', T('Recently active', 'अभी सक्रिय')], ['new', T('Newest', 'नए')], ['unseen', T('Not viewed', 'नहीं देखे')]];
export const Sort = ({ v, set }: { v: string; set: (v: string) => void }) => <label className="sort"><Ic n="sort" /><select value={v} onChange={e => { keep.set('sort', e.target.value); set(e.target.value); }} aria-label={T('Sort', 'क्रम')}>{SORTS().map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></label>;
const NONE: Record<string, [string, string]> = { visitors: ['Families who open your profile appear here. If you switched off visits in Settings, this list stays empty.', 'जो आपका प्रोफ़ाइल खोलेंगे वे यहाँ दिखेंगे। सेटिंग में यह बंद हो तो सूची ख़ाली रहेगी।'], visited: ['Profiles you open are remembered here.', 'आप जो प्रोफ़ाइल खोलेंगे वे यहाँ रहेंगे।'], daily: ['New suggestions come every morning. You can change how often in Settings.', 'नए सुझाव हर सुबह आते हैं। कितनी बार, यह सेटिंग में बदल सकते हैं।'], partner: ['Make the partner criteria a little wider to see more.', 'पसंद की शर्तें थोड़ी बढ़ाएँ, तो और दिखेंगे।'], block: ['Nobody is blocked.', 'कोई ब्लॉक नहीं है।'] };
export function Matches({ k }: { k: string }) {
  const [so, set] = useState(() => keep.get('sort', 'fit')), [n, sn] = useState<number | null>(null), counts = useApi<Record<string, number>>('lists'), ci = /^cat-\d+$/.test(k) ? +k.slice(4) : -1, cat = CATS[ci], L = LISTS.find(x => x[0] === k), name = cat ? T(cat[0], cat[1]) : L ? T(L[1], L[2]) : '';
  if (!cat && !L) return <Empty t={T('This list does not exist', 'यह सूची नहीं है')} d=""><SeeMatches /></Empty>;
  return <div className="lists"><nav className="ln" aria-label={T('Lists', 'सूचियाँ')}>{LISTS.map(x => <A key={x[0]} to={'/matches/' + x[0]} className={k === x[0] ? 'on' : ''} aria-current={k === x[0] ? 'page' : undefined}>{T(x[1], x[2])}<i>{counts.data?.[x[0]] ?? ''}</i></A>)}</nav>
    <div><Head t={name} d={n === null ? '\u00a0' : T(`${n} ${n === 1 ? 'profile' : 'profiles'}`, `${n} प्रोफ़ाइल`)}><Sort v={so} set={set} /></Head>
      <Pages key={k + so} total={sn} path={p => cat ? 'search' : `lists/${k}?sort=${so}&page=${p}`} body={cat ? p => ({ q: cat[2], sort: so, page: p }) : undefined} none={<Empty t={T('Nobody here yet', 'अभी कोई नहीं')} d={NONE[k] ? T(...NONE[k]) : S.me!.profile.solo ? T('Profiles you mark will be kept here.', 'आपके चुने प्रोफ़ाइल यहाँ रहेंगे।') : T('Profiles you mark will be kept here for the whole family.', 'आपके चुने प्रोफ़ाइल यहाँ पूरे परिवार को दिखेंगे।')}>{k === 'partner' ? <LinkBtn to="/criteria" cls="pri" icon="filter">{T('Change criteria', 'पसंद बदलें')}</LinkBtn> : <SeeMatches />}</Empty>} /></div></div>;
}

/* ---------- interests ---------- */
const Int = ({ o }: { o: C }) => { const i = o.i!, by = i.by, me = by.i === S.me!.me.i; return <article className="int"><CardPic c={o} /><div><h3><A className="lk" to={'/profile/' + o.id}>{o.name}</A> <Ver v={o.ver} /></h3><p className="fx">{facts(o)}{o.job ? ', ' + o.job : ''}</p>
  <div className="from"><WFace w={by} s={38} /><div><b>{me ? T('You', 'आप') : by.n}</b> {!me && <Tag w={by} />} <small>{ago(i.t)}</small>{i.msg ? <p className="pre">{i.msg}</p> : <p className="mut">{T('No message', 'कोई संदेश नहीं')}</p>}</div>{i.msg && on('voice') && <Ib icon="speaker" label={T('Listen', 'सुनें')} act={() => speak(i.msg)} />}</div>
  {i.st === 'accepted' && i.ans && <p className="st"><Ic n="check" /> <span>{T('Accepted by', 'स्वीकार किया:')} {byline(i.ans)}</span></p>}<Votes c={o} /><Actions c={o} /></div></article>; };
interface IP { counts: Record<string, number>; list: C[]; page: number }
function IntPage({ tab, p, more }: { tab: string; p: number; more?: () => void }) { const r = useApi<IP>(`interests?tab=${tab}&page=${p}`); return <Ready of={r}>{d => <>{d.list.map(o => <Int key={o.id} o={o} />)}{!d.list.length && !p && <Empty t={T('Nothing here', 'यहाँ कुछ नहीं')} d={T('New interests will show up here.', 'नए रिश्ते यहाँ दिखेंगे।')}><SeeMatches /></Empty>}{more && d.list.length === 20 && <div className="acts"><Btn cls="big" icon="down" act={more}>{T('Show more', 'और दिखाएँ')}</Btn></div>}</>}</Ready>; }
export function Interests({ tab }: { tab: string }) {
  const t = ['in', 'out', 'ok', 'no'].includes(tab) ? tab : 'in', [n, set] = useState(1), c = useApi<IP>(`interests?tab=${t}&page=0`).data?.counts, N: [string, string][] = [['in', T('Received', 'आए हुए')], ['out', T('Sent', 'भेजे हुए')], ['ok', T('Accepted', 'स्वीकार')], ['no', T('Declined', 'मना')]];
  return <><Head t={T('Interests', 'रिश्ते की बात')} d={S.me!.profile.solo ? T('You can always see who sent or answered.', 'किसने भेजा और किसने जवाब दिया, सब दिखेगा।') : T('You can always see which family member sent or answered.', 'किसने भेजा और किसने जवाब दिया, सब दिखेगा।')} /><Seg tabs v={t} label={T('Interests', 'रिश्ते')} set={k => { set(1); go('/interests' + (k === 'in' ? '' : '/' + k), true); }} o={N.map(([k, x]) => [k, <>{x} <i>{c?.[k] ?? ''}</i></>])} />
    <div className="ints">{Array.from({ length: n }, (_, p) => <IntPage key={t + p} tab={t} p={p} more={p === n - 1 ? () => set(n + 1) : undefined} />)}</div></>;
}
export { api };
