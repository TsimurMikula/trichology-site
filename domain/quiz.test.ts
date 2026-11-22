import { describe, expect, it } from 'vitest';
import {
  answerQuestion,
  answerSummary,
  encodeAnswers,
  entryAnswers,
  previousStep,
  quizForCatalog,
  recommend,
  startQuiz,
  type Answers,
  type QuizProduct,
  type QuizStep,
} from './quiz';
import type { Quiz } from './schema';

const SHOWN = ['vypadenie', 'rost', 'neznayu'];

const quiz: Quiz = {
  seo: { title: 'Подбор', description: 'Подбор средства.' },
  questions: [
    {
      id: 'cel',
      text: 'Чего хотите добиться?',
      why: 'Разные средства.',
      options: [
        { id: 'vypadenie', label: 'Остановить выпадение', summary: 'волосы выпадают' },
        { id: 'rost', label: 'Отрастить', summary: 'хотите отрастить волосы' },
        { id: 'boroda', label: 'Бороду', summary: 'хотите бороду', feature: 'boroda' },
        { id: 'neznayu', label: 'Не знаю', summary: 'цель не определили' },
      ],
    },
    {
      id: 'pol',
      text: 'Для кого?',
      why: 'Безопасность.',
      showIf: { cel: SHOWN },
      options: [
        { id: 'zhen', label: 'Для женщины', summary: 'для женщины' },
        { id: 'muzh', label: 'Для мужчины', summary: 'для мужчины' },
      ],
    },
    {
      id: 'beremennost',
      text: 'Беременность?',
      why: 'Безопасность.',
      showIf: { pol: ['zhen'] },
      options: [
        { id: 'da', label: 'Да', summary: 'беременность' },
        { id: 'net', label: 'Нет', summary: 'без беременности' },
      ],
    },
    {
      id: 'gde',
      text: 'Где?',
      why: 'Разные средства.',
      showIf: { cel: SHOWN },
      options: [
        { id: 'vsya', label: 'Везде', summary: 'по всей голове' },
        { id: 'makushka', label: 'Макушка', summary: 'на макушке' },
        { id: 'pleshi', label: 'Проплешины', summary: 'есть проплешины' },
      ],
    },
    {
      id: 'kozha',
      text: 'Кожа?',
      why: 'Шампунь.',
      showIf: { cel: SHOWN },
      options: [
        { id: 'normalnaya', label: 'Обычная', summary: 'кожа обычная' },
        { id: 'zhirnaya', label: 'Жирная', summary: 'кожа жирная' },
      ],
    },
  ],
  rules: [
    {
      id: 'beremennost',
      when: { beremennost: ['da'] },
      result: {
        kind: 'advice',
        title: 'Подберём вместе',
        text: 'Часть средств нельзя.',
        productIds: ['lotion', 'serum'],
      },
    },
    {
      id: 'pleshi',
      when: { gde: ['pleshi'] },
      result: { kind: 'advice', title: 'К трихологу', text: 'Покажитесь трихологу.' },
    },
    {
      id: 'boroda',
      when: { cel: ['boroda'] },
      result: {
        kind: 'product',
        productIds: ['minox'],
        pack: 3,
        note: 'Не по инструкции.',
        reasons: ['Для бороды'],
      },
    },
    {
      id: 'rost-zhen',
      when: { cel: ['rost'], pol: ['zhen'] },
      result: {
        kind: 'advice',
        title: 'Подберём вместе',
        text: 'Для женщин — отдельно.',
        productIds: ['minox', 'lotion', 'serum'],
      },
    },
    {
      id: 'rost-muzh',
      when: { cel: ['rost', 'neznayu'], pol: ['muzh'], gde: ['makushka'] },
      result: {
        kind: 'product',
        productIds: ['minox', 'minox2'],
        pack: 3,
        reasons: ['Для макушки'],
      },
    },
    {
      id: 'default',
      when: {},
      result: { kind: 'product', productIds: ['lotion', 'serum'], reasons: ['При выпадении'] },
    },
  ],
  boosts: [],
  productReasons: {},
  addons: [{ when: { kozha: ['zhirnaya'] }, productId: 'shampoo', checked: true }],
  pregnancyIf: { beremennost: ['da'] },
  adviceNote: 'Решение — ваше.',
  disclaimer: 'Это не диагноз.',
  fallback: { title: 'Напишите нам', text: 'Подберём вручную.' },
};

const product = (id: string, extra: Partial<QuizProduct> = {}): QuizProduct => ({
  id,
  type: 'lotion',
  price: 100,
  priority: 1,
  visible: true,
  inStock: true,
  excludeIf: {},
  packs: [{ units: 1 }, { units: 3, default: true }],
  ...extra,
});
const minoxExclude = { pol: ['zhen'], beremennost: ['da'] };
const products = (...changes: [string, Partial<QuizProduct>][]): QuizProduct[] =>
  [
    product('lotion'),
    product('serum', { packs: [{ units: 1, default: true }] }),
    product('minox', { excludeIf: minoxExclude }),
    product('minox2', { excludeIf: minoxExclude }),
    product('shampoo', { type: 'shampoo', packs: [{ units: 1, default: true }] }),
  ].map((p) => ({ ...p, ...Object.fromEntries(changes)[p.id] }));

const on = { boroda: true };
const man = { cel: 'rost', pol: 'muzh', gde: 'makushka', kozha: 'normalnaya' };

describe('recommend', () => {
  it('первое совпавшее правило побеждает: товар, фасовка из правила, «почему»', () => {
    expect(recommend(quiz, man, products(), on)).toEqual({
      kind: 'product',
      rule: 'rost-muzh',
      productId: 'minox',
      pack: 3,
      reasons: ['Для макушки'],
      note: null,
      addons: [],
      alternates: ['minox2'],
      more: [],
    });
  });

  it('без фасовки в правиле — фасовка товара по умолчанию', () => {
    const rec = recommend(quiz, { ...man, gde: 'vsya' }, products(), on);
    expect(rec).toMatchObject({ kind: 'product', productId: 'lotion', pack: 3 });
  });

  it('товар скрыт или нет в наличии → запасной товар того же правила', () => {
    expect(recommend(quiz, man, products(['minox', { visible: false }]), on)).toMatchObject({
      productId: 'minox2',
    });
    expect(recommend(quiz, man, products(['minox', { inStock: false }]), on)).toMatchObject({
      productId: 'minox2',
    });
  });

  it('все товары правила недоступны → следующее правило', () => {
    const rec = recommend(
      quiz,
      man,
      products(['minox', { visible: false }], ['minox2', { inStock: false }]),
      on,
    );
    expect(rec).toMatchObject({ kind: 'product', productId: 'lotion' });
  });

  it('товар запрещён ответами (excludeIf) → не предлагается, даже если правило совпало', () => {
    const wrongRule: Quiz = {
      ...quiz,
      rules: [
        {
          id: 'oshibka',
          when: { pol: ['zhen'] },
          result: { kind: 'product', productIds: ['minox'], reasons: ['Ошибка в правиле'] },
        },
        ...quiz.rules,
      ],
    };
    const woman = { cel: 'vypadenie', pol: 'zhen', beremennost: 'net', gde: 'vsya' };
    expect(recommend(wrongRule, { ...woman, kozha: 'normalnaya' }, products(), on)).toMatchObject({
      productId: 'lotion',
    });
  });

  it('совет — итог без товара', () => {
    const rec = recommend(
      quiz,
      { cel: 'rost', pol: 'zhen', beremennost: 'net', gde: 'vsya' },
      products(),
      on,
    );
    expect(rec).toEqual({
      kind: 'advice',
      rule: 'rost-zhen',
      title: 'Подберём вместе',
      text: 'Для женщин — отдельно.',
      productIds: ['lotion', 'serum'],
    });
  });

  it('пометка (note) переходит в рекомендацию', () => {
    const rec = recommend(quiz, { cel: 'boroda' }, products(), on);
    expect(rec).toMatchObject({ productId: 'minox', pack: 3, note: 'Не по инструкции.' });
  });

  it('добавка — только если совпала и сама доступна', () => {
    const oily = { ...man, gde: 'vsya', kozha: 'zhirnaya' };
    expect(recommend(quiz, oily, products(), on)).toMatchObject({
      addons: [{ productId: 'shampoo', checked: true }],
    });
    expect(recommend(quiz, oily, products(['shampoo', { visible: false }]), on)).toMatchObject({
      addons: [],
    });
  });

  it('ответы на вопросы, которые не задаются, не учитываются', () => {
    // «борода» не спрашивает пол: лишний ответ «для женщины» не должен ничего менять
    const rec = recommend(quiz, { cel: 'boroda', pol: 'zhen' }, products(), on);
    expect(rec).toMatchObject({ productId: 'minox' });
  });

  it('ни одно правило не дало товар → запасной совет', () => {
    const none = products(
      ['lotion', { visible: false }],
      ['serum', { inStock: false }],
      ['minox', { visible: false }],
      ['minox2', { visible: false }],
    );
    expect(recommend(quiz, { ...man, gde: 'vsya' }, none, on)).toEqual({
      kind: 'advice',
      rule: null,
      title: 'Напишите нам',
      text: 'Подберём вручную.',
      productIds: [],
    });
  });
});

describe('совет с товарами (N51): честный текст + что можно сейчас', () => {
  const woman = { cel: 'rost', pol: 'zhen', beremennost: 'net', gde: 'vsya' };
  const pregnant = { cel: 'vypadenie', pol: 'zhen', beremennost: 'da' };

  it('товары совета — только доступные: скрытые, нет в наличии и запрещённые ответами убраны', () => {
    // minox запрещён женщине (excludeIf), serum нет в наличии
    const rec = recommend(quiz, woman, products(['serum', { inStock: false }]), on);
    expect(rec).toMatchObject({ kind: 'advice', rule: 'rost-zhen', productIds: ['lotion'] });
  });

  it('совет без списка товаров — без товаров', () => {
    const rec = recommend(quiz, { ...woman, cel: 'vypadenie', gde: 'pleshi' }, products(), on);
    expect(rec).toMatchObject({ kind: 'advice', rule: 'pleshi', productIds: [] });
  });

  it('при беременности — только товары с пометкой «можно при беременности»', () => {
    expect(recommend(quiz, pregnant, products(), on)).toMatchObject({
      kind: 'advice',
      productIds: [],
    });
    expect(
      recommend(quiz, pregnant, products(['serum', { pregnancySafe: true }]), on),
    ).toMatchObject({ kind: 'advice', productIds: ['serum'] });
  });

  it('при беременности товар без пометки не предлагается, даже если правило с товаром совпало', () => {
    const wrongRule: Quiz = {
      ...quiz,
      rules: [
        {
          id: 'oshibka',
          when: { pol: ['zhen'] },
          result: { kind: 'product', productIds: ['lotion'], reasons: ['Ошибка в правиле'] },
        },
        ...quiz.rules,
      ],
    };
    expect(recommend(wrongRule, pregnant, products(), on)).toMatchObject({
      kind: 'advice',
      rule: 'beremennost',
    });
    expect(
      recommend(wrongRule, pregnant, products(['lotion', { pregnancySafe: true }]), on),
    ).toMatchObject({ kind: 'product', productId: 'lotion' });
  });

  it('добавка при беременности — тоже только с пометкой', () => {
    const safeOnlyLotion = products(['lotion', { pregnancySafe: true }]);
    const wrongRule: Quiz = {
      ...quiz,
      rules: [
        {
          id: 'oshibka',
          when: { pol: ['zhen'] },
          result: { kind: 'product', productIds: ['lotion'], reasons: ['Ошибка в правиле'] },
        },
        ...quiz.rules,
      ],
    };
    const rec = recommend(wrongRule, { ...pregnant, kozha: 'zhirnaya' }, safeOnlyLotion, on);
    expect(rec).toMatchObject({ kind: 'product', addons: [] });
  });
});

describe('recommend: «Применяют вместе» (N58)', () => {
  const oily = { ...man, gde: 'vsya', kozha: 'zhirnaya' };
  const normal = { ...man, gde: 'vsya' };
  const withTogether = (...extra: [string, Partial<QuizProduct>][]) =>
    products(['lotion', { together: ['serum', 'shampoo', 'lotion'] }], ...extra);

  it('товары together у предложенного — галочкой, по умолчанию сняты; сам товар не повторяется', () => {
    expect(recommend(quiz, normal, withTogether(), on)).toMatchObject({
      productId: 'lotion',
      addons: [
        { productId: 'serum', checked: false },
        { productId: 'shampoo', checked: false },
      ],
    });
  });

  it('добавка по ответам идёт первой и остаётся отмеченной — без дубля из together', () => {
    expect(recommend(quiz, oily, withTogether(), on)).toMatchObject({
      addons: [
        { productId: 'shampoo', checked: true },
        { productId: 'serum', checked: false },
      ],
    });
  });

  it('скрытый, закончившийся или запрещённый ответами товар together не предлагаем', () => {
    const rec = recommend(
      quiz,
      normal,
      withTogether(['serum', { inStock: false }], ['shampoo', { visible: false }]),
      on,
    );
    expect(rec).toMatchObject({ addons: [] });
  });

  it('при беременности together — только с пометкой', () => {
    const pregnantRule: Quiz = {
      ...quiz,
      rules: [
        {
          id: 'zhen',
          when: { pol: ['zhen'] },
          result: { kind: 'product', productIds: ['lotion'], reasons: ['Уход'] },
        },
        ...quiz.rules,
      ],
    };
    const pregnant = { cel: 'vypadenie', pol: 'zhen', beremennost: 'da', gde: 'vsya' };
    const rec = recommend(
      pregnantRule,
      pregnant,
      withTogether(
        ['lotion', { together: ['serum', 'shampoo'], pregnancySafe: true }],
        ['shampoo', { pregnancySafe: true }],
      ),
      on,
    );
    expect(rec).toMatchObject({ productId: 'lotion', addons: [{ productId: 'shampoo' }] });
  });
});

describe('отбор подходящих и порядок: главный + 2 запасных + «ещё N» (N114, N115)', () => {
  /** Одно правило со списком подходящих и баллы за ответы — как в quiz.json К4. */
  const ranked: Quiz = {
    ...quiz,
    rules: [
      {
        id: 'vse',
        when: {},
        result: {
          kind: 'product',
          productIds: ['a', 'b', 'c', 'd', 'e'],
          reasons: ['Про ответы'],
        },
      },
    ],
    boosts: [
      { when: { gde: ['makushka'] }, productIds: ['c', 'z'] },
      { when: { kozha: ['zhirnaya'] }, productIds: ['c', 'd'] },
    ],
    productReasons: { a: ['Факт А 1', 'Факт А 2'], c: ['Факт В'] },
    addons: [],
  };
  /** Товары: [id, цена, приоритет]. */
  const catalog = (...rows: [string, number, 1 | 2 | 3, Partial<QuizProduct>?][]): QuizProduct[] =>
    rows.map(([id, price, priority, extra]) => product(id, { price, priority, ...extra }));
  const five = catalog(['a', 300, 1], ['b', 400, 1], ['c', 350, 2], ['d', 200, 3], ['e', 250, 1]);
  const plain = { cel: 'vypadenie', pol: 'muzh', gde: 'vsya', kozha: 'normalnaya' };
  const pick = (answers: Answers, items: QuizProduct[], focus: string[] = []) => {
    const rec = recommend(ranked, answers, items, on, new Set(focus));
    return rec.kind === 'product'
      ? { main: rec.productId, alternates: rec.alternates, more: rec.more }
      : rec;
  };

  it('в итог попадают только товары правила, которые можно предложить; балл по ответам не добавляет чужих', () => {
    const rec = pick(
      { ...plain, gde: 'makushka' },
      [...five, product('z')].map((p) => (p.id === 'e' ? { ...p, inStock: false } : p)),
    );
    expect(rec).toEqual({ main: 'c', alternates: ['a', 'b'], more: ['d'] });
  });

  it('главный — больше совпадений с ответами', () => {
    expect(pick({ ...plain, gde: 'makushka', kozha: 'zhirnaya' }, five)).toMatchObject({
      main: 'c',
    });
    expect(pick({ ...plain, kozha: 'zhirnaya' }, five)).toMatchObject({ main: 'c' });
  });

  it('при равных баллах — фокус, затем приоритет, затем порядок в правиле', () => {
    expect(pick(plain, five)).toMatchObject({ main: 'a' }); // все по 1 баллу, приоритет 1, первый в правиле
    expect(pick(plain, five, ['b'])).toMatchObject({ main: 'b' }); // фокус
    expect(pick(plain, catalog(['a', 300, 2], ['b', 400, 1]))).toMatchObject({ main: 'b' }); // приоритет
  });

  it('«лучший в правиле» (best) — ещё один балл', () => {
    const withBest: Quiz = {
      ...ranked,
      rules: [
        {
          id: 'vse',
          when: {},
          result: { kind: 'product', productIds: ['a', 'b'], best: ['b'], reasons: ['Про ответы'] },
        },
      ],
    };
    const rec = recommend(withBest, plain, five, on);
    expect(rec).toMatchObject({ productId: 'b', alternates: ['a'], more: [] });
  });

  it('запасные — по нашему приоритету; второй видимый — дешевле главного, если такой подходит', () => {
    // главный a (300): дальше по приоритету b (400, 1), e (250, 1), c (2), d (3); дешевле главного — e
    expect(pick(plain, five)).toEqual({ main: 'a', alternates: ['b', 'e'], more: ['c', 'd'] });
  });

  it('первый запасной уже дешевле главного — второй просто следующий по приоритету', () => {
    const items = catalog(['a', 300, 1], ['b', 200, 1], ['c', 100, 2], ['e', 50, 1]);
    expect(pick(plain, items)).toEqual({ main: 'a', alternates: ['b', 'e'], more: ['c'] });
  });

  it('дешевле главного нет — два следующих по приоритету', () => {
    const items = catalog(['a', 100, 1], ['b', 400, 1], ['c', 350, 2], ['e', 250, 3]);
    expect(pick(plain, items)).toEqual({ main: 'a', alternates: ['b', 'c'], more: ['e'] });
  });

  it('при равном приоритете запасные — по баллам', () => {
    const items = catalog(['a', 300, 1], ['b', 400, 1], ['c', 500, 1], ['d', 600, 1]);
    expect(pick({ ...plain, kozha: 'zhirnaya' }, items)).toEqual({
      main: 'c',
      alternates: ['d', 'a'],
      more: ['b'],
    });
  });

  it('причины главного — строка правила и до двух причин товара, всего не больше трёх', () => {
    const rec = recommend(ranked, plain, five, on);
    expect(rec).toMatchObject({ productId: 'a', reasons: ['Про ответы', 'Факт А 1', 'Факт А 2'] });
    const c = recommend(ranked, { ...plain, gde: 'makushka' }, five, on);
    expect(c).toMatchObject({ productId: 'c', reasons: ['Про ответы', 'Факт В'] });
  });

  it('добавка по ответам заменяет товар того же типа из «Применяют вместе»', () => {
    const lineShampoo = product('line-shampoo', { type: 'shampoo' });
    const oilyShampoo = product('oily-shampoo', { type: 'shampoo' });
    const items = [
      product('a', { together: ['line-shampoo', 'mask'] }),
      lineShampoo,
      oilyShampoo,
      product('mask', { type: 'mask' }),
    ];
    const oilyAddon: Quiz = {
      ...ranked,
      boosts: [],
      addons: [{ when: { kozha: ['zhirnaya'] }, productId: 'oily-shampoo', checked: true }],
    };
    expect(recommend(oilyAddon, { ...plain, kozha: 'zhirnaya' }, items, on)).toMatchObject({
      addons: [
        { productId: 'oily-shampoo', checked: true },
        { productId: 'mask', checked: false },
      ],
    });
    expect(recommend(oilyAddon, plain, items, on)).toMatchObject({
      addons: [
        { productId: 'line-shampoo', checked: false },
        { productId: 'mask', checked: false },
      ],
    });
  });
});

describe('итог с товаром, известный сразу (stop): беременность и ГВ', () => {
  const stopQuiz: Quiz = {
    ...quiz,
    rules: [
      {
        id: 'beremennost',
        when: { beremennost: ['da'] },
        result: {
          kind: 'product',
          stop: true,
          productIds: ['serum'],
          reasons: ['Можно беременным'],
        },
      },
      ...quiz.rules.slice(1),
    ],
  };

  it('правило со stop совпало — дальше не спрашиваем, итог — товар', () => {
    const items = products(['serum', { pregnancySafe: true }]);
    const state = ['cel', 'pol', 'beremennost'].reduce(
      (s, q, i) => answerQuestion(stopQuiz, s.answers, q, ['vypadenie', 'zhen', 'da'][i] ?? '', on),
      startQuiz(stopQuiz, { cel: null, o: null }, on),
    );
    expect(state.step).toEqual({ kind: 'done' });
    expect(recommend(stopQuiz, state.answers, items, on)).toMatchObject({
      kind: 'product',
      productId: 'serum',
    });
  });

  it('правило без stop — спрашиваем все вопросы (баллы и добавки зависят от следующих ответов)', () => {
    const state = walk([
      ['cel', 'vypadenie'],
      ['pol', 'muzh'],
    ]);
    expect(show(state.step)).toBe('gde 3/4');
  });
});

describe('quizForCatalog: вопрос о беременности — только когда есть что показать (N58)', () => {
  const ids = (q: Quiz) => q.questions.map((x) => x.id);

  it('ни у одного доступного товара нет пометки — вопроса нет', () => {
    expect(ids(quizForCatalog(quiz, products()))).not.toContain('beremennost');
    // пометка у скрытого или закончившегося товара не в счёт
    expect(
      ids(quizForCatalog(quiz, products(['serum', { pregnancySafe: true, visible: false }]))),
    ).not.toContain('beremennost');
    expect(
      ids(quizForCatalog(quiz, products(['serum', { pregnancySafe: true, inStock: false }]))),
    ).not.toContain('beremennost');
  });

  it('есть доступный товар с пометкой — подбор как в данных', () => {
    const catalog = products(['serum', { pregnancySafe: true }]);
    expect(quizForCatalog(quiz, catalog)).toBe(quiz);
  });

  it('правило по убранному вопросу не мешает раннему итогу: проплешины — совет сразу', () => {
    const q = quizForCatalog(quiz, products());
    const answers = { cel: 'vypadenie', pol: 'zhen', gde: 'pleshi' };
    const o = encodeAnswers(q, answers, on);
    expect(startQuiz(q, { cel: null, o }, on)).toMatchObject({ answers, step: { kind: 'done' } });
  });

  it('без вопроса о беременности женщина идёт дальше, миноксидил ей всё равно не предлагаем', () => {
    const q = quizForCatalog(quiz, products());
    const afterCel = answerQuestion(q, {}, 'cel', 'vypadenie', on);
    const state = answerQuestion(q, afterCel.answers, 'pol', 'zhen', on);
    expect(state.step).toMatchObject({ kind: 'question', question: { id: 'gde' } });
    const rec = recommend(q, { cel: 'rost', pol: 'zhen', gde: 'makushka' }, products(), on);
    expect(rec.kind === 'product' ? rec.productId : rec.productIds).not.toContain('minox');
  });
});

/** Короткая запись шага: «pol 2/4», «done». */
const show = (step: QuizStep | null): string =>
  step === null
    ? 'null'
    : step.kind === 'done'
      ? 'done'
      : `${step.question.id} ${String(step.number)}/${String(step.total)}`;

/** Пройти ответы по порядку с начала. */
const walk = (pairs: [string, string][], features = on) =>
  pairs.reduce(
    (state, [q, o]) => answerQuestion(quiz, state.answers, q, o, features),
    startQuiz(quiz, { cel: null, o: null }, features),
  );

describe('ход подбора', () => {
  it('начало: первый вопрос, «из» — самый длинный путь', () => {
    const { answers, step } = startQuiz(quiz, { cel: null, o: null }, on);
    expect(answers).toEqual({});
    expect(show(step)).toBe('cel 1/5');
  });

  it('условие показа: «беременность» — только после «для женщины»; «из» пересчитывается', () => {
    expect(show(walk([['cel', 'vypadenie']]).step)).toBe('pol 2/5');
    expect(
      show(
        walk([
          ['cel', 'vypadenie'],
          ['pol', 'zhen'],
        ]).step,
      ),
    ).toBe('beremennost 3/5');
    expect(
      show(
        walk([
          ['cel', 'vypadenie'],
          ['pol', 'muzh'],
        ]).step,
      ),
    ).toBe('gde 3/4');
  });

  it('итог-совет уже точно известен → дальше не спрашиваем', () => {
    const pregnant = walk([
      ['cel', 'vypadenie'],
      ['pol', 'zhen'],
      ['beremennost', 'da'],
    ]);
    expect(show(pregnant.step)).toBe('done');
    const woman = walk([
      ['cel', 'rost'],
      ['pol', 'zhen'],
      ['beremennost', 'net'],
      ['gde', 'vsya'],
    ]);
    expect(show(woman.step)).toBe('done');
  });

  it('совет выше по списку ещё может сработать → спрашиваем дальше', () => {
    // «рост + женщина» совпало, но «проплешины» стоит выше и зависит от ещё не заданного «где»
    const woman = walk([
      ['cel', 'rost'],
      ['pol', 'zhen'],
      ['beremennost', 'net'],
    ]);
    expect(show(woman.step)).toBe('gde 4/4');
  });

  it('товар — спрашиваем все вопросы (кожа нужна для добавки)', () => {
    const man = walk([
      ['cel', 'rost'],
      ['pol', 'muzh'],
      ['gde', 'makushka'],
    ]);
    expect(show(man.step)).toBe('kozha 4/4');
    expect(show(answerQuestion(quiz, man.answers, 'kozha', 'zhirnaya', on).step)).toBe('done');
  });

  it('борода: вопросов о голове нет — сразу итог', () => {
    expect(show(walk([['cel', 'boroda']]).step)).toBe('done');
  });

  it('смена раннего ответа убирает ответы на вопросы, которые больше не задаются', () => {
    const pregnant = walk([
      ['cel', 'vypadenie'],
      ['pol', 'zhen'],
      ['beremennost', 'da'],
    ]);
    const changed = answerQuestion(quiz, pregnant.answers, 'pol', 'muzh', on);
    expect(changed.answers).toEqual({ cel: 'vypadenie', pol: 'muzh' });
    expect(show(changed.step)).toBe('gde 3/4');
  });

  it('после «Назад» ответ на следующий вопрос сохраняется, подбор идёт по порядку', () => {
    const full = walk([
      ['cel', 'vypadenie'],
      ['pol', 'muzh'],
      ['gde', 'vsya'],
      ['kozha', 'zhirnaya'],
    ]);
    const again = answerQuestion(quiz, full.answers, 'pol', 'muzh', on);
    expect(show(again.step)).toBe('gde 3/4');
    expect(again.answers).toEqual(full.answers);
  });

  it('вариант выключенной функции не показывается и не принимается', () => {
    const { step } = startQuiz(quiz, { cel: null, o: null }, { boroda: false });
    expect(step.kind === 'question' && step.options.map((o) => o.id)).toEqual([
      'vypadenie',
      'rost',
      'neznayu',
    ]);
    const ignored = answerQuestion(quiz, {}, 'cel', 'boroda', { boroda: false });
    expect(ignored.answers).toEqual({});
    expect(show(ignored.step)).toBe('cel 1/5');
  });
});

describe('previousStep («Назад»)', () => {
  const man: Answers = { cel: 'rost', pol: 'muzh', gde: 'makushka', kozha: 'normalnaya' };

  it('к предыдущему заданному вопросу, «N из M» — как при первом проходе', () => {
    expect(show(previousStep(quiz, man, 'gde', on))).toBe('pol 2/4');
    const woman = { cel: 'vypadenie', pol: 'zhen', beremennost: 'net', gde: 'vsya' };
    expect(show(previousStep(quiz, woman, 'gde', on))).toBe('beremennost 3/5');
  });

  it('с первого вопроса — некуда (страница вернёт на прошлый адрес)', () => {
    expect(previousStep(quiz, man, 'cel', on)).toBeNull();
  });

  it('с итога — к последнему отвеченному вопросу', () => {
    expect(show(previousStep(quiz, man, null, on))).toBe('kozha 4/4');
    const pregnant = { cel: 'vypadenie', pol: 'zhen', beremennost: 'da' };
    expect(show(previousStep(quiz, pregnant, null, on))).toBe('beremennost 3/5');
  });
});

describe('ссылки: ?cel= и ?o=', () => {
  const man: Answers = { cel: 'rost', pol: 'muzh', gde: 'makushka', kozha: 'normalnaya' };

  it('?cel= выбирает первый ответ — начинаем со второго вопроса', () => {
    const { answers, step } = startQuiz(quiz, { cel: 'rost', o: null }, on);
    expect(answers).toEqual({ cel: 'rost' });
    expect(show(step)).toBe('pol 2/4');
  });

  it('неверный ?cel= или вариант выключенной функции — подбор с начала', () => {
    for (const [cel, features] of [
      ['volosy', on],
      ['', on],
      ['boroda', { boroda: false }],
    ] as const) {
      const { answers, step } = startQuiz(quiz, { cel, o: null }, features);
      expect(answers).toEqual({});
      expect(show(step)).toBe('cel 1/5');
    }
  });

  it('готовые страницы подбора — по одной на видимый ответ вопроса 1, каждая начинается со 2-го вопроса (N62)', () => {
    expect(entryAnswers(quiz, on)).toEqual(['vypadenie', 'rost', 'boroda', 'neznayu']);
    // Выключенная функция — страницы нет: чипа нет, старая ссылка ведёт на подбор с начала
    expect(entryAnswers(quiz, { boroda: false })).toEqual(['vypadenie', 'rost', 'neznayu']);
    for (const cel of entryAnswers(quiz, on)) {
      expect(startQuiz(quiz, { cel, o: null }, on).answers).toEqual({ cel });
    }
  });

  it('ответы → ?o= → те же ответы и сразу итог', () => {
    const o = encodeAnswers(quiz, man, on);
    expect(o).toBe('cel-rost_pol-muzh_gde-makushka_kozha-normalnaya');
    expect(startQuiz(quiz, { cel: null, o }, on)).toEqual({ answers: man, step: { kind: 'done' } });
  });

  it('?o= с ранним итогом-советом — тоже итог', () => {
    const o = 'cel-vypadenie_pol-zhen_beremennost-da';
    expect(show(startQuiz(quiz, { cel: null, o }, on).step)).toBe('done');
  });

  it('битый, неполный или устаревший ?o= — подбор с начала (или с ?cel=)', () => {
    const broken = [
      'cel-luna',
      'cel-rost_pol',
      'cel-rost_pol-muzh-zhen',
      'cel-rost_cel-vypadenie',
      'cel-rost_pol-muzh', // не все вопросы
      'cel-boroda_pol-zhen', // ответ на вопрос, который не задаётся
      'vopros-net',
      '',
    ];
    for (const o of broken) {
      expect(show(startQuiz(quiz, { cel: null, o }, on).step), o).toBe('cel 1/5');
    }
    expect(show(startQuiz(quiz, { cel: 'rost', o: 'cel-luna' }, on).step)).toBe('pol 2/4');
  });
});

describe('answerSummary («Вы ответили: …»)', () => {
  it('описания ответов по порядку вопросов; лишние ответы не попадают', () => {
    const answers = { kozha: 'zhirnaya', cel: 'rost', pol: 'muzh', beremennost: 'da', gde: 'vsya' };
    expect(answerSummary(quiz, answers, on)).toBe(
      'хотите отрастить волосы, для мужчины, по всей голове, кожа жирная',
    );
  });
});
