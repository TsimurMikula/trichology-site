import { describe, expect, it } from 'vitest';
import { validateContent, type ContentInput } from './content';

const valid = (): ContentInput => ({
  reviews: [],
  facets: [
    {
      key: 'zadacha',
      title: 'Задача',
      options: [{ id: 'vypadenie', title: 'Против выпадения', filter: { section: ['vypadenie'] } }],
    },
  ],
  card: {
    trust: [{ title: 'Оплата при получении.', text: 'Платите на почте.' }],
    course: {
      items: [{ when: '1-й месяц', text: 'Изменений обычно не видно.' }],
      note: 'Сроки примерные.',
    },
    quizSections: ['forWhom'],
    together: {
      title: 'Применяют вместе',
      hint: {
        types: ['shampoo', 'mask'],
        text: 'Лучше вместе с лосьоном',
        action: 'Какие подходят',
      },
    },
  },
  site: {
    name: 'Магазин',
    domain: 'https://example.by',
    about: 'Средства для волос.',
    sections: [{ id: 'vypadenie', title: 'Против выпадения', path: '/protiv-vypadeniya' }],
    payLine: 'Оплата на почте при получении. Доставка {delivery.price} BYN.',
    pregnancySafeLabel: 'Можно при беременности — по инструкции',
    lactationSafeLabel: 'Можно при кормлении грудью — по инструкции',
    featured: { on: 1, label: 'Рекомендуем', productIds: ['lotion-x-100'] },
    quizHint: {
      title: 'Не знаете, с чего начать?',
      text: 'Ответьте на вопросы.',
      action: 'Подбор',
    },
    catalog: {
      h1: 'Все товары и цены',
      intro: 'Цены в BYN.',
      seo: { title: 'Товары и цены', description: 'Все товары магазина.' },
      groups: ['/protiv-vypadeniya'],
      links: [{ title: 'Задача', paths: ['/protiv-vypadeniya'] }],
    },
    turnstileSiteKey: '1x00000000000000000000AA',
    contacts: { telegram: 'shop_example', viber: '', phone: '', hours: '', requisites: '' },
    nav: {
      header: [{ title: 'Товары', path: '/tovary' }],
      footer: [
        {
          title: 'Покупателям',
          links: ['/dostavka-oplata', '/vozvrat', '/politika', '/kontakty'].map((path) => ({
            title: 'Страница',
            path,
          })),
        },
      ],
    },
  },
  delivery: {
    carrier: 'Белпочта',
    price: 5,
    freeFrom: 150,
    nudgeWithin: 100,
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
  features: {
    promo: true,
    remindRefill: true,
    boroda: true,
    saveQuizToTelegram: true,
    officePicker: true,
  },
  quiz: {
    seo: { title: 'Подбор средства', description: 'Шесть вопросов — и подходящее средство.' },
    questions: [
      {
        id: 'cel',
        text: 'Чего хотите добиться?',
        why: 'Разные средства.',
        options: [
          { id: 'vypadenie', label: 'Остановить выпадение', summary: 'волосы выпадают' },
          { id: 'boroda', label: 'Бороду', summary: 'борода', feature: 'boroda' },
        ],
      },
      {
        id: 'pol',
        text: 'Для кого?',
        why: 'Безопасность.',
        showIf: { cel: ['vypadenie'] },
        options: [
          { id: 'zhen', label: 'Для женщины', summary: 'для женщины' },
          { id: 'muzh', label: 'Для мужчины', summary: 'для мужчины' },
        ],
      },
    ],
    rules: [
      {
        id: 'zhen',
        when: { pol: ['zhen'] },
        result: { kind: 'advice', title: 'Подберём вместе', text: 'Покажитесь трихологу.' },
      },
      {
        id: 'default',
        when: {},
        result: { kind: 'product', productIds: ['lotion-x-100'], pack: 3, reasons: ['Подходит'] },
      },
    ],
    boosts: [{ when: { pol: ['muzh'] }, productIds: ['lotion-x-100'] }],
    productReasons: { 'lotion-x-100': ['Факт из инструкции'] },
    addons: [{ when: { pol: ['muzh'] }, productId: 'serum-x-12', checked: true }],
    adviceNote: 'Решение — ваше.',
    disclaimer: 'Это не диагноз.',
    fallback: { title: 'Напишите нам', text: 'Подберём вручную.' },
  },
  analytics: {
    metrika: { enabled: false, counterId: 0 },
    google: { enabled: false, tagId: '', conversion: '' },
  },
  home: {
    seo: { title: 'Магазин', description: 'Описание главной' },
    blocks: [
      { type: 'hero', headline: 'Заголовок', productId: 'lotion-x-100' },
      {
        type: 'links',
        title: 'Куда дальше',
        items: [
          { title: 'Против выпадения', path: '/protiv-vypadeniya' },
          { title: 'Для бороды', path: '/boroda' },
        ],
      },
    ],
  },
  pages: (['/dostavka-oplata', '/vozvrat', '/politika', '/kontakty'] as const).map((path) => ({
    path,
    h1: 'Страница',
    seo: { title: 'Страница', description: 'Описание страницы' },
    blocks: [{ type: 'text' as const, text: 'Доставка {delivery.price} BYN.' }],
  })),
  landings: [
    {
      path: '/boroda',
      seo: { title: 'Для бороды', description: 'Описание страницы' },
      blocks: [
        { type: 'hero', headline: 'Густая борода', text: 'Коротко', productId: 'lotion-x-100' },
        { type: 'products', title: 'Что выбрать', productIds: ['lotion-x-100', 'serum-x-12'] },
        { type: 'steps', items: [{ title: 'Шаг', text: 'Наносите утром.' }] },
        { type: 'timeline', items: [{ when: 'Месяц 1', text: 'Привыкаем.' }] },
        {
          type: 'why',
          items: [{ title: 'Просто', text: 'Оплата на почте. Доставка {delivery.price} BYN.' }],
        },
        { type: 'faq', items: [{ q: 'Вопрос?', a: 'Ответ.' }] },
        { type: 'text', title: 'О средстве', text: 'Текст.' },
      ],
    },
  ],
  collections: [
    {
      path: '/protiv-vypadeniya',
      filter: { section: ['vypadenie'] },
      h1: 'Средства против выпадения',
      intro: 'Вступление.',
      text: 'Текст. Доставка {delivery.price} BYN.',
      faq: [{ q: 'Вопрос?', a: 'Ответ.' }],
      seo: { title: 'Против выпадения', description: 'Описание подборки' },
    },
    {
      path: '/protiv-vypadeniya/syvorotki',
      parent: '/protiv-vypadeniya',
      filter: { type: ['serum', 'ampoules'] },
      h1: 'Сыворотки',
      intro: 'Вступление.',
      faq: [],
      seo: { title: 'Сыворотки', description: 'Описание подборки' },
    },
    {
      path: '/brend-x',
      filter: { brand: ['Бренд'] },
      h1: 'Бренд',
      intro: 'Вступление.',
      faq: [],
      seo: { title: 'Бренд', description: 'Описание подборки' },
    },
  ],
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
      priority: 1,
      unitNames: ['флакон', 'флакона', 'флаконов'],
      daysPerUnit: 28,
      packs: [{ units: 1 }, { units: 3, price: 270, default: true }, { units: 6, price: 510 }],
      components: [],
      similar: ['serum-x-12'],
      excludeIf: {},
      images: [{ src: 'lotion-x', alt: 'Флакон лосьона' }],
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
      priority: 1,
      unitNames: ['флакон', 'флакона', 'флаконов'],
      daysPerUnit: null,
      packs: [{ units: 1, default: true }],
      components: [],
      similar: [],
      excludeIf: {},
      images: [{ src: 'serum-x', alt: 'Флакон сыворотки' }],
    },
  ],
  texts: {
    'lotion-x-100': {
      seo: { title: 'Лосьон', description: 'Описание' },
      sections: [{ id: 'return', title: 'Возврат', text: 'Вернуть можно за {returns.days} дней.' }],
      faq: [{ q: 'Вопрос?', a: 'Ответ.' }],
    },
    'serum-x-12': {
      seo: { title: 'Сыворотка', description: 'Описание' },
      sections: [],
      faq: [],
    },
  },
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

  it('акцент (site.featured, N107): товар существует и виден', () => {
    expect(
      errorsOf((c) => {
        c.site.featured.productIds = ['net-takogo'];
      }),
    ).toMatch(/site\.featured: нет товара «net-takogo»/);
    expect(
      errorsOf((c) => {
        c.products[0]!.visible = false;
      }),
    ).toMatch(/site\.featured: товар «lotion-x-100» скрыт/);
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

  it('together: нет такого товара или сам с собой — ошибка (N58)', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.together = ['net-takogo'];
      }),
    ).toContain('together — нет товара «net-takogo»');
    expect(
      errorsOf((c) => {
        c.products[0]!.together = [c.products[0]!.id];
      }),
    ).toContain('together — товар не может идти вместе с собой');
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

  it('карточка: срок результата — только общим графиком (card.json → course), не разделом товара', () => {
    expect(
      errorsOf((c) => {
        c.texts['lotion-x-100']!.sections.push({
          id: 'result',
          title: 'Когда ждать',
          text: 'Через месяц.',
        });
      }),
    ).toContain('course');
  });

  it('тексты карточки (product-texts/<id>.json): у каждого товара свой файл', () => {
    expect(
      errorsOf((c) => {
        delete c.texts['serum-x-12'];
      }),
    ).toContain('product-texts/serum-x-12.json');
  });

  it('тексты карточки: файл без товара — ошибка (id переименовали, файл забыли)', () => {
    expect(
      errorsOf((c) => {
        c.texts['net-takogo'] = { seo: { title: 'Т', description: 'О' }, sections: [], faq: [] };
      }),
    ).toContain('product-texts/net-takogo.json');
  });

  it('тексты карточки: ошибка схемы называет файл', () => {
    expect(
      errorsOf((c) => {
        (c.texts['serum-x-12'] as { seo?: unknown }).seo = undefined;
      }),
    ).toContain('product-texts/serum-x-12.json');
  });

  it('отзывы (reviews.json): товар существует, оценка 1–5, дата ГГГГ-ММ-ДД', () => {
    const review = {
      productId: 'lotion-x-100',
      name: 'Ольга',
      rating: 5 as const,
      weeks: 8,
      text: 'Пришло быстро, пользуюсь вторую неделю.',
      date: '2026-12-01',
    };
    expect(
      errorsOf((c) => {
        c.reviews = [review];
      }),
    ).toBe('');
    expect(
      errorsOf((c) => {
        c.reviews = [{ ...review, productId: 'net-takogo' }];
      }),
    ).toMatch(/нет товара «net-takogo»/);
    expect(
      errorsOf((c) => {
        c.reviews = [{ ...review, rating: 6 as unknown as 5 }];
      }),
    ).toMatch(/reviews/);
    expect(
      errorsOf((c) => {
        c.reviews = [{ ...review, date: '1 декабря' }];
      }),
    ).toMatch(/reviews/);
  });

  it('отзыв с обещанием результата («вылечила») роняет сборку — переписать с автором', () => {
    expect(
      errorsOf((c) => {
        c.reviews = [
          {
            productId: 'lotion-x-100',
            name: 'Ольга',
            rating: 5,
            text: 'Лосьон вылечил мои волосы за месяц.',
            date: '2026-12-01',
          },
        ];
      }),
    ).toMatch(/стоп-слово/);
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
        c.texts['lotion-x-100']!.sections = [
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

  it('название магазина не вписывают руками — только {shop} (N113)', () => {
    expect(
      errorsOf((c) => {
        c.home.seo.title = 'Главная — Магазин';
      }),
    ).toContain('content.home.seo.title: название «Магазин» вписано руками, пишите {shop}');
    expect(
      errorsOf((c) => {
        c.home.seo.title = 'Главная — {shop}';
      }),
    ).toBe('');
    expect(
      errorsOf((c) => {
        c.home.seo.description = '«Магазин» — интернет-магазин';
      }),
    ).toContain('вписано руками');
  });

  it('у бренда с двумя видимыми товарами должна быть страница-подборка (задача 14)', () => {
    expect(
      errorsOf((c) => {
        c.collections = c.collections.filter((x) => x.path !== '/brend-x');
      }),
    ).toContain('бренд «Бренд»: 2 товара, нет подборки');
  });

  it('ошибка схемы: не число вместо цены', () => {
    expect(
      errorsOf((c) => {
        (c.products[0] as unknown as Record<string, unknown>)['price'] = 'дорого';
      }),
    ).toContain('price');
  });

  it('новые типы товара проходят схему: маска, спрей, гель, крем, прибор', () => {
    for (const type of ['mask', 'spray', 'gel', 'cream', 'device'] as const) {
      expect(
        errorsOf((c) => {
          c.products[1]!.type = type;
        }),
      ).toBe('');
    }
  });

  it('под заказ (onOrder) — допустимое поле товара (хранится, не показывается — N107)', () => {
    expect(
      errorsOf((c) => {
        c.products[1]!.onOrder = true;
      }),
    ).toBe('');
  });

  it('объёмы одного товара: подписи в группе не повторяются', () => {
    expect(
      errorsOf((c) => {
        c.products[1]!.type = 'lotion';
        c.products[0]!.volume = { group: 'x', label: '100 мл' };
        c.products[1]!.volume = { group: 'x', label: '200 мл' };
      }),
    ).toBe('');
    expect(
      errorsOf((c) => {
        c.products[1]!.type = 'lotion';
        c.products[0]!.volume = { group: 'x', label: '100 мл' };
        c.products[1]!.volume = { group: 'x', label: '100 мл' };
      }),
    ).toMatch(/объём «100 мл» в группе «x» повторяется/);
  });

  it('объёмы одного товара: в группе товары одного типа', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.volume = { group: 'x', label: '100 мл' };
        c.products[1]!.volume = { group: 'x', label: '200 мл' };
        c.products[1]!.type = 'shampoo';
      }),
    ).toMatch(/группе «x».*разного типа/);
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

describe('validateContent — витрины (задача 04)', () => {
  const landing = (c: ContentInput) => c.landings[0]!;
  const block = (c: ContentInput, i: number) =>
    landing(c).blocks[i] as unknown as Record<string, unknown>;

  it('неизвестный вид блока роняет сборку', () => {
    const errors = errorsOf((c) => {
      landing(c).blocks.push({ type: 'carousel' } as never);
    });
    expect(errors).toContain('landings.0.blocks.7');
  });

  it('лишнее поле в блоке — ошибка (опечатка не пройдёт молча)', () => {
    expect(
      errorsOf((c) => {
        block(c, 0)['headlline'] = 'x';
      }),
    ).toContain('landings.0.blocks.0');
  });

  it('пустая витрина и пустой список — ошибки', () => {
    expect(
      errorsOf((c) => {
        landing(c).blocks = [];
      }),
    ).toContain('landings.0.blocks');
    expect(
      errorsOf((c) => {
        block(c, 1)['productIds'] = [];
      }),
    ).toContain('landings.0.blocks.1.productIds');
  });

  it('hero и products ссылаются на существующий товар', () => {
    expect(
      errorsOf((c) => {
        block(c, 0)['productId'] = 'net-takogo';
      }),
    ).toContain('net-takogo');
    expect(
      errorsOf((c) => {
        block(c, 1)['productIds'] = ['serum-x-12', 'net-drugogo'];
      }),
    ).toContain('net-drugogo');
  });

  it('скрытый товар в блоке — не ошибка: страница покажет «Сейчас нет»', () => {
    const c = valid();
    c.products[0]!.visible = false;
    c.site.featured.productIds = ['serum-x-12'];
    expect(validateContent(c)).toEqual([]);
  });

  it('дубль адреса витрины', () => {
    const c = valid();
    c.landings.push({ ...landing(c) });
    expect(validateContent(c)).toContain('Дубль адреса страницы: /boroda');
  });

  it('адрес витрины не должен совпадать с разделом, служебной страницей и товарами', () => {
    for (const path of ['/protiv-vypadeniya', '/zakaz', '/spasibo', '/tovar']) {
      const c = valid();
      landing(c).path = path;
      expect(validateContent(c).join(' | '), path).toContain(path);
    }
  });

  it('адрес витрины: латиница, один уровень, без «/» на конце', () => {
    for (const path of ['boroda', '/Boroda', '/boroda/', '/a/b', '/']) {
      const c = valid();
      landing(c).path = path;
      expect(validateContent(c).length, path).toBeGreaterThan(0);
    }
  });

  it('стоп-слова D53 и неизвестные подстановки проверяются и в витринах', () => {
    expect(
      errorsOf((c) => {
        block(c, 6)['text'] = 'Мы гарантируем результат.';
      }),
    ).toContain('content.landings.0.blocks.6.text');
    expect(
      errorsOf((c) => {
        block(c, 6)['text'] = 'Доставка {delivery.cost}';
      }),
    ).toContain('delivery.cost');
  });
});

describe('validateContent — подборки (задача 05)', () => {
  const collection = (c: ContentInput, i = 0) => c.collections[i]!;

  it('дубль адреса подборки', () => {
    const c = valid();
    c.collections.push({ ...collection(c) });
    expect(validateContent(c)).toContain('Дубль адреса подборки: /protiv-vypadeniya');
  });

  it('подборка может занять адрес раздела, но не витрины и не служебной страницы', () => {
    for (const path of ['/zakaz', '/tovary', '/boroda']) {
      const c = valid();
      collection(c).path = path;
      expect(validateContent(c).join(' | '), path).toContain(path);
    }
  });

  it('родитель существует, стоит на один уровень выше и совпадает с началом адреса', () => {
    expect(
      errorsOf((c) => {
        collection(c, 1).parent = '/net-takoj';
      }),
    ).toContain('/net-takoj');
    expect(
      errorsOf((c) => {
        collection(c, 1).path = '/drugoe/syvorotki';
      }),
    ).toContain('/drugoe/syvorotki');
    expect(
      errorsOf((c) => {
        delete collection(c, 1).parent;
      }),
    ).toContain('/protiv-vypadeniya/syvorotki');
  });

  it('раздел в условии описан в site.json; пустое условие и неверный тип — ошибки', () => {
    expect(
      errorsOf((c) => {
        collection(c).filter = { section: ['net-takogo'] };
      }),
    ).toContain('net-takogo');
    expect(
      errorsOf((c) => {
        collection(c).filter = {};
      }),
    ).toContain('collections.0.filter');
    expect(
      errorsOf((c) => {
        collection(c).filter = { type: ['krem' as never] };
      }),
    ).toContain('collections.0.filter');
  });

  it('бренд в условии есть у товара; группы и чипы каталога — существующие подборки (N101)', () => {
    expect(
      errorsOf((c) => {
        collection(c).filter = { brand: ['Нет такого'] };
      }),
    ).toContain('Нет такого');
    const errors = errorsOf((c) => {
      c.site.catalog.groups = ['/net-takoj'];
      c.site.catalog.links = [{ title: 'Тип', paths: ['/i-takoj-net'] }];
    });
    expect(errors).toContain('нет подборки «/net-takoj»');
    expect(errors).toContain('нет подборки «/i-takoj-net»');
  });

  it('фильтры каталога (N105): ключи и варианты не повторяются, у варианта есть товары, задачи товара описаны', () => {
    const errors = errorsOf((c) => {
      const [facet] = c.facets;
      if (!facet) throw new Error('нет фильтра в примере');
      facet.options.push(
        { id: 'vypadenie', title: 'Ещё раз', filter: { section: ['vypadenie'] } },
        { id: 'pusto', title: 'Пусто', filter: { brand: ['Нет такого'] } },
      );
      c.facets.push({ ...facet, options: facet.options.slice(0, 1) });
      c.products[0]!.concerns = ['neopisana'];
    });
    expect(errors).toContain('ключ фильтра «zadacha» повторяется');
    expect(errors).toContain('вариант «vypadenie» повторяется');
    expect(errors).toContain('вариант «pusto» — ни одного товара');
    expect(errors).toContain('задача «neopisana» — нет варианта фильтра');
  });

  it('стоп-слова D53 и подстановки проверяются и в подборках', () => {
    expect(
      errorsOf((c) => {
        collection(c).intro = 'Вылечит облысение.';
      }),
    ).toContain('content.collections.0.intro');
    expect(
      errorsOf((c) => {
        collection(c).text = 'Доставка {delivery.cost}';
      }),
    ).toContain('delivery.cost');
  });
});

describe('validateContent: главная, служебные страницы, аналитика (задача 08)', () => {
  const errorsOf = (c: ContentInput) => validateContent(c).join('\n');

  it('главная: нет товара в блоке → ошибка с путём', () => {
    const c = valid();
    c.home.blocks.push({ type: 'products', productIds: ['net-takogo'] });
    expect(errorsOf(c)).toContain('home.blocks.2: нет товара «net-takogo»');
  });

  it('ссылка блока links на несуществующую страницу → ошибка', () => {
    const c = valid();
    c.home.blocks.push({ type: 'links', items: [{ title: 'Куда', path: '/nigde' }] });
    expect(errorsOf(c)).toContain('home.blocks.2: нет страницы «/nigde»');
  });

  it('links на подборку, витрину, каталог, подбор и служебную страницу проходит', () => {
    const c = valid();
    c.home.blocks.push({
      type: 'links',
      items: ['/protiv-vypadeniya/syvorotki', '/boroda', '/tovary', '/kontakty', '/podbor'].map(
        (path) => ({
          title: 'x',
          path,
        }),
      ),
    });
    expect(validateContent(c)).toEqual([]);
  });

  it('блок links не принимает пустой список', () => {
    const c = valid();
    c.home.blocks.push({ type: 'links', items: [] });
    expect(errorsOf(c)).toContain('home.blocks.2.items');
  });

  it('служебные страницы: не хватает одной из четырёх → ошибка', () => {
    const c = valid();
    c.pages = c.pages.filter((p) => p.path !== '/politika');
    expect(errorsOf(c)).toContain('pages: нет страницы «/politika»');
  });

  it('служебные страницы: дубль и чужой адрес не проходят', () => {
    const c = valid();
    c.pages.push({ ...c.pages[0]! });
    expect(errorsOf(c)).toContain('Дубль адреса страницы: /dostavka-oplata');
    const d = valid();
    d.pages[0] = { ...d.pages[0]!, path: '/chto-to' };
    expect(validateContent(d).join(' | ')).toContain('pages: нет страницы «/dostavka-oplata»');
  });

  it('Метрика включена без номера счётчика → ошибка; с номером — нет', () => {
    const c = valid();
    c.analytics.metrika = { enabled: true, counterId: 0 };
    expect(errorsOf(c)).toContain('analytics.metrika: включена, но нет номера');
    c.analytics.metrika = { enabled: true, counterId: 12345678 };
    expect(validateContent(c)).toEqual([]);
  });

  it('стоп-слова проверяются и в тексте служебных страниц', () => {
    const c = valid();
    c.pages[0] = { ...c.pages[0]!, blocks: [{ type: 'text', text: 'Мы гарантируем рост.' }] };
    expect(errorsOf(c)).toContain('content.pages.0.blocks.0.text: стоп-слово');
  });
});

describe('validateContent: тег Google (аналитика и реклама)', () => {
  const errorsOf = (c: ContentInput) => validateContent(c).join('\n');

  it('включён без номера тега → ошибка; G- и AW- проходят', () => {
    const c = valid();
    c.analytics.google = { enabled: true, tagId: '', conversion: '' };
    expect(errorsOf(c)).toContain('analytics.google: включён, но нет номера тега');
    c.analytics.google = { enabled: true, tagId: 'G-ABC123', conversion: '' };
    expect(validateContent(c)).toEqual([]);
    c.analytics.google = { enabled: true, tagId: 'AW-123456789', conversion: '' };
    expect(validateContent(c)).toEqual([]);
  });

  it('метка конверсии неверного вида → ошибка; верная проходит', () => {
    const c = valid();
    c.analytics.google = { enabled: true, tagId: 'AW-123456789', conversion: '123/abc' };
    expect(errorsOf(c)).toContain('analytics.google.conversion');
    c.analytics.google.conversion = 'AW-123456789/AbCdEf';
    expect(validateContent(c)).toEqual([]);
  });
});

describe('validateContent — подбор (задача 06)', () => {
  it('правило и добавка ссылаются на существующий товар', () => {
    expect(
      errorsOf((c) => {
        const rule = c.quiz.rules[1]!;
        if (rule.result.kind === 'product') rule.result.productIds = ['net-tovara'];
      }),
    ).toContain('net-tovara');
    expect(
      errorsOf((c) => {
        c.quiz.addons[0]!.productId = 'net-dobavki';
      }),
    ).toContain('net-dobavki');
  });

  it('баллы, «лучшие в правиле» и причины товара — на существующие товары и вопросы (N115)', () => {
    expect(errorsOf((c) => (c.quiz.boosts[0]!.productIds = ['net-v-balle']))).toContain(
      'net-v-balle',
    );
    expect(errorsOf((c) => (c.quiz.boosts[0]!.when = { pol: ['drugoe'] }))).toContain('drugoe');
    expect(errorsOf((c) => (c.quiz.productReasons = { 'net-prichiny': ['Факт'] }))).toContain(
      'net-prichiny',
    );
    expect(
      errorsOf((c) => {
        const rule = c.quiz.rules[1]!;
        if (rule.result.kind === 'product') rule.result.best = ['serum-x-12'];
      }),
    ).toContain('serum-x-12');
  });

  it('условия правил и добавок — существующие вопросы и варианты', () => {
    expect(errorsOf((c) => (c.quiz.rules[0]!.when = { vozrast: ['30'] }))).toContain('vozrast');
    expect(errorsOf((c) => (c.quiz.addons[0]!.when = { pol: ['drugoe'] }))).toContain('drugoe');
  });

  it('showIf — только на более ранний вопрос и существующий вариант', () => {
    expect(
      errorsOf((c) => {
        c.quiz.questions[0]!.showIf = { pol: ['zhen'] };
      }),
    ).toContain('более ранний');
    expect(
      errorsOf((c) => {
        c.quiz.questions[1]!.showIf = { cel: ['rost'] };
      }),
    ).toContain('rost');
  });

  it('последнее правило подходит всем (when: {})', () => {
    expect(errorsOf((c) => c.quiz.rules.pop())).toContain('последнее правило');
  });

  it('дубли вопросов, вариантов и правил', () => {
    expect(errorsOf((c) => (c.quiz.questions[1]!.id = 'cel'))).toContain('cel');
    expect(
      errorsOf((c) => {
        c.quiz.questions[1]!.options[1]!.id = 'zhen';
      }),
    ).toContain('zhen');
    expect(errorsOf((c) => (c.quiz.rules[1]!.id = 'zhen'))).toContain('Дубль');
  });

  it('вариант с флагом — флаг есть в features.json', () => {
    expect(
      errorsOf((c) => {
        c.quiz.questions[0]!.options[1]!.feature = 'netFlaga';
      }),
    ).toContain('netFlaga');
  });

  it('запрет на товаре (excludeIf) — существующие вопросы и варианты', () => {
    expect(
      errorsOf((c) => {
        c.products[0]!.excludeIf = { pol: ['zhen'], sobytie: ['rody'] };
      }),
    ).toContain('sobytie');
    expect(
      errorsOf((c) => {
        c.products[0]!.excludeIf = { pol: ['zhenshina'] };
      }),
    ).toContain('zhenshina');
  });

  it('id вопроса и варианта — только латиница и цифры (знаки заняты в ?o=)', () => {
    expect(errorsOf((c) => (c.quiz.questions[1]!.id = 'po-l'))).toContain('quiz');
  });
});

describe('validateContent — страницы из блоков (задача 15)', () => {
  const all = (c: ContentInput) => validateContent(c).join('\n');
  const boroda = (c: ContentInput) => c.landings[0]!;
  const raw = (block: unknown) => block as Record<string, unknown>;

  it('тон и якорь — у любого блока; неизвестный тон — ошибка', () => {
    const c = valid();
    raw(boroda(c).blocks[2])['tone'] = 'soft';
    raw(boroda(c).blocks[3])['tone'] = 'dark';
    raw(boroda(c).blocks[5])['anchor'] = 'voprosy';
    expect(validateContent(c)).toEqual([]);
    raw(boroda(c).blocks[2])['tone'] = 'pink';
    expect(all(c)).toContain('landings.0.blocks.2.tone');
  });

  it('якорь: латиница и дефисы, на странице не повторяется (на разных страницах — можно)', () => {
    const c = valid();
    raw(boroda(c).blocks[1])['anchor'] = 'kak-zakazat';
    raw(c.home.blocks[1])['anchor'] = 'kak-zakazat';
    expect(validateContent(c)).toEqual([]);
    raw(boroda(c).blocks[2])['anchor'] = 'kak-zakazat';
    expect(all(c)).toContain('landings.0: якорь «kak-zakazat» повторяется');
    raw(boroda(c).blocks[2])['anchor'] = 'Kak zakazat';
    expect(all(c)).toContain('landings.0.blocks.2.anchor');
  });

  it('layout — только у links: список или плитки', () => {
    const c = valid();
    raw(c.home.blocks[1])['layout'] = 'tiles';
    expect(validateContent(c)).toEqual([]);
    raw(c.home.blocks[1])['layout'] = 'grid';
    expect(all(c)).toContain('home.blocks.1.layout');
    const d = valid();
    raw(boroda(d).blocks[2])['layout'] = 'list';
    expect(all(d)).toContain('landings.0.blocks.2');
  });

  it('блок contacts — без полей (контакты из site.json)', () => {
    const c = valid();
    c.pages[3]!.blocks.push({ type: 'contacts' });
    expect(validateContent(c)).toEqual([]);
  });

  it('h1 — один источник: поле h1 или первый блок hero', () => {
    const twoH1 = valid();
    twoH1.pages[0]!.blocks.unshift({ type: 'hero', headline: 'Ещё', productId: 'lotion-x-100' });
    expect(all(twoH1)).toContain('pages.0: два источника h1');

    const noH1 = valid();
    boroda(noH1).blocks.shift();
    expect(all(noH1)).toContain('landings.0: нет h1');

    const notFirst = valid();
    boroda(notFirst).blocks.push(boroda(notFirst).blocks[0]!);
    expect(all(notFirst)).toContain('landings.0.blocks.7: hero — только первым блоком');

    const home = valid();
    home.home.blocks.reverse();
    expect(all(home)).toContain('home.blocks.1: hero — только первым блоком');
  });

  it('витрины и служебные страницы — одна схема: у витрины может быть h1 и noindex', () => {
    const c = valid();
    boroda(c).blocks.shift();
    boroda(c).h1 = 'Борода';
    boroda(c).noindex = true;
    expect(validateContent(c)).toEqual([]);
  });

  it('адрес страницы уникален в обоих файлах и не занят подборкой, разделом или служебным адресом', () => {
    const twin = valid();
    boroda(twin).path = '/kontakty';
    expect(all(twin)).toContain('Дубль адреса страницы: /kontakty');
    for (const path of ['/protiv-vypadeniya', '/podbor', '/tovary']) {
      const c = valid();
      c.pages.push({ ...c.pages[0]!, path });
      expect(all(c), path).toContain(`адрес ${path} занят`);
    }
  });

  it('адрес на «/_» — только у закрытой страницы (noindex)', () => {
    const c = valid();
    c.pages.push({ ...c.pages[0]!, path: '/_bloki' });
    expect(all(c)).toContain('pages.4: адрес на «/_» — только с noindex');
    c.pages[4]!.noindex = true;
    expect(validateContent(c)).toEqual([]);
  });

  it('меню и подвал: ссылки на существующие страницы, товары и якоря', () => {
    const c = valid();
    raw(c.home.blocks[1])['anchor'] = 'kuda';
    c.site.nav.header.push(
      { title: 'Подбор', path: '/podbor' },
      { title: 'Лосьон', path: '/tovar/losyon-x' },
      { title: 'Куда', path: '/#kuda' },
      { title: 'Борода', path: '/boroda' },
    );
    expect(validateContent(c)).toEqual([]);

    c.site.nav.header.push({ title: 'Нет', path: '/nigde' });
    c.site.nav.footer[0]!.links.push({ title: 'Якорь', path: '/#net-yakorya' });
    const errors = all(c);
    expect(errors).toContain('site.nav.header.5: нет страницы «/nigde»');
    expect(errors).toContain('site.nav.footer.0.links.4: на странице «/» нет якоря «net-yakorya»');
  });

  it('якорь проверяется и в блоке links', () => {
    const c = valid();
    c.home.blocks.push({ type: 'links', items: [{ title: 'Куда', path: '/boroda#faq' }] });
    expect(all(c)).toContain('home.blocks.2: на странице «/boroda» нет якоря «faq»');
  });

  it('подвал: все служебные страницы на месте; меню не ведёт на закрытую страницу', () => {
    const c = valid();
    c.site.nav.footer[0]!.links.pop();
    expect(all(c)).toContain('site.nav.footer: нет ссылки на «/kontakty»');

    const d = valid();
    d.pages[1]!.noindex = true;
    expect(all(d)).toContain('site.nav.footer.0.links.1: «/vozvrat» закрыта от поиска');
  });

  it('подвал не ведёт на подборку, где нечего показать (N61: тупик «Сейчас нет в продаже»)', () => {
    const c = valid();
    c.site.nav.footer[0]!.links.push({ title: 'Сыворотки', path: '/protiv-vypadeniya/syvorotki' });
    expect(validateContent(c)).toEqual([]);
    for (const p of c.products) p.visible = false;
    expect(all(c)).toContain(
      'site.nav.footer.0.links.4: в подборке «/protiv-vypadeniya/syvorotki» нет товаров',
    );
  });

  it('график курса с особенностью товара (N61): товар должен существовать', () => {
    const c = valid();
    boroda(c).blocks.push({ type: 'timeline', title: 'Чего ждать', productId: 'lotion-x-100' });
    expect(validateContent(c)).toEqual([]);
    boroda(c).blocks.push({ type: 'timeline', title: 'Чего ждать', productId: 'net-takogo' });
    expect(all(c)).toContain('нет товара «net-takogo»');
  });

  it('скрытый товар — не в меню', () => {
    const c = valid();
    c.products[0]!.visible = false;
    c.site.nav.header.push({ title: 'Лосьон', path: '/tovar/losyon-x' });
    expect(all(c)).toContain('site.nav.header.1: нет страницы «/tovar/losyon-x»');
  });
});

describe('validateContent: блоки главной (задача 15)', () => {
  const all = (c: ContentInput) => validateContent(c).join('\n');
  const intro = {
    type: 'intro' as const,
    headline: 'Волосы выпадают сильнее обычного?',
    action: { title: 'Подобрать средство за 1 минуту', path: '/podbor' },
    checks: [{ title: 'Оплата при получении.', text: 'Платите на почте.' }],
    photo: { src: 'home-hero', alt: '' },
  };
  const chips = () => ({
    type: 'quizChips' as const,
    title: 'Чего хотите добиться?',
    items: [
      { cel: 'vypadenie', label: 'Остановить выпадение' },
      { cel: 'boroda', label: 'Бороду', feature: 'boroda' },
    ],
  });
  const withHome = (...blocks: unknown[]) => {
    const c = valid();
    c.home.blocks = blocks as ContentInput['home']['blocks'];
    return c;
  };

  it('intro даёт h1 — только первым; кнопка ведёт на существующую страницу', () => {
    expect(validateContent(withHome(intro, chips()))).toEqual([]);
    expect(all(withHome(chips(), intro))).toContain('home.blocks.1: intro — только первым блоком');
    expect(all(withHome({ ...intro, action: { title: 'Куда', path: '/nigde' } }))).toContain(
      'home.blocks.0: нет страницы «/nigde»',
    );
  });

  it('чипы совпадают с вопросом 1 подбора: тот же вопрос, варианты и подписи — человек узнаёт его в подборе', () => {
    const title = chips();
    title.title = 'Что вас беспокоит?';
    expect(all(withHome(intro, title))).toContain(
      'home.blocks.1: заголовок «Что вас беспокоит?» ≠ вопросу 1 подбора «Чего хотите добиться?»',
    );

    const unknown = chips();
    unknown.items[0]!.cel = 'lysina';
    expect(all(withHome(intro, unknown))).toContain(
      'home.blocks.1.items.0: в вопросе 1 подбора нет варианта «lysina» — ?cel= не примет',
    );

    const label = chips();
    label.items[0]!.label = 'Выпадают';
    expect(all(withHome(intro, label))).toContain(
      'home.blocks.1.items.0: подпись и пояснение — как у варианта «vypadenie» в подборе',
    );

    const hint = chips();
    raw(hint.items[1])['hint'] = 'Редкая';
    expect(all(withHome(intro, hint))).toContain(
      'home.blocks.1.items.1: подпись и пояснение — как у варианта «boroda» в подборе',
    );

    const feature = chips();
    delete raw(feature.items[1])['feature'];
    expect(all(withHome(intro, feature))).toContain(
      'home.blocks.1.items.1: флаг — как у варианта «boroda» в подборе (boroda)',
    );
  });

  it('товары — всегда карточками (N60); курс — с пояснением и «Кому это может не помочь»', () => {
    const c = withHome(
      intro,
      { type: 'products', productIds: ['lotion-x-100'] },
      {
        type: 'timeline',
        title: 'Как идёт курс',
        text: 'Волосы растут медленно.',
        items: [{ when: '1-й месяц', text: 'Изменений обычно нет.' }],
        note: 'Сроки примерные.',
        caution: { title: 'Кому это может не помочь', items: ['Круглые проплешины — к врачу.'] },
      },
    );
    expect(validateContent(c)).toEqual([]);
    // Списка с «В заказ» больше нет: поле layout у товаров — ошибка данных
    raw(c.home.blocks[1])['layout'] = 'list';
    expect(all(c)).toContain('home.blocks.1');
  });
});

const raw = (value: unknown) => value as Record<string, unknown>;
