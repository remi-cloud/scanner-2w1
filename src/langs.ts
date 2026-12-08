/**
 * Języki: OCR (kody Tesseract), przypisanie z języków przeglądarki oraz kody języków Open Food Facts.
 * Dane językowe Tesseract są hostowane na tej samej domenie (/tessdata/<kod>.traineddata.gz) i ładowane leniwie.
 */

export interface OcrLang {
  code: string; // kod Tesseract
  name: string; // nazwa własna
  en: string; // nazwa angielska
  script: 'latin' | 'cyrillic' | 'greek' | 'arabic' | 'hebrew' | 'cjk' | 'thai' | 'indic' | 'other';
}

/** Wszystkie języki, dla których mamy dane (ang. = wbudowane w pierwszym pobraniu razem z polskim). */
export const OCR_LANGS: OcrLang[] = [
  { code: 'eng', name: 'English', en: 'English', script: 'latin' },
  { code: 'pol', name: 'Polski', en: 'Polish', script: 'latin' },
  { code: 'deu', name: 'Deutsch', en: 'German', script: 'latin' },
  { code: 'fra', name: 'Français', en: 'French', script: 'latin' },
  { code: 'spa', name: 'Español', en: 'Spanish', script: 'latin' },
  { code: 'por', name: 'Português', en: 'Portuguese', script: 'latin' },
  { code: 'ita', name: 'Italiano', en: 'Italian', script: 'latin' },
  { code: 'nld', name: 'Nederlands', en: 'Dutch', script: 'latin' },
  { code: 'nor', name: 'Norsk', en: 'Norwegian', script: 'latin' },
  { code: 'swe', name: 'Svenska', en: 'Swedish', script: 'latin' },
  { code: 'dan', name: 'Dansk', en: 'Danish', script: 'latin' },
  { code: 'fin', name: 'Suomi', en: 'Finnish', script: 'latin' },
  { code: 'isl', name: 'Íslenska', en: 'Icelandic', script: 'latin' },
  { code: 'fao', name: 'Føroyskt', en: 'Faroese', script: 'latin' },
  { code: 'ces', name: 'Čeština', en: 'Czech', script: 'latin' },
  { code: 'slk', name: 'Slovenčina', en: 'Slovak', script: 'latin' },
  { code: 'slv', name: 'Slovenščina', en: 'Slovenian', script: 'latin' },
  { code: 'hrv', name: 'Hrvatski', en: 'Croatian', script: 'latin' },
  { code: 'bos', name: 'Bosanski', en: 'Bosnian', script: 'latin' },
  { code: 'srp_latn', name: 'Srpski (latinica)', en: 'Serbian (Latin)', script: 'latin' },
  { code: 'sqi', name: 'Shqip', en: 'Albanian', script: 'latin' },
  { code: 'hun', name: 'Magyar', en: 'Hungarian', script: 'latin' },
  { code: 'ron', name: 'Română', en: 'Romanian', script: 'latin' },
  { code: 'est', name: 'Eesti', en: 'Estonian', script: 'latin' },
  { code: 'lav', name: 'Latviešu', en: 'Latvian', script: 'latin' },
  { code: 'lit', name: 'Lietuvių', en: 'Lithuanian', script: 'latin' },
  { code: 'mlt', name: 'Malti', en: 'Maltese', script: 'latin' },
  { code: 'gle', name: 'Gaeilge', en: 'Irish', script: 'latin' },
  { code: 'gla', name: 'Gàidhlig', en: 'Scottish Gaelic', script: 'latin' },
  { code: 'cym', name: 'Cymraeg', en: 'Welsh', script: 'latin' },
  { code: 'bre', name: 'Brezhoneg', en: 'Breton', script: 'latin' },
  { code: 'ltz', name: 'Lëtzebuergesch', en: 'Luxembourgish', script: 'latin' },
  { code: 'cat', name: 'Català', en: 'Catalan', script: 'latin' },
  { code: 'glg', name: 'Galego', en: 'Galician', script: 'latin' },
  { code: 'eus', name: 'Euskara', en: 'Basque', script: 'latin' },
  { code: 'oci', name: 'Occitan', en: 'Occitan', script: 'latin' },
  { code: 'fry', name: 'Frysk', en: 'Frisian', script: 'latin' },
  { code: 'lat', name: 'Latina', en: 'Latin', script: 'latin' },
  { code: 'epo', name: 'Esperanto', en: 'Esperanto', script: 'latin' },
  { code: 'afr', name: 'Afrikaans', en: 'Afrikaans', script: 'latin' },
  { code: 'swa', name: 'Kiswahili', en: 'Swahili', script: 'latin' },
  { code: 'yor', name: 'Yorùbá', en: 'Yoruba', script: 'latin' },
  { code: 'ind', name: 'Bahasa Indonesia', en: 'Indonesian', script: 'latin' },
  { code: 'msa', name: 'Bahasa Melayu', en: 'Malay', script: 'latin' },
  { code: 'jav', name: 'Basa Jawa', en: 'Javanese', script: 'latin' },
  { code: 'sun', name: 'Basa Sunda', en: 'Sundanese', script: 'latin' },
  { code: 'fil', name: 'Filipino', en: 'Filipino / Tagalog', script: 'latin' },
  { code: 'ceb', name: 'Cebuano', en: 'Cebuano', script: 'latin' },
  { code: 'vie', name: 'Tiếng Việt', en: 'Vietnamese', script: 'latin' },
  { code: 'tur', name: 'Türkçe', en: 'Turkish', script: 'latin' },
  { code: 'aze', name: 'Azərbaycanca', en: 'Azerbaijani', script: 'latin' },
  { code: 'uzb', name: 'Oʻzbekcha', en: 'Uzbek', script: 'latin' },
  { code: 'kmr', name: 'Kurdî', en: 'Kurdish (Kurmanji)', script: 'latin' },
  { code: 'que', name: 'Runasimi', en: 'Quechua', script: 'latin' },
  { code: 'rus', name: 'Русский', en: 'Russian', script: 'cyrillic' },
  { code: 'ukr', name: 'Українська', en: 'Ukrainian', script: 'cyrillic' },
  { code: 'bel', name: 'Беларуская', en: 'Belarusian', script: 'cyrillic' },
  { code: 'bul', name: 'Български', en: 'Bulgarian', script: 'cyrillic' },
  { code: 'mkd', name: 'Македонски', en: 'Macedonian', script: 'cyrillic' },
  { code: 'srp', name: 'Српски (ћирилица)', en: 'Serbian (Cyrillic)', script: 'cyrillic' },
  { code: 'kaz', name: 'Қазақша', en: 'Kazakh', script: 'cyrillic' },
  { code: 'kir', name: 'Кыргызча', en: 'Kyrgyz', script: 'cyrillic' },
  { code: 'tgk', name: 'Тоҷикӣ', en: 'Tajik', script: 'cyrillic' },
  { code: 'mon', name: 'Монгол', en: 'Mongolian', script: 'cyrillic' },
  { code: 'ell', name: 'Ελληνικά', en: 'Greek', script: 'greek' },
  { code: 'ara', name: 'العربية', en: 'Arabic', script: 'arabic' },
  { code: 'fas', name: 'فارسی', en: 'Persian', script: 'arabic' },
  { code: 'urd', name: 'اردو', en: 'Urdu', script: 'arabic' },
  { code: 'pus', name: 'پښتو', en: 'Pashto', script: 'arabic' },
  { code: 'uig', name: 'ئۇيغۇرچە', en: 'Uyghur', script: 'arabic' },
  { code: 'heb', name: 'עברית', en: 'Hebrew', script: 'hebrew' },
  { code: 'yid', name: 'ייִדיש', en: 'Yiddish', script: 'hebrew' },
  { code: 'chi_sim', name: '简体中文', en: 'Chinese (Simplified)', script: 'cjk' },
  { code: 'chi_tra', name: '繁體中文', en: 'Chinese (Traditional)', script: 'cjk' },
  { code: 'jpn', name: '日本語', en: 'Japanese', script: 'cjk' },
  { code: 'kor', name: '한국어', en: 'Korean', script: 'cjk' },
  { code: 'tha', name: 'ไทย', en: 'Thai', script: 'thai' },
  { code: 'khm', name: 'ខ្មែរ', en: 'Khmer', script: 'other' },
  { code: 'lao', name: 'ລາວ', en: 'Lao', script: 'other' },
  { code: 'mya', name: 'မြန်မာ', en: 'Burmese', script: 'other' },
  { code: 'hin', name: 'हिन्दी', en: 'Hindi', script: 'indic' },
  { code: 'mar', name: 'मराठी', en: 'Marathi', script: 'indic' },
  { code: 'nep', name: 'नेपाली', en: 'Nepali', script: 'indic' },
  { code: 'ben', name: 'বাংলা', en: 'Bengali', script: 'indic' },
  { code: 'guj', name: 'ગુજરાતી', en: 'Gujarati', script: 'indic' },
  { code: 'pan', name: 'ਪੰਜਾਬੀ', en: 'Punjabi', script: 'indic' },
  { code: 'tam', name: 'தமிழ்', en: 'Tamil', script: 'indic' },
  { code: 'tel', name: 'తెలుగు', en: 'Telugu', script: 'indic' },
  { code: 'kan', name: 'ಕನ್ನಡ', en: 'Kannada', script: 'indic' },
  { code: 'mal', name: 'മലയാളം', en: 'Malayalam', script: 'indic' },
  { code: 'sin', name: 'සිංහල', en: 'Sinhala', script: 'indic' },
  { code: 'kat', name: 'ქართული', en: 'Georgian', script: 'other' },
  { code: 'hye', name: 'Հայերեն', en: 'Armenian', script: 'other' },
  { code: 'amh', name: 'አማርኛ', en: 'Amharic', script: 'other' },
];

export const OCR_LANG_CODES = new Set(OCR_LANGS.map((l) => l.code));

/** Zestawy dla etykiet wielojęzycznych. */
export const PRESETS: { id: string; name: string; en: string; codes: string[] }[] = [
  { id: 'nordic', name: 'Nordyckie (NO+SV+DA+FI+EN)', en: 'Nordic (NO+SV+DA+FI+EN)', codes: ['nor', 'swe', 'dan', 'fin', 'eng'] },
  { id: 'west', name: 'Europa Zachodnia (EN+DE+FR+ES+IT)', en: 'Western Europe (EN+DE+FR+ES+IT)', codes: ['eng', 'deu', 'fra', 'spa', 'ita'] },
  { id: 'central', name: 'Europa Środkowa (PL+CS+SK+HU+EN)', en: 'Central Europe (PL+CS+SK+HU+EN)', codes: ['pol', 'ces', 'slk', 'hun', 'eng'] },
  { id: 'cyr', name: 'Cyrylica (RU+UK+BG+EN)', en: 'Cyrillic (RU+UK+BG+EN)', codes: ['rus', 'ukr', 'bul', 'eng'] },
  { id: 'ph', name: 'Filipiny (EN+FIL+CEB)', en: 'Philippines (EN+FIL+CEB)', codes: ['eng', 'fil', 'ceb'] },
  { id: 'cjk', name: 'Azja Wschodnia (ZH+JA+KO+EN)', en: 'East Asia (ZH+JA+KO+EN)', codes: ['chi_sim', 'jpn', 'kor', 'eng'] },
].map(({ id, name, en, codes }) => ({ id, name, en, codes }));

/** Kod języka BCP-47 (np. „nb-NO”, „zh-Hant-TW”, „pt-BR”) → kod Tesseract (albo undefined). */
export function bcpToTess(tag: string): string | undefined {
  const t = tag.toLowerCase().replace('_', '-');
  const [lang, ...rest] = t.split('-');
  const rg = rest.join('-');
  switch (lang) {
    case 'en': return 'eng';
    case 'pl': return 'pol';
    case 'de': case 'gsw': return 'deu';
    case 'fr': return 'fra';
    case 'es': case 'ca-es-valencia': return 'spa';
    case 'pt': return 'por';
    case 'it': return 'ita';
    case 'nl': return 'nld';
    case 'nb': case 'nn': case 'no': return 'nor';
    case 'sv': return 'swe';
    case 'da': return 'dan';
    case 'fi': return 'fin';
    case 'is': return 'isl';
    case 'fo': return 'fao';
    case 'cs': return 'ces';
    case 'sk': return 'slk';
    case 'sl': return 'slv';
    case 'hr': return 'hrv';
    case 'bs': return 'bos';
    case 'sr': return /latn/.test(rg) ? 'srp_latn' : 'srp';
    case 'sq': return 'sqi';
    case 'hu': return 'hun';
    case 'ro': case 'mo': return 'ron';
    case 'et': return 'est';
    case 'lv': return 'lav';
    case 'lt': return 'lit';
    case 'mt': return 'mlt';
    case 'ga': return 'gle';
    case 'gd': return 'gla';
    case 'cy': return 'cym';
    case 'br': return 'bre';
    case 'lb': return 'ltz';
    case 'ca': return 'cat';
    case 'gl': return 'glg';
    case 'eu': return 'eus';
    case 'oc': return 'oci';
    case 'fy': return 'fry';
    case 'la': return 'lat';
    case 'eo': return 'epo';
    case 'af': return 'afr';
    case 'sw': return 'swa';
    case 'yo': return 'yor';
    case 'id': return 'ind';
    case 'ms': return 'msa';
    case 'jv': return 'jav';
    case 'su': return 'sun';
    case 'tl': case 'fil': return 'fil';
    case 'ceb': return 'ceb';
    case 'vi': return 'vie';
    case 'tr': return 'tur';
    case 'az': return 'aze';
    case 'uz': return 'uzb';
    case 'ku': return 'kmr';
    case 'qu': return 'que';
    case 'ru': return 'rus';
    case 'uk': return 'ukr';
    case 'be': return 'bel';
    case 'bg': return 'bul';
    case 'mk': return 'mkd';
    case 'kk': return 'kaz';
    case 'ky': return 'kir';
    case 'tg': return 'tgk';
    case 'mn': return 'mon';
    case 'el': return 'ell';
    case 'ar': return 'ara';
    case 'fa': return 'fas';
    case 'ur': return 'urd';
    case 'ps': return 'pus';
    case 'ug': return 'uig';
    case 'he': case 'iw': return 'heb';
    case 'yi': return 'yid';
    case 'zh': return /hant|tw|hk|mo/.test(rg) ? 'chi_tra' : 'chi_sim';
    case 'ja': return 'jpn';
    case 'ko': return 'kor';
    case 'th': return 'tha';
    case 'km': return 'khm';
    case 'lo': return 'lao';
    case 'my': return 'mya';
    case 'hi': return 'hin';
    case 'mr': return 'mar';
    case 'ne': return 'nep';
    case 'bn': return 'ben';
    case 'gu': return 'guj';
    case 'pa': return 'pan';
    case 'ta': return 'tam';
    case 'te': return 'tel';
    case 'kn': return 'kan';
    case 'ml': return 'mal';
    case 'si': return 'sin';
    case 'ka': return 'kat';
    case 'hy': return 'hye';
    case 'am': return 'amh';
    default: return undefined;
  }
}

/** Automatyczny wybór: języki przeglądarki (max 2 różne) + angielski. */
export function autoLangs(browserLangs: readonly string[], maxLangs = 3): string[] {
  const out: string[] = [];
  for (const l of browserLangs) {
    const c = bcpToTess(l);
    if (c && OCR_LANG_CODES.has(c) && !out.includes(c)) out.push(c);
    if (out.length >= 2) break;
  }
  if (!out.includes('eng')) out.push('eng');
  return out.slice(0, maxLangs);
}

/** Kody języków Open Food Facts (taksonomia languages), używane w polach ingredients_text_<kod>. */
export const OFF_LANG_CODES =
  'aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv me mg mh mi mk ml mn mo mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw ry sa sc sd se sg sh si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh xx yi yo za zh zu'.split(' ');
