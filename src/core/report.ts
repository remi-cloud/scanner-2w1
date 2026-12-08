/**
 * Pełny raport produktu („rozbicie na neutrony”): ocena 0–100, wartości odżywcze, dodatki, składniki, NOVA, Nutri-Score,
 * alergeny, dieta, etykiety/pochodzenie/opakowanie, Green-Score, ostrzeżenia prawne, preferencje, kosmetyki INCI, CLP.
 * Wspólny dla skanera toksyn i skanera owadów. Zwraca HTML (sekcje zwijane <details>).
 */
import { buildAdditives, declaredPercents, type AdditiveEntry, type Flag } from './additives';
import { analyseInci, ANNEX_FUNCTION, type InciEntry } from './cosmetics';
import { findHazards, type HazardEntry } from './clp';
import { factsFrom, type Facts } from './facts';
import { ct, type Lang } from './i18n';
import { buildConclusions, conclusionsHtml, type PmItem } from './conclusions';
import { nutritionFrom, type Nutrition, type NutrientRow } from './nutrition';
import { ALLERGENS, FSA, RI, SRC, WHO, fixText } from './refs';
import { foodScore, ingredientScore, zeroForInsects, type Score } from './score';
import type { Prefs } from './store';
import { safeImageUrl } from './safe-img';

export type Mode = 'food' | 'drinks' | 'cosmetic' | 'household';
export type { Flag };

export interface ReportInput {
  mode: Mode;
  product: Record<string, unknown> | null;
  /** teksty składu (z bazy w różnych językach albo z OCR) */
  texts: string[];
  /** trafienia detektora aplikacji (czerwone/bursztynowe) */
  flags: Flag[];
  /** skaner owadów: werdykt i gotowa sekcja HTML */
  insect?: { verdict: 'red' | 'amber' | 'green' | 'unknown' };
  waterOverLimit?: boolean;
  prefs: Prefs;
  lang: Lang;
}

export interface Caffeine {
  mgL?: number;
  above?: boolean;
  mentioned: boolean;
  exempt: boolean;
}

export interface Alert {
  level: 'red' | 'amber';
  text: string;
}

export interface Report {
  mode: Mode;
  score: Score | null;
  nutrition: Nutrition | null;
  additives: AdditiveEntry[];
  flagged: Flag[];
  ingredients: { text: string; pct?: string }[];
  facts: Facts;
  inci: InciEntry[];
  hazards: { h: HazardEntry[]; ghs: { code: string; name: string }[] };
  caffeine: Caffeine | null;
  alerts: Alert[];
  legal: string[];
  reds: number;
  ambers: number;
  ingredientsKnown: boolean;
  nutriscore: Record<string, unknown> | null;
  /** litera Nutri-Score z bazy (a–e) albo null, gdy baza jej nie ma */
  grade: string | null;
  /** czego brakuje w bazie do wyliczenia Nutri-Score (klucze n_*) – tylko gdy brak oceny */
  nutriMissing: string[];
  /** Nutri-Score w bazie wymaga wartości po przygotowaniu */
  nutriPrepared?: boolean;
  category?: string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function caffeineInfo(p: Record<string, unknown> | null, texts: string[]): Caffeine | null {
  const n = (p?.nutriments ?? {}) as Record<string, unknown>;
  const g100 = Number(n['caffeine_100g']);
  const mgL = Number.isFinite(g100) && g100 > 0 ? g100 * 10000 : undefined;
  const tags = strList(p?.ingredients_tags);
  const mentioned = tags.includes('en:caffeine') || texts.some((t) => /kofein|caffein|koffein|cafe[ií]n|caféine|кофеин/i.test(t));
  if (!mentioned && mgL === undefined) return null;
  const name = `${p?.product_name ?? ''} ${p?.generic_name ?? ''}`;
  const exempt = /\b(kawa|kawy|herbata|herbaty|coffee|tea|café|cafe|kaffe|kaffee|tee|thé|té|tè)\b/i.test(name);
  return { mgL, above: mgL === undefined ? undefined : mgL > 150, mentioned, exempt };
}

const NS_MAP: Record<string, string> = { energy: 'energy', sugars: 'sugars', saturated_fat: 'saturates', salt: 'salt', fiber: 'fibre', proteins: 'protein' };
/** Pola, które baza ma puste w danych Nutri-Score (OFF) – nic nie zgadujemy, tylko je wskazujemy. */
const NUT_KEY: Record<string, string[]> = { energy: ['energy-kj_100g', 'energy_100g', 'energy-kcal_100g'], sugars: ['sugars_100g'], saturated_fat: ['saturated-fat_100g'], salt: ['salt_100g', 'sodium_100g'], fiber: ['fiber_100g'], proteins: ['proteins_100g'] };
/** Pola, których naprawdę brakuje w bazie do Nutri-Score (OFF) – nic nie zgadujemy, tylko je wskazujemy.
 *  Pole liczy się jako brakujące tylko wtedy, gdy nie ma go też w wartościach odżywczych produktu
 *  (OFF czasem nie liczy Nutri-Score z innego powodu, np. wymaga wartości „po przygotowaniu”). */
function nutriMissing(ns: Record<string, unknown> | undefined, p?: Record<string, unknown> | null): string[] {
  const g = ns?.grade;
  if (typeof g === 'string' && /^[a-e]$/i.test(g)) return [];
  const d = (ns?.data ?? null) as Record<string, unknown> | null;
  if (!d) return [];
  const nut = (p?.nutriments ?? {}) as Record<string, unknown>;
  const has = (k: string) => (NUT_KEY[k] ?? []).some((x) => nut[x] !== undefined && nut[x] !== null && nut[x] !== '');
  return Object.keys(NS_MAP).filter((k) => k in d && d[k] === null && !has(k)).map((k) => NS_MAP[k]);
}
/** OFF nie policzył Nutri-Score, bo dla tej kategorii wymaga wartości po przygotowaniu (np. zupka, makaron instant). */
export function nutriNeedsPrepared(p?: Record<string, unknown> | null): boolean {
  const tags = Array.isArray(p?.misc_tags) ? (p!.misc_tags as unknown[]) : [];
  return tags.includes('en:nutriscore-missing-prepared-nutrition-data');
}

export function buildReport(inp: ReportInput): Report {
  const { product: p, lang, mode } = inp;
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const food = mode === 'food' || mode === 'drinks';
  const texts = inp.texts.filter((x) => x && x.trim());
  const additives = food
    ? buildAdditives({ tags: [...strList(p?.additives_tags), ...strList(p?.additives_original_tags)], texts, flags: inp.flags.filter((f) => f.kind !== 'insect'), declared: declaredPercents(p?.ingredients), lang, t })
    : [];
  const additiveCodes = new Set(additives.map((a) => a.code));
  const flagged = inp.flags.filter((f) => !f.e || !additiveCodes.has(f.e.toLowerCase().replace(/\s/g, '')));
  const ingredients: Report['ingredients'] = [];
  if (Array.isArray(p?.ingredients)) {
    for (const i of p!.ingredients as { text?: string; percent?: unknown }[]) {
      if (!i.text) continue;
      ingredients.push({ text: i.text.replace(/_/g, ''), pct: typeof i.percent === 'number' ? `${i.percent} %` : undefined });
    }
  }
  const facts = factsFrom(p, lang);
  const inci = mode === 'cosmetic' ? analyseInci(texts[0] ?? '') : [];
  const hazards = mode === 'household' || mode === 'cosmetic' ? findHazards(texts, lang) : { h: [], ghs: [] };
  const caffeine = food ? caffeineInfo(p, texts) : null;

  // liczenie czerwonych / bursztynowych (bez podwójnego liczenia tej samej substancji)
  const ids = new Map<string, 'red' | 'amber'>();
  for (const a of additives) if (a.tier !== 'green') ids.set(a.code, a.tier);
  for (const f of flagged) if (f.kind !== 'insect') ids.set(f.id, f.tier);
  if (mode === 'household') for (const h of hazards.h) if (h.tier !== 'info') ids.set(h.code, h.tier);
  const reds = [...ids.values()].filter((x) => x === 'red').length;
  const ambers = [...ids.values()].filter((x) => x === 'amber').length;
  const ingredientsKnown = texts.length > 0 || strList(p?.additives_tags).length > 0 || ingredients.length > 0;

  let score: Score | null;
  if (food) {
    const isWaterish = strList(p?.categories_tags).includes('en:waters');
    score = foodScore({
      nutriGrade: typeof p?.nutriscore_grade === 'string' ? p.nutriscore_grade : null,
      nova: Number(p?.nova_group) || null,
      reds,
      ambers,
      ingredientsKnown: ingredientsKnown || isWaterish,
      insect: inp.insect?.verdict,
      waterOverLimit: inp.waterOverLimit,
    });
  } else {
    // chemia domowa: bez zwrotów H z etykiety nie oceniamy (skład bez stężeń nie mówi o zagrożeniu)
    score = mode === 'household' ? (hazards.h.length > 0 ? ingredientScore(reds, ambers, true) : null) : ingredientScore(reds, ambers, ingredientsKnown);
  }

  // potwierdzony składnik z owadów → ocena 0 we wszystkich kategoriach (żywność liczy to już w foodScore; tu kosmetyki, chemia i brak oceny)
  if (inp.insect?.verdict === 'red' && score?.band !== 'insect') score = zeroForInsects(score);

  // ostrzeżenia prawne (dla wszystkich)
  const legal: string[] = [];
  if (caffeine) {
    if (caffeine.above === true) legal.push(t('caf_above', { mg: Math.round(caffeine.mgL!) }));
    else if (caffeine.above === false) legal.push(t('caf_below', { mg: Math.round(caffeine.mgL!) }));
    else legal.push(t('caf_mention'));
    if (caffeine.exempt) legal.push(t('caf_exempt'));
  }
  for (const a of additives) for (const w of a.warnings) legal.push(`${a.label} ${a.name}: ${w}`);

  // preferencje użytkownika
  const alerts: Alert[] = [];
  const pr = inp.prefs;
  if (food && p) {
    if (pr.allergens.length) {
      const has = facts.allergens.filter((a) => pr.allergens.includes(a.tag));
      const tr = facts.traces.filter((a) => pr.allergens.includes(a.tag) && !has.some((h) => h.tag === a.tag));
      if (has.length) alerts.push({ level: 'red', text: t('pref_allergen_contains', { a: has.map((a) => a.name).join(', ') }) });
      if (tr.length) alerts.push({ level: 'amber', text: t('pref_allergen_traces', { a: tr.map((a) => a.name).join(', ') }) });
      if (!facts.allergensKnown) alerts.push({ level: 'amber', text: t('pref_allergen_unknown') });
    }
    if (pr.vegan && facts.vegan === 'no') alerts.push({ level: 'red', text: t('pref_vegan_no') });
    else if (pr.vegan && (facts.vegan === 'maybe' || facts.vegan === 'unknown')) alerts.push({ level: 'amber', text: t('pref_vegan_maybe') });
    if (pr.vegetarian && facts.vegetarian === 'no') alerts.push({ level: 'red', text: t('pref_veg_no') });
    else if (pr.vegetarian && (facts.vegetarian === 'maybe' || facts.vegetarian === 'unknown')) alerts.push({ level: 'amber', text: t('pref_veg_maybe') });
    if (pr.noPalm && facts.palm === 'contains') alerts.push({ level: 'red', text: t('pref_palm') });
    else if (pr.noPalm && facts.palm === 'maybe') alerts.push({ level: 'amber', text: t('pref_palm_maybe') });
    if (pr.noUltra && facts.nova === 4) alerts.push({ level: 'red', text: t('pref_ultra') });
  }
  if (food && caffeine && !caffeine.exempt) {
    if (pr.pregnancy) {
      if (caffeine.above) alerts.push({ level: 'red', text: t('pref_preg_caf') });
      else if (caffeine.above === undefined) alerts.push({ level: 'amber', text: t('pref_preg_caf_m') });
    }
    if (pr.children && caffeine.above) alerts.push({ level: 'red', text: t('pref_child_caf') });
  }
  if (pr.children) {
    const azo = additives.filter((a) => a.warnings.some((w) => w === t('warn_azo')));
    if (azo.length) alerts.push({ level: 'amber', text: t('pref_child_azo', { e: azo.map((a) => a.label).join(', ') }) });
    const c3 = inci.filter((i) => i.child3);
    if (c3.length) alerts.push({ level: 'amber', text: t('pref_child_cosm', { n: c3.map((i) => i.name).join(', ') }) });
  }

  const ns = (p?.nutriscore as Record<string, unknown> | undefined)?.['2023'] as Record<string, unknown> | undefined;
  const category = typeof p?.compared_to_category === 'string' ? p.compared_to_category : undefined;
  return {
    mode,
    score,
    nutrition: food ? nutritionFrom(p as never, mode === 'drinks') : null,
    additives,
    flagged,
    ingredients,
    facts,
    inci,
    hazards,
    caffeine,
    alerts,
    legal,
    reds,
    ambers,
    ingredientsKnown,
    nutriscore: ns ?? null,
    grade: typeof p?.nutriscore_grade === 'string' && /^[a-e]$/i.test(p.nutriscore_grade) ? p.nutriscore_grade.toLowerCase() : null,
    nutriMissing: nutriMissing(ns, p as Record<string, unknown> | null),
    nutriPrepared: nutriNeedsPrepared(p as Record<string, unknown> | null),
    category,
  };
}

/* ---------------- render ---------------- */

const fmt = (n: number, lang: Lang) => {
  const d = n >= 100 ? 0 : n >= 10 ? 1 : n >= 1 ? 1 : 2;
  return n.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

function srcLinks(list: { label: string; url: string }[], t: (k: string) => string): string {
  if (!list.length) return '';
  const seen = new Set<string>();
  return `<div class="cx-src">${esc(t('src'))}: ${list
    .filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true)))
    .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`)
    .join(' · ')}</div>`;
}

function section(id: string, title: string, body: string, open = false, badge = ''): string {
  return `<details class="cx-sec" id="cx-${id}"${open ? ' open' : ''}><summary><span>${esc(title)}</span>${badge}</summary><div class="cx-body">${body}</div></details>`;
}

function chip(cls: string, text: string): string {
  return `<span class="cx-chip ${cls}">${esc(text)}</span>`;
}

export function scoreHtml(r: Report, lang: Lang, between = ''): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const s = r.score;
  if (!s)
    return `<section class="cx-score none" aria-live="polite"><div class="cx-ring"><span>–</span></div><div class="cx-sc-text"><h2>${esc(t('score_none'))}</h2>${r.mode === 'household' ? `<p>${esc(t('score_none_household'))}</p>` : ''}</div></section>`;
  const comp = s.components
    .map((c) => {
      let label = '';
      if (c.key === 'nutri') label = c.points === null ? t('comp_nutri_none') : t('comp_nutri', { g: c.detail });
      else if (c.key === 'additives') label = t('comp_additives');
      else if (c.key === 'nova') label = c.points === null ? t('comp_nova_none') : t('comp_nova', { g: c.detail });
      else label = t('comp_ingredients');
      const pts = c.points === null ? '–' : t('pts', { p: c.points, m: c.max });
      const pct = c.points === null ? 0 : Math.round((c.points / c.max) * 100);
      return `<li><div class="cx-comp-h"><span>${esc(label)}</span><b>${esc(pts)}</b></div><div class="cx-bar"><i data-w="${Number(pct)}"></i></div></li>`;
    })
    .join('');
  const caps = s.caps.map((c) => `<p class="cx-cap">${esc(t('cap_' + c))}</p>`).join('');
  return `<section class="cx-score b-${s.band}" aria-live="polite">
    <div class="cx-ring" role="img" aria-label="${s.value}/100" data-p="${Number(s.value)}"><span>${s.value}</span><small>/100</small></div>
    <div class="cx-sc-text"><h2>${esc(t('band_' + s.band))}</h2><p>${esc(t('verdict_' + s.band))}</p>${s.partial && s.band !== 'insect' ? `<p class="cx-fine">${esc(t('score_partial'))}</p>` : ''}</div>
  </section>${between}
  <ul class="cx-comps">${comp}</ul>${caps}<p class="cx-fine">${esc(t('verdict_note'))}</p>`;
}

function nutrientWhy(row: NutrientRow, n: Nutrition, t: (k: string, v?: Record<string, string | number>) => string, lang: Lang): string {
  const u = n.drink ? t('per_unit_ml') : t('per_unit_g');
  const th = (n.drink ? FSA.drink : FSA.food) as Record<string, readonly [number, number]>;
  switch (row.key) {
    case 'energy':
      return t('why_energy', { p: fmt(row.riPct ?? 0, lang), u });
    case 'carbohydrate':
      return t('why_carbohydrate', { p: fmt(row.riPct ?? 0, lang) });
    case 'fibre':
      return t('why_fibre_' + (row.claim ?? 'none'));
    case 'protein':
      return row.claim ? t('why_protein_' + row.claim) : '';
    default: {
      const [lo, hi] = th[row.key];
      return t(`why_${row.key}_${row.band}`, { lo: fmt(lo, lang), hi: fmt(hi, lang), g: fmt(row.value, lang), w: fmt((row.value / WHO.freeSugarsG) * 100, lang) });
    }
  }
}

export function nutritionHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const n = r.nutrition;
  if (!n) return `<p>${esc(t('n_missing', { list: t('lab_unknown') }))}</p>`;
  const rows = n.rows
    .map((row) => {
      const name = t('n_' + row.key);
      const val = row.key === 'energy' ? `${fmt(row.value, lang)} kJ / ${fmt(row.kcal ?? row.value / 4.184, lang)} kcal` : `${fmt(row.value, lang)} g`;
      const ri = row.riPct !== undefined ? `<span class="cx-ri">${esc(t('ri_pct', { p: fmt(row.riPct, lang) }))}</span>` : '';
      const band = row.band ? chip(`n-${row.band}`, t('band_' + row.band)) : row.claim ? chip(`c-${row.claim}`, t('claim_' + row.claim)) : '';
      const serv =
        row.perServing !== undefined && n.serving
          ? `<div class="cx-serv">${esc(t('perServing', { s: n.serving.size }))}: ${esc(row.key === 'energy' ? `${fmt(row.perServing, lang)} kJ` : `${fmt(row.perServing, lang)} g`)}${row.servingRiPct !== undefined ? ` · ${esc(t('ri_pct', { p: fmt(row.servingRiPct, lang) }))}` : ''}${row.servingHigh ? ` · <b>${esc(t('serving_high', { p: n.drink ? FSA.portionHighPct.drink : FSA.portionHighPct.food }))}</b>` : ''}</div>`
          : '';
      const bar = row.riPct !== undefined ? `<div class="cx-bar ${row.band ? 'n-' + row.band : ''}"><i data-w="${Math.min(100, Number(row.riPct))}"></i></div>` : '';
      return `<li class="cx-nrow ${row.key === 'saturates' || row.key === 'sugars' ? 'sub' : ''}">
        <div class="cx-nh"><span>${esc(name)}</span><b>${esc(val)}</b></div>
        <div class="cx-nm">${band}${ri}${row.estimated ? `<span class="cx-fine">${esc(t('n_estimated_salt'))}</span>` : ''}</div>${bar}
        <p class="cx-why">${esc(nutrientWhy(row, n, t, lang))}</p>${serv}</li>`;
    })
    .join('');
  const missing = n.missing.length ? `<p class="cx-fine warn">${esc(t('n_missing', { list: n.missing.map((k) => t('n_' + k)).join(', ') }))}</p>` : '';
  return `<p class="cx-fine">${esc(n.per === '100ml' ? t('per100ml') : t('per100g'))} · ${esc(t('ri_note'))}</p>
    <ul class="cx-nlist">${rows}</ul>${missing}
    <p class="cx-fine">${esc(t('fsa_note', { what: n.drink ? t('fsa_drink') : t('fsa_food'), u: n.drink ? 'ml' : 'g' }))}</p>
    ${srcLinks([SRC.ficXIII, SRC.fsa, SRC.claims, SRC.who], t)}`;
}

function additiveHtml(a: AdditiveEntry, t: (k: string, v?: Record<string, string | number>) => string): string {
  const fn = a.functions.length ? a.functions.join(', ') : t('add_fn_unknown');
  const eu = a.euStatus === 'authorised' ? t('add_eu_authorised', { g: t('grp_' + (a.euGroup ?? 'other')) }) : a.euStatus === 'not-listed' ? t('add_eu_notlisted') : t('add_eu_unknown');
  const grp = (g: string[]) => g.map((x) => t('grp_' + x)).join(', ');
  const efsa = a.efsa?.u
    ? `<div class="cx-kv"><b>${esc(t('add_efsa'))}:</b> <a href="${esc(a.efsa.u)}" target="_blank" rel="noopener noreferrer">${esc(a.efsa.t ?? 'EFSA')}</a>${a.efsa.d ? ` (${esc(a.efsa.d)})` : ''}${a.efsa.adi ? ` · ${esc(t('add_efsa_adi', { v: a.efsa.adi }))}` : ''}${a.efsa.mean ? ` · ${esc(t('add_efsa_mean', { g: grp(a.efsa.mean) }))}` : ''}${a.efsa.p95 ? ` · ${esc(t('add_efsa_p95', { g: grp(a.efsa.p95) }))}` : ''}<div class="cx-fine">${esc(t('add_efsa_src'))}</div></div>`
    : '';
  return `<li class="cx-item t-${a.tier}">
    <div class="cx-ih"><span class="cx-code">${esc(a.label)}</span><span class="cx-iname">${esc(a.name)}</span>${chip('t-' + a.tier, t('tier_' + a.tier))}</div>
    <div class="cx-kv"><b>${esc(t('add_function'))}:</b> ${esc(fn)}</div>
    <p class="cx-why">${esc(a.reason)}${a.iarcOnly ? ` <i>(${esc(t('add_iarc'))})</i>` : ''}</p>
    <div class="cx-kv"><b>${esc(t('add_eu'))}:</b> ${esc(eu)}</div>
    ${a.limit ? `<div class="cx-kv"><b>${esc(t('add_limit'))}:</b> ${esc(a.limit)}</div>` : ''}
    <div class="cx-kv"><b>${esc(t('add_amount'))}:</b> ${esc(a.amount ?? t('add_amount_none'))}</div>
    ${a.warnings.map((w) => `<div class="cx-warn">${esc(w)}</div>`).join('')}
    ${efsa}
    <div class="cx-fine">${esc(t('add_origin'))}: ${esc(a.origin.map((o) => t('orig_' + o)).join(', '))}</div>
    ${srcLinks(a.sources, t)}
  </li>`;
}

export function additivesHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  if (!r.additives.length) return `<p>${esc(t('add_none'))}</p>`;
  const order = { red: 0, amber: 1, green: 2 } as const;
  const list = [...r.additives].sort((a, b) => order[a.tier] - order[b.tier]);
  const c = (x: string) => r.additives.filter((a) => a.tier === x).length;
  return `<p class="cx-fine">${esc(t('add_count', { n: r.additives.length, r: c('red'), a: c('amber'), g: c('green') }))}</p><ul class="cx-items">${list.map((a) => additiveHtml(a, t)).join('')}</ul>`;
}

export function flaggedHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const list = r.flagged.filter((f) => f.kind !== 'insect');
  if (!list.length) return '';
  return `<ul class="cx-items">${list
    .map(
      (f) => `<li class="cx-item t-${f.tier}"><div class="cx-ih"><span class="cx-iname">${esc(f.title)}</span>${chip('t-' + f.tier, t('tier_' + f.tier))}</div>
      ${f.matched ? `<div class="cx-kv"><code>${esc(f.matched)}</code></div>` : ''}
      <p class="cx-why">${esc(fixText(f.reason))}${f.iarcOnly ? ` <i>(${esc(t('add_iarc'))})</i>` : ''}</p>
      <div class="cx-kv"><b>${esc(t('add_amount'))}:</b> ${esc(t('add_amount_none'))}</div>${srcLinks(f.sources, t)}</li>`,
    )
    .join('')}</ul>`;
}

export function ingredientsHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  if (!r.ingredients.length) return `<p>${esc(t('ingr_none'))}</p>`;
  return `<ol class="cx-ingr">${r.ingredients
    .map((i) => `<li><span>${esc(i.text)}</span><span class="cx-pct ${i.pct ? '' : 'none'}">${esc(i.pct ? t('ingr_declared', { p: i.pct }) : t('ingr_nopct'))}</span></li>`)
    .join('')}</ol><p class="cx-fine">${esc(t('ingr_note'))}</p>`;
}

export function nutriscoreHtml(r: Report, lang: Lang, grade?: unknown): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const g = typeof grade === 'string' && /^[a-e]$/.test(grade) ? grade.toUpperCase() : null;
  if (!g) return `<p>${esc(t('ns_none'))}</p>${srcLinks([SRC.nutriscore], t)}`;
  const letters = ['A', 'B', 'C', 'D', 'E'].map((L) => `<span class="ns-${L.toLowerCase()} ${L === g ? 'on' : ''}">${L}</span>`).join('');
  const d = (r.nutriscore?.data ?? {}) as Record<string, unknown>;
  const comps = (d.components ?? {}) as { negative?: { id: string; points: number; points_max: number; value: number; unit: string }[]; positive?: { id: string; points: number; points_max: number; value: number; unit: string }[] };
  const row = (c: { id: string; points: number; points_max: number; value: number; unit: string }) =>
    `<li><span>${esc(t('ns_c_' + c.id))}${c.value !== null && c.value !== undefined ? ` (${esc(fmt(Number(c.value), lang))} ${esc(c.unit ?? '')})` : ''}</span><b>${c.points}/${c.points_max}</b></li>`;
  const neg = comps.negative?.length ? `<p><b>${esc(t('ns_neg', { p: String(d.negative_points ?? ''), m: String(d.negative_points_max ?? '') }))}</b></p><ul class="cx-pts">${comps.negative.map(row).join('')}</ul>` : '';
  const pos = comps.positive?.length ? `<p><b>${esc(t('ns_pos', { p: String(d.positive_points ?? ''), m: String(d.positive_points_max ?? '') }))}</b></p><ul class="cx-pts">${comps.positive.map(row).join('')}</ul>` : '';
  const prot = d.count_proteins === 0 && /negative_points/.test(String(d.count_proteins_reason ?? '')) ? `<p class="cx-fine">${esc(t('ns_protein_off'))}</p>` : '';
  const score = r.nutriscore?.score !== undefined ? `<p>${esc(t('ns_score', { s: String(r.nutriscore.score), g }))}</p>` : '';
  return `<div class="cx-ns" aria-label="${esc(t('ns_grade', { g }))}">${letters}</div><p class="cx-fine">${esc(t('ns_explain'))}</p>${neg}${pos}${prot}${score}${srcLinks([SRC.nutriscore], t)}`;
}

export function novaHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const f = r.facts;
  if (!f.nova) return `<p>${esc(t('nova_none'))}</p>`;
  const groups = [1, 2, 3, 4].map((g) => `<span class="nova-${g} ${g === f.nova ? 'on' : ''}">${g}</span>`).join('');
  const byGroup = new Map<string, string[]>();
  for (const m of f.novaMarkers) {
    if (!byGroup.has(m.group)) byGroup.set(m.group, []);
    byGroup.get(m.group)!.push(m.tag.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '));
  }
  const markers = [...byGroup.entries()].map(([g, l]) => `<li>${esc(t('nova_markers', { g, list: [...new Set(l)].join(', ') }))}</li>`).join('');
  return `<div class="cx-nova">${groups}</div><p><b>${esc(t('nova_' + f.nova))}</b></p><p class="cx-why">${esc(f.nova === 4 ? t('nova_why4') : t('nova_why'))}</p>${markers ? `<ul class="cx-fine">${markers}</ul>` : ''}${srcLinks([SRC.nova], t)}`;
}

export function allergensHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const f = r.facts;
  const pills = (l: Facts['allergens']) => l.map((a) => chip(a.eu14 ? 'al eu' : 'al', a.name)).join(' ');
  let body = '';
  if (f.allergens.length) body += `<p><b>${esc(t('al_contains'))}:</b> ${pills(f.allergens)}</p>`;
  if (f.traces.length) body += `<p><b>${esc(t('al_traces'))}:</b> ${pills(f.traces)}</p>`;
  if (!body) body = `<p>${esc(f.allergensKnown ? t('al_none') : t('al_unknown'))}</p>`;
  const all = ALLERGENS.map((a) => {
    const has = f.allergens.some((x) => x.tag === a.tag);
    const tr = f.traces.some((x) => x.tag === a.tag);
    return `<li class="${has ? 'has' : tr ? 'tr' : ''}">${esc(a[lang])}${has ? ' ●' : tr ? ' ◐' : ''}</li>`;
  }).join('');
  return `${body}<ul class="cx-al14">${all}</ul><p class="cx-fine">${esc(t('al_eu'))}</p>${srcLinks([SRC.ficII, SRC.off], t)}`;
}

export function dietHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const f = r.facts;
  if (!f.palm && !f.vegan && !f.vegetarian) return `<p>${esc(t('lab_unknown'))}</p>`;
  const line = (cls: string, key: string) => `<li class="${cls}">${esc(t(key))}</li>`;
  const pc = { free: 'ok', contains: 'bad', maybe: 'mid', unknown: 'unk' } as const;
  const yc = { yes: 'ok', no: 'bad', maybe: 'mid', unknown: 'unk' } as const;
  return `<ul class="cx-diet">${f.palm ? line(pc[f.palm], 'palm_' + f.palm) : ''}${f.vegan ? line(yc[f.vegan], 'vegan_' + f.vegan) : ''}${f.vegetarian ? line(yc[f.vegetarian], 'veg_' + f.vegetarian) : ''}</ul><p class="cx-fine">${esc(t('diet_note'))}</p>`;
}

export function labelsHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const f = r.facts;
  const kv = (k: string, v: string) => `<div class="cx-kv"><b>${esc(t(k))}:</b> ${v}</div>`;
  return [
    kv('lab_labels', f.labels.length ? f.labels.map((l) => chip('lab', l)).join(' ') : esc(t('lab_none'))),
    kv('lab_origins', esc(f.origins.length ? f.origins.join(', ') : t('lab_unknown'))),
    f.manufacturing ? kv('lab_manuf', esc(f.manufacturing)) : '',
    kv('lab_pack', esc(f.packaging.length ? f.packaging.map((x) => x.text + (x.recycling ? ` (${x.recycling})` : '')).join('; ') : t('lab_unknown'))),
    f.recycling.length ? kv('lab_recycling', esc(f.recycling.join(', '))) : '',
    f.quantity ? kv('lab_quantity', esc(f.quantity)) : '',
  ].join('');
}

export function ecoHtml(r: Report, lang: Lang): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const e = r.facts.eco;
  if (!e) return `<p>${esc(t('eco_none'))}</p>${srcLinks([SRC.eco], t)}`;
  const letters = ['a+', 'a', 'b', 'c', 'd', 'e', 'f'].map((L) => `<span class="eco-${L.replace('+', 'p')} ${L === e.grade ? 'on' : ''}">${L.toUpperCase()}</span>`).join('');
  return `<div class="cx-ns eco">${letters}</div>${e.score ? `<p>${e.score}/100</p>` : ''}<p class="cx-fine">${esc(t('eco_explain'))}</p>${srcLinks([SRC.eco], t)}`;
}

export function legalHtml(r: Report, lang: Lang): string {
  if (!r.legal.length) return '';
  const t = (k: string) => ct(lang, k);
  return `<ul class="cx-legal">${r.legal.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${srcLinks([SRC.ficIII, SRC.azo], t)}`;
}

export function alertsHtml(r: Report, lang: Lang): string {
  const t = (k: string) => ct(lang, k);
  if (!r.alerts.length) return `<p class="cx-fine">${esc(t('pref_ok'))}</p>`;
  return `<ul class="cx-alerts">${r.alerts.map((a) => `<li class="al-${a.level}">${esc(a.text)}</li>`).join('')}</ul>`;
}

export function inciHtml(r: Report, lang: Lang, flagsByName: (name: string) => Flag | undefined): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  if (!r.inci.length) return `<p>${esc(t('inci_none'))}</p>`;
  let reds = 0, ambers = 0, limited = 0, fr = 0;
  const items = r.inci
    .map((i) => {
      const f = flagsByName(i.name);
      const tier = f ? f.tier : 'green';
      if (tier === 'red') reds++;
      else if (tier === 'amber') ambers++;
      if (i.annex.length) limited++;
      if (i.allergen) fr++;
      const fn = [...new Set(i.annex.map((a) => ANNEX_FUNCTION[a.a][lang]))];
      if (i.allergen) fn.unshift(lang === 'pl' ? 'składnik zapachowy' : 'fragrance ingredient');
      const annex = i.annex
        .map(
          (a) => `<div class="cx-annex"><b>${esc(t('inci_annex'))} ${esc(a.a)}/${esc(a.ref)}</b> – ${esc(a.chem)}
          ${a.type ? `<div class="cx-kv"><b>${esc(t('inci_type'))}:</b> ${esc(a.type)}</div>` : ''}
          ${a.max ? `<div class="cx-kv"><b>${esc(t('inci_max'))}:</b> ${esc(a.max)}</div>` : ''}
          ${a.other ? `<div class="cx-kv"><b>${esc(t('inci_cond'))}:</b> ${esc(a.other)}</div>` : ''}
          ${a.warn ? `<div class="cx-kv"><b>${esc(t('inci_warn'))}:</b> ${esc(a.warn)}</div>` : ''}</div>`,
        )
        .join('');
      const why = f ? fixText(f.reason) : i.annex.length ? t('inci_limited') : t('inci_green');
      return `<li class="cx-item t-${tier}"><div class="cx-ih"><span class="cx-iname">${esc(i.name)}</span>${chip('t-' + tier, t('tier_' + tier))}</div>
        <div class="cx-kv"><b>${esc(t('inci_func'))}:</b> ${esc(fn.length ? fn.join(', ') : t('inci_func_unknown'))}</div>
        <p class="cx-why">${esc(why)}</p>
        ${i.allergen ? `<div class="cx-warn">${esc(t('inci_allergen'))}</div>` : ''}
        ${i.nano ? `<div class="cx-warn">${esc(t('inci_nano'))}</div>` : ''}
        ${i.polymer ? `<div class="cx-warn">${esc(t('inci_polymer'))}</div>` : ''}
        ${i.child3 ? `<div class="cx-warn">${esc(t('inci_child3'))}</div>` : ''}
        ${annex}
        ${i.annex.some((a) => a.max) || f ? `<div class="cx-kv"><b>${esc(t('add_amount'))}:</b> ${esc(t('inci_conc_none'))}</div>` : ''}
        ${srcLinks(f ? f.sources : i.annex.length ? [SRC.cosm] : [], t)}
        ${i.polymer ? srcLinks([SRC.micro], t) : ''}</li>`;
    })
    .join('');
  return `<p class="cx-fine">${esc(t('inci_count', { n: r.inci.length, r: reds, a: ambers, l: limited, f: fr }))}</p><ul class="cx-items">${items}</ul><p class="cx-fine">${esc(t('ed_note'))}</p>${srcLinks([SRC.cosm], t)}`;
}

export function clpHtml(r: Report, lang: Lang): string {
  const t = (k: string) => ct(lang, k);
  const { h, ghs } = r.hazards;
  if (!h.length && !ghs.length) return `<p>${esc(t('clp_none'))}</p>${srcLinks([SRC.clp], t)}`;
  const items = h.map((x) => `<li class="cx-item t-${x.tier === 'info' ? 'green' : x.tier}"><div class="cx-ih"><span class="cx-code">${esc(x.code)}</span><span class="cx-iname">${esc(x.text)}</span></div></li>`).join('');
  const pict = ghs.length ? `<p><b>${esc(t('clp_ghs'))}:</b> ${ghs.map((g) => chip('ghs', `${g.code} – ${g.name}`)).join(' ')}</p>` : '';
  return `${pict}<ul class="cx-items">${items}</ul><p class="cx-fine">${esc(t('clp_note'))}</p>${srcLinks([SRC.clp, SRC.clpV], t)}`;
}

export interface RenderExtras {
  /** sekcja specyficzna dla aplikacji (np. werdykt owadów, woda) – wstawiana po ocenie */
  afterScore?: string;
  /** dodatkowe sekcje na końcu */
  tail?: string;
  flagsByName?: (name: string) => Flag | undefined;
  nutriGrade?: unknown;
  showAlternatives?: boolean;
  prefsActive?: boolean;
  /** punkty „Minusy/Plusy” dodane przez aplikację (owady, woda) */
  pmExtra?: PmItem[];
}

export function renderReport(r: Report, lang: Lang, x: RenderExtras = {}): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  const food = r.mode === 'food' || r.mode === 'drinks';
  const count = (arr: { tier: string }[]) => {
    const rr = arr.filter((a) => a.tier === 'red').length;
    const aa = arr.filter((a) => a.tier === 'amber').length;
    return `<span class="cx-badges">${rr ? `<i class="bd red">${rr}</i>` : ''}${aa ? `<i class="bd amber">${aa}</i>` : ''}</span>`;
  };
  const nutrientWhyFn = (row: NutrientRow) => (r.nutrition ? nutrientWhy(row, r.nutrition, t, lang) : '');
  const pm = conclusionsHtml(buildConclusions(r, lang, { nutrientWhy: nutrientWhyFn, extra: x.pmExtra }), lang);
  const parts: string[] = [scoreHtml(r, lang, r.score ? pm : '')];
  if (!r.score) parts.push(pm);
  if (x.prefsActive) parts.push(section('alerts', t('sec_alerts'), alertsHtml(r, lang) + `<button type="button" class="link cx-prefs-btn" data-act="prefs">${esc(t('pref_edit'))}</button>`, r.alerts.length > 0, r.alerts.length ? `<span class="cx-badges"><i class="bd ${r.alerts.some((a) => a.level === 'red') ? 'red' : 'amber'}">${r.alerts.length}</i></span>` : ''));
  if (x.afterScore) parts.push(x.afterScore);
  if (food) {
    parts.push(section('nutrition', t('sec_nutrition'), nutritionHtml(r, lang), true));
    parts.push(section('additives', `${t('sec_additives')} (${r.additives.length})`, additivesHtml(r, lang), r.additives.some((a) => a.tier !== 'green'), count(r.additives)));
    const fl = flaggedHtml(r, lang);
    if (fl) parts.push(section('flagged', t('sec_flagged'), fl, true, count(r.flagged)));
    if (r.legal.length) parts.push(section('legal', t('sec_legal'), legalHtml(r, lang), true));
    parts.push(section('ingredients', `${t('sec_ingredients')}${r.ingredients.length ? ` (${r.ingredients.length})` : ''}`, ingredientsHtml(r, lang)));
    parts.push(section('nutriscore', t('sec_nutriscore'), nutriscoreHtml(r, lang, x.nutriGrade)));
    parts.push(section('nova', t('sec_nova'), novaHtml(r, lang)));
    parts.push(section('allergens', t('sec_allergens'), allergensHtml(r, lang), r.facts.allergens.length > 0));
    parts.push(section('diet', t('sec_diet'), dietHtml(r, lang)));
    parts.push(section('labels', t('sec_labels'), labelsHtml(r, lang)));
    parts.push(section('eco', t('sec_eco'), ecoHtml(r, lang)));
    if (x.showAlternatives && r.category && r.score)
      parts.push(section('alternatives', t('sec_alternatives'), `<button type="button" class="btn secondary" data-act="alternatives">${esc(t('alt_btn'))}</button><div id="cx-alt-out" aria-live="polite"></div>`));
  } else if (r.mode === 'cosmetic') {
    const fl = x.flagsByName ?? (() => undefined);
    parts.push(section('inci', `${t('sec_inci')}${r.inci.length ? ` (${r.inci.length})` : ''}`, inciHtml(r, lang, fl), true));
    const fl2 = flaggedHtml({ ...r, flagged: r.flagged.filter((f) => !r.inci.some((i) => fl(i.name) === f)) }, lang);
    if (fl2) parts.push(section('flagged', t('sec_flagged'), fl2, true, count(r.flagged)));
    if (r.hazards.h.length || r.hazards.ghs.length) parts.push(section('clp', t('sec_clp'), clpHtml(r, lang), true));
    parts.push(section('labels', t('sec_labels'), labelsHtml(r, lang)));
  } else {
    parts.push(section('clp', t('sec_clp'), clpHtml(r, lang), true, count(r.hazards.h)));
    const fl = flaggedHtml(r, lang);
    if (fl) parts.push(section('flagged', t('sec_flagged'), fl, true, count(r.flagged)));
    parts.push(section('labels', t('sec_labels'), labelsHtml(r, lang)));
  }
  if (x.tail) parts.push(x.tail);
  return `<div class="cx">${parts.join('')}</div>`;
}

export function alternativesListHtml(list: import('./alternatives').Alternative[], lang: Lang, category: string, linkBase = 'https://world.openfoodfacts.org/product/'): string {
  const t = (k: string, v?: Record<string, string | number>) => ct(lang, k, v);
  if (!list.length) return `<p>${esc(t('alt_none'))}</p>`;
  return `<ul class="cx-alt">${list
    .map(
      (a) => `<li>${safeImageUrl(a.img) ? `<img src="${esc(safeImageUrl(a.img))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-rm/>` : '<span class="ph"></span>'}
      <div><div class="an">${esc(a.name)}</div>${a.brand ? `<div class="ab">${esc(a.brand)}</div>` : ''}
      <div class="am"><span class="cx-mini b-${a.score.band}">${a.score.value}</span>${a.grade ? ` Nutri-Score ${esc(a.grade.toUpperCase())}` : ''}${a.nova ? ` · NOVA ${a.nova}` : ''}</div>
      <div class="aa"><button type="button" class="link" data-code="${esc(a.code)}">${esc(t('alt_open'))}</button> · <a href="${esc(linkBase + a.code)}" target="_blank" rel="noopener noreferrer">Open Food Facts</a></div></div></li>`,
    )
    .join('')}</ul><p class="cx-fine">${esc(t('alt_note', { c: category.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ') }))}</p>`;
}

export { RI };
