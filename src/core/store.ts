/** Preferencje i historia – wyłącznie w localStorage tego urządzenia (bez konta; do baz produktów wysyłany jest tylko numer kodu, patrz ui_history_note). */
export interface Prefs {
  allergens: string[];
  vegan: boolean;
  vegetarian: boolean;
  noPalm: boolean;
  noUltra: boolean;
  pregnancy: boolean;
  children: boolean;
}
export const DEFAULT_PREFS: Prefs = { allergens: [], vegan: false, vegetarian: false, noPalm: false, noUltra: false, pregnancy: false, children: false };

export interface HistoryItem {
  code: string;
  name: string;
  brand?: string;
  score: number | null;
  band?: string;
  mode: string;
  ts: number;
  img?: string;
}

let NS = 'skaner';
export function setStoreNamespace(ns: string) {
  NS = ns;
}
const get = (k: string): string | null => {
  try {
    return localStorage.getItem(`${NS}.${k}`);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(`${NS}.${k}`, v);
  } catch {
    /* tryb prywatny */
  }
};

export function loadPrefs(): Prefs {
  try {
    return { ...DEFAULT_PREFS, ...(JSON.parse(get('prefs') ?? '{}') as Partial<Prefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}
export function savePrefs(p: Prefs) {
  set('prefs', JSON.stringify(p));
}
export function prefsActive(p: Prefs): boolean {
  return p.allergens.length > 0 || p.vegan || p.vegetarian || p.noPalm || p.noUltra || p.pregnancy || p.children;
}

const MAX_HISTORY = 150;
export function loadHistory(): HistoryItem[] {
  try {
    const v = JSON.parse(get('history') ?? '[]');
    return Array.isArray(v) ? (v as HistoryItem[]) : [];
  } catch {
    return [];
  }
}
export function addHistory(item: HistoryItem) {
  const h = loadHistory().filter((x) => x.code !== item.code);
  h.unshift(item);
  set('history', JSON.stringify(h.slice(0, MAX_HISTORY)));
}
export function clearHistory() {
  set('history', '[]');
}
