import type { Hit, Analysis } from './detector';
import { entryById, hitView } from './detector';
import type { Flag } from './core/additives';
import { t, uiLang } from './i18n';

export const REG_1223 = 'https://eur-lex.europa.eu/eli/reg/2009/1223/2026-05-18/eng';

/** Łączy powtórzenia tej samej substancji (np. skład w kilku językach, warianty OCR, znaczniki bazy). */
export function groupHits(hits: Hit[]): { hit: Hit; count: number; variants: string[] }[] {
  const map = new Map<string, { hit: Hit; count: number; variants: string[] }>();
  for (const h of hits) {
    const key = h.kind === 'paraben' ? `p|${h.matched.toLowerCase().replace(/\s+/g, ' ').trim()}` : `${h.kind}|${h.entryId ?? ''}`;
    const g = map.get(key);
    const word = h.matched.trim();
    if (g) {
      g.count++;
      if (!g.variants.some((x) => x.toLowerCase() === word.toLowerCase())) g.variants.push(word);
    } else map.set(key, { hit: h, count: 1, variants: [word] });
  }
  return [...map.values()];
}

/** Trafienia detektora → pozycje raportu (nadpisują ocenę dodatku z rdzenia). */
export function flagsFrom(a: Analysis, lang: 'pl' | 'en' = uiLang()): Flag[] {
  const out: Flag[] = [];
  for (const g of groupHits(a.hits)) {
    const h = g.hit;
    if (h.kind === 'paraben') {
      out.push({ id: 'paraben|' + h.matched.toLowerCase().trim(), tier: h.tier === 'red' ? 'red' : 'amber', title: h.matched.trim(), reason: t('paraben_reason'), sources: [{ label: 'Regulation (EC) No 1223/2009', url: REG_1223 }], matched: h.matched.trim(), kind: 'ingredient' });
      continue;
    }
    if (h.kind !== 'listed') continue;
    const view = hitView(h, lang);
    const tier = view?.tier ?? h.tier;
    if (!view || !tier) continue;
    const e = entryById(h.entryId!)?.e?.[0];
    out.push({ id: h.entryId!, e: e ? 'e' + e.toLowerCase() : undefined, tier, title: view.title, reason: view.reason, sources: view.sources, matched: h.matched.trim(), iarcOnly: view.iarcOnly, kind: e ? 'additive' : 'ingredient' });
  }
  return out;
}

