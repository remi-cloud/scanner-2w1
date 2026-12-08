#!/bin/bash
# Pobiera dane językowe Tesseract (best_int) z paczek npm @tesseract.js-data przez jsDelivr.
cd "$(dirname "$0")"
LANGS="afr aze bel ben bos bre bul cat ceb ces chi_sim chi_tra cym dan deu ell eng epo est eus fao fas fin fra gla gle glg guj heb hin hrv hun hye ind isl ita jav jpn kan kat kaz khm kir kmr kor lao lat lav lit ltz mal mar mkd mlt mon mya nep nld nor oci pan pol por pus que ron rus sin slk slv spa sqi srp srp_latn sun swa swe tam tel tgk tgl tha tur uig ukr urd uzb vie yid yor amh fry"
for l in $LANGS; do
  [ -s "$l.traineddata.gz" ] && continue
  code=$(curl -s -m 120 -o "$l.tmp" -w "%{http_code}" "https://cdn.jsdelivr.net/npm/@tesseract.js-data/$l/4.0.0_best_int/$l.traineddata.gz")
  if [ "$code" = "200" ] && [ "$(head -c2 "$l.tmp" | od -An -tx1 | tr -d " \n")" = "1f8b" ]; then mv "$l.tmp" "$l.traineddata.gz"; echo "ok $l $(stat -c%s $l.traineddata.gz)"; else rm -f "$l.tmp"; echo "MISSING $l ($code)"; fi
done
