import { describe, expect, it } from 'vitest';
import { validateContent, type ContentInput } from './content';

const valid = (): ContentInput => ({
  site: {
    name: 'Магазин',
    domain: 'https://example.by',
    consultant: { name: 'Консультант', telegram: 'consultant_example' },
    sections: [{ id: 'vypadenie', title: 'Против выпадения', path: '/protiv-vypadeniya' }],
    payLine: 'Оплата на почте при получении. Доставка {delivery.price} BYN.',
    turnstileSiteKey: '1x00000000000000000000AA',
  },
  delivery: {
    carrier: 'Белпочта',
    price: 5,
    freeFrom: 150,
    handlingDays: 1,
    daysMin: 2,
    daysMax: 4,
    returns: { days: 14 },
  },
  promos: [
    {
      code: 'ANNA10',
      partner: 'Анна',
      discount: { type: 'percent', value: 10 },
      minTotal: 0,
      active: true,
    },
  ],
  messages: {
    confirmation: 'Заказ {number} на {total} BYN, доставка {delivery.price} BYN.',
    fallback: '{items}. {name}, {phone}.',
  },
  features: { promo: true, remindRefill: true },
  products: [
    {
      id: 'lotion-x-100',
      slug: 'losyon-x',
      kind: 'single',
      section: 'vypadenie',
      type: 'lotion',
      name: 'Лосьон',
      brand: 'Бренд',
      purpose: 'Когда волосы выпадают сильнее обычного',
      visible: true,
      inStock: true,
      price: 95,
      unitNames: ['флакон', 'флакона', 'флаконов'],
      daysPerUnit: 28,
      packs: [{ units: 1 }, { units: 3, price: 270, default: true }, { units: 6, price: 510 }],
      components: [],
      similar: ['serum-x-12'],
      excludeIf: {},
      sections: [{ id: 'return', title: 'Возврат', text: 'Вернуть можно за {returns.days} дней.' }],
      faq: [{ q: 'Вопрос?', a: 'Ответ.' }],
      images: [{ src: 'lotion-x', alt: 'Флакон лосьона' }],
      seo: { title: 'Лосьон', description: 'Описание' },
    },
    {
      id: 'serum-x-12',
      slug: 'syvorotka-x',
      kind: 'single',
      section: 'vypadenie',
      type: 'serum',
      name: 'Сыворотка',
      brand: 'Бренд',
      purpose: 'Для густоты',
      visible: true,
      inStock: true,
      price: 120,
      unitNames: ['флакон', 'флакона', 'флаконов'],
      daysPerUnit: null,
      packs: [{ units: 1, default: true }],
      components: [],
      similar: [],
      excludeIf: {},
      sections: [],
      faq: [],
      images: [{ src: 'serum-x', alt: 'Флакон сыворотки' }],
      seo: { title: 'Сыворотка', description: 'Описание' },
    },
  ],
});

const errorsOf = (mutate: (c: ContentInput) => void): string => {
  const content = valid();
  mutate(content);
  return validateContent(content).join('\n');
};

describe('validateContent', () => {
  it('корректные данные проходят', () => {
    expect(validateContent(valid())).toEqual([]);
  });

  it('дубль id', () => {
    expect(
      errorsOf((c) => {
        c.products[1]!.id = c.products[0]!.id;
      }),
    ).toContain('id');
  });

  it('дубль slug', () => {
    expect(
      errorsOf((c) => {
        c.products[1]!.slug = c.products[0]!.slug;
      }),
    ).toContain('slug');
  });

  it('similar ссылается на несуществующий товар', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.similar = ['net-takogo'];
      }),
    ).toContain('net-takogo');
  });

  it('товар не может быть похож на себя', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.similar = ['lotion-x-100'];
      }),
    ).toContain('lotion-x-100');
  });

  it('components набора ссылаются на существующий товар', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.kind = 'bundle';
        c.products[0]!.components = [{ productId: 'net-takogo', units: 3 }];
      }),
    ).toContain('net-takogo');
  });

  it('набор без состава — ошибка', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.kind = 'bundle';
      }),
    ).toContain('состав');
  });

  it('одиночный товар с составом — ошибка', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.components = [{ productId: 'serum-x-12', units: 1 }];
      }),
    ).toContain('состав');
  });

  it('раздел должен быть в site.json', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.section = 'net-takogo';
      }),
    ).toContain('net-takogo');
  });

  it('фасовка по умолчанию: ни одной', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.packs = [{ units: 1 }, { units: 3, price: 270 }];
      }),
    ).toContain('по умолчанию');
  });

  it('фасовка по умолчанию: две', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.packs = [
          { units: 1, default: true },
          { units: 3, price: 270, default: true },
        ];
      }),
    ).toContain('по умолчанию');
  });

  it('цена фасовки дороже штуки × цена — ошибка (устаревший прайс)', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.packs = [{ units: 1 }, { units: 3, price: 300, default: true }];
      }),
    ).toContain('дороже');
  });

  it('цена фасовки равна штуки × цена — допустимо', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.packs = [{ units: 1 }, { units: 3, price: 285, default: true }];
      }),
    ).toBe('');
  });

  it('повтор количества в фасовках', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.packs = [{ units: 3, default: true }, { units: 3 }];
      }),
    ).toContain('units');
  });

  it.each(['Гарантируем результат за месяц', 'Лосьон вылечит залысины', 'Врач рекомендует'])(
    'стоп-слово D53: %s',
    (text) => {
      expect(
        errorsOf((c) => {
          c.products[0]!.purpose = text;
        }),
      ).toContain('стоп-слово');
    },
  );

  it('неизвестная подстановка {…}', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.sections = [
          { id: 'a', title: 'Цена', text: 'Доставка {delivery.cost} BYN' },
        ];
      }),
    ).toContain('delivery.cost');
  });

  it('неизвестная подстановка в site.json', () => {
    expect(
      errorsOf((c) => {
        c.site.payLine = 'Доставка {delivery.cost}';
      }),
    ).toContain('delivery.cost');
  });

  it('ошибка схемы: не число вместо цены', () => {
    expect(
      errorsOf((c) => {
        (c.products[0] as unknown as Record<string, unknown>)['price'] = 'дорого';
      }),
    ).toContain('price');
  });

  it('delivery: daysMin больше daysMax', () => {
    expect(
      errorsOf((c) => {
        c.delivery.daysMin = 5;
      }),
    ).toContain('daysMin');
  });
});

describe('validateContent — заказ (задача 03)', () => {
  it('дубль промокода', () => {
    const c = valid();
    c.promos.push({ ...c.promos[0]!, partner: 'Другой' });
    expect(validateContent(c)).toContain('Дубль промокода: ANNA10');
  });

  it('промокод строчными — ошибка схемы (в данных — заглавные)', () => {
    const c = valid();
    c.promos[0]!.code = 'anna10';
    expect(validateContent(c).some((e) => e.startsWith('promos.0.code'))).toBe(true);
  });

  it('подстановки заказа — только в messages.json', () => {
    const c = valid();
    c.messages.confirmation = 'Заказ {nomer}';
    c.site.payLine = 'Заказ {number}';
    const errors = validateContent(c);
    expect(errors).toContain('content.messages.confirmation: неизвестная подстановка {nomer}');
    expect(errors).toContain('content.site.payLine: неизвестная подстановка {number}');
  });
});
