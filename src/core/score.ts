/**
 * Własna, jawna ocena 0–100 (NIE jest to formuła żadnej komercyjnej aplikacji). Wzór opisany na ekranie „O aplikacji”.
 *
 * Żywność i napoje:
 *   N (0–60) = Nutri-Score 2023 z Open Food Facts: A=60, B=45, C=30, D=15, E=0
 *   D (0–30) = dodatki i oznaczone składniki ze zbioru badawczego (prawo UE + IARC): 30 − 15 × liczba „bursztynowych”;
 *              każdy „czerwony” → D = 0
 *   P (0–10) = przetworzenie NOVA z Open Food Facts: 1=10, 2=7, 3=4, 4=0
 *   Wynik = N + D + P. Gdy brakuje N lub P, wynik = (suma dostępnych) / (suma ich maksimów) × 100 i jest oznaczony „częściowy”.
 *   Ograniczenia: substancja „czerwona” → maks. 24; potwierdzony składnik z owadów → ocena 0 (decyzja użytkownika: „zero, nie kupuję”);
 *   możliwy składnik owadzi → maks. 49;
 *   woda: parametr ponad limit UE → maks. 24.
 * Kosmetyki i chemia domowa (brak Nutri-Score): S = 100 − 50 × „czerwone” − 20 × „bursztynowe” (min. 0);
 *   „czerwone” → maks. 24. Dla chemii liczą się też zwroty H z etykiety (H300/310/330/340/350/360/370/372 = czerwone,
 *   pozostałe zdrowotne i środowiskowe H3xx/H4xx/EUH = bursztynowe). Bez listy składników – brak oceny.
 * Przedziały: 0–24 słaba, 25–49 przeciętna, 50–74 dobra, 75–100 bardzo dobra.
 */
/** 'insect' = ocena 0 z powodu potwierdzonego składnika z owadów (etykieta „Nie kupuj – składnik z owadów”). */
export type ScoreBand = 'poor' | 'fair' | 'good' | 'excellent' | 'insect';
export interface ScoreComponent {
  key: 'nutri' | 'additives' | 'nova' | 'ingredients' | 'cap';
  points: number | null;
  max: number;
  detail: string;
}
export interface Score {
  value: number;
  band: ScoreBand;
  partial: boolean;
  components: ScoreComponent[];
  caps: string[];
}

export const NUTRI_POINTS: Record<string, number> = { a: 60, b: 45, c: 30, d: 15, e: 0 };
export const NOVA_POINTS: Record<number, number> = { 1: 10, 2: 7, 3: 4, 4: 0 };

export function bandOf(v: number): ScoreBand {
  return v >= 75 ? 'excellent' : v >= 50 ? 'good' : v >= 25 ? 'fair' : 'poor';
}

export interface FoodScoreInput {
  nutriGrade?: string | null;
  nova?: number | null;
  reds: number;
  ambers: number;
  /** czy mamy jakąkolwiek wiedzę o składzie (lista składników / dodatków) */
  ingredientsKnown: boolean;
  insect?: 'red' | 'amber' | 'green' | 'unknown';
  waterOverLimit?: boolean;
}

export function foodScore(i: FoodScoreInput): Score | null {
  const grade = (i.nutriGrade ?? '').toLowerCase();
  const N = grade in NUTRI_POINTS ? NUTRI_POINTS[grade] : null;
  const P = i.nova && i.nova in NOVA_POINTS ? NOVA_POINTS[i.nova] : null;
  const D = i.ingredientsKnown ? (i.reds > 0 ? 0 : Math.max(0, 30 - 15 * i.ambers)) : null;
  const parts: ScoreComponent[] = [
    { key: 'nutri', points: N, max: 60, detail: grade && N !== null ? grade.toUpperCase() : '' },
    { key: 'additives', points: D, max: 30, detail: `${i.reds}/${i.ambers}` },
    { key: 'nova', points: P, max: 10, detail: i.nova ? String(i.nova) : '' },
  ];
  const avail = parts.filter((p) => p.points !== null);
  if (!avail.length || (N === null && D === null)) return null;
  const sum = avail.reduce((s, p) => s + (p.points as number), 0);
  const max = avail.reduce((s, p) => s + p.max, 0);
  const partial = avail.length < 3;
  let value = partial ? Math.round((sum / max) * 100) : sum;
  const caps: string[] = [];
  // komunikat o ograniczeniu pojawia się tylko wtedy, gdy ograniczenie rzeczywiście obniżyło wynik
  const cap = (limit: number, why: string) => {
    if (value > limit) {
      value = limit;
      caps.push(why);
    }
  };
  if (i.reds > 0) cap(24, 'red');
  if (i.insect === 'red') {
    // potwierdzony składnik z owadów → 0 (także gdy wynik był już niski); „nie da się ustalić” (unknown) nic nie zmienia
    value = 0;
    if (!caps.includes('insect_zero')) caps.push('insect_zero');
  } else if (i.insect === 'amber') cap(49, 'insect_amber');
  if (i.waterOverLimit) cap(24, 'water');
  return { value, band: insectBand(i.insect) ?? bandOf(value), partial, components: parts, caps };
}

/** Przedział „insect” tylko przy potwierdzeniu (red). */
export function insectBand(insect: FoodScoreInput['insect']): ScoreBand | null {
  return insect === 'red' ? 'insect' : null;
}

/**
 * Kosmetyki / chemia / brak oceny: potwierdzony składnik z owadów → 0.
 * Gdy nie było oceny (brak danych), tworzymy ocenę 0 – składnik z owadów został potwierdzony w dostępnym tekście składu.
 */
export function zeroForInsects<T extends Score>(s: T | null): Score {
  if (!s) return { value: 0, band: 'insect', partial: false, components: [], caps: ['insect_zero'] };
  return { ...s, value: 0, band: 'insect', caps: s.caps.includes('insect_zero') ? s.caps : [...s.caps, 'insect_zero'] };
}

export function ingredientScore(reds: number, ambers: number, known: boolean): Score | null {
  if (!known) return null;
  let value = Math.max(0, 100 - 50 * reds - 20 * ambers);
  const caps: string[] = [];
  if (reds > 0 && value > 24) {
    value = 24;
    caps.push('red');
  }
  return {
    value,
    band: bandOf(value),
    partial: false,
    components: [{ key: 'ingredients', points: value, max: 100, detail: `${reds}/${ambers}` }],
    caps,
  };
}
