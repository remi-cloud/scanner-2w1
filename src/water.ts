import { ct } from './core/i18n';
import type { PmItem } from './core/conclusions';
/**
 * Woda butelkowana: porównanie wartości liczbowych z limitami prawnymi (water-limits.json → dataset.json).
 *  - naturalna woda mineralna: dyrektywa 2003/40/WE (załącznik I, składniki naturalnie obecne);
 *  - pozostała woda butelkowana (źródlana itp.): dyrektywa (UE) 2020/2184 (załącznik I część B; część C to parametry wskaźnikowe → tylko informacja).
 * Zasady oceny (decyzje projektowe, opisane w „O aplikacji”):
 *  - czerwony: wartość powyżej limitu; bursztynowy: 80–100 % limitu (włącznie z równą limitowi); zielony: poniżej 80 %;
 *  - „<x” = poniżej granicy oznaczalności (zielony, o ile x nie przekracza limitu; inaczej „nie da się ustalić”);
 *  - warunek azotany + azotyny: [NO3]/50 + [NO2]/3 ≤ 1 (dyrektywa 2020/2184);
 *  - fluorki w naturalnej wodzie mineralnej: > 1,5 mg/l bursztynowy (obowiązkowe ostrzeżenie na etykiecie), > 5 mg/l czerwony;
 *    w pozostałej wodzie > 1,5 mg/l czerwony;
 *  - ołów i chrom: bieżące limity; ostrzejsze wartości od 12.01.2036 tylko w opisie;
 *  - sód: wyłącznie informacja (200 mg/l to próg deklaracji „zawiera sód”, nie limit toksyczności).
 */
import { DATA, type WaterLimit } from './dataset';
import { fold } from './fold';

export type WaterType = 'nmw' | 'other';
export type WStatus = 'red' | 'amber' | 'green' | 'info' | 'unknown';

export interface WaterInput {
  key: string;
  value: number;
  unit: string;
  /** „<x” – poniżej granicy oznaczalności x */
  lt?: boolean;
}

export interface WaterNote {
  code: string;
  vars?: Record<string, string | number>;
}

export interface WaterRow {
  key: string;
  name: { pl: string; en: string };
  value: number;
  unit: string;
  valueMgL: number;
  lt: boolean;
  limitMgL?: number;
  limitText?: string;
  ratio?: number;
  status: WStatus;
  instrument: string;
  src: string;
  notes: WaterNote[];
}

export interface WaterFormula {
  sum: number;
  status: WStatus;
  nitrate: number;
  nitrite: number;
}

export interface WaterResult {
  verdict: 'red' | 'amber' | 'green' | 'unknown';
  type: WaterType;
  rows: WaterRow[];
  formula?: WaterFormula;
  notes: WaterNote[];
}

export const WATER = DATA.water;

export const WATER_KEYS: string[] = [
  'nitrate', 'nitrite', 'fluoride', 'sodium', 'arsenic', 'lead', 'mercury', 'cadmium', 'chromium', 'copper', 'nickel',
  'antimony', 'selenium', 'barium', 'manganese', 'cyanide', 'boron', 'bromate', 'uranium',
].filter((k) => WATER.entries[k]);

export const INSTRUMENT: Record<WaterType, string> = {
  nmw: 'Dyrektywa 2003/40/WE, zał. I',
  other: 'Dyrektywa (UE) 2020/2184, zał. I',
};
export const INSTRUMENT_EN: Record<WaterType, string> = {
  nmw: 'Directive 2003/40/EC, Annex I',
  other: 'Directive (EU) 2020/2184, Annex I',
};

/* ---------- jednostki i liczby ---------- */

const UNIT_FACTORS: Record<string, number> = {
  'mg/l': 1, 'mg/dm3': 1, 'mg/dm³': 1, 'mg/kg': 1, ppm: 1,
  'ug/l': 0.001, ppb: 0.001,
  'g/l': 1000, 'ng/l': 1e-6, 'mg/100ml': 10, 'g/100ml': 10000,
};

export function normUnit(u: string): string {
  return u.normalize('NFKC').toLowerCase().replace(/[μµ]/g, 'u').replace(/\s+/g, '').replace('³', '3');
}

/** Przelicza na mg/l (ppm i mg/kg traktowane jak mg/l – woda rozcieńczona). Nieznana jednostka → undefined. */
export function toMgL(value: number, unit: string): number | undefined {
  const f = UNIT_FACTORS[normUnit(unit).replace('dm³', 'dm3')];
  return f === undefined ? undefined : value * f;
}

/** „<0,5”, „< 0.5”, „≤0,5”, „1 200”, „0,012” → { value, lt }; błąd → null. Przecinek jest zawsze separatorem dziesiętnym. */
export function parseAmount(s: string): { value: number; lt: boolean } | null {
  const t = s.normalize('NFKC').trim();
  const m = /^(?<lt>[<≤]|&lt;)?\s*(?<num>\d+(?:[.,]\d+)?)$/.exec(t.replace(/(\d)\s(?=\d{3}\b)/g, '$1'));
  if (!m?.groups) return null;
  const value = Number(m.groups.num.replace(',', '.'));
  return Number.isFinite(value) ? { value, lt: !!m.groups.lt } : null;
}

function limitFor(type: WaterType, key: string): WaterLimit | undefined {
  return (type === 'nmw' ? WATER.nmw : WATER.dw)[key];
}

/* ---------- ocena ---------- */

function bandStatus(v: number, limit: number): { status: WStatus; ratio: number } {
  const ratio = v / limit;
  if (v > limit * (1 + 1e-12)) return { status: 'red', ratio };
  if (ratio >= 0.8 - 1e-12) return { status: 'amber', ratio };
  return { status: 'green', ratio };
}

const SEVERITY: Record<WStatus, number> = { red: 4, amber: 3, unknown: 2, green: 1, info: 0 };

export function evaluateWater(type: WaterType, inputs: WaterInput[]): WaterResult {
  const rows: WaterRow[] = [];
  const entries = WATER.entries;
  for (const inp of inputs) {
    const entry = entries[inp.key];
    if (!entry) continue;
    const mgl = toMgL(inp.value, inp.unit);
    if (mgl === undefined) continue;
    const lim = limitFor(type, inp.key);
    const notes: WaterNote[] = [];
    const base = {
      key: inp.key,
      name: entry.name,
      value: inp.value,
      unit: inp.unit,
      valueMgL: mgl,
      lt: !!inp.lt,
      instrument: type === 'nmw' ? INSTRUMENT.nmw : INSTRUMENT.other,
      src: type === 'nmw' ? WATER.sources.natural_mineral_water : WATER.sources.drinking_water,
    };
    // sód: zawsze tylko informacyjnie (200 mg/l to próg oświadczenia na etykiecie, nie limit bezpieczeństwa)
    if (inp.key === 'sodium') {
      notes.push({ code: 'sodiumInfo', vars: { v: 200 } });
      rows.push({ ...base, status: 'info', notes });
      continue;
    }
    // bez limitu w danej tabeli albo parametr wskaźnikowy → informacja
    if (!lim || lim.value === undefined) {
      notes.push({ code: type === 'nmw' ? 'noLimitNmw' : 'noLimitDw' });
      if (inp.key === 'bromate' && type === 'nmw') notes.push({ code: 'bromateOzone', vars: { v: WATER.ozone.bromate.value } });
      rows.push({ ...base, status: 'info', notes });
      continue;
    }
    const limitMgL = toMgL(lim.value, lim.unit)!;
    const limitText = `${lim.value} ${lim.unit}`;
    const indicator = type === 'other' && lim.part === 'I.C';
    if (indicator) {
      notes.push({ code: 'indicator' });
      rows.push({ ...base, limitMgL, limitText, status: 'info', notes });
      continue;
    }
    if (lim.value2036 !== undefined) notes.push({ code: `limit2036`, vars: { v: lim.value2036, unit: lim.unit, now: lim.value } });
    if (type === 'other' && inp.key === 'boron') notes.push({ code: 'boronRegional' });
    if (type === 'other' && inp.key === 'selenium') notes.push({ code: 'seRegional' });
    if (type === 'other' && (inp.key === 'nitrate' || inp.key === 'nitrite')) notes.push({ code: 'nitFormula' });

    let status: WStatus;
    let ratio: number | undefined;
    if (inp.lt) {
      // „<x”: poniżej granicy oznaczalności x
      if (mgl <= limitMgL * (1 + 1e-12)) {
        status = 'green';
        ratio = mgl / limitMgL;
        notes.push({ code: 'belowDetection' });
      } else {
        status = 'unknown';
        notes.push({ code: 'ltAboveLimit' });
      }
    } else if (type === 'nmw' && inp.key === 'fluoride') {
      ratio = mgl / limitMgL;
      if (mgl > limitMgL * (1 + 1e-12)) status = 'red';
      else if (mgl > 1.5 * (1 + 1e-12)) {
        status = 'amber';
        notes.push({ code: 'fluorideWarn' });
      } else status = 'green';
    } else {
      const b = bandStatus(mgl, limitMgL);
      status = b.status;
      ratio = b.ratio;
    }
    rows.push({ ...base, limitMgL, limitText, ratio, status, notes });
  }

  // warunek azotany/azotyny (tylko dyrektywa 2020/2184)
  let formula: WaterFormula | undefined;
  const notes: WaterNote[] = [];
  if (type === 'other') {
    const no3 = rows.find((r) => r.key === 'nitrate');
    const no2 = rows.find((r) => r.key === 'nitrite');
    if (no3 && no2) {
      const sum = no3.valueMgL / 50 + no2.valueMgL / 3;
      let status: WStatus;
      const anyLt = no3.lt || no2.lt;
      if (sum > 1 + 1e-12) status = anyLt ? 'unknown' : 'red';
      else if (sum >= 0.8 - 1e-12) status = anyLt ? 'unknown' : 'amber';
      else status = 'green';
      formula = { sum, status, nitrate: no3.valueMgL, nitrite: no2.valueMgL };
    }
  } else if (rows.some((r) => r.key === 'nitrate') && rows.some((r) => r.key === 'nitrite')) {
    notes.push({ code: 'noFormulaNmw' });
  }

  const statuses: WStatus[] = rows.map((r) => r.status);
  if (formula) statuses.push(formula.status);
  const worst = statuses.reduce<WStatus>((w, s) => (SEVERITY[s] > SEVERITY[w] ? s : w), 'info');
  const verdict: WaterResult['verdict'] = worst === 'info' ? 'unknown' : worst;
  return { verdict, type, rows, formula, notes };
}

/* ---------- odczyt wartości z tekstu etykiety ---------- */

function lightFold(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/ø/g, 'o')
    .replace(/ß/g, 'ss');
}

interface NameRe {
  key: string;
  re: RegExp;
}
let NAME_RES: NameRe[] | null = null;
function nameRes(): NameRe[] {
  if (NAME_RES) return NAME_RES;
  const out: NameRe[] = [];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const key of WATER_KEYS) {
    const e = WATER.entries[key];
    const names = [...e.names, ...e.symbols].map((n) => lightFold(n).replace(/\s*\([^)]*\)\s*$/, '').trim()).filter((n) => n.length >= 2);
    const uniq = [...new Set(names)].sort((a, b) => b.length - a.length);
    if (!uniq.length) continue;
    const alt = uniq.map((n) => esc(n).replace(/\s+/g, '\\s+')).join('|');
    out.push({
      key,
      re: new RegExp(
        `(?<![\\p{L}\\p{N}])(?:${alt})(?![\\p{L}])[^\\d<>≤=\\n]{0,30}?([<≤]|&lt;)?\\s*(\\d+(?:[.,]\\d+)?)\\s*(mg\\s*/\\s*(?:l|dm3|dm³)|[μu]g\\s*/\\s*l|g\\s*/\\s*l|ng\\s*/\\s*l|ppm|ppb)(?![\\p{L}])`,
        'iu',
      ),
    });
  }
  NAME_RES = out;
  return out;
}

/** Wyszukuje w tekście etykiety pary „nazwa … wartość jednostka” (np. „Azotany 3,1 mg/l”, „Fluorki (F-) < 0,1 mg/l”). */
export function parseWaterText(text: string): WaterInput[] {
  const t = lightFold(text).replace(/\s+/g, ' ');
  const found: WaterInput[] = [];
  for (const { key, re } of nameRes()) {
    const m = re.exec(t);
    if (!m) continue;
    const num = Number(m[2].replace(',', '.'));
    if (!Number.isFinite(num)) continue;
    found.push({ key, value: num, unit: m[3].replace(/\s+/g, '').replace('μ', 'µ').replace(/^ug/, 'µg'), lt: !!m[1] });
  }
  return found;
}

/* ---------- Open Food Facts: wartości mineralne i typ wody ---------- */

const OFF_NUTRIENT_KEYS: Record<string, string> = {
  nitrate: 'nitrate',
  fluoride: 'fluoride',
  sodium: 'sodium',
  copper: 'copper',
  manganese: 'manganese',
  selenium: 'selenium',
  chromium: 'chromium',
};

export function waterFromNutriments(nutriments: unknown): WaterInput[] {
  if (!nutriments || typeof nutriments !== 'object') return [];
  const n = nutriments as Record<string, unknown>;
  const out: WaterInput[] = [];
  for (const [off, key] of Object.entries(OFF_NUTRIENT_KEYS)) {
    const v = n[`${off}_100g`];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      // OFF: gramy na 100 g (≈ 100 ml wody) → mg/l
      const mgl = Math.round(v * 10000 * 1e4) / 1e4;
      out.push({ key, value: mgl, unit: 'mg/l' });
    }
  }
  return out;
}

const WATER_TAGS = new Set([
  'en:waters', 'en:mineral-waters', 'en:natural-mineral-waters', 'en:spring-waters', 'en:still-waters', 'en:sparkling-waters',
  'en:carbonated-waters', 'en:non-carbonated-waters', 'en:drinking-waters', 'en:bottled-waters', 'en:unflavoured-waters',
]);

export function isWaterProduct(categoriesTags: unknown): boolean {
  return Array.isArray(categoriesTags) && categoriesTags.some((t) => typeof t === 'string' && WATER_TAGS.has(t));
}

const NMW_TEXT = /natural\s+mineral\s+water|naturalna\s+woda\s+mineralna|eau\s+min[ée]rale\s+naturelle|nat[üu]rliches?\s+mineralwasser|agua\s+mineral\s+natural|acqua\s+minerale\s+naturale|natuurlijk\s+mineraalwater/iu;

/** Typ wody z kategorii bazy / nazwy; `null` = nie rozpoznano (użytkownik wybiera). */
export function guessWaterType(categoriesTags: unknown, textHint: string): WaterType | null {
  const tags = Array.isArray(categoriesTags) ? (categoriesTags as string[]) : [];
  if (tags.includes('en:natural-mineral-waters') || tags.includes('en:mineral-waters') || NMW_TEXT.test(textHint)) return 'nmw';
  if (tags.includes('en:spring-waters')) return 'other';
  return null;
}

export function waterKeyName(key: string, lang: 'pl' | 'en'): string {
  return WATER.entries[key]?.name[lang] ?? key;
}

export { fold };

/** Woda: każdy parametr względem limitu → Minusy (powyżej / blisko limitu) i jeden zbiorczy Plus (w limicie). */
export function waterPmItems(res: WaterResult, lang: 'pl' | 'en', labelConfirmed: boolean): PmItem[] {
  const out: PmItem[] = [];
  const f = (n: number) => n.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', { maximumFractionDigits: n >= 10 ? 1 : 3 });
  const instLabel = res.type === 'nmw' ? (lang === 'pl' ? 'Dyrektywa 2003/40/WE' : 'Directive 2003/40/EC') : (lang === 'pl' ? 'Dyrektywa (UE) 2020/2184' : 'Directive (EU) 2020/2184');
  const ok: { name: string; pct: number; v: string }[] = [];
  for (const r of res.rows) {
    if (r.limitMgL === undefined || r.ratio === undefined || r.lt) continue;
    const name = lang === 'pl' ? r.name.pl : r.name.en;
    const pct = Math.round(r.ratio * 100);
    const vars = { name, v: f(r.valueMgL), u: 'mg/l', lim: f(r.limitMgL), pct };
    const base = { kind: 'water' as const, key: r.key };
    const paras = [`${name}: ${f(r.valueMgL)} mg/l, limit ${f(r.limitMgL)} mg/l (${pct}%).`, r.limitText ?? ''].filter(Boolean);
    const sources = [{ label: instLabel, url: r.src }];
    if (r.status === 'red') out.push({ ...base, side: 'minus', tier: 'red', sev: -0.5 - r.ratio / 100, title: ct(lang, 'pm_water_over', vars), label: `${name} ${f(r.valueMgL)} mg/l (${ct(lang, 'tier_red')})`, short: ct(lang, 'pm_water_over_short'), inScore: labelConfirmed, detail: { paras, sources } });
    else if (r.status === 'amber') out.push({ ...base, side: 'minus', tier: 'amber', sev: 2.1 - r.ratio / 100, title: ct(lang, 'pm_water_near', vars), label: `${name} ${pct}% ${lang === 'pl' ? 'limitu' : 'of limit'}`, short: ct(lang, 'pm_water_near_short'), inScore: false, detail: { paras, sources } });
    else if (r.status === 'green') ok.push({ name, pct, v: `${name}: ${f(r.valueMgL)} mg/l – ${pct}% ${lang === 'pl' ? 'limitu' : 'of the limit'}` });
  }
  if (ok.length) {
    const closest = [...ok].sort((a, b) => b.pct - a.pct)[0];
    out.push({ side: 'plus', kind: 'water', tier: 'green', sev: 3, key: 'water-ok', inScore: false,
      title: ct(lang, 'pm_water_ok', { n: ok.length }), label: ct(lang, 'pm_water_ok', { n: ok.length }).toLowerCase(),
      short: ct(lang, 'pm_water_ok_short', { name: closest.name, pct: closest.pct }),
      detail: { paras: ok.map((o) => o.v), sources: [{ label: instLabel, url: res.rows[0].src }] } });
  }
  return out;
}

