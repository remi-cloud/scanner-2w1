
import re, json
src = open('/workspace/insect-scanner/src/i18n.ts', encoding='utf8').read()
lines = src.split('\n')
def block(start_pat, end_line_idx_from):
    pass
# dicts: pl from 'const pl: Dict = {' to first '};', en similarly
def dict_entries(name):
    i = src.index('const %s: Dict = {' % name)
    j = src.index('\n};', i)
    body = src[i:j]
    out = {}
    for m in re.finditer(r"^  ([a-zA-Z_0-9]+): ('(?:[^'\\]|\\.)*'),?$", body, re.M):
        out[m.group(1)] = m.group(2)
    return out
pl = dict_entries('pl'); en = dict_entries('en')
keys = ['r_red','r_green','r_unknown','r_red_note','r_green_note','r_green_lowocr','r_nodata','matchedWord','source','fuzzy','about_l3','about_p3','src_tags_add','src_tags_ing']
i = src.index('export const RULE_EN')
j = src.index('\n};', i) + 3
rule_en = src[i:j]
extra_pl = {
 'ins_h': "'Składniki z owadów'",
 'src_text': "'skład ({lang})'",
 'ins_found': "'Składniki z owadów: wykryto – {names}'",
 'ins_none': "'Składniki z owadów: nie znaleziono'",
 'ins_unknown': "'Składniki z owadów: nie da się ustalić'",
 'ins_unknown_why': "'Brak składu do sprawdzenia. Sfotografuj listę składników, a sprawdzimy też składniki z owadów.'",
 'ins_none_scope': "'Sprawdziliśmy skład pod kątem nazw owadów (m.in. świerszcz, mącznik, szarańcza), karminu E120 i szelaku E904 w wielu językach. „Nie znaleziono” to nie to samo co gwarancja.'",
 'ins_more': "'Szczegóły – składniki z owadów'",
}
extra_en = {
 'ins_h': "'Insect-derived ingredients'",
 'src_text': "'ingredients ({lang})'",
 'ins_found': "'Insect ingredients: found – {names}'",
 'ins_none': "'Insect ingredients: none found'",
 'ins_unknown': "'Insect ingredients: cannot tell'",
 'ins_unknown_why': "'No ingredient list to check. Photograph the ingredient list and we will check it for insect ingredients too.'",
 'ins_none_scope': "'We checked the ingredients for insect names (e.g. cricket, mealworm, locust), carmine E120 and shellac E904 in many languages. “None found” is not a guarantee.'",
 'ins_more': "'Details – insect ingredients'",
}
def emit(d, extra):
    s = ''
    for k in keys:
        s += '  %s: %s,\n' % (k, d[k])
    for k,v in extra.items():
        s += '  %s: %s,\n' % (k, v)
    return s
out = '''/** Teksty części „Składniki z owadów” (przeniesione ze Skanera owadów v3.4, commit 5f7063d). Język wspólny z resztą aplikacji. */
import type { RuleId } from './terms';
import { uiLang } from '../i18n';

type Dict = Record<string, string>;
const pl: Dict = {
''' + emit(pl, extra_pl) + '''};
const en: Dict = {
''' + emit(en, extra_en) + '''};

export function t(key: string, vars?: Record<string, string | number>): string {
  const d = uiLang() === 'en' ? en : pl;
  let s = d[key] ?? pl[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}

''' + rule_en + '\n'
open('/workspace/scanner-2w1/src/insect/i18n.ts','w',encoding='utf8').write(out)
print(len(out))
