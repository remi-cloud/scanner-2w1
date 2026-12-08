/**
 * Pobieranie produktu po kodzie kreskowym z otwartych baz (cały świat):
 *  - żywność i woda: world.openfoodfacts.org, kosmetyki: world.openbeautyfacts.org, chemia domowa / inne: world.openproductsfacts.org.
 */

import { OFF_LANG_CODES } from './langs';

/** Pola pobierane z OFF: skład w KAŻDYM języku (ingredients_text_<kod>) + znaczniki taksonomii (niezależne od języka). */
export const OFF_FIELDS = [
  'countries_tags',
  'misc_tags',
  'code',
  'product_name',
  'generic_name',
  'brands',
  'lang',
  'ingredients_text',
  ...OFF_LANG_CODES.map((c) => `ingredients_text_${c}`),
  'ingredients',
  'ingredients_tags',
  'ingredients_original_tags',
  'additives_tags',
  'additives_original_tags',
  'ingredients_analysis_tags',
  'image_front_small_url',
  'categories_tags',
  'nutriments',
  // pełny raport (Nutri-Score, NOVA, Green-Score, alergeny, etykiety, opakowanie, porcja)
  'nutriscore_grade',
  'nutriscore_score',
  'nutriscore',
  'nova_group',
  'nova_groups_markers',
  'ecoscore_grade',
  'ecoscore_score',
  'environmental_score_grade',
  'environmental_score_score',
  'nutrient_levels',
  'allergens_tags',
  'traces_tags',
  'labels_tags',
  'origins_tags',
  'manufacturing_places',
  'packagings',
  'packaging_tags',
  'packaging_recycling_tags',
  'serving_size',
  'serving_quantity',
  'nutrition_data_per',
  'compared_to_category',
  'quantity',
].join(',');

export interface OffIngredient {
  id?: string;
  text?: string;
}

export interface OffProduct {
  code?: string;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  lang?: string;
  ingredients_text?: string;
  ingredients?: OffIngredient[];
  additives_tags?: string[];
  additives_original_tags?: string[];
  ingredients_tags?: string[];
  ingredients_original_tags?: string[];
  ingredients_analysis_tags?: string[];
  image_front_small_url?: string;
  categories_tags?: string[];
  nutriments?: Record<string, unknown>;
  /** ingredients_text_<kod> – wszystkie języki */
  [key: string]: unknown;
}

export interface LabelledText {
  /** kod języka OFF (np. „nb”) albo „” gdy pole bez języka */
  lang: string;
  text: string;
}

/** Usuwa znaczniki podkreślenia alergenów OFF (_mleko_) do wyświetlania. */
export function cleanOffText(t: string): string {
  return t.replace(/_/g, '').replace(/\s+/g, ' ').trim();
}

/** Wszystkie teksty składu produktu, po jednym na język (bez duplikatów). */
export function collectTexts(p: OffProduct): LabelledText[] {
  const out: LabelledText[] = [];
  const seen = new Set<string>();
  const push = (lang: string, v: unknown) => {
    if (typeof v !== 'string' || !v.trim()) return;
    const clean = cleanOffText(v);
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ lang, text: clean });
  };
  const primary = typeof p.lang === 'string' ? p.lang : '';
  // najpierw język produktu, potem pozostałe
  const keys = Object.keys(p).filter((k) => k.startsWith('ingredients_text_'));
  keys.sort((a, b) => Number(b.endsWith('_' + primary)) - Number(a.endsWith('_' + primary)));
  push(primary, p.ingredients_text);
  for (const k of keys) push(k.slice('ingredients_text_'.length), p[k]);
  return out;
}

/** Znaczniki OFF (dodatki, składniki, identyfikatory z tablicy ingredients) – niezależne od języka etykiety. */
export function collectTagLists(p: OffProduct): { tags: string[]; source: string }[] {
  const ids = (p.ingredients ?? []).map((i) => i.id).filter((x): x is string => typeof x === 'string');
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return [
    { tags: list(p.additives_tags), source: 'additives' },
    { tags: list(p.additives_original_tags), source: 'additives' },
    { tags: list(p.ingredients_tags), source: 'ingredients' },
    { tags: list(p.ingredients_original_tags), source: 'ingredients' },
    { tags: ids, source: 'ingredients' },
  ].filter((x) => x.tags.length);
}

export function productTitle(p: OffProduct): string {
  for (const k of ['product_name', 'generic_name']) {
    const v = p[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  for (const k of Object.keys(p)) {
    if (/^(product_name|generic_name)_/.test(k)) {
      const v = p[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
  }
  return '';
}

export type Source = 'off' | 'obf' | 'opf';
export type ProductCategory = 'food' | 'cosmetic' | 'household';

export const SOURCES: Record<Source, { host: string; name: string; category: ProductCategory }> = {
  off: { host: 'world.openfoodfacts.org', name: 'Open Food Facts', category: 'food' },
  obf: { host: 'world.openbeautyfacts.org', name: 'Open Beauty Facts', category: 'cosmetic' },
  opf: { host: 'world.openproductsfacts.org', name: 'Open Products Facts', category: 'household' },
};

/** Kolejność przeszukiwania baz: najpierw baza pasująca do wybranej kategorii, potem pozostałe. */
export function sourceOrder(choice: 'food' | 'drinks' | 'cosmetic' | 'household'): Source[] {
  const first: Source = choice === 'cosmetic' ? 'obf' : choice === 'household' ? 'opf' : 'off';
  return [first, ...(['off', 'obf', 'opf'] as Source[]).filter((x) => x !== first)];
}

export type OffResult =
  | { kind: 'found'; product: OffProduct; source: Source }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string; reason: 'http' | 'timeout' | 'network'; status?: number };

/** Suma kontrolna GS1 (EAN-8 / UPC-A / EAN-13). */
export function gs1CheckDigitValid(code: string): boolean {
  if (!/^\d+$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

export type BarcodeCheck =
  | { ok: true; code: string }
  | { ok: false; error: string; reason: 'empty' | 'digits' | 'length' | 'check' };

/** Czyści wpisany kod; UPC-A (12 cyfr) uzupełnia zerem do EAN-13 (tak trzyma je OFF). */
export function checkBarcode(input: string): BarcodeCheck {
  const digits = (input ?? '').replace(/[\s-]/g, '');
  if (!digits) return { ok: false, error: 'Wpisz kod kreskowy (same cyfry).', reason: 'empty' };
  if (!/^\d+$/.test(digits)) return { ok: false, error: 'Kod może zawierać tylko cyfry.', reason: 'digits' };
  if (![8, 12, 13].includes(digits.length))
    return { ok: false, error: 'Kod powinien mieć 8 (EAN-8), 12 (UPC) lub 13 (EAN-13) cyfr.', reason: 'length' };
  if (!gs1CheckDigitValid(digits))
    return { ok: false, error: 'Nieprawidłowa cyfra kontrolna – sprawdź, czy kod jest przepisany bez błędu.', reason: 'check' };
  return { ok: true, code: digits.length === 12 ? '0' + digits : digits };
}

async function fetchOnce(url: string, withUA: boolean, signal: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (withUA) headers['User-Agent'] = 'SkanerProduktow/1.0 (PWA)';
  return fetch(url, { headers, signal });
}

type One = { kind: 'found'; product: OffProduct } | { kind: 'not_found' } | Extract<OffResult, { kind: 'error' }>;

export async function fetchFrom(code: string, source: Source): Promise<One> {
  const sc = SOURCES[source];
  const url = `https://${sc.host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    let res: Response;
    try {
      res = await fetchOnce(url, true, ctrl.signal); // przeglądarka może zignorować lub odrzucić nagłówek UA
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      res = await fetchOnce(url, false, ctrl.signal);
    }
    if (res.status === 404) return { kind: 'not_found' };
    if (!res.ok) return { kind: 'error', message: `HTTP ${res.status}`, reason: 'http', status: res.status };
    const data = (await res.json()) as { status?: number; product?: OffProduct };
    if (data.status === 1 && data.product) return { kind: 'found', product: data.product };
    return { kind: 'not_found' };
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { kind: 'error', message: 'timeout', reason: 'timeout' };
    return { kind: 'error', message: 'network', reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Szuka kodu w bazach po kolei (najpierw baza wybranej kategorii). Błąd sieci zgłaszany tylko, gdy żadna baza nie zwróciła produktu. */
export async function fetchProduct(code: string, order: Source[] = ['off', 'obf', 'opf'], fetcher: typeof fetchFrom = fetchFrom): Promise<OffResult> {
  let firstError: Extract<OffResult, { kind: 'error' }> | null = null;
  for (const source of order) {
    const r = await fetcher(code, source);
    if (r.kind === 'found') return { kind: 'found', product: r.product, source };
    if (r.kind === 'error' && !firstError) firstError = r;
  }
  return firstError ?? { kind: 'not_found' };
}

/**
 * Jak fetchProduct, ale próbuje kolejnych wariantów GTIN (np. UPC-A → EAN-13 z zerem, GTIN-14 → GTIN-13).
 * Zwraca też kod, pod którym produkt znaleziono.
 */
export async function fetchProductVariants(
  codes: string[],
  order: Source[] = ['off', 'obf', 'opf'],
  fetcher: typeof fetchFrom = fetchFrom,
): Promise<OffResult & { code: string; tried: string[] }> {
  const tried: string[] = [];
  let firstError: (Extract<OffResult, { kind: 'error' }> & { code: string; tried: string[] }) | null = null;
  for (const code of [...new Set(codes)].filter(Boolean)) {
    tried.push(code);
    const r = await fetchProduct(code, order, fetcher);
    if (r.kind === 'found') return { ...r, code, tried };
    if (r.kind === 'error' && !firstError) firstError = { ...r, code, tried };
  }
  if (firstError) return { ...firstError, tried };
  return { kind: 'not_found', code: codes[0] ?? '', tried };
}
