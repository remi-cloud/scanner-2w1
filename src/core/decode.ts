/**
 * Dekodowanie kodów z obrazu w skali szarości (wspólne dla kamery, zdjęcia i testów w Node).
 * Wszystkie formaty obsługiwane przez ZXing: EAN-13/8, UPC-A/E, ITF (ITF-14), Code 128 (GS1-128), Code 39, Code 93,
 * Codabar, GS1 DataBar (RSS-14, Expanded), QR, Data Matrix, Aztec, PDF417.
 * Strategie na puszki / błyszczące opakowania: TRY_HARDER, dwa binaryzatory, obraz odwrócony (jasne kreski na ciemnym),
 * wąski poziomy pas przez środek (mniej zniekształceń krzywizny), obrót o 90°, kontrast lokalny (wyrównanie odblasku).
 */
import {
  BarcodeFormat, BinaryBitmap, DecodeHintType, GlobalHistogramBinarizer, HybridBinarizer, InvertedLuminanceSource,
  MultiFormatReader, RGBLuminanceSource, type LuminanceSource, type Result,
} from '@zxing/library';
import { normalizeScan, type Gtin } from './gtin';

export const ALL_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.ITF,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.CODABAR,
  BarcodeFormat.RSS_14, BarcodeFormat.RSS_EXPANDED, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.AZTEC, BarcodeFormat.PDF_417,
];
/** Nazwy formatów w BarcodeDetector (Chrome/Android) – Safari na iOS go nie ma. */
export const NATIVE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'code_128', 'code_39', 'code_93', 'codabar', 'qr_code', 'data_matrix', 'aztec', 'pdf417'];

export interface Decoded {
  text: string;
  format: string;
  gtin: Gtin | null;
  strategy: string;
}

let reader: MultiFormatReader | null = null;
let reader1D: MultiFormatReader | null = null;
function getReader(onlyLinear = false): MultiFormatReader {
  if (onlyLinear) {
    if (!reader1D) {
      reader1D = new MultiFormatReader();
      const h = new Map();
      h.set(DecodeHintType.POSSIBLE_FORMATS, ALL_FORMATS.filter((f) => ![BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.AZTEC, BarcodeFormat.PDF_417].includes(f)));
      h.set(DecodeHintType.TRY_HARDER, true);
      reader1D.setHints(h);
    }
    return reader1D;
  }
  if (!reader) {
    reader = new MultiFormatReader();
    const h = new Map();
    h.set(DecodeHintType.POSSIBLE_FORMATS, ALL_FORMATS);
    h.set(DecodeHintType.TRY_HARDER, true);
    reader.setHints(h);
  }
  return reader;
}

export function formatName(f: BarcodeFormat | string): string {
  return typeof f === 'string' ? f.toUpperCase() : BarcodeFormat[f];
}

/** Czy odczyt jest wiarygodny: kody produktu tylko z poprawną sumą GS1; inne formaty – niepusty tekst. */
export function acceptable(text: string, format: string): boolean {
  if (!text) return false;
  const linearNoCheck = ['CODE_39', 'CODABAR', 'ITF', 'CODE_93', 'CODE_128'].includes(format);
  const g = normalizeScan(text, format);
  if (['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'RSS_14'].includes(format)) return g !== null;
  // formaty bez obowiązkowej sumy kontrolnej (Code 39, Codabar) łatwo „widzą” kod w szumie – wymagamy co najmniej 4 znaków
  if (linearNoCheck && !g) return text.length >= 4;
  return true;
}

function tryDecode(src: LuminanceSource, onlyLinear: boolean): Result | null {
  const r = getReader(onlyLinear);
  for (const B of [HybridBinarizer, GlobalHistogramBinarizer]) {
    try {
      return r.decode(new BinaryBitmap(new B(src)));
    } catch {
      /* NotFound / Checksum / Format – próbujemy dalej */
    } finally {
      r.reset();
    }
  }
  return null;
}

/** Wycina prostokąt z obrazu luminancji. */
export function cropLuma(luma: Uint8ClampedArray, w: number, x: number, y: number, cw: number, ch: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cw * ch);
  for (let r = 0; r < ch; r++) out.set(luma.subarray((y + r) * w + x, (y + r) * w + x + cw), r * cw);
  return out;
}

/** Obrót o 90° w prawo. */
export function rotate90(luma: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = luma[y * w + x];
  return out;
}

/**
 * Wyrównanie odblasku: każdy piksel względem lokalnego średniego tła (okno ~1/16 szerokości), z rozciągnięciem kontrastu.
 * Jasna plama odbicia na puszce przestaje „zjadać” kreski.
 */
export function flattenGlare(luma: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const r = Math.max(4, Math.round(Math.min(w, h) / 16));
  // całka obrazu
  const ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += luma[y * w + x];
      ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const area = (y1 - y0) * (x1 - x0);
      const s = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
      const mean = s / area;
      const v = 128 + (luma[y * w + x] - mean) * 2.2;
      out[y * w + x] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  return out;
}

export interface Strategy {
  name: string;
  run: (luma: Uint8ClampedArray, w: number, h: number) => { luma: Uint8ClampedArray; w: number; h: number };
  invert?: boolean;
  onlyLinear?: boolean;
}

const id = (luma: Uint8ClampedArray, w: number, h: number) => ({ luma, w, h });
const strip = (frac: number) => (luma: Uint8ClampedArray, w: number, h: number) => {
  const ch = Math.max(8, Math.round(h * frac));
  const y = Math.round((h - ch) / 2);
  return { luma: cropLuma(luma, w, 0, y, w, ch), w, h: ch };
};

/** Kolejność strategii (pętla kamery bierze po jednej na klatkę, zdjęcie – wszystkie). */
export const STRATEGIES: Strategy[] = [
  { name: 'full', run: id },
  { name: 'strip-middle', run: strip(0.22), onlyLinear: true },
  { name: 'glare-flat', run: (l, w, h) => ({ luma: flattenGlare(l, w, h), w, h }) },
  { name: 'inverted', run: id, invert: true },
  { name: 'strip-narrow', run: strip(0.1), onlyLinear: true },
  { name: 'rot90', run: (l, w, h) => ({ luma: rotate90(l, w, h), w: h, h: w }) },
  { name: 'glare-strip', run: (l, w, h) => { const s = strip(0.3)(l, w, h); return { luma: flattenGlare(s.luma, s.w, s.h), w: s.w, h: s.h }; }, onlyLinear: true },
  { name: 'inverted-glare', run: (l, w, h) => ({ luma: flattenGlare(l, w, h), w, h }), invert: true },
];

export function decodeWith(luma: Uint8ClampedArray, w: number, h: number, s: Strategy): Decoded | null {
  const img = s.run(luma, w, h);
  let src: LuminanceSource = new RGBLuminanceSource(img.luma, img.w, img.h);
  if (s.invert) src = new InvertedLuminanceSource(src);
  const res = tryDecode(src, !!s.onlyLinear);
  if (!res) return null;
  const format = formatName(res.getBarcodeFormat());
  const text = res.getText();
  if (!acceptable(text, format)) return null;
  return { text, format, gtin: normalizeScan(text, format), strategy: s.name };
}

/** Próbuje wszystkich strategii po kolei (zdjęcie / testy). */
export function decodeLuma(luma: Uint8ClampedArray, w: number, h: number, strategies: Strategy[] = STRATEGIES): Decoded | null {
  for (const s of strategies) {
    const d = decodeWith(luma, w, h, s);
    if (d) return d;
  }
  return null;
}

/** RGBA → luminancja (BT.601). */
export function rgbaToLuma(d: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}
