# toxic-scanner-research (built 2026-12-06, Asia/Manila)

Research dataset only, no app. Every tier is machine-verified against fetched source text by `build_substances.py` (re-runnable: `python3 build_substances.py`).

## Files
- `substances.json` - 104 entries: cosmetic 57, food 20, household 8, water 19. Tiers: red 47, amber 38, conditional (water) 19. 4 entries carry an extra `other_contexts` tier (TiO2 in cosmetics amber; formaldehyde, BPA, PFOA red in household).
- `water-limits.json` - Directive (EU) 2020/2184 Annex I (41 parameters), Directive 2003/40/EC Annex I (16 natural-mineral-water constituents), Annex III ozone residues (3), labelling rules (5).
- `UNVERIFIED.md` - blocked sources, claims not made, dropped items.
- `unverified_raw.json`, `defs.py`, `build_substances.py`, `build_water.py`, `wd.py` - build pipeline. `sources/` - fetched texts (consolidated Reg. 1223/2009 of 2026-05-18, Reg. 1333/2008 of 2026-11-08, Dir. 2020/2184, 2003/40 (PDF), 2009/54, IARC list data updated 2026-12-04, short acts via WebFetch in `sources/webfetch/`).

## Entry schema (substances.json -> substances[])
id, category (food|cosmetic|household|water), name{en,pl}, identifiers{cas, cas_verified_in_official_text, cas_crosschecked_wikidata_only, ec, e_number, inci, wikidata}, tier (red|amber|conditional), tier_basis[{type, ref, url, row_text}], eu_status, flags, reason{pl,en}, synonyms{lang: labels}, synonym_aliases{lang: aliases, lower confidence}, terms_strong (primary matching terms), abbreviations_ambiguous (match only in context), other_contexts[] (same substance, other category and tier).

## Tier rules as implemented
Red: EU cosmetics Annex II prohibited | food additive not authorised (Reg. 1333/2008 Annex II) | EU act prohibition (e.g. BPA in food contact, Lilial) | IARC 1 / 2A.
Amber: EU cosmetics Annex III/V/VI restricted | food additive authorised with limits or Annex V warning | EU act restriction | IARC 2B.
SVHC and EFSA criteria are NOT implemented (sources blocked, see UNVERIFIED.md).
Note: E104 is on the Annex V warning list (E102, E110, E122, E124, E129 also); the legal trigger is the Annex V warning, not the azo structure.
Red solely through IARC 1/2A while legal in the EU (show as "legal but classified hazardous", your call whether to keep red): glyphosate (household, IARC-only), nitrites/nitrates E249-E252 (IARC 2A for ingested nitrate/nitrite under endogenous nitrosation; also carry the amber-type EU limit basis), talc in cosmetics (IARC 2A + Annex III warning). Naphthalene (household) is amber via IARC 2B only. Use `tier_basis[].type` to tell these cases apart.

## Language coverage (entries with >=1 term, of 104)
en/pl 104, de 100, fr/nl 93, ja/zh 89, pt 84, fi/it 79, es/cs 78, ru 76, ar 73, ro 68, sv 67, hu 64, uk 61, ko 58, da 57, sl 55, tr/el 53, et 48, sk/bg 45, hr 44, lt 42, ga 39, lv 38, mt 25. Terms come mostly from Wikidata labels (crowd-sourced); thin for mt, lv, ga, lt, hr.

## Recommendations for traffic-light logic
1. States: RED / AMBER / GREEN / UNKNOWN. Worst hit wins. GREEN only if a full ingredient list was parsed with no match; "no match" is wording "nie znaleziono substancji z listy", never "bezpieczne". No list, low OCR confidence or partial list = UNKNOWN.
2. Amber = permitted with a limit/warning; labels give no concentration, so never infer "over the limit". Show the limit from `reason`.
3. Pick category from the Open Food/Beauty/Products Facts source (or user toggle) and use `other_contexts` (TiO2: red in food, amber in cosmetics). Show a "legal but classified hazardous by IARC" badge when tier_basis is IARC-only.
4. Negation: suppress a hit near "free/bez/sans/ohne/sin/senza/zonder/без/-free" (e.g. "BPA free", "paraben free"); optionally show the claim.
5. Matching: Unicode NFKC, case and diacritics folded, tolerate "E 171", "E-171", Cyrillic "Е171", suffixes; word boundaries; match `terms_strong` first, `synonyms` next, `synonym_aliases` at lower weight; `abbreviations_ambiguous` (see abbreviations_ambiguous: e.g. BHA, MIT, TiO2) only in ingredient context. OCR fuzzy (edit distance 1) only for terms >=8 chars and for E-numbers.
6. Unknown "*paraben" or "*phthalate" INCI endings: suggest AMBER "sprawdź" heuristic (not verified in law text, needs your decision).
7. Generic PFAS ("perfluoro", "polyfluoro", PTFE): INFO badge only, not red (no verified EU blanket ban).
8. Water: choose instrument by label wording: natural mineral water -> Dir. 2003/40 table; other bottled water -> Dir. 2020/2184 Annex I. Normalise units (mg/l = mg/L = mg/dm3; ppm ~ mg/l; ug/l = mg/l x 1000); "<x" values are below detection. RED if value > limit; AMBER suggested at 80-100% of limit (design choice, not legal); GREEN below. Nitrate+nitrite: [NO3]/50 + [NO2]/3 <= 1 (drinking water). Fluoride: mineral water > 1.5 mg/l needs a warning (amber, legal up to 5 mg/l), > 5 red; other water > 1.5 red. Lead and chromium limits tighten on 12 Jan 2036 (both values stored). Sodium: informational only (200 mg/l is a claim threshold, not a toxicity limit).
9. Show "last verified: 2026-12-06" and source links per hit; refresh from EUR-Lex when annexes are amended. Dataset is EU-law based; US/other jurisdictions (FDA, Prop 65) are not included, which matters for a worldwide scanner.
10. Disclaimer: informational, not medical advice.
