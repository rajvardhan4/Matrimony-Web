/* Ashtakoot: the eight tests of guna milan, 36 points. Input: the Moon's star quarter of bride and groom (0 to 107).
   Two quarters lie across the middle of a sign (Dhanu, Makar), where the Vashya group changes. Their second part has its own number: 108 and 109. */
export const STARS = 110, SPLIT = [76, 85];
/** The plain quarter, 0 to 107. */
export const quarter = (np: number) => np < 108 ? np : SPLIT[np - 108];
export const NAK = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
export const NAK_HI = ['अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशिरा', 'आर्द्रा', 'पुनर्वसु', 'पुष्य', 'आश्लेषा', 'मघा', 'पूर्वा फाल्गुनी', 'उत्तरा फाल्गुनी', 'हस्त', 'चित्रा', 'स्वाति', 'विशाखा', 'अनुराधा', 'ज्येष्ठा', 'मूल', 'पूर्वाषाढ़ा', 'उत्तराषाढ़ा', 'श्रवण', 'धनिष्ठा', 'शतभिषा', 'पूर्वा भाद्रपद', 'उत्तरा भाद्रपद', 'रेवती'];
export const RASHI = ['Mesh', 'Vrishabh', 'Mithun', 'Kark', 'Singh', 'Kanya', 'Tula', 'Vrishchik', 'Dhanu', 'Makar', 'Kumbh', 'Meen'];
export const RASHI_HI = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
export const KOOT: [string, string, number, string, string][] = [['Varna', 'वर्ण', 1, 'Values and work', 'सोच और काम'], ['Vashya', 'वश्य', 2, 'Mutual attraction', 'आपसी खिंचाव'], ['Tara', 'तारा', 3, 'Health and fortune', 'सेहत और भाग्य'], ['Yoni', 'योनि', 4, 'Physical harmony', 'शारीरिक तालमेल'], ['Graha Maitri', 'ग्रह मैत्री', 5, 'Friendship of minds', 'मन की दोस्ती'], ['Gana', 'गण', 6, 'Temperament', 'स्वभाव'], ['Bhakoot', 'भकूट', 7, 'Family and prosperity', 'परिवार और समृद्धि'], ['Nadi', 'नाड़ी', 8, 'Health of children', 'संतान की सेहत']];

const VARNA = [3, 2, 1, 4]; // fire = Kshatriya, earth = Vaishya, air = Shudra, water = Brahmin; a higher number is a higher varna
/* Vashya groups: 0 four-legged, 1 human, 2 water, 3 forest, 4 insect. Dhanu and Makar change group in the middle of the sign. */
const vashya = (x: number) => { const np = quarter(x), r = Math.floor(np / 9), half = x < 108 && np % 9 < 5; return r === 8 ? (half ? 1 : 0) : r === 9 ? (half ? 0 : 2) : [0, 0, 1, 2, 3, 1, 1, 4, 0, 0, 1, 2][r]; };
const VASHYA = [[2, 1, 1, .5, 1], [1, 2, .5, 0, 1], [1, .5, 2, 1, 1], [0, 0, 0, 2, 0], [1, 1, 1, 0, 2]]; // groom, bride
/* horse, elephant, sheep, snake, dog, cat, rat, cow, buffalo, tiger, deer, monkey, mongoose, lion */
const YONI = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YT = [[4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1], [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0], [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1], [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2], [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1], [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1], [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2], [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1], [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1], [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1], [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1], [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2], [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2], [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4]];
/* Lords of the twelve signs and how each planet sees the others: 2 friend, 1 neutral, 0 enemy. Order: Sun Moon Mars Mercury Jupiter Venus Saturn */
const LORD = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const FR = [[2, 2, 2, 1, 2, 0, 0], [2, 2, 1, 2, 1, 1, 1], [2, 2, 2, 0, 2, 1, 1], [2, 0, 1, 2, 1, 2, 1], [2, 2, 2, 0, 2, 0, 1], [0, 0, 1, 2, 1, 2, 2], [0, 0, 0, 2, 1, 2, 2]];
const maitri = (a: number, b: number) => { const x = FR[a][b] + FR[b][a], z = FR[a][b] * FR[b][a]; return x === 4 ? 5 : x === 3 ? 4 : z === 1 ? 3 : x === 2 ? 1 : x === 1 ? .5 : 0; };
const GANA = 'DMRMDMDDRRMMDRDRDRRMMDRRMMD'; // Deva, Manushya, Rakshasa
const gana = (g: string, b: string) => g === b ? 6 : g === 'D' && b === 'M' ? 6 : g === 'M' && b === 'D' ? 5 : g === 'R' && b === 'D' ? 1 : 0;
const NADI = [0, 1, 2, 2, 1, 0]; // the three nadis run forward and back through the 27 stars

/** Points of each test, in the order of KOOT. */
export function koots(b: number, g: number): number[] {
  const bride = quarter(b), groom = quarter(g);
  const nb = bride >> 2, ng = groom >> 2, rb = Math.floor(bride / 9), rg = Math.floor(groom / 9);
  const tara = (a: number, b: number) => [3, 5, 7].includes(((b - a + 27) % 27 + 1) % 9) ? 0 : 1.5, d = (rg - rb + 12) % 12;
  return [VARNA[rg % 4] >= VARNA[rb % 4] ? 1 : 0, VASHYA[vashya(g)][vashya(b)], tara(nb, ng) + tara(ng, nb), YT[YONI[ng]][YONI[nb]], maitri(LORD[rb], LORD[rg]), gana(GANA[ng], GANA[nb]), [1, 11, 4, 8, 5, 7].includes(d) ? 0 : 7, NADI[nb % 6] === NADI[ng % 6] ? 0 : 8];
}
/** Nadi and Bhakoot dosha, and the classical reasons that cancel them. The points stay 0 either way.
    Nadi: same sign with different stars, or same star with different quarters. Bhakoot: one lord for both signs, or two lords who are friends of each other. */
export type Dosha = '' | 'on' | 'rashi' | 'pada' | 'lord' | 'friend';
export function doshas(b: number, g: number): { nadi: Dosha; bhakoot: Dosha } {
  const p = koots(b, g), x = quarter(b), y = quarter(g), rx = Math.floor(x / 9), ry = Math.floor(y / 9), star = x >> 2 === y >> 2;
  return { nadi: p[7] ? '' : star ? x !== y ? 'pada' : 'on' : rx === ry ? 'rashi' : 'on', bhakoot: p[6] ? '' : LORD[rx] === LORD[ry] ? 'lord' : p[4] === 5 ? 'friend' : 'on' };
}
export const total = (bride: number, groom: number) => koots(bride, groom).reduce((a, b) => a + b, 0);
