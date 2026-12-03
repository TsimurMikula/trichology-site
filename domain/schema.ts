// Схемы данных content/*.json (Valibot). Типы — из схем. Каждая задача добавляет схему своего файла.
// Выполняемый код схем нужен только проверке (validateContent, тесты); сайт берёт отсюда типы.
import * as v from 'valibot';

const text = v.pipe(v.string(), v.trim(), v.nonEmpty('пустая строка'));
const id = v.pipe(text, v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'латиница, цифры и дефисы'));
const key = v.pipe(text, v.regex(/^[a-zA-Z][a-zA-Z0-9]*$/, 'латиница и цифры'));
const money = v.pipe(v.number(), v.minValue(0.01, 'цена должна быть больше нуля'));
const count = v.pipe(v.number(), v.integer(), v.minValue(1));
const days = v.pipe(v.number(), v.integer(), v.minValue(0));
const seo = v.strictObject({ title: text, description: text });
const qa = v.strictObject({ q: text, a: text });
const titledText = v.strictObject({ title: text, text });
const items = <T extends v.GenericSchema>(item: T) => v.pipe(v.array(item), v.minLength(1));
/** id вопроса и варианта подбора: только латиница и цифры — «-», «_» и «.» заняты в ?o=. */
const quizId = v.pipe(text, v.regex(/^[a-z0-9]+$/, 'только латиница и цифры'));
const slashPath = v.pipe(text, v.startsWith('/'));

/** Типы товара: подборки фильтруют по ним; подсказка «лучше вместе с лосьоном» — по card.json → together.hint.types. */
export const PRODUCT_TYPES = [
  'lotion',
  'serum',
  'ampoules',
  'shampoo',
  'mask',
  'spray',
  'gel',
  'cream',
  'device',
  'minoxidil',
  'roller',
] as const;

/**
 * Условие отбора товаров — у подборки и у варианта фильтра каталога (N105): все заданные поля совпадают,
 * внутри поля — любое из значений.
 */
const productFilterSchema = v.pipe(
  v.strictObject({
    section: v.optional(v.pipe(v.array(id), v.minLength(1))),
    type: v.optional(v.pipe(v.array(v.picklist(PRODUCT_TYPES)), v.minLength(1))),
    /** Бренд товара как в `products.json → brand` (подборки брендов, N101). */
    brand: v.optional(v.pipe(v.array(text), v.minLength(1))),
    /** Задача товара (`products.json → concerns`, N105): хоть одна из перечисленных. */
    concern: v.optional(v.pipe(v.array(id), v.minLength(1))),
  }),
  v.check(
    (f) =>
      f.section !== undefined ||
      f.type !== undefined ||
      f.brand !== undefined ||
      f.concern !== undefined,
    'условие отбора пустое',
  ),
);

/**
 * Фильтры каталога и блока «Все товары» на главной (`content/facets.json`, N105): ключ — параметр адреса
 * (`?tip=losony,shampuni`), вариант — id в адресе, название и условие отбора. Внутри фильтра — «или», между — «и».
 * Отдельным файлом, не в site.json: нужны только сетке с фильтрами, а site.json входит в стартовый код всех страниц.
 */
export const facetsSchema = items(
  v.strictObject({
    key: id,
    title: text,
    /** На телефоне группа раскрыта сразу (N107); остальные свёрнуты, пока в них ничего не выбрано. */
    open: v.optional(v.boolean()),
    /** Компьютер (N127): в колонке видны первые `after` вариантов и выбранные, остальные — под кнопкой `label`. */
    fold: v.optional(v.strictObject({ after: count, label: text })),
    options: items(v.strictObject({ id, title: text, filter: productFilterSchema })),
  }),
);

const packSchema = v.strictObject({
  units: count,
  price: v.optional(money), // нет — штуки × цена
  default: v.optional(v.boolean()),
  gift: v.optional(text),
});

const productSchema = v.strictObject({
  id,
  slug: id,
  kind: v.picklist(['single', 'bundle']),
  section: id,
  type: v.picklist(PRODUCT_TYPES),
  name: text,
  brand: text,
  purpose: text,
  /** Метка в сетке «тип · объём» — «Лосьон · 100 мл» (N59); одна, не список тегов. */
  tag: v.optional(text),
  /**
   * Задачи — для фильтра «Задача» каталога (N105): только то, что пишет производитель в «Кому подходит»
   * («для роста», «при жирной коже головы»); id — из вариантов фильтра в `site.json → catalog.facets`.
   */
  concerns: v.optional(v.array(id)),
  visible: v.boolean(),
  inStock: v.boolean(),
  /** Берём у поставщика после заказа (N94). С N107 всё в наличии: поле хранится для учёта, на сайте не показывается и на срок не влияет. */
  onOrder: v.optional(v.boolean()),
  /**
   * Несколько объёмов одного средства (N100): каждый объём — свой товар; товары с одной `group`
   * в карточке переключаются строкой «Объём: 100 мл · 200 мл», в сетке — только первый видимый.
   */
  volume: v.optional(v.strictObject({ group: id, label: text })),
  price: money,
  unitNames: v.tuple([text, text, text]), // 1 флакон, 2 флакона, 5 флаконов
  unitAcc: v.optional(text), // «за 1 упаковку» — если винительный падеж не совпадает с unitNames[0]
  daysPerUnit: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1))),
  packs: v.pipe(v.array(packSchema), v.minLength(1)),
  components: v.array(v.strictObject({ productId: id, units: count })),
  similar: v.array(id),
  excludeIf: v.record(v.string(), v.array(v.string())),
  /** «Можно при беременности» — только если так пишет производитель; нет — подбор беременным и кормящим не предложит (N115). */
  pregnancySafe: v.optional(v.boolean()),
  /** «Можно при кормлении грудью» — отдельная метка (N115): у производителей пишут о беременности и ГВ по-разному. */
  lactationSafe: v.optional(v.boolean()),
  /** Наша выгода (N114): 1 — выгоднее; подбор ставит запасные по ней. Цены закупки сюда не кладём. */
  priority: v.picklist([1, 2, 3]),
  /** «Применяют вместе»: в итоге подбора — галочкой под предложенным товаром, по умолчанию снята (N58). */
  together: v.optional(v.array(id)),
  /**
   * Под графиком курса — особенность этого средства («в первые недели волосы могут выпадать сильнее»).
   * Здесь, а не в текстах карточки: короткая и нужна сразу — подбору, витринам и главной (ADR 0009).
   */
  courseNote: v.optional(text),
  images: v.pipe(v.array(v.strictObject({ src: id, alt: text })), v.minLength(1)),
});

export const productsSchema = v.array(productSchema);

/**
 * Одобренные отзывы — `content/reviews.json` (тикет 11). Только настоящие (D51): друг переносит их
 * из сообщения в Telegram готовой строкой. На карточке — от трёх у товара, рейтинг — от пяти.
 */
export const reviewsSchema = v.array(
  v.strictObject({
    productId: id,
    name: text,
    city: v.optional(text),
    rating: v.picklist([1, 2, 3, 4, 5]),
    /** Сколько недель пользуется — «Пользуется 8 недель». */
    weeks: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(104))),
    text,
    /** Дата отзыва, ГГГГ-ММ-ДД. */
    date: v.pipe(text, v.isoDate()),
  }),
);

/**
 * Тексты карточки — `content/product-texts/<id товара>.json` (ADR 0009): секции, вопросы, SEO.
 * Отдельно от products.json, чтобы список товаров в JS сетки, подбора и заказа не рос с текстами.
 */
export const productTextsSchema = v.strictObject({
  seo,
  /** Секции карточки: «Кому подходит», «Как применять», «Состав»… Срок результата — не здесь, а общий график card.json → course. */
  sections: v.array(v.strictObject({ id: key, title: text, text })),
  faq: v.array(qa),
});

/** Ссылка на страницу сайта: адрес от корня, можно с якорем — «/#kak-zakazat». */
const linkSchema = v.strictObject({ title: text, path: slashPath });

export const siteSchema = v.strictObject({
  name: text,
  domain: v.pipe(
    text,
    v.url(),
    v.regex(/^https:\/\/[^/]+$/, 'домен с https:// и без «/» на конце'),
  ),
  /** О магазине одной строкой — в подвале, рядом со строкой оплаты. */
  about: text,
  sections: v.array(v.strictObject({ id, title: text, path: slashPath })),
  payLine: text,
  /** Метки у товаров с pregnancySafe / lactationSafe — в сетке и на карточке (N58, N115); здесь, а не в card.json: сетка есть и в подборе. */
  pregnancySafeLabel: text,
  lactationSafeLabel: text,
  /**
   * Акцент на товарах (N107): `on` 1 — блок `featured` на главной, метка `label` в каталоге и подборе, первыми в каталоге;
   * 0 — ничего этого, товары как все. `productIds` — состав (видимые товары, проверяет validateContent).
   */
  featured: v.strictObject({
    on: v.picklist([0, 1]),
    label: text,
    productIds: items(id),
  }),
  /** Плитка внутри сетки каталога и подборок: «Не знаете, с чего начать?» → подбор (N59). */
  quizHint: v.strictObject({ title: text, text, action: text }),
  /** Страница /tovary: все товары и цены. */
  catalog: v.strictObject({
    h1: text,
    intro: text,
    seo,
    /** Группы страницы по порядку — адреса подборок (по типу); товар — в первой подходящей (N101). */
    groups: v.pipe(v.array(slashPath), v.minLength(1)),
    /** Ссылки на подборки под товарами (разделы и бренды): поиску и тем, кто ищет страницу бренда. */
    links: v.array(
      v.strictObject({ title: text, paths: v.pipe(v.array(slashPath), v.minLength(1)) }),
    ),
  }),
  /** Публичный ключ Turnstile (сайт). Секрет — только в секретах Worker. */
  turnstileSiteKey: text,
  /**
   * Контакты магазина: «Вопрос по заказу» (карточка, заказ, «Спасибо», подвал, /kontakty) и кнопка Telegram,
   * если сайт не принял заказ (ADR 0004). Пустая строка — ещё не заполнено: показываем только заполненное.
   */
  contacts: v.strictObject({
    /** Ник Telegram без «@». */
    telegram: text,
    /** Номер Viber «+375…» или пусто. */
    viber: v.string(),
    phone: v.string(),
    hours: v.string(),
    requisites: v.string(),
  }),
  /**
   * Меню в шапке и подвал: ссылки на страницы сайта («/tovary», «/#kak-zakazat»).
   * validateContent проверяет, что страница и якорь есть; служебные страницы обязаны быть в подвале.
   */
  nav: v.strictObject({
    header: v.array(linkSchema),
    footer: v.array(
      v.strictObject({ title: text, links: v.pipe(v.array(linkSchema), v.minLength(1)) }),
    ),
  }),
});

/**
 * Общее для карточек товара (content/card.json; грузится только карточкой и блоком курса, не стартовым кодом).
 */
export const cardSchema = v.strictObject({
  /** Три строки доверия у кнопки «Заказать» (класс .checks). */
  trust: v.pipe(v.array(titledText), v.minLength(1), v.maxLength(3)),
  /**
   * Как идёт курс по месяцам — один график для главной (блок timeline без items) и карточки
   * («Когда ждать результат»): тексты не спорят (7r-15-ux). Сроки — со словами «обычно» (D53).
   */
  course: v.strictObject({
    items: items(v.strictObject({ when: text, text })),
    note: v.optional(text),
  }),
  /** Разделы товара (`sections[].id`), которые итог подбора показывает до покупки (N60): «Кому подходит», «Как применять». */
  quizSections: v.array(key),
  /**
   * «Применяют вместе» на карточке — товары из `together` (лосьон ↔ шампунь своей линии).
   * `hint` — строка под «для чего» у шампуней и масок (N98): «Лучше вместе с лосьоном».
   */
  together: v.strictObject({
    title: text,
    hint: v.strictObject({ types: items(v.picklist(PRODUCT_TYPES)), text, action: text }),
  }),
});

export const deliverySchema = v.pipe(
  v.strictObject({
    carrier: text,
    price: v.pipe(v.number(), v.minValue(0)),
    freeFrom: v.pipe(v.number(), v.minValue(0)),
    /** «до бесплатной ещё N BYN» — только когда до порога не больше стольких BYN (N61) */
    nudgeWithin: v.pipe(v.number(), v.minValue(0)),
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
const promoCode = v.pipe(
  text,
  v.regex(/^[A-Z0-9]{2,20}$/, 'код: 2–20 заглавных латинских букв и цифр'),
);

const promoSchema = v.strictObject({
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
  /** Сайт не принял заказ (503): покупатель отправляет этот текст магазину в Telegram. */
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
  /** Выбор отделения Белпочты по городу в `/zakaz` (тикет 13): список — `belpost-offices.json`. */
  officePicker: v.boolean(),
});

const blockTitle = v.optional(text);

/** Тон блока: фон и цвета текста переопределяет обёртка в block-list (`data-tone`); блок о тонах не знает. */
export const TONES = ['soft', 'dark'] as const;

/** Поля любого блока: тон и якорь (`id` для ссылок «/#kak-zakazat», уникален на странице). */
const blockBase = {
  tone: v.optional(v.picklist(TONES)),
  anchor: v.optional(id),
};

/**
 * Блоки страниц (главная, landings.json, pages.json). Строгие: лишнее поле или неизвестный вид роняют сборку.
 * Новый вид блока — компонент в ui/blocks/ и схема здесь.
 */
const blockSchema = v.variant('type', [
  /**
   * Первый экран-проблема (главная): заголовок, кнопка, строки доверия, фото 4:5 (scripts/images.ts берёт photo.src).
   * Даёт странице h1 — только первым; на телефоне кнопка после первого экрана прилипает к низу (block-list).
   */
  v.strictObject({
    type: v.literal('intro'),
    ...blockBase,
    headline: text,
    text: v.optional(text),
    action: linkSchema,
    checks: v.pipe(v.array(titledText), v.minLength(1), v.maxLength(3)),
    photo: v.optional(v.strictObject({ src: id, alt: v.string() })),
  }),
  /**
   * Первый вопрос подбора чипами: ссылки `/podbor?cel=…&ot=…` (без скриптов).
   * Заголовок, варианты, подписи и флаги — как у вопроса 1 в quiz.json (validateContent); quiz.json сюда не тянем — это JS главной.
   */
  v.strictObject({
    type: v.literal('quizChips'),
    ...blockBase,
    title: text,
    text: v.optional(text),
    items: items(
      v.strictObject({
        cel: quizId,
        label: text,
        hint: v.optional(text),
        feature: v.optional(key),
      }),
    ),
  }),
  /** Первый экран с товаром; даёт странице h1 — только первым блоком. */
  v.strictObject({
    type: v.literal('hero'),
    ...blockBase,
    headline: text,
    text: v.optional(text),
    productId: id,
  }),
  v.strictObject({
    type: v.literal('products'),
    ...blockBase,
    title: blockTitle,
    productIds: items(id),
  }),
  /**
   * Товары акцента (N107): состав и переключатель — `site.json → featured`, здесь только заголовок и подзаголовок.
   * Акцент выключен — блока нет совсем.
   */
  v.strictObject({
    type: v.literal('featured'),
    ...blockBase,
    title: text,
    text: v.optional(text),
  }),
  v.strictObject({
    type: v.literal('steps'),
    ...blockBase,
    title: blockTitle,
    items: items(titledText),
  }),
  v.strictObject({
    type: v.literal('timeline'),
    ...blockBase,
    title: blockTitle,
    text: v.optional(text),
    /** Нет — общий график курса из card.json → course (главная и карточка не спорят). */
    items: v.optional(items(v.strictObject({ when: text, text }))),
    /** «Сроки примерные…» — под линией; нет — из card.json → course. */
    note: v.optional(text),
    /** «Кому это может не помочь»: честно, вместо обещаний (D53). */
    caution: v.optional(v.strictObject({ title: text, items: items(text) })),
    /** Товар витрины: под графиком — его особенность курса (`courseNote`), как на карточке (N61). */
    productId: v.optional(id),
  }),
  v.strictObject({
    type: v.literal('why'),
    ...blockBase,
    title: blockTitle,
    items: items(titledText),
  }),
  v.strictObject({
    type: v.literal('faq'),
    ...blockBase,
    title: blockTitle,
    items: items(qa),
  }),
  v.strictObject({ type: v.literal('text'), ...blockBase, title: blockTitle, text }),
  /** Ссылки на другие страницы сайта: списком или плитками. */
  v.strictObject({
    type: v.literal('links'),
    ...blockBase,
    title: blockTitle,
    layout: v.optional(v.picklist(['list', 'tiles'])),
    items: items(linkSchema),
  }),
  /** Контакты магазина из site.json → contacts: Telegram, Viber, телефон, часы, реквизиты. */
  v.strictObject({ type: v.literal('contacts'), ...blockBase, title: blockTitle }),
  /**
   * Все товары с фильтрами каталога (N105) — на главной под товарами фокуса. Код и сетка грузятся,
   * когда блок подходит к экрану (`@defer`): стартовый JS страницы не растёт.
   */
  v.strictObject({ type: v.literal('catalog'), ...blockBase, title: blockTitle }),
]);

/** Блоки, которые дают странице h1: только первым и только если у страницы нет поля h1. */
export const H1_BLOCKS: readonly Block['type'][] = ['intro', 'hero'];

/**
 * Страница из блоков — витрина под рекламу (landings.json) или служебная (pages.json): схема одна.
 * Адрес — один уровень; «/_…» — только закрытые от поиска (/_bloki). h1 — поле или первый блок hero.
 */
const pageSchema = v.strictObject({
  path: v.pipe(
    text,
    v.regex(/^\/_?[a-z0-9]+(?:-[a-z0-9]+)*$/, 'адрес вида /boroda: латиница, один уровень'),
  ),
  /** Заголовок страницы с крошками; нет — h1 даёт первый блок hero. */
  h1: v.optional(text),
  seo,
  /** Закрыта от поиска: не в sitemap, в HTML — noindex. */
  noindex: v.optional(v.boolean()),
  blocks: v.pipe(v.array(blockSchema), v.minLength(1)),
});

export const pagesSchema = v.array(pageSchema);
/** Витрины под рекламу — те же страницы; файл отдельный, чтобы другу было проще. */
export const landingsSchema = pagesSchema;

/** Главная: блоки те же, что у страниц; своя схема — JSON-LD Organization и `kol`. */
export const homeSchema = v.strictObject({
  seo,
  blocks: v.pipe(v.array(blockSchema), v.minLength(1)),
});

/** Служебные страницы — обязательны в pages.json и в подвале (на них ведёт строка согласия). */
export const INFO_PATHS = ['/dostavka-oplata', '/vozvrat', '/politika', '/kontakty'] as const;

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
const collectionSchema = v.strictObject({
  path: v.pipe(
    text,
    v.regex(
      new RegExp(`^/${slugPart}(?:/${slugPart})?$`),
      'адрес вида /dlya-rosta или /protiv-vypadeniya/syvorotki',
    ),
  ),
  /** Страница уровнем выше: хлебные крошки и «соседние подборки». */
  parent: v.optional(v.pipe(text, v.regex(new RegExp(`^/${slugPart}$`), 'адрес вида /dlya-rosta'))),
  filter: productFilterSchema,
  h1: text,
  /** Короткое название — в чипах и заголовках групп каталога («Шампуни»); нет — h1. */
  short: v.optional(text),
  intro: text,
  /** Без текста подборка не попадает в индекс. */
  text: v.optional(text),
  faq: v.array(qa),
  seo,
});

export const collectionsSchema = v.array(collectionSchema);

/** Условие: { вопрос: [варианты] } — все вопросы совпадают, внутри — любой из вариантов. */
const quizWhen = v.record(quizId, v.pipe(v.array(quizId), v.minLength(1)));

const quizOptionSchema = v.strictObject({
  id: quizId,
  label: text,
  hint: v.optional(text),
  /** Для «Вы ответили: …». */
  summary: text,
  /** Флаг из features.json: выключен — варианта нет. */
  feature: v.optional(key),
});

const quizQuestionSchema = v.strictObject({
  id: quizId,
  text,
  /** «Зачем спрашиваем». */
  why: text,
  /** Показать, только если ответы на более ранние вопросы такие. */
  showIf: v.optional(quizWhen),
  options: v.pipe(v.array(quizOptionSchema), v.minLength(2)),
});

/** Итог без товара: честный совет и ссылка на каталог. */
const adviceSchema = titledText;

/** Совет из правила: честный текст и что можно сейчас — товары (N51); доступные покажет подбор, нет — каталог. */
const ruleAdviceSchema = v.strictObject({
  kind: v.literal('advice'),
  ...adviceSchema.entries,
  productIds: v.optional(items(id)),
});

const quizRuleSchema = v.strictObject({
  id,
  /** Пусто — подходит всем (последнее правило). */
  when: quizWhen,
  result: v.variant('kind', [
    ruleAdviceSchema,
    v.strictObject({
      kind: v.literal('product'),
      /**
       * Подходящие товары (N115): в итог — только видимые, в наличии и не запрещённые excludeIf; нет таких — следующее правило.
       * Главный — больше баллов (boosts, best) → фокус → приоритет → этот порядок.
       */
      productIds: items(id),
      /** Лучше всего подходят под это правило — ещё балл. */
      best: v.optional(items(id)),
      /** Итог известен, как только правило совпало: дальше не спрашиваем (беременность, ГВ). */
      stop: v.optional(v.literal(true)),
      /** Фасовка, штук; у товара её нет — фасовка по умолчанию. */
      pack: v.optional(count),
      /** Честная пометка, например «на бороду — не по инструкции». */
      note: v.optional(text),
      reasons: items(text),
    }),
  ]),
});

export const quizSchema = v.strictObject({
  seo,
  /** Первый вопрос — вход по ?cel=. */
  questions: items(quizQuestionSchema),
  rules: items(quizRuleSchema),
  /** Баллы: товар правила из списка получает балл, если ответы совпали (N115). */
  boosts: v.array(v.strictObject({ when: quizWhen, productIds: items(id) })),
  /** «Почему начать с него» у главного — 1–2 факта из инструкции, после строки правила (N114). */
  productReasons: v.record(id, v.pipe(v.array(text), v.minLength(1), v.maxLength(2))),
  /** Добавка галочкой к товару; заменяет товар того же типа из «Применяют вместе». */
  addons: v.array(v.strictObject({ when: quizWhen, productId: id, checked: v.boolean() })),
  /** Ответы «беременность или кормление»: тогда — только товары с pregnancySafe (и в советах, и в правилах с товаром). */
  pregnancyIf: v.optional(quizWhen),
  /** Над товарами совета: «решение о применении принимаете вы…» (N51). */
  adviceNote: text,
  /** Под итогом: «Подбор — по инструкциям производителя, это не диагноз». */
  disclaimer: text,
  /** Ни одно правило не дало товар (всё скрыто или нет в наличии). */
  fallback: adviceSchema,
});

export type Pack = v.InferOutput<typeof packSchema>;
export type Promo = v.InferOutput<typeof promoSchema>;
export type Messages = v.InferOutput<typeof messagesSchema>;
export type Features = v.InferOutput<typeof featuresSchema>;
export type Block = v.InferOutput<typeof blockSchema>;
export type Collection = v.InferOutput<typeof collectionSchema>;
export type ProductFilter = v.InferOutput<typeof productFilterSchema>;
export type Facet = v.InferOutput<typeof facetsSchema>[number];
export type Page = v.InferOutput<typeof pageSchema>;
export type NavLink = v.InferOutput<typeof linkSchema>;
export type Home = v.InferOutput<typeof homeSchema>;
export type AnalyticsConfig = v.InferOutput<typeof analyticsSchema>;
/** Блок одного вида: `BlockOf<'faq'>`. */
export type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>;
export type Product = v.InferOutput<typeof productSchema>;
export type Review = v.InferOutput<typeof reviewsSchema>[number];
export type ProductTexts = v.InferOutput<typeof productTextsSchema>;
export type Quiz = v.InferOutput<typeof quizSchema>;
export type QuizQuestion = v.InferOutput<typeof quizQuestionSchema>;
export type QuizOption = v.InferOutput<typeof quizOptionSchema>;
export type Site = v.InferOutput<typeof siteSchema>;
export type Card = v.InferOutput<typeof cardSchema>;
export type Delivery = v.InferOutput<typeof deliverySchema>;
