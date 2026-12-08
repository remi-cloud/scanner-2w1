/**
 * Kosmetyki: rozbicie listy INCI na składniki i dopasowanie do załączników rozp. 1223/2009
 * (III – ograniczenia, IV – barwniki, V – konserwanty, VI – filtry UV), alergeny zapachowe z obowiązkiem podania na etykiecie,
 * oznaczenie [nano] (art. 19 ust. 1 lit. g), możliwe syntetyczne polimery (rozp. 2023/2055 – mikrodrobiny).
 */
import COS from './data/cosmetics.json';

export interface AnnexRow {
  a: 'III' | 'IV' | 'V' | 'VI';
  ref: string;
  chem: string;
  names?: string[];
  cas?: string[];
  type?: string;
  max?: string;
  other?: string;
  warn?: string;
  allergen?: 1;
  child3?: 1;
}
const ROWS = COS as AnnexRow[];

const fold = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

const INDEX = new Map<string, AnnexRow[]>();
for (const r of ROWS) {
  for (const n of r.names ?? []) {
    const k = fold(n);
    if (k.length < 3) continue;
    if (!INDEX.has(k)) INDEX.set(k, []);
    INDEX.get(k)!.push(r);
  }
}

/** Dzieli listę INCI po przecinkach / średnikach poza nawiasami; usuwa „Ingredients:”/„INCI:” i kropkę końcową. */
export function splitInci(text: string): string[] {
  const t = text.replace(/^\s*(ingredients|ingrédients|inci|zutaten|składniki|sk[łl]ad)\s*[:：]/i, '').replace(/\.\s*$/, '');
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of t) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';' || ch === '•' || ch === '·') && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((x) => x.length <= 120).map((x) => x.replace(/^[*•\-\s]+|[*\s]+$/g, ''));
}

export interface InciEntry {
  name: string;
  nano: boolean;
  annex: AnnexRow[];
  allergen: boolean;
  child3: boolean;
  polymer: boolean;
}

/** INCI syntetycznych polimerów, które mogą występować jako mikrodrobiny (nazwa nie mówi, czy to cząstki). */
const POLYMER = /^(polyethylene|polypropylene|nylon-\d+(\/\d+)?|polymethyl methacrylate|polystyrene|polyethylene terephthalate|polyurethane-\d+|polylactic acid|acrylates copolymer|acrylates crosspolymer|polyamide-\d+|methyl methacrylate crosspolymer|polymethylsilsesquioxane)$/i;

export function annexMatch(name: string): AnnexRow[] {
  const k = fold(name.replace(/\[?\(?nano\)?\]?/gi, '').replace(/\s*\(.*?\)\s*/g, ' '));
  const direct = INDEX.get(k) ?? [];
  if (direct.length) return direct;
  // CI 77891 / C.I. 77891
  const ci = k.match(/^c\.?\s?i\.?\s?(\d{5})$/);
  if (ci) return INDEX.get(`ci ${ci[1]}`) ?? [];
  // wariant w nawiasie: „Aqua (Water)”, „Parfum (Fragrance)”, „Titanium Dioxide (CI 77891)”
  const inner = name.match(/\(([^)]+)\)/);
  if (inner) return annexMatch(inner[1]);
  return [];
}

export function analyseInci(text: string): InciEntry[] {
  return splitInci(text).map((name) => {
    const annex = annexMatch(name);
    return {
      name,
      nano: /\[?\(?\bnano\b\)?\]?/i.test(name),
      annex,
      allergen: annex.some((r) => r.allergen),
      child3: annex.some((r) => r.child3),
      polymer: POLYMER.test(fold(name.replace(/\[?nano\]?/gi, '')).trim()),
    };
  });
}

export const ANNEX_FUNCTION: Record<string, { pl: string; en: string }> = {
  III: { pl: 'substancja dozwolona z ograniczeniami (zał. III)', en: 'restricted substance (Annex III)' },
  IV: { pl: 'barwnik (zał. IV)', en: 'colorant (Annex IV)' },
  V: { pl: 'konserwant (zał. V)', en: 'preservative (Annex V)' },
  VI: { pl: 'filtr UV (zał. VI)', en: 'UV filter (Annex VI)' },
};
