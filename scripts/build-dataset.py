#!/usr/bin/env python3
"""Buduje src/dataset.json (zwarty zestaw do wykrywania) z data/substances.json i data/water-limits.json.
Niczego nie dopisuje od siebie: tylko filtruje terminy zbyt krótkie / zbyt ogólne i spłaszcza strukturę."""
import json, re, unicodedata, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
S = json.load(open(root / 'data/substances.json'))
W = json.load(open(root / 'data/water-limits.json'))
META_DATE = S['meta']['generated'][:10]  # data weryfikacji = data wygenerowania zestawu

CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af\u0e00-\u0e7f]')
ECODE = re.compile(r'^E[ -]?(\d{3,4}[a-z]?)$', re.I)
CICODE = re.compile(r'^CI[ .]?(\d{5})$', re.I)

def fold(s):
    s = unicodedata.normalize('NFKC', s).lower()
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    s = s.replace('ł', 'l').replace('ø', 'o').replace('ß', 'ss').replace('æ', 'ae').replace('œ', 'oe').replace('đ', 'd')
    return re.sub(r'[^\w]+', ' ', s).strip()

def short_ref(ref):
    r = ref
    r = re.sub(r'consolidated \d{4}-\d{2}-\d{2}, ', '', r)
    r = re.sub(r'IARC Monographs list of classifications \(data updated [\d-]+\): ', 'IARC: ', r)
    r = re.sub(r'Regulation \(EC\) No (\d+/\d+)', r'Reg. (EC) \1', r)
    r = re.sub(r'Commission Regulation \(EU\) (\d+/\d+) of [^(]*', r'Reg. (EU) \1 ', r).strip()
    return r[:150]

IARC_T = {'iarc_group_1', 'iarc_group_2A', 'iarc_group_2B'}
RED_T = {'eu_cosmetics_prohibited', 'eu_food_not_authorised', 'eu_act_prohibited', 'iarc_group_1'}
AMB_T = {'eu_cosmetics_restricted', 'eu_food_warning', 'eu_food_restricted', 'eu_act_restricted', 'iarc_group_2A', 'iarc_group_2B'}

def ctx(tier, eu, basis, reason):
    b = [b for b in basis if b['type'] in RED_T | AMB_T]  # bazy, które napędzają poziom
    giving = [x for x in b if (x['type'] in RED_T if tier == 'red' else x['type'] in AMB_T)]
    iarc_only = bool(giving) and all(x['type'] in IARC_T for x in giving)
    seen, bs = set(), []
    for x in basis:
        if x['type'] in ('supporting_cosmetics_prohibition_not_used_for_tier',):
            pass
        key = (x['ref'], x['url'])
        if key in seen:
            continue
        seen.add(key)
        bs.append({'t': x['type'], 'ref': short_ref(x['ref']), 'url': x['url']})
    return {'tier': tier, 'eu': eu, 'basis': bs, 'reason': reason, 'iarcOnly': iarc_only}

DENY = {x for line in '''sadra|formox|formin|formolas|formoli|arbutina|tarcoal|sanitr|sanytr|salito|salitra|salnitr|salnytr|roundup|raundap|round up|irgasan|theracne|neolone|merfamin|trielina|trimar|triclene|trilene|driverit|narkotil|nevolin|eldoquin|freon 30|hfc 30|fc 143|paraform|fosteny|dardany|sicanotu|benzoat|benzoato|bensoat|bensoater|bensonaat|bentsoaatti|бензоат|sorbato|sorbatos|sorbati|ортофосфат|ортофосфаты|dihydrogenophosphate|hydrogenophosphate|phosphate d'hydrogene|fosfato monoamonico|divetyfosfaatti|vetyfosfaatti|triwaterstoffosfaat|antimol|naval jelly|fosforico'''.split('\n') for x in line.split('|')}
entries, dropped, drop_log = [], 0, []
for e in S['substances']:
    if e['category'] == 'water':
        continue
    contexts = {e['category']: ctx(e['tier'], e['eu_status'], e['tier_basis'], e['reason'])}
    for o in e['other_contexts']:
        contexts[o['category']] = ctx(o['tier'], o['eu_status'], o['tier_basis'], o['reason'])
    # kontrola: poziom z danych == poziom wyliczony z typów podstaw
    for cat, c in contexts.items():
        types = {b['t'] for b in c['basis']}
        want = 'red' if types & RED_T else ('amber' if types & AMB_T else None)
        assert want == c['tier'], (e['id'], cat, want, c['tier'])
    ecodes, ci, words = set(), set(), []
    def add(term, w, abbr=False, curated=False):
        t = term.strip()
        if not t:
            return
        m = ECODE.match(t)
        if m:
            # kody E tylko z pól ręcznie zweryfikowanych (e_number, terms_strong); kody z Wikidata pomijamy
            if curated:
                ecodes.add(m.group(1).lower())
            else:
                drop_log.append((e['id'], t, 'kod E z Wikidata (niezweryfikowany)'))
            return
        m = CICODE.match(t)
        if m:
            ci.add(m.group(1)); return
        words.append({'t': t, 'w': w, 'a': abbr})
    if e['identifiers'].get('e_number'):
        add(e['identifiers']['e_number'], 's', curated=True)
    for t in e['terms_strong']:
        add(t, 's', curated=True)
    for t in e['abbreviations_ambiguous']:
        if t == 'Talc':  # zwykła nazwa INCI, nie skrót
            words.append({'t': t, 'w': 's', 'a': False})
        else:
            words.append({'t': t, 'w': 's', 'a': True})
    for lang, v in e['synonyms'].items():
        for t in v:
            add(t, 'y')
    for lang, v in e['synonym_aliases'].items():
        for t in v:
            add(t, 'a')
    # warianty bez oznaczenia stopnia utlenienia, np. „titanium(IV) oxide” → „titanium oxide”, „酸化チタン(IV)” → „酸化チタン”
    for w in list(words):
        if not w['a'] and re.search(r'\s*\((?:[IVX]+|[1-9]\+?)\)', w['t']):
            v = re.sub(r'\s*\((?:[IVX]+|[1-9]\+?)\)', '', w['t']).strip()
            if len(v) >= 4:
                words.append({'t': v, 'w': w['w'], 'a': False})
    # filtr: krótkie i śmieciowe terminy (poza abbr i kodami)
    best = {}
    for w in words:
        f = fold(w['t'])
        if not f:
            continue
        if not w['a']:
            if CJK.search(f):
                if len(f.replace(' ', '')) < 2:
                    drop_log.append((e['id'], w['t'], 'CJK<2')); continue
            elif (len(f) < 5 and w['w'] != 's') or (w['w'] == 'a' and len(f) < 7):
                drop_log.append((e['id'], w['t'], 'krótki')); continue
            if w['w'] != 's' and f in DENY:
                drop_log.append((e['id'], w['t'], 'nazwa handlowa / niepewne znaczenie (Wikidata)')); continue
            if re.fullmatch(r'[\d ]+', f):
                continue
        key = (f, w['a'])
        rank = {'s': 0, 'y': 1, 'a': 2}[w['w']]
        if key not in best or rank < best[key][0]:
            best[key] = (rank, w)
    terms = [{'t': w['t'], 'w': w['w'], 'a': w['a']} for (_, w) in sorted(best.values(), key=lambda x: (x[0], x[1]['t']))]
    entries.append({
        'id': e['id'], 'cat': e['category'], 'name': e['name'],
        'cas': e['identifiers'].get('cas', []), 'e': sorted(ecodes), 'ci': sorted(ci),
        'ctx': contexts, 'terms': terms, 'flags': e['flags'],
    })

# kontrola flagi z badań: red_from_iarc_hazard_classification_only
flagged = {e['id'] for e in S['substances'] if 'red_from_iarc_hazard_classification_only' in e['flags']}
computed = {en['id'] for en in entries if en['ctx'][en['cat']]['iarcOnly'] and en['ctx'][en['cat']]['tier'] == 'red'}
print('IARC-only red flagged in research:', sorted(flagged))
print('IARC-only red computed          :', sorted(computed))
print('IARC-only amber computed        :', sorted(en['id'] for en in entries if en['ctx'][en['cat']]['iarcOnly'] and en['ctx'][en['cat']]['tier'] == 'amber'))

# woda
water_entries = {}
for e in S['substances']:
    if e['category'] != 'water':
        continue
    k = e['water_limit_key']
    names = [e['name']['en'], e['name']['pl']]
    for v in list(e['synonyms'].values()) + list(e['synonym_aliases'].values()):
        names += v
    names += e.get('terms_strong', [])
    syms = e.get('symbols_only_in_water_tables', [])
    seen, out = set(), []
    for n in names:
        f = fold(n)
        if not f or f in seen or re.search(r'element|elemento|grunnstoff|العنصر|元素', n, re.I):
            continue
        if not CJK.search(f) and len(f) < 3:
            continue
        seen.add(f); out.append(n)
    water_entries[k] = {'id': e['id'], 'name': e['name'], 'names': out, 'symbols': syms,
                        'cas': e['identifiers'].get('cas', []),
                        'reference': [{'ref': short_ref(r['ref']), 'url': r['url']} for r in e.get('reference_classifications', [])]}

def lim(d):
    o = {'name': d['annex_name'], 'unit': d['unit'].replace('μ', 'µ'), 'part': d.get('annex_part'), 'src': d['source'].split(' (')[0],
         'srcNote': d['source'][len(d['source'].split(' (')[0]):].strip(' ()')}
    if 'value' in d and d['value'] not in (None, ''):
        o['value'] = float(d['value'])
    if d.get('note'):
        o['note'] = d['note']
    if d.get('value_from_2036_01_12'):
        o['value2036'] = float(d['value_from_2036_01_12'])
    return o

water = {
    'dw': {k: lim(v) for k, v in W['drinking_water_2020_2184'].items()},
    'nmw': {k: lim(v) for k, v in W['natural_mineral_water_2003_40'].items()},
    'ozone': {k: {'name': v['annex_name'], 'unit': v['unit'].replace('μ', 'µ'), 'value': float(v['value']), 'src': v['source'].split(' (')[0]} for k, v in W['ozone_treatment_residues_2003_40_annex_III'].items()},
    'labelling': W['labelling_rules'],
    'entries': water_entries,
    'sources': W['_meta']['sources'],
}
DR = json.load(open(root / 'data/drinks.json'))['caffeine']
drinks = {'caffeine': {'terms': DR['terms'], 'thresholdMgL': DR['threshold_mg_per_l'], 'rule': DR['rule'], 'url': DR['source_url']}}
out = {'verified': META_DATE, 'sources': S['meta']['sources'], 'entries': entries, 'water': water, 'drinks': drinks}
json.dump(out, open(root / 'src/dataset.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('entries', len(entries), 'terms', sum(len(e['terms']) for e in entries), 'dropped terms', len(drop_log))
json.dump(drop_log, open(root / 'data/dropped-terms.json', 'w'), ensure_ascii=False, indent=0)
