import { describe, expect, it } from 'vitest';
import {
  facetView,
  isFilteredAddress,
  parseSelection,
  parseSort,
  selectionParams,
  sortParam,
  sortProducts,
  toggleOption,
  type Facet,
} from './facets';
import type { Product } from './schema';

const product = (id: string, patch: Partial<Product> = {}): Product => ({
  id,
  slug: id,
  kind: 'single',
  section: 'vypadenie',
  type: 'lotion',
  name: id,
  brand: 'A',
  purpose: 'Для волос',
  visible: true,
  inStock: true,
  price: 10,
  priority: 1,
  unitNames: ['шт', 'шт', 'шт'],
  daysPerUnit: null,
  packs: [{ units: 1, default: true }],
  components: [],
  similar: [],
  excludeIf: {},
  images: [{ src: id, alt: id }],
  ...patch,
});

const facets: Facet[] = [
  {
    key: 'tip',
    title: 'Тип',
    options: [
      { id: 'losony', title: 'Лосьоны', filter: { type: ['lotion', 'spray'] } },
      { id: 'shampuni', title: 'Шампуни', filter: { type: ['shampoo'] } },
      { id: 'pribory', title: 'Приборы', filter: { type: ['device'] } },
    ],
  },
  {
    key: 'zadacha',
    title: 'Задача',
    options: [
      { id: 'rost', title: 'Рост', filter: { concern: ['rost'] } },
      { id: 'zhirnaya-kozha', title: 'Жирная кожа', filter: { concern: ['zhirnaya-kozha'] } },
    ],
  },
  {
    key: 'brend',
    title: 'Бренд',
    options: [
      { id: 'a', title: 'A', filter: { brand: ['A'] } },
      { id: 'b', title: 'B', filter: { brand: ['B'] } },
    ],
  },
];

const products = [
  product('l1', { concerns: ['rost'] }),
  product('l2', { brand: 'B', concerns: ['rost', 'zhirnaya-kozha'] }),
  product('s1', { type: 'shampoo', brand: 'B', concerns: ['zhirnaya-kozha'] }),
  product('sp', { type: 'spray' }),
  product('hidden', { type: 'device', visible: false }),
];

const ids = (list: readonly Product[]) => list.map((p) => p.id);
const counts = (view: ReturnType<typeof facetView>, key: string) =>
  Object.fromEntries(
    view.facets
      .find((f) => f.key === key)!
      .options.map((o) => [o.id, [o.count, o.selected, o.disabled]]),
  );

describe('parseSelection — выбор из адреса', () => {
  it('значения через запятую; неизвестные ключи и значения — мимо; порядок — как в фасете', () => {
    expect(
      parseSelection(facets, {
        tip: 'shampuni,xxx,losony',
        brend: 'b',
        utm_source: 'ig',
        zadacha: '',
      }),
    ).toEqual({ tip: ['losony', 'shampuni'], zadacha: [], brend: ['b'] });
  });
  it('пустой адрес — ничего не выбрано', () => {
    expect(parseSelection(facets, {})).toEqual({ tip: [], zadacha: [], brend: [] });
  });
});

describe('selectionParams — выбор в адрес', () => {
  it('выбранное — через запятую, пустой фасет убирает параметр (null)', () => {
    expect(
      selectionParams(facets, { tip: ['losony', 'shampuni'], zadacha: [], brend: [] }),
    ).toEqual({
      tip: 'losony,shampuni',
      zadacha: null,
      brend: null,
    });
  });
  it('туда и обратно — тот же выбор', () => {
    const selection = { tip: ['shampuni'], zadacha: ['rost'], brend: ['a', 'b'] };
    const params = selectionParams(facets, selection);
    expect(parseSelection(facets, params)).toEqual(selection);
  });
});

describe('toggleOption — нажатие на вариант', () => {
  it('добавляет и убирает вариант, не трогая другие фасеты; порядок — как в фасете', () => {
    const one = toggleOption(facets, parseSelection(facets, {}), 'tip', 'shampuni');
    const two = toggleOption(facets, one, 'tip', 'losony');
    expect(two['tip']).toEqual(['losony', 'shampuni']);
    expect(toggleOption(facets, two, 'tip', 'shampuni')).toEqual({
      tip: ['losony'],
      zadacha: [],
      brend: [],
    });
  });
});

describe('facetView — товары и связанные счётчики', () => {
  it('ничего не выбрано: все видимые товары; у варианта — сколько товаров с ним; ноль — неактивен', () => {
    const view = facetView(facets, products, parseSelection(facets, {}));
    expect(ids(view.products)).toEqual(['l1', 'l2', 's1', 'sp']);
    expect(counts(view, 'tip')).toEqual({
      losony: [3, false, false],
      shampuni: [1, false, false],
      pribory: [0, false, true],
    });
    expect(view.chips).toEqual([]);
  });

  it('внутри фасета — «или», между фасетами — «и»', () => {
    const view = facetView(facets, products, {
      tip: ['losony', 'shampuni'],
      zadacha: ['zhirnaya-kozha'],
      brend: [],
    });
    expect(ids(view.products)).toEqual(['l2', 's1']);
  });

  it('счётчик варианта учитывает выбор в других фасетах, но не в своём (мультивыбор)', () => {
    const view = facetView(facets, products, { tip: ['shampuni'], zadacha: [], brend: [] });
    // в своём фасете — как будто выбран только этот вариант среди остальных условий
    expect(counts(view, 'tip')).toEqual({
      losony: [3, false, false],
      shampuni: [1, true, false],
      pribory: [0, false, true],
    });
    // в других — с учётом «Шампуни»
    expect(counts(view, 'zadacha')).toEqual({
      rost: [0, false, true],
      'zhirnaya-kozha': [1, false, false],
    });
    expect(counts(view, 'brend')).toEqual({ a: [0, false, true], b: [1, false, false] });
  });

  it('выбранный вариант с нулём не гаснет — его можно снять', () => {
    const view = facetView(facets, products, { tip: ['shampuni'], zadacha: ['rost'], brend: [] });
    expect(view.products).toEqual([]);
    expect(counts(view, 'zadacha')['rost']).toEqual([0, true, false]);
  });

  it('выбранное — чипами в порядке фасетов', () => {
    const view = facetView(facets, products, { tip: ['losony'], zadacha: [], brend: ['b'] });
    expect(view.chips).toEqual([
      { key: 'tip', id: 'losony', title: 'Лосьоны' },
      { key: 'brend', id: 'b', title: 'B' },
    ]);
  });

  it('вторые объёмы одного средства в сетку не попадают (N100)', () => {
    const view = facetView(
      facets,
      [
        product('m100', { volume: { group: 'm', label: '100 мл' } }),
        product('m200', { volume: { group: 'm', label: '200 мл' } }),
      ],
      parseSelection(facets, {}),
    );
    expect(ids(view.products)).toEqual(['m100']);
    expect(counts(view, 'tip')['losony']).toEqual([1, false, false]);
  });
});

describe('сортировка каталога (тикет 16 п. 2, N120)', () => {
  it('из адреса: deshevle / dorozhe; пусто и неизвестное — «Рекомендуем»', () => {
    expect(parseSort('deshevle')).toBe('deshevle');
    expect(parseSort('dorozhe')).toBe('dorozhe');
    expect(parseSort(null)).toBe('rekomenduem');
    expect(parseSort(undefined)).toBe('rekomenduem');
    expect(parseSort('populyarnye')).toBe('rekomenduem');
  });

  it('в адрес: «Рекомендуем» — без параметра (null), остальное — как есть', () => {
    expect(sortParam('rekomenduem')).toBeNull();
    expect(sortParam('deshevle')).toBe('deshevle');
    expect(parseSort(sortParam('dorozhe'))).toBe('dorozhe');
  });

  const priced = [
    product('b', { price: 30 }),
    product('a', { price: 10 }),
    product('c', { price: 30 }),
    product('d', { price: 20 }),
  ];

  it('«Рекомендуем» — порядок не меняется', () => {
    expect(ids(sortProducts(priced, 'rekomenduem'))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('«Дешевле» и «Дороже» — по цене за 1 упаковку; при равной цене — прежний порядок', () => {
    expect(ids(sortProducts(priced, 'deshevle'))).toEqual(['a', 'd', 'b', 'c']);
    expect(ids(sortProducts(priced, 'dorozhe'))).toEqual(['b', 'c', 'd', 'a']);
  });

  it('исходный список не меняется', () => {
    sortProducts(priced, 'deshevle');
    expect(ids(priced)).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('isFilteredAddress — адрес с фильтром или порядком закрыт от поиска (N127)', () => {
  it('каталог и главная с параметром фильтра или порядка — да', () => {
    expect(isFilteredAddress('/tovary?tip=shampuni')).toBe(true);
    expect(isFilteredAddress('/?sort=deshevle')).toBe(true);
    for (const key of ['zadacha', 'prichina', 'tip', 'brend', 'sort']) {
      expect(isFilteredAddress(`/tovary?utm_source=ig&${key}=x#vverh`), key).toBe(true);
    }
  });

  it('без параметров, с метками рекламы и неизвестными параметрами — нет', () => {
    expect(isFilteredAddress('/tovary')).toBe(false);
    expect(isFilteredAddress('/')).toBe(false);
    expect(isFilteredAddress('/tovary?utm_source=x')).toBe(false);
    expect(isFilteredAddress('/tovary?cvet=zelenyi')).toBe(false);
  });

  it('другие страницы с таким параметром — нет: фильтр есть только в каталоге и на главной', () => {
    expect(isFilteredAddress('/uhod?tip=shampuni')).toBe(false);
  });
});
