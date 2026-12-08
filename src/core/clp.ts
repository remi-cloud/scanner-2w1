/** Chemia domowa: zwroty H / EUH i piktogramy GHS odczytane z etykiety (tekst z bazy albo OCR). */
import CLP from './data/clp.json';
import { GHS, H_AMBER, H_RED } from './refs';

const H = CLP as unknown as Record<string, [string, string]>;

export interface HazardEntry {
  code: string;
  text: string;
  tier: 'red' | 'amber' | 'info';
}

export function findHazards(texts: string[], lang: 'pl' | 'en'): { h: HazardEntry[]; ghs: { code: string; name: string }[] } {
  const codes = new Set<string>();
  const ghs = new Set<string>();
  for (const t of texts) {
    for (const m of t.matchAll(/\b(EUH\s?\d{3}A?|H\s?\d{3}[A-Za-z]{0,2})(?:\s?\+\s?(H\s?\d{3}[A-Za-z]{0,2}))*/g)) {
      for (const part of m[0].split('+')) codes.add(part.replace(/\s/g, '').toUpperCase());
    }
    for (const m of t.matchAll(/\bGHS\s?0?([1-9])\b/gi)) ghs.add(`GHS0${m[1]}`);
  }
  const h: HazardEntry[] = [];
  for (const c of [...codes].sort()) {
    const base = c.replace(/^(H\d{3}).*$/, '$1');
    const rec = H[c] ?? H[base];
    if (!rec && !/^EUH/.test(c) && !(Number(base.slice(1)) >= 200 && Number(base.slice(1)) < 500)) continue;
    const tier: HazardEntry['tier'] = H_RED.test(c) || H_RED.test(base) ? 'red' : H_AMBER.test(c) || H_AMBER.test(base) ? 'amber' : 'info';
    h.push({ code: c, text: rec ? rec[lang === 'pl' ? 0 : 1] || rec[1] : '', tier });
  }
  return { h, ghs: [...ghs].sort().map((code) => ({ code, name: GHS[code][lang] })) };
}
