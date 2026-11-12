import { describe, expect, it } from 'vitest';
import { metrikaCall } from './metrika';

describe('metrikaCall', () => {
  it('page_view — просмотр страницы по адресу', () => {
    expect(metrikaCall('page_view', { path: '/tovary' })).toEqual({ kind: 'hit', url: '/tovary' });
  });

  it('page_view с метками рекламы — адрес с метками', () => {
    expect(metrikaCall('page_view', { path: '/minoksidil?utm_source=vk&yclid=1' })).toEqual({
      kind: 'hit',
      url: '/minoksidil?utm_source=vk&yclid=1',
    });
  });

  it('page_view без адреса не отправляется', () => {
    expect(metrikaCall('page_view')).toBeNull();
  });

  it('order_placed — цель с суммой и валютой BYN', () => {
    expect(metrikaCall('order_placed', { number: 1001, value: 59.5 })).toEqual({
      kind: 'goal',
      goal: 'order_placed',
      params: { order_price: 59.5, currency: 'BYN' },
    });
  });

  it('цель не несёт личных данных: только известные поля', () => {
    const call = metrikaCall('add_to_order', {
      productId: 'x',
      units: 3,
      phone: '+375291234567',
      name: 'Иван',
    });
    expect(call).toEqual({
      kind: 'goal',
      goal: 'add_to_order',
      params: { productId: 'x', units: 3 },
    });
  });

  it('остальные события — цели с тем же именем', () => {
    for (const event of ['view_item', 'begin_checkout', 'contact_telegram'] as const) {
      expect(metrikaCall(event)).toEqual({ kind: 'goal', goal: event, params: {} });
    }
  });
});
