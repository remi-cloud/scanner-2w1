/**
 * Skanowanie kodów kreskowych (EAN-13 / EAN-8 / UPC-A) – nastawione na iPhone’a (Safari bez BarcodeDetector):
 *  - własna pętla odczytu na strumieniu z tylnego aparatu (1920×1080, ciągły autofokus gdy dostępny),
 *  - odczyt z kadru wskazanego ramką (pełna rozdzielczość) naprzemiennie z całym kadrem i obrotem o 90°,
 *  - ZXing z TRY_HARDER na własnym źródle luminancji,
 *  - kod jest akceptowany po poprawnej sumie kontrolnej GS1 (przy ZXing – po dwóch zgodnych odczytach),
 *  - odczyt z pojedynczego zdjęcia kodu (wiele skal, pasów i obrotów) jako zapasowa ścieżka.
 */
import { gs1CheckDigitValid } from './off';
import { loadImage } from './ocr';

export interface ScanHandle {
  stop(): void;
  engine: 'BarcodeDetector' | 'ZXing';
  /** null gdy latarka niedostępna (iOS Safari) */
  setTorch: ((on: boolean) => Promise<void>) | null;
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare const BarcodeDetector: {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

export const FORMATS = ['ean_13', 'ean_8', 'upc_a'];

export function plausible(code: string): boolean {
  return [8, 12, 13].includes(code.length) && gs1CheckDigitValid(code);
}

export type CameraErrorKind = 'insecure' | 'denied' | 'notfound' | 'busy' | 'other';

export function cameraErrorKind(e: unknown): CameraErrorKind {
  const name = (e as { name?: string })?.name ?? '';
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return 'insecure';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'notfound';
  if (name === 'NotReadableError') return 'busy';
  return 'other';
}

/* ---------- dekodery ---------- */

type ZX = typeof import('@zxing/library');
let zxPromise: Promise<{ lib: ZX; reader: import('@zxing/library').MultiFormatReader }> | null = null;

function getZx() {
  if (!zxPromise) {
    zxPromise = import('@zxing/library').then((lib) => {
      const hints = new Map();
      hints.set(lib.DecodeHintType.POSSIBLE_FORMATS, [lib.BarcodeFormat.EAN_13, lib.BarcodeFormat.EAN_8, lib.BarcodeFormat.UPC_A]);
      hints.set(lib.DecodeHintType.TRY_HARDER, true);
      const reader = new lib.MultiFormatReader();
      reader.setHints(hints);
      return { lib, reader };
    });
  }
  return zxPromise;
}

async function nativeDetector(): Promise<NativeDetector | null> {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const supported = (await BarcodeDetector.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.length ? new BarcodeDetector({ formats }) : null;
  } catch {
    return null;
  }
}

function lumaOf(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8ClampedArray {
  const d = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}

/** Odczyt kodu z płótna przez ZXing (TRY_HARDER obejmuje obrót o 90° i odbicia). */
async function zxDecodeCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  const { lib, reader } = await getZx();
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const luma = lumaOf(ctx, canvas.width, canvas.height);
  const src = new lib.RGBLuminanceSource(luma, canvas.width, canvas.height);
  for (const Binarizer of [lib.HybridBinarizer, lib.GlobalHistogramBinarizer]) {
    try {
      const res = reader.decode(new lib.BinaryBitmap(new Binarizer(src)));
      const t = res.getText();
      if (plausible(t)) return t;
    } catch {
      /* NotFound – próbujemy dalej */
    }
  }
  return null;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------- skaner z kamery ---------- */

const VIDEO: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  frameRate: { ideal: 30 },
};

export async function startScan(video: HTMLVideoElement, onCode: (code: string) => void): Promise<ScanHandle> {
  video.setAttribute('playsinline', 'true');
  video.setAttribute('webkit-playsinline', 'true');
  video.muted = true;
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no-camera'), { name: 'NotSupported' });

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: VIDEO });
  } catch (e) {
    const n = (e as { name?: string }).name;
    if (n === 'OverconstrainedError') stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    else throw e;
  }
  const track = stream.getVideoTracks()[0];
  // ciągły autofokus / ekspozycja tam, gdzie przeglądarka na to pozwala (Chrome/Android; Safari ignoruje)
  const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
  try {
    const adv: Record<string, unknown>[] = [];
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) adv.push({ exposureMode: 'continuous' });
    if (adv.length) await track.applyConstraints({ advanced: adv } as MediaTrackConstraints);
  } catch {
    /* ignoruj */
  }
  video.srcObject = stream;
  await video.play();

  const native = await nativeDetector();
  const engine: ScanHandle['engine'] = native ? 'BarcodeDetector' : 'ZXing';
  let running = true;
  let busy = false;
  let step = 0;
  let lastCode = '';
  let lastTime = 0;
  const work = makeCanvas(10, 10);
  const wctx = work.getContext('2d', { willReadFrequently: true })!;

  const accept = (code: string): boolean => {
    if (!running) return false;
    // BarcodeDetector jest wiarygodny; ZXing – wymagamy dwóch zgodnych odczytów w 2,5 s
    const now = performance.now();
    const ok = engine === 'BarcodeDetector' || (code === lastCode && now - lastTime < 2500);
    lastCode = code;
    lastTime = now;
    if (!ok) return false;
    running = false;
    onCode(code);
    return true;
  };

  const tick = async () => {
    if (!running) return;
    if (!busy && video.readyState >= 2 && video.videoWidth) {
      busy = true;
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        // strategie na przemian: ramka (pełna rozdzielczość), cały kadr, ramka szeroka
        const mode = step++ % 4;
        let sx = 0, sy = 0, sw = vw, sh = vh;
        if (mode === 0 || mode === 2) {
          // środek kadru (tam jest ramka); mode 2 – szerszy pas
          sw = vw * (mode === 0 ? 0.8 : 0.95);
          sh = vh * (mode === 0 ? 0.4 : 0.6);
          sx = (vw - sw) / 2;
          sy = (vh - sh) / 2;
        }
        const scale = Math.min(1, 1600 / sw);
        work.width = Math.round(sw * scale);
        work.height = Math.round(sh * scale);
        wctx.drawImage(video, sx, sy, sw, sh, 0, 0, work.width, work.height);
        let code: string | null = null;
        if (native) {
          const found = await native.detect(work);
          code = found.map((f) => f.rawValue).find(plausible) ?? null;
        } else {
          code = await zxDecodeCanvas(work);
        }
        if (code) accept(code);
      } catch {
        /* pojedyncza nieudana klatka */
      } finally {
        busy = false;
      }
    }
    if (running) setTimeout(tick, 60);
  };
  setTimeout(tick, 200);

  let torchOn = false;
  const setTorch = caps.torch
    ? async (on: boolean) => {
        torchOn = on;
        await track.applyConstraints({ advanced: [{ torch: torchOn } as never] });
      }
    : null;

  return {
    engine,
    setTorch,
    stop() {
      running = false;
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    },
  };
}

/* ---------- odczyt kodu z pojedynczego zdjęcia ---------- */

/**
 * Szuka kodu kreskowego na zdjęciu: najpierw natywny BarcodeDetector, potem ZXing na wielu skalach,
 * pasach i obrotach. Ogranicza się do ~8 s.
 */
export async function decodeBarcodeFromImage(file: Blob, deadlineMs = 8000): Promise<string | null> {
  const t0 = performance.now();
  const img = await loadImage(file);
  try {
    const native = await nativeDetector();
    const W = img.width;
    const H = img.height;
    const tryCanvas = async (c: HTMLCanvasElement): Promise<string | null> => {
      if (native) {
        try {
          const f = await native.detect(c);
          const hit = f.map((x) => x.rawValue).find(plausible);
          if (hit) return hit;
        } catch {
          /* dalej ZXing */
        }
      }
      return zxDecodeCanvas(c);
    };
    const draw = (sx: number, sy: number, sw: number, sh: number, outW: number, rot = 0): HTMLCanvasElement => {
      const k = outW / sw;
      const rotated = rot % 2 === 1;
      const c = makeCanvas(rotated ? sh * k : sw * k, rotated ? sw * k : sh * k);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((rot * Math.PI) / 2);
      ctx.drawImage(img.source, sx, sy, sw, sh, (-sw * k) / 2, (-sh * k) / 2, sw * k, sh * k);
      return c;
    };
    // regiony: całe zdjęcie, środkowy pas, trzy poziome pasy, dolna połowa (kody są zwykle z tyłu/na dole), kafle 2×2
    const regions: [number, number, number, number][] = [
      [0, 0, W, H],
      [0, H * 0.25, W, H * 0.5],
      [0, 0, W, H / 2],
      [0, H / 2, W, H / 2],
      [0, H * 0.33, W, H * 0.34],
      [0, 0, W * 0.6, H * 0.6],
      [W * 0.4, 0, W * 0.6, H * 0.6],
      [0, H * 0.4, W * 0.6, H * 0.6],
      [W * 0.4, H * 0.4, W * 0.6, H * 0.6],
      [W * 0.2, H * 0.2, W * 0.6, H * 0.6],
    ];
    const widths = [1600, 1000, 2400, 700];
    for (const outW of widths) {
      for (const r of regions) {
        for (const rot of [0, 1, 2, 3]) {
          if (performance.now() - t0 > deadlineMs) return null;
          // obroty 2 i 3 tylko dla pełnych regionów w głównej skali – ZXing sam próbuje obrotu o 90°
          if (rot > 0 && (outW !== widths[0] || r !== regions[0]) && rot !== 1) continue;
          const code = await tryCanvas(draw(r[0], r[1], r[2], r[3], Math.min(outW, r[2] * 2.5), rot));
          if (code) return code;
          await new Promise((res) => setTimeout(res, 0));
        }
      }
    }
    return null;
  } finally {
    img.close();
  }
}
