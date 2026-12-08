# Skaner toksyn / Toxin scanner (PWA)

Vite + vanilla TypeScript. Skan EAN (BarcodeDetector → ZXing, zdjęcie kodu, ręczny numer), bazy Open Food Facts / Open Beauty Facts / Open Products Facts,
OCR Tesseract.js (94 języki, ładowane leniwie z tego samego origin), detektor substancji, porównanie wody butelkowanej z limitami.
Kategorie: Żywność, Napoje, Kosmetyki, Chemia (przełącznik; kategoria z bazy albo z wyboru użytkownika).

## Dane
- `data/substances.json`, `data/water-limits.json`, `data/drinks.json` (z `/workspace/toxic-scanner-research`), `data/UNVERIFIED.md` (czego nie udało się zweryfikować), `data/README.md` (metodyka).
- `python3 scripts/build-dataset.py` → `src/dataset.json` (zwarty zestaw dla detektora). Nie dopisuj tu substancji ręcznie – dodaj je w pipeline badawczym, który weryfikuje każdą podstawę prawną w pobranym tekście.
- Podstawa: UE (rozp. 1223/2009, 1333/2008, 872/2012, 1169/2011; dyrektywy 2020/2184 i 2003/40/WE), lista IARC. Bez FDA i Proposition 65. Bez ECHA SVHC i EFSA ADI (źródła niedostępne).

## Polecenia
- `npm test` – testy jednostkowe (detektor, woda, napoje, OCR/obraz, bazy).
- `npm run build` – kopiuje zasoby OCR, `tsc --noEmit`, `vite build`, generuje `dist/sw.js` (wersja = hash powłoki).
- `node server.mjs` – statyczny serwer `dist/` (PORT, domyślnie 4317).
- `node scripts/pages-upload.mjs` – wgrywa brakujące pliki do Cloudflare Pages (direct upload; wymaga `CF_PAGES_UPLOAD_JWT_FILE`).
- `node e2e/ui.cjs`, `node e2e/offline.cjs` – testy Playwright (BASE=adres serwera).
- `tools/gen-i18n.py` – generuje `src/i18n.ts` (teksty PL/EN).

## Zasady wyniku
Czerwony / żółty (w kodzie `amber`) / zielony / szary. Najgorsze trafienie wygrywa. Pod oceną: listy „Minusy” i „Plusy” (src/core/conclusions.ts) liczone z tych samych danych co ocena. Zielony = „Nie znaleziono substancji z listy” (nigdy „bezpieczne”).
Czerwony = niedopuszczone w UE do tego użycia albo IARC grupa 1; żółty = dopuszczone z limitem lub ostrzeżeniem albo IARC 2A/2B (klasyfikacja zagrożenia, nie zakaz) – nigdy nie wnioskujemy przekroczenia stężenia z listy składników (wyjątek: woda, gdzie porównujemy liczby).
