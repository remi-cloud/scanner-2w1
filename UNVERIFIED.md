# Skaner produktów 1.0 – rzeczy niezweryfikowane / decyzje projektowe do akceptacji

Listy ze źródłowych aplikacji obowiązują dalej:
- skaner toksyn: /workspace/toxic-scanner-research/UNVERIFIED.md
- skaner owadów: ./UNVERIFIED-insect.md (kopia z /workspace/insect-scanner/UNVERIFIED.md)

Nowe w wersji połączonej:

1. **Limit oceny 24 przy składniku z owadów** – reguła przeniesiona 1:1 ze Skanera owadów 3.4 (tam też ocena ≤ 24).
   To decyzja projektowa, a nie przepis: E120 (karmin) i E904 (szelak) są dodatkami dopuszczonymi w UE (rozp. 1333/2008).
   Skutek: produkty, które w Skanerze toksyn 2.4 miały wyższą ocenę, w połączonej aplikacji mają 24
   (sprawdzone na żywo: jogurt Mercadona 8480000209962: 60 → 24, Kinder Schoko-Bons 8000500269206: 75 → 24, M&M's 5000159492737: 30 → 24).
   Wymaga decyzji Robiego: zostawić limit, czy pokazywać owady tylko jako Minus bez wpływu na ocenę.
2. **E124 „czerwień koszenilowa A”** – w Skanerze owadów 3.4 ta nazwa dawała fałszywy alarm „E120 karmin” (przybliżone dopasowanie słowa „koszenila”).
   W 2w1 dodano wyjątek (słowo + „A” albo „(E124)”). Że „czerwień koszenilowa A” to polska nazwa E124 (barwnik syntetyczny), przyjęto za danymi
   Skanera toksyn (dataset.json, wpis e124-ponceau-4r); nie sprawdzano ponownie w tekście rozporządzenia.
   Ten błąd nadal jest w działającym Skanerze owadów 3.4.
3. **Krótki skład z bazy** (np. Evian: „Water” + francuski tekst z tabelą minerałów): Skaner owadów 3.4 pisał „nie da się ustalić” (za mało słów / szum).
   W 2w1, gdy tekst pochodzi z bazy (nie ze zdjęcia) i baza ma rozpoznaną listę składników, wynik owadów to „nie znaleziono”. Decyzja projektowa.
4. **Rejestr FDA Philippines** nie ma kodów kreskowych – wyniki to „podobne wpisy” po marce i nazwie (bez zmian względem 2.4 / 3.4).
5. **Łączenie historii** działa tylko pod tym samym adresem (localStorage jest osobny dla każdej domeny). Pod nowym adresem historia startuje pusta.
6. „Nie znaleziono” składników z owadów opiera się wyłącznie na tekście etykiety / bazy – to nie jest gwarancja.

## Aktualizacja (po decyzji „Zero nie kupuje”)
Punkt 1 powyżej jest nieaktualny: potwierdzony składnik z owadów daje teraz ocenę **0** (nie limit 24), z etykietą „Nie kupuj – składnik z owadów”.
Przy werdykcie „nie da się ustalić” ocena się nie zeruje. Produkty bez owadów, które mają 0 z innych powodów (np. szampon 6221155058522, Lucky Me 4807770270123),
nadal mają etykietę „Słaba”.
