/**
 * Wykrywanie substancji z listy (src/dataset.json) w tekście etykiety. Czysta logika (bez DOM).
 *
 * Zasady:
 *  - tekst jest składany (fold.ts) z mapą pozycji z powrotem do oryginału: wielkość liter, akcenty, szerokość znaków CJK nie mają znaczenia;
 *  - kolejność wagi: terms_strong (s) → synonimy (y) → aliasy (a, niższa waga przy konfliktach i oznaczone jako słabsze);
 *  - kody E / INS (też „E 171”, „E-171”, cyrylicka „Е171”) i CI działają niezależnie od języka;
 *  - skróty niejednoznaczne (BPA, TiO2, MIT, lead…) tylko jako samodzielny element listy składników;
 *  - dopasowanie rozmyte (szum OCR) tylko dla kodów E i terminów jednowyrazowych ≥ 8 znaków, tylko dla tekstu z OCR;
 *  - trafienia w negacji („BPA free”, „bez parabenów”, „sans”, „ohne”, „-free”…) są pomijane i listowane osobno;
 *  - poziom (czerwony/bursztynowy) zależy od kategorii (żywność / kosmetyki / chemia) – patrz Ctx w zestawie danych.
 */
import { DATA, type Category, type Ctx, type Entry, type Tier } from './dataset';
import { fold, foldWithMap } from './fold';

export type { Category, Tier };
export type Verdict = 'red' | 'amber' | 'green' | 'unknown';

export type HitKind = 'listed' | 'paraben' | 'pfas' | 'othercat' | 'caffeine';

export interface Hit {
  kind: HitKind;
  entryId?: string;
  /** kategoria, według której oceniono trafienie (dla 'othercat': pierwotna kategoria substancji) */
  category?: Category;
  tier?: Tier;
  iarcOnly?: boolean;
  weight: 's' | 'y' | 'a' | 'e';
  matched: string;
  start: number;
  end: number;
  before: string;
  after: string;
  source: string;
  fuzzy: boolean;
  fromTag?: boolean;
  negated?: boolean;
}

export const ENTRIES: Entry[] = DATA.entries;
const BY_ID = new Map(ENTRIES.map((e) => [e.id, e]));
export const entryById = (id: string): Entry | undefined => BY_ID.get(id);

/* ---------- normalizacja ---------- */

export function normalize(text: string): string {
  return foldWithMap(text).text;
}

export function joinHyphenation(text: string): string {
  return text.replace(/(\p{L})[-\u00AD]\s*[\r\n]+\s*(\p{L})/gu, '$1$2');
}

/* ---------- wzorce ---------- */

const WC = '\\p{L}\\p{M}\\p{N}';
const CJKS = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}';
const B = `(?:(?<![${WC}])|(?<=[${CJKS}]))`;
const CJK_TEST = new RegExp(`[${CJKS}]`, 'u');
const EB = `(?:(?<![${WC}])|(?<=[${CJKS}]))`;
const EEND = '(?![0-9\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}])';
/** „E” w trzech alfabetach (łacińskie e, grecka epsilon, cyrylicka ie) + INS/ИНС */
const ELET = '(?:e|ε|е|ins|инс)';
/** „E 250 mg” itp. (witamina E, jednostki) to nie kod dodatku */
const NOUNIT = '(?!\\s?(?:mg|mcg|ug|g|iu|ui|ml|kcal|kj|l)(?![\\p{L}]))';
const NEG_SUFFIX = 'free|frei|fri|vrij|libre|mentes|siz|suz';
const END_WORD = `(?:(?<n>${NEG_SUFFIX})|\\p{L}{0,3})(?![${WC}])`;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DIGIT_OCR: Record<string, string> = { '0': '[0o]', '1': '[1li]', '5': '[5s]', '8': '[8b]' };
function codeDigits(code: string): string {
  return code
    .split('')
    .map((c) => DIGIT_OCR[c] ?? escapeRe(c))
    .join('');
}

interface Pattern {
  entry: number;
  weight: 's' | 'y' | 'a' | 'e';
  re: RegExp;
  kind: 'term' | 'ecode' | 'ci';
}

const PATTERNS: Pattern[] = [];
interface Abbr {
  entry: number;
  text: string;
  caseSensitive: boolean;
}
const ABBRS: Abbr[] = [];
/** (znormalizowany) pojedynczy wyraz łaciński ≥ 8 znaków → cele dopasowania rozmytego */
const FUZZY_TARGETS: { word: string; entry: number; weight: 's' | 'y' | 'a' }[] = [];

ENTRIES.forEach((e, idx) => {
  for (const t of e.terms) {
    if (t.a) {
      ABBRS.push({ entry: idx, text: t.t, caseSensitive: /[A-Z0-9]/.test(t.t) });
      continue;
    }
    const f = fold(t.t);
    if (!f) continue;
    const cjk = CJK_TEST.test(f);
    const body = f
      .split(' ')
      .map(escapeRe)
      .join('\\s+');
    const src = cjk ? body : `${B}${body}${END_WORD}`;
    PATTERNS.push({ entry: idx, weight: t.w, re: new RegExp(src, 'gu'), kind: 'term' });
    if (!cjk && !f.includes(' ') && /^[a-z0-9]+$/.test(f) && f.length >= 8 && t.w !== 'a') {
      FUZZY_TARGETS.push({ word: f, entry: idx, weight: t.w });
    }
  }
  for (const code of e.e) {
    PATTERNS.push({
      entry: idx,
      weight: 'e',
      re: new RegExp(`${EB}${ELET}\\s{0,3}${codeDigits(code)}${EEND}${NOUNIT}`, 'gu'),
      kind: 'ecode',
    });
  }
  for (const ci of e.ci) {
    PATTERNS.push({
      entry: idx,
      weight: 'e',
      re: new RegExp(`${B}(?:c\\s?i|colou?r\\s+index)\\s{0,2}(?:no\\s)?${codeDigits(ci)}(?![0-9])`, 'gu'),
      kind: 'ci',
    });
  }
});

/** Wyjątki: dopasowanie jest pomijane, gdy tekst za nim pasuje (np. dozwolone barwniki tlenek/wodorotlenek chromu CI 77288/77289). */
const EXCLUDE_AFTER: Record<string, RegExp> = {
  chromium: /^\s*(?:iii\s+)?(?:oxide|hydroxide|oxydes?|hydroxyde|oksyd|tlenek|wodorotlenek)/u,
};
const EXCLUDE_BEFORE: Record<string, RegExp> = {
  chromium: /(?:hydrated|oxide|hydroxide)\s+$/u,
};

/* ---------- negacja ---------- */

const NEG_WORDS_BEFORE = new Set(
  ['bez', 'sans', 'ohne', 'sin', 'senza', 'zonder', 'sem', 'без', 'uden', 'utan', 'uten', 'ilman', 'mentes', 'fara', 'brez', 'without', 'walang', 'χωρις', 'بدون', 'ללא', 'bezi', 'be'].filter((w) => w !== 'be'),
);
const NEG_ADJ_BEFORE = new Set(['no', 'non']);
const NEG_WORDS_AFTER = new Set(['free', 'frei', 'fri', 'vrij', 'libre', 'libero', 'livre', 'vapaa', 'mentes', 'siz', 'icermez', 'olmadan', 'bezplatny', 'خالي', 'خال']);
const CJK_NEG_BEFORE = ['不含', '不添加', '无添加', '無添加', '不使用', '无', '無', 'ノン', '무첨가', '비함유', '不加'];
const CJK_NEG_AFTER = ['不含', 'フリー', '无添加', '無添加', '不使用', '불포함', '무첨가', '不添加', '-free'];

function wordsBefore(original: string, start: number, n: number): string[] {
  let seg = original.slice(Math.max(0, start - 80), start);
  // negacja nie przekracza przecinka, średnika, dwukropka ani końca zdania (inaczej „ohne Konservierungsstoffe, … Aspartam” gasiłoby trafienie)
  const cut = Math.max(...[...'.;,:\n。•，、：'].map((c) => seg.lastIndexOf(c)));
  if (cut >= 0) seg = seg.slice(cut + 1);
  const w = fold(seg).split(' ').filter(Boolean);
  return w.slice(-n);
}
function wordsAfter(original: string, end: number, n: number): string[] {
  let seg = original.slice(end, end + 60);
  const cut = seg.search(/[.;,:\n。•，、：]/u);
  if (cut >= 0) seg = seg.slice(0, cut);
  return fold(seg).split(' ').filter(Boolean).slice(0, n);
}

export function isNegated(original: string, start: number, end: number): boolean {
  const before = wordsBefore(original, start, 3);
  if (before.some((w) => NEG_WORDS_BEFORE.has(w))) return true;
  const last = before[before.length - 1];
  if (last && NEG_ADJ_BEFORE.has(last)) return true;
  // „free from / free of”
  if (before.length >= 2 && before[before.length - 2] === 'free' && ['from', 'of'].includes(last!)) return true;
  if (before.length >= 3 && before[before.length - 3] === 'free' && ['from', 'of'].includes(before[before.length - 2])) return true;
  const after = wordsAfter(original, end, 2);
  if (after.slice(0, 2).some((w) => NEG_WORDS_AFTER.has(w))) return true;
  // CJK
  const cb = original.slice(Math.max(0, start - 6), start);
  if (CJK_NEG_BEFORE.some((c) => cb.includes(c))) return true;
  const ca = original.slice(end, end + 6);
  if (CJK_NEG_AFTER.some((c) => ca.includes(c) || ca.toLowerCase().includes(c))) return true;
  return false;
}

/* ---------- dopasowanie ---------- */

export interface TextInput {
  text: string;
  source: string;
  /** tekst z OCR – włącza dopasowanie rozmyte */
  ocr?: boolean;
}

interface RawMatch {
  entry: number;
  weight: 's' | 'y' | 'a' | 'e';
  start: number;
  end: number;
  fuzzy: boolean;
  negSuffix?: boolean;
  kind: HitKind;
}

export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const WEIGHT_RANK = { e: 0, s: 0, y: 1, a: 2 } as const;
const CONTEXT = 40;

function tolerance(len: number): number {
  return len >= 12 ? 2 : 1;
}

function fuzzyMatches(norm: string, exact: RawMatch[]): RawMatch[] {
  const out: RawMatch[] = [];
  const re = /[a-z0-9]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(norm))) {
    const tok = m[0];
    if (tok.length < 8) continue;
    const start = m.index;
    const end = start + tok.length;
    if (exact.some((x) => start < x.end && x.start < end)) continue;
    for (const target of FUZZY_TARGETS) {
      const w = target.word;
      const tol = tolerance(w.length);
      if (Math.abs(tok.length - w.length) > tol + 3) continue;
      const cands = new Set<string>([tok]);
      for (const L of [w.length - 1, w.length, w.length + 1]) if (L <= tok.length && L >= 8) cands.add(tok.slice(0, L));
      let best = tol + 1;
      for (const c of cands) best = Math.min(best, levenshtein(c, w, tol));
      if (best <= tol) {
        out.push({ entry: target.entry, weight: target.weight, start, end, fuzzy: true, kind: 'listed' });
        break;
      }
    }
  }
  return out;
}

const LIST_BEFORE = /[,;:(\[/•·\n]\s*$/u;
const LIST_AFTER = /^\s*(?:[,;)\]/.•·\n]|$)/u;
const CONJ_BEFORE = /(?:\band|\bet|\bund|\bi|\by|\be|\bи|\boraz|\bor)\s+$/iu;
const CONJ_AFTER = /^\s+(?:and|et|und|i|y|e|и|oraz|or)\b/iu;

function abbrMatches(original: string, folded: { starts: number[]; ends: number[] }, normLen: number): { entry: number; start: number; end: number; standalone: boolean }[] {
  void folded;
  void normLen;
  const out: { entry: number; start: number; end: number; standalone: boolean }[] = [];
  for (const a of ABBRS) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(a.text)}(?![\\p{L}\\p{N}])`, a.caseSensitive ? 'gu' : 'giu');
    let m: RegExpExecArray | null;
    while ((m = re.exec(original))) {
      const s = m.index;
      const e = s + m[0].length;
      const pre = original.slice(Math.max(0, s - 30), s);
      const post = original.slice(e, e + 30);
      const standalone = (s === 0 || LIST_BEFORE.test(pre) || CONJ_BEFORE.test(pre)) && (LIST_AFTER.test(post) || CONJ_AFTER.test(post));
      out.push({ entry: a.entry, start: s, end: e, standalone });
    }
  }
  return out;
}

/**
 * Zwraca wszystkie trafienia w tekście dla danej kategorii.
 *  - category: kategoria produktu; trafienia substancji bez kontekstu w tej kategorii dostają kind 'othercat';
 *  - trafienia w negacji mają negated=true (nie wchodzą do werdyktu).
 */
export interface DetectOptions {
  /** napój: dodatkowo notatka informacyjna o kofeinie (nie wpływa na werdykt) */
  drink?: boolean;
}

export function detectInText(input: TextInput, category: Category, opts: DetectOptions = {}): Hit[] {
  const original = joinHyphenation(input.text);
  const folded = foldWithMap(original);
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
      const id = ENTRIES[p.entry].id;
      const ex = EXCLUDE_AFTER[id];
      if (ex && ex.test(norm.slice(m.index + m[0].length))) continue;
      const exb = EXCLUDE_BEFORE[id];
      if (exb && exb.test(norm.slice(Math.max(0, m.index - 14), m.index))) continue;
      raw.push({ entry: p.entry, weight: p.weight, start: m.index, end: m.index + m[0].length, fuzzy: false, negSuffix: !!m.groups?.n, kind: 'listed' });
    }
  }
  // skróty niejednoznaczne: pozycje w oryginale → w tekście złożonym przez odwrócenie mapy
  const origToNorm = new Map<number, number>();
  for (let i = 0; i < folded.starts.length; i++) if (!origToNorm.has(folded.starts[i])) origToNorm.set(folded.starts[i], i);
  const abbr = abbrMatches(original, folded, norm.length);
  const negatedAbbr: RawMatch[] = [];
  for (const a of abbr) {
    const ns = origToNorm.get(a.start);
    if (ns === undefined) continue;
    const ne = ns + (a.end - a.start);
    const neg = isNegated(original, a.start, a.end);
    const id = ENTRIES[a.entry].id;
    void id;
    if (neg) {
      negatedAbbr.push({ entry: a.entry, weight: 's', start: ns, end: ne, fuzzy: false, kind: 'listed', negSuffix: true });
    } else if (a.standalone) {
      raw.push({ entry: a.entry, weight: 's', start: ns, end: ne, fuzzy: false, kind: 'listed' });
    }
  }
  if (input.ocr) {
    for (const f of fuzzyMatches(norm, raw)) raw.push(f);
  }
  // rozstrzyganie nakładek: najpierw wpisy z kontekstem w tej kategorii, potem dłuższe, potem waga, potem dokładne
  const hasCtx = (idx: number) => (ENTRIES[idx].ctx[category] ? 0 : 1);
  const sorted = [...raw].sort(
    (a, b) =>
      hasCtx(a.entry) - hasCtx(b.entry) ||
      b.end - b.start - (a.end - a.start) ||
      WEIGHT_RANK[a.weight] - WEIGHT_RANK[b.weight] ||
      Number(a.fuzzy) - Number(b.fuzzy) ||
      a.start - b.start,
  );
  const kept: RawMatch[] = [];
  for (const m of sorted) {
    if (kept.some((k) => m.start < k.end && k.start < m.end)) continue;
    kept.push(m);
  }
  // paraben spoza listy + PFAS (informacyjnie) – na tekście złożonym
  for (const g of genericMatches(norm, kept, !!opts.drink)) kept.push(g);
  for (const n of negatedAbbr) {
    if (!kept.some((k) => n.start < k.end && k.start < n.end)) kept.push(n);
  }
  kept.sort((a, b) => a.start - b.start);

  const hits: Hit[] = [];
  for (const m of kept) {
    const start = folded.starts[m.start];
    const end = folded.ends[m.end - 1];
    const base = {
      matched: original.slice(start, end),
      start,
      end,
      before: original.slice(Math.max(0, start - CONTEXT), start),
      after: original.slice(end, end + CONTEXT),
      source: input.source,
      fuzzy: m.fuzzy,
    };
    const negated = m.negSuffix || isNegated(original, start, end);
    if (m.kind === 'caffeine') {
      hits.push({ kind: 'caffeine', weight: 's', ...base, negated });
      continue;
    }
    if (m.kind === 'pfas') {
      hits.push({ kind: 'pfas', weight: 's', ...base, negated });
      continue;
    }
    if (m.kind === 'paraben') {
      hits.push({ kind: 'paraben', tier: 'amber', category, weight: 's', ...base, negated });
      continue;
    }
    const e = ENTRIES[m.entry];
    const ctx: Ctx | undefined = e.ctx[category];
    if (ctx) {
      hits.push({ kind: 'listed', entryId: e.id, category, tier: ctx.tier, iarcOnly: ctx.iarcOnly, weight: m.weight, ...base, negated });
    } else {
      const primary = e.ctx[e.cat]!;
      hits.push({ kind: 'othercat', entryId: e.id, category: e.cat, tier: primary.tier, iarcOnly: primary.iarcOnly, weight: m.weight, ...base, negated });
    }
  }
  return hits;
}

/** Paraben niewymieniony na liście (…paraben) i ogólne określenia PFAS – wyszukiwane w tekście złożonym. */
function genericMatches(norm: string, kept: RawMatch[], drink: boolean): RawMatch[] {
  const out: RawMatch[] = [];
  const overlaps = (s: number, e: number) => kept.some((k) => s < k.end && k.start < e) || out.some((k) => s < k.end && k.start < e);
  const re = new RegExp(`${B}([\\p{L}]*paraben[\\p{L}]*)(?![${WC}])`, 'gu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(norm))) {
    let s = m.index;
    const e = s + m[0].length;
    const tok = m[1];
    if (/^parabens?$|^parabeny$|^parabenow$|^parabene$|^parabenes$|^parabeni$|^parabenen$/.test(tok)) {
      // „heptyl paraben”: poprzedni wyraz na -yl należy do nazwy
      const prev = /([\p{L}]+yl)\s+$/u.exec(norm.slice(Math.max(0, s - 24), s));
      if (prev) s -= prev[0].length;
    }
    if (overlaps(s, e)) continue;
    out.push({ entry: -1, weight: 's', start: s, end: e, fuzzy: false, kind: 'paraben', negSuffix: new RegExp(`(?:${NEG_SUFFIX})$`).test(tok) && tok !== 'paraben' });
  }
  const re2 = new RegExp(`(?<![${WC}])((?:per|poly)fluoro[\\p{L}]*|fluoropolymer[\\p{L}]*|polytetrafluoroethylene|ptfe|pfas)(?![${WC}])`, 'gu');
  while ((m = re2.exec(norm))) {
    const s = m.index;
    const e = s + m[0].length;
    if (overlaps(s, e)) continue;
    out.push({ entry: -1, weight: 's', start: s, end: e, fuzzy: false, kind: 'pfas' });
  }
  if (drink && CAFFEINE_RE) {
    CAFFEINE_RE.lastIndex = 0;
    while ((m = CAFFEINE_RE.exec(norm))) {
      const s = m.index;
      const e = s + m[0].length;
      if (overlaps(s, e)) continue;
      out.push({ entry: -1, weight: 's', start: s, end: e, fuzzy: false, kind: 'caffeine', negSuffix: new RegExp(`(?:${NEG_SUFFIX})$`).test(m[0]) });
    }
  }
  return out;
}

const CAFFEINE_RE: RegExp | null = (() => {
  const terms = [...new Set(DATA.drinks.caffeine.terms.map((t) => fold(t)).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!terms.length) return null;
  const esc = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![${WC}])(?:${esc.join('|')})[\\p{L}]{0,3}(?:-?(?:${NEG_SUFFIX}))?(?![${WC}])`, 'gu');
})();

/** Tagi OFF (np. „en:e171”, „en:titanium-dioxide”) → trafienia. */
export function detectInTags(tags: string[] | undefined, source: string, category: Category): Hit[] {
  if (!tags?.length) return [];
  const hits: Hit[] = [];
  for (const tag of tags) {
    const t = String(tag).toLowerCase();
    const code = /^(?:[a-z]{2,3}(?:-[a-z]{2,4})?:)?(?:e|ins)[\s-]?(\d{3,4}[a-z]?)$/.exec(t);
    if (code) {
      ENTRIES.forEach((e) => {
        if (!e.e.includes(code[1])) return;
        const ctx = e.ctx[category];
        const base = { weight: 'e' as const, matched: tag, start: 0, end: tag.length, before: '', after: '', source, fuzzy: false, fromTag: true };
        if (ctx) hits.push({ kind: 'listed', entryId: e.id, category, tier: ctx.tier, iarcOnly: ctx.iarcOnly, ...base });
        else hits.push({ kind: 'othercat', entryId: e.id, category: e.cat, tier: e.ctx[e.cat]!.tier, iarcOnly: e.ctx[e.cat]!.iarcOnly, ...base });
      });
      continue;
    }
    const readable = String(tag).replace(/^[a-z]{2,3}(?:-[a-z]{2,4})?:/i, '').replace(/[-_]+/g, ' ');
    for (const h of detectInText({ text: readable, source }, category)) {
      hits.push({ ...h, matched: tag, before: '', after: '', fromTag: true });
    }
  }
  return hits;
}

/* ---------- jakość tekstu ---------- */

export interface TextQuality {
  ok: boolean;
  words: number;
  letterRatio: number;
  reason?: string;
  code?: 'empty' | 'few' | 'noise' | 'lowocr';
}

/** Progi pewności OCR: poniżej OCR_MIN – „nie da się ustalić”; do OCR_WARN – zielony tylko z ostrzeżeniem. */
export const OCR_MIN = 55;
export const OCR_WARN = 70;

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\u30FC\u3005]/gu;

export function assessTextQuality(text: string, ocrConfidence?: number): TextQuality {
  const trimmed = (text ?? '').trim();
  const compact = trimmed.replace(/\s+/g, '');
  if (!compact.length) return { ok: false, words: 0, letterRatio: 0, reason: 'Brak tekstu.', code: 'empty' };
  const letters = (compact.match(/\p{L}/gu) ?? []).length;
  const letterRatio = letters / compact.length;
  const cjkChars = (trimmed.match(CJK_RE) ?? []).length;
  const noCjk = trimmed.replace(CJK_RE, ' ');
  const words = (noCjk.match(/\p{L}{3,}/gu) ?? []).length + Math.floor(cjkChars / 2);
  const minWords = ocrConfidence !== undefined ? 4 : 1;
  if (words < minWords) return { ok: false, words, letterRatio, reason: 'Rozpoznano zbyt mało słów.', code: 'few' };
  if (letterRatio < 0.55) return { ok: false, words, letterRatio, reason: 'Tekst zawiera dużo przypadkowych znaków.', code: 'noise' };
  if (ocrConfidence !== undefined && ocrConfidence < OCR_MIN)
    return { ok: false, words, letterRatio, reason: 'Rozpoznawanie tekstu ze zdjęcia jest zbyt niepewne.', code: 'lowocr' };
  return { ok: true, words, letterRatio };
}

/* ---------- werdykt ---------- */

export interface Analysis {
  verdict: Verdict;
  /** trafienia liczone do werdyktu (czerwone / bursztynowe) */
  hits: Hit[];
  /** informacyjnie: PFAS (grupa), substancje z listy innej kategorii – nie wpływają na werdykt */
  info: Hit[];
  /** pominięte, bo w negacji („bez…”, „…-free”) */
  negated: Hit[];
  quality: TextQuality;
  category: Category;
  reason?: string;
  lowConfidence?: boolean;
  caffeine?: CaffeineNote;
}

export interface AnalyzeInput {
  texts: TextInput[];
  tagLists?: { tags: string[] | undefined; source: string }[];
  ocrConfidence?: number;
  category: Category;
  /** produkt jest napojem (kategoria „Napoje”): notatka o kofeinie */
  drink?: boolean;
  /** zawartość kofeiny z bazy (mg/l), jeśli dostępna */
  caffeineMgL?: number;
}

export interface CaffeineNote {
  /** kofeina wymieniona w składzie */
  mentioned: boolean;
  mgL?: number;
  /** true: powyżej progu 150 mg/l z rozporządzenia 1169/2011 (wymagane ostrzeżenie); false: poniżej; undefined: brak danych o stężeniu */
  above?: boolean;
}

function hitKey(h: Hit): string {
  return `${h.kind}|${h.entryId ?? ''}|${normalize(h.matched).replace(/\s+/g, ' ').trim()}|${h.before.slice(-15)}|${h.after.slice(0, 15)}`;
}

export function analyze(input: AnalyzeInput): Analysis {
  const category = input.category;
  const nonEmpty = input.texts.filter((t) => t.text?.trim());
  const uniq: TextInput[] = [];
  const seenText = new Set<string>();
  for (const t of nonEmpty) {
    const k = normalize(t.text).replace(/\s+/g, ' ').trim();
    if (seenText.has(k)) continue;
    seenText.add(k);
    uniq.push(t);
  }
  let all: Hit[] = [];
  for (const t of uniq) all.push(...detectInText(t, category, { drink: input.drink }));
  for (const tl of input.tagLists ?? []) all.push(...detectInTags(tl.tags, tl.source, category));
  // deduplikacja
  const seen = new Set<string>();
  all = all.filter((h) => {
    const k = hitKey(h);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // trafienie ze znacznika bazy nie powtarza tej samej substancji pokazanej już cytatem z tekstu
  const textKeys = new Set(all.filter((h) => !h.fromTag).map((h) => `${h.kind}|${h.entryId ?? ''}`));
  all = all.filter((h) => !h.fromTag || !textKeys.has(`${h.kind}|${h.entryId ?? ''}`));
  const seenTag = new Set<string>();
  all = all.filter((h) => {
    if (!h.fromTag) return true;
    const k = `${h.kind}|${h.entryId ?? ''}`;
    if (seenTag.has(k)) return false;
    seenTag.add(k);
    return true;
  });

  const negated = all.filter((h) => h.negated);
  const live = all.filter((h) => !h.negated);
  // negacja w jednym zapisie nie unieważnia tej samej substancji znalezionej bez negacji gdzie indziej
  const hits = live.filter((h) => (h.kind === 'listed' || h.kind === 'paraben') && h.tier);
  const info = live.filter((h) => h.kind === 'pfas' || h.kind === 'othercat');
  const cafHit = live.find((h) => h.kind === 'caffeine');
  let caffeine: CaffeineNote | undefined;
  if (input.drink && (cafHit || input.caffeineMgL !== undefined)) {
    const mgL = input.caffeineMgL;
    caffeine = { mentioned: !!cafHit || (mgL !== undefined && mgL > 0), mgL, above: mgL === undefined ? undefined : mgL > DATA.drinks.caffeine.thresholdMgL };
  }
  const negOnly = negated.filter((n) => !live.some((l) => l.kind === n.kind && l.entryId === n.entryId));

  const combined = uniq.map((t) => t.text).join('\n');
  const quality = assessTextQuality(combined, input.ocrConfidence);
  const base = { hits, info, negated: negOnly, quality, category, caffeine };

  if (hits.some((h) => h.tier === 'red')) return { verdict: 'red', ...base };
  if (hits.length) return { verdict: 'amber', ...base };
  if (!quality.ok) return { verdict: 'unknown', ...base, reason: quality.reason ?? 'Brak wystarczających danych o składzie.' };
  const lowConfidence = input.ocrConfidence !== undefined && input.ocrConfidence < OCR_WARN;
  return { verdict: 'green', ...base, lowConfidence };
}

/* ---------- widok trafienia (UI / testy) ---------- */

export interface HitView {
  title: string;
  reason: string;
  tier?: Tier;
  iarcOnly: boolean;
  sources: { label: string; url: string }[];
}

/** Skraca opis źródła do czytelnej etykiety (bez cytowanego wiersza tabeli). */
export function shortRef(ref: string): string {
  return ref.replace(/\s*\(e\.g\. .*$/s, '').replace(/\s+/g, ' ').trim();
}

export function hitView(h: Hit, lang: 'pl' | 'en'): HitView | null {
  if (h.kind === 'listed' || h.kind === 'othercat') {
    const e = entryById(h.entryId!);
    if (!e) return null;
    const ctx = e.ctx[h.category!]!;
    const seenUrl = new Set<string>();
    const sources = ctx.basis
      .filter((b) => {
        if (seenUrl.has(b.ref)) return false;
        seenUrl.add(b.ref);
        return true;
      })
      .map((b) => ({ label: shortRef(b.ref), url: b.url }));
    return { title: e.name[lang], reason: ctx.reason[lang], tier: ctx.tier, iarcOnly: ctx.iarcOnly, sources };
  }
  return null;
}

/** OFF: caffeine_100g (g/100 g; dla napojów 1 g/100 ml ≈ 1 g/100 g) → mg/l. */
export function caffeineMgLFromNutriments(n: Record<string, unknown> | undefined): number | undefined {
  if (!n) return undefined;
  const raw = n['caffeine_100g'] ?? n['caffeine'];
  const v = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN;
  if (!Number.isFinite(v) || v < 0) return undefined;
  return Math.round(v * 10000 * 100) / 100;
}
