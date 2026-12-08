import { createRequire } from 'node:module';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { webkit, devices } = require('playwright');
const [, , base, out] = process.argv;
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'pl-PL', serviceWorkers: 'block' });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
async function open(code) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.fill('#code', code);
  await page.click('#manual-form button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('.spinner') && document.querySelector('.ins-banner'), null, { timeout: 45000 });
  await page.waitForTimeout(1500);
}
await page.goto(base, { waitUntil: 'networkidle' });
await page.screenshot({ path: out + '/01-ekran-glowny.png' });
// z owadami
await open('8480000209962');
await page.screenshot({ path: out + '/03-wynik-z-owadami-gora.png' });
await page.evaluate(() => document.getElementById('ins-detail').scrollIntoView());
await page.screenshot({ path: out + '/03b-wynik-z-owadami-szczegoly.png' });
await page.evaluate(() => document.querySelector('.pm')?.scrollIntoView());
await page.screenshot({ path: out + '/03c-wynik-z-owadami-minusy-plusy.png' });
// bez owadów
await open('7034280008022');
await page.screenshot({ path: out + '/04-wynik-bez-owadow-gora.png' });
await page.evaluate(() => document.getElementById('ins-detail').scrollIntoView());
await page.screenshot({ path: out + '/04b-wynik-bez-owadow-szczegoly.png' });
// Filipiny
await open('4800361410816');
await page.waitForFunction(() => (document.getElementById('cx-ph-out')?.textContent ?? '').trim().length > 20, null, { timeout: 30000 }).catch(() => {});
await page.screenshot({ path: out + '/05-filipiny-bear-brand-gora.png' });
await page.evaluate(() => document.getElementById('cx-ph').scrollIntoView());
await page.screenshot({ path: out + '/05b-filipiny-rejestr-fda.png' });
// kosmetyk
await open('3610340675423');
await page.screenshot({ path: out + '/06-kosmetyk-ultra-doux-gora.png' });
await page.evaluate(() => document.querySelector('.pm')?.scrollIntoView());
await page.screenshot({ path: out + '/06b-kosmetyk-minusy-plusy.png' });
console.log(JSON.stringify({ errs }));
await browser.close();
