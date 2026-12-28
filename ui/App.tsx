'use client';
/* The frame around every page: menu, header, footer, tabs, sheets, messages. The page itself is chosen by its real address. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { MeData } from '../server/data/home.ts';
import type { Card as C } from '../server/data/view.ts';
import type { notifs as notifF } from '../server/data/notify.ts';
import type { Public } from '../server/data/marks.ts';
import { CATS } from '../lib/lists.ts';
import { notifText } from '../lib/notif.ts';
import { api, forget, peekData, seed, useApi, whenLoggedOut, words } from './api.ts';
import { Ic, Logo } from './icons.tsx';
import { LG, poss, setLG, T, type Lang } from './lang.ts';
import { startLive } from './live.ts';
import { back, closeSheet, go, hideBanner, loadCmp, pop, popped, S, say, showBanner, useStore, whenPremium, type Cfg } from './store.ts';
import { A, Btn, byline, Face, Ib, LinkBtn, Loading, on, relWord, WFace } from './parts.tsx';
import { openPremium } from './sheets.tsx';
import { Forgot, Join, Land, Register } from './screens/auth.tsx';
import { Home, Interests, Matches } from './screens/home.tsx';
import { NoProfile, ProfilePage, PublicPage } from './screens/profile.tsx';
import { Chat, Chats } from './screens/chat.tsx';
import { Kundali, KundaliResult, Results, Search } from './screens/search.tsx';
import { Criteria, Edit, Family, Photos } from './screens/own.tsx';
import { Compare, Help, Meets, Menu, Notifs, Plan, setLang, Settings } from './screens/more.tsx';
import { Stories } from './screens/stories.tsx';
import { Brand, LangBtn, LegalLinks } from './screens/auth.tsx';

/** One address, one page: title for the browser tab and the screen. */
function page(p: string): { k: string; t: string; el: ReactNode } {
  const [a = '', b = '', c = ''] = p.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch { return ''; } }), sb = /^SB\d+$/i.test(b) ? b.toUpperCase() : '';
  switch (a) {
    case 'matches': return { k: 'matches', t: T('Matches', 'रिश्ते'), el: <Matches key={b} k={b || 'partner'} /> };
    case 'interests': return { k: 'interests', t: T('Interests', 'रिश्ते की बात'), el: <Interests tab={b || 'in'} /> };
    case 'profile': return { k: 'profile', t: sb || T('Profile', 'प्रोफ़ाइल'), el: sb ? <ProfilePage key={sb} id={sb} /> : <NoProfile /> };
    case 'chats': return { k: 'chats', t: T('Messages', 'संदेश'), el: <Chats /> };
    case 'chat': return sb ? { k: 'chat', t: T('Messages', 'संदेश'), el: <Chat id={sb} room={c || ''} /> } : { k: 'chats', t: T('Messages', 'संदेश'), el: <Chats /> };
    case 'search': return { k: 'search', t: T('Search', 'खोजें'), el: <Search /> };
    case 'results': return { k: 'results', t: T('Search results', 'खोज के नतीजे'), el: <Results /> };
    case 'kundali': return b ? { k: 'kres', t: T('Kundali match', 'कुंडली मिलान'), el: <KundaliResult key={b} id={b} /> } : { k: 'kundali', t: T('Kundali match', 'कुंडली मिलान'), el: <Kundali /> };
    case 'criteria': return { k: 'criteria', t: T('Partner criteria', 'कैसा रिश्ता चाहिए'), el: <Criteria /> };
    case 'edit': return { k: 'edit', t: T('Edit profile', 'प्रोफ़ाइल बदलें'), el: <Edit key={b} open={b} /> };
    case 'photos': return { k: 'photos', t: T('Photos', 'फ़ोटो'), el: <Photos /> };
    case 'family': return { k: 'family', t: T('Family', 'परिवार'), el: <Family /> };
    case 'compare': return { k: 'compare', t: T('Compare', 'तुलना'), el: <Compare /> };
    case 'meets': return { k: 'meets', t: T('Meetings', 'मुलाक़ात'), el: <Meets /> };
    case 'notifs': return { k: 'notifs', t: T('Notifications', 'सूचनाएँ'), el: <Notifs /> };
    case 'plan': return { k: 'plan', t: T('Premium', 'प्रीमियम'), el: <Plan /> };
    case 'settings': return { k: 'settings', t: T('Settings', 'सेटिंग'), el: <Settings /> };
    case 'help': return { k: 'help', t: T('Help', 'मदद'), el: <Help /> };
    case 'stories': return { k: 'stories', t: T('Success stories', 'सफल रिश्ते'), el: <Stories /> };
    case 'menu': return { k: 'menu', t: T('Me', 'मैं'), el: <Menu /> };
    default: return { k: 'home', t: T('Home', 'होम'), el: <Home /> };
  }
}

const Cnt = ({ n }: { n?: number }) => n ? <i className="cnt" aria-label={T(`${n} new`, `${n} नए`)}>{n > 99 ? '99+' : n}</i> : null;
const Bell = ({ n }: { n: number }) => <A to="/notifs" className="ib bell" aria-label={T('Notifications', 'सूचनाएँ') + (n ? `, ${n}` : '')}><Ic n="bell" />{n > 0 && <i className="cnt" aria-hidden="true">{n > 99 ? '99+' : n}</i>}</A>;
function Quick() { const [q, set] = useState(''); return <form className="qs" role="search" onSubmit={e => { e.preventDefault(); const t = q.trim(); if (!t) return; sessionStorage.setItem('q', JSON.stringify({ text: t })); if (/^sb\s?\d+$/i.test(t)) go('/profile/' + t.toUpperCase().replace(/\s/g, '')); else if (location.pathname === '/results') { go('/search'); setTimeout(() => go('/results'), 0); } else go('/results'); }}><Ic n="search" /><input value={q} onChange={e => set(e.target.value)} maxLength={80} placeholder={T('Search by Profile ID or name', 'आईडी या नाम से खोजें')} aria-label={T('Search by Profile ID or name', 'आईडी या नाम से खोजें')} autoComplete="off" /></form>; }
export const Foot = () => <footer className="ft"><div className="lg"><Logo s={28} /><b>{S.cfg.brand}</b></div><div>{CATS.map((x, i) => <A key={x[0]} className="lk" to={'/matches/cat-' + i}>{T(x[0], x[1])}</A>)}</div><div>{([['stories', T('Success stories', 'सफल रिश्ते')], ['plan', T('Premium', 'प्रीमियम')], ['help', T('Help', 'मदद')], ['settings', T('Settings', 'सेटिंग')]] as [string, string][]).map(x => <A key={x[0]} className="lk" to={'/' + x[0]}>{x[1]}</A>)}<a className="lk" href="/legal/terms">{T('Terms', 'नियम')}</a><a className="lk" href="/legal/privacy">{T('Privacy', 'निजता')}</a></div><p>{T('For marriage only. We never call to ask for money. Report anyone who does.', 'सिर्फ़ विवाह के लिए। हम कभी पैसे के लिए फ़ोन नहीं करते। कोई करे तो शिकायत करें।')}</p></footer>;
function CompareBar({ k }: { k: string }) { const { cmp } = useStore(), show = on('compare') && cmp.length > 0 && k !== 'compare' && k !== 'chat', r = useApi<C[]>(show ? 'compare?ids=' + cmp.join(',') : null); return show ? <div className="cmpb">{cmp.map(i => <Face key={i} src={r.data?.find(x => x.id === i)?.pic || null} s={34} />)}<span>{T(`${cmp.length} to compare`, `${cmp.length} तुलना में`)}</span><LinkBtn to="/compare" cls="pri">{T('Compare', 'तुलना करें')}</LinkBtn></div> : null; }
/** Said on every page until the profile is live, so nobody wonders why a button does nothing. */
function Notice({ m, k }: { m: MeData; k: string }) {
  const p = m.profile, kid = p.first; if (p.status === 'review') return <p className="note stat"><Ic n="clock" /><span><b>{T('Our team is checking your profile.', 'हमारी टीम आपका प्रोफ़ाइल जाँच रही है।')}</b> {T('Until then a few profiles are open and the others stay blurred. After the check everything opens, and other families see you. You can already add photos and invite your family.', 'तब तक कुछ प्रोफ़ाइल खुले हैं, बाकी धुंधले दिखेंगे। जाँच के बाद सब खुल जाएगा और दूसरे परिवार आपको देखेंगे। अभी आप फ़ोटो जोड़ सकते हैं और परिवार को न्योता भेज सकते हैं।')}</span></p>;
  if (p.status === 'rejected') return <div className="note stat bad"><Ic n="flag" /><span><b>{T('Please correct your profile.', 'कृपया प्रोफ़ाइल ठीक करें।')}</b> {p.note || T('Some details are not clear.', 'कुछ जानकारी साफ़ नहीं है।')} {T('When you save the change, our team checks it again.', 'बदलाव सहेजते ही हमारी टीम फिर जाँचेगी।')}</span>{k !== 'edit' && <LinkBtn to="/edit" cls="pri" icon="edit">{T('Correct it', 'ठीक करें')}</LinkBtn>}</div>;
  if (!p.joined && !p.solo && k === 'home') return <div className="note stat"><Ic n="user" /><span>{T(`${kid} has no login yet. Invite ${kid}, so the final yes is ${poss(kid)}.`, `${kid} का लॉगिन अभी नहीं है। न्योता भेजें, ताकि आख़िरी हाँ ${kid} की हो।`)}</span><LinkBtn to="/family" icon="users">{T('Open Family', 'परिवार खोलें')}</LinkBtn></div>; return null;
}
function Web({ m, k, children }: { m: MeData; k: string; children: ReactNode }) {
  const b = m.badge, me = m.me, N: [string, string, string, number?][] = [['', T('Home', 'होम'), 'home'], ['matches', T('Matches', 'रिश्ते'), 'users'], ['interests', T('Interests', 'इंटरेस्ट'), 'heart', b.in], ['chats', T('Messages', 'संदेश'), 'chat', b.chat], ['search', T('Search', 'खोजें'), 'search'], ['kundali', T('Kundali', 'कुंडली'), 'kundali'], ...(on('meet') ? [['meets', T('Meetings', 'मुलाक़ात'), 'cal'] as [string, string, string]] : []), ['family', T('Family', 'परिवार'), 'shield'], ['plan', T('Premium', 'प्रीमियम'), 'crown'], ['settings', T('Settings', 'सेटिंग'), 'gear'], ['help', T('Help', 'मदद'), 'help']];
  const act = (x: string) => (x || 'home') === k || (x === 'chats' && k === 'chat') || (x === 'search' && k === 'results') || (x === 'kundali' && k === 'kres') || (x === 'matches' && (k === 'compare' || k === 'profile'));
  return <div className="wrap"><aside className="side"><A className="lg" to="/" aria-label={S.cfg.brand}><Logo s={38} /><b>{S.cfg.brand}</b></A><nav aria-label={T('Main menu', 'मुख्य मेन्यू')}>{N.map(n => <A key={n[0]} to={'/' + n[0]} className={act(n[0]) ? 'on' : ''} aria-current={act(n[0]) ? 'page' : undefined}><Ic n={n[2]} /><span>{n[1]}</span><Cnt n={n[3]} /></A>)}</nav></aside>
    <div className="col"><header className="hdr"><Quick /><span className="gap" /><Btn cls="quiet" lang={LG === 'en' ? 'hi' : 'en'} act={() => setLang(LG === 'en' ? 'hi' : 'en')}>{LG === 'en' ? 'हिंदी' : 'English'}</Btn><Bell n={b.notif} /><A to="/menu" className="acc" aria-label={`${me.n}: ${T('my menu', 'मेरा मेन्यू')}`}><WFace w={me} s={40} /><span><b>{me.n}</b><small>{me.self ? T('Self', 'स्वयं') : T(`${poss(me.k)} ${relWord(me.r)}`, `${me.k} ${me.r === 'sister' ? 'की' : 'के'} ${relWord(me.r)}`)}</small></span></A></header>
      <div className="scr"><main id="main" tabIndex={-1} className={'pg p-' + k}>{!/^chat/.test(k) && <Notice m={m} k={k} />}{children}</main>{!/^chat/.test(k) && <Foot />}</div></div></div>;
}
const ROOT = ['home', 'matches', 'chats', 'interests', 'menu'];
function Phone({ m, k, children }: { m: MeData; k: string; children: ReactNode }) {
  if (k === 'chat') return <main id="main" tabIndex={-1} className="full">{children}</main>; const b = m.badge, tabs: [string, string, string, number?][] = [['', T('Home', 'होम'), 'home'], ['matches', T('Matches', 'रिश्ते'), 'users'], ['interests', T('Interests', 'इंटरेस्ट'), 'heart', b.in], ['chats', T('Chats', 'चैट'), 'chat', b.chat], ['menu', T('Me', 'मैं'), 'user']];
  return <><header className="atop">{ROOT.includes(k) ? <A to="/" className="lg"><Logo s={32} /><b>{S.cfg.brand}</b></A> : <Ib icon="back" label={T('Back', 'वापस')} act={() => back('/')} />}<span className="gap" /><A to="/search" className="ib" aria-label={T('Search', 'खोजें')}><Ic n="search" /></A><Bell n={b.notif} /></header><div className="scr"><main id="main" tabIndex={-1} className={'pg p-' + k}><Notice m={m} k={k} />{children}</main></div>
    <nav className="tabs3" aria-label={T('Main menu', 'मुख्य मेन्यू')}>{tabs.map(n => { const o = (n[0] || 'home') === k; return <A key={n[0]} to={'/' + n[0]} className={o ? 'on' : ''} aria-current={o ? 'page' : undefined}><Ic n={n[2]} /><span>{n[1]}</span><Cnt n={n[3]} /></A>; })}</nav></>;
}

/** The dialog keeps the keyboard inside, closes with Escape, and gives the focus back. */
export function Sheet() {
  const { sheet } = useStore(), box = useRef<HTMLDivElement>(null), n = sheet?.n;
  useEffect(() => { if (!n) return; const b = box.current!; if (!b.contains(document.activeElement)) b.querySelector<HTMLElement>('.ib')?.focus({ preventScroll: true }); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { closeSheet(); return; } if (e.key !== 'Tab') return; const l = [...b.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea')].filter(x => x.offsetParent); if (!l.length) return; const f = document.activeElement; if (e.shiftKey && f === l[0]) { e.preventDefault(); l.at(-1)!.focus(); } else if (!e.shiftKey && f === l.at(-1)) { e.preventDefault(); l[0].focus(); } else if (!b.contains(f)) { e.preventDefault(); l[0].focus(); } }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key); }, [n]);
  return sheet ? <><div className="shade" onClick={closeSheet} /><div ref={box} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sht"><header><h2 id="sht">{sheet.title}</h2><Ib icon="x" label={T('Close', 'बंद करें')} act={closeSheet} /></header><div className="shb" key={n}>{sheet.body}</div></div></> : null;
}
export const Toast = () => { const { toast } = useStore(), last = useRef(''); if (toast) last.current = toast.t; return <div className={'tst' + (toast ? ' on' : '') + (toast?.bad ? ' bad' : '')} role={toast?.bad ? 'alert' : 'status'} aria-live={toast?.bad ? 'assertive' : 'polite'}>{toast ? toast.t : last.current}</div>; };
const Banner = () => { const { banner: b } = useStore(); return <div className={'bnr dv' + (b ? ' on' : '')} role="status">{b && <button type="button" onClick={() => { hideBanner(); go('/' + b.route); void api('POST', 'notifs/read', { id: b.id }).catch(() => { }); }}><WFace w={b.by} s={40} /><span><b>{byline(b.by)}</b><br />{b.text}</span></button>}</div>; };
const mq = '(max-width: 759px)', sub = (f: () => void) => { const m = matchMedia(mq); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, no = () => () => { };
export const useNarrow = () => useSyncExternalStore(sub, () => matchMedia(mq).matches, () => false), useMounted = () => useSyncExternalStore(no, () => true, () => false);
const Stage = ({ children, open }: { children: ReactNode; open?: boolean }) => { const { sheet } = useStore(); return <div className="host"><div className={'dv enter' + (sheet ? ' shin' : '')} lang={LG}>{open !== false && <a href="#main" className="skip" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{T('Skip to the page', 'सीधे पेज पर जाएँ')}</a>}{children}<Sheet /></div><Banner /><Toast /></div>; };

export interface Boot { cfg: Cfg; lang: Lang; me: MeData | null }
export function App({ cfg, lang, me }: Boot) {
  S.cfg = cfg; setLG(lang); const path = usePathname(), here = useMounted();
  if (!me) return <Stage open={false}><div className="scr"><main id="main" tabIndex={-1}>{path === '/register' ? <Register /> : path === '/forgot' ? <Forgot /> : <Join0 path={path} />}</main></div></Stage>;
  if (!here) return <div className="host"><div className="dv"><Loading /></div></div>; // private pages are drawn only in this browser
  const j = /^\/join\/([\w-]+)$/.exec(path); if (j) return <Stage open={false}><div className="scr"><main id="main" tabIndex={-1}><Join token={j[1]} /></main></div></Stage>;
  return <Inside me={me} path={path} />;
}
const Join0 = ({ path }: { path: string }) => { const j = /^\/join\/([\w-]+)$/.exec(path); useSaved(); return j ? <Join token={j[1]} /> : <Land />; };
/** A message that must survive a page load, for example why the login was closed. */
function useSaved() { useEffect(() => { try { const t = sessionStorage.getItem('say'); if (t) { sessionStorage.removeItem('say'); setTimeout(() => say(t, true), 300); } } catch { /* private window */ } }, []); }
const scrolls = new Map<string, number>();
function Inside({ me: first, path }: { me: MeData; path: string }) {
  const [once] = useState(() => { if (!peekData('me')) seed('me', first); S.me = first; loadCmp(); return true; }), m = useApi<MeData>('me').data || first, narrow = useNarrow(), P = page(path), last = useRef(path), seen = useRef(-1); S.me = m; S.narrow = narrow; useSaved(); void once;
  useEffect(() => { whenPremium(openPremium); whenLoggedOut(e => { try { sessionStorage.setItem('say', words(e)); } catch { /* private window */ } forget(); location.href = '/'; }); addEventListener('popstate', popped); return () => removeEventListener('popstate', popped); }, []);
  useEffect(() => startLive(first.v, async () => { // something changed: show the newest message as a banner, unless it is already on the screen
    const n = await api<Awaited<ReturnType<typeof notifF>>>('GET', 'notifs').catch(() => null), x = n?.list.find(y => !y.read); if (!x || x.id <= seen.current || Date.now() - x.t > 90e3) return; seen.current = x.id; if (x.route.startsWith('chat/') && ('/' + x.route) === location.pathname) return;
    showBanner({ id: x.id, by: x.by, text: notifText(x.kind, x.data, LG === 'hi'), route: x.route });
  }), []); // eslint-disable-line
  const title = `${m.badge.chat + m.badge.in > 0 ? `(${m.badge.chat + m.badge.in}) ` : ''}${P.t} | ${S.cfg.brand}`;
  useEffect(() => { const f = () => { if (document.title !== title) document.title = title; }; f(); const o = new MutationObserver(f); o.observe(document.head, { childList: true, subtree: true, characterData: true }); return () => o.disconnect(); }, [title]); // the framework writes its own title a little later
  useEffect(() => { const s = document.querySelector('.scr'); if (!s) return; const f = () => { scrolls.set(path, s.scrollTop); }; s.addEventListener('scroll', f, { passive: true }); return () => s.removeEventListener('scroll', f); }, [path, narrow]);
  useLayoutEffect(() => { if (last.current === path) return; const s = document.querySelector('.scr'), y = pop.is ? scrolls.get(path) || 0 : 0; last.current = path; if (s) { s.scrollTop = y; if (y) requestAnimationFrame(() => { s.scrollTop = y; }); } document.getElementById('main')?.focus({ preventScroll: true }); }, [path]);
  const F = narrow ? Phone : Web; return <Stage><F m={m} k={P.k}>{P.el}</F><CompareBar k={P.k} /></Stage>;
}
/** /s/… and /p/…: one profile without a login. */
export function PublicApp({ cfg, lang, p }: { cfg: Cfg; lang: Lang; p: Public }) { S.cfg = cfg; setLG(lang); return <Stage open={false}><div className="scr"><main id="main" tabIndex={-1} className="pg"><div className="row sp"><Brand s={36} /><LangBtn /></div><PublicPage p={p} /><LegalLinks /></main></div></Stage>; }
