import { describe, expect, it } from 'vitest';
import { analyze, detectInTags, detectInText, type RuleId } from './detector';

const rules = (text: string): RuleId[] => detectInText({ text, source: 't' }).map((h) => h.rule);

describe('słownik wielojęzyczny – trafienia (pismo łacińskie)', () => {
  const cases: [string, string, RuleId][] = [
    ['de', 'Weizenmehl, Heimchen (Acheta domesticus) 10 %', 'acheta'],
    ['de', 'Mehlwürmer-Pulver, Zucker', 'tenebrio'],
    ['de', 'Wanderheuschrecke, Salz', 'locusta'],
    ['de', 'Überzugsmittel: Schellack', 'e904'],
    ['de', 'Farbstoff: Karminsäure', 'e120'],
    ['de', 'Insektenprotein', 'generic'],
    ['fr', 'farine, poudre de grillon 5 %', 'acheta'],
    ['fr', 'vers de farine séchés', 'tenebrio'],
    ['fr', 'criquet migrateur', 'locusta'],
    ['fr', 'colorant : carmin', 'e120'],
    ['fr', 'agent d’enrobage : gomme laque', 'e904'],
    ['es', 'harina de grillo doméstico', 'acheta'],
    ['es', 'colorante: cochinilla', 'e120'],
    ['es', 'chapulines tostados', 'locusta'],
    ['es', 'glaseante: goma laca', 'e904'],
    ['pt', 'farinha de grilo', 'acheta'],
    ['pt', 'corante: carmim', 'e120'],
    ['pt', 'gafanhoto', 'locusta'],
    ['it', 'farina di grillo', 'acheta'],
    ['it', 'colorante: cocciniglia', 'e120'],
    ['it', 'verme della farina', 'tenebrio'],
    ['it', 'gommalacca', 'e904'],
    ['nl', 'krekelmeel', 'acheta'],
    ['nl', 'meelwormen', 'tenebrio'],
    ['nl', 'sprinkhanen', 'locusta'],
    ['nl', 'kleurstof: karmijn', 'e120'],
    ['sv', 'syrsmjöl: hussyrsa', 'acheta'],
    ['sv', 'mjölmaskar', 'tenebrio'],
    ['sv', 'färgämne: karmin', 'e120'],
    ['sv', 'ytbehandlingsmedel: shellack', 'e904'],
    ['no', 'Mel, siriss (Acheta domesticus)', 'acheta'],
    ['no', 'fargestoff: karmin (E 120)', 'e120'],
    ['no', 'skjellakk', 'e904'],
    ['no', 'melorm', 'tenebrio'],
    ['da', 'fårekylling', 'acheta'],
    ['da', 'farvestof: karmin', 'e120'],
    ['da', 'græshopper', 'locusta'],
    ['fi', 'sirkkajauho', 'acheta'],
    ['fi', 'väriaine: karmiini', 'e120'],
    ['fi', 'sellakka', 'e904'],
    ['fi', 'jauhomadot', 'tenebrio'],
    ['cs', 'cvrčci mouka', 'acheta'],
    ['cs', 'barvivo: karmín', 'e120'],
    ['cs', 'šelak', 'e904'],
    ['sk', 'saranča sťahovavá', 'locusta'],
    ['hu', 'tücsök liszt', 'acheta'],
    ['hu', 'sellak', 'e904'],
    ['ro', 'făină de greier', 'acheta'],
    ['ro', 'colorant: carmin', 'e120'],
    ['hr', 'cvrčak', 'acheta'],
    ['tr', 'renklendirici: karmin', 'e120'],
    ['tr', 'çekirge', 'locusta'],
    ['tr', 'böcek proteini', 'generic'],
    ['vi', 'bột dế mèn', 'acheta'],
    ['vi', 'châu chấu', 'locusta'],
    ['id', 'tepung jangkrik', 'acheta'],
    ['id', 'serangga', 'generic'],
    ['pl', 'barwnik: koszenila', 'e120'],
  ];
  it.each(cases)('[%s] %s', (_l, text, rule) => expect(rules(text)).toContain(rule));
});

describe('słownik wielojęzyczny – pismo nielatińskie', () => {
  const cases: [string, string, RuleId][] = [
    ['ru', 'мука пшеничная, порошок сверчка', 'acheta'],
    ['ru', 'мучной червь', 'tenebrio'],
    ['ru', 'краситель: кармин', 'e120'],
    ['ru', 'шеллак', 'e904'],
    ['ru', 'личинки насекомых', 'generic'],
    ['uk', 'борошно цвіркуна', 'acheta'],
    ['uk', 'барвник: кошеніль', 'e120'],
    ['uk', 'комахи', 'generic'],
    ['el', 'χρωστική: κοχενίλη', 'e120'],
    ['el', 'ακρίδες', 'locusta'],
    ['ar', 'مسحوق صرار الليل', 'acheta'],
    ['ar', 'ملون: كارمين', 'e120'],
    ['ar', 'دقيق الجراد', 'locusta'],
    ['ar', 'بروتين الحشرات', 'generic'],
    ['he', 'אבקת צרצרים', 'acheta'],
    ['he', 'צבע מאכל: קרמין', 'e120'],
    ['he', 'חרקים', 'generic'],
    ['zh', '配料：小麦粉、蟋蟀粉', 'acheta'],
    ['zh', '着色剂：胭脂虫红', 'e120'],
    ['zh', '被膜剂：紫胶', 'e904'],
    ['zh', '黄粉虫幼虫', 'tenebrio'],
    ['ja', '原材料名：小麦粉、コオロギパウダー', 'acheta'],
    ['ja', '着色料（コチニール色素）', 'e120'],
    ['ja', 'シェラック', 'e904'],
    ['ja', 'ミールワーム', 'tenebrio'],
    ['ja', 'イナゴの佃煮', 'locusta'],
    ['ko', '원재료명: 귀뚜라미 분말', 'acheta'],
    ['ko', '색소: 코치닐', 'e120'],
    ['ko', '갈색거저리 유충', 'tenebrio'],
    ['th', 'ส่วนประกอบ: ผงจิ้งหรีด', 'acheta'],
    ['th', 'สีผสมอาหาร: โคชินีล', 'e120'],
    ['th', 'แมลง', 'generic'],
    ['hi', 'सामग्री: झींगुर पाउडर', 'acheta'],
    ['hi', 'रंग: कोचीनियल', 'e120'],
    ['hi', 'कीट प्रोटीन', 'generic'],
    ['ka', 'მწერის ფქვილი', 'generic'],
  ];
  it.each(cases)('[%s] %s', (_l, text, rule) => expect(rules(text)).toContain(rule));
});

describe('kody E / INS / CI niezależne od języka i pisma', () => {
  it.each([
    'E120', 'E 120', 'E-120', 'e120', '(E120)', 'INS 120', 'INS120', 'ins-120',
    'Ｅ１２０', 'Е120', 'Ε120', 'ИНС 120', 'E120着色料', '着色料E120', 'colour (120)', 'Colour 120',
    'E l20', 'E12O', 'E120i', 'CI 75470', 'C.I. 75470', 'Colour Index 75470', '75470', 'Natural Red 4',
  ])('E120: %s', (t) => expect(rules(t)).toContain('e120'));

  it.each(['E904', 'E 904', 'INS 904', 'Е904', 'E-904', 'glazing agent (904)', '光沢剤(E904)'])('E904: %s', (t) =>
    expect(rules(t)).toContain('e904'),
  );

  it.each(['E1200', 'E 1201', 'E12', 'E1204', 'E9040', 'vitamin E 120 mg'.replace('E 120', 'E 12'), '175470', '754700'])(
    'NEGATYWNE: %s',
    (t) => expect(rules(t)).toEqual([]),
  );
});

describe('NEGATYWNE – podobne słowa, które nie są owadami', () => {
  it.each([
    'E124', 'E 124 ponceau 4R', 'cochineal red A', 'Cochineal Red A (E124)', 'Cochenillerot A', 'cochenillerød A',
    'cochenillerood A', 'cochenillröd A', 'rouge cochenille A', 'rojo cochinilla A', 'rosso cocciniglia A',
    'locust bean gum', 'Johannisbrotkernmehl', 'farine de graines de caroube', 'szarańczyn', 'Johannesbrødkjernemel',
    'Gegrillte Hühnerbrust', 'poulet grillé', 'grilled chicken', 'grill seasoning', 'pollo alla griglia',
    'insecticide', 'karmel', 'karamell', 'caramel color E150d', 'bean sprouts 蚕豆', '蚕豆酱', 'लाख रुपये',
    'Gallus gallus domesticus', 'ground cricket pitch'.replace('cricket', 'cricks'),
  ])('%s', (t) => expect(rules(t)).toEqual([]));
});

describe('tagi OFF w wielu językach', () => {
  it('prefiks języka jest ignorowany', () => {
    expect(detectInTags(['pl:e120', 'fr:e904', 'nb:e120i', 'en:ins120'], 'x').map((h) => h.rule)).toEqual([
      'e120', 'e904', 'e120', 'e120',
    ]);
  });
  it('taksonomia składników OFF', () => {
    expect(detectInTags(['en:cricket-flour'], 'x').map((h) => h.rule)).toContain('acheta');
    expect(detectInTags(['en:mealworm'], 'x').map((h) => h.rule)).toContain('tenebrio');
    expect(detectInTags(['en:insect-protein'], 'x').length).toBeGreaterThan(0);
    expect(detectInTags(['en:locust-bean-gum', 'en:carob'], 'x')).toEqual([]);
    expect(detectInTags(['en:cochineal-red-a', 'en:e124'], 'x')).toEqual([]);
    expect(detectInTags(['en:acheta-domesticus'], 'x').map((h) => h.rule)).toContain('acheta');
  });
});

describe('analyze – realistyczne listy składników', () => {
  const FREIA =
    'Sukker, _tørrmelk_, rosiner (15 %), kakaosmør, kakaomasse, _hasselnøtter_ (7%), emulgator (_soyalecitiner_), aroma. Kan inneholde andre _nøtter_ og _hvete_. Minst 30 % kakao.';
  it('Freia Melkesjokolade Fruktnøtt → zielony', () => {
    const a = analyze({ texts: [{ text: FREIA, source: 'nb' }] });
    expect(a.verdict).toBe('green');
  });
  it('lista wielojęzyczna (nordycka) z owadem → czerwony', () => {
    const t =
      'NO: Hvetemel, siriss (Acheta domesticus) 10 %, salt. SE: Vetemjöl, syrsa 10 %, salt. DK: Hvedemel, fårekylling 10 %. FI: Vehnäjauho, sirkka 10 %.';
    const a = analyze({ texts: [{ text: t, source: 'x' }] });
    expect(a.verdict).toBe('red');
    expect(a.hits.some((h) => h.rule === 'acheta')).toBe(true);
  });
  it('japońska etykieta z kochenilą → czerwony; chińska bez owadów → zielony', () => {
    expect(analyze({ texts: [{ text: '原材料名：砂糖、小麦粉、着色料（コチニール）', source: 'x' }] }).verdict).toBe('red');
    expect(analyze({ texts: [{ text: '配料：水、白砂糖、小麦粉、食用盐、蚕豆', source: 'x' }] }).verdict).toBe('green');
  });
  it('rosyjski skład bez owadów → zielony', () => {
    expect(analyze({ texts: [{ text: 'Состав: сахар, молоко сухое, какао-масло, лецитин соевый, ароматизатор.', source: 'x' }] }).verdict).toBe('green');
  });
  it('trafienie wskazuje oryginalny fragment w piśmie nielatińskim', () => {
    const h = detectInText({ text: '原材料名：小麦粉、コオロギパウダー', source: 'x' });
    expect(h[0].matched).toBe('コオロギ');
    expect(h[0].before).toContain('小麦粉');
  });
});
