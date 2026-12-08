/**
 * Direct-upload missing Pages assets, then write .deploy/manifest.json.
 * Auth: CF_PAGES_UPLOAD_JWT or CF_PAGES_UPLOAD_JWT_FILE (JSON or raw token).
 * Does not print the token.
 */
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { createBLAKE3 } from 'hash-wasm';
import mime from 'mime';
const mimeLookup = (p) => mime.getType(p);

const dist = new URL('../dist', import.meta.url).pathname.replace(/\/$/, '');
const outDir = new URL('../.deploy', import.meta.url).pathname.replace(/\/$/, '');
mkdirSync(outDir, { recursive: true });

function loadJwt() {
  if (process.env.CF_PAGES_UPLOAD_JWT) return process.env.CF_PAGES_UPLOAD_JWT.trim();
  const f = process.env.CF_PAGES_UPLOAD_JWT_FILE;
  if (!f) throw new Error('Brak tokenu: ustaw CF_PAGES_UPLOAD_JWT_FILE');
  const raw = readFileSync(f, 'utf8');
  const jsonStart = raw.indexOf('{');
  const jsonEnd = raw.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    const obj = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
    const jwt = obj?.result?.jwt || obj?.jwt;
    if (jwt) return jwt;
  }
  const m = raw.match(/eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/);
  if (m) return m[0];
  throw new Error('Nie znaleziono JWT w pliku tokenu');
}

const IGNORE = new Set(['_headers', '_redirects', '_routes.json', '_worker.js']);
function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (!IGNORE.has(name) && !name.endsWith('.map')) acc.push(p);
  }
  return acc;
}

const jwt = loadJwt();
const hasher = await createBLAKE3();
const files = walk(dist);
const entries = [];
for (const p of files) {
  const rel = relative(dist, p).split('\\').join('/');
  const buf = readFileSync(p);
  const b64 = buf.toString('base64');
  const ext = extname(p).substring(1);
  const hash = hasher.init().update(b64).update(ext).digest('hex').slice(0, 32);
  const contentType = mimeLookup(rel) || 'application/octet-stream';
  entries.push({ rel, path: p, hash, size: buf.length, b64, contentType });
}

const manifest = Object.fromEntries(entries.map((e) => ['/' + e.rel, e.hash]));
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Manifest: ${entries.length} plików, ${(entries.reduce((n, e) => n + e.size, 0) / 1048576).toFixed(1)} MB`);

const headers = { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' };

async function cf(path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 400) }; }
  if (!res.ok || data.success === false) {
    const err = (data.errors || []).map((e) => e.message).join('; ') || text.slice(0, 300);
    throw new Error(`${path} HTTP ${res.status}: ${err}`);
  }
  return data;
}

const hashes = [...new Set(entries.map((e) => e.hash))];
const missingRes = await cf('/pages/assets/check-missing', { hashes });
const missing = new Set(missingRes.result ?? missingRes);
console.log(`Do wgrania: ${missing.size} z ${hashes.length} unikalnych hashów`);

const toUpload = entries.filter((e) => missing.has(e.hash));
// dedupe by hash
const seen = new Set();
const unique = [];
for (const e of toUpload) {
  if (seen.has(e.hash)) continue;
  seen.add(e.hash);
  unique.push(e);
}

const MAX_BUCKET = 30 * 1024 * 1024;
const MAX_FILES = 20;
let bucket = [];
let bucketSize = 0;
const flush = async () => {
  if (!bucket.length) return;
  const payload = bucket.map((e) => ({
    key: e.hash,
    value: e.b64,
    base64: true,
    metadata: { contentType: e.contentType },
  }));
  await cf('/pages/assets/upload', payload);
  console.log(`Wgrano pakiet ${bucket.length} plików (${(bucketSize / 1048576).toFixed(1)} MB)`);
  bucket = [];
  bucketSize = 0;
};
for (const e of unique) {
  // b64 is ~4/3 of size; keep batches modest
  const encoded = Math.ceil(e.size * 1.37);
  if (bucket.length && (bucket.length >= MAX_FILES || bucketSize + encoded > MAX_BUCKET)) await flush();
  bucket.push(e);
  bucketSize += encoded;
}
await flush();

await cf('/pages/assets/upsert-hashes', { hashes });
console.log('upsert-hashes OK');
writeFileSync(join(outDir, 'upload-ok'), new Date().toISOString());
