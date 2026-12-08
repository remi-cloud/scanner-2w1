
P='/workspace/scanner-2w1/src/main.ts'
s=open(P,encoding='utf8').read()
old="""    ocrConfidence: v.ocr?.confidence,
  });
}

function insectNames"""
new="""    ocrConfidence: v.ocr?.confidence,
  });
  // krótki, ale kompletny skład z bazy (np. woda: „Eau minérale naturelle”) – sprawdzony w całości, więc „nie znaleziono”, a nie „nie da się ustalić”.
  // Próg „za mało słów” ma sens dla zdjęć (OCR), nie dla tekstu z bazy.
  if (a.verdict === 'unknown' && !v.ocr && a.quality.code === 'few' && v.texts.some((x) => x.text.trim().length >= 3)) return { ...a, verdict: 'green' };
  return a;
}

function insectNames"""
assert old in s
s=s.replace(old,new)
s=s.replace("""  if (!v.product && !v.texts.length) return null;
  return analyzeInsects({""","""  if (!v.product && !v.texts.length) return null;
  const a = analyzeInsects({""")
open(P,'w',encoding='utf8').write(s)
