import { describe, expect, it } from 'vitest';
import { collectionView } from './collection';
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
