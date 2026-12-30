/* One place for the words of every notification: website, app, email and browser alerts all use it. */
export type NData = Record<string, string | number | undefined>;
const V = { yes: ['Yes', 'हाँ'], maybe: ['Thinking', 'सोच रहे'], no: ['No', 'नहीं'] } as Record<string, string[]>;
export function notifText(kind: string, d: NData, hi: boolean): string {
  const n = String(d.n ?? ''), t = (a: string, b: string) => hi ? b : a;
  switch (kind) {
    case 'in': return n ? t(`sent an interest for ${n}`, `ने ${n} के लिए रिश्ता भेजा`) : t('sent an interest', 'ने रिश्ता भेजा');
    case 'out': return t(`sent an interest to ${n}`, `ने ${n} को रिश्ता भेजा`);
    case 'remind': return t('sent a reminder about the interest', 'ने रिश्ते की याद दिलाई');
    case 'reminded': return t(`reminded ${n}`, `ने ${n} को याद दिलाया`);
    case 'cancelled': return t(`cancelled the interest to ${n}`, `ने ${n} को भेजा रिश्ता वापस लिया`);
    case 'needok': return t(`said yes to ${n}. Your OK is needed.`, `ने ${n} को हाँ कहा। आपकी हाँ बाकी है।`);
    case 'waits': return t(`said yes to ${n}, waiting for ${d.kid}`, `ने ${n} को हाँ कहा, ${d.kid} की हाँ बाकी है`);
    case 'yes_in': return t('accepted your interest', 'ने आपका रिश्ता स्वीकार किया');
    case 'no_in': return t('declined your interest', 'ने मना कर दिया');
    case 'yes': return t(`accepted ${n}`, `ने ${n} को स्वीकार किया`);
    case 'no': return t(`declined ${n}`, `ने ${n} को मना किया`);
    case 'view': return t('viewed your profile', 'ने आपका प्रोफ़ाइल देखा');
    case 'viewx': return Number(d.c) > 1 ? t(`${d.c} more people viewed your profile. See who with Premium.`, `${d.c} और लोगों ने आपका प्रोफ़ाइल देखा। किसने, यह प्रीमियम में दिखेगा।`) : t('One more person viewed your profile. See who with Premium.', 'एक और व्यक्ति ने आपका प्रोफ़ाइल देखा। किसने, यह प्रीमियम में दिखेगा।');
    case 'short': return t(`shortlisted ${n}`, `ने ${n} को चुना`);
    case 'vote': return t(`said “${V[String(d.v)]?.[0]}” for ${n}`, `ने ${n} के लिए “${V[String(d.v)]?.[1]}” कहा`);
    case 'note': return t(`added a note on ${n}`, `ने ${n} पर नोट लिखा`);
    case 'msg': return Number(d.c) > 1 ? t(`wrote ${d.c} messages: ${d.text}`, `ने ${d.c} संदेश लिखे: ${d.text}`) : t(`wrote: ${d.text}`, `ने लिखा: ${d.text}`);
    case 'voice': return t('sent a voice note', 'ने आवाज़ संदेश भेजा');
    case 'file': return d.pic ? t('sent a photo', 'ने फ़ोटो भेजी') : t('sent a file', 'ने फ़ाइल भेजी');
    case 'ask_birth': return t('asked for the time and place of birth, to match the kundali', 'ने कुंडली मिलान के लिए जन्म का समय और स्थान माँगा');
    case 'birth_add': return t('added the birth details. See your kundali match.', 'ने जन्म की जानकारी भरी। कुंडली मिलान देखें।');
    case 'ask_photo': return t('asked for a photo', 'ने फ़ोटो माँगी');
    case 'shared': return t('shared their contact number with you', 'ने अपना नंबर आपको दिया');
    case 'joined': return t('joined the profile with their own login', 'अपने लॉगिन से जुड़ गए');
    case 'solo': return t('now uses the profile alone', 'अब यह प्रोफ़ाइल अकेले चलाते हैं');
    case 'open': return t('opened the profile for the family', 'ने प्रोफ़ाइल परिवार के लिए खोला');
    case 'edit': return t('updated the profile', 'ने प्रोफ़ाइल बदला');
    case 'crit': return t('changed the partner criteria', 'ने पसंद बदली');
    case 'photo_got': return n ? t(`added a photo to the profile of ${n}. You asked for it.`, `ने ${n} के प्रोफ़ाइल में फ़ोटो जोड़ी। आपने माँगी थी।`) : t('added the photo you asked for', 'ने आपकी माँगी हुई फ़ोटो जोड़ी');
    case 'photo_add': return t('added a photo', 'ने फ़ोटो जोड़ी');
    case 'photo_team': return t('added a photo to your profile. You can remove it any time.', 'ने आपके प्रोफ़ाइल में फ़ोटो जोड़ी। आप इसे कभी भी हटा सकते हैं।');
    case 'photo_ok': return t('approved your new photo', 'ने आपकी नई फ़ोटो मंज़ूर की');
    case 'photo_no': return t('could not approve your new photo. Please upload one with only your face.', 'आपकी नई फ़ोटो मंज़ूर नहीं कर सकी। सिर्फ़ अपने चेहरे वाली फ़ोटो डालें।');
    case 'live': return t('approved your profile. All profiles are open for you now, and other families can see yours.', 'ने आपका प्रोफ़ाइल मंज़ूर किया। अब आपके लिए सब प्रोफ़ाइल खुल गए हैं, और दूसरे परिवार आपका देख सकते हैं।');
    case 'sent_back': return t(`sent your profile back. ${d.text || 'Please check the details.'}`, `ने आपका प्रोफ़ाइल वापस भेजा। ${d.text || 'कृपया जानकारी जाँचें।'}`);
    case 'warn': return t('sent you a warning about your messages. Please read the rules.', 'ने आपके संदेशों पर चेतावनी दी है। कृपया नियम पढ़ें।');
    case 'report_done': return t(`checked your report about ${n}. Thank you.`, `ने ${n} की शिकायत जाँच ली। धन्यवाद।`);
    case 'reply': return t(`replied: ${d.text}`, `ने जवाब दिया: ${d.text}`);
    case 'news': return `${d.title}. ${d.text}`;
    case 'prem_on': return t(`Premium is on till ${d.till}, for the whole family`, `प्रीमियम ${d.till} तक चालू है, पूरे परिवार के लिए`);
    case 'prem_off': return t('switched off Premium', 'ने प्रीमियम बंद किया');
    case 'prem_end': return t(`Premium ends on ${d.till}. It never renews by itself.`, `प्रीमियम ${d.till} को ख़त्म होगा। यह अपने आप नहीं बढ़ता।`);
    case 'bonus': return t('Your profile is 100% complete. One month of Premium is free for you.', 'आपका प्रोफ़ाइल 100% पूरा है। एक महीना प्रीमियम मुफ़्त।');
    case 'pending': return t(`${n} is still waiting for your answer`, `${n} अभी भी आपके जवाब की राह देख रहे हैं`);
    case 'daily': return t(`${d.c} new suggestions for you`, `आपके लिए ${d.c} नए सुझाव`);
    case 'story_ok': return t('published your story. Congratulations!', 'ने आपकी कहानी छाप दी। बधाई हो!');
    case 'story_no': return t('could not publish your story', 'आपकी कहानी नहीं छाप सकी');
    case 'account': return t('updated your name or marital status after the check', 'ने जाँच के बाद आपकी जानकारी बदली');
    default: return '';
  }
}
