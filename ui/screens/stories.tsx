/* Success stories: the public list and the form for members. */
import { useState } from 'react';
import type { Story } from '../../server/data/support.ts';
import { api, useApi } from '../api.ts';
import { Ic, Logo } from '../icons.tsx';
import { T } from '../lang.ts';
import { S, say } from '../store.ts';
import { Area, Btn, Empty, Head, Img, Inp, pickFiles, Ready, shrink } from '../parts.tsx';
export const StoryRow = ({ s }: { s: Story }) => <article className="box sto">{s.pic ? <Img src={s.pic} alt={s.names} /> : <span className="stl"><Logo s={64} /></span>}<div><h3>{s.names}</h3><p className="mut">{s.place}</p><p className="pre">{s.text}</p></div></article>;
export function Stories() {
  const r = useApi<Story[]>('stories'), Z = { names: '', place: '', text: '' }, [f, set] = useState(Z), [pic, sp] = useState<{ b: Blob; u: string } | null>(null), [sent, ss] = useState(false);
  const send = async () => {
    if (f.names.trim().length < 3 || f.place.trim().length < 2 || f.text.trim().length < 20) { say(T('Please fill in all three. Two or three sentences are enough.', 'तीनों जगह भरें। दो-तीन वाक्य काफ़ी हैं।'), true); return; }
    const d = new FormData(); d.set('names', f.names.trim()); d.set('place', f.place.trim()); d.set('text', f.text.trim()); if (pic) d.set('photo', pic.b, 'photo.jpg'); await api('POST', 'stories', d); set(Z); sp(null); ss(true);
  };
  return <><Head t={T('Success stories', 'सफल रिश्ते')} d={T(`Couples who met on ${S.cfg.brand}.`, `जो ${S.cfg.brand} पर मिले।`)} /><Ready of={r}>{l => l.length ? <div className="stories">{l.map(s => <StoryRow key={s.id} s={s} />)}</div> : <Empty t={T('The first story could be yours', 'पहली कहानी आपकी हो सकती है')} d={T('Stories appear here after our team has checked them.', 'हमारी टीम की जाँच के बाद कहानी यहाँ दिखेगी।')} />}</Ready>
    <div className="box"><h3>{T('Share your story', 'अपनी कहानी बताएँ')}</h3>{sent ? <p className="st"><Ic n="check" /> {T('Thank you! Our team will read it and publish it.', 'धन्यवाद! हमारी टीम पढ़कर छापेगी।')}</p> : <><div className="grid2"><Inp label={T('Your names', 'आप दोनों के नाम')} max={120} v={f.names} set={names => set({ ...f, names })} /><Inp label={T('City and wedding date', 'शहर और शादी की तारीख़')} max={120} v={f.place} set={place => set({ ...f, place })} /></div><Area label={T('What happened?', 'कैसे मिले?')} max={3000} v={f.text} set={text => set({ ...f, text })} />
      <div className="acts"><Btn icon="camera" act={async () => { const [x] = await pickFiles(false); if (x) { const b = await shrink(x); sp({ b, u: URL.createObjectURL(b) }); } }}>{pic ? T('Change photo', 'फ़ोटो बदलें') : T('Add a photo (optional)', 'फ़ोटो जोड़ें (ज़रूरी नहीं)')}</Btn><Btn cls="pri" icon="heart" act={send}>{T('Share story', 'कहानी भेजें')}</Btn></div>{pic && <img className="stp" src={pic.u} alt="" />}<p className="mut sm">{T('Both of you should agree. Everyone can read it, also without a login.', 'आप दोनों की सहमति हो। इसे बिना लॉगिन के भी सब पढ़ सकते हैं।')}</p></>}</div></>;
}
