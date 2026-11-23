// Отзыв (тикет 11): форма /otzyv, фото, ошибки у полей, настоящий Worker (капча, проверка файлов).
import { expect, test, type Page } from '@playwright/test';
import { LOTION, LOTION_ID, LOTION_NAME, watchCsp } from './helpers';

const ORIGIN = 'http://localhost:8787';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const TEXT = 'Пользуюсь два месяца, волос на расчёске заметно меньше.';

/** Капча Cloudflare держит соединения, «networkidle» не наступает — ждём заголовок и отклик Angular. */
const ready = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'Ваш отзыв', level: 1 })).toBeVisible();
  await page.waitForFunction(() =>
    document.querySelector('app-review')?.hasAttribute('ng-version'),
  );
};

const fillForm = async (page: Page) => {
  await page.getByLabel('Какое средство').selectOption(LOTION_ID);
  await page.getByLabel('4 из 5').click({ force: true });
  await page.getByLabel(/Сколько недель/).fill('8');
  await page.getByLabel('Ваш отзыв').fill(TEXT);
  await page.getByLabel('Как вас подписать').fill('Анна');
  await page.getByLabel(/Номер заказа или телефон/).fill('1042');
};

test.describe('форма отзыва', () => {
  test('закрыта от поиска; ссылка с товаром выбирает его', async ({ page }) => {
    const violations = watchCsp(page);
    await page.goto('/otzyv?tovar=dsd-de-luxe-3-4-dixidox-forte-10-ampul');
    await ready(page);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByLabel('Какое средство')).toHaveValue(LOTION_ID);
    expect(violations).toEqual([]);
  });

  test('пустая форма: ошибки у полей, на сервер ничего не уходит', async ({ page }) => {
    let called = false;
    await page.route('**/api/review', (route) => {
      called = true;
      return route.fulfill({ status: 201, json: { ok: true } });
    });
    await page.goto('/otzyv');
    await ready(page);
    await page.getByRole('button', { name: 'Отправить отзыв' }).click();
    await expect(page.getByText('Выберите товар')).toBeVisible();
    await expect(page.getByText('Поставьте оценку от 1 до 5')).toBeVisible();
    await expect(page.getByText(/Расскажите чуть подробнее/)).toBeVisible();
    await expect(page.getByText(/Напишите номер заказа/).first()).toBeVisible();
    expect(called).toBe(false);
  });

  test('отзыв с фото уходит multipart-ом, потом «Спасибо»', async ({ page }) => {
    await page.route('**/api/review', (route) =>
      route.fulfill({ status: 201, json: { ok: true } }),
    );
    await page.goto('/otzyv');
    await ready(page);
    await fillForm(page);
    await page.getByLabel(/Фото/).setInputFiles({
      name: 'result.jpg',
      mimeType: 'image/jpeg',
      buffer: JPEG,
    });
    const request = page.waitForRequest((r) => r.url().endsWith('/api/review'));
    await page.getByRole('button', { name: 'Отправить отзыв' }).click();
    const body = (await request).postDataBuffer()?.toString('latin1') ?? '';
    expect(body).toContain('name="productId"');
    expect(body).toContain(LOTION_ID);
    expect(body).toContain('filename="result.jpg"');
    expect(body).toContain('name="website"');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Спасибо за отзыв');
  });

  test('не картинка и больше трёх фото — понятное сообщение сразу', async ({ page }) => {
    await page.goto('/otzyv');
    await ready(page);
    await page.getByLabel(/Фото/).setInputFiles({
      name: 'a.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hi'),
    });
    await expect(page.getByText('Подойдут фото JPEG, PNG или WebP')).toBeVisible();
    const photo = { name: 'p.jpg', mimeType: 'image/jpeg', buffer: JPEG };
    await page.getByLabel(/Фото/).setInputFiles([photo, photo, photo, photo]);
    await expect(page.getByText('Не больше 3 фото')).toBeVisible();
  });

  test('сервер недоступен — предлагаем написать в Telegram, введённое не теряется', async ({
    page,
  }) => {
    await page.route('**/api/review', (route) => route.fulfill({ status: 503, json: {} }));
    await page.goto('/otzyv');
    await ready(page);
    await fillForm(page);
    await page.getByRole('button', { name: 'Отправить отзыв' }).click();
    await expect(page.getByText(/Не получилось отправить отзыв/)).toBeVisible();
    await expect(page.getByLabel('Ваш отзыв')).toHaveValue(TEXT);
  });

  test('на карточке отзывов пока нет — блока «Отзывы» нет', async ({ page }) => {
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: LOTION_NAME }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Отзывы', level: 2 })).toHaveCount(0);
  });
});

test.describe('POST /api/review на настоящем Worker', () => {
  const form = (patch: Record<string, string> = {}) => ({
    name: 'Анна',
    productId: LOTION_ID,
    rating: '5',
    weeks: '8',
    text: TEXT,
    contact: '1042',
    // тестовый секрет Turnstile принимает любой непустой токен
    captchaToken: 'XXXX.DUMMY.TOKEN.XXXX',
    website: '',
    ...patch,
  });
  const send = (
    request: Page['request'],
    fields: Record<string, string>,
    headers: Record<string, string> = { Origin: ORIGIN },
  ) =>
    request.post('/api/review', {
      headers,
      multipart: {
        ...fields,
        photos: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPEG },
      },
    });

  test('чужой Origin → 403', async ({ page }) => {
    const response = await send(page.request, form(), { Origin: 'https://evil.example' });
    expect(response.status()).toBe(403);
  });

  test('ошибки полей → 400 с текстами', async ({ page }) => {
    const response = await send(page.request, form({ rating: '9', text: 'коротко' }));
    expect(response.status()).toBe(400);
    const { fields } = (await response.json()) as { fields: Record<string, string> };
    expect(Object.keys(fields).sort()).toEqual(['rating', 'text']);
  });

  test('без токена капчи → 403 (для отзыва капча обязательна)', async ({ page }) => {
    const response = await send(page.request, form({ captchaToken: '' }));
    expect(response.status()).toBe(403);
  });

  test('всё верно, но Telegram в тестовой среде не настроен → 503, не 500', async ({ page }) => {
    // капчу сервер проверяет у Cloudflare по сети — до 3 с
    const response = await send(page.request, form());
    expect([201, 503]).toContain(response.status());
  });
});
