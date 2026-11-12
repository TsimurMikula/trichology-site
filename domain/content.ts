// Проверка content/*.json: схемы + связи между файлами, которые схема не видит.
// Возвращает список ошибок (пустой — данные верны). Ошибка в данных роняет сборку.
import * as v from 'valibot';
import { toKopecks } from './pricing';
import {
  analyticsSchema,
  collectionsSchema,
  deliverySchema,
  featuresSchema,
  homeSchema,
  INFO_PATHS,
  landingsSchema,
  messagesSchema,
  pagesSchema,
  productsSchema,
  promosSchema,
  quizSchema,
  siteSchema,
  type AnalyticsConfig,
  type Delivery,
  type Home,
  type InfoPage,
  type Block,
  type Collection,
  type Features,
  type Landing,
  type Messages,
  type Product,
  type Promo,
  type Quiz,
  type Site,
} from './schema';
import { ORDER_VARS, placeholdersIn, textVars } from './text';

export interface ContentInput {
  products: Product[];
  site: Site;
  delivery: Delivery;
  promos: Promo[];
  messages: Messages;
  features: Features;
  landings: Landing[];
  collections: Collection[];
  home: Home;
  pages: InfoPage[];
  analytics: AnalyticsConfig;
  quiz: Quiz;
}

/** Стоп-слова D53: обещания результата и «врач рекомендует». */
const STOP_WORDS: readonly RegExp[] = [
  /гарантир/i,
  /гарантия результата/i,
  /вылеч/i,
  /излеч/i,
  /врач[а-я]* рекоменду/i,
  /клинически доказан/i,
  /100\s*%\s*результат/i,
];

const issuesOf = (prefix: string, result: v.SafeParseResult<v.GenericSchema>): string[] =>
  result.success
    ? []
    : result.issues.map((issue) => {
        const path = [prefix, v.getDotPath(issue)].filter(Boolean).join('.');
        return `${path}: ${issue.message}`;
      });

const walkStrings = (value: unknown, path: string, visit: (text: string, path: string) => void) => {
  if (typeof value === 'string') visit(value, path);
  else if (Array.isArray(value)) {
    value.forEach((item, i) => {
      walkStrings(item, `${path}.${String(i)}`, visit);
    });
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) walkStrings(item, `${path}.${key}`, visit);
  }
};

/** Ошибка на каждый повтор значения: `message` получает повторившееся значение. */
const duplicates = (values: readonly string[], message: (value: string) => string): string[] =>
  values.filter((value, i) => values.indexOf(value) !== i).map(message);

const checkProduct = (p: Product, i: number, products: Product[], site: Site): string[] => {
  const at = `products.${String(i)} (${p.id})`;
  const errors: string[] = [];
  const ids = new Set(products.map((x) => x.id));

  if (!site.sections.some((s) => s.id === p.section)) {
    errors.push(`${at}: раздел «${p.section}» не описан в site.json`);
  }
  for (const similarId of p.similar) {
    if (similarId === p.id) errors.push(`${at}: товар не может быть похож на себя (${similarId})`);
    else if (!ids.has(similarId)) errors.push(`${at}: similar — нет товара «${similarId}»`);
  }
  for (const c of p.components) {
    if (!ids.has(c.productId)) errors.push(`${at}: components — нет товара «${c.productId}»`);
  }
  if (p.kind === 'bundle' && p.components.length === 0) {
    errors.push(`${at}: у набора нет состава (components)`);
  }
  if (p.kind === 'single' && p.components.length > 0) {
    errors.push(`${at}: у одиночного товара не должно быть состава (components)`);
  }

  const defaults = p.packs.filter((pack) => pack.default === true).length;
  if (defaults !== 1) {
    errors.push(`${at}: фасовок по умолчанию ${String(defaults)}, нужна ровно одна`);
  }
  errors.push(
    ...duplicates(
      p.packs.map((pack) => String(pack.units)),
      (units) => `${at}: фасовка units=${units} повторяется`,
    ),
  );
  for (const pack of p.packs) {
    if (pack.price !== undefined && toKopecks(pack.price) > toKopecks(p.price) * pack.units) {
      errors.push(
        `${at}: фасовка ${String(pack.units)} шт. дороже, чем ${String(pack.units)} × ${String(p.price)} — прайс устарел?`,
      );
    }
  }
  return errors;
};

/** Служебные адреса сайта: витрина не может их занять. Новая страница в routes — сюда же. */
const RESERVED_PATHS = [
  '/zakaz',
  '/spasibo',
  '/tovar',
  '/tovary',
  '/podbor',
  '/dostavka-oplata',
  '/vozvrat',
  '/politika',
  '/kontakty',
  '/otzyv',
  '/brend',
  '/stati',
  '/404',
];

/** Товары, на которые ссылается блок. Скрытые не ошибка: страница покажет «Сейчас нет». */
const blockProductIds = (block: Block): string[] => {
  switch (block.type) {
    case 'hero':
      return [block.productId];
    case 'products':
      return block.productIds;
    default:
      return [];
  }
};

/** Блок ссылается на существующие товары и страницы сайта. Скрытый товар не ошибка: страница покажет «Сейчас нет». */
const checkBlocks = (
  blocks: readonly Block[],
  at: string,
  productIds: ReadonlySet<string>,
  pagePaths: ReadonlySet<string>,
): string[] => {
  const errors: string[] = [];
  blocks.forEach((block, j) => {
    for (const productId of blockProductIds(block)) {
      if (!productIds.has(productId)) {
        errors.push(`${at}.blocks.${String(j)}: нет товара «${productId}»`);
      }
    }
    if (block.type === 'links') {
      for (const { path } of block.items) {
        if (!pagePaths.has(path)) errors.push(`${at}.blocks.${String(j)}: нет страницы «${path}»`);
      }
    }
  });
  return errors;
};

/** Страницы, на которые можно ссылаться из блоков (подборки, витрины, каталог, подбор, служебные). */
const linkablePaths = ({ collections, landings }: ContentInput): Set<string> =>
  new Set([
    '/',
    '/tovary',
    '/podbor',
    ...INFO_PATHS,
    ...collections.map((c) => c.path),
    ...landings.map((l) => l.path),
  ]);

const checkLandings = (content: ContentInput): string[] => {
  const { landings, products, site } = content;
  const errors: string[] = [];
  const ids = new Set(products.map((p) => p.id));
  const paths = linkablePaths(content);
  const taken = new Set([...RESERVED_PATHS, ...site.sections.map((s) => s.path)]);
  errors.push(
    ...duplicates(
      landings.map((l) => l.path),
      (path) => `Дубль адреса витрины: ${path}`,
    ),
  );
  landings.forEach((landing, i) => {
    if (taken.has(landing.path)) {
      errors.push(
        `landings.${String(i)}: адрес ${landing.path} занят разделом или служебной страницей`,
      );
    }
    errors.push(...checkBlocks(landing.blocks, `landings.${String(i)}`, ids, paths));
  });
  return errors;
};

/** Главная, служебные страницы, аналитика: товары и ссылки существуют, все четыре служебные страницы на месте. */
const checkSitePages = (content: ContentInput): string[] => {
  const ids = new Set(content.products.map((p) => p.id));
  const paths = linkablePaths(content);
  const errors = checkBlocks(content.home.blocks, 'home', ids, paths);
  content.pages.forEach((page, i) => {
    errors.push(...checkBlocks(page.blocks, `pages.${String(i)}`, ids, paths));
  });
  errors.push(
    ...duplicates(
      content.pages.map((p) => p.path),
      (path) => `Дубль адреса служебной страницы: ${path}`,
    ),
  );
  for (const path of INFO_PATHS) {
    if (!content.pages.some((p) => p.path === path)) errors.push(`pages: нет страницы «${path}»`);
  }
  const { enabled, counterId } = content.analytics.metrika;
  if (enabled && counterId === 0)
    errors.push('analytics.metrika: включена, но нет номера счётчика');
  const { google } = content.analytics;
  if (google.enabled && !/^(G|AW)-[A-Z0-9]+$/.test(google.tagId)) {
    errors.push('analytics.google: включён, но нет номера тега вида G-XXXX или AW-XXXX');
  }
  if (google.conversion !== '' && !/^AW-\d+\/[\w-]+$/.test(google.conversion)) {
    errors.push('analytics.google.conversion: нужна метка вида AW-123456789/AbCdEf');
  }
  return errors;
};

/** Подборки: адреса уникальны и не заняты витриной или служебной страницей (раздел занять можно — это его страница). */
const checkCollections = ({ collections, landings, site }: ContentInput): string[] => {
  const errors: string[] = [];
  const paths = new Set(collections.map((c) => c.path));
  const taken = new Set([...RESERVED_PATHS, ...landings.map((l) => l.path)]);
  const sections = new Set(site.sections.map((s) => s.id));
  errors.push(
    ...duplicates(
      collections.map((c) => c.path),
      (path) => `Дубль адреса подборки: ${path}`,
    ),
  );
  collections.forEach((c, i) => {
    const at = `collections.${String(i)} (${c.path})`;
    if (taken.has(c.path)) errors.push(`${at}: адрес занят витриной или служебной страницей`);
    const nested = c.path.slice(1).includes('/');
    if (!nested && c.parent !== undefined) {
      errors.push(`${at}: у верхней подборки не бывает parent`);
    } else if (nested && (c.parent === undefined || !c.path.startsWith(`${c.parent}/`))) {
      errors.push(
        `${at}: у вложенной подборки parent — верхняя часть её адреса, сейчас «${c.parent ?? 'нет'}»`,
      );
    } else if (c.parent !== undefined && !paths.has(c.parent)) {
      errors.push(`${at}: parent — нет подборки «${c.parent}»`);
    }
    for (const section of c.filter.section ?? []) {
      if (!sections.has(section)) errors.push(`${at}: раздел «${section}» не описан в site.json`);
    }
  });
  return errors;
};

/** Подбор: ссылки на вопросы, варианты, товары и флаги; showIf — только назад; последнее правило — для всех. */
const checkQuiz = ({ quiz, products, features }: ContentInput): string[] => {
  const errors: string[] = [];
  const productIds = new Set(products.map((p) => p.id));
  const options = new Map(quiz.questions.map((q) => [q.id, new Set(q.options.map((o) => o.id))]));
  const checkWhen = (
    when: Readonly<Record<string, readonly string[]>>,
    at: string,
    earlier?: ReadonlySet<string>,
  ) => {
    for (const [q, opts] of Object.entries(when)) {
      const known = options.get(q);
      if (!known) errors.push(`${at}: нет вопроса «${q}»`);
      else if (earlier && !earlier.has(q))
        errors.push(`${at}: showIf — только на более ранний вопрос («${q}»)`);
      for (const o of known ? opts : []) {
        if (!known?.has(o)) errors.push(`${at}: у вопроса «${q}» нет варианта «${o}»`);
      }
    }
  };

  errors.push(
    ...duplicates(
      quiz.questions.map((q) => q.id),
      (id) => `quiz: Дубль вопроса ${id}`,
    ),
  );
  errors.push(
    ...duplicates(
      quiz.rules.map((r) => r.id),
      (id) => `quiz: Дубль правила ${id}`,
    ),
  );
  const earlier = new Set<string>();
  quiz.questions.forEach((q, i) => {
    const at = `quiz.questions.${String(i)} (${q.id})`;
    errors.push(
      ...duplicates(
        q.options.map((o) => o.id),
        (id) => `${at}: Дубль варианта ${id}`,
      ),
    );
    if (q.showIf) checkWhen(q.showIf, at, earlier);
    for (const o of q.options) {
      if (o.feature !== undefined && !(o.feature in features)) {
        errors.push(`${at}: флага «${o.feature}» нет в features.json`);
      }
    }
    earlier.add(q.id);
  });
  quiz.rules.forEach((rule, i) => {
    const at = `quiz.rules.${String(i)} (${rule.id})`;
    checkWhen(rule.when, at);
    if (rule.result.kind === 'product') {
      for (const id of rule.result.productIds) {
        if (!productIds.has(id)) errors.push(`${at}: нет товара «${id}»`);
      }
    }
  });
  const last = quiz.rules.at(-1);
  if (last && Object.keys(last.when).length > 0) {
    errors.push('quiz: последнее правило должно подходить всем (when: {})');
  }
  quiz.addons.forEach((addon, i) => {
    const at = `quiz.addons.${String(i)}`;
    checkWhen(addon.when, at);
    if (!productIds.has(addon.productId)) errors.push(`${at}: нет товара «${addon.productId}»`);
  });
  products.forEach((p, i) => {
    checkWhen(p.excludeIf, `products.${String(i)} (${p.id}).excludeIf`);
  });
  return errors;
};

export const validateContent = (content: ContentInput): string[] => {
  const schemaErrors = [
    ...issuesOf('products', v.safeParse(productsSchema, content.products)),
    ...issuesOf('site', v.safeParse(siteSchema, content.site)),
    ...issuesOf('delivery', v.safeParse(deliverySchema, content.delivery)),
    ...issuesOf('promos', v.safeParse(promosSchema, content.promos)),
    ...issuesOf('messages', v.safeParse(messagesSchema, content.messages)),
    ...issuesOf('features', v.safeParse(featuresSchema, content.features)),
    ...issuesOf('landings', v.safeParse(landingsSchema, content.landings)),
    ...issuesOf('collections', v.safeParse(collectionsSchema, content.collections)),
    ...issuesOf('home', v.safeParse(homeSchema, content.home)),
    ...issuesOf('pages', v.safeParse(pagesSchema, content.pages)),
    ...issuesOf('analytics', v.safeParse(analyticsSchema, content.analytics)),
    ...issuesOf('quiz', v.safeParse(quizSchema, content.quiz)),
  ];
  if (schemaErrors.length > 0) return schemaErrors;

  const { products, site, delivery, promos } = content;
  const errors: string[] = [];

  errors.push(
    ...duplicates(
      products.map((p) => p.id),
      (id) => `Дубль id товара: ${id}`,
    ),
  );
  errors.push(
    ...duplicates(
      products.map((p) => p.slug),
      (slug) => `Дубль slug товара: ${slug}`,
    ),
  );
  errors.push(
    ...duplicates(
      site.sections.map((s) => s.id),
      (id) => `Дубль id раздела в site.json: ${id}`,
    ),
  );
  products.forEach((p, i) => errors.push(...checkProduct(p, i, products, site)));
  errors.push(
    ...checkLandings(content),
    ...checkCollections(content),
    ...checkSitePages(content),
    ...checkQuiz(content),
  );
  errors.push(
    ...duplicates(
      promos.map((p) => p.code),
      (code) => `Дубль промокода: ${code}`,
    ),
  );

  const known = new Set(Object.keys(textVars(delivery)));
  const knownInMessages = new Set([...known, ...ORDER_VARS]);
  walkStrings(content, 'content', (text, path) => {
    for (const word of STOP_WORDS) {
      if (word.test(text)) errors.push(`${path}: стоп-слово D53 (${String(word)})`);
    }
    const allowed = path.startsWith('content.messages.') ? knownInMessages : known;
    for (const name of placeholdersIn(text)) {
      if (!allowed.has(name)) errors.push(`${path}: неизвестная подстановка {${name}}`);
    }
  });
  return errors;
};
