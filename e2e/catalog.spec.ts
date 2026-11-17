import { expect, test, type Page } from '@playwright/test';
import { openMenu } from './helpers';

const ldTypes = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) =>
      nodes.map((n) => (JSON.parse(n.textContent) as { '@type': string })['@type']),
    );

test.describe('каталог /tovary', () => {
  test('видимые товары по разделам и ссылки-фильтры на подборки; скрытого нет', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Все товары и цены');
    // 7 товаров фокуса (К2а) + 3 видимые заглушки; скрытая заглушка-шампунь не показывается
    await expect(page.locator('app-product-card')).toHaveCount(10);
    await expect(page.getByText('Шампунь для жирной кожи')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Средства против выпадения волос' })).toBeVisible();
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
    await page.getByRole('link', { name: 'Подробнее: Лосьон против выпадения, 100 мл' }).click();
    await expect(page).toHaveURL(/\/tovar\//);
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz$/);
  });

  test('карточка в сетке: бренд и метка «тип · объём» (N59); подбор — после всех разделов (N60)', async ({
    page,
  }) => {
    await page.goto('/tovary');
    const lotion = page.locator('app-product-card', { hasText: 'Лосьон против выпадения' });
    await expect(lotion.locator('.brand')).toHaveText('Бренд-пример');
    await expect(lotion.locator('.tag')).toHaveText('Лосьон · 100 мл');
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

  test('подборка: плитка подбора внутри сетки, после второй карточки (N59)', async ({ page }) => {
    await page.goto('/protiv-vypadeniya');
    const hint = page.locator('.cards app-quiz-hint');
    await expect(hint).toHaveCount(1);
    await expect(page.locator('.cards').first().locator(':scope > *').nth(2)).toHaveJSProperty(
      'tagName',
      'APP-QUIZ-HINT',
    );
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
    await expect(page.locator('app-product-card')).toHaveCount(7);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://gustota.by/protiv-vypadeniya',
    );
    await expect(page.getByText('Выпадение волос бывает разным')).toBeVisible();
    await expect(page.getByText('Доставка Белпочтой — 5 BYN')).toBeAttached();
    await expect(
      page.getByRole('link', { name: 'Сыворотки и ампулы против выпадения' }),
    ).toBeVisible();
    expect(await ldTypes(page)).toEqual(['BreadcrumbList', 'ItemList']);
  });

  test('вложенная подборка без текста: страница есть, но закрыта от поиска; крошка ведёт к родителю', async ({
    page,
  }) => {
    await page.goto('/protiv-vypadeniya/syvorotki');
    await expect(page.locator('app-product-card')).toHaveCount(2);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page
      .getByRole('navigation', { name: 'Навигация' })
      .getByRole('link', { name: 'Средства против выпадения волос' })
      .click();
    await expect(page).toHaveURL(/\/protiv-vypadeniya$/);
  });

  // Пустую подборку («Сейчас нет» + соседи) проверяют юнит-тесты collectionView: после К2а пустых нет
  test('подборка «Уход»: шампуни фокуса, без текста — закрыта от поиска', async ({ page }) => {
    const response = await page.goto('/uhod');
    expect(response?.status()).toBe(200);
    await expect(page.locator('app-product-card')).toHaveCount(2);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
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
    expect(xml).not.toContain('/uhod');
    expect(xml).not.toContain('/syvorotki');
  });

  test('robots.txt — Clean-param и ссылка на sitemap', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Clean-param: kol&promo');
    expect(robots).toContain('Sitemap: https://gustota.by/sitemap.xml');
  });
});
