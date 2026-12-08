/**
 * Drugi silnik: zxing-cpp skompilowany do WebAssembly (pakiet zxing-wasm, MIT / Apache-2.0). Lepiej niż ZXing-JS czyta
 * UPC-E, GS1 DataBar (także Expanded), Code 93 i kody na krzywych/błyszczących powierzchniach; działa w Safari na iOS.
 * Plik .wasm jest serwowany z naszej domeny (nie z CDN) i trafia do pamięci offline. Gdy się nie wczyta – zostaje ZXing-JS.
 */
import { prepareZXingModule, readBarcodes, type ReadResult, type ReaderOptions } from 'zxing-wasm/reader';
import { normalizeScan } from './gtin';
import type { Decoded } from './decode';

let configured = false;
let failed = false;

/** Wskazuje lokalny plik zxing_reader.wasm (w przeglądarce: URL z Vite; w Node: ścieżka do pliku). */
export function setWasmLocation(url: string) {
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? url : prefix + path) },
    fireImmediately: false,
  } as never);
  configured = true;
}

/** Node/testy: podaj bajty pliku .wasm bezpośrednio (bez sieci). */
export function setWasmBinary(bin: ArrayBuffer | Uint8Array) {
  prepareZXingModule({ overrides: { wasmBinary: bin }, fireImmediately: false } as never);
  configured = true;
}

const FORMAT_MAP: Record<string, string> = {
  EAN13: 'EAN_13', EAN8: 'EAN_8', UPCA: 'UPC_A', UPCE: 'UPC_E', ITF: 'ITF', ITF14: 'ITF', Code128: 'CODE_128', Code39: 'CODE_39',
  Code93: 'CODE_93', Codabar: 'CODABAR', DataBar: 'RSS_14', DataBarOmni: 'RSS_14', DataBarStk: 'RSS_14', DataBarStkOmni: 'RSS_14',
  DataBarLtd: 'RSS_14', DataBarExp: 'RSS_EXPANDED', DataBarExpanded: 'RSS_EXPANDED', DataBarExpStk: 'RSS_EXPANDED', QRCode: 'QR_CODE',
  MicroQRCode: 'QR_CODE', DataMatrix: 'DATA_MATRIX', Aztec: 'AZTEC', PDF417: 'PDF_417',
};

const OPTS: ReaderOptions = { tryHarder: true, tryInvert: true, tryRotate: true, tryDownscale: true, maxNumberOfSymbols: 4 };

export function wasmToDecoded(r: Pick<ReadResult, 'format' | 'text'>): Decoded {
  const format = FORMAT_MAP[r.format] ?? String(r.format).toUpperCase();
  return { text: r.text, format, gtin: normalizeScan(r.text, format), strategy: 'wasm' };
}

/** Czyta kod z RGBA. null = brak kodu albo silnik niedostępny. Pierwszeństwo mają kody z numerem GTIN. */
export async function decodeRgbaWasm(data: Uint8ClampedArray, width: number, height: number): Promise<Decoded | null> {
  if (failed) return null;
  try {
    void configured;
    const res = await readBarcodes({ data, width, height, colorSpace: 'srgb' } as ImageData, OPTS);
    const ok = res.filter((r) => r.isValid && r.text);
    if (!ok.length) return null;
    const all = ok.map(wasmToDecoded);
    return all.find((d) => d.gtin) ?? all[0];
  } catch {
    failed = true; // np. brak WebAssembly – dalej tylko ZXing-JS
    return null;
  }
}

/** Oba silniki po kolei: zxing-cpp (WASM), potem ZXing-JS ze wszystkimi strategiami „na puszki”. */
export async function decodeRgbaAll(data: Uint8ClampedArray, width: number, height: number): Promise<Decoded | null> {
  const w = await decodeRgbaWasm(data, width, height);
  if (w) return w;
  const { decodeLuma, rgbaToLuma } = await import('./decode');
  return decodeLuma(rgbaToLuma(data, width, height), width, height);
}
