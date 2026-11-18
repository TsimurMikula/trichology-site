import { describe, expect, it } from 'vitest';
import { featuredFirst, featuredIds } from './featured';

const product = (id: string) => ({ id });

describe('featuredIds: акцент на товарах (N107)', () => {
  it('акцент включён (1) — товары из списка', () => {
    expect([...featuredIds({ on: 1, label: 'Рекомендуем', productIds: ['a', 'b'] })]).toEqual([
      'a',
      'b',
    ]);
  });

  it('акцент выключен (0) — пусто: ни блока, ни меток, ни порядка', () => {
    expect(featuredIds({ on: 0, label: 'Рекомендуем', productIds: ['a', 'b'] }).size).toBe(0);
  });
});

describe('featuredFirst: товары акцента — первыми', () => {
  it('товары акцента вперёд, порядок внутри обеих частей — как был', () => {
    const items = ['x', 'b', 'y', 'a', 'z'].map(product);
    expect(featuredFirst(items, new Set(['a', 'b'])).map((p) => p.id)).toEqual([
      'b',
      'a',
      'x',
      'y',
      'z',
    ]);
  });

  it('без акцента — порядок не меняется', () => {
    const items = ['x', 'b', 'a'].map(product);
    expect(featuredFirst(items, new Set()).map((p) => p.id)).toEqual(['x', 'b', 'a']);
  });
});
