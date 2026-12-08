/**
 * Normalizacja odczytanych kodów do GTIN (numer produktu GS1) przed zapytaniem do Open Food/Beauty/Products Facts.
 * Obsługuje: EAN-13, EAN-8, UPC-A, UPC-E, ITF-14 / GTIN-14, GS1-128 i GS1 DataBar (ciągi z AI 01),
 * Data Matrix / QR z ciągiem GS1 (FNC1 / GS) oraz GS1 Digital Link (URL z /01/<GTIN>).
 * Specyfikacja: GS1 General Specifications (struktura GTIN, AI 01, suma kontrolna mod 10), GS1 Digital Link URI Syntax.
 */

/** Suma kontrolna GS1 (mod 10, wagi 3/1 od prawej) dla dowolnej długości GTIN (8/12/13/14). */
export function gs1Check(body: string): number {
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(body[i]) * w;
  return (10 - (sum % 10)) % 10;
}

export function gs1Valid(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  return gs1Check(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** UPC-E (8 cyfr: system 0/1, 6 cyfr, cyfra kontrolna) → UPC-A (12 cyfr). Zwraca null, gdy kod nie jest poprawnym UPC-E. */
export function upcEtoA(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null;
  const ns = upce[0];
  const d = upce.slice(1, 7);
  const check = upce[7];
  const last = d[5];
  let body: string;
  if (last <= '2') body = `${ns}${d[0]}${d[1]}${last}0000${d[2]}${d[3]}${d[4]}`;
  else if (last === '3') body = `${ns}${d[0]}${d[1]}${d[2]}00000${d[3]}${d[4]}`;
  else if (last === '4') body = `${ns}${d[0]}${d[1]}${d[2]}${d[3]}00000${d[4]}`;
  else body = `${ns}${d[0]}${d[1]}${d[2]}${d[3]}${d[4]}0000${last}`;
  if (gs1Check(body) !== Number(check)) return null;
  return body + check;
}

export type CodeKind = 'ean13' | 'ean8' | 'upca' | 'upce' | 'gtin14' | 'gs1' | 'digitallink' | 'other';

export interface Gtin {
  /** GTIN-13 (albo GTIN-8 dla EAN-8) – postać, w jakiej OFF zwykle trzyma kod */
  primary: string;
  /** kolejne warianty do sprawdzenia, gdy pierwszy nie zostanie znaleziony */
  variants: string[];
  kind: CodeKind;
  raw: string;
}

const GS = '\u001d';

/** Wyciąga AI 01 (GTIN-14) z ciągu elementów GS1: „(01)…”, „]C1 01…”, „]d2 01…”, „]Q3 01…”, z separatorami FNC1/GS. */
export function gtinFromElementString(raw: string): string | null {
  let s = raw.trim();
  const paren = s.match(/\(01\)\s*(\d{14})/);
  if (paren) return paren[1];
  s = s.replace(/^\][A-Za-z]\d/, ''); // identyfikator symbologii
  s = s.replace(/^\u001d/, '');
  // czyste „01” + 14 cyfr na początku (GS1-128, DataBar Expanded, Data Matrix GS1)
  const m = s.match(/^01(\d{14})(?:$|\u001d|\d|\D)/);
  if (m && gs1Valid(m[1])) return m[1];
  // AI 01 po separatorze GS
  const after = s.split(GS).map((x) => x.match(/^01(\d{14})/)).find(Boolean);
  if (after && gs1Valid(after[1])) return after[1];
  return null;
}

/** GS1 Digital Link: https://<domena>/…/01/<GTIN>[/…][?…]; także „/gtin/<GTIN>”. */
export function gtinFromDigitalLink(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const m = url.pathname.match(/\/(?:01|gtin)\/(\d{8}|\d{12,14})(?:\/|$)/);
  if (m && gs1Valid(m[1])) return m[1];
  const q = url.searchParams.get('01') ?? url.searchParams.get('gtin');
  if (q && /^\d{8}$|^\d{12,14}$/.test(q) && gs1Valid(q)) return q;
  return null;
}

function uniq(a: string[]): string[] {
  return [...new Set(a.filter(Boolean))];
}

/** Z GTIN-8/12/13/14 buduje kanoniczną postać GTIN-13 oraz warianty (12-cyfrowy UPC, bazowy GTIN z kodu opakowania zbiorczego). */
export function variantsOf(code: string): { primary: string; variants: string[] } | null {
  if (!gs1Valid(code)) return null;
  if (code.length === 8) return { primary: code, variants: uniq([code, '00000' + code]) };
  if (code.length === 12) return { primary: '0' + code, variants: uniq(['0' + code, code]) };
  if (code.length === 13) {
    const v = [code];
    if (code.startsWith('0')) v.push(code.slice(1)); // UPC-A bez wiodącego zera
    if (code.startsWith('00000')) v.push(code.slice(5)); // GTIN-8 dopełniony zerami
    return { primary: code, variants: uniq(v) };
  }
  // GTIN-14
  if (code.startsWith('0')) {
    const inner = variantsOf(code.slice(1))!;
    return { primary: inner.primary, variants: uniq([...inner.variants, code]) };
  }
  // cyfra wskaźnika 1–8 = opakowanie zbiorcze; bazowy produkt = cyfry 2–13 + nowa cyfra kontrolna
  const baseBody = code.slice(1, 13);
  const base13 = baseBody + gs1Check(baseBody);
  return { primary: base13, variants: uniq([base13, code, base13.startsWith('0') ? base13.slice(1) : '']) };
}

/** Normalizuje dowolny odczyt (format z ZXing albo tekst wpisany ręcznie) do GTIN. null = to nie jest numer produktu. */
export function normalizeScan(raw: string, format?: string): Gtin | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  const f = (format ?? '').toUpperCase();
  // Codabar: znaki start/stop A–D (lub T, N, *, E) nie należą do danych
  const core = f === 'CODABAR' ? text.replace(/^[A-DTN*E]/i, '').replace(/[A-DTN*E]$/i, '') : text;
  const digits = core.replace(/[\s-]/g, '');
  if (f === 'UPC_E' || (/^\d{8}$/.test(digits) && f === '' && !gs1Valid(digits) && upcEtoA(digits))) {
    const a = upcEtoA(digits);
    if (a) {
      const v = variantsOf(a)!;
      return { primary: v.primary, variants: uniq([...v.variants, digits]), kind: 'upce', raw: text };
    }
  }
  if (/^\d+$/.test(digits) && [8, 12, 13, 14].includes(digits.length)) {
    const v = variantsOf(digits);
    if (v) {
      const kind: CodeKind = digits.length === 8 ? 'ean8' : digits.length === 12 ? 'upca' : digits.length === 13 ? 'ean13' : 'gtin14';
      // 8 cyfr może być też UPC-E – dołóż rozwinięcie jako wariant
      const e = digits.length === 8 ? upcEtoA(digits) : null;
      const extra = e ? variantsOf(e)!.variants : [];
      return { primary: v.primary, variants: uniq([...v.variants, ...extra]), kind, raw: text };
    }
    // 8 cyfr z błędną sumą EAN-8 może być UPC-E
    if (digits.length === 8) {
      const a = upcEtoA(digits);
      if (a) {
        const v2 = variantsOf(a)!;
        return { primary: v2.primary, variants: uniq([...v2.variants, digits]), kind: 'upce', raw: text };
      }
    }
    return null;
  }
  const dl = gtinFromDigitalLink(text);
  if (dl) {
    const v = variantsOf(dl)!;
    return { ...v, kind: 'digitallink', raw: text };
  }
  const es = gtinFromElementString(text);
  if (es) {
    const v = variantsOf(es)!;
    return { ...v, kind: 'gs1', raw: text };
  }
  return null;
}
