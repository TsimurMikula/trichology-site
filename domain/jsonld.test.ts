import { describe, expect, it } from 'vitest';
import { itemListJsonLd } from './jsonld';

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
