import { createRequire } from 'node:module';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { webkit, devices } = require('playwright');
const [, , base, out] = process.argv;
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'pl-PL', serviceWorkers: 'block' });
const page = await ctx.newPage();
const res = {};
for (const code of ['4800361410816', '4807770270123', '4800361331500']) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.fill('#code', code);
  await page.click('#manual-form button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('.spinner') && document.querySelector('.ins-banner'), null, { timeout: 45000 });
  const ok = await page.waitForFunction(() => { const t = (document.getElementById('cx-ph-out')?.textContent ?? '').trim(); return t.length > 0 && !/^Sprawdzam/.test(t); }, null, { timeout: 60000 }).then(() => true).catch(() => false);
  res[code] = { done: ok, text: (await page.evaluate(() => document.getElementById('cx-ph-out')?.innerText ?? '')).slice(0, 300) };
  if (code === '4800361410816') {
    await page.evaluate(() => document.getElementById('cx-ph').scrollIntoView());
    await page.screenshot({ path: out + '/05b-filipiny-rejestr-fda.png' });
  }
}
console.log(JSON.stringify(res, null, 1));
await browser.close();
