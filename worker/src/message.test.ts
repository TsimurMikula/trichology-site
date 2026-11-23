import { describe, expect, it } from 'vitest';
import { orderMessage, reviewMessage } from './message';
import type { PlacedOrder, ReceivedReview } from './ports';

const messages = {
  confirmation:
    'Здравствуйте! Это «{shop}». Заказ № {number}: {items}. К оплате — {total} BYN. Отправим в {city}.',
  fallback: '{items}',
};

const order = (patch: Partial<PlacedOrder> = {}): PlacedOrder => ({
  number: '1042',
  stored: true,
  refusals: 0,
  clientOrderId: 'order-1',
  createdAt: new Date('2026-11-11T12:00:00Z'),
  recipient: { name: 'Иванова Анна', phone: '+375291234567' },
  office: { city: 'Смолевичи', index: '222201' },
  lines: [
    {
      productId: 'lotion',
      name: 'Лосьон против выпадения',
      units: 3,
      price: 27000,
      gift: 'Мерная пипетка',
    },
    { productId: 'shampoo', name: 'Шампунь', units: 1, price: 3500, gift: null },
  ],
  goods: 30500,
  discount: 3050,
  delivery: 0,
  total: 27450,
  promo: { code: 'ANNA10', partner: 'Анна, блогер', status: 'applied' },
  remindRefill: true,
  attribution: { source: 'instagram', campaign: 'osen', entry: '/tovar/losyon', quiz: 'rost-muzh' },
  ipHash: 'hash',
  captchaOk: true,
  ...patch,
});

describe('orderMessage — сообщение другу в Telegram', () => {
  it('позиции, подарок, скидка, получатель, промокод, источник, подтверждение', () => {
    const { text, buttons } = orderMessage(order(), { shop: 'Густота', messages });
    expect(text).toBe(
      [
        '🟢 <b>Заказ 1042 — 274,50 BYN при получении</b>',
        'Лосьон против выпадения ×3 — 270 BYN  🎁 Мерная пипетка',
        'Шампунь ×1 — 35 BYN',
        'Скидка по промокоду — −30,50 BYN · Доставка — бесплатно',
        '',
        '<b>Иванова Анна</b>, +375291234567',
        'Смолевичи, 222201',
        'Промокод ANNA10 (Анна, блогер) · напомнить о докупке: да',
        'Источник: instagram / osen · вход /tovar/losyon · подбор rost-muzh',
        '',
        'Подтверждение для покупателя (нажмите, чтобы скопировать):',
        '<code>Здравствуйте! Это «Густота». Заказ № 1042: Лосьон против выпадения ×3 + подарок: Мерная пипетка; Шампунь ×1. К оплате — 274,50 BYN. Отправим в Смолевичи.</code>',
      ].join('\n'),
    );
    expect(buttons).toEqual([{ text: 'Написать в Telegram', url: 'https://t.me/+375291234567' }]);
  });

  it('без промокода, источника и индекса; доставка платная', () => {
    const { text } = orderMessage(
      order({
        lines: [{ productId: 'lotion', name: 'Лосьон', units: 1, price: 9500, gift: null }],
        goods: 9500,
        discount: 0,
        delivery: 500,
        total: 10000,
        promo: null,
        remindRefill: false,
        attribution: {},
        office: { city: 'Минск', index: null },
      }),
      { shop: 'Густота', messages },
    );
    expect(text).toContain('Лосьон ×1 — 95 BYN\nДоставка — 5 BYN\n');
    expect(text).toContain('\nМинск\n');
    expect(text).toContain('Без промокода · напомнить о докупке: нет');
    expect(text).toContain('Источник: прямой заход');
  });

  it('utm целиком и названия меток клика; значения меток и куки в сообщение не идут', () => {
    const { text } = orderMessage(
      order({
        attribution: {
          source: 'tiktok',
          medium: 'cpc',
          campaign: 'osen',
          term: 'lotion',
          content: 'video2',
          fbclid: 'long-secret-click-value',
          ttclid: 'another',
          fbp: 'fb.1.1.2',
          entry: '/boroda',
        },
      }),
      { shop: 'Густота', messages },
    );
    expect(text).toContain(
      'Источник: tiktok / cpc / osen / lotion / video2 · метки клика: fbclid, ttclid · вход /boroda',
    );
    expect(text).not.toContain('long-secret-click-value');
    expect(text).not.toContain('fb.1.1.2');
  });

  it('промокод не найден или не действует — видно другу', () => {
    const unknown = orderMessage(
      order({ promo: { code: 'NETY', partner: null, status: 'unknown' }, discount: 0 }),
      {
        shop: 'Густота',
        messages,
      },
    );
    expect(unknown.text).toContain('Промокод NETY — не найден, без скидки');
    const old = orderMessage(
      order({ promo: { code: 'OLD', partner: 'Старый', status: 'inactive' }, discount: 0 }),
      {
        shop: 'Густота',
        messages,
      },
    );
    expect(old.text).toContain('Промокод OLD (Старый) — не действует, без скидки');
  });

  it('пометки: без капчи, отказ у телефона, не сохранён в базе', () => {
    const { text } = orderMessage(
      order({ captchaOk: false, refusals: 2, stored: false, number: 'T150000' }),
      {
        shop: 'Густота',
        messages,
      },
    );
    expect(text).toContain('🟡 <b>Заказ T150000');
    expect(text).toContain('⚠ без проверки капчи');
    expect(text).toContain('⚠ у этого телефона был отказ: 2');
    expect(text).toContain('⚠ не сохранён в базе — запишите вручную');
  });

  it('досланный заказ — пометка «пришёл с задержкой»', () => {
    const { text } = orderMessage(order({ delayed: true }), { shop: 'Густота', messages });
    expect(text).toContain('🟡 <b>Заказ');
    expect(text).toContain('⚠ пришёл с задержкой — сайт не смог отправить сразу');
  });

  it('ввод покупателя экранирован: разметка Telegram не срабатывает', () => {
    const { text } = orderMessage(
      order({
        recipient: { name: '<b>Хакер</b> & <a href="x">Ссылка</a>', phone: '+375291234567' },
        office: { city: 'Минск</code><i>', index: null },
        attribution: { source: '<script>' },
      }),
      { shop: 'Густота', messages },
    );
    expect(text).toContain(
      '<b>&lt;b&gt;Хакер&lt;/b&gt; &amp; &lt;a href="x"&gt;Ссылка&lt;/a&gt;</b>',
    );
    expect(text).toContain('Минск&lt;/code&gt;&lt;i&gt;');
    expect(text).toContain('Источник: &lt;script&gt;');
    expect(text).not.toContain('<i>');
  });
});

const received = (patch: Partial<ReceivedReview> = {}): ReceivedReview => ({
  review: {
    name: 'Анна',
    productId: 'lotion-x',
    rating: 4,
    weeks: 8,
    text: 'Пользуюсь два месяца, волос стало меньше.',
    contact: { kind: 'order', number: '1042' },
  },
  productName: 'Лосьон против выпадения',
  photos: [],
  receivedAt: new Date('2026-12-01T22:30:00Z'),
  check: { kind: 'order', number: '1042', found: true, status: 'redeemed', boughtThis: true },
  ...patch,
});

const unescape = (html: string): string =>
  html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

describe('reviewMessage', () => {
  it('оценка, товар, срок, текст и подтверждение заказа', () => {
    const text = reviewMessage(received());
    expect(text).toContain('<b>Отзыв ★★★★☆ 4/5</b>');
    expect(text).toContain('Лосьон против выпадения');
    expect(text).toContain('Анна · пользуется 8 нед.');
    expect(text).toContain('Пользуюсь два месяца, волос стало меньше.');
    expect(text).toContain('✅ заказ 1042 найден (выкуплен), в нём есть этот товар');
  });

  it('готовая строка для reviews.json: дата по Минску, без телефона и номера заказа', () => {
    const text = reviewMessage(received());
    const code = /<code>(.*)<\/code>/s.exec(text)?.[1] ?? '';
    expect(JSON.parse(unescape(code))).toEqual({
      productId: 'lotion-x',
      name: 'Анна',
      rating: 4,
      weeks: 8,
      text: 'Пользуюсь два месяца, волос стало меньше.',
      date: '2026-12-02',
    });
    expect(code).not.toMatch(/1042|375/);
  });

  it('без срока поле weeks в строке не пишем', () => {
    const base = received();
    const text = reviewMessage(received({ review: { ...base.review, weeks: null } }));
    expect(text).not.toContain('нед.');
    expect(text).not.toContain('weeks');
  });

  it.each([
    [
      { kind: 'order', number: '1042', found: true, status: 'new', boughtThis: false } as const,
      '⚠ заказ 1042 найден, но этого товара в нём нет',
    ],
    [
      { kind: 'order', number: '1999', found: false, status: null, boughtThis: false } as const,
      '⚠ заказа 1999 в базе нет — проверьте вручную',
    ],
    [
      { kind: 'phone', phone: '+375291234567' } as const,
      'Телефон +375291234567 — найдите заказ в чате',
    ],
  ])('проверка заказа: %j', (check, line) => {
    expect(reviewMessage(received({ check }))).toContain(line);
  });

  it('число фото; ввод покупателя экранирован', () => {
    const base = received();
    const text = reviewMessage(
      received({
        photos: [{ type: 'image/jpeg', bytes: new Uint8Array(1) }],
        review: { ...base.review, name: '<b>Хакер</b>', text: 'a & <i>b</i> и ещё немного текста' },
      }),
    );
    expect(text).toContain('Фото: 1');
    expect(text).toContain('&lt;b&gt;Хакер&lt;/b&gt;');
    expect(text).not.toContain('<i>');
  });
});
