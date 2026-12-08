// E2E (Playwright): ekran główny, wyniki czerwony/bursztynowy/zielony, woda, napoje (cola z Open Food Facts), O aplikacji.
// Użycie: BASE=http://127.0.0.1:4399 SHOTS=/workspace/toxic-scanner-screens node e2e/ui.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const SHOTS = process.env.SHOTS || '/workspace/toxic-scanner-screens';
let bad = 0;
const must = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl-PL', isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGEERROR', e.message); bad++; });
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const manual = async (modeLabel, text) => {
    await page.goto(BASE + '/');
    await page.click(`#modes button:has-text("${modeLabel}")`);
    await page.click('#btn-photo');
    await page.click('summary:has-text("Wpisz lub wklej skład")');
    await page.fill('#ocr-manual', text);
    await page.click('#manual-analyze');
    await page.waitForSelector('.result');
  };

  await page.goto(BASE + '/');
  must((await page.textContent('h1')) === 'Skaner toksyn', 'tytuł Skaner toksyn (PL domyślnie)');
  must((await page.locator('#modes button').allTextContents()).join('|') === 'Żywność|Napoje|Kosmetyki|Chemia', 'przełącznik kategorii: Żywność|Napoje|Kosmetyki|Chemia');
  await shot('01-home');

  await manual('Żywność', 'Sugar, wheat flour, colour: titanium dioxide (E171), salt');
  must(/czerwonej listy/.test(await page.textContent('.result h2')), 'E171 w żywności → czerwony');
  must(/Niedozwolony|niedozwolon/i.test(await page.textContent('.hits')), 'powód podany (niedozwolony w UE)');
  must(/ostatnia weryfikacja 2026-12-06/.test(await page.textContent('.hits')), 'data weryfikacji przy trafieniu');
  must((await page.locator('.hit a[href^="https://"]').count()) >= 1, 'link do źródła');
  await shot('02-red-food-e171');

  await manual('Żywność', 'Water, sugar, sweetener: aspartame (E951), flavouring');
  must(/limitem lub ostrzeżeniem/.test(await page.textContent('.result h2')), 'aspartam → bursztynowy');
  await shot('03-amber-aspartame');

  await manual('Żywność', 'Sól jodowana, E250 azotyn sodu, przyprawy');
  must(await page.locator('.badge-iarc').count() === 1 && /IARC/.test(await page.textContent('.badge-iarc')), 'azotyn: plakietka IARC');
  await shot('03b-red-iarc-badge');

  await manual('Żywność', 'Mąka pszenna, woda, sól, drożdże');
  must(/Nie znaleziono substancji z listy/.test(await page.textContent('.result h2')), 'zielony: „Nie znaleziono substancji z listy”');
  must(!/bezpieczn/i.test(await page.textContent('.result h2')), 'zielony bez słowa „bezpieczny” w nagłówku');
  await shot('04-green');

  await manual('Kosmetyki', 'Aqua, Titanium Dioxide, Methylparaben, Heptylparaben, Parfum');
  must(/czerwonej|limitem/.test(await page.textContent('.result h2')), 'kosmetyk: wynik');
  must(/Heptylparaben/i.test(await page.textContent('.hits')), 'paraben spoza listy pokazany');
  await shot('05-cosmetic');

  // woda
  await manual('Napoje', 'Natural mineral water');
  await page.click('#water-open');
  await page.click('input[value="nmw"]');
  await page.click('summary:has-text("Wklej tekst z etykiety")');
  await page.fill('#w-paste', 'Azotany 31 mg/l; Fluorki 2,1 mg/l; Sód 12 mg/l; Ołów <1 µg/l; Azotyny 0,05 mg/l');
  await page.click('#w-read');
  await page.click('#w-calc');
  await page.waitForSelector('.wres');
  const wtxt = await page.textContent('.water');
  must(/Fluorki|Fluoride/i.test(wtxt) && /1,5 mg\/l|1\.5 mg\/l/.test(wtxt), 'woda: fluorki z ostrzeżeniem 1,5 mg/l');
  must(await page.locator('.wres.st-amber').count() >= 1, 'woda: bursztyn (fluorki 1,5–5 mg/l w mineralnej)');
  must(/limitem|bursztyn/i.test(await page.textContent('.result h2')) || /limitem lub ostrzeżeniem/.test(await page.textContent('.result h2')), 'werdykt wody wchodzi do wyniku');
  await shot('06-water');

  // cola z Open Food Facts (żywe zapytanie)
  await page.goto(BASE + '/');
  await page.fill('#code', '5449000000996');
  await page.click('#manual-form button[type=submit]');
  await page.waitForSelector('.result', { timeout: 30000 });
  must(/Coca-Cola/.test(await page.textContent('.product')), 'OFF: znaleziono Coca-Cola');
  must(/Napoje/.test(await page.textContent('#rmodes button.on')), 'cola wykryta jako Napoje (categories_tags)');
  must(/Kwas fosforowy/i.test(await page.textContent('.hits')), 'cola: kwas fosforowy E338 (amber)');
  must(/limitem lub ostrzeżeniem/.test(await page.textContent('.result h2')), 'cola → bursztynowy');
  must(/Kofein/i.test(await page.textContent('.caffeine')), 'cola: notatka o kofeinie');
  await shot('07-drinks-cola');

  // EN
  await page.click('.langsw button[data-ui=en]');
  must(/Found a substance permitted with a limit or warning/.test(await page.textContent('.result h2')), 'przełącznik EN działa na wyniku');
  await page.click('#act-home');
  must((await page.textContent('h1')) === 'Toxin scanner', 'EN: Toxin scanner');
  await page.click('.langsw button[data-ui=pl]');
  await page.click('#btn-about');
  must(/SVHC/.test(await page.textContent('.about')) && /EFSA/.test(await page.textContent('.about')), 'O aplikacji: ECHA SVHC i EFSA ADI nieuwzględnione');
  must(/1223\/2009/.test(await page.textContent('.about')) && /2003\/40/.test(await page.textContent('.about')), 'O aplikacji: podstawy prawne');
  await shot('08-about');

  await browser.close();
  console.log(bad ? `\n${bad} BŁĘDÓW` : '\nWSZYSTKO OK');
  process.exit(bad ? 1 : 0);
})();
