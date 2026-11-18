import { expect, test, type Page } from '@playwright/test';

// N107: «Рекомендуем» — 7 товаров акцента (site.json → featured), «под заказ» больше нигде не показываем,
// «Назад» с карточки возвращает к тому же товару, даже если сетка грузилась отложенно.

const FEATURED = 7;
/** Был «под заказ» (N104): Fabao Ginseng. */
const WAS_ON_ORDER = '/tovar/fabao-zhangguang-101-ginseng-loson-120-ml';

test.describe('акцент «Рекомендуем» (N107, переключатель включён)', () => {
  test('главная: блок «Рекомендуем» с подзаголовком, 7 товаров без метки внутри', async ({
    page,
  }) => {
    await page.goto('/');
    const block = page.locator('#rekomenduem');
    await expect(block.getByRole('heading', { level: 2 })).toHaveText('Рекомендуем');
    await expect(block.locator('.lead')).toContainText('проще всего начать');
    await expect(block.locator('app-product-card')).toHaveCount(FEATURED);
    await expect(block.locator('.pick')).toHaveCount(0); // повторяла бы заголовок
    await expect(page.getByText('Есть в наличии')).toHaveCount(0);
  });

  test('каталог: метка «Рекомендуем» у 7 товаров, они первыми в своих группах', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const picks = page.locator('app-product-browser .pick');
    await expect(picks).toHaveCount(FEATURED);
    await expect(picks.first()).toHaveText('Рекомендуем');
    // В каждой группе карточки с меткой идут подряд с начала
    const orders = await page
      .locator('app-product-browser .cards')
      .evaluateAll((grids) =>
        grids.map((grid) =>
          [...grid.querySelectorAll('app-product-card')].map((c) =>
            c.querySelector('.pick') ? 1 : 0,
          ),
        ),
      );
    for (const marks of orders) expect(marks).toEqual([...marks].sort((a, b) => b - a));
  });

  test('подбор: метка «Рекомендуем» над итогом, если совет — товар акцента', async ({ page }) => {
    await page.goto('/podbor?o=cel-vypadenie_pol-muzh_gde-vsya_kak-gody_kozha-normalnaya');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Лосьон Три-Энерджи фактор 5,5 %, 100 мл',
    );
    await expect(page.locator('app-quiz .pick')).toHaveText('Рекомендуем');
  });
});

test.describe('«под заказ» нигде не показываем (N107)', () => {
  for (const path of ['/tovary', '/fabao', WAS_ON_ORDER]) {
    test(`${path}: нет «под заказ»`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toContainText(/под заказ/i);
    });
  }

  test('карточка бывшего «под заказ»: «В наличии», общий срок; в заказе — тоже без «под заказ»', async ({
    page,
  }) => {
    await page.goto(WAS_ON_ORDER);
    await expect(page.getByText(/В наличии, доставим/).first()).toBeVisible();
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz/);
    await expect(page.getByLabel('Имя и фамилия')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/под заказ/i);
  });
});

/** Открыть товар из сетки, вернуться «Назад» и сравнить, где он на экране. */
const backToSameProduct = async (page: Page, grid: string, index: number) => {
  const cards = page.locator(`${grid} app-product-card`);
  const card = cards.nth(index);
  await card.scrollIntoViewIfNeeded();
  await card.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
  });
  const name = (await card.locator('h3').textContent())?.trim() ?? '';
  const count = await cards.count();
  const before = await card.evaluate((el) => el.getBoundingClientRect().top);
  await card.locator('h3 a').click();
  await expect(page).toHaveURL(/\/tovar\//);
  await page.goBack();
  const again = page.locator(`${grid} app-product-card`, { hasText: name }).first();
  await expect(cards).toHaveCount(count);
  await expect
    .poll(() => again.evaluate((el) => Math.round(el.getBoundingClientRect().top)))
    .toBe(Math.round(before));
};

test.describe('«Назад» с карточки — к тому же товару (N107)', () => {
  test('главная: товар из отложенной сетки «Все товары», не подвал', async ({ page }) => {
    await page.goto('/');
    const all = page.locator('#vse-tovary');
    await all.scrollIntoViewIfNeeded();
    await expect(all.locator('app-product-card')).toHaveCount(61);
    await backToSameProduct(page, '#vse-tovary', 40);
  });

  test('главная с фильтром', async ({ page }) => {
    await page.goto('/?tip=ampuly');
    const all = page.locator('#vse-tovary');
    await all.scrollIntoViewIfNeeded();
    await expect(all.locator('app-product-card')).toHaveCount(11);
    await backToSameProduct(page, '#vse-tovary', 9);
    await expect(page).toHaveURL(/\?tip=ampuly$/);
  });

  test('каталог без фильтра и с фильтром', async ({ page }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    await backToSameProduct(page, 'app-product-browser', 45);
    await page.goto('/tovary?zadacha=rost');
    await page.waitForLoadState('networkidle');
    await backToSameProduct(page, 'app-product-browser', 27);
  });
});
