import { createRequire } from 'node:module';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { webkit, devices } = require('playwright');
const b = await webkit.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'en-US', serviceWorkers: 'block' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(process.argv[2], { waitUntil: 'networkidle' });
await p.screenshot({ path: '/workspace/scanner-2w1-screens/01-ekran-glowny.png' });
console.log(await p.getAttribute('#code', 'placeholder'), await p.evaluate(() => document.documentElement.lang), JSON.stringify(errs));
await b.close();
