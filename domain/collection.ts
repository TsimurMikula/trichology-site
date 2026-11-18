// Подборка: какие товары в неё входят, попадёт ли она в поиск и какие страницы предложить рядом.
import type { Collection, Product, ProductFilter } from './schema';

/** Сколько видимых товаров нужно, чтобы подборка попала в индекс. */
const MIN_PRODUCTS_FOR_INDEX = 2;

export interface CollectionView {
  /** Видимые товары, подходящие под условие, в порядке файла. */
  products: Product[];
  /** Пусто: страница есть, но показывает «Сейчас нет» и соседние подборки. */
  empty: boolean;
  /** Закрыта от поиска: мало товаров или нет текста. */
  noindex: boolean;
  /** Родитель, вложенные и соседние подборки, в которых есть что показать. */
  related: Collection[];
}

/** Товар подходит под условие (подборка, вариант фильтра каталога): все заданные поля совпадают. */
export const matchesFilter = (filter: ProductFilter, product: Product): boolean => {
  const { section, type, brand, concern } = filter;
  return (
    (section === undefined || section.includes(product.section)) &&
    (type === undefined || type.includes(product.type)) &&
    (brand === undefined || brand.includes(product.brand)) &&
    (concern === undefined || concern.some((c) => product.concerns?.includes(c) === true))
  );
};

const matches = (collection: Collection, product: Product): boolean =>
  product.visible && matchesFilter(collection.filter, product);

/**
 * Товары для сетки (каталог, подборки): видимые; из объёмов одного средства — только первый (N100),
 * остальные — переключателем объёма в карточке.
 */
export const gridProducts = <T extends Product>(products: readonly T[]): T[] => {
  const seen = new Set<string>();
  return products.filter((product) => {
    if (!product.visible) return false;
    const group = product.volume?.group;
    if (group === undefined) return true;
    if (seen.has(group)) return false;
    seen.add(group);
    return true;
  });
};

export interface VolumeOption {
  label: string;
  slug: string;
  current: boolean;
}

/** «Объём: 100 мл · 200 мл» в карточке: видимые товары той же группы в порядке файла; один объём — пусто. */
export const volumeOptions = (product: Product, products: readonly Product[]): VolumeOption[] => {
  const group = product.volume?.group;
  if (group === undefined) return [];
  const options = products.flatMap((p) =>
    p.volume?.group === group && (p.visible || p.id === product.id)
      ? [{ label: p.volume.label, slug: p.slug, current: p.id === product.id }]
      : [],
  );
  return options.length > 1 ? options : [];
};

export const collectionView = (
  collection: Collection,
  products: readonly Product[],
  collections: readonly Collection[],
): CollectionView => {
  const own = gridProducts(products.filter((product) => matches(collection, product)));
  const others = collections.filter((c) => c.path !== collection.path);
  const parent = others.filter((c) => c.path === collection.parent);
  const children = others.filter((c) => c.parent === collection.path);
  const siblings = others.filter((c) => c.parent === collection.parent);
  const related = [...parent, ...children, ...siblings].filter((c) =>
    products.some((product) => matches(c, product)),
  );
  return {
    products: own,
    empty: own.length === 0,
    noindex: own.length < MIN_PRODUCTS_FOR_INDEX || collection.text === undefined,
    related,
  };
};

export interface CatalogGroup {
  title: string;
  products: Product[];
}

/** Название подборки в чипах и заголовках каталога: `short` («Шампуни») или h1. */
export const collectionTitle = (collection: Collection): string =>
  collection.short ?? collection.h1;

/**
 * Каталог /tovary по группам (N101): группы — подборки из `site.json → catalog.groups` в их порядке,
 * товар — в первой подходящей; не попавшие никуда — «Другое» в конце; пустые группы не показываем.
 */
export const catalogGroups = (
  paths: readonly string[],
  collections: readonly Collection[],
  products: readonly Product[],
): CatalogGroup[] => {
  const grid = gridProducts(products);
  const groups = paths.flatMap((path) => {
    const found = collections.find((c) => c.path === path);
    return found
      ? [{ collection: found, title: collectionTitle(found), products: [] as Product[] }]
      : [];
  });
  const other: Product[] = [];
  for (const product of grid) {
    const group = groups.find((g) => matches(g.collection, product));
    (group ? group.products : other).push(product);
  }
  return [
    ...groups.map(({ title, products: items }) => ({ title, products: items })),
    ...(other.length > 0 ? [{ title: 'Другое', products: other }] : []),
  ].filter((g) => g.products.length > 0);
};
