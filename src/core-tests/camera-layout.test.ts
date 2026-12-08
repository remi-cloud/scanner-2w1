/**
 * Regresja: na iPhonie podgląd kamery był czarny, bo reguła `.scanner { position: relative; }` nadpisała
 * `position: fixed` – kontener skanera miał wysokość 0, <video> też, a przyciski uciekły nad ekran.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isBlackFrame } from '../core/scanner';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const css = read('../style.css') + '\n' + read('../core/core.css');
const main = read('../main.ts');

/** wszystkie deklaracje `position` dla reguł, których selektor kończy się na kontenerze skanera */
function scannerPositions(src: string): string[] {
  const out: string[] = [];
  const re = /([^{}]+)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const sels = m[1].split(',').map((s) => s.trim().replace(/\/\*[\s\S]*?\*\//g, '').trim());
    if (!sels.some((s) => /(^|\s)(main)?\.scanner$/.test(s))) continue;
    const p = /(?:^|;)\s*position\s*:\s*([a-z]+)/.exec(m[2]);
    if (p) out.push(p[1]);
  }
  return out;
}

describe('skaner kamery – układ (regresja czarnego podglądu na iOS)', () => {
  it('kontener skanera jest zawsze position: fixed (ostatnia reguła wygrywa)', () => {
    const pos = scannerPositions(css);
    expect(pos.length).toBeGreaterThan(0);
    expect(pos[pos.length - 1]).toBe('fixed');
    expect(pos).not.toContain('relative');
    expect(pos).not.toContain('static');
  });
  it('podgląd ma własne pudełko z minimalną wysokością', () => {
    expect(css).toMatch(/main\.scanner \.cam-box \{[^}]*min-height:\s*42vh/);
    expect(css).toMatch(/main\.scanner video \{[^}]*height:\s*100%/);
  });
  it('<video> ma atrybuty wymagane przez Safari', () => {
    const v = /<video id="video"[^>]*>/.exec(main)?.[0] ?? '';
    for (const a of ['playsinline', 'webkit-playsinline', 'muted', 'autoplay']) expect(v).toContain(a);
  });
  it('w widoku skanera jest przycisk zdjęcia (capture) i pole numeru', () => {
    const view = main.slice(main.indexOf('async function openScanner'), main.indexOf('function barcodePhotoScreen'));
    expect(view).toMatch(/id="scan-photo-input"[^>]*type="file"[^>]*accept="image\/\*"[^>]*capture="environment"/);
    expect(view).toContain('id="scan-manual-form"');
    expect(view).toContain('onHealth');
  });
});

describe('isBlackFrame', () => {
  it('czarna klatka → true, klatka z obrazem → false', () => {
    const black = new Uint8ClampedArray(4 * 1000).fill(0);
    for (let i = 3; i < black.length; i += 4) black[i] = 255;
    expect(isBlackFrame(black)).toBe(true);
    const img = black.slice();
    for (let i = 0; i < img.length; i += 4 * 50) img[i] = img[i + 1] = img[i + 2] = 200;
    expect(isBlackFrame(img, 1)).toBe(false);
  });
});
