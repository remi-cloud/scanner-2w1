# Niezweryfikowane / pominięte (skaner owadów)

## F. Wersja 2 (rozbicie w stylu „ocena + neutrony”, dodane 2026-12-07)

- **Ocena 0–100** to własny, jawny wzór (score.ts, opis w „O aplikacji”): Nutri-Score 2023 z OFF (A60/B45/C30/D15/E0) + dodatki (30 − 15 za bursztynową, 0 przy czerwonej) + NOVA (10/7/4/0); limity 24/49. Nie jest to ocena żadnej innej aplikacji.
- **Endokrynne (ED): pominięte.** Nie ma jednej oficjalnej listy UE substancji zaburzających gospodarkę hormonalną dla kosmetyków, którą dało się pobrać – żadna substancja nie jest tak oznaczana.


- **Ilości:** pokazywane są tylko zadeklarowane procenty (`ingredients[].percent`). Szacunki OFF (`percent_estimate`) celowo pominięte. Brak deklaracji = „Producent nie podaje ilości”.
- **EFSA (ADI, przekroczenia w grupach wiekowych):** z taksonomii dodatków Open Food Facts, pokazywane jako informacja z etykietą źródła, nieliczone do oceny.
- **Woda:** dane mineralne w OFF bywają błędne (np. Badoit 3068320114453: wartości ~10× za wysokie). Przekroczenie limitu z danych bazy NIE obniża oceny – tylko wartości potwierdzone z etykiety (wklejone/przepisane).
- **E150d:** nadal bez flagi (patrz sekcja E).
- **Zamienniki:** search.openfoodfacts.org (jedyne wyszukiwanie OFF bez konta; klasyczne `cgi/search.pl` i API v2 odpowiadają 503 „wymaga konta”). Ocena zamiennika z danych wyszukiwania (Nutri-Score, NOVA, lista dodatków), bez detektora nazw.
- **Dodatki po nazwie słownej** (np. „ácido fosfórico”) rozpoznaje tylko detektor skanera toksyn (115 substancji); rdzeń rozpoznaje numery E i tagi OFF.