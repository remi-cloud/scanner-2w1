/** Jednorazowe przeniesienie danych lokalnych ze Skanera toksyn (toksyn.*) i Skanera owadów (owady.*, skaner.*),
 *  gdy połączona aplikacja działa pod tym samym adresem co któraś z nich. Inny adres = inny localStorage (przeglądarka nie pozwala go odczytać). */
const DONE = 'produkty.migrated';
function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* tryb prywatny */ } }
type H = { code?: string; ts?: number };
function arr(k: string): H[] { try { const v = JSON.parse(get(k) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
export function mergeHistories(lists: H[][], max = 150): H[] {
  const by = new Map<string, H>();
  for (const l of lists) for (const it of l) {
    if (!it || typeof it.code !== 'string') continue;
    const prev = by.get(it.code);
    if (!prev || (it.ts ?? 0) > (prev.ts ?? 0)) by.set(it.code, it);
  }
  return [...by.values()].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).slice(0, max);
}
export function migrateLegacyStorage(): void {
  if (get(DONE)) return;
  const merged = mergeHistories([arr('produkty.history'), arr('toksyn.history'), arr('owady.history')]);
  if (merged.length) set('produkty.history', JSON.stringify(merged));
  if (!get('produkty.prefs')) { const p = get('toksyn.prefs') ?? get('owady.prefs'); if (p) set('produkty.prefs', p); }
  if (!get('produkty.mode')) { const m = get('toksyn.mode'); if (m) set('produkty.mode', m); }
  if (!get('produkty.ocrLang')) { const o = get('toksyn.ocrLang') ?? get('skaner.ocrLang'); if (o) set('produkty.ocrLang', o); }
  set(DONE, String(Date.now()));
}
