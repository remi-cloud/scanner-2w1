/** Teksty części „Składniki z owadów” (przeniesione ze Skanera owadów v3.4, commit 5f7063d). Język wspólny z resztą aplikacji. */
import type { RuleId } from './terms';
import { uiLang } from '../i18n';

type Dict = Record<string, string>;
const pl: Dict = {
  r_red: 'Zawiera składniki pochodzenia owadziego',
  r_green: 'Nie wykryto składników z owadów',
  r_unknown: 'Nie da się ustalić',
  r_red_note: 'Sprawdź to na opakowaniu – wynik opiera się na tekście składu.',
  r_green_note: 'Wynik opiera się na składzie podanym na etykiecie. Dane z Open Food Facts mogą być niekompletne lub nieaktualne – w razie wątpliwości przeczytaj skład na opakowaniu.',
  r_green_lowocr: 'Uwaga: tekst ze zdjęcia został odczytany niepewnie ({conf}%). Brak trafień nie jest pewny – sprawdź skład na opakowaniu.',
  r_nodata: 'W bazie nie ma składu tego produktu.',
  matchedWord: 'Dopasowane słowo',
  source: 'źródło',
  fuzzy: 'przybliżone dopasowanie (możliwy błąd OCR)',
  about_l3: 'Szukamy nazw owadów (m.in. świerszcz domowy, mącznik młynarek, pleśniakowiec lśniący, szarańcza), barwnika E120 (karmin, koszenila), szelaku E904 i ogólnych słów „owady”, „larwy” w kilkudziesięciu językach oraz kodów E / INS / CI.',
  about_p3: 'W Unii Europejskiej owady dopuszczone jako nowa żywność muszą być wymienione w składzie z nazwy; w innych krajach zasady bywają inne. Skaner opiera się na tekście etykiety. Jeśli składnika nie ma na etykiecie albo tekst jest nieczytelny, aplikacja tego nie zauważy – wtedy wynik to „nie da się ustalić” lub zielony z zastrzeżeniem.',
  src_tags_add: 'dodatki (Open Food Facts)',
  src_tags_ing: 'składniki (Open Food Facts)',
  ins_h: 'Składniki z owadów',
  src_text: 'skład ({lang})',
  ins_found: 'Składniki z owadów: wykryto – {names}',
  ins_none: 'Składniki z owadów: nie znaleziono',
  ins_unknown: 'Składniki z owadów: nie da się ustalić',
  ins_unknown_why: 'Brak składu do sprawdzenia. Sfotografuj listę składników, a sprawdzimy też składniki z owadów.',
  ins_none_scope: 'Sprawdziliśmy skład pod kątem nazw owadów (m.in. świerszcz, mącznik, szarańcza), karminu E120 i szelaku E904 w wielu językach. „Nie znaleziono” to nie to samo co gwarancja.',
  ins_more: 'Szczegóły – składniki z owadów',
};
const en: Dict = {
  r_red: 'Contains ingredients of insect origin',
  r_green: 'No insect-derived ingredients found',
  r_unknown: 'Cannot tell',
  r_red_note: 'Please verify on the package – the result is based on the ingredient text.',
  r_green_note: 'The result is based on the ingredients printed on the label. Open Food Facts data may be incomplete or outdated – when in doubt, read the package.',
  r_green_lowocr: 'Note: the text from the photo was read with low confidence ({conf}%). Finding nothing is not reliable – check the package.',
  r_nodata: 'The database has no ingredient list for this product.',
  matchedWord: 'Matched word',
  source: 'source',
  fuzzy: 'approximate match (possible OCR error)',
  about_l3: 'We look for insect names (including house cricket, yellow mealworm, lesser mealworm, locust), the colour E120 (carmine, cochineal), shellac E904 and generic words such as “insects” and “larvae” in dozens of languages, plus E / INS / CI codes.',
  about_p3: 'In the European Union, insects authorised as novel food must be named in the ingredient list; other countries have other rules. The scanner relies on the label text. If an ingredient is not on the label, or the text is unreadable, the app cannot notice it – then the result is “cannot tell” or green with a caveat.',
  src_tags_add: 'additives (Open Food Facts)',
  src_tags_ing: 'ingredients (Open Food Facts)',
  ins_h: 'Insect-derived ingredients',
  src_text: 'ingredients ({lang})',
  ins_found: 'Insect ingredients: found – {names}',
  ins_none: 'Insect ingredients: none found',
  ins_unknown: 'Insect ingredients: cannot tell',
  ins_unknown_why: 'No ingredient list to check. Photograph the ingredient list and we will check it for insect ingredients too.',
  ins_none_scope: 'We checked the ingredients for insect names (e.g. cricket, mealworm, locust), carmine E120 and shellac E904 in many languages. “None found” is not a guarantee.',
  ins_more: 'Details – insect ingredients',
};

export function t(key: string, vars?: Record<string, string | number>): string {
  const d = uiLang() === 'en' ? en : pl;
  let s = d[key] ?? pl[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}

export const RULE_EN: Record<RuleId, { title: string; explanation: string }> = {
  acheta: {
    title: 'House cricket',
    explanation: 'The house cricket (Acheta domesticus) is an insect. It appears, among other forms, as cricket powder or flour.',
  },
  tenebrio: {
    title: 'Yellow mealworm',
    explanation: 'The yellow mealworm (Tenebrio molitor) is an insect; food uses mostly its larvae.',
  },
  alphitobius: {
    title: 'Lesser mealworm',
    explanation: 'The lesser mealworm (Alphitobius diaperinus, also “buffalo worm”) is an insect, used as larvae.',
  },
  locusta: {
    title: 'Migratory locust',
    explanation: 'The migratory locust (Locusta migratoria) is an insect.',
  },
  e120: {
    title: 'E120 – carmine (cochineal)',
    explanation: 'E120 (carmine, carminic acid, cochineal) is a red colouring obtained from scale insects (cochineal).',
  },
  e904: {
    title: 'E904 – shellac',
    explanation: 'E904 (shellac) is a glazing agent obtained from the secretion of the lac insect.',
  },
  generic: {
    title: 'General insect wording',
    explanation: 'The ingredients contain a word pointing to insects or their larvae. Check the full context on the label.',
  },
};
