import { describe, expect, it } from 'vitest';
import {
  chooseScale, estimateSkew, histogram, flatField, glyphHeight, invert, medianLineHeight, needsInversion, otsuThreshold, otsuTiles, sauvola, stretchContrast,
} from './imageproc';

/** Syntetyczny „tekst”: wiersze losowych bloków o wysokości lineH, obrócone o deg stopni. */
function textImage(w: number, h: number, lineH: number, deg = 0, bg = 235, fg = 30, seed = 7): Uint8Array {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = new Uint8Array(w * h).fill(bg);
  const pitch = Math.round(lineH * 1.7);
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // wstępnie wyznacz bloki w układzie nieobróconym
  const blocks: [number, number, number, number][] = [];
  for (let y = pitch; y < h - pitch; y += pitch)
    for (let x = 20; x < w - 40; ) {
      const bw = 3 + Math.floor(rnd() * 10);
      if (rnd() < 0.85) blocks.push([x, y, bw, lineH]);
      x += bw + 2 + Math.floor(rnd() * 3);
    }
  for (const [bx, by, bw, bh] of blocks)
    for (let yy = 0; yy < bh; yy++)
      for (let xx = 0; xx < bw; xx++) {
        const px = bx + xx - w / 2;
        const py = by + yy - h / 2;
        const rx = Math.round(px * cos - py * sin + w / 2);
        const ry = Math.round(px * sin + py * cos + h / 2);
        if (rx >= 0 && rx < w && ry >= 0 && ry < h) g[ry * w + rx] = fg;
      }
  return g;
}

describe('Otsu / kontrast / inwersja', () => {
  it('próg Otsu rozdziela dwa szczyty', () => {
    const h = new Uint32Array(256);
    for (let i = 20; i < 40; i++) h[i] = 100;
    for (let i = 200; i < 230; i++) h[i] = 100;
    const t = otsuThreshold(h);
    expect(t).toBeGreaterThan(38);
    expect(t).toBeLessThan(205);
  });
  it('rozciąga kontrast płaskiego obrazu', () => {
    const g = new Uint8Array(1000);
    for (let i = 0; i < 1000; i++) g[i] = 100 + (i % 2 ? 20 : 0);
    const out = stretchContrast(g, 0.1, 0.1);
    expect(Math.min(...out)).toBeLessThan(10);
    expect(Math.max(...out)).toBeGreaterThan(245);
  });
  it('wykrywa jasny tekst na ciemnym tle i odwraca', () => {
    const dark = textImage(300, 200, 12, 0, 25, 230);
    expect(needsInversion(dark)).toBe(true);
    expect(needsInversion(textImage(300, 200, 12))).toBe(false);
    const inv = invert(dark);
    expect(needsInversion(inv)).toBe(false);
  });
});

describe('binaryzacja lokalna', () => {
  // tło z gradientem oświetlenia (ciemny lewy brzeg) – globalny próg gubi tekst, lokalny nie
  const w = 240;
  const h = 120;
  const g = textImage(w, h, 10, 0, 200, 90);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.max(0, g[y * w + x] - Math.round((1 - x / w) * 110));
  const truth = textImage(w, h, 10, 0, 255, 0);
  const acc = (bin: Uint8Array) => {
    let ok = 0;
    for (let i = 0; i < bin.length; i++) if ((bin[i] === 0) === (truth[i] === 0)) ok++;
    return ok / bin.length;
  };
  it('Sauvola odtwarza tekst mimo gradientu światła lepiej niż globalny Otsu', () => {
    const t = otsuThreshold(histogram(g));
    const glob = g.map((v) => (v > t ? 255 : 0)) as Uint8Array;
    expect(acc(sauvola(g, w, h, 31))).toBeGreaterThan(acc(glob));
    expect(acc(sauvola(g, w, h, 31))).toBeGreaterThan(0.9);
  });
  it('Otsu na kafelkach też', () => {
    const t = otsuThreshold(histogram(g));
    const glob = g.map((v) => (v > t ? 255 : 0)) as Uint8Array;
    expect(acc(otsuTiles(g, w, h, 40))).toBeGreaterThan(acc(glob));
  });
});

describe('wyrównanie oświetlenia', () => {
  it('usuwa gradient jasności: tło po wyrównaniu ma podobną jasność z obu stron', () => {
    const w = 300;
    const h = 120;
    const g = textImage(w, h, 10, 0, 230, 120);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.max(0, Math.round(g[y * w + x] * (0.35 + 0.65 * (x / w))));
    const f = flatField(g, w, h, 25);
    const mean = (x0: number, x1: number) => {
      let s = 0;
      let n = 0;
      for (let y = 0; y < h; y++) for (let x = x0; x < x1; x++) { s += f[y * w + x]; n++; }
      return s / n;
    };
    const before = Math.abs(g[5 * w + 10] - g[5 * w + w - 10]);
    expect(Math.abs(mean(20, 60) - mean(w - 60, w - 20))).toBeLessThan(before / 2);
  });
});

describe('geometria tekstu', () => {
  it('mediana wysokości wiersza', () => {
    const lh = medianLineHeight(textImage(400, 300, 14), 400, 300);
    expect(lh).toBeGreaterThanOrEqual(12);
    expect(lh).toBeLessThanOrEqual(16);
  });
  it('wysokość znaku z ramek składowych (także przy pochyleniu)', () => {
    for (const lh of [8, 14, 22]) {
      const g = textImage(900, 400, lh, 2);
      const bin = sauvola(g, 900, 400, 21, 0.3);
      expect(Math.abs(glyphHeight(bin, 900, 400) - lh)).toBeLessThanOrEqual(3);
    }
  });
  it('brak tekstu: wysokość znaku 0', () => expect(glyphHeight(new Uint8Array(300 * 300).fill(255), 300, 300)).toBe(0));
  it.each([-6, -3, 4, 7])('pochylenie %i°', (deg) => {
    const est = estimateSkew(textImage(500, 400, 12, deg), 500, 400);
    expect(Math.abs(est - deg)).toBeLessThanOrEqual(1);
  });
  it('prosty tekst: 0°', () => expect(estimateSkew(textImage(500, 400, 12), 500, 400)).toBe(0));
  it('skala: małe litery są powiększane, duże zmniejszane, z limitem rozmiaru', () => {
    expect(chooseScale(8, 1000, 1000, 20)).toBeCloseTo(2.5, 1);
    expect(chooseScale(200, 1000, 1000, 20)).toBeCloseTo(0.35, 2);
    expect(chooseScale(6, 4000, 3000, 20) * 4000).toBeLessThanOrEqual(4200);
    expect(chooseScale(0, 800, 600)).toBe(1);
  });
});
