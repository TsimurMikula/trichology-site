// Одобренные отзывы из content/reviews.json (тикет 11). Подключается только карточкой товара.
import reviewsJson from '../../../content/reviews.json';
import type { Review } from '../../../domain/schema';

export const reviews = reviewsJson as readonly Review[];
