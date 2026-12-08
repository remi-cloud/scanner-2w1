import { describe, expect, it } from 'vitest';
import { fdaResultHtml, gs1Origin, isPhilippine, originHtml, phQuery } from '../core/ph';

describe('GS1 prefix', () => {
  it('480 = Philippines', () => {
    expect(gs1Origin('4800361410816')?.iso).toBe('PH');
    expect(isPhilippine('4807770270123')).toBe(true);
    expect(originHtml('4800361410816', 'pl')).toMatch(/Filipiny/);
    expect(originHtml('4800361410816', 'pl')).toMatch(/nie musi to być kraj produkcji/);
  });
  it('other prefixes', () => {
    expect(gs1Origin('5900085011180')?.iso).toBe('PL');
    expect(gs1Origin('7034280008022')?.iso).toBe('NO');
    expect(gs1Origin('748485102412')?.iso).toBe('US'); // UPC-A, implied 0 → 074
    expect(gs1Origin('9788301000000')?.special).toBe('isbn');
    expect(gs1Origin('2001234567893')?.special).toBe('rcn');
    expect(gs1Origin('4901234567894')?.iso).toBe('JP');
  });
  it('countries_tags', () => {
    expect(isPhilippine('0748485102412', ['en:philippines'])).toBe(true);
    expect(isPhilippine('5900085011180', ['en:poland'])).toBe(false);
  });
});

describe('FDA PH', () => {
  it('query from brand', () => {
    expect(phQuery('Pancit Canton', 'Lucky Me!, Monde Nissin')).toBe('Lucky Me!');
    expect(phQuery('Century Tuna flakes in oil', '')).toBe('Century Tuna flakes');
  });
  it('renders entries, advisories, cancelled', () => {
    const data = {
      fdafoodproducts: [
        { ACCOUNTCODE: 'FR-1', PRODUCT_NAME: 'SMALL TAPIOCA PEARL', BRAND_NAME: 'DOUBLE BEAR BRAND', COMPANY_NAME: 'X', DATE_VALIDITY: '01 September 2028', IS_CANCELED: 'N' },
        { ACCOUNTCODE: 'FR-2', PRODUCT_NAME: 'FORTIFIED POWDERED MILK DRINK', BRAND_NAME: 'BEAR BRAND', COMPANY_NAME: 'NESTLE PHILIPPINES, INC.', DATE_VALIDITY: '28 May 2028', IS_CANCELED: 'Y' },
      ],
      fdawebsite: [{ date_posted: '06 June 2024', title: 'FDA Advisory || White Bear Brand Relaxed Balm <script>', post_link: 'https://www.fda.gov.ph/x' }, { title: 'other', post_link: 'javascript:alert(1)' }],
    };
    const h = fdaResultHtml(data, 'bear brand', 'pl', 'food', 'bear brand milk powdered');
    expect(h.indexOf('FORTIFIED')).toBeLessThan(h.indexOf('TAPIOCA'));
    expect(h).toMatch(/ANULOWANE/);
    expect(h).toMatch(/Komunikaty FDA Philippines/);
    expect(h).not.toMatch(/<script>/);
    expect(h).not.toMatch(/javascript:/);
  });
  it('empty', () => {
    expect(fdaResultHtml({ fdafoodproducts: [] }, 'zzz', 'pl', 'food')).toMatch(/Brak wpisów/);
  });
});

import { nutritionFrom } from '../core/nutrition';
describe('powder labelled as milk', () => {
  it('per 100 g when energy is impossible for a liquid', () => {
    const n = nutritionFrom({ categories_tags: ['en:milks'], nutriments: { 'energy-kj_100g': 1950, sugars_100g: 33, fat_100g: 20, proteins_100g: 15, carbohydrates_100g: 55 } });
    expect(n?.per).toBe('100g');
    expect(n?.drink).toBe(false);
    const m = nutritionFrom({ categories_tags: ['en:milks'], nutriments: { 'energy-kj_100g': 270, sugars_100g: 4.8, fat_100g: 3.5, proteins_100g: 3.4, carbohydrates_100g: 4.8 } });
    expect(m?.per).toBe('100ml');
  });
});
