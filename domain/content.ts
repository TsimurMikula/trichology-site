// Проверка content/*.json: схемы + связи между файлами, которые схема не видит.
// Возвращает список ошибок (пустой — данные верны). Ошибка в данных роняет сборку.
import * as v from 'valibot';
import { toKopecks } from './pricing';
import {
  deliverySchema,
  featuresSchema,
  landingsSchema,
  messagesSchema,
  productsSchema,
  promosSchema,
  siteSchema,
  type Delivery,
  type Block,
  type Features,
  type Landing,
  type Messages,
  type Product,
  type Promo,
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

const duplicates = (values: readonly string[]): string[] =>
  values.filter((value, i) => values.indexOf(value) !== i);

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
  for (const units of duplicates(p.packs.map((pack) => String(pack.units)))) {
    errors.push(`${at}: фасовка units=${units} повторяется`);
  }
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
export const blockProductIds = (block: Block): string[] => {
  switch (block.type) {
    case 'hero':
      return [block.productId];
    case 'products':
      return block.productIds;
    default:
      return [];
  }
};

const checkLandings = (landings: Landing[], products: Product[], site: Site): string[] => {
  const errors: string[] = [];
  const ids = new Set(products.map((p) => p.id));
  const taken = new Set([...RESERVED_PATHS, ...site.sections.map((s) => s.path)]);
  for (const path of duplicates(landings.map((l) => l.path))) {
    errors.push(`Дубль адреса витрины: ${path}`);
  }
  landings.forEach((landing, i) => {
    if (taken.has(landing.path)) {
      errors.push(
        `landings.${String(i)}: адрес ${landing.path} занят разделом или служебной страницей`,
      );
    }
    landing.blocks.forEach((block, j) => {
      for (const productId of blockProductIds(block)) {
        if (!ids.has(productId)) {
          errors.push(`landings.${String(i)}.blocks.${String(j)}: нет товара «${productId}»`);
        }
      }
    });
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
  ];
  if (schemaErrors.length > 0) return schemaErrors;

  const { products, site, delivery, promos } = content;
  const errors: string[] = [];

  for (const id of duplicates(products.map((p) => p.id))) errors.push(`Дубль id товара: ${id}`);
  for (const slug of duplicates(products.map((p) => p.slug))) {
    errors.push(`Дубль slug товара: ${slug}`);
  }
  for (const id of duplicates(site.sections.map((s) => s.id))) {
    errors.push(`Дубль id раздела в site.json: ${id}`);
  }
  products.forEach((p, i) => errors.push(...checkProduct(p, i, products, site)));
  errors.push(...checkLandings(content.landings, products, site));
  for (const code of duplicates(promos.map((p) => p.code))) errors.push(`Дубль промокода: ${code}`);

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
