import { describe, expect, it } from 'vitest';
import { analyze, detectInTags, detectInText, hitView, type Category } from './detector';

const run = (text: string, category: Category, ocr?: number) =>
  analyze({ texts: [{ text, source: 't', ocr: ocr !== undefined }], category, ocrConfidence: ocr });
const ids = (a: ReturnType<typeof run>) => a.hits.map((h) => h.entryId);

describe('E 171 – zapis kodu E', () => {
  it.each(['E171', 'E 171', 'E-171', 'e171', 'INS 171', 'Е171' /* cyrylica */, 'Ｅ１７１' /* szerokie znaki */])('„%s” → dwutlenek tytanu (żywność, czerwony)', (v) => {
    const a = run(`Cukier, barwnik ${v}, woda`, 'food');
    expect(ids(a)).toEqual(['e171-titanium-dioxide']);
    expect(a.verdict).toBe('red');
  });
  it('witamina E 250 mg to nie kod E250', () => {
    expect(run('Vitamin E 250 mg, water, sugar', 'food').verdict).toBe('green');
  });
  it('E1710 (inny numer) nie jest E171', () => {
    expect(ids(run('Cukier, E1710, woda', 'food'))).toEqual([]);
  });
  it('znaczniki bazy: en:e171', () => {
    const h = detectInTags(['en:e171'], 'additives', 'food');
    expect(h).toHaveLength(1);
    expect(h[0].tier).toBe('red');
  });
});

describe('kontekst kategorii (other_contexts)', () => {
  it('dwutlenek tytanu: czerwony w żywności, bursztynowy w kosmetykach', () => {
    expect(run('Titanium dioxide, sugar, water', 'food').verdict).toBe('red');
    const c = run('Aqua, Titanium Dioxide, Glycerin', 'cosmetic');
    expect(c.verdict).toBe('amber');
    expect(c.hits[0].tier).toBe('amber');
    expect(run('Aqua, CI 77891, Glycerin', 'cosmetic').verdict).toBe('amber');
  });
  it('formaldehyd w chemii domowej: czerwony (IARC 1), w kosmetykach czerwony (zakaz)', () => {
    const h = run('water, formaldehyde, fragrance', 'household');
    expect(h.verdict).toBe('red');
    expect(h.hits[0].iarcOnly).toBe(true);
    expect(run('Aqua, Formaldehyde', 'cosmetic').hits[0].iarcOnly).toBe(false);
  });
  it('substancja z listy innej kategorii: tylko informacja, bez wpływu na werdykt', () => {
    const a = run('water, surfactants, methylisothiazolinone, citric acid', 'household');
    expect(a.hits).toHaveLength(0);
    expect(a.info.map((h) => h.kind)).toEqual(['othercat']);
    expect(a.verdict).toBe('green');
  });
});

describe('znaczek IARC (dopuszczone, ale sklasyfikowane jako niebezpieczne)', () => {
  it('azotyny/azotany E249–E252 (dozwolone z limitami) są bursztynowe i mają znaczek IARC', () => {
    for (const c of ['E249', 'E250', 'E251', 'E252']) {
      const a = run(`Mięso, sól, ${c}`, 'food');
      expect(a.verdict).toBe('amber');
      expect(hitView(a.hits[0], 'en')!.reason).toMatch(/IARC 2A/);
      expect(hitView(a.hits[0], 'en')!.reason).toMatch(/maximum levels|mg\/kg/i);
    }
  });
  it('talk w kosmetykach i glifosat w chemii: bursztynowe (tylko klasyfikacja IARC 2A / ograniczenie) + znaczek', () => {
    const t = run('Aqua, Talc, Glycerin', 'cosmetic');
    expect(t.verdict).toBe('amber');
    expect(hitView(t.hits[0], 'en')!.reason).toMatch(/IARC 2A/);
    const g = run('water, glyphosate, surfactant', 'household');
    expect(g.verdict).toBe('amber');
    expect(g.hits[0].iarcOnly).toBe(true);
  });
  it('zakaz UE nie dostaje znaczka IARC (E171 w żywności, lilial w kosmetykach)', () => {
    expect(run('E171, sugar', 'food').hits[0].iarcOnly).toBe(false);
    const l = run('Aqua, Butylphenyl Methylpropional, Glycerin', 'cosmetic');
    expect(l.verdict).toBe('red');
    expect(l.hits[0].iarcOnly).toBe(false);
  });
  it('widok trafienia: powód PL/EN i oficjalny link', () => {
    const a = run('Aqua, Talc, Glycerin', 'cosmetic');
    const pl = hitView(a.hits[0], 'pl')!;
    const en = hitView(a.hits[0], 'en')!;
    expect(pl.reason.length).toBeGreaterThan(10);
    expect(en.reason.length).toBeGreaterThan(10);
    expect(pl.reason).not.toBe(en.reason);
    expect(pl.sources.length).toBeGreaterThan(0);
    for (const s of pl.sources) expect(s.url).toMatch(/^https:\/\/(eur-lex\.europa\.eu|monographs\.iarc\.who\.int)\//);
  });
});

describe('negacja – „BPA free”, „bez”, „sans”, „ohne”, „-free”', () => {
  it('BPA free / BPA-free / bez BPA / sans BPA / ohne BPA → brak trafienia', () => {
    for (const v of ['BPA free', 'BPA-free', 'bez BPA', 'sans BPA', 'ohne BPA', 'sin BPA', 'free from BPA', 'no BPA', 'senza BPA']) {
      const a = run(`Tritan bottle, ${v}, water`, 'household');
      expect(a.hits, v).toHaveLength(0);
      expect(a.negated.length, v).toBe(1);
    }
  });
  it('samo BPA jako element listy → czerwone', () => {
    expect(run('Aqua, BPA, Glycerin', 'cosmetic').verdict).toBe('red');
  });
  it('parabeny: paraben free, bez parabenów, parabenfrei, sans parabènes → pominięte', () => {
    for (const v of ['paraben free', 'Paraben-free', 'bez parabenów', 'parabenfrei', 'sans parabènes', 'ohne Parabene', 'sin parabenos']) {
      const a = run(`Krem, ${v}, woda`, 'cosmetic');
      expect(a.hits, v).toHaveLength(0);
    }
  });
  it('„bez” obejmuje wyliczenie ze spójnikiem: bez BHA i BHT', () => {
    expect(run('Napój, bez BHA i BHT, woda', 'food').hits).toHaveLength(0);
  });
  it('negacja nie przekracza przecinka (ohne Konservierungsstoffe, … Aspartam)', () => {
    const a = run('Wasser, ohne Konservierungsstoffe, Süßungsmittel Aspartam, Zitronensäure', 'food');
    expect(a.hits.map((h) => h.entryId)).toEqual(['e951-aspartame']);
  });
  it('negacja CJK: 不含对羟基苯甲酸甲酯', () => {
    const a = run('本品不含Methylparaben', 'cosmetic');
    expect(a.hits).toHaveLength(0);
  });
  it('ta sama substancja w negacji i bez negacji → liczy się', () => {
    const a = run('Aqua, Methylparaben, Glycerin. Bez Methylparaben w opakowaniu', 'cosmetic');
    expect(a.hits.length).toBeGreaterThan(0);
  });
});

describe('parabeny: niewymieniony *paraben → bursztynowy z „sprawdź”', () => {
  it('Heptylparaben (spoza listy)', () => {
    const a = run('Aqua, Heptylparaben, Glycerin', 'cosmetic');
    expect(a.verdict).toBe('amber');
    expect(a.hits[0].kind).toBe('paraben');
  });
  it('„parabens” bez nazwy → bursztynowy', () => {
    expect(run('Preservatives: parabens, water', 'cosmetic').hits[0].kind).toBe('paraben');
  });
  it('wymieniony Methylparaben to wpis z listy (bursztynowy), Isopropylparaben czerwony', () => {
    const m = run('Aqua, Methylparaben', 'cosmetic');
    expect(m.hits[0].kind).toBe('listed');
    expect(m.hits[0].tier).toBe('amber');
    expect(run('Aqua, Isopropylparaben', 'cosmetic').verdict).toBe('red');
  });
  it('Ethylparaben nie myli się z Methylparaben', () => {
    expect(run('Aqua, Ethylparaben', 'cosmetic').hits.map((h) => h.entryId)).toEqual(['ethylparaben']);
  });
});

describe('PFAS i PTFE – tylko znaczek informacyjny', () => {
  it('ogólne określenia PFAS nie są ani czerwone, ani bursztynowe', () => {
    for (const v of ['PTFE', 'Perfluorodecalin', 'Polytetrafluoroethylene', 'PFAS', 'Perfluorohexane']) {
      const a = run(`Aqua, ${v}, Glycerin`, 'cosmetic');
      expect(a.hits, v).toHaveLength(0);
      expect(a.info.map((h) => h.kind), v).toEqual(['pfas']);
      expect(a.verdict, v).toBe('green');
    }
  });
  it('konkretne PFOA / PFOS / PFNA / PFHpA pozostają wpisami z listy (czerwone)', () => {
    for (const v of ['PFOA', 'Perfluorooctanoic acid', 'PFOS', 'PFNA', 'PFHpA']) {
      const a = run(`Aqua, ${v}, Glycerin`, 'cosmetic');
      expect(a.verdict, v).toBe('red');
      expect(a.hits[0].kind).toBe('listed');
    }
  });
});

describe('dopasowanie: skróty, OCR, wyjątki', () => {
  it('skrót niejednoznaczny tylko jako element listy (BHA w zdaniu bez listy nie liczy się)', () => {
    expect(run('Antioxidant: BHA, water', 'food').verdict).toBe('amber');
    expect(run('The word BHA appears in the middle of a sentence like this one', 'food').hits).toHaveLength(0);
  });
  it('rozmyte dopasowanie tylko dla OCR i długich terminów (Trlclosan → triclosan)', () => {
    expect(run('Aqua, Trlclosan, Glycerin', 'cosmetic').hits).toHaveLength(0);
    const o = run('Aqua, Trlclosan, Glycerin, Parfum, Sodium Chloride', 'cosmetic', 90);
    expect(o.hits.map((h) => h.entryId)).toEqual(['triclosan']);
    expect(o.hits[0].fuzzy).toBe(true);
  });
  it('rozmyte dopasowanie nie dotyczy krótkich terminów ani sąsiednich nazw (ethanol ≠ methanol)', () => {
    expect(run('Aqua, Alcohol, Ethanol, Glycerin, Parfum', 'household', 90).hits).toHaveLength(0);
    expect(run('water, toluenc, sugar, salt, flour', 'household', 90).hits).toHaveLength(0);
  });
  it('kod E z szumem OCR (E l71, E1 71 jako E 17l)', () => {
    expect(ids(run('Cukier, E l71, woda, sól, mąka', 'food', 90))).toEqual(['e171-titanium-dioxide']);
  });
  it('tlenek chromu (dozwolony barwnik CI 77288) nie jest trafieniem „chromium”', () => {
    expect(run('Aqua, Chromium Oxide Greens, Glycerin', 'cosmetic').hits).toHaveLength(0);
    expect(run('Aqua, Chromium, Glycerin', 'cosmetic').verdict).toBe('red');
  });
  it('wielojęzyczne nazwy: TiO2 (ru), tytanu dwutlenek (pl), dioxyde de titane (fr)', () => {
    expect(run('диоксид титана, сахар', 'food').hits.length + run('dioxyde de titane, sucre', 'food').hits.length).toBeGreaterThanOrEqual(1);
    expect(run('Dwutlenek tytanu, cukier', 'food').verdict).toBe('red');
    expect(run('dioxyde de titane, sucre', 'food').verdict).toBe('red');
    expect(run('二酸化チタン、砂糖', 'food').verdict).toBe('red');
    expect(run('酸化チタン、砂糖', 'food').verdict).toBe('red');
  });
});

describe('werdykt: czerwony / bursztynowy / zielony / nie da się ustalić', () => {
  it('najgorsze trafienie wygrywa', () => {
    const a = run('Aqua, Methylparaben, Isopropylparaben, Glycerin', 'cosmetic');
    expect(a.verdict).toBe('red');
    expect(a.hits.map((h) => h.tier).sort()).toEqual(['amber', 'red']);
  });
  it('tylko dopuszczone z limitem → bursztynowy (bez zgadywania stężeń)', () => {
    const a = run('Aqua, Methylparaben, Glycerin', 'cosmetic');
    expect(a.verdict).toBe('amber');
  });
  it('zielony: czysty skład z rozpoznanym tekstem', () => {
    const a = run('woda, cukier, kwas cytrynowy, aromat', 'food');
    expect(a.verdict).toBe('green');
    expect(a.hits).toHaveLength(0);
  });
  it('nie da się ustalić: pusty skład, brak listy, niska pewność OCR', () => {
    expect(run('', 'food').verdict).toBe('unknown');
    expect(analyze({ texts: [], tagLists: [{ tags: ['en:sugar'], source: 'x' }], category: 'food' }).verdict).toBe('unknown');
    const low = run('woda cukier sól mąka drożdże olej', 'food', 40);
    expect(low.verdict).toBe('unknown');
    expect(low.quality.code).toBe('lowocr');
    expect(run('woda cukier sól mąka drożdże olej', 'food', 60).lowConfidence).toBe(true);
  });
  it('detectInText zwraca pozycje w oryginalnym tekście', () => {
    const t = 'Cukier, E 171, woda';
    const h = detectInText({ text: t, source: 'x' }, 'food');
    expect(t.slice(h[0].start, h[0].end)).toBe('E 171');
  });
});
