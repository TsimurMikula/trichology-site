// Проверка content/*.json: схемы + связи между файлами, которые схема не видит.
// Возвращает список ошибок (пустой — данные верны). Ошибка в данных роняет сборку.
import * as v from 'valibot';
import { collectionView, gridProducts, matchesFilter } from './collection';
import { splitLink } from './links';
import { toKopecks } from './pricing';
import {
  analyticsSchema,
  cardSchema,
  facetsSchema,
  collectionsSchema,
  deliverySchema,
  featuresSchema,
  H1_BLOCKS,
  homeSchema,
  INFO_PATHS,
  landingsSchema,
  messagesSchema,
  pagesSchema,
  productsSchema,
  productTextsSchema,
  promosSchema,
  quizSchema,
  reviewsSchema,
  siteSchema,
  type AnalyticsConfig,
  type Card,
  type Facet,
  type Delivery,
  type Home,
  type Block,
  type BlockOf,
  type Collection,
  type Features,
  type NavLink,
  type Page,
  type Messages,
  type Product,
  type ProductTexts,
  type Promo,
  type Quiz,
  type Review,
  type Site,
} from './schema';
import { ORDER_VARS, placeholdersIn, textVars } from './text';

export interface ContentInput {
  products: Product[];
  /** Тексты карточек: id товара → `content/product-texts/<id>.json` (ADR 0009). */
  texts: Record<string, ProductTexts>;
  site: Site;
  delivery: Delivery;
  promos: Promo[];
  messages: Messages;
  features: Features;
  /** Витрины под рекламу и служебные страницы — одна схема, два файла. */
  landings: Page[];
  collections: Collection[];
  home: Home;
  pages: Page[];
  analytics: AnalyticsConfig;
  quiz: Quiz;
  card: Card;
  /** Фильтры каталога (N105). */
  facets: Facet[];
  /** Одобренные отзывы (тикет 11). */
  reviews: Review[];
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

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
  for (const togetherId of p.together ?? []) {
    if (togetherId === p.id) errors.push(`${at}: together — товар не может идти вместе с собой`);
    else if (!ids.has(togetherId)) errors.push(`${at}: together — нет товара «${togetherId}»`);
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

  if (p.volume) {
    const { group, label } = p.volume;
    const earlier = products.slice(0, i).filter((x) => x.volume?.group === group);
    if (earlier.some((x) => x.volume?.label === label)) {
      errors.push(`${at}: объём «${label}» в группе «${group}» повторяется`);
    }
    if (earlier.some((x) => x.type !== p.type)) {
      errors.push(`${at}: в группе «${group}» товары разного типа — объёмы одного средства`);
    }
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

/** Отзывы: товар существует; отзыв не из будущего не проверяем — дату ставит друг при переносе. */
const checkReviews = ({ reviews, products }: ContentInput): string[] => {
  const ids = new Set(products.map((p) => p.id));
  return reviews
    .filter((r) => !ids.has(r.productId))
    .map((r, i) => `reviews[${String(i)}] (${r.name}): нет товара «${r.productId}»`);
};

/** Файл текстов карточки для сообщений об ошибках — его и правят. */
export const textsFile = (id: string): string => `product-texts/${id}.json`;

/** Тексты карточек: ровно один файл на товар (ADR 0009), срок результата — только общим графиком. */
const checkTexts = ({ products, texts }: ContentInput): string[] => {
  const ids = new Set(products.map((p) => p.id));
  const errors = products
    .filter((p) => !Object.hasOwn(texts, p.id))
    .map((p) => `${textsFile(p.id)}: нет текстов карточки товара «${p.id}»`);
  for (const [id, item] of Object.entries(texts)) {
    if (!ids.has(id)) errors.push(`${textsFile(id)}: нет товара с таким id в products.json`);
    if (item.sections.some((part) => part.id === 'result')) {
      errors.push(
        `${textsFile(id)}: «Когда ждать результат» — один график card.json → course, раздел result не нужен`,
      );
    }
  }
  return errors;
};

/** Адреса страниц-кода: страница из блоков и подборка не могут их занять. Новая страница в routes — сюда же. */
const RESERVED_PATHS = [
  '/zakaz',
  '/spasibo',
  '/tovar',
  '/tovary',
  '/podbor',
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
    case 'timeline':
      return block.productId === undefined ? [] : [block.productId];
    default:
      return [];
  }
};

/** Страницы из блоков с местом в данных («landings.0», «pages.2») — для сообщений об ошибках. */
const blockPages = ({ landings, pages }: ContentInput): { page: Page; at: string }[] => [
  ...landings.map((page, i) => ({ page, at: `landings.${String(i)}` })),
  ...pages.map((page, i) => ({ page, at: `pages.${String(i)}` })),
];

/** Куда можно сослаться из блока, меню и подвала: адреса страниц и якоря на них. */
interface Links {
  paths: ReadonlySet<string>;
  anchors: ReadonlyMap<string, ReadonlySet<string>>;
}

const anchorsOf = (blocks: readonly Block[]): string[] =>
  blocks.flatMap((block) => (block.anchor === undefined ? [] : [block.anchor]));

const linksOf = (content: ContentInput): Links => {
  const all = [...content.landings, ...content.pages];
  return {
    paths: new Set([
      '/',
      '/tovary',
      '/podbor',
      ...content.collections.map((c) => c.path),
      ...all.map((p) => p.path),
      ...content.products.filter((p) => p.visible).map((p) => `/tovar/${p.slug}`),
    ]),
    anchors: new Map([
      ['/', new Set(anchorsOf(content.home.blocks))],
      ...all.map((p): [string, Set<string>] => [p.path, new Set(anchorsOf(p.blocks))]),
    ]),
  };
};

/** Что не так со ссылкой «/путь» или «/путь#якорь»; null — ссылка верна. */
const linkProblem = (href: string, links: Links): string | null => {
  const { path, fragment: anchor } = splitLink(href);
  if (!links.paths.has(path)) return `нет страницы «${path}»`;
  if (anchor !== undefined && links.anchors.get(path)?.has(anchor) !== true) {
    return `на странице «${path}» нет якоря «${anchor}»`;
  }
  return null;
};

/**
 * Блоки страницы: товары и ссылки существуют, якоря не повторяются,
 * h1 ровно один — поле h1 страницы или первый блок из H1_BLOCKS.
 */
interface BlockContext {
  productIds: ReadonlySet<string>;
  links: Links;
  /** Вопрос 1 подбора — с ним сверяются чипы. */
  firstQuestion: Quiz['questions'][number] | undefined;
}

const blockContext = (content: ContentInput): BlockContext => ({
  productIds: new Set(content.products.map((p) => p.id)),
  links: linksOf(content),
  firstQuestion: content.quiz.questions[0],
});

/** Чипы = вопрос 1 подбора: тот же текст, варианты, подписи и флаги — иначе человек не узнает вопрос в подборе. */
const checkQuizChips = (
  block: BlockOf<'quizChips'>,
  where: string,
  first: BlockContext['firstQuestion'],
): string[] => {
  if (!first) return [`${where}: в подборе нет вопросов`];
  const errors: string[] = [];
  if (block.title !== first.text) {
    errors.push(`${where}: заголовок «${block.title}» ≠ вопросу 1 подбора «${first.text}»`);
  }
  block.items.forEach((item, k) => {
    const at = `${where}.items.${String(k)}`;
    const option = first.options.find((o) => o.id === item.cel);
    if (!option) {
      errors.push(`${at}: в вопросе 1 подбора нет варианта «${item.cel}» — ?cel= не примет`);
      return;
    }
    if (item.label !== option.label || item.hint !== option.hint) {
      errors.push(`${at}: подпись и пояснение — как у варианта «${option.id}» в подборе`);
    }
    if (item.feature !== option.feature) {
      errors.push(
        `${at}: флаг — как у варианта «${option.id}» в подборе (${option.feature ?? 'без флага'})`,
      );
    }
  });
  return errors;
};

const checkBlocks = (
  blocks: readonly Block[],
  at: string,
  ctx: BlockContext,
  hasH1Field: boolean,
): string[] => {
  const errors: string[] = [];
  const linkErrors = (where: string, paths: readonly string[]) => {
    for (const path of paths) {
      const problem = linkProblem(path, ctx.links);
      if (problem) errors.push(`${where}: ${problem}`);
    }
  };
  blocks.forEach((block, j) => {
    const where = `${at}.blocks.${String(j)}`;
    for (const productId of blockProductIds(block)) {
      if (!ctx.productIds.has(productId)) errors.push(`${where}: нет товара «${productId}»`);
    }
    if (block.type === 'links')
      linkErrors(
        where,
        block.items.map((item) => item.path),
      );
    if (block.type === 'intro') linkErrors(where, [block.action.path]);
    if (block.type === 'quizChips') {
      errors.push(...checkQuizChips(block, where, ctx.firstQuestion));
    }
    if (j > 0 && H1_BLOCKS.includes(block.type)) {
      errors.push(`${where}: ${block.type} — только первым блоком (он даёт странице h1)`);
    }
  });
  const first = blocks[0];
  const firstGivesH1 = first !== undefined && H1_BLOCKS.includes(first.type);
  if (hasH1Field && firstGivesH1) {
    errors.push(`${at}: два источника h1 — поле h1 и блок ${first.type}; оставьте одно`);
  } else if (!hasH1Field && !firstGivesH1) {
    errors.push(`${at}: нет h1 — нужно поле h1 или первым блок ${H1_BLOCKS.join(' / ')}`);
  }
  errors.push(...duplicates(anchorsOf(blocks), (anchor) => `${at}: якорь «${anchor}» повторяется`));
  return errors;
};

/** Страницы из блоков (landings.json + pages.json): адреса, блоки, «/_» только закрытые, служебные на месте. */
const checkPages = (content: ContentInput): string[] => {
  const { site } = content;
  const errors: string[] = [];
  const ctx = blockContext(content);
  const taken = new Set([...RESERVED_PATHS, ...site.sections.map((s) => s.path)]);
  const all = blockPages(content);
  errors.push(
    ...duplicates(
      all.map(({ page }) => page.path),
      (path) => `Дубль адреса страницы: ${path}`,
    ),
  );
  for (const { page, at } of all) {
    if (taken.has(page.path)) {
      errors.push(`${at}: адрес ${page.path} занят разделом или страницей-кодом`);
    }
    if (page.path.startsWith('/_') && page.noindex !== true) {
      errors.push(`${at}: адрес на «/_» — только с noindex: true`);
    }
    errors.push(...checkBlocks(page.blocks, at, ctx, page.h1 !== undefined));
  }
  for (const path of INFO_PATHS) {
    if (!content.pages.some((p) => p.path === path)) errors.push(`pages: нет страницы «${path}»`);
  }
  return errors;
};

/**
 * Меню и подвал (site.json → nav): ссылки и якоря существуют, закрытых страниц нет, служебные — в подвале,
 * подборок без товаров нет (N61: тупик «Сейчас нет в продаже»; подвал — в стартовом коде, сам их не скрывает).
 */
const checkNav = (content: ContentInput): string[] => {
  const { header, footer } = content.site.nav;
  const links = linksOf(content);
  const closed = new Set(
    [...content.landings, ...content.pages].filter((p) => p.noindex === true).map((p) => p.path),
  );
  const empty = new Set(
    content.collections
      .filter((c) => collectionView(c, content.products, content.collections).empty)
      .map((c) => c.path),
  );
  const errors: string[] = [];
  const check = (link: NavLink, at: string) => {
    const { path } = splitLink(link.path);
    const problem = linkProblem(link.path, links);
    if (problem) errors.push(`${at}: ${problem}`);
    else if (closed.has(path)) {
      errors.push(`${at}: «${path}» закрыта от поиска — в меню и подвале её быть не должно`);
    } else if (empty.has(path)) {
      errors.push(
        `${at}: в подборке «${path}» нет товаров — уберите ссылку или верните товар в продажу`,
      );
    }
  };
  header.forEach((link, i) => {
    check(link, `site.nav.header.${String(i)}`);
  });
  footer.forEach((group, i) => {
    group.links.forEach((link, j) => {
      check(link, `site.nav.footer.${String(i)}.links.${String(j)}`);
    });
  });
  const inFooter = new Set(footer.flatMap((g) => g.links.map((l) => l.path)));
  for (const path of INFO_PATHS) {
    if (!inFooter.has(path)) {
      errors.push(`site.nav.footer: нет ссылки на «${path}» — служебные страницы обязательны`);
    }
  }
  return errors;
};

/** Акцент (N107): товары списка существуют и видны — иначе блок «Рекомендуем» и метка врут. */
const checkFeatured = ({ site, products }: ContentInput): string[] =>
  site.featured.productIds.flatMap((id) => {
    const product = products.find((p) => p.id === id);
    if (!product) return [`site.featured: нет товара «${id}»`];
    return product.visible ? [] : [`site.featured: товар «${id}» скрыт — уберите из списка`];
  });

/** Главная и аналитика: товары и ссылки главной существуют, номера счётчиков заполнены. */
const checkHomeAndAnalytics = (content: ContentInput): string[] => {
  const errors = [
    ...checkFeatured(content),
    ...checkBlocks(content.home.blocks, 'home', blockContext(content), false),
  ];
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

/** Подборки: адреса уникальны и не заняты страницей из блоков или страницей-кодом (раздел занять можно — это его страница). */
const checkCollections = ({
  collections,
  landings,
  pages,
  site,
  products,
}: ContentInput): string[] => {
  const errors: string[] = [];
  const brands = new Set(products.map((p) => p.brand));
  const paths = new Set(collections.map((c) => c.path));
  const taken = new Set([...RESERVED_PATHS, ...[...landings, ...pages].map((p) => p.path)]);
  const sections = new Set(site.sections.map((s) => s.id));
  errors.push(
    ...duplicates(
      collections.map((c) => c.path),
      (path) => `Дубль адреса подборки: ${path}`,
    ),
  );
  collections.forEach((c, i) => {
    const at = `collections.${String(i)} (${c.path})`;
    if (taken.has(c.path))
      errors.push(`${at}: адрес занят страницей из блоков или страницей-кодом`);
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
    for (const brand of c.filter.brand ?? []) {
      if (!brands.has(brand)) errors.push(`${at}: бренда «${brand}» нет ни у одного товара`);
    }
  });
  // Бренд с ≥ 2 видимыми товарами получает свою страницу (задача 14); с одним — только карточка
  const countByBrand = new Map<string, number>();
  for (const p of products.filter((x) => x.visible)) {
    countByBrand.set(p.brand, (countByBrand.get(p.brand) ?? 0) + 1);
  }
  const withPage = new Set(collections.flatMap((c) => c.filter.brand ?? []));
  for (const [brand, count] of countByBrand) {
    if (count >= 2 && !withPage.has(brand)) {
      errors.push(`бренд «${brand}»: ${String(count)} товара, нет подборки`);
    }
  }
  const { groups, links } = site.catalog;
  for (const path of [...groups, ...links.flatMap((f) => f.paths)]) {
    if (!paths.has(path)) errors.push(`site.catalog: нет подборки «${path}»`);
  }
  return errors;
};

/** Фильтры каталога (N105): ключи и варианты без повторов, у каждого варианта есть товар, задачи товаров описаны. */
const checkFacets = (facets: readonly Facet[], products: readonly Product[]): string[] => {
  const grid = gridProducts(products);
  const concerns = new Set(facets.flatMap((f) => f.options.flatMap((o) => o.filter.concern ?? [])));
  return [
    ...duplicates(
      facets.map((f) => f.key),
      (key) => `facets: ключ фильтра «${key}» повторяется`,
    ),
    ...facets.flatMap((facet) => [
      ...duplicates(
        facet.options.map((o) => o.id),
        (id) => `facets (${facet.key}): вариант «${id}» повторяется`,
      ),
      ...facet.options
        .filter((o) => !grid.some((p) => matchesFilter(o.filter, p)))
        .map((o) => `facets (${facet.key}): вариант «${o.id}» — ни одного товара`),
    ]),
    ...products.flatMap((p) =>
      (p.concerns ?? [])
        .filter((c) => !concerns.has(c))
        .map((c) => `products (${p.id}): задача «${c}» — нет варианта фильтра в facets.json`),
    ),
  ];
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
    for (const id of rule.result.productIds ?? []) {
      if (!productIds.has(id)) errors.push(`${at}: нет товара «${id}»`);
    }
    if (rule.result.kind === 'product') {
      const fit = rule.result.productIds;
      for (const id of rule.result.best ?? []) {
        if (!fit.includes(id)) errors.push(`${at}: best «${id}» — не из productIds правила`);
      }
    }
  });
  quiz.boosts.forEach((boost, i) => {
    const at = `quiz.boosts.${String(i)}`;
    checkWhen(boost.when, at);
    for (const id of boost.productIds) {
      if (!productIds.has(id)) errors.push(`${at}: нет товара «${id}»`);
    }
  });
  for (const id of Object.keys(quiz.productReasons)) {
    if (!productIds.has(id)) errors.push(`quiz.productReasons: нет товара «${id}»`);
  }
  if (quiz.pregnancyIf) checkWhen(quiz.pregnancyIf, 'quiz.pregnancyIf');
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
    ...Object.entries(content.texts).flatMap(([id, item]) =>
      issuesOf(textsFile(id), v.safeParse(productTextsSchema, item)),
    ),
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
    ...issuesOf('card', v.safeParse(cardSchema, content.card)),
    ...issuesOf('facets', v.safeParse(facetsSchema, content.facets)),
    ...issuesOf('reviews', v.safeParse(reviewsSchema, content.reviews)),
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
    ...checkTexts(content),
    ...checkPages(content),
    ...checkNav(content),
    ...checkCollections(content),
    ...checkFacets(content.facets, content.products),
    ...checkReviews(content),
    ...checkHomeAndAnalytics(content),
    ...checkQuiz(content),
  );
  errors.push(
    ...duplicates(
      promos.map((p) => p.code),
      (code) => `Дубль промокода: ${code}`,
    ),
  );

  const known = new Set(Object.keys(textVars(delivery, site.name)));
  const handwritten = new RegExp(`—\\s*${escapeRegExp(site.name)}$|«${escapeRegExp(site.name)}»`);
  const knownInMessages = new Set([...known, ...ORDER_VARS]);
  walkStrings(content, 'content', (text, path) => {
    for (const word of STOP_WORDS) {
      if (word.test(text)) errors.push(`${path}: стоп-слово D53 (${String(word)})`);
    }
    if (path !== 'content.site.name' && handwritten.test(text)) {
      errors.push(`${path}: название «${site.name}» вписано руками, пишите {shop}`);
    }
    const allowed = path.startsWith('content.messages.') ? knownInMessages : known;
    for (const name of placeholdersIn(text)) {
      if (!allowed.has(name)) errors.push(`${path}: неизвестная подстановка {${name}}`);
    }
  });
  return errors;
};
