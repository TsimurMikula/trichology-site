// Схемы данных content/*.json (Valibot). Типы — из схем. Каждая задача добавляет схему своего файла.
// Выполняемый код схем нужен только проверке (validateContent, тесты); сайт берёт отсюда типы.
import * as v from 'valibot';

const text = v.pipe(v.string(), v.trim(), v.nonEmpty('пустая строка'));
const id = v.pipe(text, v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'латиница, цифры и дефисы'));
const key = v.pipe(text, v.regex(/^[a-zA-Z][a-zA-Z0-9]*$/, 'латиница и цифры'));
const money = v.pipe(v.number(), v.minValue(0.01, 'цена должна быть больше нуля'));
const count = v.pipe(v.number(), v.integer(), v.minValue(1));
const days = v.pipe(v.number(), v.integer(), v.minValue(0));

export const PRODUCT_TYPES = [
  'lotion',
  'serum',
  'ampoules',
  'shampoo',
  'minoxidil',
  'roller',
] as const;

export const packSchema = v.strictObject({
  units: count,
  price: v.optional(money), // нет — штуки × цена
  default: v.optional(v.boolean()),
  gift: v.optional(text),
  badge: v.optional(text),
});

export const productSchema = v.strictObject({
  id,
  slug: id,
  kind: v.picklist(['single', 'bundle']),
  section: id,
  type: v.picklist(PRODUCT_TYPES),
  name: text,
  brand: text,
  purpose: text,
  visible: v.boolean(),
  inStock: v.boolean(),
  price: money,
  unitNames: v.tuple([text, text, text]), // 1 флакон, 2 флакона, 5 флаконов
  daysPerUnit: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1))),
  packs: v.pipe(v.array(packSchema), v.minLength(1)),
  components: v.array(v.strictObject({ productId: id, units: count })),
  similar: v.array(id),
  excludeIf: v.record(v.string(), v.array(v.string())),
  sections: v.array(v.strictObject({ id: key, title: text, text })),
  faq: v.array(v.strictObject({ q: text, a: text })),
  images: v.pipe(v.array(v.strictObject({ src: id, alt: text })), v.minLength(1)),
  seo: v.strictObject({ title: text, description: text }),
});

export const productsSchema = v.array(productSchema);

export const siteSchema = v.strictObject({
  name: text,
  domain: v.pipe(
    text,
    v.url(),
    v.regex(/^https:\/\/[^/]+$/, 'домен с https:// и без «/» на конце'),
  ),
  consultant: v.strictObject({ name: text, telegram: text }),
  sections: v.array(v.strictObject({ id, title: text, path: v.pipe(text, v.startsWith('/')) })),
  payLine: text,
  /** Страница /tovary: все товары и цены. */
  catalog: v.strictObject({
    h1: text,
    intro: text,
    seo: v.strictObject({ title: text, description: text }),
  }),
  /** Публичный ключ Turnstile (сайт). Секрет — только в секретах Worker. */
  turnstileSiteKey: text,
  /** Контакты для страницы /kontakty. Пустая строка — ещё не заполнено: страница показывает только заполненное. */
  contacts: v.strictObject({ phone: v.string(), hours: v.string(), requisites: v.string() }),
});

export const deliverySchema = v.pipe(
  v.strictObject({
    carrier: text,
    price: v.pipe(v.number(), v.minValue(0)),
    freeFrom: v.pipe(v.number(), v.minValue(0)),
    handlingDays: days,
    daysMin: days,
    daysMax: days,
    returns: v.strictObject({ days: count }),
  }),
  v.forward(
    v.partialCheck(
      [['daysMin'], ['daysMax']],
      (d) => d.daysMin <= d.daysMax,
      'daysMin не может быть больше daysMax',
    ),
    ['daysMin'],
  ),
);

/** Код партнёра или блогера: латиница и цифры, хранится в верхнем регистре. */
export const promoCode = v.pipe(
  text,
  v.regex(/^[A-Z0-9]{2,20}$/, 'код: 2–20 заглавных латинских букв и цифр'),
);

export const promoSchema = v.strictObject({
  code: promoCode,
  partner: text, // кто привёл: видит друг в сообщении
  discount: v.variant('type', [
    v.strictObject({
      type: v.literal('percent'),
      value: v.pipe(v.number(), v.minValue(1), v.maxValue(100)),
    }),
    v.strictObject({ type: v.literal('fixed'), value: money }), // BYN
    v.strictObject({ type: v.literal('none') }),
  ]),
  minTotal: v.pipe(v.number(), v.minValue(0)), // BYN, сумма товаров
  active: v.boolean(),
});

export const promosSchema = v.array(promoSchema);

/** Шаблоны текстов заказа. Подстановки — `ORDER_VARS` и числа из настроек. */
export const messagesSchema = v.strictObject({
  /** Подтверждение для покупателя (N34): друг копирует из сообщения о заказе. */
  confirmation: text,
  /** Сайт не принял заказ (503): покупатель отправляет этот текст консультанту в Telegram. */
  fallback: text,
});

/** Флаги: вкл / выкл функций без кода. Каждая задача добавляет свои. */
export const featuresSchema = v.strictObject({
  promo: v.boolean(),
  remindRefill: v.boolean(),
  /** Вариант «Отрастить бороду» в подборе. */
  boroda: v.boolean(),
  /** «Сохранить подбор в Telegram» на итоге подбора. */
  saveQuizToTelegram: v.boolean(),
});

const items = <T extends v.GenericSchema>(item: T) => v.pipe(v.array(item), v.minLength(1));
const blockTitle = v.optional(text);

/**
 * Блоки витрин (landings.json, позже home.json). Строгие: лишнее поле или неизвестный вид роняют сборку.
 * Новый вид блока — компонент в ui/blocks/ и схема здесь.
 */
export const blockSchema = v.variant('type', [
  v.strictObject({
    type: v.literal('hero'),
    headline: text,
    text: v.optional(text),
    productId: id,
  }),
  v.strictObject({ type: v.literal('products'), title: blockTitle, productIds: items(id) }),
  v.strictObject({
    type: v.literal('steps'),
    title: blockTitle,
    items: items(v.strictObject({ title: text, text })),
  }),
  v.strictObject({
    type: v.literal('timeline'),
    title: blockTitle,
    items: items(v.strictObject({ when: text, text })),
  }),
  v.strictObject({
    type: v.literal('why'),
    title: blockTitle,
    items: items(v.strictObject({ title: text, text })),
  }),
  v.strictObject({ type: v.literal('consultant'), text: v.optional(text) }),
  v.strictObject({
    type: v.literal('faq'),
    title: blockTitle,
    items: items(v.strictObject({ q: text, a: text })),
  }),
  v.strictObject({ type: v.literal('text'), title: blockTitle, text }),
  /** Ссылки на другие страницы сайта: так на подборки и витрины ведёт главная. */
  v.strictObject({
    type: v.literal('links'),
    title: blockTitle,
    items: items(v.strictObject({ title: text, path: v.pipe(text, v.startsWith('/')) })),
  }),
]);

/** Посадочная под рекламу: адрес из одного слова, страница собирается из блоков. */
export const landingSchema = v.strictObject({
  path: v.pipe(
    text,
    v.regex(/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/, 'адрес вида /boroda: латиница, один уровень'),
  ),
  seo: v.strictObject({ title: text, description: text }),
  blocks: v.pipe(v.array(blockSchema), v.minLength(1)),
});

export const landingsSchema = v.array(landingSchema);

/** Главная: блоки те же, что у витрины. */
export const homeSchema = v.strictObject({
  seo: v.strictObject({ title: text, description: text }),
  blocks: v.pipe(v.array(blockSchema), v.minLength(1)),
});

/** Адреса служебных страниц — все четыре обязательны (на них ведёт подвал и строка согласия). */
export const INFO_PATHS = ['/dostavka-oplata', '/vozvrat', '/politika', '/kontakty'] as const;

export const infoPageSchema = v.strictObject({
  path: v.picklist(INFO_PATHS),
  h1: text,
  seo: v.strictObject({ title: text, description: text }),
  blocks: v.pipe(v.array(blockSchema), v.minLength(1)),
});

export const pagesSchema = v.array(infoPageSchema);

/** Сервисы аналитики: вкл / выкл без кода. Номер счётчика — из кабинета Метрики. */
export const analyticsSchema = v.strictObject({
  metrika: v.strictObject({ enabled: v.boolean(), counterId: days }),
  /** Тег Google: GA4 (`G-…`) и/или Google Ads (`AW-…`); `conversion` — метка конверсии «AW-123/abc», может быть пустой. */
  google: v.strictObject({
    enabled: v.boolean(),
    tagId: v.string(),
    conversion: v.string(),
  }),
});

const slugPart = '[a-z0-9]+(?:-[a-z0-9]+)*';

/** Подборка — страница под группу поисковых фраз; шаблон один для всех. Товары берутся по условию. */
export const collectionSchema = v.strictObject({
  path: v.pipe(
    text,
    v.regex(
      new RegExp(`^/${slugPart}(?:/${slugPart})?$`),
      'адрес вида /dlya-rosta или /protiv-vypadeniya/syvorotki',
    ),
  ),
  /** Страница уровнем выше: хлебные крошки и «соседние подборки». */
  parent: v.optional(v.pipe(text, v.regex(new RegExp(`^/${slugPart}$`), 'адрес вида /dlya-rosta'))),
  filter: v.pipe(
    v.strictObject({
      section: v.optional(v.pipe(v.array(id), v.minLength(1))),
      type: v.optional(v.pipe(v.array(v.picklist(PRODUCT_TYPES)), v.minLength(1))),
    }),
    v.check((f) => f.section !== undefined || f.type !== undefined, 'условие подборки пустое'),
  ),
  h1: text,
  intro: text,
  /** Без текста подборка не попадает в индекс. */
  text: v.optional(text),
  faq: v.array(v.strictObject({ q: text, a: text })),
  seo: v.strictObject({ title: text, description: text }),
});

export const collectionsSchema = v.array(collectionSchema);

/** id вопроса и варианта подбора: только латиница и цифры — «-», «_» и «.» заняты в ?o=. */
const quizId = v.pipe(text, v.regex(/^[a-z0-9]+$/, 'только латиница и цифры'));
/** Условие: { вопрос: [варианты] } — все вопросы совпадают, внутри — любой из вариантов. */
const quizWhen = v.record(quizId, v.pipe(v.array(quizId), v.minLength(1)));

export const quizOptionSchema = v.strictObject({
  id: quizId,
  label: text,
  hint: v.optional(text),
  /** Для «Вы ответили: …». */
  summary: text,
  /** Флаг из features.json: выключен — варианта нет. */
  feature: v.optional(key),
});

export const quizQuestionSchema = v.strictObject({
  id: quizId,
  text,
  /** «Зачем спрашиваем». */
  why: text,
  /** Показать, только если ответы на более ранние вопросы такие. */
  showIf: v.optional(quizWhen),
  options: v.pipe(v.array(quizOptionSchema), v.minLength(2)),
});

/** Итог без товара: текст и кнопка «Написать консультанту». */
const adviceSchema = v.strictObject({ title: text, text });

export const quizRuleSchema = v.strictObject({
  id,
  /** Пусто — подходит всем (последнее правило). */
  when: quizWhen,
  result: v.variant('kind', [
    v.strictObject({ kind: v.literal('advice'), ...adviceSchema.entries }),
    v.strictObject({
      kind: v.literal('product'),
      /** Первый видимый, в наличии и не запрещённый excludeIf; нет такого — следующее правило. */
      productIds: items(id),
      /** Фасовка, штук; у товара её нет — фасовка по умолчанию. */
      pack: v.optional(count),
      /** Честная пометка, например «на бороду — не по инструкции». */
      note: v.optional(text),
      reasons: items(text),
    }),
  ]),
});

export const quizSchema = v.strictObject({
  seo: v.strictObject({ title: text, description: text }),
  /** Первый вопрос — вход по ?cel=. */
  questions: items(quizQuestionSchema),
  rules: items(quizRuleSchema),
  /** Добавка галочкой к товару. */
  addons: v.array(v.strictObject({ when: quizWhen, productId: id, checked: v.boolean() })),
  /** Ни одно правило не дало товар (всё скрыто или нет в наличии). */
  fallback: adviceSchema,
});

export type Pack = v.InferOutput<typeof packSchema>;
export type Promo = v.InferOutput<typeof promoSchema>;
export type Messages = v.InferOutput<typeof messagesSchema>;
export type Features = v.InferOutput<typeof featuresSchema>;
export type Block = v.InferOutput<typeof blockSchema>;
export type Collection = v.InferOutput<typeof collectionSchema>;
export type Landing = v.InferOutput<typeof landingSchema>;
export type Home = v.InferOutput<typeof homeSchema>;
export type InfoPage = v.InferOutput<typeof infoPageSchema>;
export type AnalyticsConfig = v.InferOutput<typeof analyticsSchema>;
/** Блок одного вида: `BlockOf<'faq'>`. */
export type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>;
export type Product = v.InferOutput<typeof productSchema>;
export type Quiz = v.InferOutput<typeof quizSchema>;
export type QuizQuestion = v.InferOutput<typeof quizQuestionSchema>;
export type QuizOption = v.InferOutput<typeof quizOptionSchema>;
export type Site = v.InferOutput<typeof siteSchema>;
export type Delivery = v.InferOutput<typeof deliverySchema>;
