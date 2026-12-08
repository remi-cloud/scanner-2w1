/**
 * „Minusy” i „Plusy” – wnioski z zeskanowanego produktu, na samej górze wyniku (pod oceną).
 * Każdy punkt: co to jest, ilość na 100 g / 100 ml z poziomem (progi UK FSA, Nutri-Score, lista substancji),
 * jedno zdanie „dlaczego” i – po stuknięciu – pełne, opisane źródłami uzasadnienie.
 * Wnioski powstają z TYCH SAMYCH danych co ocena 0–100 (Report), więc jej nie zaprzeczają:
 *   – punkt oznaczony `inScore` realnie wchodzi do oceny (Nutri-Score, NOVA, dodatki, ograniczenia),
 *   – punkt bez `inScore` jest informacją spoza punktacji i tak jest podpisany („poza oceną”).
 */
import type { Lang } from './i18n';
import { ct } from './i18n';
import type { NutrientRow } from './nutrition';
import type { Report } from './report';
import { CLAIMS, FSA, SRC, fixText } from './refs';

interface NsComp { id: string; points: number; points_max: number; value: number | null; unit?: string }
const NS_KEY: Record<string, string> = { saturated_fat: 'saturates', fiber: 'fibre', proteins: 'protein' };
/** Kara w Nutri-Score ≥ 60% maksimum danej składowej = „dużo” (to samo, co daje niską klasę). */
export const NS_HIGH = 0.6;

export type PmTier = 'red' | 'amber' | 'green';
export type PmKind = 'nutrient' | 'nutriscore' | 'nova' | 'additive' | 'flag' | 'caffeine' | 'eco' | 'inci' | 'clp' | 'insect' | 'water' | 'none';

export interface PmItem {
  side: 'minus' | 'plus';
  kind: PmKind;
  tier: PmTier;
  /** 0 = najgorsze; do sortowania w obrębie listy */
  sev: number;
  /** np. „Sól 2,1 g – dużo” */
  title: string;
  /** krótka etykieta do zdania „Obniża ocenę: …” */
  label: string;
  /** jedno zdanie „dlaczego” */
  short: string;
  /** czy punkt wchodzi do oceny 0–100 */
  inScore: boolean;
  detail: { paras: string[]; sources: { label: string; url: string }[] };
  /** klucz techniczny (do testów): np. „saturates”, „e251” */
  key?: string;
  /** owady: same nazwy wykrytych składników (do zdania „Ocena 0: wykryto składnik z owadów – …”) */
  names?: string;
}

export interface Conclusions {
  minus: PmItem[];
  plus: PmItem[];
  /** wiersze „Obniża ocenę: …”, „Poza punktacją: …”, „Podnosi: …”, „Brak: …” */
  lines: { cls: 'down' | 'out' | 'up' | 'gap' | 'mid'; text: string }[];
}

export interface ConclusionOpts {
  /** pełne uzasadnienie wiersza wartości odżywczych (z report.ts) */
  nutrientWhy: (row: NutrientRow) => string;
  /** punkty dodane przez aplikację: owady, woda */
  extra?: PmItem[];
}

const fmt = (n: number, lang: Lang) => {
  const d = n >= 100 ? 0 : n >= 1 ? 1 : 2;
  if (n > 0 && n < 0.005) return '<0' + (lang === 'pl' ? ',01' : '.01');
  return n.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

const ABBR = /(?:^|\s)(kat|np|zał|art|ust|rozp|pkt|tzw|ok|nr|tj|itd|itp|wg|dyr|tab|lit|poz|str|ang|i\.e|e\.g|cat|Reg|Art|No|etc|vs|approx|incl)$/i;
/** Pierwsze zdanie (pomija kropki po skrótach typu „kat.”, „zał.”, „rozp.”). */
const fmtT = (n: number, lang: Lang) => n.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', { maximumFractionDigits: 2 });
const firstSentence = (s: string, max = 160): string => {
  const clean = fixText(s).replace(/\s+/g, ' ').trim();
  let end = clean.length;
  const re = /[.!?](?=\s+[A-ZĄĆĘŁŃÓŚŹŻ„"(])/g;
  for (let m = re.exec(clean); m; m = re.exec(clean)) {
    if (ABBR.test(clean.slice(0, m.index))) continue;
    end = m.index + 1;
    break;
  }
  const one = clean.slice(0, end);
  return one.length > max ? one.slice(0, max - 1).replace(/[\s,;:]+\S*$/, '') + '…' : one;
};

const NUT_SRC = [SRC.fsa, SRC.ficXIII, SRC.who];

export function buildConclusions(r: Report, lang: Lang, o: ConclusionOpts): Conclusions {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const minus: PmItem[] = [];
  const plus: PmItem[] = [];
  const food = r.mode === 'food' || r.mode === 'drinks';
  const grade = (r.grade ?? '').toLowerCase();
  const nutriInScore = r.score?.components.find((c) => c.key === 'nutri')?.points != null;
  const novaInScore = r.score?.components.find((c) => c.key === 'nova')?.points != null;
  const tierWord = (x: 'red' | 'amber') => t('tier_' + x);

  const nsc = ((r.nutriscore?.data as { components?: { negative?: NsComp[] } } | undefined)?.components?.negative ?? []) as NsComp[];
  const nsNeg = new Map<string, NsComp>();
  for (const x of nsc) if (x.points_max > 0 && typeof x.points === 'number') nsNeg.set(NS_KEY[x.id] ?? x.id, x);
  const mid: string[] = [];
  if (food) {
    // 0) energia z Nutri-Score (jeśli baza podaje składniki oceny) – kara co najmniej 60% maksimum
    const en = nsNeg.get('energy');
    if (en && en.points / en.points_max >= NS_HIGH && typeof en.value === 'number') {
      const kcal = Math.round(en.value / 4.184);
      minus.push({
        side: 'minus', kind: 'nutrient', tier: 'amber', sev: 1.2 - en.points / en.points_max / 10, key: 'energy', inScore: nutriInScore,
        title: `${t('pm_n_energy')} ${Math.round(en.value)} kJ (${kcal} kcal) – ${t('pm_band_high')}`, label: `${t('pm_n_energy').toLowerCase()} ${Math.round(en.value)} kJ`,
        short: t('pm_w_ns_energy', { p: en.points, m: en.points_max }),
        detail: { paras: [t('pm_w_ns_energy', { p: en.points, m: en.points_max }), t('pm_in_nutri')], sources: [SRC.nutriscore] },
      });
    }
    // 1) składniki odżywcze (progi FSA; błonnik i białko – progi oświadczeń 1924/2006)
    for (const row of r.nutrition?.rows ?? []) {
      const per = r.nutrition!.per === '100ml' ? 'ml' : 'g';
      const name = t('pm_n_' + row.key);
      const amount = `${fmt(row.value, lang)} g`;
      const th = (r.nutrition!.drink ? FSA.drink : FSA.food) as Record<string, readonly [number, number]>;
      const ns = nsNeg.get(row.key);
      const nsHigh = row.key !== 'energy' && !!ns && ns.points / ns.points_max >= NS_HIGH;
      if (row.band === 'high' || row.band === 'low' || nsHigh) {
        const [lo, hi] = th[row.key];
        const high = row.band === 'high' || nsHigh;
        const item: PmItem = {
          side: high ? 'minus' : 'plus',
          kind: 'nutrient',
          tier: high ? 'amber' : 'green',
          sev: high ? 1 - Math.min(0.9, (row.riPct ?? 0) / 1000) : 5,
          title: `${name} ${amount} – ${t(high ? 'pm_band_high' : 'pm_band_low')}`,
          label: `${name.toLowerCase()} ${amount}`,
          short: row.band === 'high' || row.band === 'low' ? t(`pm_w_${row.key}_${row.band}`, { lo: fmtT(lo, lang), hi: fmtT(hi, lang), u: per }) : t('pm_w_ns_neg', { p: ns!.points, m: ns!.points_max, hi: fmtT(hi, lang), u: per }),
          inScore: nutriInScore,
          key: row.key,
          detail: {
            paras: [
              t('pm_per', { u: r.nutrition!.per === '100ml' ? '100 ml' : '100 g', v: amount, ri: row.riPct !== undefined ? ` (${fmt(row.riPct, lang)}% ${lang === 'pl' ? 'referencyjnego dziennego spożycia' : 'of the reference intake'})` : '' }),
              o.nutrientWhy(row),
              ...(ns && nsHigh ? [t('pm_ns_pts', { p: ns.points, m: ns.points_max, v: fmt(Number(ns.value), lang), u: per })] : []),
              ...(row.estimated ? [t('n_estimated_salt')] : []),
              ...(nutriInScore ? [t('pm_in_nutri')] : [t('pm_not_in_score')]),
            ],
            sources: NUT_SRC,
          },
        };
        (high ? minus : plus).push(item);
      } else if (row.band === 'medium' && row.value > 0) {
        mid.push(`${t('pm_n_' + row.key).toLowerCase()} ${amount}`);
      } else if ((row.key === 'fibre' || row.key === 'protein') && (row.claim === 'high' || row.claim === 'source')) {
        const hi = row.claim === 'high';
        plus.push({
          side: 'plus',
          kind: 'nutrient',
          tier: 'green',
          sev: 4 + (hi ? 0 : 0.5),
          title: `${name} ${amount} – ${t(hi ? 'pm_band_high' : 'pm_band_source')}`,
          label: `${name.toLowerCase()} ${amount}`,
          short: t(`pm_w_${row.key}_${row.claim}`, {
            hi: row.key === 'fibre' ? CLAIMS.fibreHigh : CLAIMS.proteinHighPctEnergy,
            src: row.key === 'fibre' ? CLAIMS.fibreSource : CLAIMS.proteinSourcePctEnergy,
          }),
          inScore: nutriInScore,
          key: row.key,
          detail: { paras: [t('pm_per', { u: r.nutrition!.per === '100ml' ? '100 ml' : '100 g', v: amount, ri: '' }), o.nutrientWhy(row), t(nutriInScore ? 'pm_in_nutri' : 'pm_not_in_score')], sources: [SRC.claims, SRC.who] },
        });
      }
    }
    // 2) Nutri-Score
    if (['a', 'b', 'c', 'd', 'e'].includes(grade)) {
      const G = grade.toUpperCase();
      if (grade === 'd' || grade === 'e')
        minus.push({
          side: 'minus', kind: 'nutriscore', tier: 'amber', sev: grade === 'e' ? 0.5 : 1.5,
          title: t('pm_nutri_bad', { g: G }), label: `Nutri-Score ${G}`, short: t('pm_w_nutri_bad'), inScore: true, key: 'nutriscore',
          detail: { paras: [t('pm_nutri_pts', { g: G, p: { a: 60, b: 45, c: 30, d: 15, e: 0 }[grade]! }), t('pm_w_nutri_what')], sources: [SRC.nutriscore] },
        });
      else if (grade === 'a' || grade === 'b')
        plus.push({
          side: 'plus', kind: 'nutriscore', tier: 'green', sev: 1, title: t('pm_nutri_good', { g: G }), label: `Nutri-Score ${G}`, short: t('pm_w_nutri_good'), inScore: true, key: 'nutriscore',
          detail: { paras: [t('pm_nutri_pts', { g: G, p: { a: 60, b: 45 }[grade]! }), t('pm_w_nutri_what')], sources: [SRC.nutriscore] },
        });
    }
    // 3) NOVA
    const nova = r.facts.nova;
    if (nova === 4)
      minus.push({
        side: 'minus', kind: 'nova', tier: 'amber', sev: 2.5, title: t('pm_nova_4'), label: 'NOVA 4', short: t('pm_w_nova_4'), inScore: novaInScore, key: 'nova',
        detail: { paras: [t('nova_why4'), t('pm_nova_pts', { n: 4, p: 0 })], sources: [SRC.nova] },
      });
    else if (nova === 1 || nova === 2)
      plus.push({
        side: 'plus', kind: 'nova', tier: 'green', sev: 2, title: t('pm_nova_' + nova), label: `NOVA ${nova}`, short: t('pm_w_nova_' + nova), inScore: novaInScore, key: 'nova',
        detail: { paras: [t('nova_' + nova), t('pm_nova_pts', { n: nova, p: nova === 1 ? 10 : 7 })], sources: [SRC.nova] },
      });
    // 4) Green-Score (poza oceną)
    const eco = r.facts.eco?.grade?.toLowerCase();
    if (eco === 'a+' || eco === 'a' || eco === 'b')
      plus.push({ side: 'plus', kind: 'eco', tier: 'green', sev: 6, title: t('pm_eco_good', { g: eco.toUpperCase() }), label: `Green-Score ${eco.toUpperCase()}`, short: t('pm_w_eco'), inScore: false, key: 'eco', detail: { paras: [t('eco_explain'), t('pm_not_in_score')], sources: [SRC.eco] } });
    else if (eco === 'e' || eco === 'f')
      minus.push({ side: 'minus', kind: 'eco', tier: 'amber', sev: 6, title: t('pm_eco_bad', { g: eco.toUpperCase() }), label: `Green-Score ${eco.toUpperCase()}`, short: t('pm_w_eco'), inScore: false, key: 'eco', detail: { paras: [t('eco_explain'), t('pm_not_in_score')], sources: [SRC.eco] } });
    // 5) kofeina
    if (r.caffeine && !r.caffeine.exempt && r.caffeine.above === true)
      minus.push({
        side: 'minus', kind: 'caffeine', tier: 'amber', sev: 3, title: t('pm_caf', { mg: Math.round(r.caffeine.mgL!) }), label: t('pm_caf_label'), short: t('pm_w_caf'), inScore: false, key: 'caffeine',
        detail: { paras: [t('caf_above', { mg: Math.round(r.caffeine.mgL!) }), t('pm_not_in_score')], sources: [SRC.ficIII] },
      });
  }

  // 6) dodatki i oznaczone składniki (lista substancji: prawo UE + IARC)
  const flaggedNonInsect = r.flagged.filter((f) => f.kind !== 'insect');
  let sub = 0;
  for (const a of r.additives) {
    if (a.tier === 'green') continue;
    sub++;
    minus.push({
      side: 'minus', kind: 'additive', tier: a.tier, sev: a.tier === 'red' ? 0 : 2,
      title: `${a.label} ${a.name} – ${tierWord(a.tier)}`, label: `${a.label} (${tierWord(a.tier)})`, short: firstSentence(a.reason), inScore: true, key: a.code,
      detail: {
        paras: [fixText(a.reason), ...(a.limit ? [t('pm_limit', { x: a.limit })] : []), ...(a.iarcOnly ? [t('add_iarc')] : []), t('pm_amount_unknown')],
        sources: a.sources,
      },
    });
  }
  for (const f of flaggedNonInsect) {
    sub++;
    const dup = f.e && r.additives.some((a) => a.code === f.e!.toLowerCase().replace(/\s/g, ''));
    if (dup) continue;
    minus.push({
      side: 'minus', kind: 'flag', tier: f.tier, sev: f.tier === 'red' ? 0 : 2, title: `${f.title} – ${tierWord(f.tier)}`, label: `${f.title} (${tierWord(f.tier)})`,
      short: firstSentence(f.reason), inScore: true, key: f.id,
      detail: { paras: [fixText(f.reason), ...(f.iarcOnly ? [t('add_iarc')] : []), t('pm_amount_unknown')], sources: f.sources },
    });
  }
  // 7) kosmetyki: składniki zapachowe, nano, mikroplastik (poza oceną); chemia/kosmetyki: zwroty H
  if (r.mode === 'cosmetic') {
    const al = r.inci.filter((i) => i.allergen).map((i) => i.name);
    if (al.length)
      minus.push({ side: 'minus', kind: 'inci', tier: 'amber', sev: 3, title: t('pm_inci_allergen', { n: al.length }), label: t('pm_inci_allergen_label'), short: t('pm_w_inci_allergen'), inScore: false, key: 'fragrance',
        detail: { paras: [al.join(', '), t('inci_allergen'), t('pm_not_in_score')], sources: [SRC.cosm] } });
    const nano = r.inci.filter((i) => i.nano).map((i) => i.name);
    if (nano.length)
      minus.push({ side: 'minus', kind: 'inci', tier: 'amber', sev: 3.2, title: t('pm_inci_nano', { n: nano.length }), label: t('pm_inci_nano_label'), short: t('pm_w_inci_nano'), inScore: false, key: 'nano',
        detail: { paras: [nano.join(', '), t('inci_nano'), t('pm_not_in_score')], sources: [SRC.cosm] } });
    const poly = r.inci.filter((i) => i.polymer).map((i) => i.name);
    if (poly.length)
      minus.push({ side: 'minus', kind: 'inci', tier: 'amber', sev: 3.4, title: t('pm_inci_poly', { n: poly.length }), label: t('pm_inci_poly_label'), short: t('pm_w_inci_poly'), inScore: false, key: 'polymer',
        detail: { paras: [poly.join(', '), t('inci_polymer'), t('pm_not_in_score')], sources: [SRC.micro] } });
  }
  if (r.mode === 'household' || r.mode === 'cosmetic') {
    for (const h of r.hazards.h) {
      if (h.tier === 'info') continue;
      minus.push({ side: 'minus', kind: 'clp', tier: h.tier, sev: h.tier === 'red' ? 0.2 : 2.2, title: `${h.code} – ${h.text}`, label: `${h.code} (${tierWord(h.tier)})`, short: t('pm_w_clp_' + h.tier), inScore: r.mode === 'household', key: h.code,
        detail: { paras: [`${h.code}: ${h.text}`, t('clp_note'), ...(r.mode === 'household' ? [] : [t('pm_not_in_score')])], sources: [SRC.clp, SRC.clpV] } });
    }
  }
  // 8) elementy z aplikacji (owady, woda)
  for (const x of o.extra ?? []) (x.side === 'minus' ? minus : plus).push(x);

  // 9) „Plus”: brak substancji z listy ostrzegawczej
  const anyFlag = minus.some((m) => m.kind === 'additive' || m.kind === 'flag' || m.kind === 'clp');
  const known = r.mode === 'household' ? r.hazards.h.length > 0 : r.ingredientsKnown;
  if (known && !anyFlag && r.reds === 0 && r.ambers === 0)
    plus.push({
      side: 'plus', kind: 'none', tier: 'green', sev: 0, title: t(r.mode === 'cosmetic' ? 'pm_none_cosm' : r.mode === 'household' ? 'pm_none_house' : 'pm_none_food'), label: t('pm_none_label'), short: t('pm_w_none'), inScore: true, key: 'none',
      detail: { paras: [t('pm_w_none'), t('pm_none_note')], sources: [SRC.additives, SRC.cosm].filter((x) => x) as { label: string; url: string }[] },
    });

  // najgorsze na górze: czerwone, potem żółte; w obrębie koloru najpierw to, co realnie wchodzi do oceny; potem nasilenie
  const rank = (x: PmItem) => (x.tier === 'red' ? 0 : x.tier === 'amber' ? 1 : 2);
  const order = (a: PmItem, b: PmItem) => rank(a) - rank(b) || Number(!a.inScore) - Number(!b.inScore) || a.sev - b.sev;
  minus.sort(order);
  plus.sort((a, b) => Number(!a.inScore) - Number(!b.inScore) || a.sev - b.sev);

  // wiersze „dlaczego taka ocena”
  const lines: Conclusions['lines'] = [];
  const down = minus.filter((m) => m.inScore).map((m) => m.label);
  // potwierdzony składnik z owadów: pierwsze zdanie mówi wprost, że ocena to 0 z tego powodu
  const insectZero = r.score?.band === 'insect' ? minus.find((m) => m.kind === 'insect' && m.tier === 'red') : undefined;
  const out = minus.filter((m) => !m.inScore && m.kind === 'nutrient').map((m) => m.title);
  if (r.score) {
    if (insectZero) {
      const names = insectZero.names ?? insectZero.label;
      lines.push({ cls: 'down', text: t('pm_line_insect_zero', { names }) });
      const others = down.filter((d) => d !== insectZero.label);
      if (others.length) lines.push({ cls: 'down', text: t('pm_line_down_other', { list: others.slice(0, 5).join(', ') }) });
    } else if (down.length) lines.push({ cls: 'down', text: t('pm_line_down', { list: down.slice(0, 5).join(', ') }) });
    else lines.push({ cls: 'down', text: t('pm_line_down_none') });
    if (!nutriInScore && food) {
      const miss = r.nutriMissing.map((k) => t('pm_n_' + k).toLowerCase());
      lines.push({ cls: 'gap', text: t(miss.length ? 'pm_line_nonutri_miss' : r.nutriPrepared ? 'pm_line_nonutri_prep' : 'pm_line_nonutri', { list: miss.join(', ') }) });
      if (out.length) lines.push({ cls: 'out', text: t('pm_line_out', { list: out.slice(0, 4).join(', ') }) });
    }
    if (food && mid.length) lines.push({ cls: 'mid', text: t('pm_line_mid', { list: mid.join(', ') }) });
    // „Podnosi ocenę” – tylko to, co faktycznie jest częścią punktacji (brak substancji z listy, Nutri-Score A/B, NOVA 1–2, owady)
    // przy ocenie 0 wymuszonej przez składnik z owadów nie piszemy „Podnosi ocenę” (sprzeczność z „Ocena 0”); plusy zostają na liście Plusy
    const up = plus.filter((p) => p.inScore && p.kind !== 'nutrient').map((p) => p.label);
    if (up.length && !insectZero) lines.push({ cls: 'up', text: t('pm_line_up', { list: up.slice(0, 4).join(', ') }) });
    const outPlus = plus.filter((p) => !p.inScore && p.kind === 'nutrient').map((p) => p.title);
    if (food && !nutriInScore && outPlus.length) lines.push({ cls: 'out', text: t('pm_line_out_plus', { list: outPlus.slice(0, 4).join(', ') }) });
  }
  void sub;
  return { minus, plus, lines };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function itemHtml(it: PmItem, lang: Lang): string {
  const t = (k: string) => ct(lang, k);
  const src = it.detail.sources.length
    ? `<div class="cx-src">${esc(t('src'))}: ${[...new Map(it.detail.sources.map((s) => [s.label, s])).values()].map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`).join(' · ')}</div>`
    : '';
  return `<li><details class="pm-item pm-${it.tier}${it.inScore ? '' : ' pm-out'}"><summary>
    <span class="pm-dot" aria-hidden="true"></span>
    <span class="pm-txt"><b>${esc(it.title)}</b>${it.inScore ? '' : `<em class="pm-tag">${esc(t('pm_outside'))}</em>`}<span class="pm-short">${esc(it.short)}</span></span>
    <span class="pm-more" aria-hidden="true"></span></summary>
    <div class="pm-detail">${it.detail.paras.filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}${src}</div></details></li>`;
}

export function conclusionsHtml(c: Conclusions, lang: Lang): string {
  const t = (k: string) => ct(lang, k);
  if (!c.minus.length && !c.plus.length && !c.lines.length) return `<div class="pm"><p class="pm-line pm-l-gap">${esc(t('pm_nodata'))}</p></div>`;
  const mk = (ls: Conclusions['lines']) => ls.map((l) => `<p class="pm-line pm-l-${l.cls}">${esc(l.text)}</p>`).join('');
  const lines = mk(c.lines.filter((l) => l.cls === 'down' || l.cls === 'gap' || l.cls === 'up'));
  const notes = mk(c.lines.filter((l) => l.cls === 'out' || l.cls === 'mid'));
  const list = (id: string, title: string, items: PmItem[], empty: string) =>
    `<section class="pm-col pm-${id}" aria-label="${esc(title)}"><h3>${esc(title)} <span class="pm-n">${items.length}</span></h3>${items.length ? `<ul>${items.map((i) => itemHtml(i, lang)).join('')}</ul>` : `<p class="pm-empty">${esc(empty)}</p>`}</section>`;
  return `<div class="pm">${lines ? `<div class="pm-lines">${lines}</div>` : ''}${list('minus', t('pm_minus'), c.minus, t('pm_minus_empty'))}${list('plus', t('pm_plus'), c.plus, t('pm_plus_empty'))}${notes ? `<div class="pm-notes">${notes}</div>` : ''}<p class="cx-fine pm-hint">${esc(t('pm_hint'))}</p></div>`;
}

