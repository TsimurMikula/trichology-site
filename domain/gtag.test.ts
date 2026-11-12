import { describe, expect, it } from 'vitest';
import { gtagCalls } from './gtag';

const config = { conversion: 'AW-123456789/AbCdEf' };

describe('gtagCalls', () => {
  it('page_view — событие с адресом (автоматический просмотр отключён)', () => {
    expect(gtagCalls('page_view', { path: '/tovary' }, config)).toEqual([
      { name: 'page_view', params: { page_path: '/tovary' } },
    ]);
  });

  it('page_view без адреса не отправляется', () => {
    expect(gtagCalls('page_view', undefined, config)).toEqual([]);
  });

  it('page_view с метками: page_location из адреса страницы — GA4 берёт utm оттуда', () => {
    expect(
      gtagCalls(
        'page_view',
        { path: '/minoksidil?utm_source=instagram' },
        { ...config, origin: 'https://gustota.by' },
      ),
    ).toEqual([
      {
        name: 'page_view',
        params: {
          page_path: '/minoksidil?utm_source=instagram',
          page_location: 'https://gustota.by/minoksidil?utm_source=instagram',
        },
      },
    ]);
  });

  it('order_placed — покупка GA4 и конверсия Google Ads с суммой в BYN и номером заказа', () => {
    expect(gtagCalls('order_placed', { number: '1001', value: 59.5 }, config)).toEqual([
      {
        name: 'purchase',
        params: { value: 59.5, currency: 'BYN', transaction_id: '1001' },
      },
      {
        name: 'conversion',
        params: {
          send_to: 'AW-123456789/AbCdEf',
          value: 59.5,
          currency: 'BYN',
          transaction_id: '1001',
        },
      },
    ]);
  });

  it('без метки конверсии Ads — только покупка GA4', () => {
    const calls = gtagCalls('order_placed', { number: '1', value: 10 }, { conversion: '' });
    expect(calls.map((c) => c.name)).toEqual(['purchase']);
  });

  it('названия событий GA4', () => {
    const names = (event: Parameters<typeof gtagCalls>[0]) =>
      gtagCalls(event, undefined, config).map((c) => c.name);
    expect(names('view_item')).toEqual(['view_item']);
    expect(names('add_to_order')).toEqual(['add_to_cart']);
    expect(names('begin_checkout')).toEqual(['begin_checkout']);
    expect(names('contact_telegram')).toEqual(['contact']);
  });

  it('личные данные не передаются: только известные поля', () => {
    const [call] = gtagCalls('add_to_order', { productId: 'x', phone: '+375291234567' }, config);
    expect(call?.params).toEqual({ productId: 'x' });
  });
});
