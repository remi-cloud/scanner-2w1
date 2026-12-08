// Generuje dist/sw.js z listą plików do precache (powłoka + silnik Tesseract + dane eng/pol).
// Pozostałe języki OCR są w dist/tessdata/, ale ładują się dopiero przy użyciu (runtime cache).
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const dist = 'dist';
const shell = [];
const ocr = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = relative(dist, p).split('\\').join('/');
      if (rel === 'sw.js' || rel === 'index.html' || rel.endsWith('.map') || rel.startsWith('_')) continue;
      if (rel.startsWith('tessdata/')) {
        if (rel === 'tessdata/eng.traineddata.gz' || rel === 'tessdata/pol.traineddata.gz') ocr.push(rel);
      } else if (rel.startsWith('tesseract/')) ocr.push(rel);
      else shell.push(rel);
    }
  }
})(dist);
shell.sort();
ocr.sort();
const hash = createHash('sha256');
for (const f of shell) hash.update(f).update(readFileSync(join(dist, f)));
hash.update(readFileSync(join(dist, 'index.html')));
hash.update(readFileSync('scripts/sw.template.js'));
const version = hash.digest('hex').slice(0, 10);
const listShell = ['./', ...shell.map((f) => './' + f)];
const listOcr = ocr.map((f) => './' + f);
const tpl = readFileSync('scripts/sw.template.js', 'utf8')
  .replace('__VERSION__', version)
  .replace('__PRECACHE_SHELL__', JSON.stringify(listShell))
  .replace('__PRECACHE_OCR__', JSON.stringify(listOcr));
writeFileSync(join(dist, 'sw.js'), tpl);
const mb = (arr) => (arr.reduce((n, f) => n + statSync(join(dist, f)).size, 0) / 1024 / 1024).toFixed(1);
console.log(`sw.js: wersja ${version}; powłoka ${listShell.length} plików (~${mb(shell)} MB), OCR ${listOcr.length} plików (~${mb(ocr)} MB)`);
