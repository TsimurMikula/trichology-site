// Подбор: вопросы → рекомендация (товар или совет). Данные — content/quiz.json, правила — сверху вниз.
// Безопасность двойная: правило + запрет на самом товаре (excludeIf); перебор всех ответов — в тестах.
import type { Product, Quiz, QuizOption, QuizQuestion } from './schema';

/** Ответы: вопрос → вариант. В адресе — ?o=cel-rost_pol-muzh. */
export type Answers = Readonly<Record<string, string>>;
/** Флаги из features.json, от которых зависят варианты. */
export type QuizFeatures = Readonly<Record<string, boolean>>;
/** Что подбору нужно знать о товаре. */
export type QuizProduct = Pick<
  Product,
  | 'id'
  | 'type'
  | 'price'
  | 'priority'
  | 'visible'
  | 'inStock'
  | 'excludeIf'
  | 'packs'
  | 'pregnancySafe'
  | 'together'
>;

export type Recommendation =
  | {
      kind: 'product';
      /** id правила из quiz.json — уходит в заказ, друг видит «подбор rost-muzh». */
      rule: string;
      productId: string;
      /** Фасовка, штук. */
      pack: number;
      reasons: string[];
      note: string | null;
      addons: { productId: string; checked: boolean }[];
      /** Ещё 2 видно сразу: по нашей выгоде, один — дешевле главного, если подходит (N114). */
      alternates: string[];
      /** «Показать ещё N подходящих» — по нашей выгоде. */
      more: string[];
    }
  | {
      kind: 'advice';
      /** id правила; null — запасной совет (ни одно правило не дало товар). */
      rule: string | null;
      title: string;
      text: string;
      /** Что можно сейчас: доступные товары совета (N51); пусто — ссылка на каталог. */
      productIds: string[];
    };

type When = Readonly<Record<string, readonly string[]>>;

/** Ответ на вопрос `q` есть и входит в `opts`. */
const answered = (a: Answers, [q, opts]: [string, readonly string[]]): boolean =>
  a[q] !== undefined && opts.includes(a[q]);

const matches = (when: When, a: Answers): boolean =>
  Object.entries(when).every((entry) => answered(a, entry));

const optionsOf = (q: QuizQuestion, features: QuizFeatures): QuizOption[] =>
  q.options.filter((o) => o.feature === undefined || features[o.feature] === true);

const shown = (q: QuizQuestion, a: Answers): boolean => !q.showIf || matches(q.showIf, a);

/** Только ответы на вопросы, которые задаются, и существующие варианты. */
const prune = (quiz: Quiz, answers: Answers, features: QuizFeatures): Answers => {
  const kept: Record<string, string> = {};
  for (const q of quiz.questions) {
    const answer = answers[q.id];
    if (!shown(q, kept) || answer === undefined) continue;
    if (optionsOf(q, features).some((o) => o.id === answer)) kept[q.id] = answer;
  }
  return kept;
};

/** Товар можно предложить: виден, в наличии, не запрещён ответами; при беременности — только с пометкой. */
const usable = (quiz: Quiz, p: QuizProduct | undefined, a: Answers): p is QuizProduct =>
  p !== undefined &&
  p.visible &&
  p.inStock &&
  !Object.entries(p.excludeIf).some((entry) => answered(a, entry)) &&
  (p.pregnancySafe === true || quiz.pregnancyIf === undefined || !matches(quiz.pregnancyIf, a));

const defaultPack = (p: QuizProduct): number =>
  (p.packs.find((k) => k.default === true) ?? p.packs[0])?.units ?? 1;

/**
 * Подбор под каталог: вопрос о беременности (ключи `pregnancyIf`) задаём, только если есть видимый товар
 * в наличии с пометкой `pregnancySafe` — иначе ответ «да» ведёт в совет без товаров (N58).
 */
export const quizForCatalog = (quiz: Quiz, products: readonly QuizProduct[]): Quiz => {
  const keys = Object.keys(quiz.pregnancyIf ?? {});
  const safe = products.some((p) => p.visible && p.inStock && p.pregnancySafe === true);
  return keys.length === 0 || safe
    ? quiz
    : { ...quiz, questions: quiz.questions.filter((q) => !keys.includes(q.id)) };
};

export type QuizStep =
  | {
      kind: 'question';
      question: QuizQuestion;
      options: QuizOption[];
      /** «N из M»: M — самый длинный путь до итога от ответов до этого вопроса. */
      number: number;
      total: number;
    }
  | { kind: 'done' };

export interface QuizState {
  answers: Answers;
  step: QuizStep;
}

const visible = (quiz: Quiz, a: Answers): QuizQuestion[] =>
  quiz.questions.filter((q) => shown(q, a));

/** Вопрос уже не покажут ни при каких следующих ответах; вопроса нет в подборе (quizForCatalog) — тоже. */
const neverShown = (quiz: Quiz, qid: string, a: Answers): boolean => {
  const q = quiz.questions.find((x) => x.id === qid);
  if (!q) return true;
  return (
    q.showIf !== undefined &&
    Object.entries(q.showIf).some(([k, opts]) =>
      a[k] !== undefined ? !opts.includes(a[k]) : neverShown(quiz, k, a),
    )
  );
};

/**
 * Итог уже точно известен: правила выше уже не совпадут, а это совпало и это совет или правило со stop
 * (беременность, ГВ). Остальным правилам с товаром нужны все ответы — от них баллы и добавки.
 */
const decided = (quiz: Quiz, a: Answers): boolean => {
  for (const { when, result } of quiz.rules) {
    if (matches(when, a)) return result.kind === 'advice' || result.stop === true;
    const dead = Object.entries(when).some(([q, opts]) =>
      a[q] !== undefined ? !opts.includes(a[q]) : neverShown(quiz, q, a),
    );
    if (!dead) return false;
  }
  return false;
};

const isDone = (quiz: Quiz, a: Answers): boolean =>
  decided(quiz, a) || visible(quiz, a).every((q) => a[q.id] !== undefined);

/** Сколько ещё вопросов в самом длинном пути до итога. */
const longestRest = (quiz: Quiz, a: Answers, features: QuizFeatures): number => {
  if (decided(quiz, a)) return 0;
  const q = visible(quiz, a).find((x) => a[x.id] === undefined);
  if (!q) return 0;
  return (
    1 +
    Math.max(
      ...optionsOf(q, features).map((o) => longestRest(quiz, { ...a, [q.id]: o.id }, features)),
    )
  );
};

const questionStep = (
  quiz: Quiz,
  a: Answers,
  q: QuizQuestion,
  features: QuizFeatures,
): QuizStep => {
  const vis = visible(quiz, a);
  const i = vis.indexOf(q);
  const before: Record<string, string> = {};
  for (const x of vis.slice(0, i)) {
    const answer = a[x.id];
    if (answer !== undefined) before[x.id] = answer;
  }
  return {
    kind: 'question',
    question: q,
    options: optionsOf(q, features),
    number: i + 1,
    total: i + longestRest(quiz, before, features),
  };
};

/** Следующий шаг после вопроса afterId (null — с начала); при возврате идём по порядку. */
const stepAfter = (
  quiz: Quiz,
  a: Answers,
  afterId: string | null,
  features: QuizFeatures,
): QuizStep => {
  if (afterId !== null && decided(quiz, a)) return { kind: 'done' };
  const vis = visible(quiz, a);
  const next =
    (afterId === null ? vis[0] : vis[vis.findIndex((q) => q.id === afterId) + 1]) ??
    vis.find((q) => a[q.id] === undefined);
  return next ? questionStep(quiz, a, next, features) : { kind: 'done' };
};

/** Ответ на вопрос → новые ответы (лишние убраны) и следующий шаг. */
export const answerQuestion = (
  quiz: Quiz,
  answers: Answers,
  questionId: string,
  optionId: string,
  features: QuizFeatures,
): QuizState => {
  const q = quiz.questions.find((x) => x.id === questionId);
  const current = prune(quiz, answers, features);
  if (!q || !optionsOf(q, features).some((o) => o.id === optionId)) {
    return {
      answers: current,
      step: q ? questionStep(quiz, current, q, features) : stepAfter(quiz, current, null, features),
    };
  }
  const a = prune(quiz, { ...answers, [questionId]: optionId }, features);
  return { answers: a, step: stepAfter(quiz, a, questionId, features) };
};

/** «Назад»: from — текущий вопрос, null — с итога. null в ответе — это первый вопрос. */
export const previousStep = (
  quiz: Quiz,
  answers: Answers,
  from: string | null,
  features: QuizFeatures,
): QuizStep | null => {
  const a = prune(quiz, answers, features);
  const vis = visible(quiz, a);
  const target =
    from === null
      ? [...vis].reverse().find((q) => a[q.id] !== undefined)
      : vis[vis.findIndex((q) => q.id === from) - 1];
  return target ? questionStep(quiz, a, target, features) : null;
};

/** Ответы для ?o=: cel-rost_pol-muzh. */
export const encodeAnswers = (quiz: Quiz, answers: Answers, features: QuizFeatures): string => {
  const a = prune(quiz, answers, features);
  return quiz.questions
    .flatMap((q) => {
      const answer = a[q.id];
      return answer === undefined ? [] : [`${q.id}-${answer}`];
    })
    .join('_');
};

/** ?o= → ответы; битая, неполная или устаревшая строка → null. */
const decodeAnswers = (quiz: Quiz, o: string, features: QuizFeatures): Answers | null => {
  const raw: Record<string, string> = {};
  for (const part of o.split('_')) {
    const [qid, oid, ...rest] = part.split('-');
    const q = quiz.questions.find((x) => x.id === qid);
    if (!q || oid === undefined || rest.length > 0 || raw[q.id] !== undefined) return null;
    if (!optionsOf(q, features).some((x) => x.id === oid)) return null;
    raw[q.id] = oid;
  }
  const a = prune(quiz, raw, features);
  return Object.keys(a).length === Object.keys(raw).length && isDone(quiz, a) ? a : null;
};

/**
 * Ответы вопроса 1, под которые собираются готовые страницы `/podbor/<ответ>` (чипы, N62):
 * вопрос 2 уже в HTML — без ожидания скрипта. Вариант выключенной функции — без страницы.
 */
export const entryAnswers = (quiz: Quiz, features: QuizFeatures): string[] => {
  const first = quiz.questions[0];
  return first ? optionsOf(first, features).map((o) => o.id) : [];
};

/** Вход на /podbor: ?o= — сразу итог; ?cel= — первый ответ выбран; иначе — с начала. */
export const startQuiz = (
  quiz: Quiz,
  params: { cel: string | null; o: string | null },
  features: QuizFeatures,
): QuizState => {
  const decoded = params.o === null ? null : decodeAnswers(quiz, params.o, features);
  if (decoded) return { answers: decoded, step: { kind: 'done' } };
  const first = quiz.questions[0];
  const { cel } = params;
  if (first && cel !== null && optionsOf(first, features).some((o) => o.id === cel)) {
    const a = { [first.id]: cel };
    return { answers: a, step: stepAfter(quiz, a, first.id, features) };
  }
  return { answers: {}, step: stepAfter(quiz, {}, null, features) };
};

/** «Вы ответили: …» — описания ответов по порядку вопросов. */
export const answerSummary = (quiz: Quiz, answers: Answers, features: QuizFeatures): string => {
  const a = prune(quiz, answers, features);
  return visible(quiz, a)
    .flatMap((q) => q.options.filter((o) => o.id === a[q.id]).map((o) => o.summary))
    .join(', ');
};

type ProductRule = Extract<Quiz['rules'][number]['result'], { kind: 'product' }>;
interface Fit {
  product: QuizProduct;
  /** Совпадения с ответами: 1 за то, что в правиле, + best + каждый boost. */
  score: number;
  focus: boolean;
  /** Место в списке правила. */
  order: number;
}

/** Отбор подходящих (N115): товары правила, которые можно предложить, с баллами за совпадение с ответами. */
const fitting = (
  quiz: Quiz,
  result: ProductRule,
  a: Answers,
  products: readonly QuizProduct[],
  focus: ReadonlySet<string>,
): Fit[] =>
  result.productIds.flatMap((pid, order) => {
    const product = products.find((p) => p.id === pid);
    if (!usable(quiz, product, a)) return [];
    const boosts = quiz.boosts.filter((b) => matches(b.when, a) && b.productIds.includes(pid));
    const best = result.best?.includes(pid) === true ? 1 : 0;
    return [{ product, score: 1 + best + boosts.length, focus: focus.has(pid), order }];
  });

/**
 * Порядок (N114): главный — больше баллов → фокус → приоритет → порядок в правиле;
 * остальные — по нашей выгоде (приоритет → баллы → фокус → порядок). Видно 2: следующий и один дешевле главного.
 */
const rank = (fits: readonly Fit[]): { main: Fit; alternates: Fit[]; more: Fit[] } | null => {
  const byFit = (x: Fit, y: Fit) =>
    Number(y.focus) - Number(x.focus) ||
    x.product.priority - y.product.priority ||
    x.order - y.order;
  const [main, ...others] = [...fits].sort((x, y) => y.score - x.score || byFit(x, y));
  if (!main) return null;
  const rest = others.sort(
    (x, y) => x.product.priority - y.product.priority || y.score - x.score || byFit(x, y),
  );
  const cheaper = (f: Fit | undefined) => f !== undefined && f.product.price < main.product.price;
  const [first] = rest;
  const second = cheaper(first) ? rest[1] : (rest.find(cheaper) ?? rest[1]);
  const alternates = [first, second].filter((f) => f !== undefined);
  return { main, alternates, more: rest.filter((f) => !alternates.includes(f)) };
};

/** focus — товары акцента «Рекомендуем» (site.json → featured, N107): при равных баллах — первыми. */
export const recommend = (
  quiz: Quiz,
  answers: Answers,
  products: readonly QuizProduct[],
  features: QuizFeatures,
  focus: ReadonlySet<string> = new Set(),
): Recommendation => {
  const a = prune(quiz, answers, features);
  const byId = (id: string) => products.find((p) => p.id === id);
  for (const { id, when, result } of quiz.rules) {
    if (!matches(when, a)) continue;
    if (result.kind === 'advice') {
      return {
        kind: 'advice',
        rule: id,
        title: result.title,
        text: result.text,
        productIds: (result.productIds ?? []).filter((pid) => usable(quiz, byId(pid), a)),
      };
    }
    const ranked = rank(fitting(quiz, result, a, products, focus));
    if (!ranked) continue;
    const { product } = ranked.main;
    // Добавки по ответам — первыми (обычно отмечены) и вместо товара того же типа из «Применяют вместе» (сняты, N58)
    const answerAddons = quiz.addons.filter((ad) => matches(ad.when, a));
    const addonTypes = answerAddons.map((ad) => byId(ad.productId)?.type);
    return {
      kind: 'product',
      rule: id,
      productId: product.id,
      pack:
        result.pack !== undefined && product.packs.some((k) => k.units === result.pack)
          ? result.pack
          : defaultPack(product),
      reasons: [...result.reasons, ...(quiz.productReasons[product.id] ?? [])].slice(0, 3),
      note: result.note ?? null,
      addons: [
        ...answerAddons.map(({ productId, checked }) => ({ productId, checked })),
        ...(product.together ?? [])
          .filter((pid) => !addonTypes.includes(byId(pid)?.type))
          .map((productId) => ({ productId, checked: false })),
      ].filter(
        (ad, i, all) =>
          ad.productId !== product.id &&
          all.findIndex((x) => x.productId === ad.productId) === i &&
          usable(quiz, byId(ad.productId), a),
      ),
      alternates: ranked.alternates.map((f) => f.product.id),
      more: ranked.more.map((f) => f.product.id),
    };
  }
  return { kind: 'advice', rule: null, ...quiz.fallback, productIds: [] };
};
