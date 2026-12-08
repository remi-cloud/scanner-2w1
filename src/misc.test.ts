import { describe, expect, it } from 'vitest';
import { assessTextQuality, analyze, OCR_MIN, OCR_WARN } from './detector';
import { fold, foldWithMap } from './fold';
import { autoLangs, bcpToTess, OCR_LANGS, OCR_LANG_CODES, OFF_LANG_CODES, PRESETS } from './langs';
import { checkBarcode, collectTagLists, collectTexts, OFF_FIELDS, productTitle, cleanOffText, fetchProduct, sourceOrder, type OffProduct } from './off';
import { detectorCategory, isDrink, modeFromSource } from './product';
import { cleanOcrText, resolveChoice } from './ocr';
import { plausible } from './scanner';

describe('fold – normalizacja Unicode', () => {
  it('diakrytyki, ligatury, szerokie znaki, końcowe ς', () => {
    expect(fold('Świerszcz ŁĄKA Straße Œuf')).toBe('swierszcz laka strasse oeuf');
    expect(fold('ＥＸＰ １２０')).toBe('exp 120');
    expect(fold('ΚΑΡΜΊΝΗΣ')).toBe('καρμινησ');
    expect(fold('コオロギ')).toBe('コオロギ');
    expect(fold('こおろぎ')).toBe('コオロギ');
  });
  it('mapa pozycji wskazuje oryginał', () => {
    const f = foldWithMap('Aß—x');
    expect(f.text).toBe('ass x');
    expect(f.starts[1]).toBe(1);
    expect(f.ends[2]).toBe(2);
  });
});

describe('progi pewności OCR', () => {
  const good = 'cukier woda sól mąka drożdże olej';
  it('poniżej OCR_MIN → nie da się ustalić', () => {
    expect(analyze({ texts: [{ text: good, source: 'o' }], ocrConfidence: OCR_MIN - 1, category: 'food' }).verdict).toBe('unknown');
    expect(analyze({ texts: [{ text: good, source: 'o' }], ocrConfidence: OCR_MIN - 1, category: 'food' }).quality.code).toBe('lowocr');
  });
  it('OCR_MIN…OCR_WARN → zielony z ostrzeżeniem', () => {
    const a = analyze({ texts: [{ text: good, source: 'o' }], ocrConfidence: OCR_WARN - 1, category: 'food' });
    expect(a.verdict).toBe('green');
    expect(a.lowConfidence).toBe(true);
  });
  it('≥ OCR_WARN → zielony bez ostrzeżenia', () => {
    const a = analyze({ texts: [{ text: good, source: 'o' }], ocrConfidence: OCR_WARN, category: 'food' });
    expect(a.verdict).toBe('green');
    expect(a.lowConfidence).toBe(false);
  });
  it('pismo bez spacji (CJK) liczy się jako słowa', () => {
    expect(assessTextQuality('原材料名：砂糖、小麦粉、食塩、植物油脂', 80).ok).toBe(true);
  });
});

describe('cleanOcrText', () => {
  it('skleja dzielenie wyrazów i zwija białe znaki', () => {
    expect(cleanOcrText('dwutle-\nnek  tytanu\n\n10 %')).toBe('dwutlenek tytanu 10 %');
  });
  it('usuwa spacje między znakami CJK (Tesseract wstawia je między znaki)', () => {
    expect(cleanOcrText('酸 化 チ タ ン')).toBe('酸化チタン');
    expect(cleanOcrText('二 氧 化 钛')).toBe('二氧化钛');
    expect(cleanOcrText('sugar titanium dioxide')).toBe('sugar titanium dioxide');
  });
});

describe('języki', () => {
  it('BCP-47 → Tesseract', () => {
    expect(bcpToTess('nb-NO')).toBe('nor');
    expect(bcpToTess('pt-BR')).toBe('por');
    expect(bcpToTess('zh-Hant-TW')).toBe('chi_tra');
    expect(bcpToTess('zh-CN')).toBe('chi_sim');
    expect(bcpToTess('es-419')).toBe('spa');
    expect(bcpToTess('sr-Latn')).toBe('srp_latn');
    expect(bcpToTess('xx')).toBeUndefined();
  });
  it('auto: języki przeglądarki + angielski, bez duplikatów, max 3', () => {
    expect(autoLangs(['pl-PL', 'en-US'])).toEqual(['pol', 'eng']);
    expect(autoLangs(['nb-NO', 'de-DE', 'fr'])).toEqual(['nor', 'deu', 'eng']);
    expect(autoLangs(['xx'])).toEqual(['eng']);
  });
  it('wybór użytkownika', () => {
    expect(resolveChoice('rus', ['pl'])).toEqual(['rus', 'eng']);
    expect(resolveChoice('eng', ['pl'])).toEqual(['eng']);
    expect(resolveChoice('preset:nordic', ['pl'])).toEqual(['nor', 'swe', 'dan', 'fin', 'eng']);
    expect(resolveChoice('auto', ['ja-JP'])).toEqual(['jpn', 'eng']);
    expect(resolveChoice('śmieć', ['pl-PL'])).toEqual(['pol', 'eng']);
  });
  it('lista OCR obejmuje wymagane języki i pisma', () => {
    for (const c of ['rus', 'ukr', 'ell', 'ara', 'heb', 'chi_sim', 'chi_tra', 'jpn', 'kor', 'tha', 'hin', 'tur', 'vie', 'nor', 'swe', 'dan', 'fin', 'deu', 'fra', 'spa', 'por', 'ita', 'pol', 'eng'])
      expect(OCR_LANG_CODES.has(c)).toBe(true);
    expect(OCR_LANGS.length).toBeGreaterThanOrEqual(90);
    for (const p of PRESETS) for (const c of p.codes) expect(OCR_LANG_CODES.has(c)).toBe(true);
  });
  it('wszystkie pola ingredients_text_<kod> OFF są w zapytaniu', () => {
    expect(OFF_LANG_CODES).toHaveLength(189);
    expect(OFF_FIELDS).toContain('ingredients_text_nb');
    expect(OFF_FIELDS).toContain('ingredients_text_zh');
    expect(OFF_FIELDS).toContain('ingredients_tags');
  });
});

describe('OFF – wiele języków i znaczniki', () => {
  const p: OffProduct = {
    lang: 'nb',
    product_name: '',
    product_name_nb: 'Melkesjokolade',
    ingredients_text: 'Sukker, _tørrmelk_, rosiner',
    ingredients_text_nb: 'Sukker, _tørrmelk_, rosiner',
    ingredients_text_sv: 'Socker, torrmjölk, russin',
    ingredients_text_ja: '砂糖、二酸化チタン',
    additives_tags: ['en:e171'],
    ingredients: [{ id: 'en:sugar' }, { id: 'en:titanium-dioxide' }],
  };
  it('zbiera teksty ze wszystkich języków bez duplikatów i czyści podkreślenia', () => {
    const t = collectTexts(p);
    expect(t.map((x) => x.lang)).toEqual(['nb', 'sv', 'ja']);
    expect(t[0].text).toBe('Sukker, tørrmelk, rosiner');
  });
  it('analiza obejmuje język, którego nie znaliśmy z góry (ja) i znaczniki taksonomii', () => {
    const a = analyze({
      texts: collectTexts(p).map((x) => ({ text: x.text, source: x.lang })),
      tagLists: collectTagLists(p).map((x) => ({ tags: x.tags, source: x.source })),
      category: 'food',
    });
    expect(a.verdict).toBe('red');
    expect(a.hits.map((h) => h.entryId)).toContain('e171-titanium-dioxide');
  });
  it('ten sam produkt jako kosmetyk: dwutlenek tytanu jest bursztynowy', () => {
    const a = analyze({ texts: [{ text: 'Aqua, CI 77891', source: 't' }], category: 'cosmetic' });
    expect(a.verdict).toBe('amber');
  });
  it('nazwa produktu: fallback do product_name_<język>', () => expect(productTitle(p)).toBe('Melkesjokolade'));
  it('cleanOffText', () => expect(cleanOffText('_mleko_  i _jaja_')).toBe('mleko i jaja'));
  it('pola zapytania zawierają kategorie i wartości odżywcze (woda, napoje)', () => {
    expect(OFF_FIELDS).toContain('categories_tags');
    expect(OFF_FIELDS).toContain('nutriments');
  });
});

describe('kategorie i bazy danych', () => {
  it('kolejność baz: najpierw pasująca do kategorii', () => {
    expect(sourceOrder('food')).toEqual(['off', 'obf', 'opf']);
    expect(sourceOrder('drinks')).toEqual(['off', 'obf', 'opf']);
    expect(sourceOrder('cosmetic')).toEqual(['obf', 'off', 'opf']);
    expect(sourceOrder('household')).toEqual(['opf', 'off', 'obf']);
  });
  it('fetchProduct próbuje kolejnych baz i zwraca źródło', async () => {
    const calls: string[] = [];
    const fetcher = async (_c: string, s: 'off' | 'obf' | 'opf') => {
      calls.push(s);
      return s === 'obf' ? ({ kind: 'found', product: { code: '1' } } as const) : ({ kind: 'not_found' } as const);
    };
    const r = await fetchProduct('1', sourceOrder('cosmetic'), fetcher);
    expect(r).toMatchObject({ kind: 'found', source: 'obf' });
    expect(calls).toEqual(['obf']);
    const r2 = await fetchProduct('1', sourceOrder('food'), fetcher);
    expect(r2).toMatchObject({ kind: 'found', source: 'obf' });
    expect(calls.slice(1)).toEqual(['off', 'obf']);
  });
  it('błąd bazy jest zgłaszany, gdy żadna inna baza nie zwróciła produktu', async () => {
    const err = async () => ({ kind: 'error', message: 'network', reason: 'network' }) as const;
    expect(await fetchProduct('1', ['off', 'obf'], err)).toMatchObject({ kind: 'error' });
    const nf = async (_c: string, s: string) => (s === 'off' ? ({ kind: 'error', message: 'x', reason: 'http' } as const) : ({ kind: 'not_found' } as const));
    expect(await fetchProduct('1', ['off', 'obf'], nf as never)).toMatchObject({ kind: 'error', reason: 'http' }); // nie wiemy, czy produkt jest w bazie, która zawiodła
    const nf2 = async () => ({ kind: 'not_found' }) as const;
    expect(await fetchProduct('1', ['off', 'obf'], nf2)).toEqual({ kind: 'not_found' });
  });
  it('tryb ze źródła i categories_tags: cola/woda/mleko/sok/napój energetyczny → Napoje', () => {
    for (const tags of [['en:beverages', 'en:sodas', 'en:colas'], ['en:waters'], ['en:milks'], ['en:juices'], ['en:energy-drinks'], ['en:beverages']])
      expect(modeFromSource('off', tags), tags.join()).toBe('drinks');
    expect(modeFromSource('off', ['en:snacks', 'en:chocolates'])).toBe('food');
    expect(modeFromSource('off', undefined)).toBe('food');
    expect(modeFromSource('obf', ['en:beverages'])).toBe('cosmetic');
    expect(modeFromSource('opf', [])).toBe('household');
    expect(isDrink('x')).toBe(false);
  });
  it('Napoje używają detektora żywności', () => {
    expect(detectorCategory('drinks')).toBe('food');
    expect(detectorCategory('cosmetic')).toBe('cosmetic');
  });
});

describe('kody kreskowe', () => {
  it('EAN-13 Freia i Nutella mają poprawną sumę', () => {
    expect(checkBarcode('7040110572304')).toEqual({ ok: true, code: '7040110572304' });
    expect(checkBarcode('3017620422003').ok).toBe(true);
    expect(plausible('7040110572304')).toBe(true);
    expect(plausible('7040110572305')).toBe(false);
  });
  it('UPC-A (12) → EAN-13, spacje i myślniki', () => {
    expect(checkBarcode('0 36000-29145 2')).toEqual({ ok: true, code: '0036000291452' });
  });
  it('błędy z kodem przyczyny', () => {
    expect(checkBarcode('')).toMatchObject({ ok: false, reason: 'empty' });
    expect(checkBarcode('70401105723ab')).toMatchObject({ ok: false, reason: 'digits' });
    expect(checkBarcode('12345')).toMatchObject({ ok: false, reason: 'length' });
    expect(checkBarcode('7040110572305')).toMatchObject({ ok: false, reason: 'check' });
  });
});
