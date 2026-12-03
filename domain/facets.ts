// Фильтры каталога (N105, ADR 0010): выбор из адреса и обратно, отбор товаров и связанные счётчики.
// Одни и те же на /tovary и в блоке «Все товары» главной; компонент только рисует `facetView`.
import { gridProducts, matchesFilter } from './collection';
import type { Facet, Product } from './schema';

export type { Facet };

/** Выбор: ключ фильтра → id выбранных вариантов в порядке фильтра. Есть ключ у каждого фильтра. */
export type FacetSelection = Readonly<Record<string, readonly string[]>>;

export interface FacetOptionView {
  id: string;
  title: string;
  /** Сколько товаров покажем, если вариант выбран вместе с выбором в других фильтрах. */
  count: number;
  selected: boolean;
  /** Ноль товаров и не выбран — серый, не нажимается (не скрыт: видно, что такое бывает). */
  disabled: boolean;
}

export interface FacetView {
  /** Товары сетки под выбор (видимые, первый объём, N100) в порядке файла. */
  products: Product[];
  facets: { key: string; title: string; options: FacetOptionView[] }[];
  /** Выбранное — чипами с крестиком над сеткой, в порядке фильтров. */
  chips: { key: string; id: string; title: string }[];
}

/** Разбор адреса `?tip=losony,shampuni&brend=fabao`: неизвестные ключи и значения — мимо, повторы — один раз. */
export const parseSelection = (
  facets: readonly Facet[],
  params: Readonly<Record<string, string | null | undefined>>,
): FacetSelection =>
  Object.fromEntries(
    facets.map((facet) => {
      const asked = new Set((params[facet.key] ?? '').split(','));
      return [facet.key, facet.options.filter((o) => asked.has(o.id)).map((o) => o.id)];
    }),
  );

/** Выбор → параметры адреса; пустой фильтр — null (параметр убирается). */
export const selectionParams = (
  facets: readonly Facet[],
  selection: FacetSelection,
): Record<string, string | null> =>
  Object.fromEntries(
    facets.map((facet) => {
      const ids = selection[facet.key] ?? [];
      return [facet.key, ids.length > 0 ? ids.join(',') : null];
    }),
  );

/** Нажатие на вариант: был — убираем, не было — добавляем; порядок — как в фильтре. */
export const toggleOption = (
  facets: readonly Facet[],
  selection: FacetSelection,
  key: string,
  id: string,
): FacetSelection =>
  Object.fromEntries(
    facets.map((facet) => {
      const ids = selection[facet.key] ?? [];
      if (facet.key !== key) return [facet.key, ids];
      const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      return [facet.key, facet.options.filter((o) => next.includes(o.id)).map((o) => o.id)];
    }),
  );

/**
 * Порядок каталога (тикет 16 п. 2, N120): «Рекомендуем» — как в данных (группы по типу, товары акцента первыми),
 * «Дешевле» / «Дороже» — по цене за 1 упаковку. «Популярные» не пишем — продаж ещё нет (N107).
 */
export type SortOrder = 'rekomenduem' | 'deshevle' | 'dorozhe';

/** `?sort=` из адреса; пусто и неизвестное — «Рекомендуем». */
export const parseSort = (value: string | null | undefined): SortOrder =>
  value === 'deshevle' || value === 'dorozhe' ? value : 'rekomenduem';

/** Порядок → параметр адреса; «Рекомендуем» — без параметра (null). */
export const sortParam = (sort: SortOrder): string | null => (sort === 'rekomenduem' ? null : sort);

/** Новый список по порядку; при равной цене — прежний порядок (сортировка устойчивая). */
export const sortProducts = <T extends Pick<Product, 'price'>>(
  products: readonly T[],
  sort: SortOrder,
): T[] =>
  sort === 'rekomenduem'
    ? [...products]
    : [...products].sort((a, b) => (sort === 'deshevle' ? a.price - b.price : b.price - a.price));

/** Товар проходит фильтр: ничего не выбрано — да; иначе подходит хоть под один выбранный вариант. */
const passes = (facet: Facet, ids: readonly string[], product: Product): boolean =>
  ids.length === 0 ||
  facet.options.some((o) => ids.includes(o.id) && matchesFilter(o.filter, product));

/**
 * Что показать: товары под выбор и у каждого варианта — сколько товаров будет с ним.
 * Счётчик варианта учитывает выбор в других фильтрах, но не в своём (внутри фильтра — «или»).
 */
export const facetView = (
  facets: readonly Facet[],
  products: readonly Product[],
  selection: FacetSelection,
): FacetView => {
  const grid = gridProducts(products);
  const picked = (facet: Facet) => selection[facet.key] ?? [];
  const passOthers = (except: Facet, product: Product) =>
    facets.every((f) => f === except || passes(f, picked(f), product));

  return {
    products: grid.filter((product) => facets.every((f) => passes(f, picked(f), product))),
    facets: facets.map((facet) => {
      const base = grid.filter((product) => passOthers(facet, product));
      return {
        key: facet.key,
        title: facet.title,
        options: facet.options.map((option) => {
          const count = base.filter((product) => matchesFilter(option.filter, product)).length;
          const selected = picked(facet).includes(option.id);
          return {
            id: option.id,
            title: option.title,
            count,
            selected,
            disabled: count === 0 && !selected,
          };
        }),
      };
    }),
    chips: facets.flatMap((facet) =>
      facet.options
        .filter((o) => picked(facet).includes(o.id))
        .map((o) => ({ key: facet.key, id: o.id, title: o.title })),
    ),
  };
};

const FILTERED_PATHS: ReadonlySet<string> = new Set(['/', '/tovary']);
/** Ключи фильтров `content/facets.json` и порядка. */
const FILTER_PARAMS: ReadonlySet<string> = new Set(['zadacha', 'prichina', 'tip', 'brend', 'sort']);

/**
 * Адрес каталога или главной с фильтром или порядком — закрыт от поиска (N127): дубли страницы без параметров.
 * Одно правило для заголовка Worker и `<meta robots>`; метки рекламы и неизвестные параметры не считаются.
 */
export const isFilteredAddress = (url: string): boolean => {
  const [address = ''] = url.split('#');
  const [path = '', query = ''] = address.split('?');
  return (
    FILTERED_PATHS.has(path) &&
    query.split('&').some((pair) => FILTER_PARAMS.has(pair.split('=')[0] ?? ''))
  );
};
