/* Every choice in the forms, filters and the database, with its Hindi word. One list for web, app and server. */
export const HI: Record<string, string> = {
  Unmarried: 'अविवाहित', Divorcee: 'तलाक़शुदा', Widower: 'विधुर / विधवा', Annulled: 'विवाह रद्द', 'Awaiting Divorce': 'तलाक़ जारी',
  CA: 'सीए', MBA: 'एमबीए', 'B.E./B.Tech': 'बी.ई./बी.टेक', Doctor: 'डॉक्टर', Lawyer: 'वकील', Graduate: 'स्नातक', 'Post Graduate': 'स्नातकोत्तर', Diploma: 'डिप्लोमा', 'Below graduate': 'स्नातक से कम',
  'Private Service': 'निजी नौकरी', 'Government Service': 'सरकारी नौकरी', 'Civil Service': 'सिविल सेवा', Academic: 'अध्यापन', 'Self Employed': 'स्वरोज़गार', 'Medium Business': 'मध्यम व्यापार', 'Large Business': 'बड़ा व्यापार', Student: 'विद्यार्थी', 'Not working': 'काम नहीं करते',
  Vegetarian: 'शाकाहारी', Eggetarian: 'अंडा खाते हैं', Jain: 'जैन भोजन', Vegan: 'वीगन', 'Non Vegetarian': 'मांसाहारी', Any: 'कोई भी', Yes: 'हाँ', No: 'नहीं', Occasionally: 'कभी-कभी', 'Not known': 'पता नहीं',
  'Joint Family': 'संयुक्त परिवार', 'Nuclear Family': 'एकल परिवार', 'Living Alone': 'अकेले रहते हैं', 'Middle Class': 'मध्यम वर्ग', 'Above Middle Class': 'उच्च मध्यम वर्ग', 'Higher Class': 'उच्च वर्ग', Traditional: 'पारंपरिक', Moderate: 'संतुलित', Liberal: 'खुले विचार',
  Hindi: 'हिंदी', Rajasthani: 'राजस्थानी', Marwari: 'मारवाड़ी', Gujarati: 'गुजराती', Marathi: 'मराठी', Bengali: 'बंगाली', English: 'अंग्रेज़ी', Other: 'अन्य',
  'Very fair': 'बहुत गोरा', Fair: 'गोरा', Wheatish: 'गेहुँआ', Dusky: 'साँवला', Slim: 'पतला', Average: 'सामान्य', Athletic: 'कसरती', Heavy: 'भारी', Normal: 'सामान्य', 'Some disability': 'कुछ शारीरिक चुनौती',
  Marwar: 'मारवाड़', Mewar: 'मेवाड़', Shekhawati: 'शेखावाटी', Bikaner: 'बीकानेर', Hadoti: 'हाड़ौती', Dhundhar: 'ढूँढाड़', Malwa: 'मालवा', Vidarbha: 'विदर्भ',
  Self: 'स्वयं', Parents: 'माता-पिता', Siblings: 'भाई-बहन', Relative: 'रिश्तेदार', India: 'भारत',
  'Phone call': 'फ़ोन पर बात', 'Video call': 'वीडियो कॉल', 'Meeting at home': 'घर पर मिलना', 'Meeting outside': 'बाहर मिलना',
  'Fake profile or photo': 'नकली प्रोफ़ाइल या फ़ोटो', 'Asked for money': 'पैसे माँगे', 'Rude or improper messages': 'ग़लत संदेश', 'Already married': 'पहले से शादीशुदा',
  Feedback: 'सुझाव', 'Service issue': 'परेशानी', 'Report misuse': 'शिकायत', 'Change name or marital status': 'नाम या वैवाहिक स्थिति बदलनी है',
  Myself: 'मेरा अपना', Son: 'बेटा', Daughter: 'बेटी', Brother: 'भाई', Sister: 'बहन', 'Other relative': 'अन्य रिश्तेदार'
};
export const MARITAL = ['Unmarried', 'Divorcee', 'Widower', 'Annulled', 'Awaiting Divorce'] as const;
export const EDU = ['CA', 'MBA', 'B.E./B.Tech', 'Doctor', 'Lawyer', 'Graduate', 'Post Graduate', 'Diploma', 'Below graduate'] as const;
export const JOB = ['Private Service', 'Government Service', 'Civil Service', 'Academic', 'Self Employed', 'Medium Business', 'Large Business', 'Student', 'Not working'] as const;
export const DIET = ['Vegetarian', 'Eggetarian', 'Jain', 'Vegan', 'Non Vegetarian'] as const;
export const YNO = ['No', 'Occasionally', 'Yes'] as const;
export const MANGLIK = ['No', 'Yes', 'Not known'] as const;
export const FTYPE = ['Joint Family', 'Nuclear Family', 'Living Alone'] as const;
export const FSTATUS = ['Middle Class', 'Above Middle Class', 'Higher Class'] as const;
export const FVALUE = ['Traditional', 'Moderate', 'Liberal'] as const;
export const TONGUE = ['Hindi', 'Rajasthani', 'Marwari', 'Gujarati', 'Marathi', 'Bengali', 'English', 'Other'] as const;
export const COMPLEXION = ['Very fair', 'Fair', 'Wheatish', 'Dusky'] as const;
export const BODY = ['Slim', 'Average', 'Athletic', 'Heavy'] as const;
export const PHYSICAL = ['Normal', 'Some disability'] as const;
export const CULTURE = ['Marwar', 'Mewar', 'Shekhawati', 'Bikaner', 'Hadoti', 'Dhundhar', 'Malwa', 'Vidarbha', 'Other'] as const;
export const MADEBY = ['Self', 'Parents', 'Siblings', 'Relative'] as const;
export const MEET = ['Phone call', 'Video call', 'Meeting at home', 'Meeting outside'] as const;
export const REASONS = ['Fake profile or photo', 'Asked for money', 'Rude or improper messages', 'Already married'] as const;
export const TICKETS = ['Feedback', 'Service issue', 'Report misuse', 'Change name or marital status'] as const;
export const FOR = ['Myself', 'Son', 'Daughter', 'Brother', 'Sister', 'Relative'] as const;
export const RELS = ['self', 'parent', 'mother', 'father', 'brother', 'sister', 'other'] as const;
export type Rel = typeof RELS[number];
export const STATES = ['Andaman and Nicobar', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const COUNTRIES = ['India', 'UK', 'USA', 'Canada', 'Australia', 'UAE', 'Singapore', 'New Zealand', 'Germany', 'Nepal', 'Kenya', 'Hong Kong', 'Netherlands', 'Ireland', 'Saudi Arabia', 'Qatar', 'Kuwait', 'Oman', 'Bahrain', 'South Africa', 'Japan', 'France', 'Switzerland', 'Sweden', 'Thailand', 'Malaysia', 'Indonesia', 'Belgium', 'Other'];
export const SURNAMES = ['Agiwal', 'Ajmera', 'Attal', 'Bagri', 'Baheti', 'Bajaj', 'Baldi', 'Baldwa', 'Bangad', 'Bangur', 'Bhandari', 'Bhansali', 'Bhattad', 'Bhutada', 'Bhutra', 'Biyani', 'Birla', 'Bihani', 'Bisani', 'Boob', 'Chandak', 'Chitlangia', 'Dad', 'Daga', 'Damani', 'Dargar', 'Darak', 'Devpura', 'Dhoot', 'Gaggar', 'Gandhi', 'Gattani', 'Gilda', 'Holani', 'Inani', 'Jaju', 'Jakhetia', 'Jhanwar', 'Kabra', 'Kacholia', 'Kalantri', 'Kalya', 'Kankani', 'Karnani', 'Karwa', 'Kasat', 'Khatod', 'Khatri', 'Kothari', 'Ladha', 'Lahoti', 'Lakhotia', 'Loya', 'Maheshwari', 'Malani', 'Malpani', 'Maloo', 'Maniyar', 'Mantri', 'Marda', 'Maru', 'Mandhana', 'Mimani', 'Mohta', 'Mundada', 'Mundhra', 'Mundra', 'Nagori', 'Navlakha', 'Navandar', 'Nyati', 'Palod', 'Partani', 'Pasari', 'Periwal', 'Porwal', 'Rander', 'Rathi', 'Sarda', 'Shah', 'Sharda', 'Sikchi', 'Singhi', 'Sodhani', 'Somani', 'Soni', 'Taparia', 'Taori', 'Tawari', 'Tiwari', 'Toshniwal', 'Totla', 'Vyas', 'Zanwar', 'Bhutoria', 'Bhutada', 'Bhutani', 'Kalantri', 'Kela', 'Laddha', 'Lohia', 'Modani', 'Murarka', 'Rathi'].filter((x, i, a) => a.indexOf(x) === i).sort();
/** Quick lists in the footer and on Search: label, Hindi, filter. */
export const CATS: [string, string, Record<string, unknown>][] = [['Doctors', 'डॉक्टर', { edu: ['Doctor'] }], ['Engineers', 'इंजीनियर', { edu: ['B.E./B.Tech'] }], ['MBA', 'एमबीए', { edu: ['MBA'] }], ['CA, CS', 'सीए, सीएस', { edu: ['CA'] }], ['In business', 'व्यापार', { job: ['Self Employed', 'Medium Business', 'Large Business'] }], ['In service', 'नौकरी', { job: ['Private Service', 'Government Service', 'Civil Service'] }], ['Manglik', 'मांगलिक', { manglik: 'Yes' }], ['Remarriage', 'पुनर्विवाह', { marital: 'again' }], ['NRI', 'एनआरआई', { nri: '1' }]];
export const LISTS: [string, string, string][] = [['partner', 'Partner matches', 'आपके लिए रिश्ते'], ['reverse', 'Reverse matches', 'जिन्हें आप पसंद हैं'], ['daily', 'Daily suggestions', 'आज के सुझाव'], ['recent', 'Recently added', 'नए प्रोफ़ाइल'], ['newphoto', 'New photos', 'नई फ़ोटो'], ['visitors', 'Recent visitors', 'किसने देखा'], ['visited', 'Profiles you visited', 'आपने देखे'], ['contacts', 'Contacts viewed', 'देखे गए नंबर'], ['fav', 'Favourites', 'मनपसंद'], ['short', 'Shortlisted', 'चुने हुए'], ['ignore', 'Ignored', 'छोड़े हुए'], ['block', 'Blocked', 'ब्लॉक']];
export const ADDONS: [string, string, string][] = [['rooms', 'Chat rooms', 'Person (both families), just the couple, or only the parents. Parents cannot read the couple’s room.'], ['vote', 'Family opinion', 'Each family member votes on a profile. When a parent accepts an interest, the candidate must also say yes.'], ['meet', 'Plan a meeting', 'Propose a call or a visit inside the chat. The other family confirms or suggests a new time.'], ['compare', 'Compare profiles', 'Put two or three profiles side by side.'], ['voice', 'Listen and speak', 'Hear any message read aloud, or send a voice note.'], ['blur', 'Photo privacy', 'Photos stay blurred until an interest is accepted.']];
export const height = (h: number) => `${Math.floor(h / 12)}′ ${h % 12}″`;
export type Room = 'all' | 'us' | 'elders';
