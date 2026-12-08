// @ts-nocheck – test uruchamiany tylko w Node (vitest); używa node:fs
/**
 * Samokontrola na prawdziwych produktach z Open Food/Beauty/Products Facts (zapisane odpowiedzi API w
 * scanner-core/tests/fixtures2): ocena 0–100, listy Minusy/Plusy i werdykt detektora muszą być zgodne
 * ze sobą i z danymi. Wynik zapisuje się też jako tabela (SELFCHECK_OUT=/ścieżka.md).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { analyze, caffeineMgLFromNutriments } from './detector';
import { collectTagLists, collectTexts } from './off';
import { detectorCategory, modeFromSource } from './product';
import { flagsFrom } from './flags';
import { evaluateWater, guessWaterType, isWaterProduct, waterFromNutriments, waterPmItems } from './water';
import { buildReport, renderReport } from './core/report';
import { buildConclusions, type PmItem } from './core/conclusions';
import { nutritionFrom } from './core/nutrition';

const DIR = new URL('../../scanner-core/tests/fixtures2/', import.meta.url).pathname;
const have = existsSync(DIR);
const PREFS = { allergens: [], vegan: false, vegetarian: false, noPalm: false, noUltra: false, pregnancy: false, children: false } as never;

type P = Record<string, unknown>;
const load = (f: string): { p: P; src: 'off' | 'obf' | 'opf'; code: string } => {
  const d = JSON.parse(readFileSync(DIR + f, 'utf8'));
  return { p: (d.product ?? d) as P, src: f.slice(0, 3) as 'off', code: f.replace(/^\w+-/, '').replace('.json', '') };
};

function run(f: string, lang: 'pl' | 'en' = 'pl') {
  const { p, src, code } = load(f);
  const cats = p.categories_tags;
  const mode = modeFromSource(src, cats);
  const texts = collectTexts(p as never);
  const a = analyze({
    texts, tagLists: collectTagLists(p as never), category: detectorCategory(mode), drink: mode === 'drinks',
    caffeineMgL: mode === 'drinks' ? caffeineMgLFromNutriments(p.nutriments as never) : undefined,
  });
  const flags = flagsFrom(a, lang);
  let extra: PmItem[] = [];
  let waterRed = false;
  if (mode === 'drinks' && isWaterProduct(cats)) {
    const type = guessWaterType(cats, String(p.product_name ?? '')) ?? 'other';
    const res = evaluateWater(type, waterFromNutriments(p.nutriments));
    extra = waterPmItems(res, lang, false);
    waterRed = res.verdict === 'red';
  }
  const report = buildReport({ mode, product: p, texts: texts.map((x) => x.text), flags, prefs: PREFS, lang, waterOverLimit: false });
  const c = buildConclusions(report, lang, { nutrientWhy: () => '', extra });
  const html = renderReport(report, lang, { pmExtra: extra, nutriGrade: p.nutriscore_grade });
  return { p, src, code, mode, a, flags, report, c, html, waterRed };
}

const numIn = (s: string) => Number((/(\d[\d\s\u00a0]*[,.]?\d*)\s*g\b/.exec(s)?.[1] ?? 'NaN').replace(/[\s\u00a0]/g, '').replace(',', '.'));
const FILES = have ? readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : [];
const rows: string[] = [];

describe.skipIf(!have)('samokontrola: ocena = Minusy/Plusy = dane', () => {
  it('ma co najmniej 15 produktów z różnych kategorii', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(15);
    for (const code of ['7034280008022', '5900085011180', '5449000000996', '3068320055008']) expect(FILES.some((f) => f.includes(code))).toBe(true);
    expect(FILES.some((f) => f.startsWith('obf-'))).toBe(true);
    expect(FILES.some((f) => f.startsWith('opf-'))).toBe(true);
  });

  for (const f of FILES) {
    it(f, () => {
      const r = run(f);
      const { report, c, p } = r;
      const s = report.score;
      const food = report.mode === 'food' || report.mode === 'drinks';
      const grade = report.grade;
      const all = [...c.minus, ...c.plus];
      const inMinus = (kind: string, key?: string) => c.minus.some((m) => m.kind === kind && (key === undefined || m.key === key));
      const inPlus = (kind: string, key?: string) => c.plus.some((m) => m.kind === kind && (key === undefined || m.key === key));

      // tekst: brak zepsutych wartości i słów, których nie wolno użyć
      for (const it of all) {
        const txt = [it.title, it.short, it.label, ...it.detail.paras].join(' ');
        expect(txt, f).not.toMatch(/undefined|NaN|\[object|null/);
        expect(txt, f).not.toMatch(/\bbezpieczn[aeyąi]\b|\bczyst[aey]\b/i);
      }
      expect(r.html).toContain('class="pm"');
      expect(r.html).not.toMatch(/undefined|NaN/);

      // czerwona substancja ⇒ limit 24 i czerwony Minus; dobra ocena ⇒ brak czerwonych Minusów
      const redIn = c.minus.filter((m) => m.tier === 'red' && m.inScore);
      if (s && s.value >= 50) expect(redIn.length, `${f}: dobra ocena a czerwony minus`).toBe(0);
      if (report.reds > 0 && s) {
        expect(s.value, f).toBeLessThanOrEqual(24);
        expect(redIn.length, f).toBeGreaterThan(0);
      }
      if (s?.caps.length) expect(s.value, f).toBeLessThanOrEqual(49);
      // podpis „limit 24” tylko gdy naprawdę obniżył
      for (const cap of s?.caps ?? []) expect(['red', 'water', 'insect_red', 'insect_amber', 'insect_zero']).toContain(cap);

      // liczba żółtych/czerwonych substancji w ocenie = liczba takich Minusów
      const subst = c.minus.filter((m) => (m.kind === 'additive' || m.kind === 'flag') && m.inScore);
      const counted = [...report.additives.filter((x) => x.tier !== 'green'), ...report.flagged.filter((x) => x.kind !== 'insect' && !report.additives.some((a) => x.e && a.code === x.e.toLowerCase().replace(/\s/g, '')))];
      expect(subst.length, `${f}: substancje w ocenie vs minusy`).toBe(counted.length);
      for (const m of subst) expect(m.title).toMatch(/czerwony|żółty/);

      if (food) {
        // Nutri-Score ↔ listy
        if (grade === 'a' || grade === 'b') { expect(inPlus('nutriscore')).toBe(true); expect(inMinus('nutriscore')).toBe(false); }
        else if (grade === 'd' || grade === 'e') { expect(inMinus('nutriscore')).toBe(true); expect(inPlus('nutriscore')).toBe(false); }
        else if (grade === 'c') { expect(inMinus('nutriscore') || inPlus('nutriscore')).toBe(false); }
        else {
          expect(all.some((m) => m.kind === 'nutriscore'), f).toBe(false);
          if (s) { expect(s.partial, f).toBe(true); expect(c.lines.some((l) => l.cls === 'gap'), f).toBe(true); }
        }
        // NOVA ↔ listy
        const nova = report.facts.nova;
        expect(inMinus('nova')).toBe(nova === 4);
        expect(inPlus('nova')).toBe(nova === 1 || nova === 2);
        // wartości odżywcze: poziom „wysoka/niska” ↔ Minus/Plus, kwoty zgodne z danymi
        const nut = nutritionFrom(p as never, report.mode === 'drinks');
        const negC = ((report.nutriscore?.data as { components?: { negative?: { id: string; points: number; points_max: number }[] } } | undefined)?.components?.negative ?? []);
        const nsHighOf = (key: string) => { const id = key === 'saturates' ? 'saturated_fat' : key; const x = negC.find((n) => n.id === id); return !!x && x.points_max > 0 && x.points / x.points_max >= 0.6; };
        for (const row of nut?.rows ?? []) {
          if (row.key === 'energy') { expect(inMinus('nutrient', 'energy'), f).toBe(nsHighOf('energy')); continue; }
          if (row.band === 'high' || nsHighOf(row.key)) {
            expect(inMinus('nutrient', row.key), `${f}: ${row.key} high`).toBe(true);
            expect(inPlus('nutrient', row.key)).toBe(false);
          } else if (row.band === 'low') {
            expect(inPlus('nutrient', row.key), `${f}: ${row.key} low`).toBe(true);
            expect(inMinus('nutrient', row.key)).toBe(false);
          } else if (row.key !== 'fibre' && row.key !== 'protein') {
            expect(all.some((m) => m.kind === 'nutrient' && m.key === row.key), `${f}: ${row.key} medium`).toBe(false);
          }
          if ((row.key === 'fibre' || row.key === 'protein') && !row.band) expect(inPlus('nutrient', row.key), `${f}: ${row.key} claim`).toBe(row.claim === 'high' || row.claim === 'source');
          if (row.key === 'fibre' || row.key === 'protein') expect(inMinus('nutrient', row.key)).toBe(false);
          const it = all.find((m) => m.kind === 'nutrient' && m.key === row.key);
          if (it) {
            if (/</.test(it.title)) { expect(row.value, f).toBeLessThan(0.01); expect(row.value, f).toBeGreaterThan(0); continue; }
            const tol = row.value >= 100 ? 0.5 : row.value >= 1 ? 0.05 : 0.005;
            expect(Math.abs(numIn(it.title) - row.value), `${f}: kwota ${it.title} vs ${row.value}`).toBeLessThanOrEqual(tol + 1e-9);
            expect(it.inScore, f).toBe(grade !== null);
          }
        }
        // kofeina
        const mg = report.caffeine?.mgL;
        expect(inMinus('caffeine')).toBe(!!report.caffeine && !report.caffeine.exempt && mg !== undefined && mg > 150);
      }
      // dodatki z listą „bez substancji” i konflikt z Minusami
      if (inPlus('none')) expect(subst.length + c.minus.filter((m) => m.kind === 'clp').length, f).toBe(0);

      // werdykt detektora ↔ ocena
      if (r.a.verdict === 'red' && food) expect(report.reds + report.ambers, f).toBeGreaterThan(0);
      if (r.a.verdict === 'green' && food) expect(subst.length, f).toBe(0);

      // czy wiersz „Obniża ocenę” wymienia dokładnie punkty z oceny
      if (s) {
        const down = c.lines.find((l) => l.cls === 'down')!;
        for (const m of c.minus.filter((x) => x.inScore).slice(0, 5)) expect(down.text, f).toContain(m.label);
      }

      rows.push(
        `| ${r.code} | ${String(p.product_name ?? '').slice(0, 28).replace(/\|/g, '/')} | ${r.mode} | ${s ? `${s.value}${s.partial ? ' (częściowa)' : ''}` : '–'} | ${grade ?? '–'} | ${report.facts.nova ?? '–'} | ${report.reds}/${report.ambers} | ${c.minus.map((m) => m.title).join('; ') || '–'} | ${c.plus.map((m) => m.title).join('; ') || '–'} |`,
      );
    });
  }

  it('serek Gulost & cheddar (7034280008022): 38 częściowa, żółty E251, NOVA 4, nasycone 18 g, białko 24 g', () => {
    const r = run('off-7034280008022.json');
    const s = r.report.score!;
    expect(s.value).toBe(38);
    expect(s.partial).toBe(true);
    expect(s.caps).toEqual([]);
    expect(r.report.grade).toBeNull();
    expect(r.report.nutriMissing).toEqual(expect.arrayContaining(['salt', 'fibre']));
    const t = r.c.minus.map((m) => m.title);
    expect(t.some((x) => /^E251 .* – żółty$/.test(x))).toBe(true);
    expect(t).toContain('NOVA 4 – ultraprzetworzony');
    expect(t.some((x) => /^Tłuszcze nasycone 18 g – dużo$/.test(x))).toBe(true);
    expect(r.c.plus.map((m) => m.title).some((x) => /^Białko 24 g – dużo$/.test(x))).toBe(true);
    expect(r.c.minus.filter((m) => m.kind === 'nutrient').every((m) => !m.inScore)).toBe(true);
    const lines = r.c.lines.map((l) => l.text).join(' ');
    expect(lines).toMatch(/Obniża ocenę: E251 \(żółty\), NOVA 4\./);
    expect(lines).toMatch(/Brak Nutri-Score \(w bazie brakuje: sól, błonnik\)/);
    expect(lines).not.toMatch(/Podnosi ocenę/);
    expect(lines).toMatch(/Poza punktacją, ale widoczne w Plusach: Białko 24 g – dużo/);
    expect(r.c.minus.find((m) => m.key === 'e251')!.short).toMatch(/kat\. 01\.7\.2|ser/);
    expect(r.html).toMatch(/Minusy/);
    expect(r.html).toMatch(/Plusy/);
  });

  it('Maggi (5900085011180): 30 = 0/60 + 30/30 + 0/10', () => {
    const r = run('off-5900085011180.json');
    expect(r.report.score!.value).toBe(30);
    expect(r.report.score!.partial).toBe(false);
    expect(r.c.minus.some((m) => m.kind === 'nutriscore' && m.label === 'Nutri-Score E')).toBe(true);
    expect(r.c.plus.some((m) => m.kind === 'none')).toBe(true);
  });

  it('angielska wersja ma te same punkty', () => {
    const pl = run('off-7034280008022.json');
    const en = run('off-7034280008022.json', 'en');
    expect(en.c.minus.length).toBe(pl.c.minus.length);
    expect(en.c.plus.length).toBe(pl.c.plus.length);
    expect(en.c.minus.map((m) => m.title).join(' ')).toMatch(/Saturated fat 18 g – high/);
  });

  it('zapis tabeli', () => {
    const out = process.env.SELFCHECK_OUT;
    if (out) writeFileSync(out, '| EAN | Produkt | Tryb | Ocena | Nutri | NOVA | czerw./żółte | Minusy | Plusy |\n|---|---|---|---|---|---|---|---|---|\n' + rows.sort().join('\n') + '\n');
    expect(true).toBe(true);
  });
});
