/**
 * Rozbicie wartości odżywczych na 100 g / 100 ml (i na porcję, gdy znana): ilość, %RI (rozp. 1169/2011 zał. XIII B),
 * poziom niski/średni/wysoki wg progów UK FSA (zał. 3 wytycznych Front of Pack), progi oświadczeń 1924/2006 dla błonnika i białka.
 */
import { CLAIMS, FSA, RI } from './refs';

export type Band = 'low' | 'medium' | 'high';
export type NutrientKey = 'energy' | 'fat' | 'saturates' | 'carbohydrate' | 'sugars' | 'fibre' | 'protein' | 'salt';

export interface NutrientRow {
  key: NutrientKey;
  value: number; // g na 100 g/ml; energia w kJ
  kcal?: number;
  unit: 'g' | 'kJ';
  riPct?: number;
  band?: Band;
  /** dla błonnika / białka: poziom według progów oświadczeń (źródło / wysoka zawartość) */
  claim?: 'none' | 'source' | 'high';
  perServing?: number;
  servingRiPct?: number;
  servingHigh?: boolean;
  estimated?: boolean;
}

export interface Nutrition {
  per: '100g' | '100ml';
  drink: boolean;
  rows: NutrientRow[];
  serving?: { size: string; quantity?: number };
  missing: NutrientKey[];
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export function bandFor(key: 'fat' | 'saturates' | 'sugars' | 'salt', value: number, drink: boolean): Band {
  const [lo, hi] = (drink ? FSA.drink : FSA.food)[key];
  if (value <= lo) return 'low';
  if (value <= hi) return 'medium';
  return 'high';
}

const OFF_KEYS: Record<Exclude<NutrientKey, 'energy'>, string> = {
  fat: 'fat', saturates: 'saturated-fat', carbohydrate: 'carbohydrates', sugars: 'sugars', fibre: 'fiber', protein: 'proteins', salt: 'salt',
};

export function isDrinkProduct(p: { categories_tags?: unknown; nutrition_data_per?: unknown; product_quantity_unit?: unknown } | null | undefined): boolean {
  if (!p) return false;
  const tags = Array.isArray(p.categories_tags) ? (p.categories_tags as string[]) : [];
  if (tags.includes('en:beverages') || tags.includes('en:waters') || tags.includes('en:milks')) return true;
  if (tags.some((t) => /^en:(.*-drinks|.*juices|sodas|colas|lemonades|energy-drinks|beverages.*|nectars|smoothies)$/.test(t))) return true;
  return false;
}

export function nutritionFrom(p: { nutriments?: Record<string, unknown>; serving_size?: unknown; serving_quantity?: unknown; categories_tags?: unknown; nutrition_data_per?: unknown } | null | undefined, drinkHint?: boolean): Nutrition | null {
  const n = p?.nutriments;
  if (!n || typeof n !== 'object') return null;
  const drink = drinkHint ?? isDrinkProduct(p as never);
  const sq = num(p?.serving_quantity);
  const serving = typeof p?.serving_size === 'string' && p.serving_size.trim() ? { size: p.serving_size.trim(), quantity: sq && sq > 0 ? sq : undefined } : undefined;
  const rows: NutrientRow[] = [];
  const missing: NutrientKey[] = [];
  const kj = num(n['energy-kj_100g']) ?? (n['energy_unit'] === 'kcal' ? undefined : num(n['energy_100g']));
  const kcal = num(n['energy-kcal_100g']) ?? (kj !== undefined ? kj / 4.184 : undefined);
  const kjv = kj ?? (kcal !== undefined ? kcal * 4.184 : undefined);
  const servingFactor = serving?.quantity ? serving.quantity / 100 : undefined;
  if (kjv !== undefined) {
    const row: NutrientRow = { key: 'energy', value: kjv, kcal, unit: 'kJ', riPct: (kjv / RI.energyKj) * 100 };
    if (servingFactor) {
      row.perServing = kjv * servingFactor;
      row.servingRiPct = (row.perServing / RI.energyKj) * 100;
    }
    rows.push(row);
  } else missing.push('energy');
  for (const key of ['fat', 'saturates', 'carbohydrate', 'sugars', 'fibre', 'protein', 'salt'] as const) {
    let v = num(n[`${OFF_KEYS[key]}_100g`]);
    let estimated = false;
    if (key === 'salt' && v === undefined) {
      const na = num(n['sodium_100g']);
      if (na !== undefined) {
        v = na * 2.5; // rozp. 1169/2011 zał. I pkt 11: sól = sód × 2,5
        estimated = true;
      }
    }
    if (v === undefined) {
      missing.push(key);
      continue;
    }
    const row: NutrientRow = { key, value: v, unit: 'g', estimated };
    const ri = key === 'fibre' ? undefined : (RI as Record<string, number>)[key];
    if (ri) row.riPct = (v / ri) * 100;
    if (key === 'fat' || key === 'saturates' || key === 'sugars' || key === 'salt') {
      row.band = bandFor(key, v, drink);
      if (servingFactor) {
        row.perServing = v * servingFactor;
        row.servingRiPct = ri ? (row.perServing / ri) * 100 : undefined;
        const minPortion = drink ? FSA.portionMin.drink : FSA.portionMin.food;
        const pct = drink ? FSA.portionHighPct.drink : FSA.portionHighPct.food;
        if (serving!.quantity! > minPortion && row.servingRiPct !== undefined && row.servingRiPct > pct) row.servingHigh = true;
      }
    } else if (servingFactor) {
      row.perServing = v * servingFactor;
      if (ri) row.servingRiPct = (row.perServing / ri) * 100;
    }
    if (key === 'fibre') {
      const per100kcal = kcal && kcal > 0 ? (v / kcal) * 100 : undefined;
      row.claim = v >= CLAIMS.fibreHigh || (per100kcal ?? 0) >= CLAIMS.fibreHighPer100kcal ? 'high' : v >= CLAIMS.fibreSource || (per100kcal ?? 0) >= CLAIMS.fibreSourcePer100kcal ? 'source' : 'none';
    }
    if (key === 'protein' && kcal && kcal > 0) {
      const pct = ((v * 4) / kcal) * 100; // białko 4 kcal/g (zał. XIV 1169/2011)
      row.claim = pct >= CLAIMS.proteinHighPctEnergy ? 'high' : pct >= CLAIMS.proteinSourcePctEnergy ? 'source' : 'none';
    }
    rows.push(row);
  }
  if (!rows.length) return null;
  // Proszek / koncentrat opisany w bazie jako napój (np. mleko w proszku): wartości są wtedy na 100 g suchego produktu.
  // Płyn nie ma > 1000 kJ ani > 50 g suchej masy (węglowodany + białko + tłuszcz) w 100 ml – wtedy liczymy jak żywność (100 g).
  const dry = (['carbohydrate', 'protein', 'fat'] as const).reduce((s, k) => s + (rows.find((r) => r.key === k)?.value ?? 0), 0);
  const kjRow = rows.find((r) => r.key === 'energy')?.value ?? 0;
  const powder = drink && p?.nutrition_data_per !== '100ml' && (kjRow > 1000 || dry > 50);
  const drinkOut = drink && !powder;
  const per = drinkOut || (!powder && p?.nutrition_data_per === '100ml') ? '100ml' : '100g';
  return { per, drink: drinkOut, rows, serving, missing };
}
