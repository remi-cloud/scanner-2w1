// OCR + wpis ręczny: owady sprawdzane też na tekście ze zdjęcia. node e2e/ocr-insect.mjs <base>
import { createRequire } from 'node:module';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { chromium, webkit, devices } = require('playwright');
const [, , base, eng = 'chromium'] = process.argv;
const L = '/workspace/insect-scanner/e2e/labels/';
const browser = eng === 'webkit' ? await webkit.launch() : await chromium.launch();
const ctx = await browser.newContext(eng === 'webkit' ? { ...devices['iPhone 13'], locale: 'pl-PL' } : { viewport: { width: 390, height: 844 }, locale: 'pl-PL' });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
const res = [];
async function manual(text) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.click('#btn-photo');
  await page.click('summary:has-text("Wpisz lub wklej skład")');
  await page.fill('#ocr-manual', text);
  await page.click('#manual-analyze');
  await page.waitForSelector('.ins-banner');
  return page.evaluate(() => ({ ins: document.querySelector('.ins-banner b')?.textContent, score: document.querySelector('.cx-ring span')?.textContent ?? null, minus: [...document.querySelectorAll('.pm-minus .pm-item b')].map((x) => x.textContent).filter((x) => /owad/.test(x)) }));
}
res.push({ case: 'manual carmine', ...(await manual('Cukier, syrop glukozowy, barwnik: karmin, aromat')) });
res.push({ case: 'manual E124 (not insect)', ...(await manual('Cukier, barwnik: czerwień koszenilowa A (E124), woda, aromat')) });
res.push({ case: 'manual plain', ...(await manual('Mąka pszenna, woda, sól, drożdże, olej rzepakowy')) });
for (const f of ['s1-dobre-swiatlo.jpg', 's6-bez-owadow-freia.jpg']) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.click('#btn-photo');
  await page.setInputFiles('#file-pick', L + f);
  await page.waitForSelector('#crop-go', { timeout: 30000 });
  await page.click('#crop-go');
  const t0 = Date.now();
  await page.waitForSelector('.ins-banner', { timeout: 240000 }).catch(() => {});
  res.push({ case: 'OCR ' + f, ms: Date.now() - t0, ...(await page.evaluate(() => ({ ins: document.querySelector('.ins-banner b')?.textContent ?? null, conf: document.body.innerText.match(/Pewność odczytu: \d+%/)?.[0] ?? null }))) });
}
console.log(JSON.stringify({ res, errs }, null, 1));
await browser.close();
