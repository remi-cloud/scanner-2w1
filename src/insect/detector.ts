/**
 * Wykrywanie składników pochodzenia owadziego w tekście etykiety.
 * Czysta logika (bez DOM) – testowana w detector.test.ts.
 *
 * Zasady:
 *  - tekst jest składany (fold.ts) z mapą pozycji z powrotem do oryginału, więc dopasowania
 *    w dowolnym języku i piśmie wskazują wprost na oryginalny tekst (kontekst);
 *  - wielkość liter, znaki diakrytyczne, szerokość znaków CJK nie mają znaczenia;
 *  - słownik wielojęzyczny: terms.ts; kody E/INS/CI działają niezależnie od języka;
 *  - dopasowania „rozmyte" (literówki OCR) działają tylko dla długich,
 *    jednoznacznych nazw łacińskich/angielskich/polskich.
 */

import { DICT, SUBSTRING_LANGS, CLITIC_PREFIX, type RuleId } from './terms';
import { fold, foldWithMap, type Folded } from '../fold';

export type { RuleId };

export interface RuleInfo {
  id: RuleId;
  title: string;
  latin?: string;
  explanation: string;
}

export const RULES: Record<RuleId, RuleInfo> = {
  acheta: {
    id: 'acheta',
    title: 'Świerszcz domowy',
    latin: 'Acheta domesticus',
    explanation:
      'Świerszcz domowy (Acheta domesticus) to owad. Występuje między innymi jako proszek lub mąka ze świerszcza.',
  },
  tenebrio: {
    id: 'tenebrio',
    title: 'Mącznik młynarek',
    latin: 'Tenebrio molitor',
    explanation:
      'Mącznik młynarek (Tenebrio molitor, ang. yellow mealworm) to owad; w żywności używa się głównie jego larw.',
  },
  alphitobius: {
    id: 'alphitobius',
    title: 'Pleśniakowiec lśniący',
    latin: 'Alphitobius diaperinus',
    explanation:
      'Pleśniakowiec lśniący (Alphitobius diaperinus, ang. lesser mealworm / buffalo worm) to owad, używany w postaci larw.',
  },
  locusta: {
    id: 'locusta',
    title: 'Szarańcza wędrowna',
    latin: 'Locusta migratoria',
    explanation: 'Szarańcza wędrowna (Locusta migratoria, ang. migratory locust) to owad.',
  },
  e120: {
    id: 'e120',
    title: 'E120 – karmin (koszenila)',
    explanation:
      'E120 (karmin, kwas karminowy, koszenila) to czerwony barwnik pozyskiwany z owadów – czerwców (szkarłatnic).',
  },
  e904: {
    id: 'e904',
    title: 'E904 – szelak',
    explanation:
      'E904 (szelak) to substancja glazurująca pozyskiwana z wydzieliny owadów – czerwca lakowego.',
  },
  generic: {
    id: 'generic',
    title: 'Ogólne określenie owadów',
    explanation:
      'W składzie występuje słowo wskazujące na owady lub ich larwy. Sprawdź pełny kontekst na etykiecie.',
  },
};

export interface Hit {
  rule: RuleId;
  /** fragment dokładnie tak, jak w oryginalnym tekście */
  matched: string;
  start: number;
  end: number;
  /** kontekst z oryginalnego tekstu (~40 znaków z każdej strony) */
  before: string;
  after: string;
  /** skąd pochodzi tekst: np. „skład (PL)", „OCR", „tag dodatku" */
  source: string;
  /** true gdy dopasowanie przybliżone (np. błąd OCR) */
  fuzzy: boolean;
  /** trafienie ze znacznika bazy (np. en:e120), a nie z tekstu */
  fromTag?: boolean;
}

/* ---------- normalizacja (zgodność wsteczna) ---------- */

/** Tekst w formie złożonej (małe litery, bez diakrytyków, interpunkcja → spacje). */
export function normalize(text: string): string {
  return foldWithMap(text).text;
}

/** Sklejanie słów rozdzielonych myślnikiem na końcu linii („świer-\nszcz"). */
export function joinHyphenation(text: string): string {
  return text.replace(/(\p{L})[-\u00AD]\s*[\r\n]+\s*(\p{L})/gu, '$1$2');
}

/* ---------- reguły (na tekście złożonym) ---------- */

interface Pattern {
  rule: RuleId;
  re: RegExp;
}

const WORD_CHAR = '\\p{L}\\p{M}\\p{N}';
/** początek słowa (pismo ze spacjami) */
const B = `(?<![${WORD_CHAR}])`;
const NB = `(?![${WORD_CHAR}])`;
const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}';
/** przed kodem E/INS/CI: nie litera/cyfra; wyjątek – pismo CJK/Tajskie (brak spacji) */
const EB = `(?:(?<![${WORD_CHAR}])|(?<=[${CJK}]))`;
/** po kodzie: nie cyfra ani litera alfabetów łacińskiego/cyrylickiego/greckiego (CJK dozwolone) */
const EEND = '(?![0-9\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}])';
/** litera „E” w trzech alfabetach (łacińskie e, grecka epsilon, cyrylicka ie) + INS/ИНС */
const ELET = '(?:e|ε|е|ins|инс|ince?)';

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termToSource(term: string, lang: string): string {
  if (term.startsWith('re:')) {
    const body = term.slice(3);
    return (SUBSTRING_LANGS.has(lang) ? '' : B) + body;
  }
  let whole = false;
  let sub = SUBSTRING_LANGS.has(lang);
  let t = term;
  if (t.endsWith('|')) {
    whole = true;
    t = t.slice(0, -1);
  }
  if (t.startsWith('~')) {
    sub = true;
    t = t.slice(1);
  }
  const f = fold(t);
  const body = f
    .split(' ')
    .map(escapeRe)
    .join('\\s+');
  const clitic = CLITIC_PREFIX[lang] ?? '';
  const start = sub ? '' : B + clitic;
  const end = whole ? NB : '';
  return `${start}${body}${end}`;
}

const mk = (rule: RuleId, src: string): Pattern => ({ rule, re: new RegExp(src, 'gu') });

const PATTERNS: Pattern[] = [];
for (const rule of Object.keys(DICT) as RuleId[]) {
  for (const [lang, terms] of Object.entries(DICT[rule])) {
    for (const term of terms) PATTERNS.push(mk(rule, termToSource(term, lang)));
  }
}
PATTERNS.push(
  // E120 / INS 120 (z szumem OCR: E l20, E12O), CI 75470, „colour 120”, „natural red 4”
  mk('e120', `${EB}${ELET}\\s{0,3}(?:1|l|i)\\s?2\\s?(?:0|o)(?:i{1,3})?${EEND}`),
  mk('e120', `${EB}(?:c\\s?i\\s{0,2}|colou?r\\s+index\\s*)?(?<![0-9])75470(?![0-9])`),
  mk('e120', `${B}colou?r(?:ing)?s?\\s+120(?![0-9])`),
  // E904 / INS 904
  mk('e904', `${EB}${ELET}\\s{0,3}9\\s?0\\s?(?:4|a)${EEND}`),
  mk('e904', `${B}glaz(?:ing|e)\\s+agent\\s+904(?![0-9])`),
);

/* ---------- dopasowanie rozmyte (szum OCR; tylko nazwy łacińskie/angielskie/polskie) ---------- */

interface FuzzyTarget {
  word: string;
  rule: RuleId;
}

const FUZZY_TARGETS: FuzzyTarget[] = [
  { word: 'tenebrio', rule: 'tenebrio' },
  { word: 'alphitobius', rule: 'alphitobius' },
  { word: 'diaperinus', rule: 'alphitobius' },
  { word: 'migratoria', rule: 'locusta' },
  { word: 'mealworm', rule: 'tenebrio' },
  { word: 'cochineal', rule: 'e120' },
  { word: 'carminic', rule: 'e120' },
  { word: 'koszenila', rule: 'e120' },
  { word: 'shellac', rule: 'e904' },
  { word: 'swierszcz', rule: 'acheta' },
  { word: 'plesniakowiec', rule: 'alphitobius' },
];

export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

interface Token {
  text: string;
  start: number;
  end: number;
}

function tokenize(norm: string): Token[] {
  const tokens: Token[] = [];
  const re = /[a-z0-9]+/g; // tylko pismo łacińskie (po złożeniu)
  let m: RegExpExecArray | null;
  while ((m = re.exec(norm))) tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return tokens;
}

function tolerance(len: number): number {
  return len >= 10 ? 2 : 1;
}

function fuzzyMatches(norm: string): { rule: RuleId; start: number; end: number }[] {
  const out: { rule: RuleId; start: number; end: number }[] = [];
  const tokens = tokenize(norm);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.text.length < 7) continue;
    for (const target of FUZZY_TARGETS) {
      // „cochineal red A” to E124, nie E120
      if (target.word === 'cochineal' && /^\s+red\s+a(?![a-z0-9])/.test(norm.slice(t.end))) continue;
      // „czerwień koszenilowa A” (PL nazwa E124, barwnik syntetyczny) – też nie E120 (poprawka w Skanerze produktów 1.0)
      if (target.rule === 'e120' && (/^\s+a(?![a-z0-9])/.test(norm.slice(t.end)) || /^[^a-z0-9]{0,3}e\s?124(?![0-9])/.test(norm.slice(t.end)))) continue;
      const tol = tolerance(target.word.length);
      const w = target.word;
      // całe słowo albo przedrostek (końcówki fleksyjne: świerszcza, mącznika…)
      const cands = new Set<string>([t.text]);
      for (const L of [w.length - 1, w.length, w.length + 1]) {
        if (L <= t.text.length) cands.add(t.text.slice(0, L));
      }
      let best = tol + 1;
      for (const c of cands) best = Math.min(best, levenshtein(c, w, tol));
      if (best <= tol) {
        out.push({ rule: target.rule, start: t.start, end: t.end });
        break;
      }
    }
    // „Acheta domesticus" z błędami OCR: oba słowa rozmyte (samo „domesticus" nic nie znaczy)
    if (t.text.length >= 9 && i > 0) {
      const prev = tokens[i - 1];
      if (
        levenshtein(t.text, 'domesticus', 2) <= 2 &&
        prev.text.length >= 5 &&
        levenshtein(prev.text, 'acheta', 1) <= 1
      ) {
        out.push({ rule: 'acheta', start: prev.start, end: t.end });
      }
    }
  }
  return out;
}

/* ---------- główna funkcja ---------- */

export interface TextInput {
  text: string;
  source: string;
}

const CONTEXT = 40;

interface RawMatch {
  rule: RuleId;
  start: number;
  end: number;
  fuzzy: boolean;
}

/** Zostawia najdłuższe dopasowania, usuwa nakładające się (np. „lesser mealworm" vs „mealworm"). */
function resolveOverlaps(matches: RawMatch[]): RawMatch[] {
  const sorted = [...matches].sort(
    (a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start || Number(a.fuzzy) - Number(b.fuzzy),
  );
  const kept: RawMatch[] = [];
  for (const m of sorted) {
    if (kept.some((k) => m.start < k.end && k.start < m.end)) continue;
    kept.push(m);
  }
  return kept.sort((a, b) => a.start - b.start);
}

export function detectInText(input: TextInput): Hit[] {
  const original = joinHyphenation(input.text);
  const folded: Folded = foldWithMap(original);
  const norm = folded.text;
  const raw: RawMatch[] = [];
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.re.exec(norm))) {
      if (m[0].length === 0) {
        p.re.lastIndex++;
        continue;
      }
      raw.push({ rule: p.rule, start: m.index, end: m.index + m[0].length, fuzzy: false });
    }
  }
  const exactSpans = raw.slice();
  for (const f of fuzzyMatches(norm)) {
    // pomiń, jeśli to samo miejsce złapała już reguła dokładna
    if (exactSpans.some((e) => f.start < e.end && e.start < f.end)) continue;
    raw.push({ ...f, fuzzy: true });
  }
  return resolveOverlaps(raw).map((m) => {
    const start = folded.starts[m.start];
    const end = folded.ends[m.end - 1];
    return {
      rule: m.rule,
      matched: original.slice(start, end),
      start,
      end,
      before: original.slice(Math.max(0, start - CONTEXT), start),
      after: original.slice(end, end + CONTEXT),
      source: input.source,
      fuzzy: m.fuzzy,
    };
  });
}

/** Tagi OFF (np. „en:e120", „en:cricket-powder") -> tekst i trafienia. */
export function detectInTags(tags: string[] | undefined, source: string): Hit[] {
  if (!tags?.length) return [];
  const hits: Hit[] = [];
  for (const tag of tags) {
    const t = String(tag).toLowerCase();
    const code = /^(?:[a-z]{2,3}(?:-[a-z]{2,4})?:)?(?:e|ins)[\s-]?(120|904)(?:[a-z]{1,3})?$/.exec(t); // en:e120, pl:e120i, en:ins904
    if (code) {
      hits.push({
        rule: `e${code[1]}` as RuleId,
        matched: tag,
        start: 0,
        end: tag.length,
        before: '',
        after: '',
        source,
        fuzzy: false,
        fromTag: true,
      });
      continue;
    }
    const readable = String(tag).replace(/^[a-z]{2,3}(?:-[a-z]{2,4})?:/i, '').replace(/[-_]+/g, ' ');
    for (const h of detectInText({ text: readable, source })) {
      hits.push({ ...h, matched: tag, before: '', after: '', fromTag: true });
    }
  }
  return hits;
}

/* ---------- jakość tekstu i werdykt ---------- */

export interface TextQuality {
  ok: boolean;
  words: number;
  letterRatio: number;
  reason?: string;
  /** kod przyczyny – do tłumaczenia w interfejsie */
  code?: 'empty' | 'few' | 'noise' | 'lowocr';
}

/** Progi pewności OCR: poniżej OCR_MIN – „nie da się ustalić”; do OCR_WARN – zielony tylko z ostrzeżeniem. */
export const OCR_MIN = 55;
export const OCR_WARN = 70;

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\u30FC\u3005]/gu;

/** Czy tekst wygląda na sensowny skład (a nie szum OCR / pusty). */
export function assessTextQuality(text: string, ocrConfidence?: number): TextQuality {
  const trimmed = (text ?? '').trim();
  const compact = trimmed.replace(/\s+/g, '');
  if (!compact.length) return { ok: false, words: 0, letterRatio: 0, reason: 'Brak tekstu.', code: 'empty' };
  const letters = (compact.match(/\p{L}/gu) ?? []).length;
  const letterRatio = letters / compact.length;
  // pismo bez spacji (chiński, japoński, tajski): co 2 znaki liczymy jak jedno słowo
  const cjkChars = (trimmed.match(CJK_RE) ?? []).length;
  const noCjk = trimmed.replace(CJK_RE, ' ');
  const words = (noCjk.match(/\p{L}{3,}/gu) ?? []).length + Math.floor(cjkChars / 2);
  // OCR (podana pewność) wymaga więcej słów; skład z bazy lub wpisany ręcznie może być krótki („woda, sól")
  const minWords = ocrConfidence !== undefined ? 4 : 1;
  if (words < minWords) return { ok: false, words, letterRatio, reason: 'Rozpoznano zbyt mało słów.', code: 'few' };
  if (letterRatio < 0.55)
    return { ok: false, words, letterRatio, reason: 'Tekst zawiera dużo przypadkowych znaków.', code: 'noise' };
  if (ocrConfidence !== undefined && ocrConfidence < OCR_MIN)
    return { ok: false, words, letterRatio, reason: 'Rozpoznawanie tekstu ze zdjęcia jest zbyt niepewne.', code: 'lowocr' };
  return { ok: true, words, letterRatio };
}

export type Verdict = 'green' | 'red' | 'unknown';

export interface Analysis {
  verdict: Verdict;
  hits: Hit[];
  quality: TextQuality;
  reason?: string;
  /** zielony, ale odczyt OCR był niepewny (OCR_MIN–OCR_WARN) */
  lowConfidence?: boolean;
}

export interface AnalyzeInput {
  texts: TextInput[];
  /** tagi dodatków / składników z OFF */
  tagLists?: { tags: string[] | undefined; source: string }[];
  ocrConfidence?: number;
}

function dedupeHits(hits: Hit[]): Hit[] {
  const seen = new Set<string>();
  return hits.filter((h) => {
    const key = `${h.rule}|${normalize(h.matched).replace(/\s+/g, ' ').trim()}|${h.before.slice(-15)}|${h.after.slice(0, 15)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function analyze(input: AnalyzeInput): Analysis {
  const nonEmpty = input.texts.filter((t) => t.text?.trim());
  // identyczne teksty (np. ingredients_text == ingredients_text_pl) analizujemy raz
  const uniq: TextInput[] = [];
  const seenText = new Set<string>();
  for (const t of nonEmpty) {
    const k = normalize(t.text).replace(/\s+/g, ' ').trim();
    if (seenText.has(k)) continue;
    seenText.add(k);
    uniq.push(t);
  }
  let hits: Hit[] = [];
  for (const t of uniq) hits.push(...detectInText(t));
  for (const tl of input.tagLists ?? []) hits.push(...detectInTags(tl.tags, tl.source));
  hits = dedupeHits(hits);
  // trafienie ze znacznika bazy nie powtarza tej samej reguły, którą już pokazał cytat z tekstu
  const textRules = new Set(hits.filter((h) => !h.fromTag).map((h) => h.rule));
  hits = hits.filter((h) => !h.fromTag || !textRules.has(h.rule));
  const seenTagRule = new Set<string>();
  hits = hits.filter((h) => {
    if (!h.fromTag) return true;
    if (seenTagRule.has(h.rule)) return false;
    seenTagRule.add(h.rule);
    return true;
  });

  const combined = uniq.map((t) => t.text).join('\n');
  const quality = assessTextQuality(combined, input.ocrConfidence);

  if (hits.length) return { verdict: 'red', hits, quality };
  if (!quality.ok)
    return {
      verdict: 'unknown',
      hits: [],
      quality,
      reason: quality.reason ?? 'Brak wystarczających danych o składzie.',
    };
  const lowConfidence = input.ocrConfidence !== undefined && input.ocrConfidence < OCR_WARN;
  return { verdict: 'green', hits: [], quality, lowConfidence };
}
