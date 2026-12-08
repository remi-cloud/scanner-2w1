// Porównanie z aplikacjami źródłowymi: node e2e/compare.mjs <toxicBase> <insectBase>
import { createRequire } from 'node:module';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { chromium, devices } = require('playwright');
const [, , tox, ins] = process.argv;
const CODES = process.env.CODES ? process.env.CODES.split(',') : ['7034280008022','5900085011180','5449000000996','0011110028099','3068320055008','4056489254683','6221155058522','3610340675423','3017620422003','4800361410816','4807770270123','4800361331500','5000159492737','8480000209962','8000500269206'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pl-PL', serviceWorkers: 'block' });
const page = await ctx.newPage();
async function one(base, code) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.fill('#code', code);
  await page.click('#manual-form button[type=submit]');
  try {
    await page.waitForFunction(() => !document.querySelector('.spinner') && (document.querySelector('.cx-score') || document.querySelector('.result')), null, { timeout: 45000 });
    await page.waitForTimeout(800);
    return await page.evaluate(() => ({
      score: document.querySelector('.cx-ring span')?.textContent ?? null,
      nf: !!document.querySelector('.cx-score.none'),
      insect: [...document.querySelectorAll('.result h2')].map((x) => x.textContent).join(' / ') || null,
    }));
  } catch (e) { return { error: String(e).slice(0, 80) }; }
}
const rows = [];
for (const c of CODES) rows.push({ code: c, toxic: await one(tox, c), insect: await one(ins, c) });
console.log(JSON.stringify(rows, null, 1));
await browser.close();
