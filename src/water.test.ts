import { describe, expect, it } from 'vitest';
import { evaluateWater, guessWaterType, parseAmount, parseWaterText, toMgL, waterFromNutriments, WATER, type WaterInput } from './water';

const w = (key: string, value: number, unit = 'mg/l', lt = false): WaterInput => ({ key, value, unit, lt });
const one = (type: 'nmw' | 'other', i: WaterInput) => evaluateWater(type, [i]);

describe('limity w danych = tekst dyrektyw', () => {
  it('2020/2184: azotany 50 mg/l, azotyny 0,5 mg/l, fluorki 1,5 mg/l, arsen 10 µg/l, ołów 10 µg/l (5 od 2036), chrom 50 µg/l (25 od 2036)', () => {
    expect(WATER.dw.nitrate.value).toBe(50);
    expect(WATER.dw.nitrite.value).toBe(0.5);
    expect(WATER.dw.fluoride.value).toBe(1.5);
    expect(WATER.dw.arsenic).toMatchObject({ value: 10, unit: 'µg/l' });
    expect(WATER.dw.lead).toMatchObject({ value: 10, value2036: 5 });
    expect(WATER.dw.chromium).toMatchObject({ value: 50, value2036: 25 });
    expect(WATER.dw.uranium.value).toBe(30);
    expect(WATER.dw.sodium.part).toBe('I.C');
  });
  it('2003/40: azotyny 0,1, fluorki 5,0, antymon 0,005, bor bez limitu', () => {
    expect(WATER.nmw.nitrite.value).toBe(0.1);
    expect(WATER.nmw.fluoride.value).toBe(5);
    expect(WATER.nmw.antimony.value).toBe(0.005);
    expect(WATER.nmw.boron.value).toBeUndefined();
  });
});

describe('jednostki i liczby', () => {
  it('przeliczanie na mg/l', () => {
    expect(toMgL(12, 'µg/l')).toBeCloseTo(0.012);
    expect(toMgL(12, 'μg/L')).toBeCloseTo(0.012);
    expect(toMgL(0.012, 'mg/dm³')).toBeCloseTo(0.012);
    expect(toMgL(3, 'ppm')).toBe(3);
    expect(toMgL(1, 'g/l')).toBe(1000);
    expect(toMgL(1, 'furlongi')).toBeUndefined();
  });
  it('parseAmount: przecinek dziesiętny, „<x”', () => {
    expect(parseAmount('0,5')).toEqual({ value: 0.5, lt: false });
    expect(parseAmount('< 0.5')).toEqual({ value: 0.5, lt: true });
    expect(parseAmount('≤0,10')).toEqual({ value: 0.1, lt: true });
    expect(parseAmount('abc')).toBeNull();
  });
  it('arsen 0,012 mg/l = 12 µg/l → powyżej limitu 10 µg/l (czerwony)', () => {
    expect(one('other', w('arsenic', 0.012, 'mg/l')).verdict).toBe('red');
    expect(one('other', w('arsenic', 12, 'µg/l')).verdict).toBe('red');
    expect(one('other', w('arsenic', 9, 'µg/l')).verdict).toBe('amber');
  });
});

describe('pasma: powyżej limitu / 80–100 % / poniżej', () => {
  it('powyżej limitu → czerwony', () => {
    const r = one('other', w('nitrate', 60));
    expect(r.verdict).toBe('red');
    expect(r.rows[0].ratio).toBeCloseTo(1.2);
  });
  it('80–100 % limitu (włącznie z równym limitowi) → bursztynowy', () => {
    expect(one('other', w('nitrate', 45)).verdict).toBe('amber');
    expect(one('other', w('nitrate', 50)).verdict).toBe('amber');
    expect(one('other', w('nitrate', 40)).verdict).toBe('amber');
  });
  it('poniżej 80 % → zielony', () => {
    expect(one('other', w('nitrate', 39.9)).verdict).toBe('green');
    expect(one('other', w('nitrate', 3)).verdict).toBe('green');
  });
  it('najgorszy parametr wygrywa', () => {
    const r = evaluateWater('other', [w('nitrate', 3), w('fluoride', 2), w('copper', 0.1)]);
    expect(r.verdict).toBe('red');
  });
});

describe('„<x” = poniżej granicy oznaczalności', () => {
  it('<0,5 mg/l azotynów (limit 0,5) → zielony', () => {
    const r = one('other', w('nitrite', 0.5, 'mg/l', true));
    expect(r.verdict).toBe('green');
    expect(r.rows[0].notes.map((n) => n.code)).toContain('belowDetection');
  });
  it('<2 mg/l azotynów (granica powyżej limitu 0,5) → nie da się ustalić', () => {
    expect(one('other', w('nitrite', 2, 'mg/l', true)).verdict).toBe('unknown');
  });
  it('<0,1 mg/l fluorków → zielony', () => {
    expect(one('nmw', w('fluoride', 0.1, 'mg/l', true)).verdict).toBe('green');
  });
});

describe('warunek azotany + azotyny: [NO3]/50 + [NO2]/3 ≤ 1 (2020/2184)', () => {
  it('oba w limicie, ale suma > 1 → czerwony', () => {
    const r = evaluateWater('other', [w('nitrate', 45), w('nitrite', 0.5)]);
    expect(r.rows.every((x) => x.status !== 'red')).toBe(true);
    expect(r.formula!.sum).toBeCloseTo(45 / 50 + 0.5 / 3);
    expect(r.formula!.status).toBe('red');
    expect(r.verdict).toBe('red');
  });
  it('suma ≤ 1 i < 0,8 → zielony', () => {
    const r = evaluateWater('other', [w('nitrate', 10), w('nitrite', 0.05)]);
    expect(r.formula!.status).toBe('green');
    expect(r.verdict).toBe('green');
  });
  it('suma 0,8–1 → bursztynowy', () => {
    const r = evaluateWater('other', [w('nitrate', 30), w('nitrite', 0.3)]); // 0,6 + 0,1 = 0,7 → zielony
    expect(r.formula!.status).toBe('green');
    const r2 = evaluateWater('other', [w('nitrate', 35), w('nitrite', 0.4)]); // 0,7 + 0,133 = 0,833
    expect(r2.formula!.status).toBe('amber');
  });
  it('naturalna woda mineralna: bez warunku łącznego', () => {
    const r = evaluateWater('nmw', [w('nitrate', 45), w('nitrite', 0.05)]);
    expect(r.formula).toBeUndefined();
    expect(r.notes.map((n) => n.code)).toContain('noFormulaNmw');
  });
});

describe('fluorki', () => {
  it('woda mineralna: ≤1,5 zielony; >1,5 bursztynowy (ostrzeżenie); >5 czerwony', () => {
    expect(one('nmw', w('fluoride', 1.2)).verdict).toBe('green');
    expect(one('nmw', w('fluoride', 1.5)).verdict).toBe('green');
    const a = one('nmw', w('fluoride', 1.6));
    expect(a.verdict).toBe('amber');
    expect(a.rows[0].notes.map((n) => n.code)).toContain('fluorideWarn');
    expect(one('nmw', w('fluoride', 5)).verdict).toBe('amber');
    expect(one('nmw', w('fluoride', 5.1)).verdict).toBe('red');
  });
  it('pozostała woda: >1,5 czerwony; 1,2–1,5 bursztynowy; <1,2 zielony', () => {
    expect(one('other', w('fluoride', 1.6)).verdict).toBe('red');
    expect(one('other', w('fluoride', 1.5)).verdict).toBe('amber');
    expect(one('other', w('fluoride', 1.2)).verdict).toBe('amber');
    expect(one('other', w('fluoride', 0.3)).verdict).toBe('green');
  });
});

describe('ołów, chrom, sód, parametry bez limitu', () => {
  it('ołów: bieżący limit 10 µg/l decyduje; 5 µg/l (2036) tylko w opisie', () => {
    const r = one('other', w('lead', 6, 'µg/l'));
    expect(r.verdict).toBe('green');
    const n = r.rows[0].notes.find((x) => x.code === 'limit2036')!;
    expect(n.vars).toMatchObject({ v: 5, now: 10 });
    expect(one('other', w('lead', 11, 'µg/l')).verdict).toBe('red');
    expect(one('other', w('lead', 8, 'µg/l')).verdict).toBe('amber');
  });
  it('chrom: 30 µg/l przy limicie 50 → zielony (25 dopiero od 2036)', () => {
    const r = one('other', w('chromium', 30, 'µg/l'));
    expect(r.verdict).toBe('green');
    expect(r.rows[0].notes.find((x) => x.code === 'limit2036')!.vars).toMatchObject({ v: 25 });
  });
  it('sód: tylko informacja, nigdy czerwony', () => {
    const r = one('other', w('sodium', 900));
    expect(r.rows[0].status).toBe('info');
    expect(r.verdict).toBe('unknown');
    expect(evaluateWater('other', [w('sodium', 900), w('nitrate', 3)]).verdict).toBe('green');
  });
  it('sód w naturalnej wodzie mineralnej: informacja z notatką o progu oświadczenia 200 mg/l', () => {
    const r = one('nmw', w('sodium', 900));
    expect(r.rows[0].status).toBe('info');
    expect(r.rows[0].limitMgL).toBeUndefined();
    expect(r.rows[0].notes.map((n) => n.code)).toEqual(['sodiumInfo']);
    expect(r.verdict).toBe('unknown');
  });
  it('bor w wodzie mineralnej: bez limitu w dyrektywie → informacja', () => {
    expect(one('nmw', w('boron', 3)).rows[0].status).toBe('info');
    expect(one('other', w('boron', 2)).verdict).toBe('red'); // limit podstawowy 1,5 mg/l (2,4 tylko w szczególnych regionach – w opisie)
    expect(one('other', w('boron', 2)).rows[0].notes.map((n) => n.code)).toContain('boronRegional');
  });
  it('ta sama wartość: inne limity w obu tabelach (azotyny 0,1 w mineralnej, 0,5 w pozostałej)', () => {
    expect(one('nmw', w('nitrite', 0.2)).verdict).toBe('red');
    expect(one('other', w('nitrite', 0.2)).verdict).toBe('green');
  });
  it('brak wartości do porównania → nie da się ustalić', () => {
    expect(evaluateWater('other', []).verdict).toBe('unknown');
  });
});

describe('odczyt z tekstu etykiety i z Open Food Facts', () => {
  it('parseWaterText (PL/EN, przecinek, „<”)', () => {
    const r = parseWaterText('Skład mineralny: Azotany (NO3) 3,1 mg/l, Fluorki (F-) < 0,1 mg/l; Sodium 6.5 mg/L; Wapń 80 mg/l');
    const by = Object.fromEntries(r.map((x) => [x.key, x]));
    expect(by.nitrate).toMatchObject({ value: 3.1, unit: 'mg/l', lt: false });
    expect(by.fluoride).toMatchObject({ value: 0.1, lt: true });
    expect(by.sodium).toMatchObject({ value: 6.5 });
  });
  it('odczyt µg/l', () => {
    const r = parseWaterText('Arsenic 12 µg/l, Lead <1 ug/l');
    expect(r.find((x) => x.key === 'arsenic')).toMatchObject({ value: 12, unit: 'µg/l' });
    expect(r.find((x) => x.key === 'lead')).toMatchObject({ value: 1, lt: true });
  });
  it('OFF: g/100 g → mg/l (0,001 g/100 g = 10 mg/l)', () => {
    const r = waterFromNutriments({ nitrate_100g: 0.001, fluoride_100g: 0.00006, sodium_100g: 0.00065, calcium_100g: 0.008 });
    expect(r.find((x) => x.key === 'nitrate')!.value).toBeCloseTo(10);
    expect(r.find((x) => x.key === 'fluoride')!.value).toBeCloseTo(0.6);
    expect(r.find((x) => x.key === 'sodium')!.value).toBeCloseTo(6.5);
    expect(r.some((x) => (x.key as string) === 'calcium')).toBe(false);
  });
  it('typ wody z kategorii OFF i nazwy', () => {
    expect(guessWaterType(['en:waters', 'en:mineral-waters'], '')).toBe('nmw');
    expect(guessWaterType(['en:waters', 'en:spring-waters'], '')).toBe('other');
    expect(guessWaterType(['en:waters'], 'Eau minérale naturelle Volvic')).toBe('nmw');
    expect(guessWaterType(['en:waters'], '')).toBeNull();
  });
});

describe('Minusy / Plusy dla wody', () => {
  it('azotany 62 mg/l = czerwony Minus w ocenie (z etykiety), 42 mg/l żółty, reszta w limicie → jeden Plus', async () => {
    const { waterPmItems, evaluateWater } = await import('./water');
    const over = waterPmItems(evaluateWater('other', [{ key: 'nitrate', value: 62, unit: 'mg/l', lt: false }, { key: 'fluoride', value: 0.3, unit: 'mg/l', lt: false }]), 'pl', true);
    const red = over.find((x) => x.key === 'nitrate')!;
    expect(red.side).toBe('minus');
    expect(red.tier).toBe('red');
    expect(red.inScore).toBe(true);
    expect(red.title).toMatch(/Azotany \(NO3\) 62 mg\/l – powyżej limitu 50 mg\/l/);
    expect(over.find((x) => x.side === 'plus')!.title).toMatch(/Parametry w limicie: 1/);
    // wartości z bazy (nie z etykiety) są pokazane, ale nie obniżają oceny
    expect(waterPmItems(evaluateWater('other', [{ key: 'nitrate', value: 62, unit: 'mg/l', lt: false }]), 'pl', false)[0].inScore).toBe(false);
    const near = waterPmItems(evaluateWater('other', [{ key: 'nitrate', value: 42, unit: 'mg/l', lt: false }]), 'pl', true)[0];
    expect(near.tier).toBe('amber');
    expect(near.title).toMatch(/84% limitu/);
  });
});
