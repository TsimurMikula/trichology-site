import { describe, expect, it } from 'vitest';
import {
  formatPerDay,
  formatPrice,
  orderHref,
  orderTotal,
  packView,
  pickPack,
  plural,
  unitsLabel,
  forUnits,
  toFreeDelivery,
  packChoices,
  giftLine,
  deliveryNote,
} from './pricing';
import type { Product, Promo } from './schema';

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'lotion-x-100',
  slug: 'losyon-x',
  kind: 'single',
  section: 'vypadenie',
  type: 'lotion',
  name: 'Лосьон',
  brand: 'Бренд',
  purpose: 'Для проверки',
  visible: true,
  inStock: true,
  price: 95,
  priority: 1,
  unitNames: ['флакон', 'флакона', 'флаконов'],
  daysPerUnit: 28,
  packs: [{ units: 1 }, { units: 3, price: 270, default: true }, { units: 6, price: 510 }],
  components: [],
  similar: [],
  excludeIf: {},
  images: [{ src: 'x', alt: 'x' }],
  ...patch,
});

describe('plural', () => {
  it.each([
    [1, 'флакон'],
    [2, 'флакона'],
    [3, 'флакона'],
    [5, 'флаконов'],
    [6, 'флаконов'],
    [11, 'флаконов'],
    [21, 'флакон'],
    [22, 'флакона'],
  ])('%i → %s', (n, word) => {
    expect(plural(n, ['флакон', 'флакона', 'флаконов'])).toBe(word);
  });

  it('подпись «3 флакона»', () => {
    expect(unitsLabel(3, ['флакон', 'флакона', 'флаконов'])).toBe('3 флакона');
    expect(unitsLabel(6, ['флакон', 'флакона', 'флаконов'])).toBe('6 флаконов');
    expect(unitsLabel(1, ['флакон', 'флакона', 'флаконов'])).toBe('1 флакон');
  });
});

describe('forUnits — «за 1 упаковку»', () => {
  const pack = { unitNames: ['упаковка', 'упаковки', 'упаковок'] as const, unitAcc: 'упаковку' };
  const bottle = { unitNames: ['флакон', 'флакона', 'флаконов'] as const };

  it.each([
    [1, 'за 1 упаковку'],
    [21, 'за 21 упаковку'],
    [11, 'за 11 упаковок'],
    [3, 'за 3 упаковки'],
    [5, 'за 5 упаковок'],
  ])('%i → %s', (n, text) => {
    expect(forUnits(n, pack)).toBe(text);
  });

  it('без винительного падежа — именительный (флакон)', () => {
    expect(forUnits(1, bottle)).toBe('за 1 флакон');
    expect(forUnits(2, bottle)).toBe('за 2 флакона');
  });
});

describe('packView', () => {
  it('фасовка без цены = штуки × цена, в копейках', () => {
    const p = product();
    expect(packView(p, p.packs[0]!).price).toBe(9500);
  });

  it('цена фасовки берётся из данных', () => {
    const p = product();
    expect(packView(p, p.packs[1]!).price).toBe(27000);
  });

  it('курс и цена в день', () => {
    const p = product();
    const view = packView(p, p.packs[1]!);
    expect(view.courseDays).toBe(84);
    expect(view.perDay).toBeCloseTo(321.43, 1);
  });

  it('daysPerUnit = null → ни курса, ни «в день»', () => {
    const p = product({ daysPerUnit: null });
    const view = packView(p, p.packs[1]!);
    expect(view.courseDays).toBeNull();
    expect(view.perDay).toBeNull();
  });

  it('цена с копейками не теряется из-за плавающей запятой', () => {
    const p = product({ price: 19.9, packs: [{ units: 3, default: true }] });
    expect(packView(p, p.packs[0]!).price).toBe(5970);
  });
});

describe('packView — экономия курса', () => {
  it('курс дешевле штук по отдельности: цена без скидки и экономия', () => {
    const p = product();
    expect(packView(p, p.packs[1]!)).toMatchObject({ fullPrice: 28500, saving: 1500 });
    expect(packView(p, p.packs[2]!)).toMatchObject({ fullPrice: 57000, saving: 6000 });
  });

  it('одна штука или фасовка без своей цены — экономии нет', () => {
    const p = product({ packs: [{ units: 1 }, { units: 2 }] });
    expect(packView(p, p.packs[0]!).saving).toBe(0);
    expect(packView(p, p.packs[1]!).saving).toBe(0);
  });

  it('фасовка дороже штук (ошибка в данных) — экономия не отрицательная', () => {
    const p = product({ packs: [{ units: 2, price: 200 }] });
    expect(packView(p, p.packs[0]!).saving).toBe(0);
  });
});

describe('packChoices — подписи фасовок (п. 7б.5: «выгоднее» — цифрой; N105: строка подарка, пустой нет)', () => {
  it('у каждой фасовки — сколько штук, курс или цена штуки и экономия против покупки по одной', () => {
    expect(packChoices(product())).toEqual([
      { label: '1 флакон', caption: '95 BYN', note: null },
      { label: '3 флакона', caption: 'курс 3 мес.', note: '−15 BYN' },
      { label: '6 флаконов', caption: 'курс 6 мес.', note: '−60 BYN' },
    ]);
  });

  it('без срока с упаковки — цена фасовки вместо курса; без своей цены — без экономии', () => {
    const p = product({
      daysPerUnit: null,
      unitNames: ['упаковка', 'упаковки', 'упаковок'],
      packs: [{ units: 1 }, { units: 2 }, { units: 3, price: 360 }],
      price: 130,
    });
    expect(packChoices(p)).toEqual([
      { label: '1 упаковка', caption: '130 BYN', note: null },
      { label: '2 упаковки', caption: '260 BYN', note: null },
      { label: '3 упаковки', caption: '360 BYN', note: '−30 BYN' },
    ]);
  });

  it('курс без скидки, но с подарком — «+ подарок»; со скидкой и подарком — оба; ни того ни другого — null', () => {
    const p = product({
      daysPerUnit: null,
      packs: [
        { units: 1 },
        { units: 3, gift: 'Мини-шампунь' },
        { units: 6, price: 540, gift: '2 мини' },
      ],
      price: 95,
    });
    expect(packChoices(p).map((c) => c.note)).toEqual([null, '+ подарок', '−30 BYN + подарок']);
  });
});

describe('giftLine — строка подарка в блоке покупки (N105: по умолчанию 1 шт., курс с подарком — рядом)', () => {
  const p = product({
    packs: [{ units: 1 }, { units: 3, gift: 'Мини-шампунь' }, { units: 6, gift: '2 мини' }],
  });
  it('у выбранной фасовки есть подарок — он сам', () => {
    expect(giftLine(p, 1)).toEqual({ text: 'Мини-шампунь', own: true });
  });
  it('у выбранной нет — подсказка о ближайшей фасовке с подарком, место не пустует', () => {
    expect(giftLine(p, 0)).toEqual({ text: 'От 3 флаконов — подарок: Мини-шампунь', own: false });
  });
  it('подарков нет ни у одной фасовки — строки нет', () => {
    expect(giftLine(product(), 0)).toBeNull();
  });
});

describe('deliveryNote — строка доставки у «Заказать»', () => {
  const d = { price: 5, freeFrom: 300, nudgeWithin: 100 };
  it('до порога недалеко — сколько добавить до бесплатной', () => {
    expect(deliveryNote(27000, d)).toBe('Доставка 5 BYN · до бесплатной ещё 30 BYN');
    expect(deliveryNote(20000, d)).toBe('Доставка 5 BYN · до бесплатной ещё 100 BYN');
  });
  it('до порога далеко — порог без «ещё N» (не давим, N61)', () => {
    expect(deliveryNote(15000, d)).toBe('Доставка 5 BYN, от 300 BYN — бесплатно');
  });
  it('порог достигнут — бесплатно', () => {
    expect(deliveryNote(30000, d)).toBe('Доставка бесплатно');
  });
  it('порог 0 или доставка 0 BYN — всегда бесплатно (как deliveryTotal)', () => {
    expect(deliveryNote(1000, { ...d, freeFrom: 0 })).toBe('Доставка бесплатно');
    expect(deliveryNote(1000, { ...d, price: 0 })).toBe('Доставка бесплатно');
  });
});

describe('toFreeDelivery — «до бесплатной доставки N BYN»', () => {
  const d = { price: 5, freeFrom: 300 };
  it('сколько добавить до порога, копейки', () => {
    expect(toFreeDelivery(27000, d)).toBe(3000);
  });
  it('порог достигнут или порога нет (0) — 0', () => {
    expect(toFreeDelivery(30000, d)).toBe(0);
    expect(toFreeDelivery(1000, { price: 5, freeFrom: 0 })).toBe(0);
  });
  it('доставка и так бесплатная — 0', () => {
    expect(toFreeDelivery(1000, { price: 0, freeFrom: 300 })).toBe(0);
  });
});

describe('форматирование', () => {
  it('«≈ 3,2 BYN в день» — запятая и округление до десятых', () => {
    expect(formatPerDay(321.43)).toBe('≈ 3,2 BYN в день');
    expect(formatPerDay(166.67)).toBe('≈ 1,7 BYN в день');
  });

  it('целое без «,0»', () => {
    expect(formatPerDay(300)).toBe('≈ 3 BYN в день');
  });

  it('цена: целое без копеек, с копейками — две цифры', () => {
    expect(formatPrice(27000)).toBe('270 BYN');
    expect(formatPrice(9550)).toBe('95,50 BYN');
  });
});

describe('orderTotal', () => {
  const lotion = product({
    packs: [
      { units: 1 },
      { units: 3, price: 270, default: true, gift: 'Пипетка и памятка' },
      { units: 6, price: 510 },
    ],
  });
  const serum = product({
    id: 'serum-x',
    name: 'Сыворотка',
    price: 130,
    packs: [{ units: 1, default: true }],
  });
  const cheap = product({ id: 'cheap', price: 33.33, packs: [{ units: 1, default: true }] });
  const shop = {
    products: [lotion, serum, cheap],
    delivery: { price: 5, freeFrom: 300 },
    promos: [
      {
        code: 'ANNA10',
        partner: 'Анна, блогер',
        discount: { type: 'percent', value: 10 },
        minTotal: 0,
        active: true,
      },
      {
        code: 'FIX15',
        partner: 'Салон',
        discount: { type: 'fixed', value: 15 },
        minTotal: 0,
        active: true,
      },
      {
        code: 'BIG150',
        partner: 'Акция',
        discount: { type: 'fixed', value: 150 },
        minTotal: 0,
        active: true,
      },
      {
        code: 'HUGE',
        partner: 'Ошибка',
        discount: { type: 'fixed', value: 1000 },
        minTotal: 0,
        active: true,
      },
      { code: 'TRIHO', partner: 'Трихолог', discount: { type: 'none' }, minTotal: 0, active: true },
      {
        code: 'FROM300',
        partner: 'Блогер',
        discount: { type: 'percent', value: 10 },
        minTotal: 300,
        active: true,
      },
      {
        code: 'OLD',
        partner: 'Старый',
        discount: { type: 'percent', value: 10 },
        minTotal: 0,
        active: false,
      },
    ] satisfies Promo[],
  };
  const total = (lines: { productId: string; units: number }[], promo: string | null = null) =>
    orderTotal({ lines, promo }, shop);

  it('цена фасовки, подарок, доставка', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }])).toEqual({
      lines: [
        {
          productId: 'lotion-x-100',
          name: 'Лосьон',
          units: 3,
          price: 27000,
          gift: 'Пипетка и памятка',
        },
      ],
      goods: 27000,
      discount: 0,
      delivery: 500,
      total: 27500,
      promo: null,
    });
  });

  it('фасовка без цены — штуки × цена; подарка нет — null', () => {
    const result = total([{ productId: 'lotion-x-100', units: 1 }]);
    expect(result.lines[0]).toMatchObject({ price: 9500, gift: null });
    expect(result.total).toBe(10000);
  });

  it('несколько позиций складываются; от 300 BYN доставка бесплатно', () => {
    const result = total([
      { productId: 'lotion-x-100', units: 3 },
      { productId: 'serum-x', units: 1 },
    ]);
    expect(result).toMatchObject({ goods: 40000, delivery: 0, total: 40000 });
  });

  it('промокод-процент — от суммы товаров, не от доставки', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'ANNA10')).toMatchObject({
      goods: 27000,
      discount: 2700,
      delivery: 500,
      total: 24800,
      promo: { code: 'ANNA10', partner: 'Анна, блогер', status: 'applied' },
    });
  });

  it('код вводят как угодно: пробелы и строчные', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], ' anna10 ').promo).toMatchObject({
      code: 'ANNA10',
      status: 'applied',
    });
  });

  it('промокод-фикс', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'FIX15')).toMatchObject({
      discount: 1500,
      total: 26000,
    });
  });

  it('фикс больше суммы товаров — товары бесплатно, но не в минус', () => {
    expect(total([{ productId: 'lotion-x-100', units: 1 }], 'HUGE')).toMatchObject({
      discount: 9500,
      delivery: 500,
      total: 500,
    });
  });

  it('бесплатная доставка — от суммы после скидки', () => {
    const result = total(
      [
        { productId: 'lotion-x-100', units: 3 },
        { productId: 'serum-x', units: 1 },
      ],
      'BIG150',
    );
    expect(result).toMatchObject({ goods: 40000, discount: 15000, delivery: 500, total: 25500 });
  });

  it('промокод без скидки (none) — только пометка партнёра', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'TRIHO')).toMatchObject({
      discount: 0,
      total: 27500,
      promo: { code: 'TRIHO', partner: 'Трихолог', status: 'applied' },
    });
  });

  it('сумма товаров меньше minTotal — без скидки', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'FROM300')).toMatchObject({
      discount: 0,
      promo: { code: 'FROM300', status: 'below-min' },
    });
    expect(
      total(
        [
          { productId: 'lotion-x-100', units: 3 },
          { productId: 'serum-x', units: 1 },
        ],
        'FROM300',
      ),
    ).toMatchObject({ discount: 4000, promo: { status: 'applied' } });
  });

  it('неактивный — без скидки, код виден другу', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'OLD')).toMatchObject({
      discount: 0,
      promo: { code: 'OLD', partner: 'Старый', status: 'inactive' },
    });
  });

  it('неизвестный — без скидки, код сохраняется', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], 'nety')).toMatchObject({
      discount: 0,
      total: 27500,
      promo: { code: 'NETY', partner: null, status: 'unknown' },
    });
  });

  it('копейки: скидка округляется до копейки', () => {
    // 33,33 × 10 % = 3,333 → 3,33
    expect(total([{ productId: 'cheap', units: 1 }], 'ANNA10')).toMatchObject({
      goods: 3333,
      discount: 333,
      total: 3500,
    });
  });

  it('пустой код — как без кода', () => {
    expect(total([{ productId: 'lotion-x-100', units: 3 }], '  ').promo).toBeNull();
  });
});

describe('pickPack — фасовка по ?kol=', () => {
  const p = product();

  it('есть такая фасовка — она', () => {
    expect(pickPack(p, 6).units).toBe(6);
    expect(pickPack(p, 1).units).toBe(1);
  });

  it('нет такой, не задано или неверно — фасовка по умолчанию', () => {
    expect(pickPack(p, 4).units).toBe(3);
    expect(pickPack(p, null).units).toBe(3);
  });

  it('без фасовки по умолчанию — первая', () => {
    const q = product({ packs: [{ units: 2 }, { units: 4 }] });
    expect(pickPack(q, null).units).toBe(2);
  });
});

describe('orderHref — ссылка «Заказать»', () => {
  it('товар и фасовка в адресе заказа', () => {
    expect(orderHref('lotion-x-100', 3)).toBe('/zakaz?tovar=lotion-x-100&kol=3');
  });
});
