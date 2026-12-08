/**
 * Normalizacja tekstu pod wyszukiwanie – świadoma Unicode.
 *  - NFKC (szerokie znaki CJK → zwykłe, ligatury, „ｅ１２０” → „e120”),
 *  - małe litery, usunięcie znaków diakrytycznych (NFD + zdjęcie znaków łączących),
 *  - ł→l, ø→o, ß→ss, æ→ae, œ→oe, ς→σ, hiragana → katakana, perskie/arabskie warianty liter,
 *  - wszystko, co nie jest literą/cyfrą/znakiem łączącym, staje się spacją.
 * Zachowuje mapę z pozycji w tekście złożonym do pozycji w oryginale (do podświetlania fragmentów).
 */

const MARKS = /[\u0300-\u036f\u0483-\u0489\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200c\u200d]/g;
const SPECIAL: Record<string, string> = {
  ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', ð: 'd', þ: 'th', ħ: 'h',
  ς: 'σ', ё: 'е', й: 'и', ї: 'і',
  ى: 'ي', ی: 'ي', ې: 'ي', ک: 'ك', ە: 'ه', ہ: 'ه', ۀ: 'ه', ة: 'ه', أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا',
  ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ',
};
const KEEP = /[\p{L}\p{M}\p{N}]/u;

function foldCodePoint(ch: string): string {
  let s = ch.normalize('NFKC').toLowerCase().normalize('NFD').replace(MARKS, '');
  let out = '';
  for (const c of s) {
    const code = c.codePointAt(0)!;
    // hiragana → katakana
    if (code >= 0x3041 && code <= 0x3096) {
      out += String.fromCodePoint(code + 0x60);
      continue;
    }
    out += SPECIAL[c] ?? c;
  }
  out = out.normalize('NFC');
  let res = '';
  for (const c of out) res += KEEP.test(c) ? c : ' ';
  return res;
}

export interface Folded {
  text: string;
  /** dla każdej jednostki UTF-16 tekstu złożonego: początek odpowiadającego znaku w oryginale */
  starts: number[];
  /** koniec (wyłącznie) odpowiadającego znaku w oryginale */
  ends: number[];
}

export function foldWithMap(input: string): Folded {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let i = 0;
  for (const ch of input) {
    const f = foldCodePoint(ch);
    for (let k = 0; k < f.length; k++) {
      starts.push(i);
      ends.push(i + ch.length);
    }
    text += f;
    i += ch.length;
  }
  return { text, starts, ends };
}

/** Prosta forma: tekst złożony, spacje zwinięte do jednej. */
export function fold(input: string): string {
  return foldWithMap(input).text.replace(/\s+/g, ' ').trim();
}
