/* Terms, privacy and refund rules in English and Hindi. A lawyer should read them once before the site goes live. */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Logo } from '../../../ui/icons.tsx';
import { look } from '../../../server/pages.ts';
/** Named in the privacy policy, so it must be the place where this copy really runs. */
const [HOST, HOST_HI] = process.env.VERCEL ? ['Vercel (server), TiDB Cloud (database and files)', 'Vercel (सर्वर), TiDB Cloud (डेटाबेस और फ़ाइलें)'] : ['Hostinger (server, database and email)', 'Hostinger (सर्वर, डेटाबेस और ईमेल)'];
type C = Awaited<ReturnType<typeof look>>['cfg']; type Sec = [string, string[]]; type Doc = { t: string; s: Sec[] };
const rs = (n: number) => '₹' + n.toLocaleString('en-IN'), reach = (c: C, hi: boolean) => [c.support && (hi ? `ईमेल: ${c.support}` : `Email: ${c.support}`), c.helpline && (hi ? `फ़ोन: ${c.helpline} (${c.hours_hi})` : `Phone: ${c.helpline} (${c.hours})`), hi ? 'लॉगिन के बाद: मदद पेज से संदेश भेजें।' : 'After login: send a message from the Help page.'].filter(Boolean) as string[];
const DOCS: Record<string, (c: C) => { en: Doc; hi: Doc }> = {
  terms: c => ({
    en: { t: 'Terms of use', s: [
      ['What this site is for', [`${c.brand} is only for finding a life partner${c.community ? ` in the ${c.community} community` : ''}. ${c.community ? '' : 'Families of every religion and community are welcome. '}It is not for dating, business or advertising.`, 'We introduce families to each other. We do not arrange marriages and we do not promise a match.']],
      ['Who may join', ['A bride must be at least 18 years old and a groom at least 21, and free to marry under Indian law.', 'Parents, brothers, sisters and relatives may create and use the profile only if the bride or groom agrees. The bride or groom always gives the final yes.', 'One person may have only one profile.']],
      ['True details', ['Name, age, marital status, education, work, income and photos must be true and recent. Use only photos of the bride or groom, or of the family with their consent.', 'Our team checks every new profile and photo. This check is not a full background check.']],
      ['Check for yourself before you decide', ['Please confirm identity, family, work, income, health and earlier marriages yourself before you agree to a marriage.', 'Meet first in a public place or with both families.', 'Never send money to anyone you met here. We never call to ask for money, an OTP or a password.']],
      ['What is not allowed', ['Asking for money, dowry or gifts, threats, insults, indecent messages or photos, false names, copying profiles, or sharing another family’s details outside the site.', 'Dowry is a crime in India.']],
      ['What we may do', ['We may send a profile back, hide it, suspend it or close it when these terms are broken or when a report looks true.', 'When the law asks us to, we give information to the police or a court.']],
      ['Our responsibility', ['Members write their own profiles and messages, and they are responsible for them. As far as the law allows, we are not liable for what members do outside the site.', 'Indian law applies to these terms.']]] },
    hi: { t: 'उपयोग के नियम', s: [
      ['यह साइट किसलिए है', [`${c.brand} सिर्फ़ ${c.community ? (c.community === 'Maheshwari' ? 'माहेश्वरी' : c.community) + ' समाज में ' : ''}जीवनसाथी खोजने के लिए है।${c.community ? '' : ' हर धर्म और हर समाज के परिवारों का स्वागत है।'} यह डेटिंग, कारोबार या विज्ञापन के लिए नहीं है।`, 'हम परिवारों को आपस में मिलाते हैं। हम शादी तय नहीं करते और रिश्ता मिलने का वादा नहीं करते।']],
      ['कौन जुड़ सकता है', ['वधू की उम्र कम से कम 18 और वर की कम से कम 21 साल हो, और भारतीय क़ानून के हिसाब से वे विवाह कर सकते हों।', 'माता-पिता, भाई, बहन और रिश्तेदार प्रोफ़ाइल तभी बनाएँ या चलाएँ जब वर या वधू राज़ी हों। आख़िरी हाँ हमेशा वर या वधू की होती है।', 'एक व्यक्ति का एक ही प्रोफ़ाइल हो सकता है।']],
      ['सही जानकारी', ['नाम, उम्र, वैवाहिक स्थिति, पढ़ाई, काम, आय और फ़ोटो सच्चे और नए हों। फ़ोटो सिर्फ़ वर या वधू की हो, या सहमति से परिवार की।', 'हमारी टीम हर नया प्रोफ़ाइल और फ़ोटो देखती है। यह पूरी छानबीन नहीं है।']],
      ['फ़ैसले से पहले ख़ुद जाँच करें', ['विवाह के लिए हाँ करने से पहले पहचान, परिवार, काम, आय, सेहत और पिछले विवाह की जाँच ख़ुद करें।', 'पहली बार किसी सार्वजनिक जगह पर या दोनों परिवारों के साथ मिलें।', 'यहाँ मिले किसी भी व्यक्ति को पैसे न भेजें। हम कभी पैसे, ओटीपी या पासवर्ड माँगने के लिए फ़ोन नहीं करते।']],
      ['क्या मना है', ['पैसे, दहेज या तोहफ़े माँगना, धमकी, अपमान, अश्लील संदेश या फ़ोटो, झूठा नाम, प्रोफ़ाइल की नक़ल, या दूसरे परिवार की जानकारी बाहर देना।', 'भारत में दहेज लेना-देना अपराध है।']],
      ['हम क्या कर सकते हैं', ['नियम टूटने पर या शिकायत सही लगने पर हम प्रोफ़ाइल वापस भेज सकते हैं, छिपा सकते हैं, रोक सकते हैं या बंद कर सकते हैं।', 'क़ानून के कहने पर हम पुलिस या अदालत को जानकारी देते हैं।']],
      ['हमारी ज़िम्मेदारी', ['सदस्य अपने प्रोफ़ाइल और संदेश ख़ुद लिखते हैं और उसके लिए ख़ुद ज़िम्मेदार हैं। क़ानून जहाँ तक इजाज़त देता है, साइट के बाहर सदस्यों के काम के लिए हम ज़िम्मेदार नहीं हैं।', 'इन नियमों पर भारतीय क़ानून लागू होता है।']]] },
  }),
  privacy: c => ({
    en: { t: 'Privacy policy', s: [
      ['What we keep', ['Your name, relation, mobile number, email if you give it, and your password in a scrambled form that nobody can read.', 'The profile: birth details, religion and community if you give them, family, education, work, income, photos, partner wishes and, if you upload it, the biodata file.', 'Interests, messages, voice notes, meetings, notes, opinions and reports.', 'For Premium: amount, date and payment number. Card and UPI details go only to Razorpay, never to us.', 'For safety: the time, browser and internet address of a login.']],
      ['Who sees what', ['Members with an approved profile see your profile the way you chose in Settings: name, photos, contact number and who can see the profile at all.', 'Photos you keep private are shown only to families you connected with or allowed.', 'Every message shows who wrote it. A personal chat is seen only by the two people in it. A chat with a family is seen by the parents and relatives who have a login there, not by the bride or groom whose family it is.', 'Our staff check profiles, photos and reports. They cannot open chats or the photos and files sent in them.', 'If you allow search engines in Settings, a short page without surname, photo of other people or phone number can be found on Google. This is off until you switch it on.']],
      ['Who helps us run the site', [`${HOST}, MSG91 (SMS), Razorpay (payments), and your browser maker (notifications, if you allow them). They get only what that job needs.`, 'We do not sell your details and we show no advertisements.']],
      ['Cookies', ['One cookie keeps you logged in and one remembers the language. There are no advertising or tracking cookies.']],
      ['How long we keep it', ['Until you delete the profile. Any time: Settings, then Delete account. The profile, photos, chats and files are removed at once and cannot be brought back. Payment records stay as long as tax law needs them. Backups are overwritten later.', 'A profile whose bride or groom never joined within 21 days can be removed by us.']],
      ['Your rights', ['You can see and correct your details, get your biodata as a PDF, take back your consent and delete everything, all from the site.', 'The bride or groom can remove family logins, or take over the profile alone, at any time.']],
      ['Questions or complaints', reach(c, false)],
      ['Place names', ['The list of cities comes from GeoNames (geonames.org), used under the Creative Commons Attribution 4.0 licence.']]] },
    hi: { t: 'निजता नीति', s: [
      ['हम क्या रखते हैं', ['आपका नाम, रिश्ता, मोबाइल नंबर, ईमेल अगर आपने दिया, और पासवर्ड ऐसे रूप में जिसे कोई पढ़ नहीं सकता।', 'प्रोफ़ाइल: जन्म की जानकारी, धर्म और समाज (अगर आपने बताया), परिवार, पढ़ाई, काम, आय, फ़ोटो, कैसा रिश्ता चाहिए, और बायोडाटा फ़ाइल अगर आपने डाली।', 'इंटरेस्ट, संदेश, वॉइस नोट, मुलाक़ात, नोट, राय और शिकायतें।', 'प्रीमियम के लिए: रक़म, तारीख़ और भुगतान नंबर। कार्ड और यूपीआई की जानकारी सिर्फ़ Razorpay के पास जाती है, हमारे पास नहीं।', 'सुरक्षा के लिए: लॉगिन का समय, ब्राउज़र और इंटरनेट पता।']],
      ['किसे क्या दिखता है', ['स्वीकृत प्रोफ़ाइल वाले सदस्य आपका प्रोफ़ाइल वैसे देखते हैं जैसे आपने सेटिंग में चुना: नाम, फ़ोटो, संपर्क नंबर, और प्रोफ़ाइल किसे दिखे।', 'निजी रखी फ़ोटो सिर्फ़ उन परिवारों को दिखती है जिनसे आप जुड़े हैं या जिन्हें आपने अनुमति दी।', 'हर संदेश पर लिखने वाले का नाम दिखता है। परिवार की चैट आपका अपना परिवार पढ़ सकता है। स्वयं की चैट सिर्फ़ उन दोनों को दिखती है।', 'हमारी टीम प्रोफ़ाइल, फ़ोटो और शिकायतें देखती है। वह निजी चैट नहीं खोल सकती।', 'अगर आप सेटिंग में सर्च इंजन को अनुमति दें तो बिना उपनाम, दूसरों की फ़ोटो या फ़ोन नंबर का एक छोटा पेज Google पर मिल सकता है। चालू करने तक यह बंद रहता है।']],
      ['साइट चलाने में कौन मदद करता है', [`${HOST_HI}, MSG91 (SMS), Razorpay (भुगतान), और आपके ब्राउज़र की कंपनी (सूचनाएँ, अगर आप अनुमति दें)। इन्हें सिर्फ़ उस काम जितनी जानकारी मिलती है।`, 'हम आपकी जानकारी नहीं बेचते और विज्ञापन नहीं दिखाते।']],
      ['कुकी', ['एक कुकी आपको लॉगिन रखती है और एक भाषा याद रखती है। विज्ञापन या पीछा करने वाली कोई कुकी नहीं है।']],
      ['कब तक रखते हैं', ['जब तक आप प्रोफ़ाइल न हटाएँ। कभी भी: सेटिंग, फिर अकाउंट हटाएँ। प्रोफ़ाइल, फ़ोटो, चैट और फ़ाइलें तुरंत हट जाती हैं और वापस नहीं आतीं। भुगतान का रिकॉर्ड टैक्स क़ानून जितने समय रहता है। बैकअप बाद में मिट जाते हैं।', 'जिस प्रोफ़ाइल के वर या वधू 21 दिन तक न जुड़ें, उसे हम हटा सकते हैं।']],
      ['आपके अधिकार', ['आप साइट से ही अपनी जानकारी देख और सुधार सकते हैं, बायोडाटा PDF ले सकते हैं, सहमति वापस ले सकते हैं और सब कुछ हटा सकते हैं।', 'वर या वधू कभी भी परिवार के लॉगिन हटा सकते हैं या प्रोफ़ाइल अकेले चला सकते हैं।']],
      ['सवाल या शिकायत', reach(c, true)],
      ['जगहों के नाम', ['शहरों की सूची GeoNames (geonames.org) से ली गई है, Creative Commons Attribution 4.0 लाइसेंस के तहत।']]] },
  }),
  refund: c => ({
    en: { t: 'Payment and refunds', s: [
      ['The plan', [`There is one plan, Premium. It costs ${rs(c.price)} including tax and runs for one year. One payment covers the bride or groom and the whole family on that profile.`, 'It does not renew by itself. Nothing is taken again without you.']],
      ['When you get your money back', ['You paid twice, or money was taken but Premium did not start: the full amount comes back.', 'You ask within 7 days of paying and have not opened any contact number: the full amount comes back.', 'We suspended the profile because the terms were broken: there is no refund.']],
      ['How long it takes', ['Write to us with your Profile ID. After we approve, the money goes back to the same card, bank or UPI, usually in 5 to 7 working days. Premium then ends.']],
      ['Contact', reach(c, false)]] },
    hi: { t: 'भुगतान और पैसे वापसी', s: [
      ['प्लान', [`एक ही प्लान है, प्रीमियम। इसकी क़ीमत टैक्स सहित ${rs(c.price)} है और यह एक साल चलता है। एक भुगतान में वर या वधू और उस प्रोफ़ाइल का पूरा परिवार शामिल है।`, 'यह अपने आप दोबारा शुरू नहीं होता। आपके बिना दोबारा पैसे नहीं कटते।']],
      ['पैसे कब वापस मिलते हैं', ['आपने दो बार भुगतान किया, या पैसे कटे पर प्रीमियम शुरू नहीं हुआ: पूरी रक़म वापस।', 'भुगतान के 7 दिन के अंदर कहें और कोई संपर्क नंबर न खोला हो: पूरी रक़म वापस।', 'नियम तोड़ने पर हमने प्रोफ़ाइल रोका हो: पैसे वापस नहीं होंगे।']],
      ['कितना समय लगता है', ['अपने प्रोफ़ाइल आईडी के साथ हमें लिखें। हमारी मंज़ूरी के बाद पैसे उसी कार्ड, बैंक या यूपीआई में आते हैं, आम तौर पर 5 से 7 कामकाजी दिन में। इसके बाद प्रीमियम बंद हो जाता है।']],
      ['संपर्क', reach(c, true)]] },
  }),
};
type P = { params: Promise<{ doc: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { cfg, lang } = await look(), k = (await params).doc, d = Object.hasOwn(DOCS, k) ? DOCS[k] : null; return d ? { title: d(cfg)[lang].t, robots: { index: true, follow: true } } : {}; }
export default async function Page({ params }: P) {
  const { cfg, lang } = await look(), k = (await params).doc; if (!Object.hasOwn(DOCS, k)) notFound(); const d = DOCS[k](cfg)[lang], hi = lang === 'hi';
  return <div className="host"><div className="dv" lang={lang}><div className="scr"><main id="main" className="pg docs"><header className="row sp"><a className="lg" href="/"><Logo s={36} /><b>{cfg.brand}</b></a><a className="btn" href="/">{hi ? 'होम' : 'Home'}</a></header><article className="card"><h1>{d.t}</h1>{d.s.map(s => <section key={s[0]}><h2>{s[0]}</h2><ul>{s[1].map(x => <li key={x}>{x}</li>)}</ul></section>)}</article><p className="mut sm legal"><a href="/legal/terms">{hi ? 'नियम' : 'Terms'}</a><a href="/legal/privacy">{hi ? 'निजता' : 'Privacy'}</a><a href="/legal/refund">{hi ? 'पैसे वापसी' : 'Refunds'}</a></p></main></div></div></div>;
}
