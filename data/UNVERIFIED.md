# UNVERIFIED.md

Everything below was **not** used to assign a tier or was dropped / downgraded because it could not be verified against fetched source text on 2026-12-06 (Asia/Manila). No entry in `substances.json` rests on an item listed here as a tier basis.

## A. Sources that could not be read (blocked) and what that excludes

| Source | What happened | Consequence |
|---|---|---|
| ECHA Candidate List (REACH SVHC), echa.europa.eu | HTTP 403 for curl and for WebFetch (site refuses automated fetch). Only a search-engine snippet of an ECHA news item was seen (not a WebFetch). | **No tier uses "SVHC".** The SVHC criterion of the red tier is not implemented. Example dropped as unverifiable: n-hexane (SVHC status seen only in a search-engine snippet; no household entry created). Isobutylparaben / BPA / DEHP etc. are red anyway via cosmetics Annex II, which was verified. |
| EFSA opinions (efsa.europa.eu, Wiley EFSA Journal) | Cloudflare 403 for curl; WebFetch timed out twice. | **No tier uses "EFSA concern".** ADI values (e.g. BHA 1.0 mg/kg bw/day, BHT, nitrites/nitrates) are **not** in the dataset. BHA/BHT stay amber through verified EU concentration limits (BHA also IARC 2B). |
| EU CosIng database (ec.europa.eu/growth/tools-databases/cosing) | WebFetch timed out (JS application). | INCI names are taken from the Annex III/V/VI "Name of Common Ingredients Glossary" column of Reg. 1223/2009 where printed there; Annex II prints no INCI column, so INCI for Annex II entries is curated standard naming (see C). |
| REACH consolidated text (Annex XVII), POPs Regulation (EU) 2019/1021 | EUR-Lex WAF returned a bot challenge (HTTP 202, empty body) after the first documents; I stopped retrying. | Household restrictions that live only in REACH Annex XVII / POPs (e.g. formaldehyde in articles, toluene in adhesives, nonylphenol, PFOA/PFHxS POP bans, lead/cadmium in articles, chlorinated solvents entries 32-38) are **not** claimed. Household entries rely on IARC (verified) plus three short acts read via WebFetch (Reg. 276/2010 dichloromethane, Reg. 2018/589 methanol, Reg. 2024/3190 BPA in food contact). |
| EUR-Lex language versions of Reg. 1223/2009 and 1333/2008 | WAF challenge (HTTP 202) for non-English versions. | EU-language synonyms come from **Wikidata** (crowd-sourced, not official). They are stored as `synonyms` (Wikidata labels) and `synonym_aliases` (lower confidence). Official multilingual names were not obtained. |

## B. Claims I deliberately did NOT make (could not verify in the text)

- Formaldehyde-releaser status of DMDM hydantoin, imidazolidinyl urea, diazolidinyl urea, methenamine and quaternium-15: the regulation text does not name them as releasers (the text names releasable formaldehyde only for sodium hydroxymethylglycinate in Annex V entry 51 and for MBM/MBO/HPT in Annex II entries 1605-1607, which are not in the dataset). The entries describe the verified concentration limits only.
- Quaternium-15: Annex II entry 1386 lists CAS 51229-78-8 (cis-CTAC, quaternium-15). CAS 4080-31-3 is not in the text, so it is omitted.
- Diazolidinyl urea: Annex V entry 46 prints CAS 78491-02-8 (the task brief had 78491-02-4; the source value is used).
- Lilial: the amending Reg. 2021/1902 (read via WebFetch) adds entry 1666 and applies from 1 March 2022; its text does not state the CMR category of Lilial, so no category is claimed.
- Talc: Annex III entry 59 (warning for powders) and IARC 2A (vol. 136) are verified. A prohibition of talc *containing asbestiform fibres* was not found/verified in the fetched Annex II text; not claimed.
- Generic PFAS terms (INCI "perfluoro*", "polyfluoro*", PTFE, "fluoro*"): Annex II prohibits only specific PFAS (PFOA, PFOS, PFNA, PFHpA verified); IARC lists PTFE as Group 3; no verified EU blanket ban. No generic PFAS entry was created. See recommendation 9 in README.
- Food contaminants (lead, mercury, cadmium, arsenic, acrylamide, aflatoxins, 3-MCPD) under Reg. (EU) 2023/915 and 2017/2158: not fetched, and they are not ingredient-list terms, so no food entry.
- Application/transition dates of recently added cosmetics Annex II entries (amending acts after 2021): the consolidated annex does not show them. Only Lilial/ZPT/CMR omnibus (2021/1902, 1 March 2022) and BPA in food contact (Reg. 2024/3190; its text contains dates 20 July 2026 and 20 January 2028 - check the act before quoting transition details) carry dates.
- Applicability date of the drinking-water PFAS parameters (Directive 2020/2184): the values are quoted; the application date was not extracted.
- Phosphates/phosphonates in detergents (Reg. 259/2012, fetched): excluded on purpose, the limit is environmental (eutrophication), not toxicity.
- Absence-based entries (E924, E927a, E128, E216/E217): "not authorised" is evidenced by the substance's absence from the consolidated Annex II of Reg. 1333/2008 (full-text search of the 2026-11-08 consolidated version), not by an explicit prohibition article.
- Consolidated EUR-Lex texts are documentation tools without legal effect; the authentic texts are the Official Journal acts.

## C. Identifier notes

- CAS numbers not printed in any fetched official text (all food-additive CAS, water ions) were cross-checked against Wikidata P231 only; they are listed in `identifiers.cas_crosschecked_wikidata_only`. EC numbers likewise via Wikidata P232 (`ec_crosschecked_wikidata_only`). Items found in neither were omitted.
- INCI names printed in cosmetic annex rows were checked programmatically; these were not printed and are curated standard names: bbp (Butyl Benzyl Phthalate), carbon-black (CI 77266), lilial (2-(4-tert-butylbenzyl)propionaldehyde), lilial (Butylphenyl Methylpropional), pfna (Perfluorononanoic Acid), tbbpa (Tetrabromobisphenol A), zinc-pyrithione (Zinc Pyrithione).

## D. Automatic drop log from build_substances.py

Entries dropped for lack of a verified basis in the final run: **none**. Earlier runs dropped E927a (regex matched E927b) and methanol (no IARC listing); both were corrected and re-verified.

Raw log of non-fatal identifier gaps: `unverified_raw.json`.

## E. Drinks extension (added 2026-12-06)

- **Caramel colours E150c / E150d: no entry, no tier.** Both are on the Annex II Part B list, but Part E gives them only `quantum satis` rows (E 150a-d "quantum satis" in specified categories; E150c has one more category-specific row) and no concentration limit, so the rule "amber = permitted with a limit/warning" does not apply. 4-Methylimidazole is IARC Group 2B (vol. 101, verified in the IARC list), but no fetched official text states that E150c/E150d contain it, so the caramel-to-4-MEI link is **not made** anywhere in the app. Cola with E150d therefore gets hits only for the other listed substances.
- **E200 / E202 (sorbates), E210-E213 (benzoates), E338 (phosphoric acid), E950, E955:** Part B listing and Part E limit rows verified programmatically in the consolidated Reg. 1333/2008 (2026-11-08); range rows such as "E 200-213" and "E 338-452" are expanded by build_substances.py. The sweetener reasons say "in many categories only in energy-reduced or no-added-sugar products": verified for the E 950 and E 955 Part E rows. The label does not show the concentration, so amber means "permitted with a limit", never "over the limit".
- **E201 / E203 (sodium/calcium sorbate):** absent from Annex II Part B of the consolidated text; not added as entries (not requested, low relevance).
- **E443 brominated vegetable oil:** red because E 443 is absent from the Union list (full-text search of the consolidated Annex II; absence evidence, same method as E924/E128). The E443-to-name identity was cross-checked on Wikidata (Q4164502, P628 = "E443"); Wikidata has no CAS number for it, so there is no CAS in the entry. Name terms in other languages are Wikidata labels.
- **Quinine:** amber from Commission Implementing Regulation (EU) 872/2012 (Union list of flavourings), FL 14.011 / 14.152 / 14.155: "In categories 14.1 and 14.2 - not more than 100 mg/kg". The text was read from the EUR-Lex excerpt returned by the web-search tool (saved in `sources/webfetch/r872-2012-excerpt.txt`); the full Annex was not downloaded. The claim that quinine must be named after "flavouring" in the ingredient list comes from a secondary source (Society of Flavor Chemists page citing Reg. 1169/2011 Annex VII Part D) and is **not** used.
- **Caffeine (info note only, no tier):** Reg. 1169/2011 Annex III point 4.1 (beverages above 150 mg/l, except coffee/tea-based drinks whose name includes "coffee"/"tea", need "High caffeine content. Not recommended for children or pregnant or breast-feeding women" plus mg/100 ml) was read from the regelex.com consolidated version 2025-04-01 (EUR-Lex returns a bot wall) and cross-checked with a legislation.gov.uk excerpt (UK retained copy of the same Annex). Caffeine is IARC Group 3 and is never flagged as toxic. The 150 mg/l comparison for OFF values uses `caffeine_100g` x 10000 = mg/l and treats 1 g/100 g as 1 g/100 ml (density of drinks ~1); coffee/tea-name exemption is applied by product name only when OFF gives a name.
- **Not verified, not included:** cyclamate (E952) / saccharin (E954) have no restriction rows checked here (IARC Group 3 only); phosphoric acid health claims (bone/kidney) - no official text fetched; BVO FDA status (US) - out of scope (EU basis only); sulphites E220-E228 and sweetener "contains a source of phenylalanine" warning (Annex III of 1169/2011) were not added.

## F. Wersja 2 (rozbicie w stylu „ocena + neutrony”, dodane 2026-12-07)

- **Ocena 0–100** to własny, jawny wzór (score.ts, opis w „O aplikacji”): Nutri-Score 2023 z OFF (A60/B45/C30/D15/E0) + dodatki (30 − 15 za bursztynową, 0 przy czerwonej) + NOVA (10/7/4/0); limity 24/49. Nie jest to ocena żadnej innej aplikacji.
- **Endokrynne (ED): pominięte.** Nie ma jednej oficjalnej listy UE substancji zaburzających gospodarkę hormonalną dla kosmetyków, którą dało się pobrać – żadna substancja nie jest tak oznaczana.
- **Funkcje INCI:** CosIng nie udostępnia eksportu; funkcja pochodzi wyłącznie z przynależności do załączników 1223/2009 (IV barwnik, V konserwant, VI filtr UV, III ograniczony) albo z listy alergenów zapachowych. W pozostałych przypadkach aplikacja pisze „brak w otwartych danych”.
- **CLP:** teksty zwrotów H/EUH z SAMANCTA (PL/EN); nowe klasy zagrożeń z 2023 r. (np. EUH380/EUH430) mogą nie mieć tekstu. Chemia domowa bez zwrotów H nie dostaje oceny (skład bez stężeń nie mówi o zagrożeniu).
- **Ilości:** pokazywane są tylko zadeklarowane procenty (`ingredients[].percent`). Szacunki OFF (`percent_estimate`) celowo pominięte. Brak deklaracji = „Producent nie podaje ilości”.
- **EFSA (ADI, przekroczenia w grupach wiekowych):** z taksonomii dodatków Open Food Facts, pokazywane jako informacja z etykietą źródła, nieliczone do oceny.
- **Woda:** dane mineralne w OFF bywają błędne (np. Badoit 3068320114453: wartości ~10× za wysokie). Przekroczenie limitu z danych bazy NIE obniża oceny – tylko wartości potwierdzone z etykiety (wklejone/przepisane).
- **E150d:** nadal bez flagi (patrz sekcja E).
- **Zamienniki:** search.openfoodfacts.org (jedyne wyszukiwanie OFF bez konta; klasyczne `cgi/search.pl` i API v2 odpowiadają 503 „wymaga konta”). Ocena zamiennika z danych wyszukiwania (Nutri-Score, NOVA, lista dodatków), bez detektora nazw.
- **Dodatki po nazwie słownej** (np. „ácido fosfórico”) rozpoznaje tylko detektor skanera toksyn (115 substancji); rdzeń rozpoznaje numery E i tagi OFF.

## G. Runda 2 (2026-12-07): reguła poziomów, E251, Minusy/Plusy

- **Reguła poziomów zmieniona.** Czerwony = niedopuszczone w UE do tego użycia/kategorii (rozp. 1223/2009 zał. II; brak w zał. II rozp. 1333/2008) ALBO IARC grupa 1. Żółty = dopuszczone z limitem/ostrzeżeniem ALBO klasyfikacja IARC 2A/2B (klasyfikacja zagrożenia, nie zakaz). Do tej pory IARC 2A dawało czerwony – to myliło ocenę dla substancji legalnych.
- **Zmienione z czerwonego na żółty:** E249, E250, E251, E252 (azotyny/azotany – dozwolone z limitami; IARC 2A dla spożytych azotanów/azotynów w warunkach endogennej nitrozacji), talk w kosmetykach, tetrachloroetylen, dichlorometan, glifosat. Pozostałe czerwone sprawdzone: czerwone zostają tylko pozycje niedopuszczone w danej kategorii (zakazy 1223/2009 zał. II, żywność spoza unijnej listy) albo IARC 1 (benzen, trichloroetylen). Pełna lista w `src/dataset.json` (96 wpisów) i `meta.tier_rules` w `data/substances.json`.
- **Podstawa dla E251/E252 w serach (kategoria 01.7.2 „sery dojrzewające”):** rozp. wykonawcze (UE) 2023/2108 – azotany 150 mg/kg (jako NO3) tylko dla serów twardych, półtwardych i półmiękkich do 9.10.2026, od 9.10.2026 75 mg/kg; produkty wprowadzone wcześniej mogą zostać do daty minimalnej trwałości. Treść ustaw zweryfikowana przez cytaty z Dz.U. w wynikach wyszukiwania; **skonsolidowanego tekstu EUR-Lex nie udało się pobrać bezpośrednio** (blokada pobierania), więc limity (150 → 75 mg/kg) są w uzasadnieniu E251/E252 podane jako informacja o kategorii na podstawie cytatu z Dz.U., a nie jako ustalenie, ile azotanów zawiera konkretny produkt.
- **Nutri-Score: brak w bazie ≠ szacunek.** Gdy OFF nie ma Nutri-Score (np. serek 7034280008022: brak soli i błonnika), aplikacja niczego nie szacuje. Ocena liczona jest z pozostałych części (dodatki, NOVA) i oznaczona „częściowa”; nasycone/tłuszcz/białko pokazywane są w Minusach/Plusach jako „poza oceną”.
- **Minusy/Plusy:** pasma FSA (UK, stosowane dobrowolnie w UE) + kara Nutri-Score ≥ 60% maksimum składowej (dane `nutriscore.2023.data.components` z OFF) = „dużo”; progi oświadczeń 1924/2006 dla błonnika i białka; NOVA; dodatki z listy; kofeina > 150 mg/l; Green-Score (poza oceną). Poziom średni pokazany jednym zdaniem. Białko liczone jako „wysokie” z udziału energii (reguła 1924/2006) – dla produktów o bardzo małej energii (np. przyprawy) może to wyglądać nietypowo, ale zgodnie z regułą.
- **Woda:** Minusy z limitów (czerwony – powyżej limitu, żółty – 80–100% limitu, próg 80% to decyzja projektowa); wartości z bazy nie obniżają oceny (patrz sekcja F).
- **Skaner owadów:** pozycja owadzia w Minusach/Plusach nie ma osobnych źródeł prawnych (reguły detektora mają tylko opisy), więc rozwinięcie pokazuje dopasowane słowo i opis reguły.
- **Nazewnictwo:** w interfejsie PL poziom „bursztynowy” zastąpiono słowem „żółty” (to samo znaczenie).
