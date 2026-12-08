/**
 * Kategorie produktu w aplikacji i ich powiązanie z detektorem / bazami danych.
 *  - Żywność, Napoje → baza Open Food Facts, detektor kategorii „food” (dodatki do żywności);
 *  - Napoje dodatkowo: notatka o kofeinie; woda butelkowana → porównanie z limitami (water.ts);
 *  - Kosmetyki → Open Beauty Facts; Chemia → Open Products Facts.
 * Kategoria pochodzi ze źródła danych (baza) albo z przełącznika użytkownika (OCR / ręcznie).
 */
import type { Category } from './detector';
import type { Source } from './off';

export type Mode = 'food' | 'drinks' | 'cosmetic' | 'household';
export const MODES: Mode[] = ['food', 'drinks', 'cosmetic', 'household'];

export const detectorCategory = (m: Mode): Category => (m === 'drinks' ? 'food' : m);

/** Znaczniki categories_tags Open Food Facts oznaczające napój (hierarchia taksonomii zawiera też przodków). */
export const DRINK_TAGS = new Set([
  'en:beverages', 'en:waters', 'en:sodas', 'en:juices', 'en:fruit-juices', 'en:milks', 'en:energy-drinks', 'en:carbonated-drinks',
  'en:non-alcoholic-beverages', 'en:alcoholic-beverages', 'en:plant-based-beverages', 'en:dairy-drinks', 'en:teas', 'en:iced-teas',
  'en:coffees', 'en:smoothies', 'en:nectars', 'en:colas', 'en:lemonades', 'en:sweetened-beverages', 'en:artificially-sweetened-beverages',
  'en:fruit-based-beverages', 'en:fruit-and-vegetable-juices', 'en:sports-drinks', 'en:syrups', 'en:beers', 'en:wines',
]);

export function isDrink(categoriesTags: unknown): boolean {
  return Array.isArray(categoriesTags) && categoriesTags.some((t) => typeof t === 'string' && DRINK_TAGS.has(t));
}

/** Tryb oceny dla produktu znalezionego w bazie: baza kosmetyków/chemii wyznacza kategorię, baza żywności – żywność albo napoje. */
export function modeFromSource(source: Source, categoriesTags: unknown): Mode {
  if (source === 'obf') return 'cosmetic';
  if (source === 'opf') return 'household';
  return isDrink(categoriesTags) ? 'drinks' : 'food';
}
