import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../../domain/schema';
import { MemoryCaptcha, MemoryNotifier, MemoryStorage } from './adapters/memory';
import { handleOrder, type OrderDeps } from './order';

const ORIGIN = 'https://gustota.by';

const product = (patch: Partial<Product>): Product => ({
  id: 'lotion-x-100',
  slug: 'losyon-x',
  kind: 'single',
  section: 'vypadenie',
  type: 'lotion',
  name: 'Лосьон против выпадения',
  brand: 'Бренд',
  purpose: 'Для проверки',
  visible: true,
  inStock: true,
  price: 95,
  unitNames: ['флакон', 'флакона', 'флаконов'],
  daysPerUnit: 28,
  packs: [{ units: 1 }, { units: 3, price: 270, default: true, gift: 'Пипетка' }],
  components: [],
  similar: [],
  excludeIf: {},
  sections: [],
  faq: [],
  images: [{ src: 'x', alt: 'x' }],
  seo: { title: 't', description: 'd' },
  ...patch,
});

const products = [
  product({}),
  product({ id: 'hidden-x', slug: 'hidden-x', visible: false }),
  product({ id: 'out-x', slug: 'out-x', inStock: false }),
];

let storage: MemoryStorage;
let notifier: MemoryNotifier;
let logs: Record<string, unknown>[];
let deps: OrderDeps;

beforeEach(() => {
  storage = new MemoryStorage();
  notifier = new MemoryNotifier();
  logs = [];
  deps = {
    storage,
    notifier,
    captcha: new MemoryCaptcha(true),
    shop: {
      products,
      delivery: { price: 5, freeFrom: 300 },
      promos: [
        {
          code: 'ANNA10',
          partner: 'Анна, блогер',
          discount: { type: 'percent', value: 10 },
          minTotal: 0,
          active: true,
        },
      ],
    },
    allowedOrigins: [],
    ipSalt: 'salt',
    now: () => new Date('2026-11-11T12:00:00Z'),
    log: (entry) => logs.push(entry),
  };
});

let counter = 0;
const body = (patch: Record<string, unknown> = {}) => ({
  clientOrderId: `order-${String(++counter).padStart(4, '0')}`,
  lines: [{ productId: 'lotion-x-100', units: 3 }],
  recipient: { name: 'Иванова Анна', phone: '+375 29 123-45-67' },
  office: { city: 'Смолевичи', index: '222201' },
  promo: null,
  remindRefill: true,
  attribution: { entry: '/tovar/losyon-x' },
  clientTotal: 27500,
  captchaToken: 'token',
  website: '',
  ...patch,
});

const post = (
  data: unknown,
  {
    origin = ORIGIN,
    ip = '1.2.3.4',
    raw,
  }: { origin?: string | null; ip?: string; raw?: string } = {},
) =>
  handleOrder(
    new Request(`${ORIGIN}/api/order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': ip,
        ...(origin === null ? {} : { Origin: origin }),
      },
      body: raw ?? JSON.stringify(data),
    }),
    deps,
  );

const json = (response: Response) => response.json<Record<string, unknown>>();

describe('handleOrder', () => {
  it('201: заказ сохранён, номер с 1001, друг получил сообщение с суммой и подарком', async () => {
    const response = await post(body());
    expect(response.status).toBe(201);
    expect(await json(response)).toEqual({ number: '1001', total: 27500 });
    expect(storage.orders).toHaveLength(1);
    expect(notifier.placed[0]).toMatchObject({
      number: '1001',
      stored: true,
      total: 27500,
      captchaOk: true,
      refusals: 0,
      recipient: { phone: '+375291234567' },
      lines: [{ productId: 'lotion-x-100', units: 3, price: 27000, gift: 'Пипетка' }],
      attribution: { entry: '/tovar/losyon-x' },
    });
  });

  it('промокод пересчитывается сервером', async () => {
    const response = await post(body({ promo: 'anna10', clientTotal: 24800 }));
    expect(response.status).toBe(201);
    expect(notifier.placed[0]?.promo).toEqual({
      code: 'ANNA10',
      partner: 'Анна, блогер',
      status: 'applied',
    });
  });

  it('повтор того же clientOrderId (двойное нажатие) → 200, тот же номер, одно сообщение', async () => {
    const order = body();
    await post(order);
    const again = await post(order);
    expect(again.status).toBe(200);
    expect(await json(again)).toMatchObject({ number: '1001' });
    expect(storage.orders).toHaveLength(1);
    expect(notifier.placed).toHaveLength(1);
  });

  it('ловушка заполнена → 201 с выдуманным номером, ничего не сохранено и не отправлено', async () => {
    const response = await post(body({ website: 'http://spam.example' }));
    expect(response.status).toBe(201);
    expect((await json(response))['number']).toMatch(/^\d{4}$/);
    expect(storage.orders).toHaveLength(0);
    expect(notifier.placed).toHaveLength(0);
  });

  it('> 5 заказов с одного адреса за 10 минут → 429; другой адрес проходит', async () => {
    for (let i = 0; i < 5; i++) expect((await post(body())).status).toBe(201);
    expect((await post(body())).status).toBe(429);
    expect((await post(body(), { ip: '5.6.7.8' })).status).toBe(201);
  });

  it('заказы старше 10 минут лимит не считает', async () => {
    for (let i = 0; i < 5; i++) await post(body());
    deps.now = () => new Date('2026-11-11T12:10:01Z');
    expect((await post(body())).status).toBe(201);
  });

  it('капча не прошла или токена нет → 201 с пометкой', async () => {
    deps.captcha = new MemoryCaptcha(false);
    expect((await post(body())).status).toBe(201);
    deps.captcha = new MemoryCaptcha(true);
    expect((await post(body({ captchaToken: null }))).status).toBe(201);
    expect(notifier.placed.map((o) => o.captchaOk)).toEqual([false, false]);
  });

  it('капча упала с ошибкой → заказ всё равно принят', async () => {
    deps.captcha = { verify: () => Promise.reject(new Error('timeout')) };
    expect((await post(body())).status).toBe(201);
    expect(notifier.placed[0]?.captchaOk).toBe(false);
  });

  it('чужой Origin или без Origin → 403', async () => {
    expect((await post(body(), { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post(body(), { origin: null })).status).toBe(403);
    expect(storage.orders).toHaveLength(0);
  });

  it('разрешённый Origin из настроек (локальная разработка) проходит', async () => {
    deps.allowedOrigins = ['http://localhost:4200'];
    expect((await post(body(), { origin: 'http://localhost:4200' })).status).toBe(201);
  });

  it('тело больше 10 КБ → 413', async () => {
    const response = await post(null, {
      raw: JSON.stringify(body({ website: 'x'.repeat(11_000) })),
    });
    expect(response.status).toBe(413);
  });

  it('не POST → 405; не JSON → 400', async () => {
    const get = await handleOrder(
      new Request(`${ORIGIN}/api/order`, { headers: { Origin: ORIGIN } }),
      deps,
    );
    expect(get.status).toBe(405);
    expect((await post(null, { raw: '{не json' })).status).toBe(400);
  });

  it('ошибки полей → 400 { fields }', async () => {
    const response = await post(body({ recipient: { name: ' ', phone: '123' } }));
    expect(response.status).toBe(400);
    const { fields } = await response.json<{ fields: Record<string, string> }>();
    expect(Object.keys(fields).sort()).toEqual(['name', 'phone']);
  });

  it('скрытый товар или нет в наличии → 422 со списком', async () => {
    const response = await post(
      body({
        lines: [
          { productId: 'hidden-x', units: 1 },
          { productId: 'out-x', units: 1 },
        ],
        clientTotal: 19000,
      }),
    );
    expect(response.status).toBe(422);
    expect(await json(response)).toEqual({ productIds: ['hidden-x', 'out-x'] });
    expect(storage.orders).toHaveLength(0);
  });

  it('сумма разошлась (подменённая или старая цена) → 409 с верной суммой', async () => {
    const response = await post(body({ clientTotal: 100 }));
    expect(response.status).toBe(409);
    expect(await json(response)).toEqual({ total: 27500 });
    expect(storage.orders).toHaveLength(0);
  });

  it('база упала, Telegram работает → 201, номер «T…», пометка и предупреждение в чат', async () => {
    storage.failing = true;
    const response = await post(body());
    expect(response.status).toBe(201);
    const { number } = await json(response);
    expect(number).toBe('T150000'); // 12:00 UTC = 15:00 Минск
    expect(notifier.placed[0]).toMatchObject({ number: 'T150000', stored: false });
    expect(notifier.alerts.join()).toContain('T150000');
  });

  it('база и Telegram недоступны → 503', async () => {
    storage.failing = true;
    notifier.failing = true;
    expect((await post(body())).status).toBe(503);
  });

  it('Telegram недоступен, база записала → 201 (заказ не потерян), заказ ждёт досылки', async () => {
    notifier.failing = true;
    expect((await post(body())).status).toBe(201);
    expect(storage.orders).toHaveLength(1);
    expect(await storage.unnotified(new Date('2026-11-11T13:00:00Z'), 10)).toHaveLength(1);
  });

  it('сообщение ушло → заказ помечен отправленным, досылать нечего', async () => {
    await post(body());
    expect(await storage.unnotified(new Date('2026-11-11T13:00:00Z'), 10)).toEqual([]);
  });

  it('у телефона был отказ → пометка с числом отказов', async () => {
    await post(body());
    storage.orders[0]!.status = 'refused';
    await post(body({ recipient: { name: 'Иванова Анна', phone: '80291234567' } }));
    expect(notifier.placed[1]?.refusals).toBe(1);
  });

  it('в журнале — номер заказа, без телефона, имени и адреса', async () => {
    await post(body());
    await post(body({ website: 'bot' }));
    await post(body({ clientTotal: 1 }));
    const text = JSON.stringify(logs);
    expect(text).toContain('1001');
    expect(text).not.toMatch(/375291234567|Иванова|Анна|1\.2\.3\.4|Смолевичи/);
  });
});
