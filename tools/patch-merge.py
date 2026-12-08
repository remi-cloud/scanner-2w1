
import re
P='/workspace/scanner-2w1/src/main.ts'
s=open(P,encoding='utf8').read()
def rep(old,new,count=1):
    global s
    assert old in s, old[:80]
    s=s.replace(old,new,count)

rep("import { initUiLang, setUiLang, t, uiLang } from './i18n';",
"""import { initUiLang, setUiLang, t, uiLang } from './i18n';
import { analyze as analyzeInsects, detectInText as detectInsectsInText, type Analysis as InsectAnalysis, type Hit as InsectHit } from './insect/detector';
import { groupHits as groupInsectHits, insectPmItems, ruleTextFor } from './insect/insect-pm';
import { t as ti } from './insect/i18n';
import { migrateLegacyStorage } from './migrate';""")
rep("const APP_VERSION = '2.4';\nsetStoreNamespace('toksyn');",
"""/** Skaner produktów 1.0 = Skaner toksyn 2.4 + Skaner owadów 3.4 w jednej aplikacji (jedno skanowanie, jeden wynik). */
const APP_VERSION = '1.0';
migrateLegacyStorage();
setStoreNamespace('produkty');""")
rep("const MODE_KEY = 'toksyn.mode';","const MODE_KEY = 'produkty.mode';")

rep("function showResult(v: ResultView, keepScroll = false) {",
r"""/* ---------- składniki z owadów (logika ze Skanera owadów 3.4) ---------- */

function insectSourceLabel(src: string): string {
  if (/^[a-z]{2,3}$/.test(src)) {
    let name = src;
    try {
      name = new Intl.DisplayNames([uiLang()], { type: 'language' }).of(src) ?? src;
    } catch {
      /* stary silnik */
    }
    return ti('src_text', { lang: name });
  }
  return src || ti('src_text', { lang: '–' });
}

/** Ten sam tekst składu i te same znaczniki z jednego zapytania do bazy – bez drugiego pobierania. */
function insectAnalysis(v: ResultView): InsectAnalysis | null {
  if (!v.product && !v.texts.length) return null;
  return analyzeInsects({
    texts: v.texts.map((x) => ({ text: x.text, source: insectSourceLabel(x.source) })),
    tagLists: v.tagLists.map((x) => ({ tags: x.tags, source: ti(x.source === 'additives' ? 'src_tags_add' : 'src_tags_ing') })),
    ocrConfidence: v.ocr?.confidence,
  });
}

function insectNames(a: InsectAnalysis): string[] {
  return [...new Set(groupInsectHits(a.hits).map((g) => ruleTextFor(g.hit.rule, uiLang()).title))];
}

/** Pasek na górze wyniku: werdykt owadów jednym zdaniem. */
function insectBannerHtml(a: InsectAnalysis | null): string {
  if (!a) return '';
  const cls = a.verdict === 'red' ? 'red' : a.verdict === 'green' ? 'green' : 'unknown';
  const icon = a.verdict === 'red' ? '🪲' : a.verdict === 'green' ? '✓' : '?';
  const names = insectNames(a);
  const head =
    a.verdict === 'red'
      ? ti('ins_found', { names: names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') })
      : a.verdict === 'green'
        ? ti('ins_none')
        : ti('ins_unknown');
  return `<section class="ins-banner ins-${cls}" id="ins-banner" aria-label="${esc(ti('ins_h'))}">
    <span class="ins-ico" aria-hidden="true">${icon}</span>
    <div class="ins-txt"><b>${esc(head)}</b> <a href="#ins-detail" class="ins-more">${esc(ti('ins_more'))} ↓</a></div>
  </section>`;
}

function insectContextHtml(h: InsectHit): string {
  if (!h.before && !h.after) return `<code>${esc(h.matched)}</code>`;
  const pre = h.before.length >= 40 ? '…' : '';
  const post = h.after.length >= 40 ? '…' : '';
  return `${pre}${esc(h.before)}<mark>${esc(h.matched)}</mark>${esc(h.after)}${post}`;
}

function insectHitHtml(h: InsectHit, count = 1): string {
  const r = ruleTextFor(h.rule, uiLang());
  return `
    <li class="hit">
      <div class="hit-title">${esc(r.title)}${r.latin ? ` <i>(${esc(r.latin)})</i>` : ''}${count > 1 ? ` <span class="count">×${count}</span>` : ''}</div>
      <div class="hit-ctx">${insectContextHtml(h)}</div>
      <div class="hit-meta">${esc(ti('matchedWord'))}: <b>${esc(h.matched)}</b> · ${esc(ti('source'))}: ${esc(h.source)}${
        h.fuzzy ? ` · <span class="fuzzy">${esc(ti('fuzzy'))}</span>` : ''
      }</div>
      <p class="hit-expl">${esc(r.explanation)}</p>
    </li>`;
}

/** Szczegóły owadów: cytaty ze składu (czerwony) albo zakres sprawdzenia (zielony) – bez słowa „bezpieczny”. */
function insectDetailHtml(a: InsectAnalysis | null, v: ResultView): string {
  if (!a) return '';
  const conf = v.ocr?.confidence;
  let body = '';
  let head = '';
  let icon = '❔';
  if (a.verdict === 'red') {
    icon = '🪲';
    head = ti('r_red');
    body = `<ul class="hits">${groupInsectHits(a.hits).map((g) => insectHitHtml(g.hit, g.count)).join('')}</ul><p class="fineprint">${esc(ti('r_red_note'))}</p>`;
  } else if (a.verdict === 'green') {
    icon = '✓';
    head = ti('r_green');
    body = `<p class="fineprint">${esc(ti('ins_none_scope'))}</p><p class="fineprint strong">${esc(ti('r_green_note'))}</p>${
      a.lowConfidence ? `<p class="fineprint warnline">${esc(ti('r_green_lowocr', { conf: conf ?? 0 }))}</p>` : ''
    }`;
  } else {
    head = ti('r_unknown');
    body = `<p>${esc(v.product && !v.ocr ? ti('r_nodata') : ti('ins_unknown_why'))}</p>`;
  }
  const cls = a.verdict === 'red' ? 'red' : a.verdict === 'green' ? 'green' : 'unknown';
  return `<section class="ins-detail ins-${cls}" id="ins-detail" aria-label="${esc(ti('ins_h'))}">
    <h3><span aria-hidden="true">${icon}</span> ${esc(ti('ins_h'))}: ${esc(head)}</h3>
    ${body}
  </section>`;
}

function showResult(v: ResultView, keepScroll = false) {""")

rep("""  const a = analyseView(v);
  const p = v.product;""","""  const a = analyseView(v);
  const ins = insectAnalysis(v);
  const p = v.product;""")
rep("""    waterOverLimit: wres?.verdict === 'red' && !v.water?.fromOff,
    prefs,""","""    waterOverLimit: wres?.verdict === 'red' && !v.water?.fromOff,
    // składnik z owadów potwierdzony w składzie → ocena najwyżej 24 (zasada ze Skanera owadów 3.4)
    insect: ins ? { verdict: ins.verdict === 'red' ? 'red' : ins.verdict === 'green' ? 'green' : 'unknown' } : undefined,
    prefs,""")
rep("const pmExtra = wres ? waterPmItems(wres, lang, !v.water?.fromOff) : [];",
"const pmExtra: PmItem[] = [...(wres ? waterPmItems(wres, lang, !v.water?.fromOff) : []), ...(ins ? insectPmItems(ins, lang) : [])];")
rep("""    afterScore: (body ? `<div class="cx-note">${body}</div>` : '') + waterBlock,""",
"""    afterScore: (body ? `<div class="cx-note">${body}</div>` : '') + insectDetailHtml(ins, v) + waterBlock,""")
rep("""      ${productCard}
      ${modeRow}""","""      ${productCard}
      ${insectBannerHtml(ins)}
      ${modeRow}""")
rep("""  const hits = detectInText({ text, source: '' }, detectorCategory(v.mode), { drink: v.mode === 'drinks' }).filter((h) => !h.negated && h.kind !== 'othercat');
  if (!hits.length) return esc(text);""","""  const hits: { start: number; end: number; cls: string }[] = [
    ...detectInText({ text, source: '' }, detectorCategory(v.mode), { drink: v.mode === 'drinks' })
      .filter((h) => !h.negated && h.kind !== 'othercat')
      .map((h) => ({ start: h.start, end: h.end, cls: '' })),
    ...detectInsectsInText({ text, source: '' }).map((h) => ({ start: h.start, end: h.end, cls: 'ins' })),
  ].sort((x, y) => x.start - y.start || y.end - x.end);
  if (!hits.length) return esc(text);""")
rep("""    out += esc(text.slice(pos, h.start)) + `<mark>${esc(text.slice(h.start, h.end))}</mark>`;
    pos = h.end;
  }
  return out + esc(text.slice(pos));
}

function reasonText(a: Analysis""","""    out += esc(text.slice(pos, h.start)) + `<mark${h.cls ? ` class="${h.cls}"` : ''}>${esc(text.slice(h.start, h.end))}</mark>`;
    pos = h.end;
  }
  return out + esc(text.slice(pos));
}

function reasonText(a: Analysis""")
rep("""      <h3>${esc(t('about_h3'))}</h3><p>${esc(t('about_p3'))}</p>""","""      <h3>${esc(t('about_h3'))}</h3><p>${esc(t('about_p3'))}</p>
      <h3>${esc(ti('ins_h'))}</h3><p>${esc(ti('about_l3'))}</p><p>${esc(ti('about_p3'))}</p>""")
rep("""<p class="fineprint">${esc(t('version'))} ${APP_VERSION}</p>""","""<p class="fineprint">${esc(t('version'))} ${APP_VERSION} · ${esc(t('about_merged'))}</p>""")
rep("""  void Promise.all([import('./ocr'), import('./detector'), import('./core/scanner'), import('./off'), import('./langs')]).then(
    ([ocr, det, sc, off, langs]) => {
      (window as unknown as Record<string, unknown>).__toxinScanner = { ...ocr, ...det, ...sc, ...off, ...langs, resolveChoice };""",
"""  void Promise.all([import('./ocr'), import('./detector'), import('./core/scanner'), import('./off'), import('./langs'), import('./insect/detector')]).then(
    ([ocr, det, sc, off, langs, insect]) => {
      (window as unknown as Record<string, unknown>).__toxinScanner = { ...ocr, ...det, ...sc, ...off, ...langs, resolveChoice, insect };""")
open(P,'w',encoding='utf8').write(s)

P='/workspace/scanner-2w1/src/i18n.ts'
s=open(P,encoding='utf8').read()
rep("const KEY = 'toksyn.ui';","const KEY = 'produkty.ui';\nconst LEGACY_KEYS = ['toksyn.ui', 'skaner.ui'];")
rep("""    const saved = localStorage.getItem(KEY);
    if (saved === 'pl' || saved === 'en') return saved;""","""    // link z ?lang=en (albo ?lang=pl) otwiera aplikację w tym języku i zapamiętuje wybór
    const q = new URLSearchParams(location.search).get('lang')?.toLowerCase();
    if (q === 'pl' || q === 'en') {
      localStorage.setItem(KEY, q);
      return q;
    }
    const saved = localStorage.getItem(KEY) ?? LEGACY_KEYS.map((k) => localStorage.getItem(k)).find((x) => x === 'pl' || x === 'en') ?? null;
    if (saved === 'pl' || saved === 'en') return saved;""")
rep("appTitle: 'Skaner toksyn',","appTitle: 'Skaner produktów',")
rep("appTitle: 'Toxin scanner',","appTitle: 'Product Scanner',")
rep("lead: 'Sprawdź skład żywności, napojów, kosmetyków i chemii domowej oraz parametry wody butelkowanej – w dowolnym kraju.',",
    "lead: 'Jedno skanowanie, cała informacja: skład, ocena 0–100, dodatki, alergeny, kosmetyki, chemia domowa, woda – i czy są składniki z owadów. W dowolnym kraju.',\n  about_merged: 'łączy Skaner toksyn 2.4 i Skaner owadów 3.4',")
rep("lead: 'Check the ingredients of food, drinks, cosmetics and household chemicals, and bottled-water values – in any country.',",
    "lead: 'One scan, all the information: ingredients, a 0–100 score, additives, allergens, cosmetics, household products, water – and whether there are insect-derived ingredients. In any country.',\n  about_merged: 'combines Toxin Scanner 2.4 and Insect Scanner 3.4',")
s=s.replace("Skaner toksyn porównuje","Skaner produktów porównuje").replace("The Toxin scanner compares","The Product Scanner compares")
open(P,'w',encoding='utf8').write(s)

P='/workspace/scanner-2w1/src/core/i18n.ts'
s=open(P,encoding='utf8').read()
rep("w skanerze owadów: owady potwierdzone","składniki z owadów potwierdzone w składzie")
rep("in the insect scanner: confirmed insects","insect-derived ingredients confirmed in the list")
open(P,'w',encoding='utf8').write(s)

P='/workspace/scanner-2w1/src/ocr.ts'
s=open(P,encoding='utf8').read()
rep("export const LANG_CHOICE_KEY = 'toksyn.ocrLang';","export const LANG_CHOICE_KEY = 'produkty.ocrLang';")
open(P,'w',encoding='utf8').write(s)

P='/workspace/scanner-2w1/tools/gen-insect-i18n.py'
s=open(P,encoding='utf8').read()
rep(""" 'ins_h': "'Składniki z owadów'",""",""" 'ins_h': "'Składniki z owadów'",\n 'src_text': "'skład ({lang})'",""")
rep(""" 'ins_h': "'Insect-derived ingredients'",""",""" 'ins_h': "'Insect-derived ingredients'",\n 'src_text': "'ingredients ({lang})'",""")
open(P,'w',encoding='utf8').write(s)
print('patched')
