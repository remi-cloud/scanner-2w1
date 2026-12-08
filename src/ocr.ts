/**
 * OCR po stronie klienta (Tesseract.js, LSTM) z przygotowaniem obrazu:
 * orientacja EXIF → kadr → prostowanie → skala (litery ≥ ~30 px) → odcienie szarości → rozciągnięcie kontrastu →
 * binaryzacja lokalna (Sauvola / Otsu na kafelkach) → ewentualna inwersja (jasny tekst na ciemnym).
 * Dla każdego wariantu obrazu rozpoznawanie w trybach PSM 6 i 4; wybierany jest lepszy wynik.
 * Dane językowe są hostowane na tej samej domenie i ładowane leniwie (Service Worker + IndexedDB je zapamiętują).
 */
import {
  chooseScale, estimateSkew, flatField, glyphHeight, histogram, invert, needsInversion, otsuTiles, sauvola, stretchContrast, toGray,
} from './imageproc';
import { autoLangs, OCR_LANG_CODES, OCR_LANGS, PRESETS } from './langs';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

export interface OcrCandidate {
  text: string;
  confidence: number;
  score: number;
  variant: string;
  psm: string;
  langs: string[];
}

export interface OcrResult {
  text: string;
  /** średnia pewność rozpoznania 0–100 (ważona długością słów) */
  confidence: number;
  langs: string[];
  variant: string;
  psm: string;
  /** pozostałe warianty o sensownej pewności – analizowane dodatkowo, by nie przeoczyć substancji z listy */
  alternatives: OcrCandidate[];
  /** wszystkie próby (diagnostyka) */
  candidates: OcrCandidate[];
  info: PrepInfo;
  ms: number;
}

export interface PrepInfo {
  scale: number;
  /** typowa wysokość znaku w obrazie źródłowym (px) */
  lineHeightSrc: number;
  skewDeg: number;
  inverted: boolean;
  width: number;
  height: number;
}

export type Progress = (key: ProgressKey, fraction: number, extra?: string) => void;
export type ProgressKey = 'prepare' | 'engine' | 'lang' | 'read' | 'variant';

/* ---------- ładowanie zdjęcia (z orientacją EXIF) ---------- */

export async function loadImage(blob: Blob): Promise<LoadedImage> {
  try {
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close?.() };
  } catch {
    /* starsze przeglądarki: <img> też stosuje orientację EXIF */
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Obrót obrazu o 90° wielokrotność (dla przycisku „obróć” w kroku kadrowania). */
export function rotateImage(img: LoadedImage, quarterTurns: number): LoadedImage {
  const q = ((quarterTurns % 4) + 4) % 4;
  if (!q) return img;
  const swap = q % 2 === 1;
  const c = document.createElement('canvas');
  c.width = swap ? img.height : img.width;
  c.height = swap ? img.width : img.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((q * Math.PI) / 2);
  ctx.drawImage(img.source, -img.width / 2, -img.height / 2);
  return { source: c, width: c.width, height: c.height, close: () => {} };
}

/* ---------- przygotowanie obrazu ---------- */

/** docelowa wysokość typowego znaku po przeskalowaniu (px) – dla LSTM Tesseract najlepsze są znaki ≥ ~20 px */
const TARGET_GLYPH_HEIGHT = 20;

function drawCrop(img: LoadedImage, crop: Rect, scale: number, skewDeg: number, bgGray: number): HTMLCanvasElement {
  const cw = Math.max(8, Math.round(crop.w * scale));
  const ch = Math.max(8, Math.round(crop.h * scale));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = `rgb(${bgGray},${bgGray},${bgGray})`;
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (skewDeg) {
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((-skewDeg * Math.PI) / 180);
    ctx.drawImage(img.source, crop.x, crop.y, crop.w, crop.h, -cw / 2, -ch / 2, cw, ch);
  } else {
    ctx.drawImage(img.source, crop.x, crop.y, crop.w, crop.h, 0, 0, cw, ch);
  }
  return c;
}

function grayOf(c: HTMLCanvasElement): Uint8Array {
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return toGray(d.data, c.width, c.height);
}

function canvasFromGray(g: Uint8Array, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const id = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    id.data[j] = id.data[j + 1] = id.data[j + 2] = g[i];
    id.data[j + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return c;
}

export interface Prepared {
  info: PrepInfo;
  /** kolejne warianty obrazu (tworzone leniwie, żeby oszczędzać pamięć) */
  variants: { name: string; make: () => HTMLCanvasElement }[];
}

export interface PrepOptions {
  targetLineHeight?: number;
  deskew?: boolean;
  /** 'auto' | true | false */
  invert?: 'auto' | boolean;
}

export function prepareImage(img: LoadedImage, crop: Rect, opts: PrepOptions = {}): Prepared {
  const target = opts.targetLineHeight ?? TARGET_GLYPH_HEIGHT;
  // 1) wstępny, mały podgląd – do oceny inwersji, pochylenia i wysokości wiersza
  const sp = Math.min(1, 2000 / Math.max(crop.w, crop.h));
  let pre = drawCrop(img, crop, sp, 0, 255);
  let g0 = grayOf(pre);
  const inv = opts.invert === undefined || opts.invert === 'auto' ? needsInversion(g0) : opts.invert;
  if (inv) g0 = invert(g0);
  const bg = Math.round(histogramMedian(g0));
  // binaryzacja lokalna podglądu (odporna na odblaski i cienie) – do pomiaru pochylenia i odstępu wierszy
  const winPre = 21;
  const bin0 = sauvola(g0, pre.width, pre.height, winPre, 0.3);
  const skew = opts.deskew === false ? 0 : estimateSkew(bin0, pre.width, pre.height, 10);
  let bin1 = bin0;
  if (skew) {
    pre = drawCrop(img, crop, sp, skew, inv ? 255 - bg : bg);
    let gr = grayOf(pre);
    if (inv) gr = invert(gr);
    bin1 = sauvola(gr, pre.width, pre.height, winPre, 0.3);
  }
  const lineHPre = glyphHeight(bin1, pre.width, pre.height);
  const lineHSrc = lineHPre > 0 ? lineHPre / sp : 0;
  // przy braku wykrytych wierszy: ok. 2400 px po dłuższym boku
  const scale = lineHSrc > 0 ? chooseScale(lineHSrc, crop.w, crop.h, target) : chooseScale(0, crop.w, crop.h) * Math.min(2, 2400 / Math.max(crop.w, crop.h));
  const info: PrepInfo = { scale, lineHeightSrc: lineHSrc, skewDeg: skew, inverted: inv, width: 0, height: 0 };

  let cache: { g: Uint8Array; w: number; h: number } | null = null;
  const base = () => {
    if (cache) return cache;
    const c = drawCrop(img, crop, scale, skew, inv ? 255 - bg : bg);
    let g = grayOf(c);
    if (inv) g = invert(g);
    g = stretchContrast(g);
    cache = { g, w: c.width, h: c.height };
    info.width = c.width;
    info.height = c.height;
    return cache;
  };
  const lineHFinal = Math.max(14, lineHSrc > 0 ? lineHSrc * scale : target);
  const odd = (n: number) => (Math.round(n) % 2 ? Math.round(n) : Math.round(n) + 1);
  const variants = [
    {
      name: 'kontrast',
      make: () => {
        const { g, w, h } = base();
        return canvasFromGray(g, w, h);
      },
    },
    {
      name: 'wyrownane',
      make: () => {
        const { g, w, h } = base();
        return canvasFromGray(stretchContrast(flatField(g, w, h, Math.round(lineHFinal * 2.5))), w, h);
      },
    },
    {
      name: 'sauvola',
      make: () => {
        const { g, w, h } = base();
        return canvasFromGray(sauvola(g, w, h, odd(lineHFinal * 3.5), 0.22), w, h);
      },
    },
    {
      name: 'otsu',
      make: () => {
        const { g, w, h } = base();
        return canvasFromGray(otsuTiles(g, w, h, Math.round(lineHFinal * 10)), w, h);
      },
    },
  ];
  return { info, variants };
}

function histogramMedian(g: Uint8Array): number {
  const h = histogram(g);
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += h[i];
    if (acc >= g.length / 2) return i;
  }
  return 255;
}

/* ---------- silnik Tesseract ---------- */

type Worker = import('tesseract.js').Worker;
let worker: Worker | null = null;
let workerLangs = '';
let workerPromise: Promise<Worker> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let progressCb: ((status: string, progress: number) => void) | null = null;

function base(path: string): string {
  return new URL(path, document.baseURI).href;
}

function loggerFn(m: { status: string; progress: number }) {
  progressCb?.(m.status, m.progress ?? 0);
}

function touchIdle() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    worker?.terminate();
    worker = null;
    workerPromise = null;
    workerLangs = '';
  }, 120_000);
}

async function ensureWorker(langs: string[], onProgress: Progress): Promise<Worker> {
  const key = langs.join('+');
  if (idleTimer) clearTimeout(idleTimer);
  progressCb = (status, p) => {
    if (/language/.test(status)) onProgress('lang', p, key);
    else if (/core|initializing/.test(status)) onProgress('engine', p);
  };
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      const w = await createWorker(langs, 1, {
        workerPath: base('tesseract/worker.min.js'),
        corePath: base('tesseract/'),
        langPath: base('tessdata'),
        logger: loggerFn,
      });
      workerLangs = key;
      return w;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  const w = await workerPromise;
  if (workerLangs !== key) {
    await w.reinitialize(langs.join('+'));
    workerLangs = key;
  }
  worker = w;
  return w;
}

interface WordInfo {
  text: string;
  confidence: number;
}

function flattenWords(data: { blocks?: unknown }): WordInfo[] {
  const out: WordInfo[] = [];
  const blocks = (data.blocks ?? []) as { paragraphs?: { lines?: { words?: WordInfo[] }[] }[] }[];
  for (const b of blocks) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) for (const w of l.words ?? []) out.push(w);
  return out;
}

/** Porządkuje tekst z OCR: sklejanie dzielenia wyrazów, spacje między znakami CJK/tajskimi, zwijanie białych znaków. */
export function cleanOcrText(raw: string): string {
  const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\u30FC\\u3005';
  return raw
    .replace(/(\p{L})[-\u00AD]\s*\n\s*(\p{L})/gu, '$1$2')
    .replace(new RegExp(`(?<=[${CJK}])[ \\t]+(?=[${CJK}])`, 'gu'), '')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function runOnce(
  w: Worker,
  canvas: HTMLCanvasElement,
  psm: '6' | '4' | '3',
  langs: string[],
): Promise<{ text: string; confidence: number; score: number }> {
  const cjk = langs.some((l) => /^(chi_|jpn|kor|tha)/.test(l));
  await w.setParameters({
    tessedit_pageseg_mode: psm as never,
    preserve_interword_spaces: cjk ? '0' : '1',
    user_defined_dpi: '300',
  });
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  const words = flattenWords(data as { blocks?: unknown }).filter((x) => x.text.trim());
  let conf = data.confidence;
  let score = 0;
  if (words.length) {
    let num = 0;
    let den = 0;
    for (const x of words) {
      const len = Math.max(1, x.text.trim().length);
      num += x.confidence * len;
      den += len;
      score += Math.pow(x.confidence / 100, 3) * len; // słowa o niskiej pewności prawie nie liczą się (odrzuca długi „śmieciowy” odczyt)
    }
    conf = num / den;
  }
  return { text: cleanOcrText(data.text), confidence: Math.round(conf), score };
}

/* ---------- wybór języków ---------- */

export const LANG_CHOICE_KEY = 'produkty.ocrLang';

/** Wybór → lista kodów Tesseract. `choice`: „auto”, kod języka albo „preset:<id>”. */
export function resolveChoice(choice: string, browserLangs: readonly string[]): string[] {
  if (choice === 'auto') return autoLangs(browserLangs);
  if (choice.startsWith('preset:')) {
    const p = PRESETS.find((x) => x.id === choice.slice(7));
    if (p) return p.codes;
  }
  if (OCR_LANG_CODES.has(choice)) return choice === 'eng' ? ['eng'] : [choice, 'eng'];
  return autoLangs(browserLangs);
}

export function langLabel(codes: string[]): string {
  return codes.map((c) => OCR_LANGS.find((l) => l.code === c)?.name ?? c).join(' + ');
}

/* ---------- główne wejście ---------- */

export interface RecognizeOptions {
  choice: string;
  browserLangs: readonly string[];
  /** poprzedni (jawnie wybrany) wybór – próbowany dodatkowo, gdy w trybie auto pewność jest niska */
  previousChoice?: string | null;
  onProgress: Progress;
  prep?: PrepOptions;
  /** tylko diagnostyka / benchmark */
  variantsFilter?: string[];
  psmList?: ('6' | '4')[];
  noEarlyStop?: boolean;
}

const GOOD = 72;
const OK_FOR_ALT = 50;

export async function recognizeImage(img: LoadedImage, crop: Rect, opts: RecognizeOptions): Promise<OcrResult> {
  const t0 = performance.now();
  opts.onProgress('prepare', 0);
  const prepared = prepareImage(img, crop, opts.prep);
  const candidates: OcrCandidate[] = [];

  const passes: string[][] = [resolveChoice(opts.choice, opts.browserLangs)];
  const tryPass = async (langs: string[]) => {
    const w = await ensureWorker(langs, opts.onProgress);
    const vs = prepared.variants.filter((v) => !opts.variantsFilter || opts.variantsFilter.includes(v.name));
    const psms = opts.psmList ?? (['6', '4'] as const);
    const canvases = new Map<string, HTMLCanvasElement>();
    const total = vs.length + 1;
    let done = 0;
    const run = async (name: string, make: () => HTMLCanvasElement, psm: '6' | '4') => {
      let canvas = canvases.get(name);
      if (!canvas) {
        canvas = make();
        canvases.set(name, canvas);
      }
      opts.onProgress('variant', done / total, `${name} · PSM ${psm}`);
      progressCb = (status, p) => {
        if (/recognizing/.test(status)) opts.onProgress('read', (done + p) / total, `${name} · PSM ${psm}`);
      };
      const r = await runOnce(w, canvas, psm, langs);
      done++;
      const cand = { ...r, variant: name, psm, langs };
      candidates.push(cand);
      return cand;
    };
    // etap 1: każdy wariant obrazu w trybie PSM 6 (jeden blok tekstu); wcześniejsze zakończenie przy dobrej pewności
    for (const v of vs) {
      const r = await run(v.name, v.make, psms[0]);
      if (!opts.noEarlyStop && r.confidence >= GOOD && r.text.length > 40) {
        touchIdle();
        return;
      }
    }
    // etap 2: PSM 4 (jedna kolumna) tylko dla najlepszego wariantu, gdy odczyt wciąż niepewny
    const best1 = pickBest(candidates.filter((c) => c.langs.join('+') === langs.join('+')));
    if (psms.includes('4') && best1 && best1.confidence < 62) {
      const v = vs.find((x) => x.name === best1.variant)!;
      await run(v.name, v.make, '4');
    }
    touchIdle();
  };

  await tryPass(passes[0]);
  let best = pickBest(candidates);
  if (opts.choice === 'auto' && best.confidence < 60 && opts.previousChoice && opts.previousChoice !== 'auto') {
    const prev = resolveChoice(opts.previousChoice, opts.browserLangs);
    if (prev.join('+') !== passes[0].join('+')) {
      await tryPass(prev);
      best = pickBest(candidates);
    }
  }
  const alternatives = candidates
    .filter((c) => c !== best && c.confidence >= OK_FOR_ALT && c.text.trim() && c.text !== best.text)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  opts.onProgress('read', 1);
  return {
    text: best.text,
    confidence: best.confidence,
    langs: best.langs,
    variant: best.variant,
    psm: best.psm,
    alternatives,
    candidates,
    info: prepared.info,
    ms: Math.round(performance.now() - t0),
  };
}

/**
 * Wybór najlepszego odczytu: najwyższa średnia pewność wśród odczytów nie krótszych niż 60% mediany długości
 * (odrzuca warianty, które „zgubiły” tekst); „śmieciowe” warianty mają niską pewność. PSM 4 musi być wyraźnie lepszy
 * (może mieszać kolejność akapitów).
 */
function pickBest(c: OcrCandidate[]): OcrCandidate {
  const lens = c.map((x) => x.text.length).sort((a, b) => a - b);
  const med = lens[Math.floor(lens.length / 2)] ?? 0;
  const pool = c.filter((x) => x.text.length >= med * 0.6);
  const eff = (x: OcrCandidate) => x.confidence - (x.psm === '4' ? 4 : 0);
  return [...(pool.length ? pool : c)].sort((a, b) => eff(b) - eff(a) || b.score - a.score)[0];
}

/** Zwalnia silnik (np. po wyjściu z ekranu OCR). */
export async function releaseOcr() {
  if (idleTimer) clearTimeout(idleTimer);
  await worker?.terminate();
  worker = null;
  workerPromise = null;
  workerLangs = '';
}

/** Diagnostyka: wynik „surowy” – kadr zmniejszony/zwiększony tylko do ~2400 px, bez żadnej obróbki. */
export function rawCanvas(img: LoadedImage, crop: Rect): HTMLCanvasElement {
  const s = Math.min(2, 2400 / Math.max(crop.w, crop.h));
  return drawCrop(img, crop, s, 0, 255);
}

/** Diagnostyka: poprzedni sposób przygotowania obrazu (skala + szarość + rozciągnięcie kontrastu). */
export function legacyCanvas(img: LoadedImage, crop: Rect): HTMLCanvasElement {
  const longSide = Math.max(crop.w, crop.h);
  let s = Math.min(1, 2400 / longSide);
  if (longSide < 1400) s = Math.min(2, 1400 / longSide);
  const c = drawCrop(img, crop, s, 0, 255);
  const g = stretchContrast(grayOf(c), 0.02, 0.02);
  return canvasFromGray(g, c.width, c.height);
}

export async function recognizeCanvas(
  canvas: HTMLCanvasElement,
  langs: string[],
  psm: '6' | '4' | '3',
  onProgress: Progress = () => {},
) {
  const w = await ensureWorker(langs, onProgress);
  const r = await runOnce(w, canvas, psm, langs);
  touchIdle();
  return r;
}
