/**
 * Obrazy produktów: ładujemy tylko z https na serwerach obrazów Open Food Facts i siostrzanych baz (adres z danych bazy
 * jest zewnętrzny i nie może wskazywać dowolnego serwera). Zgodne z Content-Security-Policy (img-src) w public/_headers.
 */
export const IMAGE_HOSTS = ['images.openfoodfacts.org', 'images.openbeautyfacts.org', 'images.openproductsfacts.org'];

/** Zwraca adres obrazu albo null, gdy to nie https na dozwolonym serwerze. */
export function safeImageUrl(u: unknown): string | null {
  if (typeof u !== 'string' || !u || u.length > 600) return null;
  try {
    const url = new URL(u);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return IMAGE_HOSTS.includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/** Zamiast onerror="this.remove()" (zablokowane przez CSP): obraz z data-rm znika, gdy się nie wczyta. */
export function installImageFallback(doc: Document = document) {
  doc.addEventListener(
    'error',
    (e) => {
      const t = e.target;
      if (t instanceof HTMLImageElement && t.dataset.rm !== undefined) t.remove();
    },
    true, // zdarzenie error nie bąbelkuje – nasłuch w fazie przechwytywania
  );
}

/**
 * Zamiast style="width:NN%" / style="--p:NN" (zablokowane przez CSP style-src): HTML ma data-w / data-p,
 * a wartość ustawia JS przez CSSOM (dozwolone). MutationObserver działa przed pierwszym malowaniem.
 */
export function applyDynStyles(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => {
    const n = Number(el.dataset.w);
    if (Number.isFinite(n)) el.style.width = Math.max(0, Math.min(100, n)) + '%';
    el.removeAttribute('data-w');
  });
  root.querySelectorAll<HTMLElement>('[data-p]').forEach((el) => {
    const n = Number(el.dataset.p);
    if (Number.isFinite(n)) el.style.setProperty('--p', String(n));
    el.removeAttribute('data-p');
  });
}

export function installDynStyles(doc: Document = document) {
  const run = () => applyDynStyles(doc);
  new MutationObserver(run).observe(doc.documentElement, { childList: true, subtree: true });
  run();
}
