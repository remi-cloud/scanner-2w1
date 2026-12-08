import type { PmItem } from '../core/conclusions';
import { ct, type Lang } from '../core/i18n';
import { RULES, type Analysis, type Hit, type RuleId } from './detector';
import { RULE_EN, t } from './i18n';

export function ruleTextFor(rule: RuleId, lang: Lang): { title: string; latin?: string; explanation: string } {
  const r = RULES[rule];
  if (lang === 'en') return { title: RULE_EN[rule].title, latin: r.latin, explanation: RULE_EN[rule].explanation };
  return { title: r.title, latin: r.latin, explanation: r.explanation };
}

/** Łączy powtórzenia tej samej reguły i tego samego słowa (np. skład w kilku językach / warianty OCR). */
export function groupHits(hits: Hit[]): { hit: Hit; count: number }[] {
  const map = new Map<string, { hit: Hit; count: number }>();
  for (const h of hits) {
    const key = `${h.rule}|${h.matched.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const g = map.get(key);
    if (g) g.count++;
    else map.set(key, { hit: h, count: 1 });
  }
  return [...map.values()];
}


/** „Minusy / Plusy”: wynik skanera owadów jako punkt, który naprawdę wchodzi do oceny (limit 24 przy potwierdzeniu). */
export function insectPmItems(a: Analysis, lang: Lang): PmItem[] {
  if (a.verdict === 'red') {
    const groups = groupHits(a.hits);
    const rt = (g: { hit: Hit }) => ruleTextFor(g.hit.rule, lang);
    const names = [...new Set(groups.map((g) => rt(g).title))];
    return [{
      side: 'minus', kind: 'insect', tier: 'red', sev: -1, inScore: true, key: 'insect',
      title: names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') + ' – ' + ct(lang, 'pm_insect_red').toLowerCase(),
      label: names[0] + ' (' + ct(lang, 'tier_red') + ')', names: names.join(', '), short: rt(groups[0]).explanation,
      detail: { paras: groups.map((g) => `${rt(g).title}: „${g.hit.matched}” (${g.hit.source}). ${rt(g).explanation}`), sources: [] },
    }];
  }
  if (a.verdict === 'green')
    return [{
      side: 'plus', kind: 'insect', tier: 'green', sev: -1, inScore: false, key: 'insect',
      title: ct(lang, 'pm_insect_green'), label: ct(lang, 'pm_insect_green').toLowerCase(), short: ct(lang, 'pm_insect_green_short'),
      detail: { paras: [ct(lang, 'pm_insect_green_short'), t('r_green_note')], sources: [] },
    }];
  return [];
}
