import { describe, expect, it } from 'vitest';
import { productReviews, ratingSummary } from './rating';

describe('ratingSummary', () => {
  it('до пяти отзывов рейтинг не показываем', () => {
    expect(ratingSummary([5, 5, 5, 5])).toMatchObject({ count: 4, show: false });
  });

  it('с пяти — среднее с одним знаком и запятой', () => {
    const summary = ratingSummary([5, 5, 4, 5, 4, 5]);
    expect(summary).toMatchObject({ count: 6, show: true, label: '4,7' });
  });

  it('без отзывов — ноль и не показываем', () => {
    expect(ratingSummary([])).toMatchObject({ count: 0, show: false });
  });
});

describe('productReviews', () => {
  const review = (productId: string, date: string) => ({
    productId,
    name: 'А',
    rating: 5 as const,
    text: 'текст',
    date,
  });

  it('только этого товара, свежие первыми', () => {
    const all = [
      review('a', '2026-12-01'),
      review('b', '2026-12-05'),
      review('a', '2026-12-09'),
      review('a', '2026-11-20'),
    ];
    expect(productReviews(all, 'a').map((r) => r.date)).toEqual([
      '2026-12-09',
      '2026-12-01',
      '2026-11-20',
    ]);
    expect(productReviews(all, 'нет')).toEqual([]);
  });
});
