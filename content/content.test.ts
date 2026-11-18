import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateContent, type ContentInput } from '../domain/content.ts';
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
        const rec = recommend(quiz, answers, products, flags);
        // ?o= открывает тот же итог
        const o = encodeAnswers(quiz, answers, flags);
        expect(startQuiz(quiz, { cel: null, o }, flags).answers, said).toEqual(answers);
        // Все товары итога: товар правила, добавки и «что можно сейчас» у совета (N51)
        const shown =
          rec.kind === 'advice'
            ? rec.productIds
            : [rec.productId, ...rec.addons.map((a) => a.productId)];
        for (const id of shown) {
          const p = products.find((x) => x.id === id);
          expect(p?.visible && p.inStock, `${id} скрыт или нет в наличии: ${said}`).toBe(true);
          if (answers['beremennost'] === 'da') {
            expect(p?.pregnancySafe, `${id} без пометки при беременности: ${said}`).toBe(true);
          }
          if (p?.type === 'minoxidil') {
            expect(answers['pol'], `миноксидил женщине: ${said}`).not.toBe('zhen');
            expect(answers['beremennost'], `миноксидил при беременности: ${said}`).not.toBe('da');
          }
        }
      }
    });
  }
});

describe('подбор: беременность в данных', () => {
  const quiz = read('quiz') as Quiz;
  it('ответ «беременность» включает только товары с пометкой (pregnancyIf)', () => {
    expect(quiz.pregnancyIf).toEqual({ beremennost: ['da'] });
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
