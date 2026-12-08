import { describe, expect, it } from 'vitest';
import { foodScore } from '../core/score';
import { buildReport, renderReport } from '../core/report';
import { buildConclusions, conclusionsHtml } from '../core/conclusions';
import { tierRec } from '../core/additives';

const PREFS = { allergens: [], vegan: false, vegetarian: false, noPalm: false, noUltra: false, pregnancy: false, children: false } as never;
const cheese = {
  nutriments: { 'energy-kj_100g': 1510, fat_100g: 28, 'saturated-fat_100g': 18, sugars_100g: 0.1, proteins_100g: 24, carbohydrates_100g: 4 },
  additives_tags: ['en:e251', 'en:e509'], nova_group: 4, categories_tags: ['en:cheeses'],
  nutriscore: { '2023': { grade: 'unknown', data: { energy: 1510, fiber: null, proteins: 24, salt: null, saturated_fat: 18, sugars: 0.1 } } },
  ingredients_text: 'Cheese, preservative: sodium nitrate (E251), calcium chloride (E509)',
} as Record<string, unknown>;

describe('ocena: brakująca część nie jest zerem', () => {
  it('brak Nutri-Score: reszta przeliczona (E251 żółty + NOVA 4 → 15/40 = 38, częściowa, bez napisu o limicie)', () => {
    const s = foodScore({ nutriGrade: null, nova: 4, reds: 0, ambers: 1, ingredientsKnown: true })!;
    expect(s.value).toBe(38);
    expect(s.partial).toBe(true);
    expect(s.caps).toEqual([]);
  });
  it('limit 24 wpisany tylko, gdy naprawdę obniżył wynik', () => {
    expect(foodScore({ nutriGrade: 'a', nova: 1, reds: 1, ambers: 0, ingredientsKnown: true })!.caps).toEqual(['red']);
    const low = foodScore({ nutriGrade: null, nova: 4, reds: 1, ambers: 0, ingredientsKnown: true })!;
    expect(low.value).toBe(0);
    expect(low.caps).toEqual([]);
  });
  it('E251 i E250 są żółte (dozwolone z limitem; IARC 2A to klasyfikacja zagrożenia)', () => {
    expect(tierRec('e251')?.tier).toBe('amber');
    expect(tierRec('e250')?.tier).toBe('amber');
  });
});

describe('Minusy / Plusy', () => {
  const report = buildReport({ mode: 'food', product: cheese, texts: [String(cheese.ingredients_text)], flags: [], prefs: PREFS, lang: 'pl' });
  const c = buildConclusions(report, 'pl', { nutrientWhy: () => '' });
  it('ser: najgorsze na górze, kwoty z pasmem, żółty E251, NOVA 4, białko jako plus', () => {
    expect(report.score!.value).toBe(38);
    expect(c.minus.map((m) => m.title)).toEqual(expect.arrayContaining(['Tłuszcze nasycone 18 g – dużo', 'NOVA 4 – ultraprzetworzony']));
    expect(c.minus.some((m) => /^E251 .* – żółty$/.test(m.title))).toBe(true);
    expect(c.plus.map((m) => m.title)).toContain('Białko 24 g – dużo');
    // najpierw to, co wchodzi do oceny (E251, NOVA 4), potem informacje spoza punktacji (nasycone, tłuszcz)
    expect(c.minus.map((m) => m.inScore)).toEqual([true, true, false, false]);
    expect(c.minus[0].title).toMatch(/^E251/);
  });
  it('wiersze: co obniża ocenę i że brakuje Nutri-Score z powodu soli i błonnika', () => {
    const txt = c.lines.map((l) => l.text).join(' | ');
    expect(txt).toContain('Obniża ocenę: E251 (żółty), NOVA 4.');
    expect(txt).toContain('Brak Nutri-Score (w bazie brakuje: sól, błonnik)');
    expect(txt).toContain('Poza punktacją');
  });
  it('HTML: dwie listy, rozwijane uzasadnienie ze źródłami, zero „undefined”', () => {
    const html = conclusionsHtml(c, 'pl');
    expect(html).toMatch(/Minusy/);
    expect(html).toMatch(/Plusy/);
    expect(html).toContain('<details');
    expect(html).toMatch(/href="https?:\/\//);
    expect(html).not.toMatch(/undefined|NaN/);
    const full = renderReport(report, 'pl', {});
    expect(full.indexOf('class="pm"')).toBeGreaterThan(full.indexOf('cx-ring'));
    expect(full.indexOf('class="pm"')).toBeLessThan(full.indexOf('cx-comps'));
  });
  it('bez danych: komunikat zamiast pustych list', () => {
    const r = buildReport({ mode: 'food', product: { product_name: 'x' }, texts: [], flags: [], prefs: PREFS, lang: 'pl' });
    expect(conclusionsHtml(buildConclusions(r, 'pl', { nutrientWhy: () => '' }), 'pl')).toMatch(/Za mało danych/);
  });
  it('wersja angielska ma te same punkty', () => {
    const en = buildConclusions(buildReport({ mode: 'food', product: cheese, texts: [String(cheese.ingredients_text)], flags: [], prefs: PREFS, lang: 'en' }), 'en', { nutrientWhy: () => '' });
    expect(en.minus.length).toBe(c.minus.length);
    expect(en.minus.map((m) => m.title)).toContain('Saturated fat 18 g – high');
  });
});
