/**
 * Lepsze zamienniki z tej samej kategorii Open Food Facts (search.openfoodfacts.org). Tylko prawdziwe produkty z bazy,
 * oceniane tym samym wzorem (Nutri-Score, NOVA, dodatki ze zbioru badawczego). Zapytanie dopiero po dotknięciu przycisku.
 */
import { normE, tierRec } from './additives';
import { foodScore, type Score } from './score';

export interface Alternative {
  code: string;
  name: string;
  brand?: string;
  img?: string;
  grade?: string;
  nova?: number;
  score: Score;
}

export function scoreFromSearchHit(h: { nutrition_grades?: string; nova_group?: number; additives?: string[] }): Score | null {
  let reds = 0;
  let ambers = 0;
  for (const a of h.additives ?? []) {
    const k = normE(a);
    const tr = k ? tierRec(k) : undefined;
    if (tr?.tier === 'red') reds++;
    else if (tr?.tier === 'amber') ambers++;
  }
  return foodScore({ nutriGrade: h.nutrition_grades, nova: h.nova_group, reds, ambers, ingredientsKnown: Array.isArray(h.additives) });
}

async function getJson(url: string, fetcher: typeof fetch, credentials: RequestCredentials = 'same-origin'): Promise<Record<string, unknown> | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetcher(url, { signal: ctrl.signal, headers: { Accept: 'application/json' }, credentials });
    if (!res.ok || res.redirected) return null;
    const text = await res.text();
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null; // np. strona HTML zamiast JSON
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * search.openfoodfacts.org (search-a-licious) – jedyne otwarte wyszukiwanie OFF bez konta. Przeglądarki potrafią
 * „skleić” połączenie HTTP/2 z wcześniejszym połączeniem do world.openfoodfacts.org (ten sam certyfikat i adresy IP) –
 * wtedy przychodzi przekierowanie na stronę HTML. Ponawiamy wtedy żądanie w trybie z poświadczeniami, które przeglądarka
 * wysyła osobnym połączeniem (usługa pozwala na to w CORS; nie mamy tam żadnych ciasteczek).
 */
export async function findAlternatives(category: string, currentCode: string, currentScore: number, fetcher: typeof fetch = fetch): Promise<Alternative[]> {
  const cat = category.replace(/"/g, '');
  const q = `categories:"${cat}" AND nutrition_grades:(a OR b OR c)`;
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&fields=code,product_name,brands,nutrition_grades,nova_group,additives,image_front_small_url&page_size=40&sort_by=-unique_scans_n`;
  let hits: Record<string, unknown>[] | null = null;
  for (const cred of ['same-origin', 'include'] as RequestCredentials[]) {
    const a = await getJson(url, fetcher, cred);
    if (a && Array.isArray(a.hits)) {
      hits = a.hits as Record<string, unknown>[];
      break;
    }
  }
  if (!hits) throw new Error('alternatives unavailable');
  const out: Alternative[] = [];
  for (const h of hits) {
    const code = String(h.code ?? '');
    const name = typeof h.product_name === 'string' ? h.product_name.trim() : '';
    if (!code || code === currentCode || !name) continue;
    const s = scoreFromSearchHit(h as never);
    if (!s || s.value <= currentScore) continue;
    const brands = Array.isArray(h.brands) ? (h.brands as string[]).map((b) => b.replace(/^xx:/, '')).filter(Boolean).join(', ') : undefined;
    out.push({ code, name, brand: brands || undefined, img: typeof h.image_front_small_url === 'string' ? h.image_front_small_url : undefined, grade: h.nutrition_grades as string, nova: h.nova_group as number, score: s });
  }
  const seen = new Set<string>();
  return out
    .sort((x, y) => y.score.value - x.score.value)
    .filter((x) => (seen.has(x.name.toLowerCase()) ? false : (seen.add(x.name.toLowerCase()), true)))
    .slice(0, 6);
}
