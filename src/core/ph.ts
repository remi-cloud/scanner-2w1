/**
 * Filipiny: (1) kraj organizacji GS1, która nadała prefiks kodu (np. 480 = GS1 Philippines),
 * (2) wyszukiwarka publicznego rejestru FDA Philippines (verification.fda.gov.ph – to samo publiczne API,
 *     którego używa strona FDA; bez logowania, bez klucza, CORS „*”, limit 15 zapytań/min → zapytanie tylko
 *     raz na produkt, wynik w sessionStorage).
 * Rejestr NIE zawiera kodów kreskowych – szukamy po marce i nazwie, więc wynik to „podobne wpisy”, nie pewne dopasowanie.
 */
import { GS1_RANGES } from './gs1data';
import type { Lang } from './i18n';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const FDA_PH_API = 'https://verification.fda.gov.ph/api/search?q=';
export const FDA_PH_SITE = 'https://verification.fda.gov.ph/';

export interface Gs1Origin { iso: string; special?: 'rcn' | 'isbn' | 'issn' | 'coupon'; prefix: string }

/** Prefiks GS1 → kod kraju organizacji GS1 (ISO 3166). GTIN-12 (UPC) ma domyślne zero na początku. */
export function gs1Origin(code: string): Gs1Origin | null {
  const c = String(code ?? '').replace(/\D/g, '');
  let g13: string;
  if (c.length === 13) g13 = c;
  else if (c.length === 12) g13 = '0' + c;
  else if (c.length === 14) g13 = c.slice(1);
  else if (c.length === 8) {
    if (/^9[6]/.test(c)) return null; // GTIN-8 z puli GS1 Global Office (960–969) – inny podział
    g13 = c;
  } else return null;
  if (/^0000000/.test(g13)) return null;
  const p = Number(g13.slice(0, 3));
  if (c.length === 13 && /^99/.test(g13)) return { iso: '', special: 'coupon', prefix: g13.slice(0, 2) };
  if (p === 0) return { iso: 'US', prefix: '000' };
  const hit = GS1_RANGES.find(([lo, hi]) => p >= lo && p <= hi);
  if (!hit) return null;
  const v = hit[2];
  if (v.startsWith('@')) return { iso: '', special: v.slice(1) as Gs1Origin['special'], prefix: g13.slice(0, 3) };
  return { iso: v, prefix: g13.slice(0, 3) };
}

export function isPhilippine(code?: string, countriesTags?: unknown): boolean {
  if (code && gs1Origin(code)?.iso === 'PH') return true;
  return Array.isArray(countriesTags) && countriesTags.some((t) => String(t).toLowerCase() === 'en:philippines');
}

function regionName(iso: string, lang: Lang): string {
  const parts = iso.split('+');
  try {
    const dn = new Intl.DisplayNames([lang === 'pl' ? 'pl' : 'en'], { type: 'region' });
    return parts.map((p) => dn.of(p) ?? p).join(lang === 'pl' ? ' i ' : ' & ');
  } catch {
    return parts.join('+');
  }
}

const T: Record<Lang, Record<string, string>> = {
  pl: {
    origin: 'Kraj nadania kodu (GS1): {c} – prefiks {p}.',
    origin_note: 'To kraj organizacji GS1, która nadała numer firmie – nie musi to być kraj produkcji.',
    origin_rcn: 'Kod wewnętrzny sklepu lub wagi (prefiks {p}) – nie jest w światowych bazach produktów.',
    origin_isbn: 'To numer książki (ISBN), nie produktu spożywczego ani chemii.',
    origin_issn: 'To numer czasopisma (ISSN).',
    origin_coupon: 'To kod kuponu, nie produktu.',
    sec: 'Rejestr FDA Philippines',
    intro: 'Publiczny rejestr Food and Drug Administration (Filipiny): zarejestrowana żywność, kosmetyki, chemia domowa i ostrzeżenia FDA. Rejestr nie zawiera kodów kreskowych, więc szukamy po marce i nazwie.',
    q: 'Szukaj w rejestrze (marka, nazwa):',
    btn: 'Sprawdź rejestrację w FDA Philippines',
    loading: 'Sprawdzam rejestr FDA Philippines…',
    err: 'Nie udało się połączyć z rejestrem FDA Philippines (limit 15 zapytań na minutę albo brak sieci). Spróbuj za chwilę lub otwórz stronę FDA.',
    none: 'Brak wpisów dla „{q}”. Brak wpisu nie musi znaczyć, że produkt jest nielegalny (np. inna nazwa w rejestrze) – sprawdź pełną nazwę z etykiety.',
    found: 'Podobne wpisy w rejestrze ({n}) – porównaj nazwę i firmę z etykietą:',
    adv: 'Komunikaty FDA Philippines zawierające tę nazwę ({n}) – sprawdź, czy dotyczą tego produktu',
    adv_note: 'Komunikat dotyczy konkretnego produktu z tytułu (często podróbki, produktu bez rejestracji albo innego produktu o podobnej nazwie) – nie automatycznie całej marki ani tego produktu.',
    valid: 'ważne do {d}', canceled: 'ANULOWANE', status: 'status: {s}',
    open: 'Otwórz wyszukiwarkę FDA Philippines',
    more: '…i {n} więcej na stronie FDA.',
    cat_fdafoodproducts: 'Żywność (CPR)', cat_lto_bottledwater: 'Woda butelkowana (zakład)', cat_cosmetic_NN: 'Kosmetyki (notyfikacja)',
    cat_cpr_huhs: 'Chemia domowa (HUHS)', cat_cpr_hup: 'Środki owadobójcze / domowe pestycydy (HUP)', cat_lto_food: 'Zakład spożywczy (licencja)', cat_lto_cosmetics: 'Zakład kosmetyczny (licencja)',
    auto: 'Kod z puli GS1 Philippines – sprawdzam rejestr automatycznie.',
  },
  en: {
    origin: 'Barcode issued by GS1 in: {c} – prefix {p}.',
    origin_note: 'This is the GS1 organisation that issued the company number – not necessarily where the product was made.',
    origin_rcn: 'In-store or scale code (prefix {p}) – not in worldwide product databases.',
    origin_isbn: 'This is a book number (ISBN), not a food or household product.',
    origin_issn: 'This is a periodical number (ISSN).',
    origin_coupon: 'This is a coupon code, not a product.',
    sec: 'FDA Philippines register',
    intro: 'Public register of the Food and Drug Administration (Philippines): registered food, cosmetics, household chemicals and FDA advisories. The register has no barcodes, so we search by brand and name.',
    q: 'Search the register (brand, name):',
    btn: 'Check FDA Philippines registration',
    loading: 'Checking the FDA Philippines register…',
    err: 'Could not reach the FDA Philippines register (limit of 15 searches per minute, or no network). Try again shortly or open the FDA site.',
    none: 'No entries for “{q}”. No entry does not necessarily mean the product is illegal (the register may use another name) – try the full name from the label.',
    found: 'Similar register entries ({n}) – compare the name and company with the label:',
    adv: 'FDA Philippines advisories mentioning this name ({n}) – check whether they concern this product',
    adv_note: 'An advisory concerns the specific product in its title (often a counterfeit or unregistered product) – not automatically the whole brand.',
    valid: 'valid until {d}', canceled: 'CANCELLED', status: 'status: {s}',
    open: 'Open the FDA Philippines search',
    more: '…and {n} more on the FDA site.',
    cat_fdafoodproducts: 'Food (CPR)', cat_lto_bottledwater: 'Bottled water (establishment)', cat_cosmetic_NN: 'Cosmetics (notification)',
    cat_cpr_huhs: 'Household chemicals (HUHS)', cat_cpr_hup: 'Household/urban pesticides (HUP)', cat_lto_food: 'Food establishment (licence)', cat_lto_cosmetics: 'Cosmetic establishment (licence)',
    auto: 'GS1 Philippines barcode – checking the register automatically.',
  },
};
const tt = (lang: Lang, k: string, v: Record<string, string | number> = {}) =>
  (T[lang][k] ?? T.pl[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(v[n] ?? ''));

export function originHtml(code: string | undefined, lang: Lang): string {
  if (!code) return '';
  const o = gs1Origin(code);
  if (!o) return '';
  if (o.special) return '<p class="fineprint cx-origin">' + esc(tt(lang, 'origin_' + o.special, { p: o.prefix })) + '</p>';
  const flag = o.iso === 'PH' ? ' 🇵🇭' : '';
  return '<p class="fineprint cx-origin">' + esc(tt(lang, 'origin', { c: regionName(o.iso, lang), p: o.prefix })) + flag + ' ' + esc(tt(lang, 'origin_note')) + '</p>';
}

/** Zapytanie do rejestru: marka + pierwsze słowa nazwy (rejestr dopasowuje frazę – krótko działa lepiej). */
export function phQuery(name?: string, brand?: string): string {
  const b = String(brand ?? '').split(',')[0].trim();
  if (b) return b.slice(0, 40);
  return String(name ?? '').split(/\s+/).slice(0, 3).join(' ').slice(0, 40);
}

const MODE_KEYS: Record<string, string[]> = {
  food: ['fdafoodproducts', 'lto_bottledwater', 'lto_food'],
  drinks: ['fdafoodproducts', 'lto_bottledwater', 'lto_food'],
  water: ['fdafoodproducts', 'lto_bottledwater'],
  cosmetic: ['cosmetic_NN', 'lto_cosmetics'],
  household: ['cpr_huhs', 'cpr_hup'],
};
const ALL_KEYS = ['fdafoodproducts', 'cosmetic_NN', 'cpr_huhs', 'cpr_hup', 'lto_bottledwater', 'lto_food', 'lto_cosmetics'];

type Row = Record<string, unknown>;
const s = (r: Row, ...k: string[]) => { for (const x of k) { const v = r[x]; if (v != null && String(v).trim() && String(v) !== 'N/A') return String(v).replace(/&amp;/g, '&').trim(); } return ''; };
const fold = (x: string) => x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function fdaSearch(q: string, fetchFn: typeof fetch = fetch): Promise<Record<string, unknown>> {
  const key = 'fdaph:' + fold(q);
  try { const c = sessionStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* brak storage */ }
  const res = await fetchFn(FDA_PH_API + encodeURIComponent(q), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = (await res.json()) as Record<string, unknown>;
  try { sessionStorage.setItem(key, JSON.stringify(data)); } catch { /* pełne */ }
  return data;
}

function rowHtml(k: string, r: Row, lang: Lang): string {
  const name = s(r, 'PRODUCT_NAME', 'product_name', 'ESTABLISHMENT_NAME');
  const brand = s(r, 'BRAND_NAME');
  const variant = s(r, 'VARIANT_NAME', 'PROD_VARIANTS');
  const comp = s(r, 'COMPANY_NAME', 'distributor', 'ESTABLISHMENT_NAME', 'PROD_SOURCE_EST_NAME');
  const reg = s(r, 'ACCOUNTCODE', 'registration_number', 'FERN_NO', 'LTO_NUMBER');
  const active = s(r, 'ACTIVE_INGREDIENTS', 'active_ingredient');
  const valid = s(r, 'DATE_VALIDITY', 'NOTIFICATION_VALIDITY', 'FERN_EXPIRY_HUMAN', 'expiry_date', 'VALIDITY');
  const canceled = s(r, 'IS_CANCELED') === 'Y';
  const status = s(r, 'status', 'LOW_RISK_DECISION');
  const bits = [brand && brand !== name ? brand : '', variant && variant !== 'NOT APPLICABLE' ? variant : '', comp, reg,
    active ? (lang === 'pl' ? 'substancja czynna: ' : 'active ingredient: ') + active : '',
    valid ? tt(lang, 'valid', { d: valid }) : '', status ? tt(lang, 'status', { s: status }) : ''].filter(Boolean);
  return '<li>' + (canceled ? '<b class="bd red">' + esc(tt(lang, 'canceled')) + '</b> ' : '') + '<b>' + esc(name) + '</b><br><span class="fineprint">' + esc(bits.join(' · ')) + '</span></li>';
}

/** Wynik rejestru → HTML; wpisy posortowane wg podobieństwa do nazwy produktu. */
export function fdaResultHtml(data: Record<string, unknown>, q: string, lang: Lang, mode: string, productName = ''): string {
  const want = new Set(fold(productName + ' ' + q).split(' ').filter((w) => w.length > 2));
  const score = (r: Row) => fold(s(r, 'PRODUCT_NAME', 'product_name') + ' ' + s(r, 'BRAND_NAME')).split(' ').filter((w) => want.has(w)).length;
  const keys = [...(MODE_KEYS[mode] ?? []), ...ALL_KEYS.filter((k) => !(MODE_KEYS[mode] ?? []).includes(k))];
  let html = '';
  let total = 0;
  for (const k of keys) {
    const arr = Array.isArray(data[k]) ? (data[k] as Row[]) : [];
    if (!arr.length) continue;
    total += arr.length;
    const top = [...arr].sort((a, b) => score(b) - score(a)).slice(0, 6);
    html += '<h4>' + esc(tt(lang, 'cat_' + k)) + ' (' + arr.length + ')</h4><ul class="cx-ph-list">' + top.map((r) => rowHtml(k, r, lang)).join('') + '</ul>' + (arr.length > top.length ? '<p class="fineprint">' + esc(tt(lang, 'more', { n: arr.length - top.length })) + '</p>' : '');
  }
  const qf = fold(q).split(' ').filter((w) => w.length > 2);
  const adv = (Array.isArray(data.fdawebsite) ? (data.fdawebsite as Row[]) : []).filter((a) => { const ti = fold(s(a, 'title')); return qf.length > 0 && qf.every((w) => ti.includes(w)); });
  let advHtml = '';
  if (adv.length) {
    advHtml = '<details class="cx-ph-adv"><summary>' + esc(tt(lang, 'adv', { n: adv.length })) + '</summary><p class="fineprint">' + esc(tt(lang, 'adv_note')) + '</p><ul>' + adv.slice(0, 6).map((a) => {
      const url = s(a, 'post_link');
      const title = s(a, 'title');
      const safe = /^https:\/\/(www\.)?fda\.gov\.ph\//.test(url) ? url : '';
      return '<li><span class="fineprint">' + esc(s(a, 'date_posted')) + '</span> ' + (safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a>' : esc(title)) + '</li>';
    }).join('') + '</ul></details>';
  }
  if (!total) return '<p>' + esc(tt(lang, 'none', { q })) + '</p>' + advHtml;
  return '<p>' + esc(tt(lang, 'found', { n: total })) + '</p>' + html + advHtml;
}

export function phSectionHtml(lang: Lang, o: { query: string; auto: boolean }): string {
  const body = '<p class="fineprint">' + esc(tt(lang, 'intro')) + '</p>' + (o.auto ? '<p class="fineprint">' + esc(tt(lang, 'auto')) + '</p>' : '') +
    '<label class="lbl" for="cx-ph-q">' + esc(tt(lang, 'q')) + '</label><input id="cx-ph-q" type="search" autocomplete="off" value="' + esc(o.query) + '" />' +
    '<button type="button" class="btn secondary" data-act="fdaph">' + esc(tt(lang, 'btn')) + '</button>' +
    '<div id="cx-ph-out" aria-live="polite"></div>' +
    '<p class="fineprint"><a href="' + FDA_PH_SITE + '" target="_blank" rel="noopener noreferrer">' + esc(tt(lang, 'open')) + ' ↗</a></p>';
  return '<details class="cx-sec" id="cx-ph"' + (o.auto ? ' open' : '') + '><summary><span>🇵🇭 ' + esc(tt(lang, 'sec')) + '</span></summary><div class="cx-body">' + body + '</div></details>';
}

/** Podpina przycisk; przy auto=true od razu wykonuje jedno zapytanie. */
export function bindPh(root: ParentNode, lang: Lang, mode: string, productName: string, auto: boolean): void {
  const btn = root.querySelector<HTMLButtonElement>('[data-act="fdaph"]');
  const inp = root.querySelector<HTMLInputElement>('#cx-ph-q');
  const out = root.querySelector<HTMLElement>('#cx-ph-out');
  if (!btn || !inp || !out) return;
  const run = async () => {
    const q = inp.value.trim();
    if (!q) return;
    btn.disabled = true;
    out.innerHTML = '<p role="status">' + esc(tt(lang, 'loading')) + '</p>';
    try {
      out.innerHTML = fdaResultHtml(await fdaSearch(q), q, lang, mode, productName);
    } catch (e) {
      console.warn('fda ph', e);
      out.innerHTML = '<p>' + esc(tt(lang, 'err')) + '</p>';
    }
    btn.disabled = false;
  };
  btn.onclick = () => void run();
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); void run(); } };
  if (auto && inp.value.trim()) void run();
}
