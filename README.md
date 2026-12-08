# Skaner produktów 1.0 (2w1)

Skaner toksyn 2.4 (commit 7ea59f8) + Skaner owadów 3.4 (commit 5f7063d) w jednej aplikacji PWA: jedno skanowanie, jeden wynik.
Bazą jest kod Skanera toksyn (najnowszy wspólny interfejs); logika owadów jest w `src/insect/`.

- `src/insect/detector.ts`, `terms.ts` – detektor składników z owadów (słownik wielojęzyczny, E120, E904, CI 75470, gatunki owadów); poprawka E124.
- `src/insect/insect-pm.ts` – pozycja owadów w Minusach/Plusach; `src/insect/i18n.ts` – teksty PL/EN (generowane: `tools/gen-insect-i18n.py`).
- `src/main.ts` – jedno zapytanie do baz (OFF → OBF → OPF, warianty GTIN), z tych samych danych liczony jest skład/ocena i owady.
  Wynik: pasek „Składniki z owadów: …” pod kartą produktu, potem ocena 0–100, powód, Minusy/Plusy (z owadami), szczegóły owadów, reszta raportu, kraj GS1, rejestr FDA Philippines.
- `src/migrate.ts` – jednorazowe łączenie historii i preferencji z toksyn.* i owady.* (tylko ten sam adres).
- `?lang=en` / `?lang=pl` w adresie – język startowy (zapamiętywany). Domyślnie polski.
- `src/core/` – kopia /workspace/scanner-core/src (zmieniony 1 tekst o limitach w core/i18n.ts). sync.sh w scanner-core NIE nadpisuje tej kopii.

Polecenia: `npm test`, `npm run build`, `PORT=4420 node server.mjs` (podgląd lokalny dist/).
E2E: `node e2e/products.mjs <url> webkit|chromium [katalog_zrzutów]`, `node e2e/e2e-camera.mjs <url> x webkit|chromium <prefiks>`, `node e2e/ocr-insect.mjs <url>`, `node e2e/compare.mjs <toksyn> <owady>`.

Nie wdrożone – brak zgody na publikację.

Bezpieczeństwo (gałąź qa-fixes-2026-12-08): `public/_headers` ustawia CSP (bez 'unsafe-inline'; skrypty i style tylko z własnej domeny, 'wasm-unsafe-eval' dla zxing/tesseract), frame-ancestors 'none' + X-Frame-Options: DENY, HSTS.
Dlatego w HTML nie wolno używać atrybutów `style=` ani `onerror=` – paski/pierścień mają `data-w` / `data-p`, a obrazy `data-rm` (obsługa w `src/core/safe-img.ts`). Obrazy produktów tylko z https://images.open{food,beauty,products}facts.org.
Wdrożenie: `_headers` NIE jest częścią manifestu plików – przy tworzeniu wdrożenia (POST …/pages/projects/<nazwa>/deployments) trzeba dołączyć go jako osobne pole formularza `_headers`. `scripts/pages-upload.mjs` tylko wgrywa pliki i go pomija.
