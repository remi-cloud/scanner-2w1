// @ts-nocheck – czyta pliki źródłowe w Node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('./i18n.ts', import.meta.url), 'utf8');

describe('nagłówek i język', () => {
  it('logo to wbudowane SVG, nie znaki Unicode, które na iPhonie dają „pudełka” (▯)', () => {
    expect(main).toContain('<svg class="brand-mark"');
    expect(main).not.toMatch(/[▯▮▌▐█▍▎▏]/);
  });
  it('pierwsze uruchomienie: polski, bez wykrywania języka przeglądarki; wybór jest zapamiętywany', () => {
    const fn = i18n.slice(i18n.indexOf('export function detectUiLang'), i18n.indexOf('export function initUiLang'));
    expect(fn).toContain("return 'pl'");
    expect(fn).not.toMatch(/navigator/);
    expect(i18n).toMatch(/localStorage\.setItem/);
  });
});
