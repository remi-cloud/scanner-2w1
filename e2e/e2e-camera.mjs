// E2E kamery: node e2e-camera.mjs <url> <toxic|insect> <webkit|chromium> <prefix>
// WebKit: profil iPhone 13; getUserMedia zastąpione strumieniem canvas.captureStream() z prawdziwym zdjęciem kodu
// (zdjęcia produktów z Open Food Facts) – przez ten sam <video>, srcObject, play() i pętlę dekodowania co na iPhonie.
// Chromium: wbudowana sztuczna kamera z pliku y4m (te same zdjęcia, z drganiem i rozmyciem).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire('/workspace/scanner-2w1/package.json');
const { webkit, chromium, devices } = require('playwright');
const [, , base, app = 'toxic', engine = 'webkit', prefix = 'e2e'] = process.argv;
const E = '/workspace/scanner-e2e';
const out = process.env.SHOTS || '/workspace/scanner-2w1-screens';
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const res = { base, app, engine, steps: [], errors: [] };
const step = (name, ok, info = {}) => { res.steps.push({ name, ok, ...info }); console.error((ok ? 'OK  ' : 'FAIL') + ' ' + name + ' ' + JSON.stringify(info)); };

let browser, ctx;
const dev = devices['iPhone 13'];
if (engine === 'webkit') {
  browser = await webkit.launch();
  ctx = await browser.newContext({ ...dev, locale: 'pl-PL' });
  await ctx.addInitScript(({ imgs }) => {
    const w = window;
    w.__fake = { idx: 2, black: false, imgs: [] };
    for (const src of imgs) { const im = new Image(); im.src = src; w.__fake.imgs.push(im); }
    const fakeGum = async () => {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; w.__fake.canvas = c;
      const g = c.getContext('2d'); let t = 0; const frozen = !!w.__fake.freezeNext; w.__fake.freezeNext = false; w.__fake.streams = (w.__fake.streams || 0) + 1;
      const draw = () => {
        if (frozen && t > 0) return;
        t++;
        g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720);
        const im = w.__fake.imgs[w.__fake.idx];
        if (!w.__fake.black && im.complete) g.drawImage(im, Math.sin(t / 7) * 6, Math.cos(t / 5) * 4, 1280, 720);
      };
      draw(); const timer = setInterval(draw, 66);
      const s = c.captureStream(15);
      s.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer));
      return s;
    };
    try { Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: fakeGum, configurable: true, writable: true }); } catch (e) {}
    try { Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: fakeGum, configurable: true, writable: true }); } catch (e) {}
    w.__fakeInstalled = navigator.mediaDevices?.getUserMedia === fakeGum;
  }, { imgs: [dataUrl(E + '/cola.png'), dataUrl(E + '/choc.png'), dataUrl(E + '/scene.png')] });
} else {
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${E}/cola.y4m`] });
  ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: dev.userAgent, locale: 'pl-PL', permissions: ['camera'] });
}
const page = await ctx.newPage();
page.on('pageerror', (e) => res.errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') res.errors.push(m.text()); });

async function cameraState() {
  return page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), h: Math.round(b.height), w: Math.round(b.width), bottom: Math.round(b.bottom) }; };
    const v = document.querySelector('video');
    let lit = null;
    if (v && v.videoWidth) {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d'); g.drawImage(v, 0, 0, 160, 90);
      const d = g.getImageData(0, 0, 160, 90).data; let max = 0, sum = 0;
      for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10; sum += y; if (y > max) max = y; }
      lit = { max: Math.round(max), mean: Math.round(sum / (d.length / 4)) };
    }
    return {
      vh: innerHeight, video: r('video'), camBox: r('#cam-box'), frame: r('.frame'), photoBtn: r('#scan-photo-btn'), manual: r('#scan-manual-form'), close: r('#scan-close'),
      vw: v?.videoWidth, vhh: v?.videoHeight, paused: v?.paused, readyState: v?.readyState,
      attrs: v ? ['playsinline', 'webkit-playsinline', 'muted', 'autoplay'].filter((a) => v.hasAttribute(a)) : [],
      status: document.getElementById('scan-status')?.textContent, lit,
    };
  });
}
async function waitResult(t0, timeout = 30000) {
  try { await page.waitForSelector('.cx-ring', { timeout }); }
  catch (e) { const st = await page.evaluate(() => ({ dbg: window.__scanDbg, text: document.body.innerText.slice(0, 120), vw: document.querySelector('video')?.videoWidth, rs: document.querySelector('video')?.readyState, paused: document.querySelector('video')?.paused })); 
    const frame = await page.evaluate(() => { const v = document.querySelector('video'); if (!v || !v.videoWidth) return null; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return { url: c.toDataURL('image/png'), src: window.__fake?.canvas?.toDataURL('image/png'), idx: window.__fake?.idx, black: window.__fake?.black }; }).catch(() => null);
    if (frame) { (await import('node:fs')).writeFileSync(`/tmp/fail-frame-${Date.now()}.png`, Buffer.from(frame.url.split(',')[1], 'base64')); st.fake = { idx: frame.idx, black: frame.black }; if (frame.src) (await import('node:fs')).writeFileSync(`/tmp/fail-src-${Date.now()}.png`, Buffer.from(frame.src.split(',')[1], 'base64')); }
    throw new Error('timeout ' + JSON.stringify(st)); }
  await page.waitForTimeout(800);
  return page.evaluate((t0) => ({
    ms: Date.now() - t0,
    code: (document.body.innerText.match(/\b\d{13}\b/) || [null])[0],
    score: document.querySelector('.cx-ring span')?.textContent ?? null,
    band: document.querySelector('.cx-sc-text h2')?.textContent ?? null,
    sections: [...document.querySelectorAll('.cx-sec > summary > span:first-child')].map((s) => s.textContent),
    polish: /Wartości odżywcze|Składniki|Dodatki/.test(document.body.innerText),
    insect: document.querySelector('.ins-banner b')?.textContent ?? null, insectDetail: !!document.getElementById('ins-detail'),
  }), t0);
}
const inView = (b, vh) => !!b && b.h > 0 && b.top >= 0 && b.bottom <= vh + 1;

try {
  await page.goto(base, { waitUntil: 'networkidle' });
  // 1) skan na żywo: cola
  await page.click('#btn-scan');
  let t0 = Date.now();
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const cam = await cameraState();
  const camOk = cam.video?.h > 250 && cam.camBox?.h > 250 && cam.vw > 0 && cam.lit && cam.lit.max > 40 && inView(cam.frame, cam.vh) && inView(cam.photoBtn, cam.vh) && inView(cam.manual, cam.vh) && cam.attrs.length === 4;
  await page.screenshot({ path: `${out}/${prefix}-01-camera-preview.png` }).catch(() => {});
  step('camera preview visible, not black, frame + photo button + code field on screen', !!camOk, cam);
  await page.evaluate(() => { if (window.__fake) window.__fake.idx = 0; });
  t0 = Date.now();
  let r = await waitResult(t0).catch((e) => ({ error: String(e).slice(0, 120) }));
  await page.screenshot({ path: `${out}/${prefix}-02-live-scan-cola-result.png` });
  step('live video decode → result (cola 5449000000996)', r.code === '5449000000996' && !!r.score && r.polish, r);
  // 2) wstecz i skan ponownie (WebKit: czekolada, Chromium: ta sama sztuczna kamera)
  await page.click('#act-home');
  await page.waitForSelector('#btn-scan', { timeout: 5000 });
  step('back (Strona główna) → home', true);
  await page.evaluate(() => { if (window.__fake) window.__fake.idx = 1; });
  await page.click('#btn-scan');
  t0 = Date.now();
  r = await waitResult(t0).catch((e) => ({ error: String(e).slice(0, 120) }));
  const want2 = engine === 'webkit' ? '7040110572304' : '5449000000996';
  await page.screenshot({ path: `${out}/${prefix}-03-scan-again-result.png` });
  step(`scan again → result (${want2})`, r.code === want2 && !!r.score && r.polish, r);
  // 3) przycisk „Zrób zdjęcie kodu” w widoku skanera – prawdziwe pełne zdjęcie puszki (3264×2448)
  await page.click('#act-scan');
  await page.waitForSelector('#scan-photo-input', { state: 'attached' });
  await page.evaluate(() => { if (window.__fake) window.__fake.black = true; });
  t0 = Date.now();
  await page.setInputFiles('#scan-photo-input', E + '/off/5449000000996-8.jpg');
  r = await waitResult(t0, 40000).catch((e) => ({ error: String(e).slice(0, 120) }));
  await page.screenshot({ path: `${out}/${prefix}-04-photo-button-result.png` });
  step('photo button in scanner view (real can photo) → result', r.code === '5449000000996' && !!r.score, r);
  // 4) pole „wpisz numer” w widoku skanera
  await page.click('#act-home');
  await page.click('#btn-scan');
  await page.fill('#scan-code', '3068320055008');
  t0 = Date.now();
  await page.click('#scan-manual-form button[type=submit]');
  r = await waitResult(t0).catch((e) => ({ error: String(e).slice(0, 120) }));
  step('code field in scanner view → result (Evian)', r.code === '3068320055008' && !!r.score, r);
  // 4b) zamrożony podgląd (tylko WebKit): pierwszy strumień przestaje dawać klatki – skaner ma sam to wykryć i odzyskać obraz
  if (engine === 'webkit') {
    await page.click('#act-home');
    await page.evaluate(() => { window.__fake.black = false; window.__fake.idx = 0; window.__fake.freezeNext = true; window.__fake.imgsFrozenFirst = true; });
    // pierwsza klatka zamrożonego strumienia ma pokazać scenę bez kodu
    await page.evaluate(() => { window.__fake.idx = 2; });
    await page.click('#btn-scan');
    await page.waitForTimeout(600);
    await page.evaluate(() => { window.__fake.idx = 0; });
    t0 = Date.now();
    r = await waitResult(t0, 30000).catch((e) => ({ error: String(e).slice(0, 300) }));
    const dbg = await page.evaluate(() => ({ streams: window.__fake.streams }));
    step('frozen preview → scanner recovers by itself and decodes', r.code === '5449000000996' && !!r.score, { ...r, sections: undefined, ...dbg });
  }
  // 5) czarny podgląd (tylko WebKit – sterowany strumień): komunikat po polsku i wskazanie przycisku zdjęcia
  if (engine === 'webkit') {
    await page.click('#act-home');
    await page.evaluate(() => { window.__fake.black = true; });
    await page.click('#btn-scan');
    const warn = await page.waitForFunction(() => document.querySelector('#scan-status.warn')?.textContent, null, { timeout: 12000 }).then((h) => h.jsonValue()).catch(() => null);
    await page.screenshot({ path: `${out}/${prefix}-05-black-preview-message.png` });
    const attn = await page.evaluate(() => document.getElementById('scan-photo-btn')?.classList.contains('attn'));
    step('black preview → Polish message + photo button highlighted', !!warn && /czarny|nie przekazuje/.test(warn) && attn, { warn, dbg: await page.evaluate(() => window.__scanDbg) });
  }
} catch (e) {
  step('script', false, { error: String(e).slice(0, 300) });
}
await browser.close();
res.pass = res.steps.every((s) => s.ok);
console.log(JSON.stringify(res, null, 1));
