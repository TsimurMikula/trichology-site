import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateContent, type ContentInput } from '../domain/content.ts';
import { featuredIds } from '../domain/featured.ts';
import { REGIONS, findOffices, parseOffices } from '../domain/offices.ts';
import { robotsTxt } from '../domain/sitemap.ts';
import {
  answerQuestion,
  encodeAnswers,
  quizForCatalog,
  recommend,
  startQuiz,
  type Answers,
  type QuizFeatures,
  type QuizState,
} from '../domain/quiz.ts';
import type { Product, Quiz } from '../domain/schema.ts';

const read = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'));
/** Тексты карточек: id товара — имя файла (ADR 0009). */
const readTexts = (): unknown =>
  Object.fromEntries(
    readdirSync('content/product-texts')
      .filter((file) => file.endsWith('.json'))
      .map((file) => file.slice(0, -'.json'.length))
      .map((id) => [id, read(`product-texts/${id}`)]),
  );

describe('настоящий content/', () => {
  it('проходит validateContent (ошибка в данных роняет сборку)', () => {
    const content = {
      products: read('products'),
      texts: readTexts(),
      site: read('site'),
      delivery: read('delivery'),
      promos: read('promos'),
      messages: read('messages'),
      features: read('features'),
      landings: read('landings'),
      collections: read('collections'),
      home: read('home'),
      pages: read('pages'),
      analytics: read('analytics'),
      quiz: read('quiz'),
      card: read('card'),
      facets: read('facets'),
      reviews: read('reviews'),
    } as ContentInput;
    expect(validateContent(content)).toEqual([]);
  });
});

/** Все пути подбора от начала до итога: ответы на каждом шаге — каждый вариант. */
const allAnswerSets = (quiz: Quiz, features: QuizFeatures): Answers[] => {
  const out: Answers[] = [];
  const walk = ({ answers, step }: QuizState) => {
    if (step.kind === 'done') out.push(answers);
    else {
      for (const o of step.options)
        walk(answerQuestion(quiz, answers, step.question.id, o.id, features));
    }
  };
  walk(startQuiz(quiz, { cel: null, o: null }, features));
  return out;
};

describe('подбор: перебор всех сочетаний ответов на настоящих данных', () => {
  const raw = read('quiz') as Quiz;
  const real = read('products') as Product[];
  const allOn = real.map((p) => ({ ...p, visible: true, inStock: true }));
  const features = read('features') as QuizFeatures;
  const focus = featuredIds(
    (read('site') as { featured: { on: 0 | 1; productIds: string[] } }).featured,
  );
  const pregnantOrNursing = (a: Answers) => ['beremenna', 'gv'].includes(a['beremennost'] ?? '');
  const price = (products: readonly Product[], id: string) =>
    products.find((x) => x.id === id)?.price ?? 0;

  for (const [name, products, flags] of [
    ['товары и флаги как в content/', real, features],
    ['все товары видимы и в наличии, все флаги включены', allOn, { ...features, boroda: true }],
    [
      'у всех товаров пометка «можно при беременности»: миноксидил всё равно не женщине',
      allOn.map((p) => ({ ...p, pregnancySafe: true })),
      { ...features, boroda: true },
    ],
  ] as const) {
    it(name, () => {
      // Как на сайте: вопрос о беременности — только если есть товар с пометкой (N58)
      const quiz = quizForCatalog(raw, products);
      const sets = allAnswerSets(quiz, flags);
      expect(sets.length).toBeGreaterThan(20);
      for (const answers of sets) {
        const said = JSON.stringify(answers);
        const rec = recommend(quiz, answers, products, flags, focus);
        // Итог без товара — только совет из правила (проплешины, борода без товара), не запасной
        expect(rec.rule, `нет итога: ${said}`).not.toBeNull();
        // ?o= открывает тот же итог
        const o = encodeAnswers(quiz, answers, flags);
        expect(startQuiz(quiz, { cel: null, o }, flags).answers, said).toEqual(answers);
        // Все товары итога: товар правила, добавки и «что можно сейчас» у совета (N51)
        const shown =
          rec.kind === 'advice'
            ? rec.productIds
            : [
                rec.productId,
                ...rec.alternates,
                ...rec.more,
                ...rec.addons.map((a) => a.productId),
              ];
        if (rec.kind === 'product') {
          const main = price(products, rec.productId);
          // N114: у главного 2–3 причины; подходит товар дешевле главного — он среди двух видимых
          expect(rec.reasons.length, `мало причин у ${rec.productId}: ${said}`).toBeGreaterThan(1);
          expect(rec.reasons.length).toBeLessThan(4);
          if (rec.more.some((id) => price(products, id) < main)) {
            const visible = rec.alternates.some((id) => price(products, id) < main);
            expect(visible, `нет «дешевле главного»: ${said}`).toBe(true);
          }
          // Строка запасного — «для чего» товара, о цене ни слова
          for (const id of [...rec.alternates, ...rec.more]) {
            const purpose = products.find((x) => x.id === id)?.purpose ?? '';
            expect(purpose, `слова о цене у ${id}`).not.toMatch(
              /BYN|дешев|дорож|(^|[^а-яё])цен|скидк/i,
            );
          }
        }
        for (const id of shown) {
          const p = products.find((x) => x.id === id);
          expect(p?.visible && p.inStock, `${id} скрыт или нет в наличии: ${said}`).toBe(true);
          if (pregnantOrNursing(answers)) {
            expect(p?.pregnancySafe, `${id} без пометки при беременности и ГВ: ${said}`).toBe(true);
          }
          if (p?.type === 'minoxidil') {
            expect(answers['pol'], `миноксидил женщине: ${said}`).not.toBe('zhen');
            expect(pregnantOrNursing(answers), `миноксидил при беременности и ГВ: ${said}`).toBe(
              false,
            );
          }
        }
      }
    });
  }
});

describe('подбор: беременность в данных', () => {
  const quiz = read('quiz') as Quiz;
  it('«жду ребёнка» и «кормлю грудью» — только товары с пометкой (pregnancyIf, N115)', () => {
    expect(quiz.pregnancyIf).toEqual({ beremennost: ['beremenna', 'gv'] });
  });
});

describe('чипы подбора на главной (home.json → quizChips)', () => {
  const quiz = read('quiz') as Quiz;
  const features = read('features') as QuizFeatures;
  const home = read('home') as { blocks: { type: string; items?: { cel: string }[] }[] };
  const chips = home.blocks.filter((b) => b.type === 'quizChips').flatMap((b) => b.items ?? []);

  it('на главной есть чипы', () => {
    expect(chips.length).toBeGreaterThan(0);
  });

  it.each(chips.map((c) => c.cel))(
    '?cel=%s принимается подбором: первый ответ уже выбран',
    (cel) => {
      const flags = { ...features, boroda: true };
      const state = startQuiz(quiz, { cel, o: null }, flags);
      expect(state.answers).toEqual({ [quiz.questions[0]!.id]: cel });
    },
  );
});

describe('отделения Белпочты (belpost-offices.json, тикет 13)', () => {
  const offices = parseOffices(read('belpost-offices'));

  it('файл читается, отделений тысячи, область у каждого из семи + Минск', () => {
    expect(offices).not.toBeNull();
    expect(offices?.length).toBeGreaterThan(2000);
    for (const office of offices ?? []) expect(REGIONS).toContain(office.region);
  });

  it('находится крупный город и маленькая деревня; вес файла не растёт сверх 300 КБ', () => {
    expect(findOffices(offices ?? [], 'Минск').offices.length).toBeGreaterThan(50);
    expect(findOffices(offices ?? [], 'Смолевичи').offices.length).toBeGreaterThan(0);
    expect(readFileSync('content/belpost-offices.json').length).toBeLessThan(300 * 1024);
  });
});

describe('facets.json и Clean-param (N127)', () => {
  it('каждый ключ фильтра и порядок — в Clean-param: Яндекс склеивает такие адреса с каталогом', () => {
    const line = robotsTxt({ domain: 'https://example.by' })
      .split('\n')
      .find((l) => l.startsWith('Clean-param:'));
    const params = line?.split(' ')[1]?.split('&');
    const keys = (read('facets') as { key: string }[]).map((f) => f.key);
    for (const key of [...keys, 'sort']) expect(params, key).toContain(key);
    expect(line?.length).toBeLessThanOrEqual(500); // предел правила у Яндекса
  });
});
