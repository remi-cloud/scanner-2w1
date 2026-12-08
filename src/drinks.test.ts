import { describe, expect, it } from 'vitest';
import { analyze, caffeineMgLFromNutriments, detectInTags, entryById, hitView } from './detector';

const A = (text: string, extra: Partial<Parameters<typeof analyze>[0]> = {}) =>
  analyze({ texts: [{ text, source: 'test' }], category: 'food', drink: true, ...extra });
const ids = (r: ReturnType<typeof analyze>) => r.hits.map((h) => h.entryId);

describe('napoje: cola', () => {
  const cola = 'Carbonated Water, Sugar, Colour (Caramel E150d), Acid (Phosphoric Acid), Natural Flavourings including Caffeine';
  it('kwas fosforowy → bursztyn, E150d bez trafienia (brak zweryfikowanej podstawy), kofeina tylko informacyjnie', () => {
    const r = A(cola);
    expect(r.verdict).toBe('amber');
    expect(ids(r)).toEqual(['e338-phosphoric-acid']);
    expect(r.hits.some((h) => /150/.test(h.matched))).toBe(false);
    expect(r.info.length).toBe(0);
    expect(r.caffeine?.mentioned).toBe(true);
    expect(r.caffeine?.above).toBeUndefined();
  });
  it('cola zero: aspartam E951, acesulfam K E950, kwas fosforowy E338', () => {
    const r = A('Carbonated Water, Colour (Caramel E150d), Sweeteners (Aspartame, Acesulfame K), Flavourings (Including Caffeine), Acid (Phosphoric Acid), Acidity regulator (Sodium Citrates)');
    expect(r.verdict).toBe('amber');
    expect(ids(r).sort()).toEqual(['e338-phosphoric-acid', 'e950-acesulfame-k', 'e951-aspartame']);
    expect(r.hits.every((h) => h.tier === 'amber')).toBe(true);
  });
  it('aspartam ma w uzasadnieniu IARC 2B, ale bez plakietki „tylko IARC” (jest też podstawa unijna)', () => {
    const r = A('Sweetener: aspartame');
    const v = hitView(r.hits[0], 'en')!;
    expect(v.iarcOnly).toBe(false);
    expect(v.reason).toMatch(/IARC 2B/);
    expect(v.sources.some((s) => /1333\/2008/.test(s.label))).toBe(true);
    expect(v.sources.some((s) => /IARC/.test(s.label))).toBe(true);
  });
  it('kody E w tagach OFF: en:e338, en:e951, en:e150d', () => {
    const hits = detectInTags(['en:e150d', 'en:e338', 'en:e951'], 'OFF', 'food').map((h) => h.entryId);
    expect(hits.sort()).toEqual(['e338-phosphoric-acid', 'e951-aspartame']);
  });
});

describe('napoje: zielone', () => {
  it('sok pomarańczowy bez dodatków → zielony', () => {
    const r = A('Orange juice from concentrate (100%), orange pulp');
    expect(r.verdict).toBe('green');
    expect(r.hits).toEqual([]);
  });
  it('mleko → zielone', () => {
    expect(A('Milk').verdict).toBe('green');
    expect(A('Mleko UHT 3,2% (pasteryzowane)').verdict).toBe('green');
  });
  it('brak składu → nieznany', () => {
    expect(A('').verdict).toBe('unknown');
  });
});

describe('napoje: kofeina (informacja, nie toksyczność)', () => {
  const energy = 'Water, sucrose, glucose, acid: citric acid, carbon dioxide, taurine (0.4%), acidity regulators (sodium bicarbonate, magnesium carbonate), caffeine (0.03%), inositol, niacinamide';
  it('z wartością z bazy 320 mg/l → powyżej progu 150 mg/l, werdykt zielony', () => {
    const r = A(energy, { caffeineMgL: caffeineMgLFromNutriments({ caffeine_100g: 0.032 }) });
    expect(r.caffeine).toEqual({ mentioned: true, mgL: 320, above: true });
    expect(r.verdict).toBe('green');
  });
  it('poniżej progu', () => {
    const r = A('Water, caffeine', { caffeineMgL: caffeineMgLFromNutriments({ caffeine_100g: 0.01 }) });
    expect(r.caffeine).toEqual({ mentioned: true, mgL: 100, above: false });
  });
  it('wartość z bazy bez wzmianki w składzie też daje notatkę', () => {
    const r = A('Water, sugar', { caffeineMgL: 160 });
    expect(r.caffeine?.above).toBe(true);
  });
  it('wielojęzyczne nazwy: kofeina / Koffein / caféine / кофеин / カフェイン', () => {
    for (const t of ['woda, kofeina', 'Wasser, Koffein', 'eau, caféine', 'вода, кофеин', '水, カフェイン', 'agua, cafeína']) {
      expect(A(t).caffeine?.mentioned, t).toBe(true);
    }
  });
  it('decaf / bez kofeiny / caffeine-free → brak notatki', () => {
    for (const t of ['Water, caffeine-free', 'Woda bez kofeiny', 'Eau sans caféine', 'Wasser, koffeinfrei']) {
      expect(A(t).caffeine, t).toBeUndefined();
    }
  });
  it('poza kategorią napojów kofeina nie jest raportowana', () => {
    expect(analyze({ texts: [{ text: 'Chocolate, caffeine', source: 't' }], category: 'food' }).caffeine).toBeUndefined();
  });
  it('caffeineMgLFromNutriments', () => {
    expect(caffeineMgLFromNutriments({ caffeine_100g: 0.015 })).toBe(150);
    expect(caffeineMgLFromNutriments({})).toBeUndefined();
    expect(caffeineMgLFromNutriments(undefined)).toBeUndefined();
  });
});

describe('napoje: dodatki zweryfikowane w rozporządzeniu 1333/2008', () => {
  it('benzoesan sodu E211 i sorbinian potasu E202 → bursztyn', () => {
    const r = A('Water, sugar, preservatives (sodium benzoate, potassium sorbate)');
    expect(ids(r).sort()).toEqual(['e202-potassium-sorbate', 'e211-sodium-benzoate']);
    expect(A('Konserwanty: E211, E 202, E-210, E212, E213, E200').hits.length).toBe(6);
  });
  it('benzoesan benzylu (kosmetyk) nie jest benzoesanem sodu', () => {
    expect(analyze({ texts: [{ text: 'Aqua, Benzyl Benzoate, Parfum', source: 't' }], category: 'cosmetic' }).hits.map((h) => h.entryId)).not.toContain('e211-sodium-benzoate');
    expect(A('Water, benzyl benzoate').hits.length).toBe(0);
  });
  it('bromowany olej roślinny E443 → czerwony (nieautoryzowany w UE)', () => {
    for (const t of ['Water, brominated vegetable oil', 'E443', 'Wasser, bromiertes Pflanzenöl']) {
      const r = A(t);
      expect(r.verdict, t).toBe('red');
      expect(r.hits[0].entryId).toBe('e443-brominated-vegetable-oil');
    }
    expect(hitView(A('E443').hits[0], 'pl')!.reason).toMatch(/niedozwolony/);
  });
  it('chinina (tonic) → bursztyn z limitem 100 mg/kg', () => {
    const r = A('Carbonated water, sugar, citric acid, quinine, flavourings');
    expect(r.verdict).toBe('amber');
    expect(entryById(r.hits[0].entryId!)!.ctx.food!.reason.en).toMatch(/100 mg\/kg/);
  });
  it('barwnik azowy E110 w napoju → bursztyn z ostrzeżeniem', () => {
    const r = A('Water, sugar, colour: Sunset Yellow FCF (E110), flavouring');
    expect(r.verdict).toBe('amber');
    expect(hitView(r.hits[0], 'en')!.reason).toMatch(/activity and attention in children/);
  });
  it('azotyny w napoju: bursztynowe (dozwolone z limitami; IARC 2A to klasyfikacja zagrożenia, nie zakaz)', () => {
    const r = A('Water, E250');
    expect(r.verdict).toBe('amber');
    expect(hitView(r.hits[0], 'en')!.reason).toMatch(/IARC 2A/);
  });
});
