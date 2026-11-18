import { expect, test } from '@playwright/test';
import { LOTION, LOTION_ID, LOTION_NAME, fillRecipient, submitOrder } from './helpers';

/** Второй товар заказа: без скидки за курс, 1 упаковка — 123 BYN (крем Nautilus Kopexil Palmetto). */
const SERUM = '/tovar/nautilus-kopexil-palmetto-krem-50-ml';
const SERUM_ID = 'nautilus-kopeksil-cream-50';

test.describe('входы из рекламы: параметры ссылки', () => {
  test('kol, promo, utm и метка клика: фасовка выбрана, код и источник попали в заказ', async ({
    page,
  }) => {
    await page.goto(
      `${LOTION}?kol=6&promo=anna10&utm_source=instagram&utm_medium=reels&utm_campaign=osen&utm_term=lotion&utm_content=v2&fbclid=AbC123`,
    );
    await expect(page.getByRole('radio', { name: /6 упаковок/ })).toBeChecked();
    await expect(page.locator('app-price-line')).toContainText('1422 BYN');

    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz$/);
    // 1422 − 10 % = 1279,8, доставка бесплатно; код подставлен без ввода
    await expect(page.getByLabel('Промокод')).toHaveValue('ANNA10');
    await expect(page.locator('.row.sum')).toContainText('1279,80 BYN');

    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.promo).toBe('ANNA10');
    expect(order.lines).toEqual([{ productId: LOTION_ID, units: 6 }]);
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
    await expect(page.getByRole('radio', { name: /1 упаковка/ })).toBeChecked();
    await page.locator('.button.order').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ваш заказ');
    await expect(page.locator('.line')).toContainText(LOTION_NAME);
    await expect(page.getByLabel('Промокод')).toBeHidden();
  });

  test('источник живёт между страницами; новый вход с меткой заменяет старый', async ({ page }) => {
    await page.goto('/boroda?utm_source=tiktok&utm_campaign=old');
    await page.goto(LOTION);
    await page.getByRole('link', { name: 'Заказать' }).first().click();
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
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await fillRecipient(page);
    const second = await submitOrder(page);
    expect(second.attribution['source']).toBe('meta');
    expect(second.attribution['campaign']).toBeUndefined();
  });

  test('прямой заход: источника нет, вход — страница товара', async ({ page }) => {
    await page.goto(LOTION);
    await page.getByRole('link', { name: 'Заказать' }).first().click();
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
    // Повтора Kirkland строкой под первым экраном больше нет (N60)
    expect(titles).toEqual(['О применении', 'Как заказать', 'Чего ждать', 'Вопросы']);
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
    const hero = page.locator('.button.order');
    await expect(hero).toHaveAttribute('href', '/zakaz?tovar=kirkland-5&kol=1');
    await page.goto('/minoksidil?kol=6');
    await expect(page.getByRole('radio', { name: /6 флаконов/ })).toBeChecked();
    await expect(hero).toHaveAttribute('href', '/zakaz?tovar=kirkland-5&kol=6');
    await hero.click();
    await expect(page.getByText(/Миноксидил.*6 флаконов/)).toBeVisible();
  });

  test('первый экран витрины — тот же блок покупки, что на карточке: фасовка, экономия, подарок (N60)', async ({
    page,
  }) => {
    await page.goto('/minoksidil');
    await page.waitForLoadState('networkidle');
    const hero = page.locator('app-hero-block');
    await expect(hero.getByRole('radio', { name: /1 флакон/ })).toBeChecked();
    await hero.getByText('3 флакона').click();
    await expect(hero.locator('p.saving')).toHaveText('165 BYN экономия 15 BYN');
    await expect(hero.getByText('🎁 Дермароллер', { exact: true })).toBeVisible();
    await hero.getByText('1 флакон').click();
    await expect(hero.locator('.button.order')).toHaveAttribute(
      'href',
      '/zakaz?tovar=kirkland-5&kol=1',
    );
    await hero.locator('.button.order').click();
    await expect(page).toHaveURL(/\/zakaz/);
    await expect(page.locator('.line select')).toHaveValue('1');
  });

  test('товары в списке блоков — карточками «Подробнее» (N60)', async ({ page }) => {
    // Служебная страница блоков: в списке 3 товара. Скрытых товаров в каталоге нет —
    // что скрытый товар не показывается, проверяют юнит-тесты domain
    const response = await page.goto('/_bloki');
    expect(response?.status()).toBe(200);
    const list = page.locator('app-products-block').first();
    await expect(list.locator('app-product-card')).toHaveCount(3);
    await expect(list.getByRole('link', { name: /^Подробнее/ })).toHaveCount(3);
  });

  test('/minoksidil: «Если миноксидил не подходит» — лосьоны фокуса (К2а)', async ({ page }) => {
    await page.goto('/minoksidil');
    await expect(page.locator('app-products-block app-product-card')).toHaveCount(3);
  });

  test('несуществующая витрина — 404', async ({ page }) => {
    const response = await page.goto('/net-takoj');
    expect(response?.status()).toBe(404);
  });

  test('товара нет по ссылке в заказ: пусто, страница работает', async ({ page }) => {
    await page.goto('/zakaz?tovar=net-takogo-tovara&kol=1');
    await expect(page.getByText('В заказе пока ничего нет.')).toBeVisible();
  });
});

test.describe('несколько позиций в заказе', () => {
  test('«Добавить ещё товар» → второй товар своей фасовкой; фасовка меняется в строке; «Убрать» работает', async ({
    page,
  }) => {
    await page.goto('/minoksidil');
    await page.waitForLoadState('networkidle'); // «Заказать» с JS кладёт в черновик и помнит витрину
    await page.locator('app-hero-block').getByText('3 флакона').click(); // по умолчанию 1 (N105)
    await page.locator('app-hero-block .button.order').click();
    await expect(page).toHaveURL(/\/zakaz/);
    await expect(page.getByRole('link', { name: 'Добавить ещё товар' })).toHaveAttribute(
      'href',
      '/minoksidil',
    );
    await page.goto(SERUM);
    await page.waitForLoadState('networkidle');
    await page.getByText('1 упаковка', { exact: true }).click();
    await expect(page.getByRole('radio', { name: /1 упаковка/ })).toBeChecked();
    await page.locator('.button.order').click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toHaveCount(2);
    // Последний товар положили с карточки — «Добавить ещё» ведёт в каталог, а не на ту же карточку (N61)
    await expect(page.getByRole('link', { name: 'Добавить ещё товар' })).toHaveAttribute(
      'href',
      '/tovary',
    );
    // 150 + 123 = 273 + доставка 5 (бесплатно от 300)
    await expect(page.locator('.row.sum')).toContainText('278 BYN');

    await page
      .locator('.line', { hasText: 'Kopexil' })
      .getByRole('combobox')
      .selectOption({ label: '3 упаковки — 369 BYN' });
    // 150 + 369 = 519 — выше порога бесплатной доставки
    await expect(page.locator('.row.sum')).toContainText('519 BYN');

    await page
      .locator('.line', { hasText: 'Kopexil' })
      .getByRole('button', { name: 'Убрать' })
      .click();
    await expect(page.locator('.line')).toHaveCount(1);
    await expect(page.locator('.row.sum')).toContainText('155 BYN');
  });

  test('после смены фасовки заказ уходит с новой фасовкой и своим номером попытки', async ({
    page,
  }) => {
    await page.goto(SERUM);
    await page.waitForLoadState('networkidle');
    await page.locator('.button.order').click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await page.getByRole('combobox').selectOption({ index: 1 });
    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.lines).toEqual([{ productId: SERUM_ID, units: 3 }]);
  });
});

test.describe('посадочная без JavaScript (как видит поиск и медленный телефон)', () => {
  test.use({ javaScriptEnabled: false });

  test('/minoksidil: H1, блоки, «Заказать» с фасовкой, карточки товаров, описание', async ({
    page,
  }) => {
    await page.goto('/minoksidil');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Миноксидил 5% для мужчин');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /миноксидил/i,
    );
    await expect(page.getByText('Доставка 5 BYN.')).toBeVisible();
    await expect(page.locator('app-hero-block .button.order')).toHaveAttribute(
      'href',
      '/zakaz?tovar=kirkland-5&kol=1',
    );
    await expect(
      page.getByRole('link', { name: 'Подробнее: Лосьон Три-Энерджи фактор 5,5 %, 100 мл' }),
    ).toHaveAttribute('href', '/tovar/time-to-grow-tri-energy-5-5-100-ml');
  });
});
