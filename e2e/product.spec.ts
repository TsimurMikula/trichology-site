import { expect, test } from '@playwright/test';
import site from '../content/site.json' with { type: 'json' };

const LOTION = '/tovar/losyon-protiv-vypadeniya-x';
const SERUM = '/tovar/syvorotka-v-ampulah-x';
const HIDDEN = '/tovar/shampun-dlya-zhirnoj-kozhi-x';

test.describe('карточка товара', () => {
  test('цена, «в день», подарок и доставка по умолчанию (фасовка из данных)', async ({ page }) => {
    await page.goto(LOTION);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Лосьон против выпадения, 100 мл',
    );
    await expect(page.locator('app-price-line')).toContainText('270 BYN');
    await expect(page.getByText('≈ 3,2 BYN в день')).toBeVisible();
    await expect(page.getByText('Мерная пипетка и памятка по применению')).toBeVisible();
    await expect(page.getByText('Оплата на почте при получении. Доставка 5 BYN.')).toBeVisible();
    // после показа вместо «за 2–4 дня» ставится дата
    await expect(page.getByText(/В наличии, доставим \d/)).toBeVisible();
    await expect(page.getByRole('radio', { name: /3 флакона/ })).toBeChecked();
  });

  test('смена фасовки меняет цену и «в день» без прыжка вёрстки', async ({ page }) => {
    await page.goto(LOTION);
    const photoBox = await page.locator('picture').boundingBox();
    const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
    const before = await pageHeight();

    await page.getByText('1 флакон', { exact: true }).click();
    await expect(page.getByText('95 BYN', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('≈ 3,4 BYN в день')).toBeVisible();
    expect(await pageHeight()).toBe(before);

    await page.getByText('6 флаконов', { exact: true }).click();
    await expect(page.getByText('510 BYN', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('≈ 3 BYN в день')).toBeVisible();
    expect(await pageHeight()).toBe(before);
    expect(await page.locator('picture').boundingBox()).toEqual(photoBox);
  });

  test('товар без данных о длительности: нет «в день» и курса', async ({ page }) => {
    await page.goto(SERUM);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Сыворотка');
    await expect(page.locator('app-price-line')).toContainText('130 BYN');
    await expect(page.getByText(/в день/)).toHaveCount(0);
    await expect(page.getByText(/курс \d/)).toHaveCount(0);
  });

  test('скрытый товар: «Сейчас нет», код 200, закрыт от поиска', async ({ page }) => {
    const response = await page.goto(HIDDEN);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Сейчас нет');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByRole('button', { name: 'Заказать' })).toHaveCount(0);
  });

  test('несуществующий товар — 404', async ({ page }) => {
    const response = await page.goto('/tovar/net-takogo');
    expect(response?.status()).toBe(404);
  });

  test('название магазина — из site.json', async ({ page }) => {
    await page.goto(LOTION);
    await expect(page.getByRole('link', { name: site.name, exact: true }).first()).toBeVisible();
  });

  test('CSP не блокирует карточку', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (m) => {
      if (m.text().includes('Content Security Policy')) violations.push(m.text());
    });
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    expect(violations).toEqual([]);
  });
});

test.describe('карточка без JavaScript (как видит поиск)', () => {
  test.use({ javaScriptEnabled: false });

  test('в HTML есть H1, цена, canonical, Open Graph, JSON-LD', async ({ page }) => {
    await page.goto(LOTION);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Лосьон против выпадения, 100 мл',
    );
    await expect(page.locator('app-price-line')).toContainText('270 BYN');
    await expect(page.getByText(/В наличии, доставим за 2–4 дня/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${site.domain}${LOTION}`,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Лосьон/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Лосьон/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      `${site.domain}${LOTION}`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https:\/\/gustota\.by\/img\/lotion-x-1200\.jpg$/,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((nodes) =>
        nodes.map((n) => JSON.parse(n.textContent) as Record<string, unknown>),
      );
    const product = blocks.find((b) => b['@type'] === 'Product') as {
      offers: { price: string; priceCurrency: string; availability: string };
    };
    expect(product.offers).toMatchObject({
      price: '95.00',
      priceCurrency: 'BYN',
      availability: 'https://schema.org/InStock',
    });
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList') as {
      itemListElement: { name: string }[];
    };
    expect(crumbs.itemListElement.map((c) => c.name)).toEqual([
      site.name,
      'Против выпадения',
      'Лосьон против выпадения, 100 мл',
    ]);
  });
});
