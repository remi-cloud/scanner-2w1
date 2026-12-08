/* Service worker.
   - produkty-shell-<wersja>: powłoka aplikacji (zmienia się z każdą wersją, stare są usuwane),
   - produkty-ocr-v1: silnik Tesseract + dane językowe (trwały – NIE jest kasowany przy aktualizacji,
     więc kilkadziesiąt MB nie pobiera się ponownie). Języki spoza pol+eng są zapisywane przy pierwszym użyciu.
   Zapytania do Open Food Facts (inna domena) nie są przechwytywane – zawsze idą do sieci. */
const VERSION = '__VERSION__';
const SHELL = `produkty-shell-${VERSION}`;
const OCR = 'produkty-ocr-v1';
const PRECACHE_SHELL = __PRECACHE_SHELL__;
const PRECACHE_OCR = __PRECACHE_OCR__;
const isOcr = (pathname) => /\/(tesseract|tessdata)\//.test(pathname);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    const ocr = await caches.open(OCR);
    // Po kolei, nie addAll: jedna nieudana duża pozycja nie blokuje reszty.
    for (const url of PRECACHE_SHELL) {
      try { await shell.add(url); } catch (err) { console.warn('precache:', url, err); }
    }
    for (const url of PRECACHE_OCR) {
      try {
        if (!(await ocr.match(url))) await ocr.add(url);
      } catch (err) { console.warn('precache ocr:', url, err); }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL && k !== OCR)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Open Food Facts i inne obce domeny: zawsze sieć, bez cache
  if (url.origin !== self.location.origin) return;

  // Cloudflare Pages odpowiada 308 na /index.html → /; odpowiedzi z przekierowaniem
  // nie wolno oddać w evencie navigate, więc serwujemy zapisaną stronę główną („./").
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('./').then((hit) => hit || fetch(req)));
    return;
  }

  if (isOcr(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(OCR);
      const hit = await cache.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req)),
  );
});
