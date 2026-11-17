import { afterNextRender, computed, signal, type Signal } from '@angular/core';
import { deliveryDays, deliveryWindow, formatDeliveryWindow } from '../../../domain/delivery';
import type { Delivery } from '../../../domain/schema';

/**
 * Срок доставки для экрана: в HTML пререндера — «за 2–4 дня» (дата сборки устарела бы),
 * после показа — точные даты по часам покупателя. Вызывать в конструкторе или поле компонента.
 * `onOrder` — в заказе есть товар под заказ (N94): верхняя дата позже на дни заказа у поставщика.
 */
export const deliveryWhen = (
  delivery: Delivery,
  {
    before = 'за ',
    after = 'примерно ',
    onOrder = () => false,
  }: { before?: string; after?: string; onOrder?: () => boolean } = {},
): Signal<string> => {
  const now = signal<Date | null>(null);
  afterNextRender(() => {
    now.set(new Date());
  });
  return computed(() => {
    const date = now();
    return date === null
      ? `${before}${deliveryDays(delivery)}`
      : `${after}${formatDeliveryWindow(deliveryWindow(date, delivery, onOrder()))}`;
  });
};
