import { afterNextRender, signal, type Signal } from '@angular/core';
import { deliveryDays, deliveryWindow, formatDeliveryWindow } from '../../../domain/delivery';
import type { Delivery } from '../../../domain/schema';

/**
 * Срок доставки для экрана: в HTML пререндера — «за 2–4 дня» (дата сборки устарела бы),
 * после показа — точные даты по часам покупателя. Вызывать в конструкторе или поле компонента.
 */
export const deliveryWhen = (
  delivery: Delivery,
  { before = 'за ', after = 'примерно ' }: { before?: string; after?: string } = {},
): Signal<string> => {
  const when = signal(`${before}${deliveryDays(delivery)}`);
  afterNextRender(() => {
    when.set(`${after}${formatDeliveryWindow(deliveryWindow(new Date(), delivery))}`);
  });
  return when.asReadonly();
};
