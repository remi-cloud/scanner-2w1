import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { bandOf, foodScore, ingredientScore } from '../core/score';
import { bandFor, nutritionFrom } from '../core/nutrition';
import { buildAdditives, declaredPercents } from '../core/additives';
import { analyseInci, annexMatch, splitInci } from '../core/cosmetics';
import { findHazards } from '../core/clp';
import { factsFrom } from '../core/facts';
import { scoreFromSearchHit, findAlternatives } from '../core/alternatives';
import { buildReport, renderReport } from '../core/report';
import { ct, CORE_KEYS } from '../core/i18n';
import { DEFAULT_PREFS } from '../core/store';
import { RI, FSA } from '../core/refs';

const here = dirname(fileURLToPath(import.meta.url));
const fx = (name: string) => JSON.parse(readFileSync(join(here, '..', '..', '..', 'scanner-core', 'tests', 'fixtures', name), 'utf8')).product;
const t = (k: string, v?: Record<string, string | number>) => ct('pl', k, v);

describe('score formula', () => {
  it('Nutri-Score + additives + NOVA', () => {
    expect(foodScore({ nutriGrade: 'a', nova: 1, reds: 0, ambers: 0, ingredientsKnown: true })!.value).toBe(100);
    expect(foodScore({ nutriGrade: 'c', nova: 3, reds: 0, ambers: 1, ingredientsKnown: true })!.value).toBe(30 + 15 + 4);
    expect(foodScore({ nutriGrade: 'e', nova: 4, reds: 0, ambers: 2, ingredientsKnown: true })!.value).toBe(0);
  });
  it('any red additive → additives part 0 and cap 24', () => {
    const s = foodScore({ nutriGrade: 'a', nova: 1, reds: 1, ambers: 0, ingredientsKnown: true })!;
    expect(s.value).toBe(24);
    expect(s.caps).toContain('red');
    expect(s.components.find((c) => c.key === 'additives')!.points).toBe(0);
  });
  it('missing parts are rescaled and marked partial', () => {
    const s = foodScore({ nutriGrade: null, nova: 1, reds: 0, ambers: 0, ingredientsKnown: true })!;
    expect(s.partial).toBe(true);
    expect(s.value).toBe(100);
    expect(foodScore({ nutriGrade: null, nova: null, reds: 0, ambers: 0, ingredientsKnown: false })).toBeNull();
  });
  it('insect and water caps', () => {
    // potwierdzony składnik z owadów → ocena 0 („zero, nie kupuję”)
    const z = foodScore({ nutriGrade: 'a', nova: 1, reds: 0, ambers: 0, ingredientsKnown: true, insect: 'red' })!;
    expect(z.value).toBe(0);
    expect(z.band).toBe('insect');
    expect(z.caps).toContain('insect_zero');
    // „nie da się ustalić” nie zeruje oceny
    const u = foodScore({ nutriGrade: 'a', nova: 1, reds: 0, ambers: 0, ingredientsKnown: true, insect: 'unknown' })!;
    expect(u.value).toBe(100);
    expect(u.band).toBe('excellent');
    expect(foodScore({ nutriGrade: 'a', nova: 1, reds: 0, ambers: 0, ingredientsKnown: true, insect: 'amber' })!.value).toBe(49);
    expect(foodScore({ nutriGrade: 'a', nova: 1, reds: 0, ambers: 0, ingredientsKnown: true, waterOverLimit: true })!.value).toBe(24);
  });
  it('cosmetics / household score', () => {
    expect(ingredientScore(0, 0, true)!.value).toBe(100);
    expect(ingredientScore(0, 2, true)!.value).toBe(60);
    expect(ingredientScore(1, 0, true)!.value).toBe(24);
    expect(ingredientScore(0, 0, false)).toBeNull();
  });
  it('bands', () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map(bandOf)).toEqual(['poor', 'poor', 'fair', 'fair', 'good', 'good', 'excellent', 'excellent']);
  });
});

describe('nutrition bands (FSA) and %RI (1169/2011 Annex XIII)', () => {
  it('reference intakes', () => {
    expect(RI).toMatchObject({ energyKj: 8400, fat: 70, saturates: 20, carbohydrate: 260, sugars: 90, protein: 50, salt: 6 });
  });
  it('food thresholds per 100 g', () => {
    expect(bandFor('sugars', 5, false)).toBe('low');
    expect(bandFor('sugars', 5.1, false)).toBe('medium');
    expect(bandFor('sugars', 22.5, false)).toBe('medium');
    expect(bandFor('sugars', 22.6, false)).toBe('high');
    expect(bandFor('fat', 17.6, false)).toBe('high');
    expect(bandFor('saturates', 1.5, false)).toBe('low');
    expect(bandFor('salt', 1.6, false)).toBe('high');
  });
  it('drink thresholds per 100 ml are halved', () => {
    expect(FSA.drink.sugars).toEqual([2.5, 11.25]);
    expect(bandFor('sugars', 10.6, true)).toBe('medium');
    expect(bandFor('sugars', 11.3, true)).toBe('high');
  });
  it('cola: sugars high, per 100 ml, %RI', () => {
    const p = fx('off-5449000000996.json');
    const n = nutritionFrom(p, true)!;
    expect(n.per).toBe('100ml');
    const sug = n.rows.find((r) => r.key === 'sugars')!;
    const v = p.nutriments.sugars_100g;
    expect(sug.value).toBeCloseTo(v, 2);
    expect(sug.riPct).toBeCloseTo((v / 90) * 100, 0);
    expect(sug.band).toBe(v > 11.25 ? 'high' : v > 2.5 ? 'medium' : 'low');
    expect(n.rows.find((r) => r.key === 'energy')!.riPct).toBeCloseTo((p.nutriments['energy-kj_100g'] / 8400) * 100, 0);
  });
  it('chocolate: fat, saturates and sugars high', () => {
    const n = nutritionFrom(fx('off-7040110572304.json'))!;
    for (const k of ['fat', 'saturates', 'sugars'] as const) expect(n.rows.find((r) => r.key === k)!.band).toBe('high');
  });
});

describe('additives breakdown', () => {
  it('cola: E150d from tags, E338 from the detector (named “ácido fosfórico”)', () => {
    const p = fx('off-5449000000996.json');
    const list = buildAdditives({ tags: p.additives_tags, texts: [p.ingredients_text ?? ''], flags: [{ id: 'e338-phosphoric-acid', e: 'e338', tier: 'amber', title: 'Kwas fosforowy (E338)', reason: 'Dozwolony z limitem (zał. II 1333/2008).', sources: [{ label: 'Regulation (EC) No 1333/2008', url: 'https://eur-lex.europa.eu/eli/reg/2008/1333/oj' }] }], lang: 'pl', t });
    const codes = list.map((a) => a.code);
    expect(codes).toEqual(expect.arrayContaining(['e150d', 'e338']));
    expect(list.find((a) => a.code === 'e150d')!.functions.join(' ')).toMatch(/barwnik/i);
    const e338 = list.find((a) => a.code === 'e338')!;
    expect(e338.tier).toBe('amber');
    expect(e338.amount).toBeUndefined();
    expect(e338.sources.length).toBeGreaterThan(0);
    for (const a of list) {
      expect(a.name.length).toBeGreaterThan(1);
      expect(a.reason.length).toBeGreaterThan(10);
    }
  });
  it('green additive explains, never says safe / clean', () => {
    const list = buildAdditives({ tags: ['en:e330'], texts: [], flags: [], lang: 'pl', t });
    expect(list[0].tier).toBe('green');
    expect(list[0].reason).not.toMatch(/bezpieczn|czyst/i);
    const en = buildAdditives({ tags: ['en:e330'], texts: [], flags: [], lang: 'en', t: (k, v) => ct('en', k, v) });
    expect(en[0].reason).not.toMatch(/\bsafe\b|\bclean\b/i);
  });
  it('E-numbers in text are found', () => {
    const list = buildAdditives({ tags: [], texts: ['woda, cukier, regulator kwasowości E 330, barwnik: E-150d, konserwant (E211)'], flags: [], lang: 'pl', t });
    expect(list.map((a) => a.code)).toEqual(expect.arrayContaining(['e330', 'e150d', 'e211']));
  });
  it('detector flags override core tier', () => {
    const list = buildAdditives({ tags: ['en:e330'], texts: [], flags: [{ id: 'x', e: 'e330', tier: 'red', title: 'T', reason: 'R', sources: [] }], lang: 'pl', t });
    expect(list[0].tier).toBe('red');
  });
  it('declared percentages only', () => {
    expect(declaredPercents([{ id: 'en:e330', text: 'E330', percent: 0.2 }, { id: 'en:sugar', text: 'cukier', percent_estimate: 10 }])).toEqual({ e330: '0.2 %' });
  });
  it('azo colour warning (Annex V 1333/2008)', () => {
    const list = buildAdditives({ tags: ['en:e129'], texts: [], flags: [], lang: 'pl', t });
    expect(list[0].warnings.join(' ')).toMatch(/aktywność|uwag/i);
  });
});

describe('cosmetics (1223/2009 annexes)', () => {
  it('splits INCI', () => {
    expect(splitInci('Aqua, Sodium Laureth Sulfate, Parfum (Fragrance), Limonene.')).toEqual(['Aqua', 'Sodium Laureth Sulfate', 'Parfum (Fragrance)', 'Limonene']);
  });
  it('fragrance allergen and preservative limits', () => {
    const inci = analyseInci('Aqua, Phenoxyethanol, Limonene, Linalool, Titanium Dioxide [nano], CI 77891');
    const by = (n: string) => inci.find((i) => i.name.toLowerCase().startsWith(n))!;
    expect(by('limonene').allergen).toBe(true);
    expect(by('phenoxyethanol').annex.some((a) => a.a === 'V' && /1/.test(a.max ?? ''))).toBe(true);
    expect(by('titanium').nano).toBe(true);
    expect(annexMatch('CI 77891').length).toBeGreaterThan(0);
  });
  it('polymer flagged for microplastics note', () => {
    expect(analyseInci('Aqua, Polyethylene')[1].polymer).toBe(true);
  });
});

describe('household CLP', () => {
  it('H statements and pictograms from label text', () => {
    const h = findHazards(['Niebezpieczeństwo. H314 Powoduje poważne oparzenia skóry. H400. EUH031. GHS05'], 'pl');
    expect(h.h.map((x) => x.code)).toEqual(expect.arrayContaining(['H314', 'H400', 'EUH031']));
    expect(h.h.find((x) => x.code === 'H314')!.tier).toBe('amber');
    expect(findHazards(['H350 May cause cancer'], 'en').h[0].tier).toBe('red');
    expect(h.ghs.map((g) => g.code)).toContain('GHS05');
  });
});

describe('facts (NOVA, allergens, diet, labels, packaging, Green-Score)', () => {
  it('chocolate allergens incl. EU 14 and traces', () => {
    const f = factsFrom(fx('off-7040110572304.json'), 'pl');
    expect(f.nova).toBe(4);
    expect(f.allergens.some((a) => a.tag === 'en:milk' && a.eu14)).toBe(true);
    expect(f.allergensKnown).toBe(true);
  });
  it('cola facts', () => {
    const f = factsFrom(fx('off-5449000000996.json'), 'pl');
    expect(f.nova).toBe(4);
    expect(f.packaging.length + f.recycling.length).toBeGreaterThanOrEqual(0);
  });
});

describe('alternatives', () => {
  it('scores search hits with the same formula', () => {
    expect(scoreFromSearchHit({ nutrition_grades: 'a', nova_group: 1, additives: [] })!.value).toBe(100);
    // E250 jest żółty (dozwolony z limitem; IARC 2A to klasyfikacja zagrożenia): 45 + 15 + 0 = 60
    expect(scoreFromSearchHit({ nutrition_grades: 'b', nova_group: 4, additives: ['en:e250'] })!.value).toBe(60);
    // E171 jest czerwony (niedopuszczony w żywności w UE): limit 24
    expect(scoreFromSearchHit({ nutrition_grades: 'b', nova_group: 4, additives: ['en:e171'] })!.value).toBe(24);
  });
  it('keeps only strictly better, real products, deduplicated', async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ hits: [
        { code: '1', product_name: 'Woda smakowa', brands: ['xx:Marka'], nutrition_grades: 'b', nova_group: 3, additives: [] },
        { code: '2', product_name: 'woda smakowa', nutrition_grades: 'b', nova_group: 3, additives: [] },
        { code: '3', product_name: 'Gorsza', nutrition_grades: 'e', nova_group: 4, additives: [] },
        { code: '5449000000996', product_name: 'Ten sam', nutrition_grades: 'a', nova_group: 1, additives: [] },
      ] }), { status: 200 })) as unknown as typeof fetch;
    const list = await findAlternatives('en:colas', '5449000000996', 40, fake);
    expect(list.map((a) => a.code)).toEqual(['1']);
    expect(list[0].brand).toBe('Marka');
  });
  it('retries on a separate (credentialed) connection when the browser gets an HTML redirect', async () => {
    const creds: (string | undefined)[] = [];
    const fake = (async (_u: string, o?: RequestInit) => {
      creds.push(o?.credentials);
      if (o?.credentials !== 'include') return new Response('<!-- start -->', { status: 200 });
      return new Response(JSON.stringify({ hits: [{ code: '9', product_name: 'Lepsza', brands: ['A'], nutrition_grades: 'a', nova_group: 1, additives: [] }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const list = await findAlternatives('en:colas', '1', 20, fake);
    expect(creds).toEqual(['same-origin', 'include']);
    expect(list[0]).toMatchObject({ code: '9', brand: 'A' });
    expect(list[0].score.value).toBe(100);
  });
});

describe('full report', () => {
  const lang = 'pl' as const;
  it('cola: score, Polish breakdown, caffeine warning, no invented amounts', () => {
    const p = fx('off-5449000000996.json');
    const r = buildReport({ mode: 'drinks', product: p, texts: [p.ingredients_text ?? ''], flags: [{ id: 'e338', e: 'e338', tier: 'amber', title: 'E338', reason: 'Dozwolony z limitem.', sources: [] }], prefs: DEFAULT_PREFS, lang });
    expect(r.score).not.toBeNull();
    expect(r.score!.value).toBe(0 + 15 + 0); // Nutri-Score E (0), one amber (15), NOVA 4 (0)
    expect(r.caffeine?.mentioned).toBe(true);
    const html = renderReport(r, lang, { nutriGrade: p.nutriscore_grade });
    expect(html).toContain('Wartości odżywcze');
    expect(html).toContain('Producent nie podaje ilości');
    expect(html).not.toMatch(/bezpieczn[ya]\b|czyst[ya]\b/i);
    expect(html).not.toMatch(/m\.in\./);
  });
  it('water (Evian): partial or full score, no additives penalty', () => {
    const p = fx('off-3068320055008.json');
    const r = buildReport({ mode: 'drinks', product: p, texts: [p.ingredients_text ?? ''], flags: [], prefs: DEFAULT_PREFS, lang });
    expect(r.score!.value).toBeGreaterThanOrEqual(75);
  });
  it('cosmetic: INCI section with annex info', () => {
    const p = fx('obf-3610340675423.json');
    const r = buildReport({ mode: 'cosmetic', product: p, texts: [p.ingredients_text], flags: [], prefs: DEFAULT_PREFS, lang });
    expect(r.inci.length).toBeGreaterThan(5);
    expect(r.score!.value).toBe(100);
    expect(renderReport(r, lang)).toContain('INCI');
  });
  it('household without H statements: no score (never a misleading 100)', () => {
    const p = fx('opf-8717644231180.json');
    const r = buildReport({ mode: 'household', product: p, texts: [p.ingredients_text], flags: [], prefs: DEFAULT_PREFS, lang });
    expect(r.score).toBeNull();
    expect(renderReport(r, lang)).toContain('CLP');
  });
  it('household with H statements from a label photo: scored', () => {
    const p = fx('opf-8717644231180.json');
    const r = buildReport({ mode: 'household', product: p, texts: [p.ingredients_text, 'Niebezpieczeństwo H314 H400 EUH031'], flags: [], prefs: DEFAULT_PREFS, lang });
    expect(r.score!.value).toBe(40); // H314, H400, EUH031 – each amber (−20)
    expect(r.hazards.h.map((h) => h.code)).toEqual(expect.arrayContaining(['H314', 'H400', 'EUH031']));
  });
  it('preferences add alerts but never change the score', () => {
    const p = fx('off-7040110572304.json');
    const base = buildReport({ mode: 'food', product: p, texts: [p.ingredients_text ?? ''], flags: [], prefs: DEFAULT_PREFS, lang });
    const pr = buildReport({ mode: 'food', product: p, texts: [p.ingredients_text ?? ''], flags: [], prefs: { ...DEFAULT_PREFS, allergens: ['en:milk'], noUltra: true, vegan: true }, lang });
    expect(pr.score!.value).toBe(base.score!.value);
    expect(pr.alerts.length).toBeGreaterThanOrEqual(2);
    expect(pr.alerts.some((a) => a.level === 'red')).toBe(true);
  });
  it('every PL key has an EN key', () => {
    const missing = Object.keys(CORE_KEYS.PL).filter((k) => !(k in CORE_KEYS.EN));
    expect(missing).toEqual([]);
  });
});
