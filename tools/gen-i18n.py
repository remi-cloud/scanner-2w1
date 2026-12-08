# -*- coding: utf-8 -*-
"""Generuje src/i18n.ts: stare, ogólne klucze (OCR, kamera, kadrowanie) z /tmp/i18n_*.json + nowe klucze aplikacji."""
import json, sys
pl = json.load(open('/tmp/i18n_pl.json'))
en = json.load(open('/tmp/i18n_en.json'))
for k in [k for k in pl if k.startswith('about') or k in ('appTitle','lead','ocrHint','r_red','r_green','r_red_note','r_green_note','r_green_lowocr','r_unknown_note','notInDb','notInDbCta','analysedTags','src_tags_add','src_tags_ing','ocrIntro','ocrBtn','ocrErr','ocrManual','ocrManualLabel','ocrManualPh','ocrAnalyze','http','timeout','network')]:
    pl.pop(k, None); en.pop(k, None)

NEW_PL = {
 'appTitle': 'Skaner toksyn',
 'lead': 'Sprawdź skład żywności, napojów, kosmetyków i chemii domowej oraz parametry wody butelkowanej – w dowolnym kraju.',
 'catLabel': 'Co sprawdzasz?',
 'cat_food': 'Żywność', 'cat_drinks': 'Napoje', 'cat_cosmetic': 'Kosmetyki', 'cat_household': 'Chemia',
 'catAs': 'Oceniono jako:',
 'catFrom_off': 'kategoria z bazy Open Food Facts', 'catFrom_obf': 'kategoria z bazy Open Beauty Facts', 'catFrom_opf': 'kategoria z bazy Open Products Facts', 'catFrom_user': 'kategoria wybrana przez Ciebie',
 'ocrBtn': '📝  Przeczytaj skład ze zdjęcia',
 'ocrHint': 'Nie ma kodu albo produktu brak w bazie? Sfotografuj listę składników – tekst zostanie odczytany na telefonie.',
 'about': 'O aplikacji i źródłach',
 'http': 'Serwer bazy produktów odpowiedział kodem {status}.',
 'timeout': 'Przekroczono czas oczekiwania na bazę produktów.',
 'network': 'Nie udało się połączyć z bazą produktów. Sprawdź połączenie z internetem.',
 'notInDb': 'Tego produktu nie ma w bazach Open Food Facts, Open Beauty Facts ani Open Products Facts.',
 'notInDbCta': 'Możesz sfotografować listę składników na opakowaniu albo wpisać skład – tekst zostanie odczytany na telefonie.',
 'r_red': 'Znaleziono substancję z czerwonej listy',
 'r_amber': 'Znaleziono substancję dopuszczoną z limitem lub ostrzeżeniem',
 'r_green': 'Nie znaleziono substancji z listy',
 'r_unknown': 'Nie da się ustalić',
 'r_red_note': 'Czerwony: niedozwolone w tej kategorii w UE albo klasyfikacja IARC 1 / 2A. Sprawdź to na opakowaniu – wynik opiera się na tekście składu.',
 'r_amber_note': 'Bursztynowy znaczy: dopuszczone z limitem lub ostrzeżeniem. Z listy składników nie widać stężenia, więc aplikacja nie twierdzi, że limit jest przekroczony.',
 'r_green_note': 'To nie jest orzeczenie, że produkt jest bezpieczny. Sprawdzono tylko skład z etykiety (lub z bazy) względem listy substancji z aplikacji (UE, IARC). Baza może być niekompletna – w razie wątpliwości przeczytaj skład na opakowaniu.',
 'r_green_lowocr': 'Uwaga: tekst ze zdjęcia został odczytany niepewnie ({conf}%). Brak trafień nie jest pewny – sprawdź skład na opakowaniu.',
 'r_unknown_note': 'Nie możemy ocenić tego produktu. Zeskanuj kod kreskowy, wpisz numer pod kodem albo skład ręcznie.',
 'iarcBadge': 'dopuszczone, ale klasyfikowane jako niebezpieczne (IARC)',
 'tier_red': 'czerwony', 'tier_amber': 'bursztynowy',
 'lastVerified': 'ostatnia weryfikacja {d}',
 'srcLabel': 'Źródło',
 'paraben_title': 'Paraben spoza listy – sprawdź',
 'paraben_reason': 'Związek o nazwie kończącej się na „paraben”, którego nie ma na liście aplikacji. Nie wiadomo, czy jest dopuszczony – sprawdź go (rozporządzenie 1223/2009).',
 'infoTitle': 'Informacje (nie wpływają na wynik)',
 'pfas_title': 'Wzmianka o PFAS / fluoropolimerach',
 'pfas_reason': 'Ogólne określenia (PFAS, PTFE, perfluoro…) to tylko informacja: w kosmetykach UE zakazuje konkretnych związków (m.in. PFOA, PFOS, PFNA, PFHpA), a nie całej grupy.',
 'othercat_reason': 'Ta substancja jest na liście dla innej kategorii ({cat}); w tej kategorii nie wpływa na wynik. Jeśli to inny produkt, zmień kategorię.',
 'negTitle': 'Pominięte (występują w negacji, np. „bez”, „free”)',
 'caffeine_title': 'Kofeina (informacja, nie toksyczność)',
 'caffeine_above': 'Napój zawiera ok. {mg} mg/l kofeiny, czyli powyżej progu {thr} mg/l. W UE taki napój (poza napojami na bazie kawy lub herbaty) musi mieć ostrzeżenie: {warn}',
 'caffeine_below': 'Zawartość kofeiny w bazie: ok. {mg} mg/l, poniżej progu {thr} mg/l, od którego UE wymaga ostrzeżenia.',
 'caffeine_mention': 'W składzie jest kofeina. Stężenia nie znamy. {rule}',
 'caffeine_fine': 'To informacja o etykietowaniu (rozporządzenie 1169/2011, zał. III pkt 4.1); kofeina jest w IARC w grupie 3 i nie jest tu oznaczana jako toksyczna. Polski tekst ostrzeżenia to nasze tłumaczenie – obowiązuje brzmienie z wersji językowej rozporządzenia.',
 'r_nodata': 'W bazie nie ma składu tego produktu.',
 'analysed': 'Przeanalizowany skład',
 'analysedTags': 'Sprawdzone też znaczniki składników i dodatków z bazy (np. E171) – niezależne od języka etykiety.',
 'src_tags_add': 'dodatki (baza produktów)', 'src_tags_ing': 'składniki (baza produktów)',
 'ocrIntro': 'Zrób zdjęcie listy składników na opakowaniu (ostry, dobrze oświetlony tekst) albo wybierz zdjęcie z galerii. Rozpoznawanie odbywa się w telefonie – zdjęcie nie jest nigdzie wysyłane.',
 'ocrManual': 'Wpisz lub wklej skład',
 'ocrManualLabel': 'Skład (wpisz lub wklej)',
 'ocrManualPh': 'Wpisz lub wklej skład w dowolnym języku…',
 'ocrAnalyze': 'Analizuj skład',
 'ocrErr': 'Nie udało się rozpoznać tekstu ze zdjęcia (przy pierwszym użyciu języka potrzebne jest połączenie z internetem). Możesz zeskanować kod kreskowy albo wpisać skład ręcznie.',
 # woda
 'water_h': '💧 Woda butelkowana – porównanie z limitami',
 'water_open': 'Woda butelkowana? Wpisz parametry z etykiety',
 'water_intro': 'Naturalna woda mineralna jest oceniana według dyrektywy 2003/40/WE, pozostała woda butelkowana według dyrektywy 2020/2184. Podaj wartości z etykiety (mg/l lub µg/l; „<” = poniżej granicy oznaczalności).',
 'water_type': 'Rodzaj wody',
 'water_type_nmw': 'Naturalna woda mineralna', 'water_type_other': 'Inna woda butelkowana (źródlana, stołowa…)',
 'water_type_guess': 'Rodzaj ustalono na podstawie danych z bazy – sprawdź na etykiecie.',
 'water_type_unknown': 'Nie ustalono rodzaju wody – wybierz go; od tego zależą limity.',
 'water_off': 'Wartości z Open Food Facts wpisują użytkownicy i bywają błędne – sprawdź je na etykiecie.',
 'water_paste': 'Wklej tekst z etykiety (np. „Azotany 3,1 mg/l, Fluorki <0,1 mg/l”)',
 'water_read': 'Wczytaj wartości z tekstu',
 'water_found': 'Wczytano {n} wartości.', 'water_none_found': 'Nie rozpoznano żadnych parametrów w tekście.',
 'water_add': '＋ Dodaj parametr', 'water_calc': 'Porównaj z limitami',
 'water_val': 'wartość', 'water_remove': 'Usuń',
 'water_limit': 'limit', 'water_pct': '{p}% limitu',
 'wst_red': 'ponad limit', 'wst_amber': '80–100% limitu', 'wst_green': 'poniżej limitu', 'wst_info': 'informacyjnie', 'wst_unknown': 'nie da się ocenić',
 'water_design': 'Próg 80% (bursztynowy) to decyzja projektowa aplikacji, nie wymóg prawa. Czerwony = wartość powyżej limitu z dyrektywy.',
 'water_formula': 'Azotany + azotyny: [NO₃]/50 + [NO₂]/3 = {sum} (musi być ≤ 1)',
 'water_none': 'Brak wartości do porównania.',
 'wn_limit2036': 'Od 12 stycznia 2036 obowiązuje ostrzejsza wartość {v} {unit} (obecnie: {now} {unit}). Ocena dotyczy dzisiejszego limitu.',
 'wn_boronRegional': 'Dyrektywa dopuszcza 2,4 mg/l tam, gdzie woda pitna pochodzi głównie z odsalania lub z regionów z wysokim naturalnym borem; użyto limitu ogólnego 1,5 mg/l.',
 'wn_seRegional': 'Dyrektywa dopuszcza 30 µg/l w regionach z wysokim naturalnym selenem; użyto limitu ogólnego 20 µg/l.',
 'wn_nitFormula': 'Obowiązuje też warunek łączny azotany + azotyny (poniżej).',
 'wn_noFormulaNmw': 'Dyrektywa 2003/40/WE nie podaje wzoru łącznego dla azotanów i azotynów.',
 'wn_belowDetection': 'Wartość „<x”: poniżej granicy oznaczalności.',
 'wn_ltAboveLimit': 'Granica oznaczalności jest powyżej limitu – nie da się ocenić.',
 'wn_fluorideWarn': 'Powyżej 1,5 mg/l etykieta naturalnej wody mineralnej musi mieć ostrzeżenie dla niemowląt i dzieci poniżej 7 lat oraz podany poziom fluoru (dyrektywa 2003/40/WE). Limit 5 mg/l nie jest przekroczony, dlatego bursztynowy.',
 'wn_sodiumInfo': 'Sód – tylko informacyjnie. {v} mg/l to próg, od którego woda może mieć oświadczenie „zawiera sód”; to nie jest limit bezpieczeństwa.',
 'wn_indicator': 'Parametr wskaźnikowy (dyrektywa 2020/2184, część C) – informacyjnie.',
 'wn_noLimitNmw': 'Brak limitu w dyrektywie 2003/40/WE dla tego parametru – informacyjnie.',
 'wn_noLimitDw': 'Brak limitu w dyrektywie 2020/2184 dla tego parametru – informacyjnie.',
 'wn_bromateOzone': 'W wodzie mineralnej bromiany dotyczą tylko pozostałości po uzdatnianiu ozonem (limit {v} µg/l).',
 # o aplikacji
 'about_h': 'O aplikacji i źródłach',
 'about_p1': 'Skaner toksyn porównuje skład podany na etykiecie (żywność, napoje, kosmetyki, chemia domowa) z listą substancji zakazanych, ograniczonych lub sklasyfikowanych jako niebezpieczne, a dla wody butelkowanej – podane wartości z limitami.',
 'about_h2': 'Jak czytać wynik',
 'about_l1': 'Czerwony: substancja niedozwolona w danej kategorii w UE albo sklasyfikowana przez IARC w grupie 1 lub 2A. Plakietka „dopuszczone, ale klasyfikowane jako niebezpieczne (IARC)” znaczy, że jedyną podstawą jest IARC – prawo UE tę substancję dopuszcza (np. azotyny i azotany E249–E252, talk w kosmetykach, glifosat).',
 'about_l2': 'Bursztynowy: substancja dopuszczona z limitem lub ostrzeżeniem (albo IARC 2B). Z listy składników nie da się odczytać stężenia, więc aplikacja nigdy nie twierdzi, że limit jest przekroczony. Wyjątek: woda – tam porównujemy podane wartości liczbowe z limitami.',
 'about_l3': 'Zielony: „Nie znaleziono substancji z listy”. To nie znaczy „bezpieczne” – aplikacja zna tylko substancje ze swojej listy.',
 'about_l4': 'Szary: nie da się ustalić (brak składu albo zbyt niepewny odczyt zdjęcia).',
 'about_h3': 'Na czym opiera się lista',
 'about_p3': 'Na prawie UE: rozporządzenia (WE) 1223/2009 (kosmetyki) i 1333/2008 (dodatki do żywności), dyrektywy (UE) 2020/2184 (woda pitna) i 2003/40/WE (naturalne wody mineralne), rozporządzenia wykonawczego 872/2012 (aromaty, m.in. chinina), rozporządzenia (UE) 1169/2011 (ostrzeżenie o kofeinie), kilku aktów szczegółowych oraz listy klasyfikacji IARC. Nie uwzględnia przepisów USA (FDA) ani kalifornijskiej Proposition 65.',
 'about_h7': 'Woda butelkowana',
 'about_p7': 'Naturalna woda mineralna: dyrektywa 2003/40/WE; pozostała woda butelkowana: 2020/2184. Czerwony = powyżej limitu, bursztynowy = 80–100% limitu (to wybór projektowy aplikacji, nie przepis), zielony = poniżej. Azotany i azotyny dodatkowo wg wzoru [NO₃]/50 + [NO₂]/3 ≤ 1 (tylko 2020/2184). Fluorki w mineralnej: powyżej 1,5 mg/l ostrzeżenie (bursztynowy), powyżej 5 mg/l czerwony; w innej wodzie powyżej 1,5 mg/l czerwony. Ołów i chrom: obecne limity; ostrzejsze wartości od 12 stycznia 2036 są podane w szczegółach. Sód – tylko informacyjnie.',
 'about_h4': 'Dane i ich ograniczenia',
 'about_p4': 'Dane mogą być niepełne – lista nie obejmuje wszystkich substancji. Nie uwzględniono listy kandydackiej SVHC (ECHA) ani wartości ADI (EFSA), bo nie udało się pobrać tych źródeł. Dane produktów pochodzą z Open Food Facts, Open Beauty Facts i Open Products Facts (bazy społecznościowe) i bywają niekompletne lub błędne. OCR może się mylić – tekst można poprawić przed analizą. W aplikacji nie ma list marek ani produktów „z substancjami”. Zawsze sprawdź opakowanie.',
 'about_h5': 'Prywatność',
 'about_p5': 'Zdjęcia nie są nigdzie wysyłane. Do baz produktów wysyłany jest tylko numer kodu kreskowego.',
 'about_h6': 'Ekran główny (iPhone)',
 'about_p6': 'W Safari stuknij ikonę udostępniania i „Dodaj do ekranu początkowego”. Aby zaktualizować: otwórz aplikację, poczekaj kilka sekund, zamknij ją całkiem i otwórz ponownie.',
 'about_verified': 'Ostatnia weryfikacja danych: {d}. Liczba substancji na liście: {n}.',
}
NEW_EN = {
 'appTitle': 'Toxin scanner',
 'lead': 'Check the ingredients of food, drinks, cosmetics and household chemicals, and bottled-water values – in any country.',
 'catLabel': 'What are you checking?',
 'cat_food': 'Food', 'cat_drinks': 'Drinks', 'cat_cosmetic': 'Cosmetics', 'cat_household': 'Household',
 'catAs': 'Assessed as:',
 'catFrom_off': 'category from the Open Food Facts database', 'catFrom_obf': 'category from the Open Beauty Facts database', 'catFrom_opf': 'category from the Open Products Facts database', 'catFrom_user': 'category chosen by you',
 'ocrBtn': '📝  Read ingredients from a photo',
 'ocrHint': 'No barcode, or the product is not in the database? Photograph the ingredient list – the text is read on your phone.',
 'about': 'About and sources',
 'http': 'The product database answered with code {status}.',
 'timeout': 'The product database did not answer in time.',
 'network': 'Could not reach the product database. Check your internet connection.',
 'notInDb': 'This product is not in Open Food Facts, Open Beauty Facts or Open Products Facts.',
 'notInDbCta': 'You can photograph the ingredient list on the package or type the ingredients – the text is read on your phone.',
 'r_red': 'Found a substance from the red list',
 'r_amber': 'Found a substance permitted with a limit or warning',
 'r_green': 'Nothing from the list found',
 'r_unknown': 'Cannot tell',
 'r_red_note': 'Red: not permitted in this category in the EU, or IARC Group 1 / 2A. Check it on the package – the result relies on the ingredient text.',
 'r_amber_note': 'Amber means: permitted with a limit or warning. An ingredient list does not show the concentration, so the app does not claim the limit is exceeded.',
 'r_green_note': 'This is not a statement that the product is safe. Only the label (or database) ingredients were checked against the app’s list of substances (EU, IARC). The database may be incomplete – if in doubt, read the ingredients on the package.',
 'r_green_lowocr': 'Note: the text from the photo was read with low confidence ({conf}%). Finding nothing is not certain – check the package.',
 'r_unknown_note': 'We cannot assess this product. Scan the barcode, type the number under it, or enter the ingredients manually.',
 'iarcBadge': 'legal but classified hazardous (IARC)',
 'tier_red': 'red', 'tier_amber': 'amber',
 'lastVerified': 'last verified {d}',
 'srcLabel': 'Source',
 'paraben_title': 'Unlisted paraben – check',
 'paraben_reason': 'A compound whose name ends in “paraben” that is not in the app’s list. It is not known whether it is permitted – please check it (Regulation 1223/2009).',
 'infoTitle': 'Information (does not affect the result)',
 'pfas_title': 'Mention of PFAS / fluoropolymers',
 'pfas_reason': 'General terms (PFAS, PTFE, perfluoro…) are information only: in cosmetics the EU bans specific compounds (e.g. PFOA, PFOS, PFNA, PFHpA), not the whole group.',
 'othercat_reason': 'This substance is on the list for another category ({cat}); in this category it does not affect the result. If this is a different kind of product, change the category.',
 'negTitle': 'Skipped (appear in a negation such as “free”, “without”)',
 'caffeine_title': 'Caffeine (information, not toxicity)',
 'caffeine_above': 'The drink contains about {mg} mg/l caffeine, above the {thr} mg/l threshold. In the EU such a drink (other than coffee- or tea-based drinks) must carry the warning: {warn}',
 'caffeine_below': 'Caffeine content in the database: about {mg} mg/l, below the {thr} mg/l threshold at which the EU requires a warning.',
 'caffeine_mention': 'The ingredients mention caffeine. The concentration is not known. {rule}',
 'caffeine_fine': 'This is a labelling note (Regulation 1169/2011, Annex III point 4.1); caffeine is IARC Group 3 and is not flagged as toxic here.',
 'r_nodata': 'The database has no ingredients for this product.',
 'analysed': 'Analysed ingredients',
 'analysedTags': 'The database’s ingredient and additive tags (e.g. E171) were checked as well – independent of the label language.',
 'src_tags_add': 'additives (product database)', 'src_tags_ing': 'ingredients (product database)',
 'ocrIntro': 'Photograph the ingredient list on the package (sharp, well-lit text) or choose a photo from the gallery. Reading happens on your phone – the photo is not uploaded anywhere.',
 'ocrManual': 'Type or paste the ingredients',
 'ocrManualLabel': 'Ingredients (type or paste)',
 'ocrManualPh': 'Type or paste ingredients in any language…',
 'ocrAnalyze': 'Analyse ingredients',
 'ocrErr': 'Could not read the text from the photo (the first use of a language needs an internet connection). You can scan the barcode or type the ingredients manually.',
 'water_h': '💧 Bottled water – comparison with limits',
 'water_open': 'Bottled water? Enter the values from the label',
 'water_intro': 'Natural mineral water is assessed under Directive 2003/40/EC, other bottled water under Directive 2020/2184. Enter the label values (mg/l or µg/l; “<” = below the detection limit).',
 'water_type': 'Type of water',
 'water_type_nmw': 'Natural mineral water', 'water_type_other': 'Other bottled water (spring, table…)',
 'water_type_guess': 'The type was inferred from database data – check it on the label.',
 'water_type_unknown': 'The water type is not known – choose it; the limits depend on it.',
 'water_off': 'Open Food Facts values are entered by users and can be wrong – check them on the label.',
 'water_paste': 'Paste label text (e.g. “Nitrate 3.1 mg/l, Fluoride <0.1 mg/l”)',
 'water_read': 'Read values from the text',
 'water_found': 'Read {n} values.', 'water_none_found': 'No parameters recognised in the text.',
 'water_add': '＋ Add parameter', 'water_calc': 'Compare with limits',
 'water_val': 'value', 'water_remove': 'Remove',
 'water_limit': 'limit', 'water_pct': '{p}% of limit',
 'wst_red': 'over the limit', 'wst_amber': '80–100% of limit', 'wst_green': 'below the limit', 'wst_info': 'information only', 'wst_unknown': 'cannot assess',
 'water_design': 'The 80% threshold (amber) is a design choice of this app, not a legal requirement. Red = value above the directive’s limit.',
 'water_formula': 'Nitrate + nitrite: [NO₃]/50 + [NO₂]/3 = {sum} (must be ≤ 1)',
 'water_none': 'No values to compare.',
 'wn_limit2036': 'A stricter value of {v} {unit} applies from 12 January 2036 (currently {now} {unit}). The verdict uses today’s limit.',
 'wn_boronRegional': 'The directive allows 2.4 mg/l where drinking water comes mainly from desalination or from regions with naturally high boron; the general limit of 1.5 mg/l is used.',
 'wn_seRegional': 'The directive allows 30 µg/l in regions with naturally high selenium; the general limit of 20 µg/l is used.',
 'wn_nitFormula': 'The combined nitrate + nitrite condition also applies (below).',
 'wn_noFormulaNmw': 'Directive 2003/40/EC has no combined formula for nitrate and nitrite.',
 'wn_belowDetection': 'Value “<x”: below the detection limit.',
 'wn_ltAboveLimit': 'The detection limit is above the limit – cannot assess.',
 'wn_fluorideWarn': 'Above 1.5 mg/l a natural mineral water label must carry a warning for infants and children under 7 and state the fluoride level (Directive 2003/40/EC). The 5 mg/l limit is not exceeded, hence amber.',
 'wn_sodiumInfo': 'Sodium – information only. {v} mg/l is the threshold above which a water may carry a “contains sodium” claim; it is not a safety limit.',
 'wn_indicator': 'Indicator parameter (Directive 2020/2184, Part C) – information only.',
 'wn_noLimitNmw': 'No limit in Directive 2003/40/EC for this parameter – information only.',
 'wn_noLimitDw': 'No limit in Directive 2020/2184 for this parameter – information only.',
 'wn_bromateOzone': 'In mineral water, bromate only refers to residues from ozone treatment (limit {v} µg/l).',
 'about_h': 'About and sources',
 'about_p1': 'The Toxin scanner compares the ingredients printed on a label (food, drinks, cosmetics, household chemicals) with a list of substances that are banned, restricted or classified as hazardous, and for bottled water it compares the values you give with limits.',
 'about_h2': 'How to read the result',
 'about_l1': 'Red: not permitted in this category in the EU, or classified by IARC in Group 1 or 2A. The badge “legal but classified hazardous (IARC)” means IARC is the only basis – EU law permits the substance (e.g. nitrites and nitrates E249–E252, talc in cosmetics, glyphosate).',
 'about_l2': 'Amber: permitted with a limit or warning (or IARC 2B). An ingredient list does not show the concentration, so the app never claims a limit is exceeded. The exception is water: there the numeric values you give are compared with the limits.',
 'about_l3': 'Green: “Nothing from the list found”. That does not mean “safe” – the app only knows the substances on its own list.',
 'about_l4': 'Grey: cannot tell (no ingredients, or the photo was read too uncertainly).',
 'about_h3': 'What the list is based on',
 'about_p3': 'EU law: Regulations (EC) 1223/2009 (cosmetics) and 1333/2008 (food additives), Directives (EU) 2020/2184 (drinking water) and 2003/40/EC (natural mineral waters), Implementing Regulation 872/2012 (flavourings, e.g. quinine), Regulation (EU) 1169/2011 (caffeine warning), a few specific acts, and the IARC classification list. It does not use US rules (FDA) or California Proposition 65.',
 'about_h7': 'Bottled water',
 'about_p7': 'Natural mineral water: Directive 2003/40/EC; other bottled water: 2020/2184. Red = above the limit, amber = 80–100% of the limit (a design choice of this app, not a legal rule), green = below. Nitrate and nitrite are also checked with [NO₃]/50 + [NO₂]/3 ≤ 1 (2020/2184 only). Fluoride in mineral water: above 1.5 mg/l a warning (amber), above 5 mg/l red; in other water above 1.5 mg/l red. Lead and chromium: current limits; the stricter values from 12 January 2036 are shown in the details. Sodium – information only.',
 'about_h4': 'Data and limitations',
 'about_p4': 'The data may be incomplete – the list does not cover every substance. The ECHA SVHC candidate list and EFSA ADI values were not included because those sources could not be fetched. Product data comes from Open Food Facts, Open Beauty Facts and Open Products Facts (community databases) and may be incomplete or wrong. OCR can make mistakes – you can correct the text before analysis. The app contains no lists of brands or products “with substances”. Always check the package.',
 'about_h5': 'Privacy',
 'about_p5': 'Photos are not uploaded anywhere. Only the barcode number is sent to the product databases.',
 'about_h6': 'Home screen (iPhone)',
 'about_p6': 'In Safari tap the share icon, then “Add to Home Screen”. To update: open the app, wait a few seconds, close it completely and open it again.',
 'about_verified': 'Data last verified: {d}. Substances on the list: {n}.',
}
pl.update(NEW_PL); en.update(NEW_EN)
assert set(NEW_PL) == set(NEW_EN), set(NEW_PL) ^ set(NEW_EN)
def lit(d):
    return '{\n' + '\n'.join('  %s: %s,' % (json.dumps(k) if not k.isidentifier() else k, "'" + v.replace('\\','\\\\').replace("'", "\\'") + "'") for k, v in d.items()) + '\n}'
out = '''/** Teksty interfejsu: polski (domyślny) i angielski. Przełącznik PL | EN, wybór jest zapamiętywany. Generowane z tools/gen-i18n.py (edytuj tam). */
export type UiLang = 'pl' | 'en';
const KEY = 'toksyn.ui';

export function detectUiLang(): UiLang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'pl' || saved === 'en') return saved;
  } catch {
    /* tryb prywatny */
  }
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language || 'pl'];
  return langs.some((l) => l.toLowerCase().startsWith('pl')) ? 'pl' : 'en';
}

let current: UiLang = 'pl';
export function setUiLang(l: UiLang) {
  current = l;
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* ignoruj */
  }
}
export function initUiLang() {
  current = detectUiLang();
  document.documentElement.lang = current;
}
export const uiLang = () => current;

type Dict = Record<string, string>;

const pl: Dict = ''' + lit(pl) + ''';

const en: Dict = ''' + lit(en) + ''';

const DICTS: Record<UiLang, Dict> = { pl, en };

export function t(key: string, vars?: Record<string, string | number>): string {
  let s = DICTS[current][key] ?? DICTS.pl[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
'''
open('/workspace/toxic-scanner/src/i18n.ts', 'w').write(out)
print(len(pl), len(en), sorted(set(pl) ^ set(en)))
