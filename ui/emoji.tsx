/* The emoji window: every emoji this device can draw, with search in English, Hindi and Hinglish, and the ones used last.
   The list is loaded only when the window opens. It is made from Emojibase (MIT licence) and holds no pictures. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ic } from './icons.tsx';
import { LG, T } from './lang.ts';

/** One to a few emoji and nothing else are shown large. */
export const onlyEmoji = (x: string) => x.length < 24 && /[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}]/u.test(x) && !/[^\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1f1e6}-\u{1f1ff}\u{e0020}-\u{e007f}\u200d\ufe0f\s]/u.test(x);
/** The answers offered first when somebody reacts to a message. */
export const FAST = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface E { e: string; tone: boolean; name: string; words: string }
type List = E[][];
/** Can this device draw it? Unknown emoji come out as an empty box in the colour of the text, flags on Windows as two letters. */
function drawer() {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); if (!c) return () => true; c.canvas.width = c.canvas.height = 24; c.font = '18px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textBaseline = 'top'; const one = c.measureText('😀').width;
  return (e: string) => { if (c.measureText(e).width > one * 1.4) return false; c.clearRect(0, 0, 24, 24); c.fillText(e, 0, 2); const d = c.getImageData(0, 0, 24, 24).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && (Math.abs(d[i] - d[i + 1]) > 12 || Math.abs(d[i + 1] - d[i + 2]) > 12)) return true; return false; };
}
let list: Promise<List> | null = null;
const load = () => list ||= import('./emoji-data.json').then(m => {
  const can = drawer(), flags = can('🇮🇳');
  return (m.default as string[]).map(g => g.split('\n').flatMap((l): E[] => { const [e, how, en, hi, more] = l.split('\t'); if (how.includes('n') ? !can(e) : how.includes('f') && !flags) return []; return [{ e, tone: how.includes('t'), name: LG === 'hi' ? hi : en, words: ` ${en} ${hi} ${more}`.toLowerCase() }]; }));
}).catch(x => { list = null; throw x; });

const TONES = ['', '🏻', '🏼', '🏽', '🏾', '🏿'], toned = (x: E, t: number) => { if (!t || !x.tone) return x.e; const [a, ...r] = [...x.e]; return a + TONES[t] + (r[0] === '\ufe0f' ? r.slice(1) : r).join(''); };
const mem = { get: (): { last: string[]; tone: number } => { try { const x = JSON.parse(localStorage.getItem('emoji') || ''); return { last: Array.isArray(x.last) ? x.last.filter((e: unknown) => typeof e === 'string').slice(0, 27) : [], tone: TONES[x.tone] ? x.tone : 0 }; } catch { return { last: [], tone: 0 }; } }, set: (x: { last: string[]; tone: number }) => { try { localStorage.setItem('emoji', JSON.stringify(x)); } catch { /* private window */ } } };

export function EmojiBox({ pick, close, react }: { pick: (e: string) => void; close: () => void; react?: boolean }) {
  const G: [string, string][] = [['🕘', T('Used last', 'हाल के')], ['😀', T('Smileys and people', 'चेहरे और लोग')], ['🐻', T('Animals and nature', 'जानवर और प्रकृति')], ['🍔', T('Food and drink', 'खाना और पीना')], ['⚽', T('Activities', 'खेल और उत्सव')], ['🚗', T('Travel and places', 'यात्रा और जगहें')], ['💡', T('Objects', 'चीज़ें')], ['❤️', T('Hearts and symbols', 'दिल और चिन्ह')], ['🏁', T('Flags', 'झंडे')]];
  const [d, sd] = useState<List | null>(null), [bad, sb] = useState(false), [m, sm] = useState(mem.get), [q, sq] = useState(''), [g, sg] = useState(() => mem.get().last.length ? 0 : 1), body = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null);
  const get = () => { sb(false); load().then(sd, () => sb(true)); }; useEffect(get, []);
  useEffect(() => { if (!matchMedia('(pointer:coarse)').matches) inp.current?.focus({ preventScroll: true }); }, []); // on a phone the keyboard stays away until the search is tapped
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  useEffect(() => { body.current?.scrollTo(0, 0); }, [g, q]);
  const hits = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!d || !w.length) return null; const all = d.flat().filter(x => w.every(y => x.words.includes(' ' + y))), first = (x: E) => x.words.startsWith(' ' + w[0]) ? 0 : 1; return all.sort((a, b) => first(a) - first(b)).slice(0, 180); }, [d, q]);
  const take = (e: string) => { const n = { ...m, last: [e, ...m.last.filter(x => x !== e)].slice(0, 27) }; mem.set(n); if (g !== 0) sm(n); pick(e); }; // the row of last ones does not move under the finger
  const grid = (l: { e: string; name?: string }[]) => <div className="emg">{l.map(x => <button key={x.e} type="button" data-e={x.e} title={x.name} aria-label={x.name || x.e}>{x.e}</button>)}</div>, part = (n: number) => grid((d?.[n - 1] || []).map(x => ({ e: toned(x, m.tone), name: x.name })));
  return <div className="emo" role="dialog" aria-label={react ? T('Choose a reaction', 'रिएक्शन चुनें') : T('Emoji', 'इमोजी')}>
    <header><label><Ic n="search" /><input ref={inp} value={q} onChange={e => sq(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (hits?.length) take(toned(hits[0], m.tone)); } }} maxLength={40} placeholder={react ? T('Choose a reaction', 'रिएक्शन चुनें') : T('Search emoji', 'इमोजी खोजें')} aria-label={T('Search emoji', 'इमोजी खोजें')} /></label><button type="button" className="ib" onClick={close} aria-label={T('Close emoji', 'इमोजी बंद करें')}><Ic n="x" /></button></header>
    {!q && <nav>{G.map(([e, t], i) => (i || m.last.length > 0) && (i < 8 || !d || d[7].length > 0) && <button key={e} type="button" className={g === i ? 'on' : ''} aria-pressed={g === i} aria-label={t} title={t} onClick={() => sg(i)}>{e}</button>)}</nav>}
    <div className="emb0" ref={body} onClick={e => { const x = (e.target as HTMLElement).closest<HTMLElement>('[data-e]')?.dataset.e; if (x) take(x); }}>
      {bad ? <p>{T('The emoji did not load.', 'इमोजी नहीं खुले।')} <button type="button" className="lk" onClick={get}>{T('Try again', 'फिर कोशिश करें')}</button></p> : !d ? <p role="status">{T('Loading', 'खुल रहा है')}</p>
        : hits ? hits.length ? grid(hits.map(x => ({ e: toned(x, m.tone), name: x.name }))) : <p role="status">{T('Nothing found. Try another word.', 'कुछ नहीं मिला। दूसरा शब्द लिखें।')}</p>
        : <>{!g && <><h4>{G[0][1]}</h4>{grid(m.last.map(e => ({ e })))}</>}<h4>{G[g || 1][1]}{g < 2 && <span className="tones" role="group" aria-label={T('Skin colour', 'त्वचा का रंग')}>{TONES.map((t, i) => <button key={i} type="button" className={m.tone === i ? 'on' : ''} aria-pressed={m.tone === i} aria-label={T(`Skin colour ${i + 1} of 6`, `त्वचा का रंग ${i + 1}, कुल 6`)} onClick={() => { const n = { ...m, tone: i }; mem.set({ ...mem.get(), tone: i }); sm(n); }}>{'✋' + t}</button>)}</span>}</h4>{part(g || 1)}</>}</div></div>;
}
