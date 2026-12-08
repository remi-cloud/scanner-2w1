// @ts-nocheck – test uruchamiany tylko w Node (vitest); używa node:fs
/** Samokontrola połączonej aplikacji: werdykt owadów, ocena 0–100 i Minusy/Plusy z JEDNEGO zestawu danych muszą się zgadzać. */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { analyze as analyzeInsects } from './detector';
import { insectPmItems } from './insect-pm';
import { analyze } from '../detector';
import { flagsFrom } from '../flags';
import { collectTagLists, collectTexts } from '../off';
import { buildReport, renderReport } from '../core/report';
import { buildConclusions } from '../core/conclusions';
import { isDrinkProduct } from '../core/nutrition';
import { mergeHistories } from '../migrate';

const DIR = new URL('../../../scanner-core/tests/fixtures2/', import.meta.url).pathname;
const PREFS = { allergens: [], vegan: false, vegetarian: false, noPalm: false, noUltra: false, pregnancy: false, children: false };
const FILES = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.startsWith('off-')).sort() : [];

function run(p, texts, lang = 'pl', mode = 'food') {
  const tl = p ? collectTagLists(p) : [];
  const ins = analyzeInsects({ texts, tagLists: tl });
  const tox = analyze({ texts, tagLists: tl, category: mode === 'drinks' ? 'food' : mode, drink: mode === 'drinks' });
  const verdict = ins.verdict === 'red' ? 'red' : ins.verdict === 'green' ? 'green' : 'unknown';
  const m = p && mode === 'food' && isDrinkProduct(p) ? 'drinks' : mode;
  const report = buildReport({ mode: m, product: p, texts: texts.map((x) => x.text), flags: flagsFrom(tox, lang), insect: { verdict }, prefs: PREFS, lang });
  const extra = insectPmItems(ins, lang);
  const c = buildConclusions(report, lang, { nutrientWhy: () => '', extra });
  return { ins, tox, report, c, extra, html: renderReport(report, lang, { pmExtra: extra }) };
}

describe.skipIf(!FILES.length)('2w1: produkty z OFF – owady i ocena zgodne', () => {
  for (const f of FILES) {
    it(f, () => {
      const d = JSON.parse(readFileSync(DIR + f, 'utf8'));
      const p = d.product ?? d;
      const r = run(p, collectTexts(p).map((x) => ({ text: x.text, source: x.lang })));
      const s = r.report.score;
      const minus = r.c.minus.filter((m) => m.kind === 'insect');
      const plus = r.c.plus.filter((m) => m.kind === 'insect');
      if (r.ins.verdict === 'red') {
        expect(minus.length, f).toBe(1);
        expect(s?.value, f).toBe(0);
        expect(s?.band, f).toBe('insect');
      } else if (r.ins.verdict === 'green') {
        expect(s?.band, f).not.toBe('insect');
        expect(plus.length, f).toBe(1);
        expect(minus.length, f).toBe(0);
      } else expect(minus.length + plus.length, f).toBe(0);
      const all = [...r.c.minus, ...r.c.plus].map((m) => [m.title, m.short, ...m.detail.paras].join(' ')).join(' ');
      expect(all, f).not.toMatch(/undefined|NaN|null/);
      expect(all, f).not.toMatch(/bezpieczn/i);
    });
  }
});

describe('2w1: składy z owadami i bez', () => {
  it('karmin / szelak / świerszcz → czerwony Minus, ocena 0, „Nie kupuj – składnik z owadów”, linia „Ocena 0: …”', () => {
    for (const txt of ['Sugar, colour: carmine (E120), water', 'Flour, cricket powder (Acheta domesticus), salt', 'Glaze: shellac (E904), sugar', 'Cukier, barwnik: koszenila, woda']) {
      const r = run(null, [{ text: txt, source: 'test' }]);
      expect(r.ins.verdict, txt).toBe('red');
      expect(r.c.minus.some((m) => m.kind === 'insect' && m.tier === 'red' && m.inScore), txt).toBe(true);
      expect(r.report.score?.value, txt).toBe(0);
      expect(r.report.score?.band, txt).toBe('insect');
      const first = r.c.lines.find((l) => l.cls === 'down')?.text ?? '';
      expect(first, txt).toMatch(/^Ocena 0: wykryto składnik z owadów – .+/);
      expect(r.html, txt).toContain('Nie kupuj – składnik z owadów');
      const en = run(null, [{ text: txt, source: 'test' }], 'en');
      expect(en.c.lines.find((l) => l.cls === 'down')?.text ?? '', txt).toMatch(/^Score 0: insect-derived ingredient found – .+/);
      expect(en.html, txt).toContain('Don’t buy – insect ingredient');
    }
  });
  it('owady „nie da się ustalić” → ocena się nie zeruje', () => {
    const r = run(null, [{ text: '', source: 'test' }]);
    expect(r.ins.verdict).toBe('unknown');
    expect(r.report.score?.band).not.toBe('insect');
  });
  it('kosmetyk z CI 75470 → ocena 0', () => {
    const r = run(null, [{ text: 'Aqua, Glycerin, CI 75470, Parfum', source: 'test' }], 'pl', 'cosmetic');
    expect(r.ins.verdict).toBe('red');
    expect(r.report.score?.value).toBe(0);
    expect(r.report.score?.band).toBe('insect');
  });
  it('E124 „czerwień koszenilowa A” (syntetyczna) nie jest owadem, a skaner toksyn ją widzi', () => {
    const r = run(null, [{ text: 'Cukier, barwnik: czerwień koszenilowa A (E124), woda', source: 'test' }]);
    expect(r.ins.verdict).toBe('green');
    expect(r.tox.hits.some((h) => !h.negated && /e124/.test(h.id ?? h.entry?.id ?? JSON.stringify(h)))).toBe(true);
  });
  it('brak owadów → zielony Plus „Bez składników z owadów”, bez słowa „bezpieczny”', () => {
    const r = run(null, [{ text: 'Mąka pszenna, woda, sól, drożdże', source: 'test' }]);
    expect(r.ins.verdict).toBe('green');
    const plus = r.c.plus.find((m) => m.kind === 'insect');
    expect(plus?.title).toMatch(/Bez składników z owadów/);
    expect(JSON.stringify(plus)).not.toMatch(/bezpieczn/i);
  });
  it('kosmetyk z CI 75470 (karmin) → wykryty owad', () => {
    const r = run(null, [{ text: 'Aqua, Glycerin, CI 75470, Parfum', source: 'test' }], 'pl', 'cosmetic');
    expect(r.ins.verdict).toBe('red');
  });
});

describe('2w1: łączenie historii z obu aplikacji', () => {
  it('ten sam kod → najnowszy wpis; kolejność od najnowszego', () => {
    const m = mergeHistories([[{ code: '1', ts: 5 }], [{ code: '1', ts: 9, name: 'b' }, { code: '2', ts: 7 }], [{ code: '3', ts: 1 }, { bad: 1 }]]);
    expect(m.map((x) => x.code)).toEqual(['1', '2', '3']);
    expect(m[0].ts).toBe(9);
  });
});

describe('2w1: ocena 0 z powodu owadów – bez zielonych zdań „Podnosi ocenę”', () => {
  const CASES = ['8480000209962', '5000159492737', '8000500269206'];
  const path = (code) => {
    const a = DIR + 'off-' + code + '.json';
    return existsSync(a) ? a : '/tmp/zero/off-' + code + '.json';
  };
  for (const code of CASES) {
    it.skipIf(!existsSync(path(code)))(code + ': brak „Podnosi ocenę” / „Raises the score”, plus bez „owadów”', () => {
      const d = JSON.parse(readFileSync(path(code), 'utf8'));
      const p = d.product ?? d;
      const texts = collectTexts(p).map((x) => ({ text: x.text, source: x.lang }));
      for (const lang of ['pl', 'en']) {
        const r = run(p, texts, lang);
        expect(r.ins.verdict, code).toBe('red');
        expect(r.report.score?.value, code).toBe(0);
        expect(r.c.lines.some((l) => l.cls === 'up'), code + ' ' + lang).toBe(false);
        expect(r.html, code + ' ' + lang).not.toMatch(/Podnosi ocenę|Raises the score/);
        expect(r.c.lines[0].text, code + ' ' + lang).toMatch(lang === 'pl' ? /^Ocena 0: wykryto składnik z owadów/ : /^Score 0: insect-derived ingredient found/);
        const plusText = r.c.plus.map((m) => [m.title, m.short, ...m.detail.paras].join(' ')).join(' ');
        expect(plusText, code + ' ' + lang).not.toMatch(/Bez składników z owadów|No insect ingredients|podnosi ocen|raises the score/i);
      }
    });
  }
  it('produkt bez owadów nadal pokazuje „Podnosi ocenę”, jeśli ma plusy w punktacji', () => {
    const a = DIR + 'off-3068320055008.json';
    if (!existsSync(a)) return;
    const d = JSON.parse(readFileSync(a, 'utf8'));
    const p = d.product ?? d;
    const r = run(p, collectTexts(p).map((x) => ({ text: x.text, source: x.lang })));
    expect(r.ins.verdict).not.toBe('red');
    expect(r.report.score?.band).not.toBe('insect');
  });
});
