import { expect, test, type Page } from '@playwright/test';
import { KIRKLAND, fillRecipient, submitOrder, watchCsp } from './helpers';

/** Заказ — на Kirkland: курс 3 шт. = 150 BYN, ниже порога бесплатной доставки, суммы целые. */
const KIRKLAND_NAME = 'Миноксидил 5 % Kirkland, 60 мл';

const startOrder = async (page: Page) => {
  await page.goto(KIRKLAND);
  await page.waitForLoadState('networkidle');
  // по умолчанию 1 флакон (N105) — курс выбираем сами
  await page.getByText('3 флакона').click();
  await page.getByRole('link', { name: 'Заказать' }).first().click();
  await expect(page).toHaveURL(/\/zakaz$/);
  await expect(page.locator('.line')).toContainText(KIRKLAND_NAME);
  await expect(page.locator('.line select')).toHaveValue('3');
};

test.describe('сквозной заказ', () => {
  test('карточка → заказ → «Заказ принят» с номером и суммой', async ({ page }) => {
    await startOrder(page);
    await expect(page.getByText('🎁 Дермароллер')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('155 BYN');
    await fillRecipient(page, { index: true });
    await page.getByText('Есть промокод?').click();
    await page.getByLabel('Промокод').fill('anna10');
    await expect(page.getByText('Скидка 15 BYN')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('140 BYN');

    await page.getByRole('button', { name: 'Заказать' }).click();
    // сервер проверяет капчу у Cloudflare по сети — до 3 с
    await expect(page).toHaveURL(/\/spasibo\?n=\d{4,}$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заказ принят');
    await expect(page.getByText(/Заказ № \d{4,}\./)).toBeVisible();
    await expect(page.getByText('140 BYN', { exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('после «цена обновилась» смена промокода возвращает расчёт сайта', async ({ page }) => {
    await page.route('**/api/order', (route) =>
      route.fulfill({ status: 409, json: { total: 30000 } }),
    );
    await startOrder(page);
    await fillRecipient(page, { index: true });
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByText('Цена обновилась: к оплате 300 BYN.')).toBeVisible();
    await expect(page.locator('.row.sum')).toContainText('300 BYN');
    await page.getByText('Есть промокод?').click();
    await page.getByLabel('Промокод').fill('ANNA10');
    await expect(page.locator('.row.sum')).toContainText('140 BYN');
  });

  test('после заказа черновик пуст', async ({ page }) => {
    await startOrder(page);
    await fillRecipient(page, { index: true });
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page).toHaveURL(/\/spasibo/, { timeout: 15_000 });
    await page.goto('/zakaz');
    await expect(page.getByText('В заказе пока ничего нет.')).toBeVisible();
  });

  test('двойное нажатие — один запрос', async ({ page }) => {
    await startOrder(page);
    await fillRecipient(page, { index: true });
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
    await expect(page.getByText('Напишите имя и фамилию')).toBeVisible();
    await expect(page.getByText('Напишите телефон')).toBeVisible();
    await expect(page.getByText('Напишите город или населённый пункт')).toBeVisible();
    await expect(page.getByLabel('Имя и фамилия')).toBeFocused();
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
    await fillRecipient(page, { index: true });
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByRole('button', { name: 'Отправить заказ в Telegram' })).toBeVisible();
    await expect(page.locator('.ready-text')).toContainText(`${KIRKLAND_NAME} ×3`);
    await expect(page.locator('.ready-text')).toContainText('Иванова Анна');
    await expect(page).toHaveURL(/\/zakaz$/);
  });

  test('CSP не блокирует страницу заказа и капчу', async ({ page }) => {
    const violations = watchCsp(page);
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
    await page.goto(KIRKLAND);
    await expect(page.getByRole('link', { name: 'Заказать' }).first()).toHaveAttribute(
      'href',
      '/zakaz?tovar=kirkland-5&kol=1',
    );
    await page.close();
  });

  test('ссылка ?tovar=…&kol=6 кладёт товар в заказ и очищает адрес', async ({ page }) => {
    await page.goto('/zakaz?tovar=kirkland-5&kol=6');
    await expect(page.locator('.line')).toContainText(KIRKLAND_NAME);
    await expect(page.locator('.line select')).toHaveValue('6');
    await expect(page).toHaveURL(/\/zakaz$/);
  });
});

test.describe('защита /api/order', () => {
  const order = {
    clientOrderId: 'e2e-guard-0001',
    lines: [{ productId: 'kirkland-5', units: 3 }],
    recipient: { name: 'Иванова Анна', phone: '+375291234567' },
    office: { city: 'Минск', index: null },
    clientTotal: 15500,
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
    expect(await response.json()).toEqual({ total: 15500 });
  });
});

test.describe('выбор отделения Белпочты (тикет 13)', () => {
  const FILE = /\/data\/belpost-offices\.json$/;

  test('список грузится, только когда начали вводить город; выбрали — индекс и город подставились', async ({
    page,
  }) => {
    let loads = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/data/belpost-offices.json')) loads++;
    });
    await startOrder(page);
    await page.waitForLoadState('networkidle');
    expect(loads).toBe(0);
    await expect(page.getByLabel('Отделение Белпочты')).toHaveCount(0);

    await page.getByLabel('Город или населённый пункт').fill('смолев');
    const office = page.getByLabel('Отделение Белпочты');
    await expect(office).toBeVisible();
    expect(loads).toBe(1);
    await office.selectOption({ label: '222202 — ул. Центральная, 20Б' });
    await expect(page.getByLabel('Город или населённый пункт')).toHaveValue('Смолевичи');
    await expect(page.getByLabel('Индекс (необязательно)')).toHaveValue('222202');
    await expect(office).toHaveValue(/^222202\|/);

    await page.getByLabel('Имя и фамилия').fill('Иванова Анна');
    await page.getByLabel('Телефон').fill('80291234567');
    const body = (await submitOrder(page)) as unknown as { office: Record<string, string> };
    expect(body.office).toEqual({ city: 'Смолевичи', index: '222202' });
  });

  test('одноимённые деревни разных районов не путаются: список сгруппирован по району', async ({
    page,
  }) => {
    await startOrder(page);
    await page.getByLabel('Город или населённый пункт').fill('Заречье');
    const groups = page.getByLabel('Отделение Белпочты').locator('optgroup');
    await expect(groups.first()).toBeAttached();
    expect(await groups.count()).toBeGreaterThan(1);
    await expect(groups.first()).toHaveAttribute('label', /обл\./);
  });

  test('города нет в списке — подсказка, поля остаются; заказ можно оформить', async ({ page }) => {
    await startOrder(page);
    await page.getByLabel('Город или населённый пункт').fill('Нептун');
    await expect(page.getByText('Такого города в списке нет')).toBeVisible();
    await expect(page.getByLabel('Отделение Белпочты')).toHaveCount(0);
    await page.getByLabel('Индекс (необязательно)').fill('222201');
    await page.getByLabel('Имя и фамилия').fill('Иванова Анна');
    await page.getByLabel('Телефон').fill('80291234567');
    const body = (await submitOrder(page)) as unknown as { office: Record<string, string> };
    expect(body.office).toEqual({ city: 'Нептун', index: '222201' });
  });

  test('список не открылся (нет сети) — молча, форма работает как раньше', async ({ page }) => {
    await page.route(FILE, (route) => route.abort());
    await startOrder(page);
    await page.getByLabel('Город или населённый пункт').fill('Минск');
    await page.waitForLoadState('networkidle');
    await expect(page.getByLabel('Отделение Белпочты')).toHaveCount(0);
    await expect(page.getByLabel('Индекс (необязательно)')).toBeVisible();
  });
});
