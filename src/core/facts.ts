/** Pozostałe parametry z otwartych baz: NOVA, Green-Score, alergeny i śladowe ilości, olej palmowy / wege, etykiety, pochodzenie, opakowanie. */
import TAX from './data/tax.json';
import { ALLERGENS } from './refs';

type Names = Record<string, [string, string]>;
const TX = TAX as unknown as { labels: Names; allergens: Names; analysis: Names; pkgMaterial: Names; pkgShape: Names; pkgRecycling: Names; nova: Names; countries: Record<string, string> };

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const pretty = (tag: string) => tag.replace(/^[a-z]{2,3}:/, '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function tagName(kind: keyof Omit<typeof TX, 'countries'>, tag: string, lang: 'pl' | 'en'): string {
  const n = TX[kind][tag];
  return n ? n[lang === 'pl' ? 0 : 1] : pretty(tag);
}

export function countryName(tag: string, lang: 'pl' | 'en'): string {
  const cc = TX.countries[tag];
  if (cc) {
    try {
      return new Intl.DisplayNames([lang], { type: 'region' }).of(cc) ?? pretty(tag);
    } catch {
      /* stare przeglądarki */
    }
  }
  return pretty(tag);
}

export interface Facts {
  nova?: number;
  novaMarkers: { group: string; kind: string; tag: string }[];
  eco?: { grade: string; score?: number };
  allergens: { tag: string; name: string; eu14: boolean }[];
  traces: { tag: string; name: string; eu14: boolean }[];
  allergensKnown: boolean;
  palm?: 'free' | 'contains' | 'maybe' | 'unknown';
  vegan?: 'yes' | 'no' | 'maybe' | 'unknown';
  vegetarian?: 'yes' | 'no' | 'maybe' | 'unknown';
  labels: string[];
  origins: string[];
  manufacturing?: string;
  packaging: { text: string; recycling?: string }[];
  recycling: string[];
  quantity?: string;
  category?: string;
}

function allergenName(tag: string, lang: 'pl' | 'en') {
  const eu = ALLERGENS.find((a) => a.tag === tag);
  return { tag, name: eu ? eu[lang] : tagName('allergens', tag, lang), eu14: !!eu };
}

export function factsFrom(p: Record<string, unknown> | null | undefined, lang: 'pl' | 'en'): Facts {
  const f: Facts = { novaMarkers: [], allergens: [], traces: [], allergensKnown: false, labels: [], origins: [], packaging: [], recycling: [] };
  if (!p) return f;
  const nova = Number(p.nova_group);
  if ([1, 2, 3, 4].includes(nova)) f.nova = nova;
  const mk = p.nova_groups_markers as Record<string, [string, string][]> | undefined;
  if (mk && typeof mk === 'object') {
    for (const [g, arr] of Object.entries(mk)) if (Array.isArray(arr)) for (const [kind, tag] of arr) f.novaMarkers.push({ group: g, kind, tag });
  }
  const eg = String(p.environmental_score_grade ?? p.ecoscore_grade ?? '').toLowerCase();
  if (/^(a\+?|b|c|d|e|f)$/.test(eg)) f.eco = { grade: eg, score: Number(p.environmental_score_score ?? p.ecoscore_score) || undefined };
  f.allergens = list(p.allergens_tags).map((t) => allergenName(t, lang));
  f.traces = list(p.traces_tags).map((t) => allergenName(t, lang));
  f.allergensKnown = Array.isArray(p.allergens_tags) && (typeof p.ingredients_text === 'string' || Array.isArray(p.ingredients));
  const an = list(p.ingredients_analysis_tags);
  f.palm = an.includes('en:palm-oil-free') ? 'free' : an.includes('en:palm-oil') ? 'contains' : an.includes('en:may-contain-palm-oil') ? 'maybe' : an.length ? 'unknown' : undefined;
  f.vegan = an.includes('en:vegan') ? 'yes' : an.includes('en:non-vegan') ? 'no' : an.includes('en:maybe-vegan') ? 'maybe' : an.length ? 'unknown' : undefined;
  f.vegetarian = an.includes('en:vegetarian') ? 'yes' : an.includes('en:non-vegetarian') ? 'no' : an.includes('en:maybe-vegetarian') ? 'maybe' : an.length ? 'unknown' : undefined;
  f.labels = list(p.labels_tags).map((t) => tagName('labels', t, lang));
  f.origins = list(p.origins_tags).map((t) => countryName(t, lang));
  if (typeof p.manufacturing_places === 'string' && p.manufacturing_places.trim()) f.manufacturing = p.manufacturing_places.trim();
  const pk = Array.isArray(p.packagings) ? (p.packagings as Record<string, unknown>[]) : [];
  for (const x of pk) {
    const parts = [x.shape ? tagName('pkgShape', String(x.shape), lang) : '', x.material ? tagName('pkgMaterial', String(x.material), lang) : ''].filter(Boolean);
    if (x.quantity_per_unit) parts.push(String(x.quantity_per_unit));
    if (parts.length) f.packaging.push({ text: parts.join(' · '), recycling: x.recycling ? tagName('pkgRecycling', String(x.recycling), lang) : undefined });
  }
  if (!f.packaging.length) for (const t of list(p.packaging_tags)) if (t !== 'en:unknown-packaging') f.packaging.push({ text: tagName('pkgMaterial', t, lang) });
  f.recycling = list(p.packaging_recycling_tags).map((t) => tagName('pkgRecycling', t, lang));
  if (typeof p.quantity === 'string' && p.quantity.trim()) f.quantity = p.quantity.trim();
  return f;
}
