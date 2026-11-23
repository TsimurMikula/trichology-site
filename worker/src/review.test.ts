import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../../domain/schema';
import { MemoryCaptcha, MemoryNotifier, MemoryStorage } from './adapters/memory';
import { handleReview, type ReviewDeps } from './review';

const ORIGIN = 'https://gustota.by';
const products = [
  { id: 'lotion-x', name: 'Лосьон против выпадения' },
  { id: 'serum-y', name: 'Сыворотка' },
] as unknown as Product[];

const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4);
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2);

let storage: MemoryStorage;
let notifier: MemoryNotifier;
let logs: Record<string, unknown>[];
let deps: ReviewDeps;

beforeEach(() => {
  storage = new MemoryStorage();
  notifier = new MemoryNotifier();
  logs = [];
  deps = {
    storage,
    notifier,
    captcha: new MemoryCaptcha(true),
    products,
    allowedOrigins: [],
    now: () => new Date('2026-12-01T09:00:00Z'),
    log: (entry) => logs.push(entry),
  };
});

const fields = (patch: Record<string, string> = {}): Record<string, string> => ({
  name: 'Анна',
  productId: 'lotion-x',
  rating: '5',
  weeks: '8',
  text: 'Пользуюсь два месяца, волос на расчёске заметно меньше.',
  contact: '1001',
  captchaToken: 'token',
  website: '',
  ...patch,
});

const photo = (bytes: Uint8Array, name = 'a.jpg', type = 'image/jpeg') =>
  new File([bytes], name, { type });

const form = (data: Record<string, string>, files: File[] = []): FormData => {
  const f = new FormData();
  for (const [key, value] of Object.entries(data)) f.append(key, value);
  for (const file of files) f.append('photos', file);
  return f;
};

const post = (
  body: FormData | string,
  { origin = ORIGIN, type }: { origin?: string | null; type?: string } = {},
) =>
  handleReview(
    new Request(`${ORIGIN}/api/review`, {
      method: 'POST',
      headers: {
        ...(origin === null ? {} : { Origin: origin }),
        ...(type === undefined ? {} : { 'Content-Type': type }),
      },
      body,
    }),
    deps,
  );

const json = (response: Response) => response.json<Record<string, unknown>>();

/** Заказ 1001 с одной позицией — для проверки «покупал ли». */
const seedOrder = async (productId = 'lotion-x') => {
  await storage.save({
    clientOrderId: 'order-0001',
    createdAt: new Date('2026-10-01T10:00:00Z'),
    recipient: { name: 'Анна', phone: '+375291234567' },
    office: { city: 'Минск', index: null },
    lines: [{ productId, units: 1, price: 9500, name: 'x', gift: null }],
    goods: 9500,
    discount: 0,
    delivery: 500,
    total: 10000,
    promo: null,
    remindRefill: false,
    attribution: {},
    ipHash: 'h',
    captchaOk: true,
  });
};

describe('handleReview', () => {
  it('201: отзыв с двумя фото уходит другу, заказ найден и товар в нём есть', async () => {
    await seedOrder();
    const response = await post(form(fields(), [photo(JPEG), photo(PNG, 'b.png', 'image/png')]));
    expect(response.status).toBe(201);
    expect(notifier.reviews).toHaveLength(1);
    const sent = notifier.reviews[0]!;
    expect(sent.productName).toBe('Лосьон против выпадения');
    expect(sent.review).toMatchObject({ name: 'Анна', rating: 5, weeks: 8 });
    expect(sent.photos.map((p) => p.type)).toEqual(['image/jpeg', 'image/png']);
    expect(sent.check).toEqual({
      kind: 'order',
      number: '1001',
      found: true,
      status: 'new',
      boughtThis: true,
    });
  });

  it('заказ с другим товаром — boughtThis: false; такого заказа нет — found: false', async () => {
    await seedOrder('serum-y');
    await post(form(fields()));
    await post(form(fields({ contact: '1999' })));
    expect(notifier.reviews[0]?.check).toMatchObject({ found: true, boughtThis: false });
    expect(notifier.reviews[1]?.check).toMatchObject({ found: false, status: null });
  });

  it('вместо номера — телефон: проверка заказа не нужна', async () => {
    await post(form(fields({ contact: '80291234567' })));
    expect(notifier.reviews[0]?.check).toEqual({ kind: 'phone', phone: '+375291234567' });
  });

  it('база недоступна — отзыв всё равно доходит, без сведений о заказе', async () => {
    storage.failing = true;
    const response = await post(form(fields()));
    expect(response.status).toBe(201);
    expect(notifier.reviews[0]?.check).toMatchObject({ found: false });
    expect(logs).toContainEqual({ event: 'storage_error', step: 'review_order' });
  });

  it('400: ошибки у полей, друг ничего не получает', async () => {
    const response = await post(form(fields({ text: 'Хорошо', rating: '9' })));
    expect(response.status).toBe(400);
    const { fields: errors } = (await json(response)) as { fields: Record<string, string> };
    expect(Object.keys(errors).sort()).toEqual(['rating', 'text']);
    expect(notifier.reviews).toHaveLength(0);
  });

  it('ловушка: 201, ничего не отправлено', async () => {
    const response = await post(form(fields({ website: 'http://spam' })));
    expect(response.status).toBe(201);
    expect(notifier.reviews).toHaveLength(0);
  });

  it('капча обязательна (в отличие от заказа): нет токена или не прошла → 403', async () => {
    expect((await post(form(fields({ captchaToken: '' })))).status).toBe(403);
    deps.captcha = new MemoryCaptcha(false);
    const response = await post(form(fields()));
    expect(response.status).toBe(403);
    expect(await json(response)).toEqual({ error: 'captcha' });
    expect(notifier.reviews).toHaveLength(0);
  });

  it('чужой Origin и нет Origin → 403; не multipart → 415; не POST → 405', async () => {
    expect((await post(form(fields()), { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post(form(fields()), { origin: null })).status).toBe(403);
    expect((await post('{"a":1}', { type: 'application/json' })).status).toBe(415);
    const get = await handleReview(new Request(`${ORIGIN}/api/review`), deps);
    expect(get.status).toBe(405);
  });

  it('слишком большое тело → 413 (по Content-Length)', async () => {
    const response = await handleReview(
      new Request(`${ORIGIN}/api/review`, {
        method: 'POST',
        headers: {
          Origin: ORIGIN,
          'Content-Type': 'multipart/form-data; boundary=x',
          'Content-Length': String(30 * 1024 * 1024),
        },
        body: 'x',
      }),
      deps,
    );
    expect(response.status).toBe(413);
  });

  it('фото: больше трёх, пустое, не картинка внутри .jpg → 400 у поля photos', async () => {
    const many = [photo(JPEG), photo(JPEG), photo(JPEG), photo(JPEG)];
    for (const files of [
      many,
      [photo(new Uint8Array())],
      [photo(new TextEncoder().encode('<svg onload=alert(1)>'), 'x.jpg', 'image/jpeg')],
    ]) {
      const response = await post(form(fields(), files));
      expect(response.status).toBe(400);
      expect(Object.keys(((await json(response)) as { fields: object }).fields)).toEqual([
        'photos',
      ]);
    }
    expect(notifier.reviews).toHaveLength(0);
  });

  it('фото больше 5 МБ → 400', async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(JPEG);
    const response = await post(form(fields(), [photo(big)]));
    expect(response.status).toBe(400);
  });

  it('Telegram не принял → 503 (человек видит «напишите нам»)', async () => {
    notifier.failing = true;
    const response = await post(form(fields()));
    expect(response.status).toBe(503);
    expect(logs).toContainEqual({ event: 'notify_error', step: 'review' });
  });

  it('в журнал — только событие: ни имени, ни телефона, ни текста', async () => {
    await post(form(fields({ contact: '80291234567' })));
    const text = JSON.stringify(logs);
    expect(text).not.toMatch(/Анна|375|расчёске/);
    expect(logs).toContainEqual({ event: 'review_received', photos: 0 });
  });
});
