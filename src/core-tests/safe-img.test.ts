import { describe, expect, it } from 'vitest';
import { applyDynStyles, safeImageUrl } from '../core/safe-img';

describe('safeImageUrl', () => {
  it('allows https images on Open Food/Beauty/Products Facts image hosts', () => {
    expect(safeImageUrl('https://images.openfoodfacts.org/images/products/500/015/949/2737/front_en.3.200.jpg')).toContain('images.openfoodfacts.org');
    expect(safeImageUrl('https://images.openbeautyfacts.org/a.jpg')).toBeTruthy();
    expect(safeImageUrl('https://images.openproductsfacts.org/a.jpg')).toBeTruthy();
  });
  it('rejects other hosts, http, javascript:, userinfo and lookalike hosts', () => {
    for (const u of [
      'https://attacker.invalid/x.png', 'http://images.openfoodfacts.org/x.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA',
      'https://images.openfoodfacts.org@attacker.invalid/x.png', 'https://images.openfoodfacts.org.attacker.invalid/x.png',
      'https://static.openfoodfacts.org/x.jpg', 'https://images.openfoodfacts.org:8443/x.jpg', '//images.openfoodfacts.org/x.jpg', '', 'x', 42, null, undefined,
    ]) expect(safeImageUrl(u as never)).toBeNull();
  });
});

// Środowisko testów to Node (bez DOM) – prosty zastępnik elementów.
function fakeEl(attr: 'w' | 'p', v: string) {
  const props: Record<string, string> = {};
  return {
    dataset: { [attr]: v } as Record<string, string>,
    style: { width: '', setProperty: (k: string, val: string) => { props[k] = val; } },
    props,
    removed: false,
    removeAttribute() { this.removed = true; },
  };
}

describe('CSP-safe dynamic styles', () => {
  it('turns data-w / data-p into CSSOM styles (clamped, numeric only)', () => {
    const a = fakeEl('w', '42.5'), b = fakeEl('p', '77'), c = fakeEl('w', 'evil'), d = fakeEl('w', '900');
    const root = { querySelectorAll: (sel: string) => (sel === '[data-w]' ? [a, c, d] : [b]) };
    applyDynStyles(root as never);
    expect(a.style.width).toBe('42.5%');
    expect(b.props['--p']).toBe('77');
    expect(c.style.width).toBe('');
    expect(d.style.width).toBe('100%');
    expect(a.removed && b.removed).toBe(true);
  });
});
