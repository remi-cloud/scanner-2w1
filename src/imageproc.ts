/**
 * Przetwarzanie obrazu pod OCR – czyste funkcje na tablicach (bez DOM), więc testowalne w Node.
 * Obrazy szare: Uint8Array o rozmiarze w*h (0 = czarny, 255 = biały).
 */

export function toGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) {
    g[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  }
  return g;
}

export function histogram(g: Uint8Array): Uint32Array {
  const h = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) h[g[i]]++;
  return h;
}

/** Próg Otsu (maksymalizacja wariancji międzyklasowej). */
export function otsuThreshold(hist: ArrayLike<number>): number {
  let total = 0;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) {
    total += hist[i];
    sumAll += i * hist[i];
  }
  let wB = 0;
  let sumB = 0;
  let best = -1;
  let thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return thr;
}

/** Rozciągnięcie kontrastu (percentyle) – zwraca nową tablicę. */
export function stretchContrast(g: Uint8Array, lowPct = 0.02, highPct = 0.02): Uint8Array {
  const hist = histogram(g);
  const total = g.length;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255; lo++) {
    acc += hist[lo];
    if (acc > total * lowPct) break;
  }
  for (let acc = 0; hi > 0; hi--) {
    acc += hist[hi];
    if (acc > total * highPct) break;
  }
  const out = new Uint8Array(g.length);
  if (hi - lo < 20) {
    out.set(g);
    return out;
  }
  const k = 255 / (hi - lo);
  for (let i = 0; i < g.length; i++) {
    const v = (g[i] - lo) * k;
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return out;
}

export function invert(g: Uint8Array): Uint8Array {
  const out = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) out[i] = 255 - g[i];
  return out;
}

/** Czy obraz to jasny tekst na ciemnym tle (większość pikseli poniżej progu Otsu i tło ciemne). */
export function needsInversion(g: Uint8Array): boolean {
  const hist = histogram(g);
  const t = otsuThreshold(hist);
  let dark = 0;
  for (let i = 0; i <= t; i++) dark += hist[i];
  const darkFrac = dark / g.length;
  return darkFrac > 0.58;
}

/** Wyrównanie oświetlenia: dzieli obraz przez rozmyte tło (maksimum lokalne) – usuwa gradienty, cienie i część odblasków. */
export function flatField(g: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const half = Math.max(3, radius | 0);
  const W1 = w + 1;
  const sum = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let rs = 0;
    for (let x = 0; x < w; x++) {
      rs += g[y * w + x];
      sum[(y + 1) * W1 + x + 1] = sum[y * W1 + x + 1] + rs;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const n = (x1 - x0) * (y1 - y0);
      const mean = (sum[y1 * W1 + x1] - sum[y0 * W1 + x1] - sum[y1 * W1 + x0] + sum[y0 * W1 + x0]) / n;
      // tło ≈ średnia z okna (tekst zajmuje mniejszość pikseli), więc iloraz ≈ 1 na tle i < 1 na tekście
      const v = (g[y * w + x] / Math.max(24, mean)) * 215;
      out[y * w + x] = v > 255 ? 255 : v;
    }
  }
  return out;
}

/** Binaryzacja Sauvoli (próg lokalny; dobra przy nierównym oświetleniu, odblaskach, cieniach). */
export function sauvola(g: Uint8Array, w: number, h: number, window: number, k = 0.2, R = 128): Uint8Array {
  const half = Math.max(2, window >> 1);
  const W1 = w + 1;
  const sum = new Float64Array(W1 * (h + 1));
  const sq = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let rs = 0;
    let rq = 0;
    for (let x = 0; x < w; x++) {
      const v = g[y * w + x];
      rs += v;
      rq += v * v;
      sum[(y + 1) * W1 + x + 1] = sum[y * W1 + x + 1] + rs;
      sq[(y + 1) * W1 + x + 1] = sq[y * W1 + x + 1] + rq;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w, x + half + 1);
      const n = (x1 - x0) * (y1 - y0);
      const s = sum[y1 * W1 + x1] - sum[y0 * W1 + x1] - sum[y1 * W1 + x0] + sum[y0 * W1 + x0];
      const q = sq[y1 * W1 + x1] - sq[y0 * W1 + x1] - sq[y1 * W1 + x0] + sq[y0 * W1 + x0];
      const mean = s / n;
      const variance = Math.max(0, q / n - mean * mean);
      const sd = Math.sqrt(variance);
      const thr = mean * (1 + k * (sd / R - 1));
      out[y * w + x] = g[y * w + x] > thr ? 255 : 0;
    }
  }
  return out;
}

/** Binaryzacja progiem Otsu liczonym osobno dla kafelków (z wygładzeniem progów między kafelkami). */
export function otsuTiles(g: Uint8Array, w: number, h: number, tile: number): Uint8Array {
  const tx = Math.max(1, Math.round(w / tile));
  const ty = Math.max(1, Math.round(h / tile));
  const tw = w / tx;
  const th = h / ty;
  const globalT = otsuThreshold(histogram(g));
  const thr = new Float32Array(tx * ty);
  for (let j = 0; j < ty; j++) {
    for (let i = 0; i < tx; i++) {
      const hist = new Uint32Array(256);
      const x0 = Math.floor(i * tw);
      const x1 = Math.floor((i + 1) * tw);
      const y0 = Math.floor(j * th);
      const y1 = Math.floor((j + 1) * th);
      let lo = 255;
      let hi = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const v = g[y * w + x];
          hist[v]++;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      // kafelek bez kontrastu (samo tło) – użyj progu globalnego, ale nie wyżej niż tło
      thr[j * tx + i] = hi - lo < 40 ? Math.min(globalT, lo + (hi - lo) / 2 - 1) : otsuThreshold(hist);
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ty - 1, Math.max(0, y / th - 0.5));
    const j0 = Math.floor(fy);
    const j1 = Math.min(ty - 1, j0 + 1);
    const wy = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(tx - 1, Math.max(0, x / tw - 0.5));
      const i0 = Math.floor(fx);
      const i1 = Math.min(tx - 1, i0 + 1);
      const wx = fx - i0;
      const t =
        (thr[j0 * tx + i0] * (1 - wx) + thr[j0 * tx + i1] * wx) * (1 - wy) +
        (thr[j1 * tx + i0] * (1 - wx) + thr[j1 * tx + i1] * wx) * wy;
      out[y * w + x] = g[y * w + x] > t ? 255 : 0;
    }
  }
  return out;
}

/** Pasma wierszy tekstu na podstawie profilu poziomego ciemnych pikseli (obraz binarny/szary + próg). */
export function textBands(g: Uint8Array, w: number, h: number, thr: number): { start: number; end: number }[] {
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) if (g[y * w + x] <= thr) c++;
    rows[y] = c;
  }
  // wygładzenie
  const sm = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    let n = 0;
    for (let d = -1; d <= 1; d++) {
      const yy = y + d;
      if (yy >= 0 && yy < h) {
        s += rows[yy];
        n++;
      }
    }
    sm[y] = s / n;
  }
  let max = 0;
  for (let y = 0; y < h; y++) if (sm[y] > max) max = sm[y];
  if (max < 3) return [];
  const cut = max * 0.12;
  const bands: { start: number; end: number }[] = [];
  let s = -1;
  for (let y = 0; y <= h; y++) {
    const on = y < h && sm[y] > cut;
    if (on && s < 0) s = y;
    if (!on && s >= 0) {
      bands.push({ start: s, end: y });
      s = -1;
    }
  }
  return bands;
}

/** Typowa wysokość wiersza tekstu (mediana wysokości pasm) w pikselach; 0 gdy nie wykryto. */
export function medianLineHeight(g: Uint8Array, w: number, h: number): number {
  const bands = textBands(g, w, h, otsuThreshold(histogram(g)));
  const hs = bands.map((b) => b.end - b.start).filter((v) => v >= 4);
  if (hs.length < 2) return 0;
  hs.sort((a, b) => a - b);
  return hs[Math.floor(hs.length / 2)];
}

/**
 * Typowa wysokość znaku (px): percentyl wysokości ramek spójnych składowych obrazu binarnego
 * (znaki ≈ x-height/ascendery; odrzuca kropki, szum i duże plamy). 0 gdy za mało znaków.
 * To odporniejsze niż odstęp wierszy przy kilku wierszach, pochyleniu i akapitach.
 */
export function glyphHeight(bin: Uint8Array, w: number, h: number, pct = 0.6): number {
  const label = new Int32Array(w * h);
  const parent: number[] = [0];
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (bin[i] !== 0) continue; // 0 = ciemny (tekst)
      const l = x > 0 ? label[i - 1] : 0;
      const u = y > 0 ? label[i - w] : 0;
      if (l && u) {
        const rl = find(l);
        const ru = find(u);
        label[i] = Math.min(rl, ru);
        if (rl !== ru) parent[Math.max(rl, ru)] = Math.min(rl, ru);
      } else if (l || u) label[i] = l || u;
      else {
        label[i] = next;
        parent.push(next++);
      }
    }
  }
  const minY = new Int32Array(next).fill(1 << 30);
  const maxY = new Int32Array(next).fill(-1);
  const minX = new Int32Array(next).fill(1 << 30);
  const maxX = new Int32Array(next).fill(-1);
  const area = new Int32Array(next);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const l = label[y * w + x];
      if (!l) continue;
      const r = find(l);
      if (y < minY[r]) minY[r] = y;
      if (y > maxY[r]) maxY[r] = y;
      if (x < minX[r]) minX[r] = x;
      if (x > maxX[r]) maxX[r] = x;
      area[r]++;
    }
  const hs: number[] = [];
  for (let r = 1; r < next; r++) {
    if (parent[r] !== r || maxY[r] < 0) continue;
    const bh = maxY[r] - minY[r] + 1;
    const bw = maxX[r] - minX[r] + 1;
    if (bh < 5 || bh > h * 0.4 || bw > bh * 8 || area[r] < 8) continue;
    hs.push(bh);
  }
  if (hs.length < 25) return 0;
  hs.sort((a, b) => a - b);
  return hs[Math.min(hs.length - 1, Math.floor(hs.length * pct))];
}

/**
 * Kąt pochylenia tekstu (stopnie, dodatni = tekst opada w prawo / zgodnie z ruchem wskazówek zegara)
 * metodą maksymalizacji wariancji profilu poziomego po obrocie punktów.
 * Zwraca 0, gdy brak wyraźnego maksimum.
 */
export function estimateSkew(g: Uint8Array, w: number, h: number, maxDeg = 10): number {
  const thr = otsuThreshold(histogram(g));
  const pts: number[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 80000)));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) if (g[y * w + x] <= thr) pts.push(x - w / 2, y - h / 2);
  if (pts.length < 200) return 0;
  const diag = Math.ceil(Math.hypot(w, h));
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    const bins = new Float32Array(diag + 2);
    for (let i = 0; i < pts.length; i += 2) {
      // y' = y*cos - x*sin  (obrót tekstu o -deg)
      const yy = pts[i + 1] * cos - pts[i] * sin + diag / 2;
      bins[yy | 0]++;
    }
    let s = 0;
    for (let i = 0; i < bins.length; i++) s += bins[i] * bins[i];
    return s;
  };
  let best = 0;
  let bestScore = score(0);
  const base = bestScore;
  for (let d = -maxDeg; d <= maxDeg; d += 0.5) {
    const s = score(d);
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  }
  // wymagaj wyraźnej poprawy względem 0°, żeby nie „poprawiać” prostego tekstu
  return bestScore > base * 1.03 ? best : 0;
}

/** Skala powiększenia tak, by typowy znak (percentyl 60 wysokości, ≈ 0,55 em) miał ~targetH px (z ograniczeniami). */
export function chooseScale(glyphH: number, srcW: number, srcH: number, targetH = 20): number {
  let s = glyphH > 0 ? targetH / glyphH : 1;
  s = Math.min(4, Math.max(0.35, s));
  const maxSide = 4200;
  const maxPixels = 14_000_000;
  s = Math.min(s, maxSide / Math.max(srcW, srcH));
  s = Math.min(s, Math.sqrt(maxPixels / (srcW * srcH)));
  return s;
}
