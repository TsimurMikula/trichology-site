import { describe, expect, it } from 'vitest';
import { catalogGroups, collectionView, gridProducts, volumeOptions } from './collection';
import type { Collection, Product } from './schema';

const product = (id: string, patch: Partial<Product> = {}): Product => ({
  id,
  slug: id,
  kind: 'single',
  section: 'vypadenie',
  type: 'lotion',
  name: id,
  brand: 'Бренд',
  purpose: 'Для волос',
  visible: true,
  inStock: true,
  price: 10,
  unitNames: ['шт', 'шт', 'шт'],
  daysPerUnit: null,
  packs: [{ units: 1, default: true }],
  components: [],
  similar: [],
  excludeIf: {},
  sections: [],
  faq: [],
  images: [{ src: id, alt: id }],
  seo: { title: id, description: id },
  ...patch,
});

const collection = (path: string, patch: Partial<Collection> = {}): Collection => ({
  path,
  filter: { section: ['vypadenie'] },
  h1: path,
  intro: 'Вступление',
  text: 'Текст подборки',
  faq: [],
  seo: { title: path, description: path },
  ...patch,
});

const all = [
  collection('/protiv-vypadeniya'),
  collection('/protiv-vypadeniya/syvorotki', {
    parent: '/protiv-vypadeniya',
    filter: { section: ['vypadenie'], type: ['serum', 'ampoules'] },
  }),
  collection('/protiv-vypadeniya/losony', {
    parent: '/protiv-vypadeniya',
    filter: { type: ['lotion'] },
  }),
  collection('/dlya-rosta', { filter: { section: ['rost'] } }),
];
const [root, serums, lotions, growth] = all as [Collection, Collection, Collection, Collection];

const catalog = [
  product('lotion-a'),
  product('lotion-b'),
  product('serum-a', { type: 'serum' }),
  product('minox', { section: 'rost', type: 'minoxidil' }),
];

describe('collectionView: отбор товаров', () => {
  it('берёт товары по разделу и типу, в порядке файла', () => {
    expect(collectionView(root, catalog, all).products.map((p) => p.id)).toEqual([
      'lotion-a',
      'lotion-b',
      'serum-a',
    ]);
    expect(collectionView(serums, catalog, all).products.map((p) => p.id)).toEqual(['serum-a']);
  });

  it('условие по типу без раздела берёт товары любого раздела', () => {
    const mixed = [...catalog, product('lotion-c', { section: 'uhod' })];
    expect(collectionView(lotions, mixed, all).products.map((p) => p.id)).toEqual([
      'lotion-a',
      'lotion-b',
      'lotion-c',
    ]);
  });

  it('скрытые товары в подборку не попадают, товар «нет в наличии» — попадает', () => {
    const view = collectionView(
      root,
      [product('a', { visible: false }), product('b', { inStock: false })],
      all,
    );
    expect(view.products.map((p) => p.id)).toEqual(['b']);
  });
});

describe('collectionView: индексация', () => {
  it('2 товара и текст — в индекс', () => {
    expect(collectionView(root, catalog, all).noindex).toBe(false);
  });

  it('меньше 2 товаров — noindex, но страница есть', () => {
    const view = collectionView(serums, catalog, all);
    expect(view.products).toHaveLength(1);
    expect(view.noindex).toBe(true);
    expect(view.empty).toBe(false);
  });

  it('нет текста — noindex, даже если товаров много', () => {
    const view = collectionView({ ...root, text: undefined }, catalog, all);
    expect(view.products).toHaveLength(3);
    expect(view.noindex).toBe(true);
  });

  it('0 товаров — «пусто» и noindex', () => {
    const view = collectionView(growth, [product('a', { visible: false })], all);
    expect(view.products).toEqual([]);
    expect(view.empty).toBe(true);
    expect(view.noindex).toBe(true);
  });
});

describe('collectionView: соседние подборки', () => {
  it('у верхней: свои вложенные, затем другие верхние', () => {
    const view = collectionView(root, catalog, all);
    expect(view.related.map((c) => c.path)).toEqual([
      '/protiv-vypadeniya/syvorotki',
      '/protiv-vypadeniya/losony',
      '/dlya-rosta',
    ]);
  });

  it('у вложенной: родитель, затем соседи', () => {
    const view = collectionView(serums, catalog, all);
    expect(view.related.map((c) => c.path)).toEqual([
      '/protiv-vypadeniya',
      '/protiv-vypadeniya/losony',
    ]);
  });

  it('подборки без видимых товаров в соседи не попадают; саму себя не предлагаем', () => {
    const view = collectionView(
      root,
      [product('lotion-a'), product('serum-a', { type: 'serum' })],
      all,
    );
    expect(view.related.map((c) => c.path)).toEqual([
      '/protiv-vypadeniya/syvorotki',
      '/protiv-vypadeniya/losony',
    ]);
    expect(view.related.some((c) => c.path === root.path)).toBe(false);
  });

  it('у пустой подборки соседи есть — «Сейчас нет» не тупик', () => {
    const view = collectionView(growth, catalog.slice(0, 2), all);
    expect(view.empty).toBe(true);
    expect(view.related.map((c) => c.path)).toEqual(['/protiv-vypadeniya']);
  });
});

describe('объёмы одного товара (N100)', () => {
  const v100 = product('act-100', { volume: { group: 'act', label: '100 мл' } });
  const v200 = product('act-200', { volume: { group: 'act', label: '200 мл' } });
  const other = product('lotion-z');

  it('в сетке — первый видимый объём группы, остальные товары как были', () => {
    expect(gridProducts([v200, other, v100]).map((p) => p.id)).toEqual(['act-200', 'lotion-z']);
  });

  it('первый объём скрыт — в сетке следующий', () => {
    expect(gridProducts([{ ...v200, visible: false }, v100]).map((p) => p.id)).toEqual(['act-100']);
  });

  it('подборка показывает один объём группы', () => {
    expect(collectionView(root, [v100, v200], all).products.map((p) => p.id)).toEqual(['act-100']);
  });

  it('выбор объёма: видимые товары группы в порядке файла, текущий отмечен', () => {
    expect(volumeOptions(v100, [v200, other, v100])).toEqual([
      { label: '200 мл', slug: 'act-200', current: false },
      { label: '100 мл', slug: 'act-100', current: true },
    ]);
  });

  it('один объём в группе или без группы — выбора нет', () => {
    expect(volumeOptions(v100, [v100, other])).toEqual([]);
    expect(volumeOptions(other, [v100, v200, other])).toEqual([]);
  });

  it('скрытый объём в выборе не показываем', () => {
    expect(volumeOptions(v100, [v100, { ...v200, visible: false }])).toEqual([]);
  });
});

describe('catalogGroups: каталог по группам-подборкам (N101)', () => {
  const lotions = collection('/l', { filter: { type: ['lotion', 'spray'] }, short: 'Лосьоны' });
  const shampoos = collection('/s', { filter: { type: ['shampoo'] } });
  const ttg = collection('/b', { filter: { brand: ['TTG'] } });
  const items = [
    product('lotion', { brand: 'TTG' }),
    product('spray', { type: 'spray' }),
    product('shampoo', { type: 'shampoo', brand: 'TTG' }),
    product('mask', { type: 'mask' }),
    product('hidden', { visible: false }),
  ];

  it('каждый видимый товар — в первой подходящей группе, порядок групп — как в списке; название — short или h1', () => {
    const groups = catalogGroups(['/l', '/s'], [lotions, shampoos, ttg], items);
    expect(groups.map((g) => [g.title, g.products.map((p) => p.id)])).toEqual([
      ['Лосьоны', ['lotion', 'spray']],
      ['/s', ['shampoo']],
      ['Другое', ['mask']],
    ]);
  });

  it('товар без группы — в «Другое» в конце; пустые группы не показываем', () => {
    const groups = catalogGroups(
      ['/s', '/l'],
      [lotions, shampoos],
      [product('mask', { type: 'mask' }), product('shampoo', { type: 'shampoo' })],
    );
    expect(groups.map((g) => [g.title, g.products.map((p) => p.id)])).toEqual([
      ['/s', ['shampoo']],
      ['Другое', ['mask']],
    ]);
  });

  it('условие по бренду', () => {
    expect(collectionView(ttg, items, [ttg]).products.map((p) => p.id)).toEqual([
      'lotion',
      'shampoo',
    ]);
  });
});
