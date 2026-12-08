/**
 * Stałe ze źródeł urzędowych – każda z odnośnikiem. Teksty sprawdzone w pobranych dokumentach (scanner-core/sources/).
 */
export const SRC = {
  fic: { label: 'Rozp. (UE) 1169/2011', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011R1169-20250401' },
  ficXIII: { label: 'Rozp. (UE) 1169/2011, zał. XIII część B', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011R1169-20250401' },
  ficII: { label: 'Rozp. (UE) 1169/2011, zał. II', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011R1169-20250401' },
  ficIII: { label: 'Rozp. (UE) 1169/2011, zał. III', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011R1169-20250401' },
  fsa: { label: 'UK DHSC/FSA, Front of Pack guidance (2016), zał. 3', url: 'https://assets.publishing.service.gov.uk/media/5a80cd03ed915d74e33fc7c5/FoP_Nutrition_labelling_UK_guidance.pdf' },
  claims: { label: 'Rozp. (WE) 1924/2006, załącznik', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02006R1924-20141213' },
  who: { label: 'WHO, Healthy diet (fact sheet)', url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet' },
  additives: { label: 'Rozp. (WE) 1333/2008, zał. II', url: 'https://eur-lex.europa.eu/eli/reg/2008/1333/2026-11-08/eng' },
  azo: { label: 'Rozp. (WE) 1333/2008, zał. V', url: 'https://eur-lex.europa.eu/eli/reg/2008/1333/2026-11-08/eng' },
  cosm: { label: 'Rozp. (WE) 1223/2009', url: 'https://eur-lex.europa.eu/eli/reg/2009/1223/2026-05-18/eng' },
  micro: { label: 'Rozp. Komisji (UE) 2023/2055 (REACH zał. XVII, poz. 78)', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R2055' },
  clp: { label: 'Rozp. (WE) 1272/2008 (CLP), zał. III', url: 'https://ec.europa.eu/taxation_customs/dds2/SAMANCTA/PL/Safety/HP_PL.htm' },
  clpV: { label: 'Rozp. (WE) 1272/2008 (CLP), zał. V', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32008R1272' },
  nutriscore: { label: 'Nutri-Score (algorytm 2023), dane Open Food Facts', url: 'https://world.openfoodfacts.org/nutriscore' },
  nova: { label: 'NOVA (Monteiro i in., FAO 2019), dane Open Food Facts', url: 'https://openknowledge.fao.org/handle/20.500.14283/ca5644en' },
  eco: { label: 'Green-Score / Eco-Score, Open Food Facts', url: 'https://world.openfoodfacts.org/green-score' },
  off: { label: 'Open Food Facts', url: 'https://world.openfoodfacts.org' },
  offTax: { label: 'Taksonomia dodatków Open Food Facts (dane EFSA)', url: 'https://static.openfoodfacts.org/data/taxonomies/additives.json' },
  iarc: { label: 'IARC Monographs – lista klasyfikacji', url: 'https://monographs.iarc.who.int/list-of-classifications' },
} as const;
export type SrcKey = keyof typeof SRC;

/** Rozp. 1169/2011 zał. XIII część B – referencyjne wartości spożycia (dorosły, 8400 kJ/2000 kcal). */
export const RI = { energyKj: 8400, energyKcal: 2000, fat: 70, saturates: 20, carbohydrate: 260, sugars: 90, protein: 50, salt: 6 } as const;

/**
 * Progi UK FSA/DHSC (Front of Pack guidance, zał. 3, tabele 2 i 3) – na 100 g (żywność) / 100 ml (napoje).
 * low ≤ low; medium > low i ≤ high; high > high. Dodatkowo „wysoki” na porcję: >30% RI (żywność, porcja >100 g),
 * >15% RI (napoje, porcja >150 ml).
 */
export const FSA = {
  food: { fat: [3.0, 17.5], saturates: [1.5, 5.0], sugars: [5.0, 22.5], salt: [0.3, 1.5] },
  drink: { fat: [1.5, 8.75], saturates: [0.75, 2.5], sugars: [2.5, 11.25], salt: [0.3, 0.75] },
  portionHighPct: { food: 30, drink: 15 },
  portionMin: { food: 100, drink: 150 },
} as const;

/** Rozp. 1924/2006 załącznik: progi oświadczeń żywieniowych. */
export const CLAIMS = {
  fibreSource: 3, // g/100 g (lub 1,5 g/100 kcal)
  fibreHigh: 6, // g/100 g (lub 3 g/100 kcal)
  fibreSourcePer100kcal: 1.5,
  fibreHighPer100kcal: 3,
  proteinSourcePctEnergy: 12,
  proteinHighPctEnergy: 20,
} as const;

/** WHO Healthy diet: cukry wolne <10% energii (~50 g przy 2000 kcal), sól <5 g/d, tłuszcze nasycone <10% energii, błonnik ≥25 g/d. */
export const WHO = { freeSugarsG: 50, saltG: 5, satFatPctEnergy: 10, fibreG: 25 } as const;

/** 14 alergenów z rozp. 1169/2011 zał. II → znaczniki OFF. */
export const ALLERGENS: { tag: string; pl: string; en: string }[] = [
  { tag: 'en:gluten', pl: 'Zboża zawierające gluten', en: 'Cereals containing gluten' },
  { tag: 'en:crustaceans', pl: 'Skorupiaki', en: 'Crustaceans' },
  { tag: 'en:eggs', pl: 'Jaja', en: 'Eggs' },
  { tag: 'en:fish', pl: 'Ryby', en: 'Fish' },
  { tag: 'en:peanuts', pl: 'Orzeszki ziemne (arachidowe)', en: 'Peanuts' },
  { tag: 'en:soybeans', pl: 'Soja', en: 'Soybeans' },
  { tag: 'en:milk', pl: 'Mleko (łącznie z laktozą)', en: 'Milk (including lactose)' },
  { tag: 'en:nuts', pl: 'Orzechy', en: 'Nuts' },
  { tag: 'en:celery', pl: 'Seler', en: 'Celery' },
  { tag: 'en:mustard', pl: 'Gorczyca', en: 'Mustard' },
  { tag: 'en:sesame-seeds', pl: 'Nasiona sezamu', en: 'Sesame seeds' },
  { tag: 'en:sulphur-dioxide-and-sulphites', pl: 'Dwutlenek siarki i siarczyny (>10 mg/kg lub mg/l)', en: 'Sulphur dioxide and sulphites (>10 mg/kg or mg/l)' },
  { tag: 'en:lupin', pl: 'Łubin', en: 'Lupin' },
  { tag: 'en:molluscs', pl: 'Mięczaki', en: 'Molluscs' },
];

/** Barwniki z rozp. 1333/2008 zał. V – obowiązkowe ostrzeżenie o wpływie na aktywność i uwagę dzieci. */
export const AZO_WARNING = ['e102', 'e104', 'e110', 'e122', 'e124', 'e129'];

/** Rozp. 1169/2011 zał. III – dodatkowe obowiązkowe ostrzeżenia (sprawdzone w tekście). */
export const FIC_WARNINGS = {
  aspartame: ['e951', 'e962'],
  polyolsE: ['e420', 'e421', 'e953', 'e965', 'e966', 'e967', 'e968'],
  caffeineMgL: 150,
} as const;

/** Piktogramy CLP (zał. V). */
export const GHS: Record<string, { pl: string; en: string }> = {
  GHS01: { pl: 'Bomba wybuchająca (materiały wybuchowe)', en: 'Exploding bomb (explosives)' },
  GHS02: { pl: 'Płomień (łatwopalne)', en: 'Flame (flammable)' },
  GHS03: { pl: 'Płomień nad okręgiem (utleniające)', en: 'Flame over circle (oxidising)' },
  GHS04: { pl: 'Butla z gazem (gazy pod ciśnieniem)', en: 'Gas cylinder (gases under pressure)' },
  GHS05: { pl: 'Korozja (żrące)', en: 'Corrosion (corrosive)' },
  GHS06: { pl: 'Czaszka i skrzyżowane piszczele (toksyczność ostra)', en: 'Skull and crossbones (acute toxicity)' },
  GHS07: { pl: 'Wykrzyknik (drażniące, szkodliwe)', en: 'Exclamation mark (irritant, harmful)' },
  GHS08: { pl: 'Zagrożenie dla zdrowia (między innymi rakotwórcze, uczulające drogi oddechowe)', en: 'Health hazard (e.g. carcinogenic, respiratory sensitiser)' },
  GHS09: { pl: 'Środowisko (toksyczne dla organizmów wodnych)', en: 'Environment (aquatic toxicity)' },
};

/** Kategorie H, które w wyniku dla chemii domowej liczymy jako „czerwone” (toksyczność ostra kat. 1–2, CMR kat. 1, STOT). */
export const H_RED = /^H(300|310|330|340|350|350i|360[A-Za-z]*|370|372)$/;
/** Pozostałe zwroty zagrożeń dla zdrowia i środowiska (H3xx, H4xx, EUH0xx/EUH2xx zdrowotne) – „bursztynowe”. */
export const H_AMBER = /^(H3\d\d[A-Za-z]*|H4\d\d|EUH0(29|31|32|66|70|71)|EUH20[1-9]A?)$/;

/** Tekst UI: „m.in.” zawsze rozwijamy do „między innymi”. */
export function fixText(s: string): string {
  return s.replace(/\bm\.\s?in\./g, 'między innymi');
}
