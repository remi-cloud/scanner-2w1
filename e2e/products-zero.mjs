// E2E produktów Skanera produktów (2w1): node e2e/products.mjs <base> <webkit|chromium> [shots]
// Wpisuje kod (jak po skanie), czeka na wynik z prawdziwych baz (OFF/OBF/OPF), sprawdza zgodność części „owady” z oceną i Minusami/Plusami.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { webkit, chromium, devices } = require('playwright');
const [, , base, engine = 'webkit', shots = ''] = process.argv;
const CASES = [
  ['7034280008022', 'Synnøve ser'], ['5900085011180', 'Maggi'], ['5449000000996', 'Coca-Cola'], ['0011110028099', 'sok pomarańczowy'],
  ['3068320055008', 'Evian'], ['4056489254683', 'tuńczyk Nixe'], ['6221155058522', 'szampon'], ['3610340675423', 'Ultra Doux'],
  ['3017620422003', 'Nutella'], ['4800361410816', 'PH Bear Brand'], ['4807770270123', 'PH Lucky Me'], ['4800361331500', 'PH 4800361331500'],
  ['5000159492737', 'M&M’s peanut (E120)'], ['8480000209962', 'jogurt truskawka Mercadona (E120)'], ['8000500269206', 'Kinder Schoko-Bons (E904)'],
];
const dev = devices['iPhone 13'];
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch();
const ctx = engine === 'webkit'
  ? await browser.newContext({ ...dev, locale: 'en-US', serviceWorkers: 'block' })
  : await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: dev.userAgent, locale: 'en-US', serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
let reqs = [];
page.on('request', (r) => { const u = r.url(); if (/open(food|beauty|products)facts\.org\/api\/v2\/product\//.test(u)) reqs.push(u.replace(/\?.*/, '')); });
const out = { engine, base, lang: {}, products: [] };

// język: domyślnie PL (przeglądarka en-US), ?lang=en, zapamiętanie
await page.goto(base, { waitUntil: 'networkidle' });
out.lang.default = { html: await page.evaluate(() => document.documentElement.lang), h1: await page.textContent('h1') };
if (shots) await page.screenshot({ path: shots + '/01-ekran-glowny.png' });
await page.goto(base + '?lang=en', { waitUntil: 'networkidle' });
out.lang.qEn = { html: await page.evaluate(() => document.documentElement.lang), h1: await page.textContent('h1') };
await page.goto(base, { waitUntil: 'networkidle' });
out.lang.enRemembered = await page.evaluate(() => document.documentElement.lang);
await page.click('.langsw button[data-ui="pl"]');
await page.reload({ waitUntil: 'networkidle' });
out.lang.plAfterClick = await page.evaluate(() => document.documentElement.lang);

for (const [code, name] of CASES) {
  reqs = [];
  const e0 = errors.length;
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.fill('#code', code);
  const t0 = Date.now();
  await page.click('#manual-form button[type=submit]');
  let info;
  try {
    await page.waitForFunction(() => !document.querySelector('.spinner') && (document.querySelector('.cx-score') || document.querySelector('.ins-banner')), null, { timeout: 45000 });
    await page.waitForTimeout(1200);
    const isPh = code.startsWith('480');
    if (isPh) await page.waitForFunction(() => { const o = document.getElementById('cx-ph-out'); return o && o.textContent.trim().length > 20; }, null, { timeout: 30000 }).catch(() => {});
    info = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const ban = q('.ins-banner');
      const det = q('#ins-detail');
      const minus = [...document.querySelectorAll('.pm-minus .pm-item')].map((x) => x.querySelector('b')?.textContent ?? '');
      const plus = [...document.querySelectorAll('.pm-plus .pm-item')].map((x) => x.querySelector('b')?.textContent ?? '');
      const insPart = [ban?.innerText ?? '', det?.innerText ?? '', ...plus.filter((p) => /owad/i.test(p))].join(' ');
      return {
        title: q('.pname')?.textContent ?? null,
        notFound: !!q('.cx-score.none'),
        score: q('.cx-ring span')?.textContent ?? null,
        band: q('.cx-sc-text h2')?.textContent ?? null,
        reason: q('.pm-line')?.textContent ?? null,
        insClass: ban ? [...ban.classList].find((c) => c.startsWith('ins-') && c !== 'ins-banner') : null,
        insText: ban?.querySelector('b')?.textContent ?? null,
        detClass: det ? [...det.classList].find((c) => c.startsWith('ins-') && c !== 'ins-detail') : null,
        detHits: det ? [...det.querySelectorAll('.hit-title')].map((x) => x.textContent) : [],
        insMinus: minus.filter((m) => /owad/i.test(m)), insPlus: plus.filter((p) => /owad/i.test(p)),
        nMinus: minus.length, nPlus: plus.length,
        bannerAboveScore: !!(ban && q('.cx-score') && (ban.compareDocumentPosition(q('.cx-score')) & Node.DOCUMENT_POSITION_FOLLOWING)),
        ph: !!q('#cx-ph'), phOpen: !!q('#cx-ph[open]'), phOut: (q('#cx-ph-out')?.innerText ?? '').slice(0, 160),
        origin: q('.cx-origin')?.textContent?.slice(0, 80) ?? null,
        safeWordIns: /bezpieczn/i.test(insPart),
        undef: /undefined|\bNaN\b/.test(document.body.innerText),
      };
    });
  } catch (e) { info = { error: String(e).slice(0, 200) }; }
  info.ms = Date.now() - t0;
  info.requests = reqs.length; info.dupRequests = reqs.length - new Set(reqs).size;
  info.pageErrors = errors.slice(e0);
  // zgodność
  const s = info.score === null || info.score === undefined ? null : Number(info.score);
  const c = info.insClass;
  let ok = !info.error && !info.notFound && !!c && c === info.detClass && !info.safeWordIns && !info.undef && info.pageErrors.length === 0 && info.dupRequests === 0 && info.bannerAboveScore;
  if (c === 'ins-red') ok = ok && info.insMinus.length === 1 && info.insPlus.length === 0 && info.detHits.length > 0 && s === 0 && /Nie kupuj – składnik z owadów/.test(info.band ?? '') && /^Ocena 0: wykryto składnik z owadów – /.test(info.reason ?? '');
  else ok = ok && !/Nie kupuj/.test(info.band ?? '') && !/^Ocena 0: wykryto składnik z owadów/.test(info.reason ?? '');
  if (c === 'ins-green') ok = ok && info.insPlus.length === 1 && info.insMinus.length === 0;
  if (c === 'ins-unknown') ok = ok && info.insPlus.length === 0 && info.insMinus.length === 0;
  if (code.startsWith('480')) ok = ok && info.ph && info.phOpen;
  info.pass = ok;
  out.products.push({ code, name, ...info });
  console.error((ok ? 'PASS ' : 'FAIL ') + code + ' ' + name + ' | ' + info.title + ' | score ' + info.score + ' | ' + info.insText + ' | ' + info.ms + 'ms' + (info.error ? ' ' + info.error : ''));
  if (shots) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: shots + '/p-' + code + '-top.png' });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    if (h < 16000) await page.screenshot({ path: shots + '/p-' + code + '-full.png', fullPage: true }).catch(() => {});
  }
}
out.errors = errors;
out.pass = out.products.every((p) => p.pass) && out.lang.default.html === 'pl' && out.lang.qEn.html === 'en' && out.lang.enRemembered === 'en' && out.lang.plAfterClick === 'pl' && errors.length === 0;
console.log(JSON.stringify(out, null, 1));
await browser.close();
