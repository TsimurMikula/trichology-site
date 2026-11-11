import { expect, test, type Page } from '@playwright/test';

const LOTION = '/tovar/losyon-protiv-vypadeniya-x';
const HIDDEN_ID = 'shampoo-x-oily';

const fillRecipient = async (page: Page) => {
  await page.getByLabel('Фамилия и имя').fill('Иванова Анна');
  await page.getByLabel('Телефон').fill('80291234567');
  await page.getByLabel('Город или населённый пункт').fill('Смолевичи');
};

/**
 * Отправить заказ и вернуть тело запроса. Сервер подменён: настоящих заказов эти тесты не создают
 * (лимит «5 заказов с адреса за 10 минут» нужен другим тестам).
 */
const submitOrder = async (page: Page) => {
  await page.route('**/api/order', (route) =>
    route.fulfill({ status: 201, json: { number: '1001', total: 27500 } }),
  );
  const request = page.waitForRequest(
    (r) => r.url().endsWith('/api/order') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Заказать' }).click();
  return (await request).postDataJSON() as {
    promo: string | null;
    lines: { productId: string; units: number }[];
    attribution: Record<string, string>;
  };
};

test.describe('входы из рекламы: параметры ссылки', () => {
  test('kol, promo, utm и метка клика: фасовка выбрана, код и источник попали в заказ', async ({
    page,
  }) => {
    await page.goto(
      `${LOTION}?kol=6&promo=anna10&utm_source=instagram&utm_medium=reels&utm_campaign=osen&utm_term=lotion&utm_content=v2&fbclid=AbC123`,
    );
    await expect(page.getByRole('radio', { name: /6 флаконов/ })).toBeChecked();
    await expect(page.locator('app-price-line')).toContainText('510 BYN');

    await page.getByRole('link', { name: 'Заказать' }).click();
    await expect(page).toHaveURL(/\/zakaz$/);
    // 510 − 10 % = 459, доставка бесплатно; код подставлен без ввода
    await expect(page.getByLabel('Промокод')).toHaveValue('ANNA10');
    await expect(page.locator('.row.sum')).toContainText('459 BYN');

    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.promo).toBe('ANNA10');
    expect(order.lines).toEqual([{ productId: 'lotion-x-100', units: 6 }]);
    expect(order.attribution).toMatchObject({
      source: 'instagram',
      medium: 'reels',
      campaign: 'osen',
      term: 'lotion',
      content: 'v2',
      fbclid: 'AbC123',
      entry: LOTION,
    });
    await expect(page).toHaveURL(/\/spasibo/, { timeout: 15_000 });
  });

  test('неверные kol и promo не ломают страницу', async ({ page }) => {
    await page.goto(`${LOTION}?kol=77&promo=%3Cscript%3E`);
    await expect(page.getByRole('radio', { name: /3 флакона/ })).toBeChecked();
    await page.getByRole('link', { name: 'Заказать' }).click();
    await expect(
      page.getByRole('heading', { name: 'Лосьон против выпадения, 100 мл' }),
    ).toBeVisible();
    await expect(page.getByLabel('Промокод')).toBeHidden();
  });

  test('источник живёт между страницами; новый вход с меткой заменяет старый', async ({ page }) => {
    await page.goto('/boroda?utm_source=tiktok&utm_campaign=old');
    await page.goto(LOTION);
    await page.getByRole('link', { name: 'Заказать' }).click();
    await fillRecipient(page);
    const first = await submitOrder(page);
    expect(first.attribution).toMatchObject({
      source: 'tiktok',
      campaign: 'old',
      entry: '/boroda',
    });
    await expect(page).toHaveURL(/\/spasibo/, { timeout: 15_000 });

    await page.goto('/minoksidil?utm_source=meta');
    await page.goto(LOTION);
    await page.getByRole('link', { name: 'Заказать' }).click();
    await fillRecipient(page);
    const second = await submitOrder(page);
    expect(second.attribution['source']).toBe('meta');
    expect(second.attribution['campaign']).toBeUndefined();
  });

  test('прямой заход: источника нет, вход — страница товара', async ({ page }) => {
    await page.goto(LOTION);
    await page.getByRole('link', { name: 'Заказать' }).click();
    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.attribution).toEqual({ entry: LOTION });
    expect(order.promo).toBeFalsy();
  });
});

test.describe('посадочные из блоков', () => {
  test('/boroda собрана из блоков в порядке файла', async ({ page }) => {
    const response = await page.goto('/boroda');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Густота бороды');
    const titles = await page.locator('main h2').allTextContents();
    expect(titles).toEqual([
      'О применении',
      'Как заказать',
      'Чего ждать',
      'Что выбрать',
      'Вопросы',
    ]);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://gustota.by/boroda',
    );
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test('«Заказать» в первом экране — ссылка с ?kol=, работает и по рекламной фасовке', async ({
    page,
  }) => {
    await page.goto('/minoksidil');
    const hero = page.getByRole('link', { name: 'Заказать', exact: true });
    await expect(hero).toHaveAttribute('href', '/zakaz?tovar=kirkland-5&kol=3');
    await page.goto('/minoksidil?kol=6');
    await expect(hero).toHaveAttribute('href', '/zakaz?tovar=kirkland-5&kol=6');
    await hero.click();
    await expect(page.getByText(/Миноксидил.*6 флаконов/)).toBeVisible();
  });

  test('скрытый товар в списке витрины не показывается и ничего не ломает', async ({ page }) => {
    const response = await page.goto('/minoksidil');
    expect(response?.status()).toBe(200);
    await expect(page.locator('app-product-row')).toHaveCount(2);
    await expect(page.getByText('Шампунь')).toHaveCount(0);
  });

  test('несуществующая витрина — 404', async ({ page }) => {
    const response = await page.goto('/net-takoj');
    expect(response?.status()).toBe(404);
  });

  test('скрытый товар по ссылке в заказ: пусто, страница работает', async ({ page }) => {
    await page.goto(`/zakaz?tovar=${HIDDEN_ID}&kol=1`);
    await expect(page.getByText('Убрали из заказа то, чего сейчас нет')).toBeVisible();
    await expect(page.getByText('В заказе пока ничего нет.')).toBeVisible();
  });
});

test.describe('несколько позиций в заказе', () => {
  test('«В заказ» кладёт 1 шт.; фасовка меняется в строке; «убрать» работает', async ({ page }) => {
    await page.goto('/minoksidil');
    await page.waitForLoadState('networkidle'); // «В заказ» работает с JS: ждём гидратацию (иначе это обычная ссылка)
    const lotion = page.locator('app-product-row', { hasText: 'Лосьон против выпадения' });
    const serum = page.locator('app-product-row', { hasText: 'Сыворотка' });
    await lotion.getByRole('link', { name: 'В заказ', exact: true }).click();
    await expect(lotion.getByRole('link', { name: /В заказе/ })).toBeVisible();
    await serum.getByRole('link', { name: 'В заказ', exact: true }).click();
    await expect(page).toHaveURL(/\/minoksidil$/);

    await lotion.getByRole('link', { name: /В заказе/ }).click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toHaveCount(2);
    // 95 + 130 + доставка 5 (бесплатно от 300)
    await expect(page.locator('.row.sum')).toContainText('230 BYN');

    await page
      .locator('.line', { hasText: 'Лосьон' })
      .getByRole('combobox')
      .selectOption({ label: '3 флакона — 270 BYN' });
    // 270 + 130 = 400 — выше порога бесплатной доставки
    await expect(page.locator('.row.sum')).toContainText('400 BYN');

    await page
      .locator('.line', { hasText: 'Сыворотка' })
      .getByRole('button', { name: 'убрать' })
      .click();
    await expect(page.locator('.line')).toHaveCount(1);
    await expect(page.locator('.row.sum')).toContainText('275 BYN');
    await expect(page.getByRole('link', { name: 'Добавить ещё товар' })).toHaveAttribute(
      'href',
      '/minoksidil',
    );
  });

  test('после смены фасовки заказ уходит с новой фасовкой и своим номером попытки', async ({
    page,
  }) => {
    await page.goto('/minoksidil');
    await page.waitForLoadState('networkidle');
    await page
      .locator('app-product-row', { hasText: 'Сыворотка' })
      .getByRole('link', { name: 'В заказ', exact: true })
      .click();
    await page.getByRole('link', { name: /В заказе/ }).click();
    await page.getByRole('combobox').selectOption({ index: 1 });
    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.lines).toEqual([{ productId: 'serum-x-10', units: 3 }]);
  });
});

test.describe('посадочная без JavaScript (как видит поиск и медленный телефон)', () => {
  test.use({ javaScriptEnabled: false });

  test('/minoksidil: H1, блоки, ссылки «Заказать» и «В заказ», описание', async ({ page }) => {
    await page.goto('/minoksidil');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Миноксидил 5% для мужчин');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /миноксидил/i,
    );
    await expect(page.getByText('Доставка 5 BYN.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Заказать', exact: true })).toHaveAttribute(
      'href',
      '/zakaz?tovar=kirkland-5&kol=3',
    );
    await expect(
      page
        .locator('app-product-row', { hasText: 'Сыворотка' })
        .getByRole('link', { name: 'В заказ', exact: true }),
    ).toHaveAttribute('href', '/zakaz?tovar=serum-x-10&kol=1');
  });
});
