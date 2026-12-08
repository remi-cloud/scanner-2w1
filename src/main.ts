import './style.css';
import './core/core.css';
import { analyze, detectInText, hitView, type Analysis, type Hit, type TextInput, type Verdict, caffeineMgLFromNutriments } from './detector';
import { DATA, VERIFIED } from './dataset';
import { checkBarcode, collectTagLists, collectTexts, fetchProductVariants, productTitle, SOURCES, sourceOrder, type OffProduct, type Source } from './off';
import { cameraErrorKind, decodeBarcodeFromImage, startScan, type Decoded, type ScanHandle } from './core/scanner';
import { variantsOf } from './core/gtin';
import { setWasmLocation } from './core/wasm';
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { alternativesListHtml, buildReport, renderReport, type Flag, type Report } from './core/report';
import type { PmItem } from './core/conclusions';
import { flagsFrom, groupHits, REG_1223 } from './flags';
import { findAlternatives } from './core/alternatives';
import { addHistory, loadPrefs, prefsActive, setStoreNamespace } from './core/store';
import { bindHistory, bindPrefs, formulaHtml, historyHtml, nonGtinHtml, notFoundHtml, prefsHtml } from './core/ui';
import { ct } from './core/i18n';
import { entryById } from './detector';
import {
  LANG_CHOICE_KEY, langLabel, loadImage, recognizeImage, releaseOcr, resolveChoice, rotateImage,
  type LoadedImage, type OcrResult, type ProgressKey,
} from './ocr';
import { mountCrop, type CropControl } from './crop';
import { OCR_LANGS, PRESETS } from './langs';
import { bindPh, isPhilippine, originHtml, phQuery, phSectionHtml } from './core/ph';
import { initUiLang, setUiLang, t, uiLang } from './i18n';
import { analyze as analyzeInsects, detectInText as detectInsectsInText, type Analysis as InsectAnalysis, type Hit as InsectHit } from './insect/detector';
import { groupHits as groupInsectHits, insectPmItems, ruleTextFor } from './insect/insect-pm';
import { t as ti } from './insect/i18n';
import { migrateLegacyStorage } from './migrate';
import { installDynStyles, installImageFallback, safeImageUrl } from './core/safe-img';
import { detectorCategory, MODES, modeFromSource, type Mode } from './product';
import {
  evaluateWater, waterPmItems, guessWaterType, INSTRUMENT_EN, isWaterProduct, normUnit, parseAmount, parseWaterText, toMgL, waterFromNutriments, waterKeyName, WATER, WATER_KEYS,
  type WaterInput, type WaterResult, type WaterType, type WStatus,
} from './water';

const app = document.getElementById('app')!;
installImageFallback();
installDynStyles();
/** Skaner produktów 1.0 = Skaner toksyn 2.4 + Skaner owadów 3.4 w jednej aplikacji (jedno skanowanie, jeden wynik). */
const APP_VERSION = '1.0';
migrateLegacyStorage();
setStoreNamespace('produkty');
setWasmLocation(zxingWasmUrl);
const c = (k: string, v?: Record<string, string | number>) => ct(uiLang(), k, v);

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function $(sel: string): HTMLElement {
  return app.querySelector(sel) as HTMLElement;
}

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* tryb prywatny */
    }
  },
};

let render: () => void = () => {};
function go(fn: () => void) {
  render = fn;
  fn();
}

let scan: ScanHandle | null = null;
let hintTimer: ReturnType<typeof setTimeout> | null = null;
function stopScan() {
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = null;
  scan?.stop();
  scan = null;
}

/* ---------- wspólne elementy ---------- */

function topbar(): string {
  const l = uiLang();
  return `<div class="topbar">
    <span class="brand"><svg class="brand-mark" viewBox="0 0 24 16" width="24" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M1 1h2v14H1zM5 1h1v14H5zM8 1h3v14H8zM13 1h1v14h-1zM16 1h2v14h-2zM20 1h1v14h-1zM22.5 1h.5v14h-.5z"/></svg> ${esc(t('appTitle'))}</span>
    <div class="langsw" role="group" aria-label="Language / Język">
      <button data-ui="pl" class="${l === 'pl' ? 'on' : ''}" aria-pressed="${l === 'pl'}">PL</button>
      <button data-ui="en" class="${l === 'en' ? 'on' : ''}" aria-pressed="${l === 'en'}">EN</button>
    </div>
  </div>`;
}

function bindTopbar() {
  app.querySelectorAll<HTMLButtonElement>('.langsw button').forEach((b) => {
    b.onclick = () => {
      const keep = (document.getElementById('code') as HTMLInputElement | null)?.value;
      setUiLang(b.dataset.ui as 'pl' | 'en');
      render();
      const input = document.getElementById('code') as HTMLInputElement | null;
      if (input && keep) input.value = keep;
    };
  });
}

function screen(inner: string, cls = '', keepScroll = false): void {
  const y = window.scrollY;
  app.innerHTML = `<main class="screen ${cls}">${topbar()}${inner}</main>`;
  bindTopbar();
  window.scrollTo(0, keepScroll ? y : 0);
}

function loading(text: string) {
  screen(`<div class="center-box"><div class="spinner" aria-hidden="true"></div><p role="status">${esc(text)}</p></div>`);
}


/* ---------- kategoria (Żywność / Napoje / Kosmetyki / Chemia) ---------- */

const MODE_KEY = 'produkty.mode';
let mode: Mode = (() => {
  const s = store.get(MODE_KEY);
  return (MODES as string[]).includes(s ?? '') ? (s as Mode) : 'food';
})();

function modeToggle(selected: Mode, id: string): string {
  return `<div class="modes" id="${id}" role="group" aria-label="${esc(t('catLabel'))}">${MODES.map(
    (m) => `<button type="button" data-mode="${m}" class="${m === selected ? 'on' : ''}" aria-pressed="${m === selected}">${esc(t('cat_' + m))}</button>`,
  ).join('')}</div>`;
}

function bindModes(id: string, onPick: (m: Mode) => void) {
  app.querySelectorAll<HTMLButtonElement>(`#${id} button`).forEach((b) => {
    b.onclick = () => onPick(b.dataset.mode as Mode);
  });
}

function setMode(m: Mode) {
  mode = m;
  store.set(MODE_KEY, m);
}

/* ---------- ekran główny: najpierw kod kreskowy ---------- */

function home(message?: string, focusManual = false) {
  stopScan();
  void releaseOcr();
  screen(`
      <header class="hero">
        <h1>${esc(t('appTitle'))}</h1>
        <p class="lead">${esc(t('lead'))}</p>
      </header>
      ${message ? `<div class="notice warn" role="alert">${esc(message)}</div>` : ''}
      <div class="modes-box"><div class="lbl">${esc(t('catLabel'))}</div>${modeToggle(mode, 'modes')}</div>
      <button class="btn primary big" id="btn-scan">${esc(t('scanBtn'))}</button>
      <form class="manual" id="manual-form" novalidate>
        <label for="code">${esc(t('manualLabel'))}</label>
        <div class="row">
          <input id="code" name="code" inputmode="numeric" autocomplete="off" pattern="[0-9]*" placeholder="${esc(t('manualPh'))}" />
          <button class="btn secondary" type="submit">${esc(t('check'))}</button>
        </div>
        <p class="error" id="code-error" role="alert" hidden></p>
      </form>
      <label class="btn secondary file">${esc(t('photoBarcode'))}
        <input id="file-barcode" type="file" accept="image/*" capture="environment" hidden />
      </label>
      <div class="divider"><span>${esc(t('ocrHint'))}</span></div>
      <button class="btn secondary" id="btn-photo">${esc(t('ocrBtn'))}</button>
      <div class="row two"><button class="btn secondary" id="btn-history">${esc(c('ui_history'))}</button><button class="btn secondary" id="btn-prefs">${esc(c('ui_prefs'))}</button></div>
      <button class="link" id="btn-about">${esc(t('about'))}</button>`);
  bindModes('modes', (m) => {
    setMode(m);
    app.querySelectorAll<HTMLButtonElement>('#modes button').forEach((b) => {
      const on = b.dataset.mode === m;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  });
  $('#btn-scan').onclick = () => go(openScanner);
  $('#btn-photo').onclick = () => go(ocrStart);
  $('#btn-about').onclick = () => go(about);
  $('#btn-history').onclick = () => go(historyScreen);
  $('#btn-prefs').onclick = () => go(prefsScreen);
  ($('#file-barcode') as HTMLInputElement).onchange = (e) => onBarcodePhoto(e.target as HTMLInputElement);
  ($('#manual-form') as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const chk = checkBarcode(($('#code') as HTMLInputElement).value);
    const err = $('#code-error');
    if (!chk.ok) {
      err.textContent = t('err_' + chk.reason);
      err.hidden = false;
      return;
    }
    err.hidden = true;
    const v = variantsOf(chk.code);
    void lookup(chk.code, v?.variants ?? [], 'manual');
  };
  if (focusManual) ($('#code') as HTMLInputElement).focus();
}

async function onBarcodePhoto(input: HTMLInputElement) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  loading(t('findingCode'));
  let d: Decoded | null = null;
  try {
    d = await decodeBarcodeFromImage(await loadImage(f));
  } catch (e) {
    console.error(e);
  }
  if (d) onDecoded(d);
  else go(() => home(t('noCodeFound'), true));
}

/* ---------- skaner kamery ---------- */

async function openScanner() {
  app.innerHTML = `
    <main class="scanner" id="scanner">
      <div class="cam-box" id="cam-box">
        <video id="video" playsinline webkit-playsinline muted autoplay></video>
        <div class="frame" aria-hidden="true"><div class="laser"></div></div>
        <div class="cx-scanhint" id="scan-hint">${esc(c('ui_scan_hint'))}</div>
      </div>
      <div class="scan-bar">
        <p id="scan-status" role="status">${esc(t('cam_starting'))}</p>
        <label class="btn primary big file" id="scan-photo-btn">${esc(c('ui_cam_photo_big'))}
          <input id="scan-photo-input" class="file-input" type="file" accept="image/*" capture="environment" />
        </label>
        <form class="scan-manual" id="scan-manual-form" novalidate>
          <label for="scan-code">${esc(c('ui_cam_code_label'))}</label>
          <div class="row">
            <input id="scan-code" name="code" inputmode="numeric" autocomplete="off" pattern="[0-9]*" placeholder="${esc(c('ui_cam_code_ph'))}" />
            <button class="btn secondary" type="submit">${esc(c('ui_cam_check'))}</button>
          </div>
          <p class="error" id="scan-code-error" role="alert" hidden></p>
        </form>
        <div class="scan-actions">
          <button class="btn secondary" id="scan-gallery">${esc(c('ui_cam_gallery'))}</button>
          <button class="btn secondary" id="scan-torch" hidden aria-pressed="false">${esc(c('ui_torch_off'))}</button>
          <button class="btn danger" id="scan-close">${esc(t('close'))}</button>
        </div>
      </div>
    </main>`;
  window.scrollTo(0, 0);
  $('#scan-close').onclick = () => go(() => home());
  $('#scan-gallery').onclick = () => go(barcodePhotoScreen);
  ($('#scan-photo-input') as HTMLInputElement).onchange = (e) => {
    const inp = e.target as HTMLInputElement;
    if (!inp.files?.length) return;
    stopScan();
    void onBarcodePhoto(inp);
  };
  ($('#scan-manual-form') as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const chk = checkBarcode(($('#scan-code') as HTMLInputElement).value);
    const err = $('#scan-code-error');
    if (!chk.ok) {
      err.textContent = t('err_' + chk.reason);
      err.hidden = false;
      return;
    }
    stopScan();
    void lookup(chk.code, variantsOf(chk.code)?.variants ?? [], 'manual');
  };
  const video = $('#video') as HTMLVideoElement;
  const setStatus = (txt: string, warn = false) => {
    const st = document.getElementById('scan-status');
    if (!st) return;
    st.textContent = txt;
    st.classList.toggle('warn', warn);
  };
  try {
    scan = await startScan(
      video,
      (d) => {
        stopScan();
        navigator.vibrate?.(60);
        onDecoded(d);
      },
      {
        onHealth: (h) => {
          if (h === 'ok') return;
          setStatus(c(h === 'black' ? 'ui_cam_black' : 'ui_cam_nosize'), true);
          document.getElementById('scan-photo-btn')?.classList.add('attn');
          document.getElementById('scanner')?.classList.add('cam-failed');
        },
      },
    );
    if (!document.getElementById('scanner')) return;
    setStatus(t('cam_aim'));
    const torch = document.getElementById('scan-torch') as HTMLButtonElement | null;
    if (torch && scan.setTorch) {
      let on = false;
      torch.hidden = false;
      torch.onclick = async () => {
        on = !on;
        try {
          await scan?.setTorch?.(on);
        } catch {
          on = !on;
        }
        torch.textContent = on ? c('ui_torch_on') : c('ui_torch_off');
        torch.setAttribute('aria-pressed', String(on));
      };
    }
    // po ~12 s bez odczytu podpowiedz zdjęcie kodu / wpisanie numeru
    hintTimer = setTimeout(() => {
      const s = document.getElementById('scan-status');
      if (s && !s.classList.contains('warn')) s.textContent = t('cam_hint');
      const hh = document.getElementById('scan-hint');
      if (hh) hh.textContent = c('ui_scan_hint2');
      document.getElementById('scan-photo-btn')?.classList.add('attn');
    }, 12000);
  } catch (e) {
    // kamera niedostępna: zostajemy na ekranie skanera – przycisk zdjęcia i pole numeru działają dalej
    setStatus(t('cam_' + cameraErrorKind(e)), true);
    document.getElementById('scanner')?.classList.add('cam-failed');
    document.getElementById('scan-photo-btn')?.classList.add('attn');
  }
}

function barcodePhotoScreen() {
  stopScan();
  screen(`
      <h2 class="h">${esc(t('bp_title'))}</h2>
      <p class="lead">${esc(t('bp_help'))}</p>
      <label class="btn primary file">${esc(t('ocrTake'))}
        <input id="bp-cam" type="file" accept="image/*" capture="environment" hidden />
      </label>
      <label class="btn secondary file">${esc(t('ocrPick'))}
        <input id="bp-pick" type="file" accept="image/*" hidden />
      </label>
      <button class="btn secondary" id="bp-manual">${esc(t('cam_manual'))}</button>
      <button class="link" id="bp-back">${esc(t('back'))}</button>`);
  ($('#bp-cam') as HTMLInputElement).onchange = (e) => onBarcodePhoto(e.target as HTMLInputElement);
  ($('#bp-pick') as HTMLInputElement).onchange = (e) => onBarcodePhoto(e.target as HTMLInputElement);
  $('#bp-manual').onclick = () => go(() => home(undefined, true));
  $('#bp-back').onclick = () => go(openScanner);
}


/* ---------- pobieranie produktu ---------- */

/** Kod z kamery / zdjęcia: GTIN → wyszukiwanie (z wariantami); inny kod → wyjaśnienie, nigdy cicha porażka. */
function onDecoded(d: Decoded) {
  if (d.gtin) {
    void lookup(d.gtin.primary, d.gtin.variants, d.format);
    return;
  }
  go(() => {
    screen(`${nonGtinHtml(uiLang(), d.text, d.format)}
      <button class="btn primary" id="photo">${esc(t('ocrBtn'))}</button>
      <button class="btn secondary" id="again">${esc(t('scanAgain'))}</button>
      <button class="link" id="back">${esc(t('back'))}</button>`);
    $('#photo').onclick = () => go(ocrStart);
    $('#again').onclick = () => go(openScanner);
    $('#back').onclick = () => go(() => home(undefined, true));
  });
}

function notFound(code: string, format: string, tried: string[]) {
  screen(`${notFoundHtml(uiLang(), code, format, tried)}
    ${originHtml(code, uiLang())}
    ${modeToggle(mode, 'nfmodes')}
    <button class="btn primary" id="photo">${esc(t('ocrBtn'))}</button>
    <button class="btn secondary" id="again">${esc(t('scanAgain'))}</button>
    <button class="btn secondary" id="manual">${esc(t('cam_manual'))}</button>
    <button class="link" id="back">${esc(t('home'))}</button>
    ${phSectionHtml(uiLang(), { query: '', auto: false })}`);
  bindPh(app, uiLang(), mode, '', false);
  bindModes('nfmodes', (m) => {
    setMode(m);
    void lookup(code, tried.filter((x) => x !== code), format);
  });
  $('#photo').onclick = () => go(ocrStart);
  $('#again').onclick = () => go(openScanner);
  $('#manual').onclick = () => go(() => home(undefined, true));
  $('#back').onclick = () => go(() => home());
}

async function lookup(code: string, variants: string[] = [], format = '') {
  render = () => void lookup(code, variants, format);
  loading(t('fetching', { code }));
  const all = [code, ...variants];
  const res = await fetchProductVariants(all, sourceOrder(mode));
  if (res.kind === 'found') code = res.code;
  if (res.kind === 'error') {
    const msg = t(res.reason, { status: res.status ?? '' });
    go(() => {
      screen(`
        <div class="result unknown">
          <div class="light" aria-hidden="true">⚠️</div>
          <h2>${esc(t('connErr'))}</h2>
          <p>${esc(msg)}</p>
        </div>
        <button class="btn primary" id="retry">${esc(t('retry'))}</button>
        <button class="btn secondary" id="photo">${esc(t('ocrBtn'))}</button>
        <button class="link" id="back">${esc(t('back'))}</button>`);
      $('#retry').onclick = () => void lookup(code, variants, format);
      $('#photo').onclick = () => go(ocrStart);
      $('#back').onclick = () => go(() => home());
    });
    return;
  }
  if (res.kind === 'not_found') {
    go(() => notFound(code, format, res.tried));
    return;
  }
  const p = res.product;
  const langName = (c: string) => {
    if (!c) return '';
    try {
      return new Intl.DisplayNames([uiLang()], { type: 'language' }).of(c) ?? c;
    } catch {
      return c;
    }
  };
  const collected = collectTexts(p);
  let m = modeFromSource(res.source, p.categories_tags);
  if (res.source === 'off' && mode === 'drinks') m = 'drinks';
  const v: ResultView = {
    code,
    product: p,
    source: res.source,
    mode: m,
    modeFrom: m === modeFromSource(res.source, p.categories_tags) ? res.source : 'user',
    texts: collected.map((x) => ({ text: x.text, source: x.lang })),
    tagLists: collectTagLists(p).map((x) => ({ tags: x.tags, source: x.source })),
    shownTexts: collected.map((x) => ({ label: x.lang, text: x.text })),
    note: null,
    water: initWater(p),
  };
  go(() => showResult(v));
  void langName;
}

/* ---------- woda: stan formularza i ocena ---------- */

interface DraftRow {
  key: string;
  value: string;
  unit: string;
  lt: boolean;
}
interface WaterState {
  open: boolean;
  type: WaterType | null;
  typeGuessed: boolean;
  rows: DraftRow[];
  fromOff: boolean;
  paste: string;
  msg: string;
}

function initWater(p?: OffProduct): WaterState {
  const tags = p?.categories_tags;
  const water = isWaterProduct(tags);
  const inputs = water ? waterFromNutriments(p?.nutriments) : [];
  const guess = p && water ? guessWaterType(tags, `${productTitle(p)} ${String(p.generic_name ?? '')}`) : null;
  return {
    open: water,
    type: guess,
    typeGuessed: guess !== null,
    rows: inputs.map((i) => ({ key: i.key, value: String(i.value), unit: i.unit, lt: false })),
    fromOff: inputs.length > 0,
    paste: '',
    msg: '',
  };
}

function draftInputs(w: WaterState): WaterInput[] {
  const out: WaterInput[] = [];
  for (const r of w.rows) {
    const a = parseAmount(r.value.trim());
    if (!a || !r.key) continue;
    out.push({ key: r.key, value: a.value, unit: r.unit, lt: a.lt || r.lt });
  }
  return out;
}

function waterResult(w: WaterState): WaterResult | null {
  const inputs = draftInputs(w);
  if (!inputs.length) return null;
  return evaluateWater(w.type ?? 'other', inputs);
}

function combineVerdict(a: Verdict | null, w: Verdict | null): Verdict | null {
  if (a === null) return w;
  if (w === null || w === 'unknown') return a;
  if (a === 'red' || w === 'red') return 'red';
  if (a === 'amber' || w === 'amber') return 'amber';
  if (a === 'unknown') return w;
  return 'green';
}

/* ---------- wynik ---------- */

interface ResultView {
  code?: string;
  product: OffProduct | null;
  source?: Source;
  mode: Mode;
  modeFrom: Source | 'user';
  texts: TextInput[];
  tagLists: { tags: string[]; source: string }[];
  note: string | null;
  shownTexts?: { label: string; text: string }[];
  ocr?: { text: string; confidence: number; langs: string[]; alternatives: string[] };
  water?: WaterState;
}

function contextHtml(h: Hit): string {
  if (!h.before && !h.after) return `<code>${esc(h.matched)}</code>`;
  const pre = h.before.length >= 40 ? '…' : '';
  const post = h.after.length >= 40 ? '…' : '';
  return `${pre}${esc(h.before)}<mark>${esc(h.matched)}</mark>${esc(h.after)}${post}`;
}


function sourcesHtml(list: { label: string; url: string }[]): string {
  return `<div class="hit-src"><span>${esc(t('srcLabel'))}:</span> ${list
    .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`)
    .join(' · ')}</div>`;
}

function hitHtml(g: { hit: Hit; count: number; variants: string[] }): string {
  const h = g.hit;
  const lang = uiLang();
  let title = '';
  let reason = '';
  let tier = h.tier;
  let iarcOnly = false;
  let sources: { label: string; url: string }[] = [];
  if (h.kind === 'paraben') {
    title = h.matched.trim();
    reason = t('paraben_reason');
    sources = [{ label: 'Regulation (EC) No 1223/2009', url: REG_1223 }];
  } else {
    const view = hitView(h, lang);
    if (!view) return '';
    title = view.title;
    reason = view.reason;
    tier = view.tier;
    iarcOnly = view.iarcOnly;
    sources = view.sources;
  }
  const variants = g.variants.slice(0, 4).map((x) => `<code>${esc(x)}</code>`).join(' ');
  return `
    <li class="hit tier-${tier}">
      <div class="hit-head"><span class="hit-title">${esc(title)}</span><span class="chip tier-${tier}">${esc(t('tier_' + tier))}</span></div>
      ${iarcOnly ? `<div class="badge-iarc">${esc(t('iarcBadge'))}</div>` : ''}
      <div class="hit-ctx">${contextHtml(h)}</div>
      <div class="hit-meta">${variants} · ${esc(t('source'))}: ${esc(h.source)}${h.fuzzy ? ` · <span class="fuzzy">${esc(t('fuzzy'))}</span>` : ''}${
        g.count > 1 ? ` · <span class="count">×${g.count}</span>` : ''
      }</div>
      <p class="hit-expl">${esc(reason)}</p>
      <div class="hit-ver">${esc(t('lastVerified', { d: VERIFIED }))}</div>
      ${sourcesHtml(sources)}
    </li>`;
}

function infoHtml(a: Analysis, v: ResultView): string {
  const lang = uiLang();
  const parts: string[] = [];
  const pfas = a.info.find((h) => h.kind === 'pfas');
  if (pfas) {
    parts.push(`<li class="info-item"><b>${esc(t('pfas_title'))}</b> <code>${esc(pfas.matched)}</code><p>${esc(t('pfas_reason'))}</p></li>`);
  }
  for (const g of groupHits(a.info.filter((h) => h.kind === 'othercat'))) {
    const view = hitView(g.hit, lang);
    if (!view) continue;
    parts.push(
      `<li class="info-item"><b>${esc(view.title)}</b> <code>${esc(g.hit.matched.trim())}</code><p>${esc(
        t('othercat_reason', { cat: t('cat_' + (g.hit.category === 'food' ? 'food' : g.hit.category!)) }),
      )}</p>${sourcesHtml(view.sources)}</li>`,
    );
  }
  void v;
  if (a.negated.length) {
    const words = [...new Set(a.negated.map((h) => `${h.before.slice(-12)}${h.matched}${h.after.slice(0, 6)}`.replace(/\s+/g, ' ').trim()))].slice(0, 8);
    parts.push(`<li class="info-item"><b>${esc(t('negTitle'))}</b><p>${words.map((w) => `<code>${esc(w)}</code>`).join(' ')}</p></li>`);
  }
  if (!parts.length) return '';
  return `<section class="info"><h3>${esc(t('infoTitle'))}</h3><ul>${parts.join('')}</ul></section>`;
}

function caffeineHtml(a: Analysis): string {
  const c = a.caffeine;
  if (!c) return '';
  const lang = uiLang();
  const thr = DATA.drinks.caffeine.thresholdMgL;
  const warn =
    lang === 'pl'
      ? '„Wysoka zawartość kofeiny. Nie zaleca się stosowania u dzieci i kobiet w ciąży lub karmiących piersią” oraz podana zawartość kofeiny w mg/100 ml.'
      : '“High caffeine content. Not recommended for children or pregnant or breast-feeding women” and the caffeine content in mg per 100 ml.';
  let text: string;
  if (c.above === true) text = t('caffeine_above', { mg: Math.round(c.mgL!), thr, warn });
  else if (c.above === false) text = t('caffeine_below', { mg: Math.round(c.mgL!), thr });
  else text = t('caffeine_mention', { rule: DATA.drinks.caffeine.rule[lang] });
  return `<section class="info caffeine"><h3>☕ ${esc(t('caffeine_title'))}</h3><p>${esc(text)}</p>
    <p class="fineprint">${esc(t('caffeine_fine'))} ${sourcesHtml([{ label: 'Regulation (EU) No 1169/2011, Annex III', url: DATA.drinks.caffeine.url }])}</p></section>`;
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '';
  const s = n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : n.toPrecision(2);
  return s.replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m));
}

function waterHtml(w: WaterState, res: WaterResult | null): string {
  const lang = uiLang();
  const type = w.type ?? 'other';
  const keyOptions = (sel: string) =>
    `<option value=""></option>` + WATER_KEYS.map((k) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(waterKeyName(k, lang))}</option>`).join('');
  const rows = w.rows
    .map(
      (r, i) => `<div class="wrow" data-i="${i}">
        <select class="w-key" aria-label="${esc(t('water_add'))}">${keyOptions(r.key)}</select>
        <label class="w-lt-l"><input type="checkbox" class="w-lt" ${r.lt ? 'checked' : ''} aria-label="&lt;"/>&lt;</label>
        <input class="w-val" inputmode="decimal" autocomplete="off" aria-label="${esc(t('water_val'))}" placeholder="${esc(t('water_val'))}" value="${esc(r.value)}" />
        <select class="w-unit" aria-label="unit">${['mg/l', 'µg/l'].map((u) => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>
        <button type="button" class="w-del" aria-label="${esc(t('water_remove'))}">✕</button>
      </div>`,
    )
    .join('');
  const typeNote = w.type === null ? t('water_type_unknown') : w.typeGuessed ? t('water_type_guess') : '';
  let result = '';
  if (res) {
    const stText = (s: WStatus) => t('wst_' + s);
    const rowHtml = res.rows
      .map((r) => {
        const pct = r.ratio !== undefined && !r.lt ? ` · ${t('water_pct', { p: Math.round(r.ratio * 100) })}` : '';
        const lim = r.limitText ? ` · ${t('water_limit')}: ${r.limitText.replace('μ', 'µ')}` : '';
        const notes = r.notes
          .map((n) => {
            const vars: Record<string, string | number> = {};
            for (const [k, val] of Object.entries(n.vars ?? {})) vars[k] = typeof val === 'number' ? fmtNum(val) : val;
            return `<div class="wnote">${esc(t('wn_' + n.code, vars))}</div>`;
          })
          .join('');
        return `<li class="wres st-${r.status}"><div class="wres-head"><b>${esc(r.name[lang])}</b><span class="chip st-${r.status}">${esc(stText(r.status))}</span></div>
          <div class="wres-val">${r.lt ? '&lt; ' : ''}${esc(fmtNum(r.value))} ${esc(r.unit)}${esc(lim)}${esc(pct)}</div>${notes}
          <div class="hit-src"><span>${esc(t('srcLabel'))}:</span> <a href="${esc(r.src)}" target="_blank" rel="noopener noreferrer">${esc(lang === 'pl' ? r.instrument : INSTRUMENT_EN[res.type])}</a></div></li>`;
      })
      .join('');
    const f = res.formula;
    const formula = f
      ? `<li class="wres st-${f.status}"><div class="wres-head"><b>${esc(t('water_formula', { sum: fmtNum(f.sum) }))}</b><span class="chip st-${f.status}">${esc(stText(f.status))}</span></div></li>`
      : '';
    const notes = res.notes.map((n) => `<div class="wnote">${esc(t('wn_' + n.code))}</div>`).join('');
    result = `<ul class="wlist">${rowHtml}${formula}</ul>${notes}<p class="fineprint">${esc(t('water_design'))}</p>`;
  } else {
    result = `<p class="fineprint">${esc(t('water_none'))}</p>`;
  }
  return `<section class="water" id="water">
    <h3>${esc(t('water_h'))}</h3>
    <p class="fineprint">${esc(t('water_intro'))}</p>
    <div class="wtype" role="radiogroup" aria-label="${esc(t('water_type'))}">
      ${(['nmw', 'other'] as WaterType[])
        .map((k) => `<label class="${w.type === k ? 'on' : ''}"><input type="radio" name="wtype" value="${k}" ${w.type === k ? 'checked' : ''}/> ${esc(t('water_type_' + k))}</label>`)
        .join('')}
    </div>
    ${typeNote ? `<p class="fineprint ${w.type === null ? 'warnline' : ''}">${esc(typeNote)}</p>` : ''}
    ${w.fromOff ? `<p class="fineprint warnline">${esc(t('water_off'))}</p>` : ''}
    <div class="wrows">${rows}</div>
    <button type="button" class="btn secondary" id="w-add">${esc(t('water_add'))}</button>
    <details class="ingr-edit">
      <summary>${esc(t('water_paste'))}</summary>
      <textarea id="w-paste" rows="4" spellcheck="false">${esc(w.paste)}</textarea>
      <button type="button" class="btn secondary" id="w-read">${esc(t('water_read'))}</button>
      ${w.msg ? `<p class="fineprint">${esc(w.msg)}</p>` : ''}
    </details>
    <button type="button" class="btn primary" id="w-calc">${esc(t('water_calc'))}</button>
    <div class="wresult" aria-live="polite">${result}</div>
    <p class="fineprint">${esc(type === 'nmw' ? 'Dyrektywa 2003/40/WE' : 'Dyrektywa (UE) 2020/2184')} · <a href="${esc(type === 'nmw' ? WATER.sources.natural_mineral_water : WATER.sources.drinking_water)}" target="_blank" rel="noopener noreferrer">EUR-Lex</a> · ${esc(t('lastVerified', { d: VERIFIED }))}</p>
  </section>`;
}

/** Podświetla w tekście trafienia detektora. */
function markedText(text: string, v: ResultView): string {
  const hits: { start: number; end: number; cls: string }[] = [
    ...detectInText({ text, source: '' }, detectorCategory(v.mode), { drink: v.mode === 'drinks' })
      .filter((h) => !h.negated && h.kind !== 'othercat')
      .map((h) => ({ start: h.start, end: h.end, cls: '' })),
    ...detectInsectsInText({ text, source: '' }).map((h) => ({ start: h.start, end: h.end, cls: 'ins' })),
  ].sort((x, y) => x.start - y.start || y.end - x.end);
  if (!hits.length) return esc(text);
  let out = '';
  let pos = 0;
  for (const h of hits) {
    if (h.start < pos) continue;
    out += esc(text.slice(pos, h.start)) + `<mark${h.cls ? ` class="${h.cls}"` : ''}>${esc(text.slice(h.start, h.end))}</mark>`;
    pos = h.end;
  }
  return out + esc(text.slice(pos));
}

function reasonText(a: Analysis, conf?: number): string {
  switch (a.quality.code) {
    case 'lowocr':
      return t('r_low_ocr', { conf: conf ?? 0 });
    case 'few':
      return t('r_few_words');
    case 'noise':
      return t('r_noise');
    case 'empty':
      return t('r_empty');
    default:
      return t('r_unknown_note');
  }
}

function analyseView(v: ResultView): Analysis | null {
  if (!v.product && !v.texts.length) return null;
  const caffeineMgL = v.mode === 'drinks' ? caffeineMgLFromNutriments(v.product?.nutriments) : undefined;
  return analyze({
    texts: v.texts,
    tagLists: v.tagLists,
    ocrConfidence: v.ocr?.confidence,
    category: detectorCategory(v.mode),
    drink: v.mode === 'drinks',
    caffeineMgL,
  });
}

function bindReport(report: Report, v: ResultView) {
  app.querySelectorAll<HTMLButtonElement>('[data-act="prefs"]').forEach((b) => (b.onclick = () => go(prefsScreen)));
  const altBtn = app.querySelector<HTMLButtonElement>('[data-act="alternatives"]');
  if (altBtn && report.category && report.score && v.code) {
    altBtn.onclick = async () => {
      const out = document.getElementById('cx-alt-out')!;
      altBtn.disabled = true;
      out.innerHTML = `<p role="status">${esc(c('ui_alt_loading'))}</p>`;
      try {
        const list = await findAlternatives(report.category!, v.code!, report.score!.value);
        out.innerHTML = alternativesListHtml(list, uiLang(), report.category!);
        out.querySelectorAll<HTMLButtonElement>('button[data-code]').forEach((b) => (b.onclick = () => void lookup(b.dataset.code!, variantsOf(b.dataset.code!)?.variants ?? [], '')));
      } catch (e) {
        console.error('alternatives', e);
        out.innerHTML = `<p>${esc(c('alt_err'))}</p>`;
      }
      altBtn.disabled = false;
    };
  }
}

function historyScreen() {
  screen(`${historyHtml(uiLang())}<button class="link" id="back">${esc(t('back'))}</button>`);
  bindHistory(
    app,
    (code, m) => {
      if ((MODES as string[]).includes(m)) setMode(m as Mode);
      void lookup(code, variantsOf(code)?.variants ?? [], '');
    },
    () => go(historyScreen),
  );
  $('#back').onclick = () => go(() => home());
}

function prefsScreen() {
  screen(`${prefsHtml(uiLang())}<button class="link" id="back">${esc(t('back'))}</button>`);
  bindPrefs(app, uiLang());
  $('#back').onclick = () => go(() => home());
}

/* ---------- składniki z owadów (logika ze Skanera owadów 3.4) ---------- */

function insectSourceLabel(src: string): string {
  if (/^[a-z]{2,3}$/.test(src)) {
    let name = src;
    try {
      name = new Intl.DisplayNames([uiLang()], { type: 'language' }).of(src) ?? src;
    } catch {
      /* stary silnik */
    }
    return ti('src_text', { lang: name });
  }
  return src || ti('src_text', { lang: '–' });
}

/** Ten sam tekst składu i te same znaczniki z jednego zapytania do bazy – bez drugiego pobierania. */
function insectAnalysis(v: ResultView): InsectAnalysis | null {
  if (!v.product && !v.texts.length) return null;
  const a = analyzeInsects({
    texts: v.texts.map((x) => ({ text: x.text, source: insectSourceLabel(x.source) })),
    tagLists: v.tagLists.map((x) => ({ tags: x.tags, source: ti(x.source === 'additives' ? 'src_tags_add' : 'src_tags_ing') })),
    ocrConfidence: v.ocr?.confidence,
  });
  // krótki, ale kompletny skład z bazy (np. woda: „Eau minérale naturelle”) – sprawdzony w całości, więc „nie znaleziono”, a nie „nie da się ustalić”.
  // Próg „za mało słów” ma sens dla zdjęć (OCR), nie dla tekstu z bazy.
  // To samo, gdy jeden z tekstów w bazie to „szum” (np. tabela minerałów zamiast składu), ale baza ma rozpoznaną listę składników (znaczniki).
  const parsed = v.tagLists.some((x) => x.source !== 'additives' && (x.tags?.length ?? 0) > 0);
  if (a.verdict === 'unknown' && !v.ocr && (a.quality.code === 'few' || a.quality.code === 'noise') && (parsed || v.texts.some((x) => x.text.trim().length >= 3)) && (a.quality.code === 'few' || parsed))
    return { ...a, verdict: 'green' };
  return a;
}

function insectNames(a: InsectAnalysis): string[] {
  return [...new Set(groupInsectHits(a.hits).map((g) => ruleTextFor(g.hit.rule, uiLang()).title))];
}

/** Pasek na górze wyniku: werdykt owadów jednym zdaniem. */
function insectBannerHtml(a: InsectAnalysis | null): string {
  if (!a) return '';
  const cls = a.verdict === 'red' ? 'red' : a.verdict === 'green' ? 'green' : 'unknown';
  const icon = a.verdict === 'red' ? '🪲' : a.verdict === 'green' ? '✓' : '?';
  const names = insectNames(a);
  const head =
    a.verdict === 'red'
      ? ti('ins_found', { names: names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') })
      : a.verdict === 'green'
        ? ti('ins_none')
        : ti('ins_unknown');
  return `<section class="ins-banner ins-${cls}" id="ins-banner" aria-label="${esc(ti('ins_h'))}">
    <span class="ins-ico" aria-hidden="true">${icon}</span>
    <div class="ins-txt"><b>${esc(head)}</b> <a href="#ins-detail" class="ins-more">${esc(ti('ins_more'))} ↓</a></div>
  </section>`;
}

function insectContextHtml(h: InsectHit): string {
  if (!h.before && !h.after) return `<code>${esc(h.matched)}</code>`;
  const pre = h.before.length >= 40 ? '…' : '';
  const post = h.after.length >= 40 ? '…' : '';
  return `${pre}${esc(h.before)}<mark>${esc(h.matched)}</mark>${esc(h.after)}${post}`;
}

function insectHitHtml(h: InsectHit, count = 1): string {
  const r = ruleTextFor(h.rule, uiLang());
  return `
    <li class="hit">
      <div class="hit-title">${esc(r.title)}${r.latin ? ` <i>(${esc(r.latin)})</i>` : ''}${count > 1 ? ` <span class="count">×${count}</span>` : ''}</div>
      <div class="hit-ctx">${insectContextHtml(h)}</div>
      <div class="hit-meta">${esc(ti('matchedWord'))}: <b>${esc(h.matched)}</b> · ${esc(ti('source'))}: ${esc(h.source)}${
        h.fuzzy ? ` · <span class="fuzzy">${esc(ti('fuzzy'))}</span>` : ''
      }</div>
      <p class="hit-expl">${esc(r.explanation)}</p>
    </li>`;
}

/** Szczegóły owadów: cytaty ze składu (czerwony) albo zakres sprawdzenia (zielony) – bez słowa „bezpieczny”. */
function insectDetailHtml(a: InsectAnalysis | null, v: ResultView): string {
  if (!a) return '';
  const conf = v.ocr?.confidence;
  let body = '';
  let head = '';
  let icon = '❔';
  if (a.verdict === 'red') {
    icon = '🪲';
    head = ti('r_red');
    body = `<ul class="hits">${groupInsectHits(a.hits).map((g) => insectHitHtml(g.hit, g.count)).join('')}</ul><p class="fineprint">${esc(ti('r_red_note'))}</p>`;
  } else if (a.verdict === 'green') {
    icon = '✓';
    head = ti('r_green');
    body = `<p class="fineprint">${esc(ti('ins_none_scope'))}</p><p class="fineprint strong">${esc(ti('r_green_note'))}</p>${
      a.lowConfidence ? `<p class="fineprint warnline">${esc(ti('r_green_lowocr', { conf: conf ?? 0 }))}</p>` : ''
    }`;
  } else {
    head = ti('r_unknown');
    body = `<p>${esc(v.product && !v.ocr ? ti('r_nodata') : ti('ins_unknown_why'))}</p>`;
  }
  const cls = a.verdict === 'red' ? 'red' : a.verdict === 'green' ? 'green' : 'unknown';
  return `<section class="ins-detail ins-${cls}" id="ins-detail" aria-label="${esc(ti('ins_h'))}">
    <h3><span aria-hidden="true">${icon}</span> ${esc(ti('ins_h'))}: ${esc(head)}</h3>
    ${body}
  </section>`;
}

function showResult(v: ResultView, keepScroll = false) {
  stopScan();
  const a = analyseView(v);
  const ins = insectAnalysis(v);
  const p = v.product;
  const title = p ? productTitle(p) : '';
  const productCard = p
    ? `<div class="product">
         ${safeImageUrl(p.image_front_small_url) ? `<img src="${esc(safeImageUrl(p.image_front_small_url) ?? "")}" alt="" loading="lazy" referrerpolicy="no-referrer" data-rm />` : ''}
         <div>
           <div class="pname">${esc(title || t('noName'))}</div>
           ${p.brands ? `<div class="pbrand">${esc(String(p.brands))}</div>` : ''}
           ${v.code ? `<div class="pcode">${esc(v.code)}${v.source ? ` · ${esc(SOURCES[v.source].name)}` : ''}</div>` : ''}
         </div>
       </div>`
    : v.code
      ? `<div class="product"><div><div class="pname">${esc(t('code'))} ${esc(v.code)}</div></div></div>`
      : '';

  // woda (tylko napoje)
  let waterBlock = '';
  let wres: WaterResult | null = null;
  if (v.mode === 'drinks') {
    v.water ??= initWater();
    if (v.water.open) {
      wres = waterResult(v.water);
      waterBlock = waterHtml(v.water, wres);
    } else waterBlock = `<button type="button" class="btn secondary" id="water-open">${esc(t('water_open'))}</button>`;
  }

  const conf = v.ocr?.confidence;
  const lowOcr = v.ocr !== undefined && (conf ?? 0) < 70;
  const verdict = combineVerdict(a ? a.verdict : null, wres && wres.verdict !== 'unknown' ? wres.verdict : null);
  const lang = uiLang();

  // pełny raport (ocena 0–100 + rozbicie)
  const flags = a ? flagsFrom(a) : [];
  const prefs = loadPrefs();
  const report: Report = buildReport({
    mode: v.mode,
    product: p,
    texts: v.texts.map((x) => x.text),
    flags,
    // limit wody obniża ocenę tylko dla wartości potwierdzonych z etykiety (dane mineralne w bazie bywają błędne)
    waterOverLimit: wres?.verdict === 'red' && !v.water?.fromOff,
    // składnik z owadów potwierdzony w składzie → ocena najwyżej 24 (zasada ze Skanera owadów 3.4)
    insect: ins ? { verdict: ins.verdict === 'red' ? 'red' : ins.verdict === 'green' ? 'green' : 'unknown' } : undefined,
    prefs,
    lang,
  });
  const fold = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const flagsByName = (name: string) => {
    const n = fold(name);
    return flags.find((f) => f.matched && (fold(f.matched) === n || n.includes(fold(f.matched)) || fold(f.matched).includes(n)));
  };
  let body = '';
  let actions = '';
  if (verdict === null && !p) {
    body = `<p>${esc(t(v.note ?? 'notInDb'))} ${esc(t('notInDbCta'))}</p>`;
    actions = `<button class="btn primary" id="act-photo">${esc(t('ocrBtn'))}</button>`;
  } else if (!report.score) {
    const why = v.ocr && a ? reasonText(a, conf) : p ? t('r_nodata') : a?.reason ?? '';
    body = `<p>${esc(why)}</p>`;
    actions = `<button class="btn primary" id="act-photo">${esc(t('ocrBtn'))}</button>`;
  } else if (a?.lowConfidence) {
    body = `<p class="fineprint warnline">${esc(t('r_green_lowocr', { conf: conf ?? 0 }))}</p>`;
  }
  const pmExtra: PmItem[] = [...(wres ? waterPmItems(wres, lang, !v.water?.fromOff) : []), ...(ins ? insectPmItems(ins, lang) : [])];
  const phAuto = !!p && isPhilippine(v.code, p.countries_tags);
  const phTail = p && v.code ? originHtml(v.code, lang) + phSectionHtml(lang, { query: phQuery(title, p.brands ? String(p.brands) : ''), auto: phAuto }) : '';
  const reportHtml = renderReport(report, lang, {
    tail: phTail,
    pmExtra,
    afterScore: (body ? `<div class="cx-note">${body}</div>` : '') + insectDetailHtml(ins, v) + waterBlock,
    flagsByName,
    nutriGrade: p?.nutriscore_grade,
    showAlternatives: !!v.code && (v.mode === 'food' || v.mode === 'drinks'),
    prefsActive: prefsActive(prefs),
  });
  if (p && v.code) {
    addHistory({
      code: v.code,
      name: title,
      brand: p.brands ? String(p.brands) : undefined,
      score: report.score?.value ?? null,
      band: report.score?.band,
      mode: v.mode,
      ts: Date.now(),
      img: typeof p.image_front_small_url === 'string' ? p.image_front_small_url : undefined,
    });
  }

  // przeanalizowany skład: z bazy (po języku) albo z OCR / z wpisu
  let ingr = '';
  if (v.shownTexts?.length) {
    const langName = (c: string) => {
      if (!c) return '';
      try {
        return new Intl.DisplayNames([uiLang()], { type: 'language' }).of(c) ?? c;
      } catch {
        return c;
      }
    };
    ingr = `<section class="ingr" aria-label="${esc(t('analysed'))}">
      <h3>${esc(t('analysed'))}</h3>
      ${v.shownTexts
        .map((x) => `<div class="ingr-item">${x.label ? `<span class="chip">${esc(langName(x.label) || x.label)}</span>` : ''}<p>${markedText(x.text, v)}</p></div>`)
        .join('')}
      ${p ? `<p class="fineprint">${esc(t('analysedTags'))}</p>` : ''}
    </section>`;
  }

  let ocrBlock = '';
  if (v.ocr) {
    ocrBlock = `
      <p class="fineprint">${esc(t('ocrConf', { conf: conf ?? 0, langs: langLabel(v.ocr.langs) }))}</p>
      ${
        lowOcr
          ? `<div class="notice warn" role="alert"><b>${esc(t('ocrLowTitle'))}</b><br>${esc(t('ocrLowText', { conf: conf ?? 0 }))}</div>
             <button class="btn primary" id="act-scan-instead">${esc(t('scanBarcodeInstead'))}</button>`
          : ''
      }
      <details class="ingr-edit">
        <summary>${esc(t('ocrText'))}</summary>
        <textarea id="ocr-text" rows="7" spellcheck="false">${esc(v.ocr.text)}</textarea>
        <button class="btn secondary" id="ocr-reanalyze">${esc(t('ocrReanalyze'))}</button>
      </details>
      <button class="btn secondary" id="act-retry">${esc(t('ocrRetry'))}</button>`;
  }

  const modeRow = `<div class="modes-box compact"><div class="lbl">${esc(t('catAs'))} <span class="muted">(${esc(t('catFrom_' + v.modeFrom))})</span></div>${modeToggle(v.mode, 'rmodes')}</div>`;

  screen(
    `
      ${productCard}
      ${insectBannerHtml(ins)}
      ${modeRow}
      ${reportHtml}
      ${a ? infoHtml(a, v) : ''}
      ${ingr}
      ${ocrBlock}
      ${actions}
      <button class="btn secondary" id="act-scan">${esc(t('scanAgain'))}</button>
      <button class="link" id="act-home">${esc(t('home'))}</button>`,
    '',
    keepScroll,
  );

  bindModes('rmodes', (m) => {
    v.mode = m;
    v.modeFrom = 'user';
    setMode(m);
    showResult(v, true);
  });
  bindWater(v);
  document.getElementById('act-photo')?.addEventListener('click', () => go(ocrStart));
  bindReport(report, v);
  if (phTail) bindPh(app, lang, v.mode, title, phAuto);
  document.getElementById('act-scan-instead')?.addEventListener('click', () => go(openScanner));
  document.getElementById('act-retry')?.addEventListener('click', () => go(cropScreen));
  document.getElementById('ocr-reanalyze')?.addEventListener('click', () => {
    const text = (document.getElementById('ocr-text') as HTMLTextAreaElement).value;
    showOcrAnalysis(text, v.ocr!.confidence, v.ocr!.langs, [], v.mode, v.water);
  });
  $('#act-scan').onclick = () => go(openScanner);
  $('#act-home').onclick = () => go(() => home());
}

function bindWater(v: ResultView) {
  const w = v.water;
  if (!w) return;
  const rerender = () => showResult(v, true);
  document.getElementById('water-open')?.addEventListener('click', () => {
    w.open = true;
    if (!w.rows.length) w.rows.push({ key: '', value: '', unit: 'mg/l', lt: false });
    rerender();
  });
  if (!w.open) return;
  app.querySelectorAll<HTMLInputElement>('input[name="wtype"]').forEach((r) => {
    r.onchange = () => {
      w.type = r.value as WaterType;
      w.typeGuessed = false;
      rerender();
    };
  });
  app.querySelectorAll<HTMLElement>('.wrow').forEach((row) => {
    const i = Number(row.dataset.i);
    const r = w.rows[i];
    (row.querySelector('.w-key') as HTMLSelectElement).onchange = (e) => (r.key = (e.target as HTMLSelectElement).value);
    (row.querySelector('.w-val') as HTMLInputElement).oninput = (e) => (r.value = (e.target as HTMLInputElement).value);
    (row.querySelector('.w-unit') as HTMLSelectElement).onchange = (e) => (r.unit = (e.target as HTMLSelectElement).value);
    (row.querySelector('.w-lt') as HTMLInputElement).onchange = (e) => (r.lt = (e.target as HTMLInputElement).checked);
    (row.querySelector('.w-del') as HTMLButtonElement).onclick = () => {
      w.rows.splice(i, 1);
      rerender();
    };
  });
  document.getElementById('w-add')?.addEventListener('click', () => {
    w.rows.push({ key: '', value: '', unit: 'mg/l', lt: false });
    rerender();
  });
  document.getElementById('w-calc')?.addEventListener('click', rerender);
  document.getElementById('w-read')?.addEventListener('click', () => {
    const text = (document.getElementById('w-paste') as HTMLTextAreaElement).value;
    w.paste = text;
    const found = parseWaterText(text);
    for (const f of found) {
      const nu = normUnit(f.unit);
      let value = f.value;
      let unit = 'mg/l';
      if (nu === 'ug/l' || nu === 'ppb') unit = 'µg/l';
      else if (nu !== 'mg/l') {
        const m = toMgL(f.value, f.unit);
        if (m === undefined) continue;
        value = m;
      }
      const existing = w.rows.find((r) => r.key === f.key);
      const row = { key: f.key, value: String(value), unit, lt: !!f.lt };
      if (existing) Object.assign(existing, row);
      else w.rows.push(row);
    }
    w.rows = w.rows.filter((r) => r.key || r.value.trim());
    w.fromOff = false;
    w.msg = found.length ? t('water_found', { n: found.length }) : t('water_none_found');
    if (w.type === null && found.length) {
      const g = guessWaterType(undefined, text);
      if (g) {
        w.type = g;
        w.typeGuessed = true;
      }
    }
    rerender();
  });
}

/* ---------- zdjęcie składu: wybór zdjęcia → kadrowanie → OCR ---------- */

let ocrBase: LoadedImage | null = null;
let ocrImg: LoadedImage | null = null;
let ocrRot = 0;
let crop: CropControl | null = null;
let langChoice = 'auto';

function langSelectHtml(selected: string): string {
  const ui = uiLang();
  const opt = (value: string, label: string) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  const sorted = [...OCR_LANGS].sort((a, b) => a.en.localeCompare(b.en));
  return `<select id="ocr-lang" aria-label="${esc(t('ocrLang'))}">
    ${opt('auto', t('langAuto'))}
    <optgroup label="${esc(t('langPresets'))}">${PRESETS.map((p) => opt('preset:' + p.id, ui === 'pl' ? p.name : p.en)).join('')}</optgroup>
    <optgroup label="${esc(t('langAll'))}">${sorted.map((l) => opt(l.code, l.name === l.en ? l.en : `${l.name} (${l.en})`)).join('')}</optgroup>
  </select>`;
}

function ocrStart() {
  stopScan();
  screen(`
      <h2 class="h">${esc(t('ocrTitle'))}</h2>
      <p class="lead">${esc(t('ocrIntro'))}</p>
      <div class="modes-box"><div class="lbl">${esc(t('catLabel'))}</div>${modeToggle(mode, 'modes')}</div>
      <label class="btn primary file">${esc(t('ocrTake'))}
        <input id="file-cam" type="file" accept="image/*" capture="environment" hidden />
      </label>
      <label class="btn secondary file">${esc(t('ocrPick'))}
        <input id="file-pick" type="file" accept="image/*" hidden />
      </label>
      <div class="manual">
        <label for="ocr-lang">${esc(t('ocrLang'))}</label>
        ${langSelectHtml(langChoice)}
        <p class="fineprint">${esc(t('langNote'))}</p>
      </div>
      <details class="ingr-edit">
        <summary>${esc(t('ocrManual'))}</summary>
        <label class="lbl" for="ocr-manual">${esc(t('ocrManualLabel'))}</label>
        <textarea id="ocr-manual" rows="6" spellcheck="false" placeholder="${esc(t('ocrManualPh'))}"></textarea>
        <button class="btn primary" id="manual-analyze">${esc(t('ocrAnalyze'))}</button>
      </details>
      <button class="link" id="back">${esc(t('back'))}</button>`);
  bindModes('modes', (m) => {
    setMode(m);
    app.querySelectorAll<HTMLButtonElement>('#modes button').forEach((b) => {
      const on = b.dataset.mode === m;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  });
  const sel = $('#ocr-lang') as HTMLSelectElement;
  sel.onchange = () => {
    langChoice = sel.value;
  };
  const onFile = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    loading(t('p_prepare'));
    try {
      ocrBase?.close();
      ocrBase = await loadImage(f);
      ocrImg = ocrBase;
      ocrRot = 0;
      go(cropScreen);
    } catch (e) {
      console.error(e);
      go(() => home(t('ocrErr')));
    }
  };
  ($('#file-cam') as HTMLInputElement).onchange = (e) => void onFile(e.target as HTMLInputElement);
  ($('#file-pick') as HTMLInputElement).onchange = (e) => void onFile(e.target as HTMLInputElement);
  $('#manual-analyze').onclick = () => {
    const text = ($('#ocr-manual') as HTMLTextAreaElement).value;
    go(() =>
      showResult({ product: null, mode, modeFrom: 'user', texts: [{ text, source: t('src_manual') }], tagLists: [], note: null, shownTexts: [{ label: '', text }] }),
    );
  };
  $('#back').onclick = () => go(() => home());
}

function cropScreen() {
  if (!ocrImg) return go(ocrStart);
  screen(`
      <h2 class="h">${esc(t('cropTitle'))}</h2>
      <p class="lead small">${esc(t('cropHelp'))}</p>
      <div id="crop"></div>
      <div class="row2">
        <button class="btn secondary" id="crop-rot">${esc(t('cropRotate'))}</button>
        <button class="btn secondary" id="crop-full">${esc(t('cropFull'))}</button>
      </div>
      <div class="manual">
        <label for="ocr-lang">${esc(t('ocrLang'))}</label>
        ${langSelectHtml(langChoice)}
      </div>
      <button class="btn primary big" id="crop-go">${esc(t('cropRead'))}</button>
      <button class="link" id="crop-other">${esc(t('cropAnother'))}</button>`);
  crop?.destroy();
  crop = mountCrop($('#crop'), ocrImg);
  const sel = $('#ocr-lang') as HTMLSelectElement;
  sel.onchange = () => {
    langChoice = sel.value;
  };
  $('#crop-rot').onclick = () => {
    ocrRot = (ocrRot + 1) % 4;
    ocrImg = rotateImage(ocrBase!, ocrRot);
    crop?.destroy();
    crop = mountCrop($('#crop'), ocrImg);
  };
  $('#crop-full').onclick = () => crop?.setFull();
  $('#crop-other').onclick = () => go(ocrStart);
  $('#crop-go').onclick = () => void runOcr();
}

async function runOcr() {
  if (!ocrImg || !crop) return;
  const rect = crop.getCrop();
  const img = ocrImg;
  const choice = langChoice;
  const prevChoice = store.get(LANG_CHOICE_KEY);
  if (choice !== 'auto') store.set(LANG_CHOICE_KEY, choice);
  screen(`
      <div class="center-box">
        <div class="progress">
          <div class="bar"><div class="fill" id="fill"></div></div>
          <p id="progress-text" role="status">${esc(t('ocrWorking'))}</p>
          <p class="fineprint" id="progress-sub"></p>
        </div>
      </div>`);
  const fill = $('#fill');
  const ptext = $('#progress-text');
  const psub = $('#progress-sub');
  let res: OcrResult;
  try {
    res = await recognizeImage(img, rect, {
      choice,
      browserLangs: navigator.languages?.length ? navigator.languages : [navigator.language],
      previousChoice: prevChoice,
      onProgress: (key: ProgressKey, frac: number, extra?: string) => {
        ptext.textContent = t('p_' + key, { what: extra ?? '' });
        if (key === 'read' || key === 'lang') fill.style.width = `${Math.round(frac * 100)}%`;
        if (key === 'variant' && extra) psub.textContent = t('p_variant', { what: extra });
      },
    });
  } catch (e) {
    console.error(e);
    go(() => home(t('ocrErr')));
    return;
  }
  showOcrAnalysis(res.text, res.confidence, res.langs, res.alternatives.map((a) => a.text));
}


function showOcrAnalysis(text: string, confidence: number, langs: string[], alternatives: string[], m: Mode = mode, water?: WaterState) {
  const texts: TextInput[] = [{ text, source: t('src_ocr') }, ...alternatives.map((x) => ({ text: x, source: t('src_ocr') }))];
  go(() =>
    showResult({
      product: null,
      mode: m,
      modeFrom: 'user',
      texts,
      tagLists: [],
      note: null,
      ocr: { text, confidence, langs, alternatives },
      shownTexts: undefined,
      water,
    }),
  );
}

/* ---------- O aplikacji ---------- */

function about() {
  screen(`
      <div class="about">
      <h2 class="h">${esc(t('about_h'))}</h2>
      <p>${esc(t('about_p1'))}</p>
      <h3>${esc(t('about_h2'))}</h3>
      <ul><li>${esc(t('about_l1'))}</li><li>${esc(t('about_l2'))}</li><li>${esc(t('about_l3'))}</li><li>${esc(t('about_l4'))}</li></ul>
      ${formulaHtml(uiLang())}
      <h3>${esc(t('about_h3'))}</h3><p>${esc(t('about_p3'))}</p>
      <h3>${esc(ti('ins_h'))}</h3><p>${esc(ti('about_l3'))}</p><p>${esc(ti('about_p3'))}</p>
      <h3>${esc(t('about_h7'))}</h3><p>${esc(t('about_p7'))}</p>
      <h3>${esc(t('about_h4'))}</h3><p>${esc(t('about_p4'))} <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">openfoodfacts.org</a> · <a href="https://world.openbeautyfacts.org" target="_blank" rel="noopener">openbeautyfacts.org</a> · <a href="https://world.openproductsfacts.org" target="_blank" rel="noopener">openproductsfacts.org</a></p>
      <h3>${esc(t('about_h5'))}</h3><p>${esc(t('about_p5'))}</p>
      <h3>${esc(t('about_h6'))}</h3><p>${esc(t('about_p6'))}</p>
      <p class="fineprint">${esc(t('about_verified', { d: VERIFIED, n: DATA.entries.length }))}</p>
      <p class="fineprint">${esc(t('version'))} ${APP_VERSION} · ${esc(t('about_merged'))}</p>
      <button class="btn secondary" id="back">${esc(t('back'))}</button>
      </div>`);
  $('#back').onclick = () => go(() => home());
}

/* ---------- start, Service Worker, aktualizacje ---------- */

initUiLang();
go(() => home());

function showUpdateBanner() {
  if (document.getElementById('update-banner')) return;
  const b = document.createElement('div');
  b.id = 'update-banner';
  b.className = 'update-banner';
  b.innerHTML = `<span>${esc(t('updateReady'))}</span><button>${esc(t('updateBtn'))}</button>`;
  b.querySelector('button')!.onclick = () => location.reload();
  document.body.appendChild(b);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showUpdateBanner();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

// Wejście diagnostyczne dla testów automatycznych (tylko z ?debug w adresie)
if (new URLSearchParams(location.search).has('debug')) {
  void Promise.all([import('./ocr'), import('./detector'), import('./core/scanner'), import('./off'), import('./langs'), import('./insect/detector')]).then(
    ([ocr, det, sc, off, langs, insect]) => {
      (window as unknown as Record<string, unknown>).__toxinScanner = { ...ocr, ...det, ...sc, ...off, ...langs, resolveChoice, insect };
    },
  );
}
