import { describe, expect, it } from 'vitest';
import bwipjs from 'bwip-js';
import { PNG } from 'pngjs';
import { createRequire } from 'node:module';
import { decodeLuma, rgbaToLuma, STRATEGIES } from '../core/decode';
import { readFileSync } from 'node:fs';
import { decodeRgbaAll, decodeRgbaWasm, setWasmBinary } from '../core/wasm';

// bez sieci: silnik WASM z lokalnego pliku
setWasmBinary(new Uint8Array(readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm'))));
import { gs1Valid, gtinFromDigitalLink, gtinFromElementString, normalizeScan, upcEtoA, variantsOf } from '../core/gtin';

async function render(opts: Record<string, unknown>) {
  const buf = await bwipjs.toBuffer({ scale: 3, paddingwidth: 12, paddingheight: 12, backgroundcolor: 'FFFFFF', ...opts } as never);
  const png = PNG.sync.read(buf);
  return { rgba: new Uint8ClampedArray(png.data), luma: rgbaToLuma(png.data, png.width, png.height), w: png.width, h: png.height };
}

describe('GTIN normalisation', () => {
  it('validates GS1 check digits', () => {
    expect(gs1Valid('5449000000996')).toBe(true);
    expect(gs1Valid('5449000000997')).toBe(false);
    expect(gs1Valid('96385074')).toBe(true);
  });
  it('expands UPC-E to UPC-A', () => {
    expect(upcEtoA('01234565')).toBe('012345000065');
    expect(upcEtoA('04252614')).toBe('042100005264');
  });
  it('UPC-A gets the EAN-13 form with a leading zero first', () => {
    const g = normalizeScan('036000291452', 'UPC_A')!;
    expect(g.primary).toBe('0036000291452');
    expect(g.variants).toContain('036000291452');
  });
  it('GTIN-14 → GTIN-13 (indicator 0 and indicator 1–8 with recomputed check digit)', () => {
    expect(normalizeScan('05449000000996', 'ITF')!.primary).toBe('5449000000996');
    const g = normalizeScan('15449000000993', 'ITF')!;
    expect(g.primary).toBe('5449000000996');
    expect(g.variants).toContain('15449000000993');
  });
  it('reads AI (01) from GS1 element strings', () => {
    expect(gtinFromElementString('(01)05449000000996(17)261231')).toBe('05449000000996');
    expect(gtinFromElementString('\u001d0105449000000996\u001d10ABC')).toBe('05449000000996');
    expect(gtinFromElementString(']C10105449000000996')).toBe('05449000000996');
    expect(normalizeScan('0105449000000996172612311012345', 'CODE_128')!.primary).toBe('5449000000996');
  });
  it('reads GTIN from GS1 Digital Link URLs', () => {
    expect(gtinFromDigitalLink('https://id.gs1.org/01/05449000000996/10/ABC')).toBe('05449000000996');
    expect(normalizeScan('https://example.com/foo/01/9506000134352?17=201225', 'QR_CODE')!.primary).toBe('9506000134352');
    expect(normalizeScan('https://brand.example/gtin/01/07040110572304', 'QR_CODE')!.primary).toBe('7040110572304');
  });
  it('rejects non-product codes', () => {
    expect(normalizeScan('HELLO-123', 'CODE_39')).toBeNull();
    expect(normalizeScan('https://example.com/no-gtin', 'QR_CODE')).toBeNull();
  });
  it('8 digits: EAN-8 first, UPC-E expansion as variant', () => {
    const g = normalizeScan('01234565')!;
    expect(g.primary).toBe('01234565');
    expect(g.variants).toContain('0012345000065');
    expect(variantsOf('96385074')!.primary).toBe('96385074');
  });
});

const CASES: { name: string; opts: Record<string, unknown>; gtin: string | null; text?: RegExp }[] = [
  { name: 'EAN-13', opts: { bcid: 'ean13', text: '5449000000996', height: 18 }, gtin: '5449000000996' },
  { name: 'EAN-8', opts: { bcid: 'ean8', text: '96385074', height: 18 }, gtin: '96385074' },
  { name: 'UPC-A', opts: { bcid: 'upca', text: '036000291452', height: 18 }, gtin: '0036000291452' },
  { name: 'UPC-E', opts: { bcid: 'upce', text: '01234565', height: 18 }, gtin: '0012345000065' },
  { name: 'ITF-14', opts: { bcid: 'itf14', text: '15449000000993', height: 18, borderwidth: 0 }, gtin: '5449000000996' },
  { name: 'Interleaved 2 of 5', opts: { bcid: 'interleaved2of5', text: '05449000000996', height: 18 }, gtin: '5449000000996' },
  { name: 'GS1-128', opts: { bcid: 'gs1-128', text: '(01)07040110572304(17)271231', height: 18 }, gtin: '7040110572304' },
  { name: 'Code 128', opts: { bcid: 'code128', text: '7040110572304', height: 18 }, gtin: '7040110572304' },
  { name: 'Code 39', opts: { bcid: 'code39', text: '5449000000996', height: 18 }, gtin: '5449000000996' },
  { name: 'Code 93', opts: { bcid: 'code93', text: '5449000000996', height: 18, includecheck: true }, gtin: '5449000000996' },
  { name: 'Codabar', opts: { bcid: 'rationalizedCodabar', text: 'A5449000000996A', height: 18 }, gtin: '5449000000996' },
  { name: 'GS1 DataBar Stacked', opts: { bcid: 'databarstacked', text: '(01)05449000000996' }, gtin: '5449000000996' },
  { name: 'GS1 DataBar Limited', opts: { bcid: 'databarlimited', text: '(01)05449000000996', height: 18 }, gtin: '5449000000996' },
  { name: 'GS1 DataBar Omni', opts: { bcid: 'databaromni', text: '(01)05449000000996', height: 18 }, gtin: '5449000000996' },
  { name: 'GS1 DataBar Expanded', opts: { bcid: 'databarexpanded', text: '(01)07040110572304(3103)000500', height: 18 }, gtin: '7040110572304' },
  { name: 'QR (GS1 Digital Link)', opts: { bcid: 'qrcode', text: 'https://id.gs1.org/01/05449000000996' }, gtin: '5449000000996' },
  { name: 'GS1 Data Matrix', opts: { bcid: 'gs1datamatrix', text: '(01)07040110572304(10)LOT1' }, gtin: '7040110572304' },
  { name: 'QR (plain text)', opts: { bcid: 'qrcode', text: 'not a product' }, gtin: null, text: /not a product/ },
];

describe('decodes every barcode format', () => {
  for (const c of CASES) {
    it(c.name, async () => {
      const img = await render(c.opts);
      const d = await decodeRgbaAll(img.rgba, img.w, img.h);
      expect(d, `${c.name} not decoded`).not.toBeNull();
      if (c.gtin) expect(d!.gtin?.primary).toBe(c.gtin);
      else expect(d!.gtin).toBeNull();
      if (c.text) expect(d!.text).toMatch(c.text);
    });
  }
});

/** Syntetyczna puszka: kod zakrzywiony (kompresja kresek ku krawędziom jak na walcu) + pas odblasku + gradient. */
function curvedGlare(src: { luma: Uint8ClampedArray; w: number; h: number }, invert = false) {
  const W = Math.round(src.w * 0.9);
  const H = src.h;
  const out = new Uint8ClampedArray(W * H);
  const R = W / 2 / Math.sin(1.1); // kąt widzenia ±1.1 rad
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / R; // sin(theta)
      const theta = Math.asin(Math.max(-1, Math.min(1, dx)));
      const sx = Math.round(((theta / 1.1) * 0.5 + 0.5) * (src.w - 1));
      let v = src.luma[y * src.w + Math.max(0, Math.min(src.w - 1, sx))];
      if (invert) v = 255 - v;
      // cieniowanie walca + szeroki odblask przesunięty od środka
      const shade = 0.55 + 0.45 * Math.cos(theta);
      const glare = Math.exp(-(((x - W * 0.62) / (W * 0.05)) ** 2)) * 150;
      v = v * shade + glare;
      out[y * W + x] = Math.max(0, Math.min(255, v));
    }
  }
  return { luma: out, w: W, h: H };
}

describe('engines', () => {
  it('WebAssembly engine (zxing-cpp) reads UPC-E, DataBar Expanded and ITF-14', async () => {
    for (const [o, g] of [[{ bcid: 'upce', text: '01234565', height: 18 }, '0012345000065'], [{ bcid: 'databarexpanded', text: '(01)07040110572304(3103)000500', height: 18 }, '7040110572304'], [{ bcid: 'itf14', text: '15449000000993', height: 18 }, '5449000000996']] as const) {
      const img = await render(o);
      expect((await decodeRgbaWasm(img.rgba, img.w, img.h))?.gtin?.primary).toBe(g);
    }
  });
  it('JS engine alone reads EAN-13, Code 128 and QR', async () => {
    for (const [o, g] of [[{ bcid: 'ean13', text: '5449000000996', height: 18 }, '5449000000996'], [{ bcid: 'gs1-128', text: '(01)07040110572304', height: 18 }, '7040110572304'], [{ bcid: 'qrcode', text: 'https://id.gs1.org/01/05449000000996' }, '5449000000996']] as const) {
      const img = await render(o);
      expect(decodeLuma(img.luma, img.w, img.h)?.gtin?.primary).toBe(g);
    }
  });
});

describe('curved can with glare (synthetic)', () => {
  it('EAN-13 on a curved, glossy surface is read with the can strategies', async () => {
    const img = curvedGlare(await render({ bcid: 'ean13', text: '5901234123457', height: 18, scale: 4 }));
    const d = decodeLuma(img.luma, img.w, img.h);
    expect(d?.gtin?.primary).toBe('5901234123457');
  });
  it('inverted (light bars on dark metal) is read', async () => {
    const img = curvedGlare(await render({ bcid: 'ean13', text: '5901234123457', height: 18, scale: 4 }), true);
    const d = decodeLuma(img.luma, img.w, img.h);
    expect(d?.gtin?.primary).toBe('5901234123457');
    expect(d!.strategy).toMatch(/invert/);
  });
  it('rotated 90° is read', async () => {
    const img = await render({ bcid: 'ean13', text: '5901234123457', height: 18, rotate: 'R' });
    const d = decodeLuma(img.luma, img.w, img.h);
    expect(d?.gtin?.primary).toBe('5901234123457');
  });
  it('has all can strategies', () => {
    expect(STRATEGIES.map((s) => s.name)).toEqual(expect.arrayContaining(['full', 'strip-middle', 'strip-narrow', 'inverted', 'rot90', 'glare-flat']));
  });
});
