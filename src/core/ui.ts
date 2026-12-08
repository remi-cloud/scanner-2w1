/** Wspólne fragmenty ekranów: historia, preferencje, „nie znaleziono”, wzór oceny na stronie „O aplikacji”. */
import { ct, type Lang } from './i18n';
import { ALLERGENS } from './refs';
import { safeImageUrl } from './safe-img';
import { clearHistory, loadHistory, loadPrefs, savePrefs, type HistoryItem, type Prefs } from './store';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function historyHtml(lang: Lang, items: HistoryItem[] = loadHistory()): string {
  const t = (k: string) => ct(lang, k);
  const fmt = new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const list = items.length
    ? `<ul class="cx-hist">${items
        .map(
          (h) => `<li><button type="button" data-code="${esc(h.code)}" data-mode="${esc(h.mode)}">
        ${safeImageUrl(h.img) ? `<img src="${esc(safeImageUrl(h.img))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-rm/>` : '<span class="ph"></span>'}
        <span class="hn"><b>${esc(h.name || h.code)}</b><small>${esc([h.brand, h.code, fmt.format(new Date(h.ts))].filter(Boolean).join(' · '))}</small></span>
        ${h.score !== null && h.score !== undefined ? `<span class="cx-mini b-${esc(h.band)}">${h.score}</span>` : '<span class="cx-mini">–</span>'}
      </button></li>`,
        )
        .join('')}</ul>`
    : `<p>${esc(t('ui_history_empty'))}</p>`;
  return `<h2 class="h">${esc(t('ui_history'))}</h2><p class="cx-fine">${esc(t('ui_history_note'))}</p>${list}
    ${items.length ? `<button type="button" class="btn secondary" id="hist-clear">${esc(t('ui_history_clear'))}</button>` : ''}`;
}

export function bindHistory(root: HTMLElement, onOpen: (code: string, mode: string) => void, onCleared: () => void) {
  root.querySelectorAll<HTMLButtonElement>('.cx-hist button').forEach((b) => (b.onclick = () => onOpen(b.dataset.code!, b.dataset.mode!)));
  const c = root.querySelector<HTMLButtonElement>('#hist-clear');
  if (c) c.onclick = () => (clearHistory(), onCleared());
}

export function prefsHtml(lang: Lang, p: Prefs = loadPrefs(), foodOnly = false): string {
  const t = (k: string) => ct(lang, k);
  const cb = (id: string, on: boolean, label: string) => `<label><input type="checkbox" data-pref="${id}" ${on ? 'checked' : ''}/> <span>${esc(label)}</span></label>`;
  return `<h2 class="h">${esc(t('ui_prefs'))}</h2><p class="cx-fine">${esc(t('ui_prefs_lead'))}</p>
  <form class="cx-prefs" id="prefs-form">
    <fieldset><legend>${esc(t('ui_prefs_allergens'))}</legend><div class="al-grid">${ALLERGENS.map(
      (a) => `<label><input type="checkbox" data-al="${esc(a.tag)}" ${p.allergens.includes(a.tag) ? 'checked' : ''}/> <span>${esc(a[lang])}</span></label>`,
    ).join('')}</div></fieldset>
    <fieldset><legend>${esc(t('ui_prefs_diet'))}</legend>
      ${cb('vegan', p.vegan, t('ui_prefs_vegan'))}${cb('vegetarian', p.vegetarian, t('ui_prefs_vegetarian'))}${cb('noPalm', p.noPalm, t('ui_prefs_palm'))}${cb('noUltra', p.noUltra, t('ui_prefs_ultra'))}
    </fieldset>
    <fieldset><legend>${esc(t('ui_prefs_modes'))}</legend>${cb('pregnancy', p.pregnancy, t('ui_prefs_pregnancy'))}${cb('children', p.children, foodOnly ? t('ui_prefs_children').replace(/, (kosmetyki|cosmetics) .*$/, '') : t('ui_prefs_children'))}</fieldset>
    <button type="submit" class="btn primary">${esc(t('ui_prefs_save'))}</button>
    <p class="cx-fine" id="prefs-msg" role="status"></p>
  </form>`;
}

export function bindPrefs(root: HTMLElement, lang: Lang, onSaved?: () => void) {
  const f = root.querySelector<HTMLFormElement>('#prefs-form');
  if (!f) return;
  f.onsubmit = (e) => {
    e.preventDefault();
    const p = loadPrefs();
    p.allergens = [...f.querySelectorAll<HTMLInputElement>('input[data-al]')].filter((i) => i.checked).map((i) => i.dataset.al!);
    for (const i of f.querySelectorAll<HTMLInputElement>('input[data-pref]')) (p as unknown as Record<string, boolean>)[i.dataset.pref!] = i.checked;
    savePrefs(p);
    const m = root.querySelector('#prefs-msg');
    if (m) m.textContent = ct(lang, 'ui_prefs_saved');
    onSaved?.();
  };
}

export function notFoundHtml(lang: Lang, code: string, format: string, tried: string[], dbs = 'Open Food Facts, Open Beauty Facts, Open Products Facts'): string {
  const t = (k: string, v?: Record<string, string>) => ct(lang, k, v);
  return `<section class="cx-score none" aria-live="polite"><div class="cx-sc-text"><h2>${esc(t('ui_nf_title'))}</h2>
    <p>${esc(t('ui_nf_text', { code, fmt: format === 'manual' ? t('ui_fmt_manual') : format || '—', tried: tried.join(', ') || code, dbs }))}</p></div></section>
    <div><div class="lbl">${esc(t('ui_code_read'))}</div><div class="cx-codebox">${esc(code)}</div></div>
    <p>${esc(t('ui_nf_cta'))}</p>`;
}

export function nonGtinHtml(lang: Lang, text: string, format: string): string {
  const t = (k: string, v?: Record<string, string>) => ct(lang, k, v);
  const isUrl = /^https?:\/\//i.test(text);
  return `<section class="cx-score none" aria-live="polite"><div class="cx-sc-text"><h2>${esc(t('ui_nongtin_title'))}</h2>
    <p>${esc(t('ui_nongtin_text', { fmt: format, text: text.length > 160 ? text.slice(0, 160) + '…' : text }))}</p></div></section>
    <div class="cx-codebox">${esc(text)}</div>
    ${isUrl ? `<a class="btn secondary" href="${esc(text)}" target="_blank" rel="noopener noreferrer nofollow">${esc(t('ui_open_link'))}</a>` : ''}`;
}

export function formulaHtml(lang: Lang, insect = false): string {
  const t = (k: string) => ct(lang, k);
  return `<h3>${esc(t('ui_formula_h'))}</h3><p>${esc(t('ui_formula_food'))}</p><p>${esc(t('ui_formula_caps'))}</p>${insect ? '' : `<p>${esc(t('ui_formula_ing'))}</p>`}
    <p>${esc(t('ui_formula_bands'))}</p><p class="fineprint">${esc(t('ui_formula_not'))}</p>
    <h3>${esc(t('ui_features_h'))}</h3><p>${esc(t('ui_features'))}</p><p>${esc(t('ui_barcodes'))}</p>
    <h3>${esc(t('ui_sources_h'))}</h3><p class="fineprint">${esc(t('ui_sources_list'))}</p>`;
}
