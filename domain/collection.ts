// Подборка: какие товары в неё входят, попадёт ли она в поиск и какие страницы предложить рядом.
import type { Collection, Product } from './schema';

/** Сколько видимых товаров нужно, чтобы подборка попала в индекс. */
export const MIN_PRODUCTS_FOR_INDEX = 2;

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

const matches = (collection: Collection, product: Product): boolean => {
  const { section, type } = collection.filter;
  return (
    product.visible &&
    (section === undefined || section.includes(product.section)) &&
    (type === undefined || type.includes(product.type))
  );
};

export const collectionView = (
  collection: Collection,
  products: readonly Product[],
  collections: readonly Collection[],
): CollectionView => {
  const own = products.filter((product) => matches(collection, product));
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
