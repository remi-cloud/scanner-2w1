/**
 * Lista dodatków produktu (E-numery) z opisem: nazwa PL/EN, funkcja (klasy OFF), status w UE (zał. II 1333/2008),
 * poziom ryzyka (zbiór badawczy prawo UE + IARC), dane z opinii EFSA (taksonomia OFF), ilość tylko gdy podana na etykiecie.
 */
import ADD from './data/additives.json';
import TIERS from './data/food-tiers.json';
import { AZO_WARNING, FIC_WARNINGS, fixText, SRC } from './refs';

export type Tier = 'red' | 'amber' | 'green';

interface AddRec {
  pl?: string; en?: string; fpl?: string[]; fen?: string[]; eu?: 'colour' | 'sweetener' | 'other';
  efsa?: { t?: string; d?: string; u?: string; adi?: string; mean?: string[]; p95?: string[] };
  vg?: string; vt?: string; palm?: string;
}
interface TierRec { id: string; tier: 'red' | 'amber'; pl: string; en: string; rpl: string; ren: string; basis: { type: string; ref: string; url: string }[]; iarcOnly: boolean }
const A = ADD as Record<string, AddRec>;
const T = TIERS as Record<string, TierRec>;

/** Trafienie z detektora aplikacji (np. skaner toksyn) – nadpisuje / uzupełnia ocenę. */
export interface Flag {
  id: string;
  e?: string; // „e338”
  tier: 'red' | 'amber';
  title: string;
  reason: string;
  sources: { label: string; url: string }[];
  matched?: string;
  iarcOnly?: boolean;
  kind?: 'additive' | 'ingredient' | 'insect';
}

export interface AdditiveEntry {
  code: string; // e330
  label: string; // E330
  name: string;
  functions: string[];
  tier: Tier;
  /** ocena pochodzi ze zbioru badawczego (prawo UE / IARC) albo z detektora */
  reason: string;
  euStatus: 'authorised' | 'not-listed' | 'unknown';
  euGroup?: string;
  sources: { label: string; url: string }[];
  limit?: string;
  amount?: string;
  efsa?: AddRec['efsa'];
  vegan?: string;
  vegetarian?: string;
  palm?: string;
  iarcOnly?: boolean;
  warnings: string[];
  origin: string[]; // skąd wiemy: tagi OFF, tekst składu, detektor
}

export function normE(code: string): string | null {
  const m = code.toLowerCase().replace(/^en:/, '').replace(/[\s-]/g, '').match(/^e?(\d{3,4})([a-z]?)(\(?[ivx]+\)?)?$/);
  if (!m) return null;
  const roman = (m[3] ?? '').replace(/[()]/g, '');
  const k = `e${m[1]}${m[2]}${roman}`;
  if (A[k]) return k;
  if (A[`e${m[1]}${m[2]}`]) return `e${m[1]}${m[2]}`;
  return A[`e${m[1]}`] ? `e${m[1]}` : `e${m[1]}${m[2]}`;
}

/** E-numery wpisane w tekst składu (każdy język: „E 330”, „E-330”, „E330(ii)”; INS bez litery E pomijamy). */
export function eNumbersInText(text: string): string[] {
  const out: string[] = [];
  const re = /(?:^|[^\p{L}\d])[EЕ]\s?-?\s?(\d{3,4}[a-f]?)(?:\s?\((i{1,3}|iv|v)\))?(?![\d])/giu;
  for (const m of text.matchAll(re)) {
    const k = normE(`e${m[1]}${m[2] ? m[2] : ''}`);
    if (k && (A[k] || A[k.replace(/[ivx]+$/, '')])) out.push(k);
  }
  return [...new Set(out)];
}

export function tierRec(code: string): TierRec | undefined {
  return T[code] ?? T[code.replace(/[a-z]+$/, (s) => (/^[ivx]+$/.test(s) ? '' : s))] ?? T[code.replace(/[a-z]$/, '')];
}

export function additiveName(code: string, lang: 'pl' | 'en'): string {
  const r = A[code] ?? A[code.replace(/[ivx]+$/, '')];
  return (r && (lang === 'pl' ? r.pl ?? r.en : r.en ?? r.pl)) || code.toUpperCase();
}

export function eLabel(code: string): string {
  return 'E' + code.slice(1).replace(/([ivx]+)$/, '($1)');
}

const shortRef = (ref: string) => fixText(ref.replace(/\s*\(e\.g\..*$/s, '').replace(/\s*consolidated \d{4}-\d{2}-\d{2}/, '')).slice(0, 160);

export function buildAdditives(
  opts: { tags: string[]; texts: string[]; flags: Flag[]; declared?: Record<string, string>; lang: 'pl' | 'en'; t: (k: string, v?: Record<string, string | number>) => string },
): AdditiveEntry[] {
  const { lang, t } = opts;
  const origin = new Map<string, Set<string>>();
  const add = (k: string | null, o: string) => {
    if (!k) return;
    if (!origin.has(k)) origin.set(k, new Set());
    origin.get(k)!.add(o);
  };
  for (const tag of opts.tags) if (/^en:e\d/.test(tag)) add(normE(tag), 'off');
  for (const tx of opts.texts) for (const k of eNumbersInText(tx)) add(k, 'text');
  for (const f of opts.flags) if (f.e) add(normE(f.e), 'detector');
  // usuń rodzica, gdy jest dziecko (e322 i e322i → tylko e322i)
  const keys = [...origin.keys()];
  const filtered = keys.filter((k) => !keys.some((o) => o !== k && o.startsWith(k) && /^[ivx]+$|^[a-z]$/.test(o.slice(k.length))));
  const out: AdditiveEntry[] = [];
  for (const k of filtered.sort((a, b) => Number(a.slice(1, 4)) - Number(b.slice(1, 4)) || a.localeCompare(b))) {
    const r = A[k] ?? A[k.replace(/[ivx]+$/, '')] ?? {};
    const flag = opts.flags.find((f) => f.e && normE(f.e) === k);
    const tr = tierRec(k);
    const euStatus: AdditiveEntry['euStatus'] = r.eu ? 'authorised' : A[k] ? 'not-listed' : 'unknown';
    let tier: Tier = 'green';
    let reason = '';
    let sources: AdditiveEntry['sources'] = [];
    let limit: string | undefined;
    let iarcOnly = false;
    if (flag) {
      tier = flag.tier;
      reason = flag.reason;
      sources = flag.sources;
      iarcOnly = !!flag.iarcOnly;
    } else if (tr) {
      tier = tr.tier;
      reason = lang === 'pl' ? tr.rpl : tr.ren;
      sources = tr.basis.map((b) => ({ label: shortRef(b.ref), url: b.url }));
      iarcOnly = tr.iarcOnly;
    }
    if (tr) {
      const lim = tr.basis.find((b) => /restricted|not_authorised|warning/.test(b.type));
      if (lim) limit = shortRef(lim.ref);
    }
    if (tier === 'green') {
      reason = euStatus === 'authorised' ? t('add_green_eu') : euStatus === 'not-listed' ? t('add_notlisted') : t('add_unknown');
      sources = [{ label: SRC.additives.label, url: SRC.additives.url }];
    }
    if (!limit && euStatus === 'authorised') limit = t('add_limit_generic');
    const warnings: string[] = [];
    if (AZO_WARNING.includes(k.replace(/[ivx]+$/, ''))) warnings.push(t('warn_azo'));
    if ((FIC_WARNINGS.aspartame as readonly string[]).includes(k)) warnings.push(t('warn_aspartame'));
    if ((FIC_WARNINGS.polyolsE as readonly string[]).includes(k)) warnings.push(t('warn_polyols'));
    if (euStatus === 'not-listed' && tier === 'green') tier = 'green';
    out.push({
      code: k,
      label: eLabel(k),
      name: flag?.title?.replace(/\s*\(E\s?\d+[a-z]*\)\s*$/i, '') || additiveName(k, lang),
      functions: (lang === 'pl' ? r.fpl : r.fen) ?? [],
      tier,
      reason: fixText(reason),
      euStatus,
      euGroup: r.eu,
      sources,
      limit,
      amount: opts.declared?.[k],
      efsa: r.efsa,
      vegan: r.vg,
      vegetarian: r.vt,
      palm: r.palm,
      iarcOnly,
      warnings,
      origin: [...origin.get(k)!],
    });
  }
  return out;
}

/** Deklarowane ilości dodatków / składników z tablicy ingredients OFF (tylko pole „percent” = z etykiety, nie szacunek). */
export function declaredPercents(ingredients: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const i of list as { id?: string; percent?: unknown; ingredients?: unknown }[]) {
      const k = i.id ? normE(i.id) : null;
      if (k && typeof i.percent === 'number') out[k] = `${i.percent} %`;
      walk(i.ingredients);
    }
  };
  walk(ingredients);
  return out;
}
