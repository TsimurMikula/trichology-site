import { describe, expect, it } from 'vitest';
import { itemListJsonLd, organizationJsonLd } from './jsonld';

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
