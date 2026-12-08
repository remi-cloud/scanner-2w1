
P='/workspace/scanner-2w1/src/insect/detector.ts'
s=open(P,encoding='utf8').read()
old="""      if (target.word === 'cochineal' && /^\\s+red\\s+a(?![a-z0-9])/.test(norm.slice(t.end))) continue;"""
assert old in s
new=old+"""
      // „czerwień koszenilowa A” (PL nazwa E124, barwnik syntetyczny) – też nie E120 (poprawka w Skanerze produktów 1.0)
      if (target.rule === 'e120' && (/^\\s+a(?![a-z0-9])/.test(norm.slice(t.end)) || /^[^a-z0-9]{0,3}e\\s?124(?![0-9])/.test(norm.slice(t.end)))) continue;"""
s=s.replace(old,new)
open(P,'w',encoding='utf8').write(s)
