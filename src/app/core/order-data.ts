// Данные оформления заказа: промокоды (открыты — для партнёрских кодов это нормально), шаблоны,
// флаги. Подключается только страницей заказа (не в стартовом коде).
import featuresJson from '../../../content/features.json';
import messagesJson from '../../../content/messages.json';
import promosJson from '../../../content/promos.json';
import type { Features, Messages, Promo } from '../../../domain/schema';

export const promos = promosJson as readonly Promo[];
export const messages: Messages = messagesJson;
export const features: Features = featuresJson;
