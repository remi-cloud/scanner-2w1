import { describe, expect, it } from 'vitest';
import { analyze, assessTextQuality, detectInTags, detectInText, normalize, RULES, type RuleId } from './detector';

const rules = (text: string): RuleId[] => detectInText({ text, source: 't' }).map((h) => h.rule);
const verdict = (text: string) => analyze({ texts: [{ text, source: 't' }] }).verdict;

describe('normalize', () => {
  it('usuwa diakrytyki', () => {
    const s = 'Świerszcz ŁĄKA';
    expect(normalize(s)).toBe('swierszcz laka');
  });
});

describe('Acheta domesticus', () => {
  it('nazwa łacińska', () => expect(rules('Mąka pszenna, Acheta domesticus (5%)')).toContain('acheta'));
  it('proszek ze świerszcza domowego', () => {
    const hits = detectInText({ text: 'proszek ze świerszcza domowego (Acheta domesticus)', source: 't' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.rule === 'acheta')).toBe(true);
  });
  it('bez polskich znaków i wielkie litery', () => expect(rules('SWIERSZCZ DOMOWY')).toContain('acheta'));
  it('mąka ze świerszcza', () => expect(rules('mąka ze świerszcza 10%')).toContain('acheta'));
  it('cricket powder / house cricket', () => {
    expect(rules('Cricket powder 8%')).toContain('acheta');
    expect(rules('house cricket')).toContain('acheta');
  });
  it('szum OCR: literówki w nazwie łacińskiej', () => {
    expect(rules('Achata domestlcus')).toContain('acheta');
  });
  it('samo „domesticus" (np. Gallus gallus domesticus) nie wystarcza', () => {
    expect(rules('mięso z Gallus gallus domesticus')).toEqual([]);
  });
});

describe('Tenebrio molitor', () => {
  it('łacińska', () => expect(rules('Tenebrio molitor larvae')).toContain('tenebrio'));
  it('mącznik młynarek (diakrytyki)', () => expect(rules('mącznik młynarek')).toContain('tenebrio'));
  it('larwy mącznika', () => expect(rules('larwy mącznika (12%)')).toContain('tenebrio'));
  it('yellow mealworm / mealworm', () => {
    expect(rules('Yellow mealworm powder')).toContain('tenebrio');
    expect(rules('dried mealworms')).toContain('tenebrio');
  });
  it('OCR: Tenebrlo mo1itor', () => expect(rules('Tenebrlo mo1itor')).toContain('tenebrio'));
});

describe('Alphitobius diaperinus', () => {
  it('łacińska', () => expect(rules('Alphitobius diaperinus')).toContain('alphitobius'));
  it('pleśniakowiec lśniący', () => expect(rules('Pleśniakowiec lśniący')).toContain('alphitobius'));
  it('lesser mealworm wygrywa z mealworm', () => {
    const hits = detectInText({ text: 'lesser mealworm', source: 't' });
    expect(hits).toHaveLength(1);
    expect(hits[0].rule).toBe('alphitobius');
  });
  it('buffalo worm', () => expect(rules('buffalo worm flour')).toContain('alphitobius'));
});

describe('Locusta migratoria', () => {
  it('łacińska', () => expect(rules('Locusta migratoria')).toContain('locusta'));
  it('szarańcza wędrowna', () => expect(rules('szarańcza wędrowna (10%)')).toContain('locusta'));
  it('szarańcza bez diakrytyków', () => expect(rules('szarancza')).toContain('locusta'));
  it('migratory locust / locust', () => {
    expect(rules('migratory locust')).toContain('locusta');
    expect(rules('locust powder')).toContain('locusta');
  });
  it('NEGATYWNE: locust bean gum (chleb świętojański) to nie owad', () => {
    expect(rules('thickener: locust bean gum')).toEqual([]);
    expect(rules('Locust Bean Gum (E410)')).toEqual([]);
  });
  it('NEGATYWNE: szarańczyn (roślina) to nie owad', () => {
    expect(rules('guma szarańczynu')).toEqual([]);
  });
});

describe('E120 – karmin', () => {
  it.each(['E120', 'e120', 'E 120', 'E-120', 'e - 120', 'Barwnik (E 120)', '(E-120)'])('wariant zapisu: %s', (t) =>
    expect(rules(t)).toContain('e120'),
  );
  it.each(['karmin', 'Koszenila', 'kwas karminowy', 'barwnik: karminy', 'carmine', 'Cochineal extract', 'carminic acid'])(
    'nazwa: %s',
    (t) => expect(rules(t)).toContain('e120'),
  );
  it('szum OCR: E l20 i E12O', () => {
    expect(rules('barwnik E l20')).toContain('e120');
    expect(rules('barwnik E12O')).toContain('e120');
  });
  it('NEGATYWNE: E1200 / E 1201 / E12 to nie E120', () => {
    expect(rules('E1200')).toEqual([]);
    expect(rules('E 1201')).toEqual([]);
    expect(rules('witamina E 12 mg')).toEqual([]);
  });
  it('NEGATYWNE: karmel to nie karmin', () => expect(rules('karmel, barwnik: karmel amoniakalny E150c')).toEqual([]));
});

describe('E904 – szelak', () => {
  it('E904 / E 904', () => {
    expect(rules('substancja glazurująca: E904')).toContain('e904');
    expect(rules('E 904')).toContain('e904');
  });
  it('szelak / shellac', () => {
    expect(rules('Szelak')).toContain('e904');
    expect(rules('glazing agent: Shellac')).toContain('e904');
  });
});

describe('Określenia ogólne', () => {
  it.each(['owady', 'owad', 'insect', 'insects', 'larwy', 'larvae', 'robaki', 'białko owadów', 'insect protein', 'mąka z owadów'])(
    '%s',
    (t) => expect(rules(t).length).toBeGreaterThan(0),
  );
  it('NEGATYWNE: „powadzić", „insecticide" nie trafiają', () => {
    expect(rules('powadzić')).toEqual([]);
    expect(rules('insecticide-free')).toEqual([]);
  });
});

describe('Tagi OFF', () => {
  it('en:e120 i en:e904', () => {
    expect(detectInTags(['en:e120', 'en:e330'], 'dodatki').map((h) => h.rule)).toEqual(['e120']);
    expect(detectInTags(['en:e904'], 'dodatki').map((h) => h.rule)).toEqual(['e904']);
    expect(detectInTags(['en:e120i'], 'dodatki').map((h) => h.rule)).toEqual(['e120']);
  });
  it('en:e1200 nie jest E120', () => expect(detectInTags(['en:e1200'], 'x')).toEqual([]));
  it('składniki: en:cricket-powder', () =>
    expect(detectInTags(['en:cricket-powder'], 'składniki').map((h) => h.rule)).toEqual(['acheta']));
  it('tagi bez trafień', () => expect(detectInTags(['en:vegan', 'en:palm-oil-free'], 'x')).toEqual([]));
});

describe('Kontekst trafienia', () => {
  it('zwraca oryginalny fragment i otoczenie', () => {
    const text = 'Woda, cukier, proszek ze świerszcza domowego (Acheta domesticus), sól.';
    const hits = detectInText({ text, source: 'skład' });
    const h = hits.find((x) => /świerszcza/.test(x.matched))!;
    expect(h.matched).toBe('świerszcza domowego');
    expect(h.before).toContain('proszek ze');
    expect(h.after).toContain('Acheta');
  });
  it('łączy słowa dzielone myślnikiem na końcu linii', () => {
    expect(rules('proszek ze świer-\nszcza domowego')).toContain('acheta');
  });
});

describe('analyze – semafor', () => {
  it('CZERWONY dla składu z Acheta domesticus', () => {
    const a = analyze({ texts: [{ text: 'Mąka, woda, proszek ze świerszcza domowego (Acheta domesticus), sól.', source: 'skład' }] });
    expect(a.verdict).toBe('red');
    expect(a.hits.length).toBeGreaterThan(0);
  });
  it('CZERWONY dla samego tagu en:e120 (bez tekstu)', () => {
    const a = analyze({ texts: [], tagLists: [{ tags: ['en:e120'], source: 'dodatki OFF' }] });
    expect(a.verdict).toBe('red');
  });
  it('ZIELONY dla zwykłego składu (Nutella – bez owadów)', () => {
    const t = 'Cukier, olej palmowy, orzechy laskowe (13%), odtłuszczone kakao w proszku (7,4%), odtłuszczone mleko w proszku (6,6%), emulgator: lecytyny (soja), wanilina.';
    expect(verdict(t)).toBe('green');
  });
  it('ZIELONY: polskie słowa z „mąką" i „mącznym" nie są mącznikiem', () => {
    expect(verdict('mąka pszenna, mączka ziemniaczana, woda, sól, drożdże, olej rzepakowy, cukier')).toBe('green');
  });
  it('ZIELONY: karmel i locust bean gum', () => {
    expect(verdict('cukier, woda, zagęstnik: guma chleba świętojańskiego (locust bean gum), barwnik: karmel')).toBe('green');
  });
  it('ZIELONY dla krótkiego składu z bazy (np. „sugar, palm oil")', () => {
    expect(verdict('sugar, palm oil')).toBe('green');
    expect(verdict('woda, sól')).toBe('green');
  });
  it('SZARY gdy OCR rozpoznał za mało słów', () => {
    const a = analyze({ texts: [{ text: 'sugar palm oil', source: 'OCR' }], ocrConfidence: 90 });
    expect(a.verdict).toBe('unknown');
  });
  it('SZARY gdy brak składu', () => {
    expect(verdict('')).toBe('unknown');
    expect(verdict('   \n ')).toBe('unknown');
  });
  it('SZARY gdy OCR to szum', () => {
    expect(verdict('~~ ;; | l . ,, 1 0 ./ ~')).toBe('unknown');
    expect(verdict('ab c')).toBe('unknown');
  });
  it('SZARY gdy pewność OCR niska', () => {
    const a = analyze({
      texts: [{ text: 'cukier woda sól mąka drożdże olej', source: 'OCR' }],
      ocrConfidence: 20,
    });
    expect(a.verdict).toBe('unknown');
  });
  it('CZERWONY nawet gdy OCR niepewny, jeśli coś znaleziono', () => {
    const a = analyze({ texts: [{ text: 'E120', source: 'OCR' }], ocrConfidence: 10 });
    expect(a.verdict).toBe('red');
  });
  it('identyczne teksty z różnych pól nie dublują trafień', () => {
    const t = 'cukier, karmin, woda, sól, mąka';
    const a = analyze({ texts: [{ text: t, source: 'a' }, { text: t, source: 'b' }] });
    expect(a.hits).toHaveLength(1);
  });
});

describe('tekst wyjaśnień', () => {
  it('używa „między innymi", nie skrótu „m.in."', () => {
    expect(RULES.acheta.explanation).toContain('między innymi');
    expect(RULES.acheta.explanation).not.toContain('m.in.');
    const all = Object.values(RULES).map((r) => r.explanation).join(' ');
    expect(all).not.toContain('m.in.');
  });
});

describe('assessTextQuality', () => {
  it('dobry skład', () => expect(assessTextQuality('woda, cukier, sól, mąka pszenna').ok).toBe(true));
  it('pusty', () => expect(assessTextQuality('').ok).toBe(false));
});
