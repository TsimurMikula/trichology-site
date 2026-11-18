import { expect, test, type Page } from '@playwright/test';
import { LOTION_NAME, openMenu } from './helpers';

const ldTypes = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) =>
      nodes.map((n) => (JSON.parse(n.textContent) as { '@type': string })['@type']),
    );

test.describe('каталог /tovary', () => {
  test('товары группами по типу, чипы «Тип», «Задача», «Бренд» (N101); скрытого нет', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Все товары и цены');
    // 65 товаров К2 + Kirkland − 5 вторых объёмов (в сетке один объём, N100)
    await expect(page.locator('app-product-card')).toHaveCount(61);
    await expect(page.getByText('Шампунь для жирной кожи')).toHaveCount(0);
    const titles = page.locator('app-catalog h2.block-title');
    await expect(titles.first()).toHaveText('Лосьоны и спреи');
    await expect(titles.nth(1)).toHaveText('Ампулы и сыворотки');
    for (const row of ['Тип', 'Задача', 'Бренд']) {
      await expect(page.getByRole('navigation', { name: row })).toBeVisible();
    }
    await expect(
      page.getByRole('navigation', { name: 'Бренд' }).getByRole('link', { name: 'DSD de Luxe' }),
    ).toHaveAttribute('href', '/dsd-de-luxe');
    await expect(
      page
        .getByRole('navigation', { name: 'Задача' })
        .getByRole('link', { name: 'Против выпадения' }),
    ).toHaveAttribute('href', '/protiv-vypadeniya');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://gustota.by/tovary',
    );
    expect(await ldTypes(page)).toEqual(['BreadcrumbList', 'ItemList']);
  });

  test('каталог сеткой карточек: «Подробнее» → карточка → заказ; оплата — один раз над сеткой', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await expect(page.getByText('Оплата на почте при получении.')).toHaveCount(1);
    await page.getByRole('link', { name: `Подробнее: ${LOTION_NAME}` }).click();
    await expect(page).toHaveURL(/\/tovar\//);
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz$/);
  });

  test('карточка в сетке: бренд и метка «тип · объём» (N59); подбор — после всех разделов (N60)', async ({
    page,
  }) => {
    await page.goto('/tovary');
    const lotion = page.locator('app-product-card', { hasText: LOTION_NAME });
    await expect(lotion.locator('.brand')).toHaveText('DSD de Luxe');
    await expect(lotion.locator('.tag')).toHaveText('Ампулы · 10 × 10 мл');
    // Не внутри раздела: в сетках нет, сам блок — после последней сетки
    await expect(page.locator('.cards app-quiz-hint')).toHaveCount(0);
    const hint = page.locator('main > app-quiz-hint');
    await expect(hint.getByRole('heading', { level: 2 })).toHaveText('Не знаете, с чего начать?');
    await expect(hint.getByRole('link', { name: 'Подбор за 1 минуту' })).toHaveAttribute(
      'href',
      '/podbor?ot=tovary',
    );
    const after = await hint.evaluate((el) => el.previousElementSibling?.className);
    expect(after).toBe('cards');
  });

  test('подборка: подбор — строкой перед товарами и блоком после, не в сетке (N102)', async ({
    page,
  }) => {
    await page.goto('/protiv-vypadeniya');
    await expect(page.locator('.cards app-quiz-hint')).toHaveCount(0);
    const line = page.locator('main > .unsure');
    await expect(line.getByRole('link', { name: 'Подбор за 1 минуту' })).toHaveAttribute(
      'href',
      '/podbor?ot=protiv-vypadeniya',
    );
    // Строка — перед сеткой товаров
    await expect(page.locator('main > .unsure ~ .cards')).toHaveCount(1);
    const block = page.locator('main > app-quiz-hint');
    await expect(block).toHaveCount(1);
    expect(await block.evaluate((el) => el.previousElementSibling?.className)).toBe('cards');
  });

  test('ссылка «Товары» в шапке ведёт в каталог', async ({ page }) => {
    await page.goto('/minoksidil');
    const link = page.locator('header').getByRole('link', { name: 'Товары' });
    await expect(link).toBeHidden(); // телефон: меню свёрнуто
    await openMenu(page);
    await link.click();
    await expect(page).toHaveURL(/\/tovary$/);
    // Меню на <details> закрывается после перехода (приложение не перезагружает страницу)
    await expect(link).toBeHidden();
  });
});

test.describe('подборки', () => {
  test('подборка с товарами и текстом: в индексе, с крошками, текстом, вопросами и соседями', async ({
    page,
  }) => {
    await page.goto('/protiv-vypadeniya');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Средства против выпадения волос',
    );
    // раздел «Против выпадения»: 33 товара, второй объём сыворотки DSD 4.5 не в сетке
    await expect(page.locator('app-product-card')).toHaveCount(32);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://gustota.by/protiv-vypadeniya',
    );
    await expect(page.getByText('Выпадение волос бывает разным')).toBeVisible();
    await expect(page.getByText('Доставка Белпочтой — 5 BYN')).toBeAttached();
    await expect(
      page.getByRole('link', { name: 'Ампулы и сыворотки против выпадения' }),
    ).toBeVisible();
    expect(await ldTypes(page)).toEqual(['BreadcrumbList', 'ItemList']);
  });

  test('вложенная подборка без текста: страница есть, но закрыта от поиска; крошка ведёт к родителю', async ({
    page,
  }) => {
    await page.goto('/uhod/shampuni');
    // 15 шампуней − 3 вторых объёма (DSD 3.1, 4.1, TTG Активатор)
    await expect(page.locator('app-product-card')).toHaveCount(12);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page
      .getByRole('navigation', { name: 'Навигация' })
      .getByRole('link', { name: 'Шампуни и маски против выпадения' })
      .click();
    await expect(page).toHaveURL(/\/uhod$/);
  });

  // Пустую подборку («Сейчас нет» + соседи) проверяют юнит-тесты collectionView: после К2а пустых нет
  test('подборка «Шампуни и маски»: шампуни и маска одной карточкой на средство, с текстом — в индексе', async ({
    page,
  }) => {
    const response = await page.goto('/uhod');
    expect(response?.status()).toBe(200);
    // 12 шампуней + 2 маски (DSD 4.3 — одной карточкой на два объёма, Optima)
    await expect(page.locator('app-product-card')).toHaveCount(14);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Средства против выпадения волос' })).toBeVisible();
  });

  test('несуществующая подборка — 404', async ({ page }) => {
    const response = await page.goto('/protiv-vypadeniya/net-takoj');
    expect(response?.status()).toBe(404);
  });

  test('адреса подборок и витрин не мешают друг другу', async ({ page }) => {
    await page.goto('/boroda');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/dlya-rosta');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Средства для роста волос');
  });
});

test.describe('поисковые файлы', () => {
  test('sitemap.xml — только индексируемые страницы', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml).toContain('<loc>https://gustota.by/protiv-vypadeniya</loc>');
    expect(xml).toContain('<loc>https://gustota.by/tovary</loc>');
    expect(xml).toContain('<loc>https://gustota.by/protiv-vypadeniya/syvorotki</loc>');
    expect(xml).not.toContain('/uhod/shampuni');
    expect(xml).not.toContain('<loc>https://gustota.by/dsd-de-luxe</loc>');
  });

  test('robots.txt — Clean-param и ссылка на sitemap', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Clean-param: kol&promo');
    expect(robots).toContain('Sitemap: https://gustota.by/sitemap.xml');
  });
});
