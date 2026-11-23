import { describe, expect, it } from 'vitest';
import { itemListJsonLd, organizationJsonLd, productJsonLd } from './jsonld';
import type { Product } from './schema';

describe('organizationJsonLd', () => {
  it('магазин: название и сайт; телефон — только если заполнен', () => {
    const site = { domain: 'https://example.by', name: 'Магазин' };
    expect(organizationJsonLd(site, '')).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Магазин',
      url: 'https://example.by',
    });
    expect(organizationJsonLd(site, '+375 29 123-45-67')).toMatchObject({
      telephone: '+375 29 123-45-67',
    });
  });
});

describe('itemListJsonLd', () => {
  it('список товаров подборки: позиции с 1, абсолютные адреса', () => {
    const ld = itemListJsonLd({ domain: 'https://example.by' }, [
      { name: 'Лосьон', path: '/tovar/losyon' },
      { name: 'Сыворотка', path: '/tovar/syvorotka' },
    ]);
    expect(ld['@type']).toBe('ItemList');
    expect(ld.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Лосьон', url: 'https://example.by/tovar/losyon' },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Сыворотка',
        url: 'https://example.by/tovar/syvorotka',
      },
    ]);
  });
});

describe('productJsonLd: рейтинг', () => {
  const product = {
    id: 'x',
    name: 'Лосьон',
    brand: 'Бренд',
    price: 95,
    visible: true,
    inStock: true,
    images: [{ src: 'x', alt: 'x' }],
  } as unknown as Product;
  const site = { domain: 'https://example.by' };
  const ld = (ratings?: number[]) =>
    productJsonLd(product, site, '/tovar/x', 'Описание', ratings) as Record<string, unknown>;

  it('без отзывов и до пяти — рейтинга нет (меньше выглядит подделкой)', () => {
    expect(ld()).not.toHaveProperty('aggregateRating');
    expect(ld([5, 5, 5, 5])).not.toHaveProperty('aggregateRating');
  });

  it('с пяти отзывов — среднее с точкой и число отзывов', () => {
    expect(ld([5, 5, 4, 5, 4, 5])['aggregateRating']).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '4.7',
      reviewCount: 6,
      bestRating: '5',
    });
  });
});
