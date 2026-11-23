// Отзывы на сайте: какие показывать и когда считать рейтинг. Без valibot — уходит и в стартовый код (разметка главной).
import type { Review } from './schema';

/** Рейтинг на сайте — только от стольких отзывов: меньше выглядит подделкой (N27). */
export const MIN_FOR_RATING = 5;

/** Отзывы одного товара, свежие первыми. На карточке их показываем от `MIN_FOR_CARD` — один-два выглядят подделкой. */
export const MIN_FOR_CARD = 3;
export const productReviews = (reviews: readonly Review[], productId: string): Review[] =>
  reviews.filter((r) => r.productId === productId).sort((a, b) => b.date.localeCompare(a.date));

export interface RatingSummary {
  count: number;
  average: number;
  /** «4,7» — среднее с одним знаком и запятой. */
  label: string;
  /** false, пока отзывов меньше `MIN_FOR_RATING`. */
  show: boolean;
}

export const ratingSummary = (ratings: readonly number[]): RatingSummary => {
  const count = ratings.length;
  const average = count === 0 ? 0 : ratings.reduce((sum, r) => sum + r, 0) / count;
  return {
    count,
    average,
    label: average.toFixed(1).replace('.', ','),
    show: count >= MIN_FOR_RATING,
  };
};
