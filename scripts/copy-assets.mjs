// Kopiuje worker, rdzeń WASM Tesseract.js i dane językowe (langdata/*.traineddata.gz) do public/ (ta sama domena).
import { cpSync, mkdirSync, rmSync, readdirSync, statSync, writeFileSync } from 'node:fs';
const out = 'public/tesseract';
const lang = 'public/tessdata';
rmSync(out, { recursive: true, force: true });
rmSync(lang, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync(lang, { recursive: true });
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
for (const f of ['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm']) {
  cpSync(`node_modules/tesseract.js-core/${f}.wasm.js`, `${out}/${f}.wasm.js`);
}
const sizes = {};
for (const f of readdirSync('langdata')) {
  if (!f.endsWith('.traineddata.gz')) continue;
  cpSync(`langdata/${f}`, `${lang}/${f}`);
  sizes[f.split('.')[0]] = statSync(`langdata/${f}`).size;
}
writeFileSync(`${lang}/index.json`, JSON.stringify(sizes));
console.log(`Tesseract assets copied (${Object.keys(sizes).length} języków)`);
