import { expect, test, type Page } from '@playwright/test';

const LOTION = '/tovar/losyon-protiv-vypadeniya-x';

const startOrder = async (page: Page) => {
  await page.goto(LOTION);
  await page.getByRole('link', { name: 'Заказать' }).click();
  await expect(page).toHaveURL(/\/zakaz$/);
  await expect(page.locator('.line')).toContainText('Лосьон против выпадения, 100 мл');
  await expect(page.locator('.line select')).toHaveValue('3');
};

const fillRecipient = async (page: Page) => {
  await page.getByLabel('Фамилия и имя').fill('Иванова Анна');
  await page.getByLabel('Телефон').fill('80291234567');
  await page.getByLabel('Город или населённый пункт').fill('Смолевичи');
  await page.getByLabel('Индекс (необязательно)').fill('222201');
};

test.describe('сквозной заказ', () => {
  test('карточка → заказ → «Заказ принят» с номером и суммой', async ({ page }) => {
    await startOrder(page);
    await expect(page.getByText('Мерная пипетка и памятка по применению')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('275 BYN');
    await fillRecipient(page);
    await page.getByText('Есть промокод?').click();
    await page.getByLabel('Промокод').fill('anna10');
    await expect(page.getByText('Скидка 27 BYN')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('248 BYN');

    await page.getByRole('button', { name: 'Заказать' }).click();
    // сервер проверяет капчу у Cloudflare по сети — до 3 с
    await expect(page).toHaveURL(/\/spasibo\?n=\d{4,}$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заказ принят');
    await expect(page.getByText(/Номер \d{4,}\./)).toBeVisible();
    await expect(page.getByText('248 BYN')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('после «цена обновилась» смена промокода возвращает расчёт сайта', async ({ page }) => {
    await page.route('**/api/order', (route) =>
      route.fulfill({ status: 409, json: { total: 30000 } }),
    );
    await startOrder(page);
    await fillRecipient(page);
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByText('Цена обновилась: к оплате 300 BYN.')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('300 BYN');
    await page.getByText('Есть промокод?').click();
    await page.getByLabel('Промокод').fill('ANNA10');
    await expect(page.locator('.row.sum')).toContainText('248 BYN');
  });

  test('после заказа черновик пуст', async ({ page }) => {
    await startOrder(page);
    await fillRecipient(page);
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page).toHaveURL(/\/spasibo/, { timeout: 15_000 });
    await page.goto('/zakaz');
    await expect(page.getByText('В заказе пока ничего нет.')).toBeVisible();
  });

  test('двойное нажатие — один запрос', async ({ page }) => {
    await startOrder(page);
    await fillRecipient(page);
    let posts = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/order') && r.method() === 'POST') posts++;
    });
    await page.getByRole('button', { name: 'Заказать' }).dblclick();
    await expect(page).toHaveURL(/\/spasibo/, { timeout: 15_000 });
    expect(posts).toBe(1);
  });

  test('пустые поля — ошибки у полей, заказ не уходит', async ({ page }) => {
    await startOrder(page);
    let posts = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/order')) posts++;
    });
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByText('Напишите фамилию и имя')).toBeVisible();
    await expect(page.getByText('Напишите телефон')).toBeVisible();
    await expect(page.getByText('Напишите город или населённый пункт')).toBeVisible();
    await expect(page.getByLabel('Фамилия и имя')).toBeFocused();
    expect(posts).toBe(0);
  });

  test('убрать позицию — пустой заказ', async ({ page }) => {
    await startOrder(page);
    await page.getByRole('button', { name: 'убрать' }).click();
    await expect(page.getByText('В заказе пока ничего нет.')).toBeVisible();
  });

  test('сайт не принял заказ (503) — кнопка «Отправить заказ в Telegram» с готовым текстом', async ({
    page,
  }) => {
    await page.route('**/api/order', (route) =>
      route.fulfill({ status: 503, json: { error: 'unavailable' } }),
    );
    await startOrder(page);
    await fillRecipient(page);
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByRole('button', { name: 'Отправить заказ в Telegram' })).toBeVisible();
    await expect(page.locator('.ready-text')).toContainText('Лосьон против выпадения, 100 мл ×3');
    await expect(page.locator('.ready-text')).toContainText('Иванова Анна');
    await expect(page).toHaveURL(/\/zakaz$/);
  });

  test('CSP не блокирует страницу заказа и капчу', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (m) => {
      if (m.text().includes('Content Security Policy')) violations.push(m.text());
    });
    const captchaScript = page.waitForRequest(/challenges\.cloudflare\.com\/turnstile/);
    await startOrder(page);
    await captchaScript; // капча на /zakaz действительно загружается
    // Turnstile держит сеть открытой (networkidle не наступит) — ждём выданный токен
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
      timeout: 15_000,
    });
    expect(violations).toEqual([]);
  });
});

test.describe('заказ до загрузки скриптов', () => {
  test('без JavaScript «Заказать» — ссылка с товаром и фасовкой', async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(LOTION);
    await expect(page.getByRole('link', { name: 'Заказать' })).toHaveAttribute(
      'href',
      '/zakaz?tovar=lotion-x-100&kol=3',
    );
    await page.close();
  });

  test('ссылка ?tovar=…&kol=6 кладёт товар в заказ и очищает адрес', async ({ page }) => {
    await page.goto('/zakaz?tovar=lotion-x-100&kol=6');
    await expect(page.locator('.line')).toContainText('Лосьон против выпадения, 100 мл');
    await expect(page.locator('.line select')).toHaveValue('6');
    await expect(page).toHaveURL(/\/zakaz$/);
  });
});

test.describe('защита /api/order', () => {
  const order = {
    clientOrderId: 'e2e-guard-0001',
    lines: [{ productId: 'lotion-x-100', units: 3 }],
    recipient: { name: 'Иванова Анна', phone: '+375291234567' },
    office: { city: 'Минск', index: null },
    clientTotal: 27500,
  };

  test('чужой сайт → 403', async ({ request }) => {
    const response = await request.post('/api/order', {
      headers: { Origin: 'https://evil.example' },
      data: order,
    });
    expect(response.status()).toBe(403);
  });

  test('подменённая цена → 409 с верной суммой', async ({ request, baseURL }) => {
    const response = await request.post('/api/order', {
      headers: { Origin: baseURL ?? '' },
      data: { ...order, clientTotal: 100 },
    });
    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({ total: 27500 });
  });
});
