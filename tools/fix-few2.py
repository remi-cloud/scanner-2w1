
P='/workspace/scanner-2w1/src/main.ts'
s=open(P,encoding='utf8').read()
old="""  if (a.verdict === 'unknown' && !v.ocr && a.quality.code === 'few' && v.texts.some((x) => x.text.trim().length >= 3)) return { ...a, verdict: 'green' };"""
new="""  // To samo, gdy jeden z tekstów w bazie to „szum” (np. tabela minerałów zamiast składu), ale baza ma rozpoznaną listę składników (znaczniki).
  const parsed = v.tagLists.some((x) => x.source !== 'additives' && (x.tags?.length ?? 0) > 0);
  if (a.verdict === 'unknown' && !v.ocr && (a.quality.code === 'few' || a.quality.code === 'noise') && (parsed || v.texts.some((x) => x.text.trim().length >= 3)) && (a.quality.code === 'few' || parsed))
    return { ...a, verdict: 'green' };"""
assert old in s
s=s.replace(old,new)
open(P,'w',encoding='utf8').write(s)
