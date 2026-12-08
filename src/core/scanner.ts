/**
 * Skanowanie kodów kreskowych z kamery i ze zdjęcia – wszystkie formaty (patrz decode.ts), nastawione na iPhone’a
 * (Safari bez BarcodeDetector → ZXing). Pętla kamery: na każdej klatce inna strategia (cały kadr, pas środkowy,
 * wyrównanie odblasku, obraz odwrócony, obrót 90°), kod przyjmowany po dwóch zgodnych odczytach (GTIN z poprawną sumą
 * kontrolną – po jednym). Latarka, gdy urządzenie ją udostępnia.
 */
import { decodeLuma, decodeWith, NATIVE_FORMATS, rgbaToLuma, STRATEGIES, type Decoded } from './decode';
import { normalizeScan } from './gtin';
import { decodeRgbaWasm } from './wasm';

export type { Decoded };

export interface ScanHandle {
  stop(): void;
  engine: 'BarcodeDetector' | 'ZXing';
  /** null gdy latarka niedostępna (np. Safari na iOS) */
  setTorch: ((on: boolean) => Promise<void>) | null;
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string; format: string }[]>;
}
declare const BarcodeDetector: {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

export type CameraErrorKind = 'insecure' | 'denied' | 'notfound' | 'busy' | 'other';

export function cameraErrorKind(e: unknown): CameraErrorKind {
  const name = (e as { name?: string })?.name ?? '';
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return 'insecure';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'notfound';
  if (name === 'NotReadableError') return 'busy';
  return 'other';
}

async function nativeDetector(): Promise<NativeDetector | null> {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const supported = (await BarcodeDetector.getSupportedFormats?.()) ?? NATIVE_FORMATS;
    const formats = NATIVE_FORMATS.filter((f) => supported.includes(f));
    return formats.length ? new BarcodeDetector({ formats }) : null;
  } catch {
    return null;
  }
}

function nativeToDecoded(r: { rawValue: string; format: string }): Decoded {
  const format = r.format.toUpperCase().replace('PDF417', 'PDF_417');
  return { text: r.rawValue, format, gtin: normalizeScan(r.rawValue, format), strategy: 'native' };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const VIDEO: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1920 },
  height: { ideal: 1080 },
};
/** Prostsze ograniczenia – gdy iOS daje czarny obraz albo 0×0 przy wyższej rozdzielczości. */
const VIDEO_SIMPLE: MediaTrackConstraints = { facingMode: 'environment' };

export type CameraHealth = 'ok' | 'nosize' | 'black';

/** Czy próbka klatki jest praktycznie czarna (iOS potrafi dawać czarne klatki, gdy <video> nie jest renderowane). */
export function isBlackFrame(rgba: Uint8ClampedArray | Uint8Array, step = 16): boolean {
  let max = 0;
  for (let i = 0; i < rgba.length; i += 4 * step) {
    const y = (rgba[i] * 3 + rgba[i + 1] * 6 + rgba[i + 2]) / 10;
    if (y > max) max = y;
    if (max > 16) return false;
  }
  return true;
}

/** Szybka suma kontrolna próbki pikseli (wykrywanie zamrożonego podglądu). */
export function frameChecksum(rgba: Uint8ClampedArray | Uint8Array, step = 97): number {
  let h = 0;
  for (let i = 0; i < rgba.length; i += 4 * step) h = (h * 31 + rgba[i] + (rgba[i + 1] << 8)) >>> 0;
  return h;
}

/** Ustawia atrybuty wymagane przez Safari na iOS (inline, bez dźwięku, autoodtwarzanie). */
export function prepareVideo(video: HTMLVideoElement): void {
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('muted', '');
  video.setAttribute('autoplay', '');
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.autoplay = true;
}

async function attach(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
  video.srcObject = stream;
  if (video.readyState < 1) {
    await new Promise<void>((res) => {
      const done = () => res();
      video.addEventListener('loadedmetadata', done, { once: true });
      setTimeout(done, 3000);
    });
  }
  try {
    // play() potrafi w WebKit nie rozstrzygnąć się wcale – nie czekamy dłużej niż 1,5 s
    await Promise.race([video.play(), new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* iOS może odrzucić play() bez gestu – ponowimy przy dotknięciu i w pętli */
  }
}

/** Obietnica z limitem czasu: po czasie zwraca null (silnik nie może zablokować pętli kamery). */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** Licznik diagnostyczny pętli kamery (podgląd w testach i przy zgłoszeniach). */
export const scanDebug = { same: 0, maxSame: 0, reattach: 0, ticks: 0, frames: 0, wasmTimeouts: 0, errors: 0, lastError: '', health: '' as string };
(globalThis as { __scanDbg?: typeof scanDebug }).__scanDbg = scanDebug;

async function getStream(c: MediaTrackConstraints): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: c });
  } catch (e) {
    const n = (e as { name?: string }).name;
    if (n === 'OverconstrainedError' || n === 'TypeError') return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    throw e;
  }
}

export interface ScanOptions {
  /** wywoływane po ~3 s: 'ok' gdy są klatki z obrazem, 'nosize'/'black' gdy podgląd nie działa */
  onHealth?: (h: CameraHealth) => void;
}

export async function startScan(video: HTMLVideoElement, onCode: (d: Decoded) => void, opts: ScanOptions = {}): Promise<ScanHandle> {
  prepareVideo(video);
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no-camera'), { name: 'NotSupported' });
  let stream = await getStream(VIDEO);
  await attach(video, stream);
  // iOS: przy wysokiej rozdzielczości bywa 0×0 – druga próba z prostymi ograniczeniami
  if (!video.videoWidth) {
    await new Promise((r) => setTimeout(r, 800));
    if (!video.videoWidth) {
      stream.getTracks().forEach((t) => t.stop());
      stream = await getStream(VIDEO_SIMPLE);
      await attach(video, stream);
    }
  }
  let track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>;
  try {
    const adv: Record<string, unknown>[] = [];
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
    if (adv.length) await track.applyConstraints({ advanced: adv } as MediaTrackConstraints);
  } catch {
    /* ignoruj */
  }

  const native = await nativeDetector();
  const engine: ScanHandle['engine'] = native ? 'BarcodeDetector' : 'ZXing';
  let running = true;
  let busy = false;
  let step = 0;
  let last = '';
  let lastTime = 0;
  let sawImage = false;
  let retried = false;
  let busySince = 0;
  let lastSum = -1;
  let sameFrames = 0;
  let lastReattach = 0;
  let reattachCount = 0;
  let renewals = 0;
  let wasmPauseUntil = 0;
  let wasmWarm = false;
  const work = makeCanvas(10, 10);
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  const thumb = makeCanvas(32, 18);
  const tctx = thumb.getContext('2d', { willReadFrequently: true })!;

  // wznowienie odtwarzania: po dotknięciu, po powrocie do karty, po odmutowaniu ścieżki (np. po aparacie systemowym)
  const resume = () => {
    if (running && video.paused) void video.play().catch(() => undefined);
  };
  const onVis = () => {
    if (document.visibilityState === 'visible') resume();
  };
  document.addEventListener('touchend', resume, { passive: true });
  document.addEventListener('click', resume);
  document.addEventListener('visibilitychange', onVis);
  track.addEventListener('unmute', resume);

  const accept = (d: Decoded): boolean => {
    if (!running) return false;
    const now = performance.now();
    const ok = ((d.strategy === 'native' || d.strategy === 'wasm') && d.gtin !== null) || (d.text === last && now - lastTime < 2500);
    last = d.text;
    lastTime = now;
    if (!ok) return false;
    handle.stop();
    onCode(d);
    return true;
  };

  const tick = async () => {
    if (!running) return;
    resume();
    scanDebug.ticks++;
    if (busy && performance.now() - busySince > 6000) busy = false; // zawieszona klatka nie blokuje skanowania
    if (!busy && video.readyState >= 2 && video.videoWidth) {
      busy = true;
      busySince = performance.now();
      scanDebug.frames++;
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const s = step++;
        const framed = s % 2 === 0;
        const sw = framed ? vw * 0.86 : vw;
        const sh = framed ? vh * 0.5 : vh;
        const sx = (vw - sw) / 2;
        const sy = (vh - sh) / 2;
        const scale = Math.min(1, 1280 / sw);
        work.width = Math.round(sw * scale);
        work.height = Math.round(sh * scale);
        wctx.drawImage(video, sx, sy, sw, sh, 0, 0, work.width, work.height);
        const rgba = wctx.getImageData(0, 0, work.width, work.height).data;
        if (!sawImage && !isBlackFrame(rgba)) sawImage = true;
        // zamrożony obraz (iOS po przerwaniu, WebKit): identyczne klatki przez ~3 s → ponowne podpięcie strumienia
        // suma z małej miniatury całej klatki (kadr roboczy zmienia się co klatkę, więc nie nadaje się do porównań)
        tctx.drawImage(video, 0, 0, 32, 18);
        const tpx = tctx.getImageData(0, 0, 32, 18).data;
        const sum = frameChecksum(tpx, 1);
        if (sum === lastSum && !isBlackFrame(tpx, 1) && renewals < 3) {
          if (++sameFrames >= 25 && performance.now() - lastReattach > 4000) {
            renewals++;
            sameFrames = 0;
            lastReattach = performance.now();
            scanDebug.reattach++;
            if (++reattachCount <= 1) {
              video.srcObject = null;
              void attach(video, stream);
            } else {
              // ponowne podpięcie nie pomogło – nowy strumień z prostymi ograniczeniami
              reattachCount = 0;
              stream.getTracks().forEach((t) => t.stop());
              void getStream(VIDEO_SIMPLE)
                .then(async (ns) => {
                  if (!running) return ns.getTracks().forEach((t) => t.stop());
                  stream = ns;
                  track = ns.getVideoTracks()[0];
                  track.addEventListener('unmute', resume);
                  await attach(video, ns);
                })
                .catch(() => undefined);
            }
          }
        } else sameFrames = 0;
        lastSum = sum;
        scanDebug.same = sameFrames;
        scanDebug.maxSame = Math.max(scanDebug.maxSame, sameFrames);
        let d: Decoded | null = null;
        if (native) {
          try {
            const found = await native.detect(work);
            d = found.map(nativeToDecoded)[0] ?? null;
          } catch {
            /* dalej ZXing */
          }
        }
        if (!d) {
          if (performance.now() > wasmPauseUntil) {
            const w = await withTimeout(decodeRgbaWasm(rgba, work.width, work.height), wasmWarm ? 2500 : 8000);
            if (w === null && performance.now() - busySince > (wasmWarm ? 2400 : 7900)) {
              scanDebug.wasmTimeouts++;
              wasmPauseUntil = performance.now() + 5000; // silnik WASM nie odpowiada – przez 5 s tylko ZXing-JS
            } else wasmWarm = true;
            d = w;
          }
          if (!d && (s % 3 === 2 || performance.now() < wasmPauseUntil)) {
            const luma = rgbaToLuma(rgba, work.width, work.height);
            d = decodeWith(luma, work.width, work.height, STRATEGIES[Math.floor(s / 3) % STRATEGIES.length]);
          }
        }
        if (d) accept(d);
      } catch (e) {
        scanDebug.errors++;
        scanDebug.lastError = String(e).slice(0, 120);
      } finally {
        busy = false;
      }
    }
    if (running) setTimeout(tick, 40);
  };
  setTimeout(tick, 100);

  // kontrola po 3 s: brak wymiarów lub same czarne klatki → jedna próba z prostymi ograniczeniami, potem komunikat
  const check = async () => {
    if (!running) return;
    scanDebug.health = `check vw=${video.videoWidth} saw=${sawImage} retried=${retried}`;
    if (video.videoWidth && sawImage) return opts.onHealth?.('ok');
    if (!retried) {
      retried = true;
      try {
        stream.getTracks().forEach((t) => t.stop());
        stream = await getStream(VIDEO_SIMPLE);
        track = stream.getVideoTracks()[0];
        track.addEventListener('unmute', resume);
        await attach(video, stream);
      } catch {
        /* zostaje komunikat */
      }
      if (running) setTimeout(check, 2500);
      return;
    }
    scanDebug.health = video.videoWidth ? 'black' : 'nosize';
    opts.onHealth?.(video.videoWidth ? 'black' : 'nosize');
  };
  const healthTimer = setTimeout(check, 3000);

  const setTorch = caps.torch
    ? async (on: boolean) => {
        await track.applyConstraints({ advanced: [{ torch: on } as never] });
      }
    : null;

  const handle: ScanHandle = {
    engine,
    setTorch,
    stop() {
      running = false;
      clearTimeout(healthTimer);
      document.removeEventListener('touchend', resume);
      document.removeEventListener('click', resume);
      document.removeEventListener('visibilitychange', onVis);
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    },
  };
  return handle;
}

/* ---------- odczyt kodu z pojedynczego zdjęcia ---------- */

interface Img {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

/** Szuka kodu na zdjęciu: natywny detektor, potem ZXing na kilku skalach, regionach i strategiach. Limit ~10 s. */
export async function decodeBarcodeFromImage(img: Img, deadlineMs = 10000): Promise<Decoded | null> {
  const t0 = performance.now();
  try {
    const native = await nativeDetector();
    const W = img.width;
    const H = img.height;
    const draw = (sx: number, sy: number, sw: number, sh: number, outW: number): HTMLCanvasElement => {
      const k = outW / sw;
      const c = makeCanvas(sw * k, sh * k);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img.source, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return c;
    };
    const regions: [number, number, number, number][] = [
      [0, 0, W, H],
      [0, H * 0.25, W, H * 0.5],
      [W * 0.1, H * 0.3, W * 0.8, H * 0.4],
      [0, 0, W, H / 2],
      [0, H / 2, W, H / 2],
      [0, 0, W * 0.6, H * 0.6],
      [W * 0.4, 0, W * 0.6, H * 0.6],
      [0, H * 0.4, W * 0.6, H * 0.6],
      [W * 0.4, H * 0.4, W * 0.6, H * 0.6],
    ];
    for (const outW of [1400, 900, 2000]) {
      for (const r of regions) {
        if (performance.now() - t0 > deadlineMs) return null;
        const c = draw(r[0], r[1], r[2], r[3], Math.min(outW, r[2] * 2.5));
        if (native) {
          try {
            const f = await native.detect(c);
            if (f.length) return nativeToDecoded(f[0]);
          } catch {
            /* dalej ZXing */
          }
        }
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
        const w = await decodeRgbaWasm(rgba, c.width, c.height);
        if (w) return w;
        const luma = rgbaToLuma(rgba, c.width, c.height);
        const strategies = r === regions[0] && outW === 1400 ? STRATEGIES : STRATEGIES.slice(0, 4);
        const d = decodeLuma(luma, c.width, c.height, strategies);
        if (d) return d;
        await new Promise((res) => setTimeout(res, 0));
      }
    }
    return null;
  } finally {
    img.close();
  }
}
