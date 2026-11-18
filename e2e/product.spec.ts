import { expect, test } from '@playwright/test';
import site from '../content/site.json' with { type: 'json' };
import { KIRKLAND, LOTION, LOTION_NAME, watchCsp } from './helpers';

/** Товар без данных о длительности (daysPerUnit: null). */
const SERUM = '/tovar/dsd-de-luxe-4-4-loson-s-keratinom-10-ampul';

test.describe('карточка товара', () => {
  test('по умолчанию 1 упаковка: цена, «в день», подсказка о курсе с подарком, доставка (N78, N105)', async ({
    page,
  }) => {
    await page.goto(LOTION);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LOTION_NAME);
    await expect(page.locator('app-price-line')).toContainText('237 BYN');
    await expect(page.getByText('≈ 11,9 BYN в день')).toBeVisible();
    await expect(page.locator('app-product .gift')).toHaveText(
      '🎁 От 3 упаковок — подарок: Мини-шампунь DSD 4.1, 25 мл',
    );
    // Карточка в две колонки (задача 15): строки доверия; курс без скидки — экономии нет (N25)
    await expect(page.locator('.checks')).toContainText('Оплата при получении.');
    await expect(page.locator('p.saving')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Когда ждать результат' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Подбор за 1 минуту' })).toHaveAttribute(
      'href',
      '/podbor?ot=tovar',
    );
    // после показа вместо «за 2–4 дня» ставится дата
    await expect(page.getByText(/В наличии, доставим примерно \d/)).toBeVisible();
    await expect(page.getByRole('radio', { name: /1 упаковка/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: /3 упаковки/ })).toBeAttached(); // курс рядом, не выбран
    await expect(page.locator('.delivery-line')).toHaveText(
      'Доставка 5 BYN · до бесплатной ещё 63 BYN',
    );
  });

  test('порог бесплатной доставки: «до бесплатной ещё N BYN», с курсом — бесплатно', async ({
    page,
  }) => {
    await page.goto('/tovar/nautilus-512-palmetto-loson-100-ml');
    await page.waitForLoadState('networkidle');
    // 1 флакон 70 BYN — до порога далеко: без «ещё N» (N61)
    await expect(page.locator('.delivery-line')).toHaveText(
      'Доставка 5 BYN, от 300 BYN — бесплатно',
    );
    await page.getByText('3 флакона').click();
    await expect(page.locator('.delivery-line')).toHaveText(
      'Доставка 5 BYN · до бесплатной ещё 90 BYN',
    );
    await page.getByText('6 флаконов').click();
    await expect(page.locator('.delivery-line')).toHaveText('Доставка бесплатно');
  });

  test('скидка за курс — цифрой у каждой фасовки, одним правилом (N60)', async ({ page }) => {
    await page.goto(KIRKLAND);
    await page.waitForLoadState('networkidle');
    // под фасовкой — скидка и «+ подарок»; у 1 флакона нет ни того ни другого — строки нет (N105)
    await expect(page.locator('app-pack-switch small.note')).toHaveText([
      '−15 BYN + подарок',
      '−60 BYN + подарок',
    ]);
    await page.getByText('3 флакона').click();
    await expect(page.locator('p.saving')).toHaveText('165 BYN экономия 15 BYN');
  });

  test('телефон: на экране всегда одна «Заказать» — липкая панель, только когда основная кнопка ушла (п. 7а.5)', async ({
    page,
  }) => {
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    /** Сколько «Заказать» видно в окне (с учётом сдвига анимацией). */
    const onScreen = () =>
      page.$$eval(
        'a',
        (links) =>
          links.filter((a) => {
            if (a.textContent.trim() !== 'Заказать') return false;
            // Видна, если в окне хотя бы половина высоты: на стыке панель плавно уезжает, пока кнопка входит
            const r = a.getBoundingClientRect();
            const inside = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
            return r.height > 0 && inside >= r.height / 2;
          }).length,
      );
    const order = page.locator('app-product .button.order');
    for (const where of ['top', 'button', 'bottom'] as const) {
      if (where === 'button')
        await order.evaluate((el) => {
          el.scrollIntoView({ block: 'center' });
        });
      if (where === 'bottom')
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
      await expect.poll(onScreen, { message: where }).toBe(1);
    }
  });

  test('подарок — со значком 🎁 (п. 7а.4)', async ({ page }) => {
    await page.goto(KIRKLAND);
    await expect(page.locator('app-product .gift')).toHaveText(
      /^🎁 От 3 флаконов — подарок: Дермароллер$/,
    );
    await page.waitForLoadState('networkidle');
    await page.getByText('3 флакона').click();
    await expect(page.locator('app-product .gift')).toHaveText(/^🎁 Дермароллер$/);
  });

  test('смена фасовки меняет цену и «в день» без прыжка вёрстки', async ({ page }) => {
    await page.goto(KIRKLAND);
    await page.waitForLoadState('networkidle'); // замер после шрифта и стилей: проверяем смену фасовки, а не загрузку
    const photoBox = await page.locator('.gallery picture').boundingBox();
    const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
    const before = await pageHeight();

    await page.getByText('1 флакон', { exact: true }).click();
    await expect(page.getByText('55 BYN', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('≈ 1,8 BYN в день')).toBeVisible();
    expect(await pageHeight()).toBe(before);

    await page.getByText('6 флаконов', { exact: true }).click();
    await expect(page.getByText('270 BYN', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('≈ 1,5 BYN в день')).toBeVisible();
    expect(await pageHeight()).toBe(before);
    expect(await page.locator('.gallery picture').boundingBox()).toEqual(photoBox);
  });

  test('товар без данных о длительности: нет «в день» и курса', async ({ page }) => {
    await page.goto(SERUM);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('лосьон с кератином');
    await expect(page.locator('app-price-line')).toContainText('208 BYN');
    // Только блок покупки: ниже, в «Применяют вместе», у лосьона свой курс
    const buy = page.locator('app-product .buy');
    await expect(buy.getByText(/в день/)).toHaveCount(0);
    await expect(buy.getByText(/курс \d/)).toHaveCount(0);
  });

  test('шампунь: «Лучше вместе с лосьоном» ведёт к «Применяют вместе» с лосьонами линии (N98)', async ({
    page,
  }) => {
    await page.goto('/tovar/time-to-grow-shampun-aktivator-200-ml');
    await expect(page.locator('app-product .pair')).toContainText('Лучше вместе с лосьоном');
    await page.locator('app-product .pair').getByRole('link').click();
    await expect(page).toHaveURL(/#vmeste$/);
    const together = page.locator('#vmeste');
    await expect(together.getByRole('heading', { level: 2 })).toHaveText('Применяют вместе');
    expect(await together.locator('.addon').count()).toBeGreaterThanOrEqual(3);
    // У лосьона подсказки нет, но «Применяют вместе» с шампунем есть
    await page.goto('/tovar/time-to-grow-tri-energy-5-5-100-ml');
    await expect(page.locator('app-product .pair')).toHaveCount(0);
    await expect(page.locator('#vmeste .addon')).toHaveCount(1);
  });

  test('«Применяют вместе» галочкой: товар уходит в заказ без перехода на его карточку', async ({
    page,
  }) => {
    await page.goto('/tovar/time-to-grow-tri-energy-5-5-100-ml');
    const addon = page.locator('#vmeste .addon');
    await expect(addon.getByRole('checkbox')).not.toBeChecked();
    await expect(addon.getByRole('link', { name: 'Подробнее о товаре' })).toHaveAttribute(
      'href',
      '/tovar/time-to-grow-shampun-aktivator-200-ml',
    );
    await addon.getByRole('checkbox').check();
    await page.locator('app-product .buy .button.order').click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toHaveCount(2);
    await expect(page.locator('.lines')).toContainText('Шампунь');
  });

  test('DSD 3.4: дни по данным производителя — «≈ BYN в день» и «курс 4 мес.» (N100)', async ({
    page,
  }) => {
    await page.goto('/tovar/dsd-de-luxe-3-4-dixidox-forte-10-ampul');
    await expect(page.getByText('≈ 11,9 BYN в день')).toBeVisible();
    await expect(page.locator('app-pack-switch')).toContainText('курс 4 мес.');
    await expect(page.locator('app-product .gift')).toHaveText(/Мини-шампунь DSD 4\.1/);
  });

  test('одна фасовка — просто цена, без переключателя (N105)', async ({ page }) => {
    await page.goto('/tovar/dsd-de-luxe-4-3-maska-s-keratinom-200-ml');
    await expect(page.locator('app-product app-price-line')).toContainText('155 BYN');
    await expect(page.locator('app-product app-pack-switch')).toHaveCount(0);
    await expect(page.locator('app-product .gift')).toHaveCount(0);
  });

  test('курс без скидки: под фасовкой «+ подарок», у 1 шт. строки нет — пустого места нет (N105)', async ({
    page,
  }) => {
    await page.goto('/tovar/time-to-grow-tri-energy-5-5-100-ml');
    await expect(page.getByRole('radio', { name: /1 флакон/ })).toBeChecked();
    await expect(page.locator('app-pack-switch .option').first().locator('small.note')).toHaveCount(
      0,
    );
    await expect(page.locator('app-pack-switch small.note')).toHaveText(['+ подарок', '+ подарок']);
    await expect(page.locator('app-product p.saving')).toHaveCount(0);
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
    const violations = watchCsp(page);
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    expect(violations).toEqual([]);
  });
});

test.describe('карточка без JavaScript (как видит поиск)', () => {
  test.use({ javaScriptEnabled: false });

  test('в HTML есть H1, цена, canonical, Open Graph, JSON-LD', async ({ page }) => {
    await page.goto(LOTION);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(LOTION_NAME);
    await expect(page.locator('app-price-line')).toContainText('237 BYN');
    await expect(page.getByText(/В наличии, доставим за 2–4 дня/)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${site.domain}${LOTION}`,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Диксидокс/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /3\.4/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      `${site.domain}${LOTION}`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https:\/\/gustota\.by\/img\/dsd-3-4-10amp-1200\.jpg$/,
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
      price: '237.00',
      priceCurrency: 'BYN',
      availability: 'https://schema.org/InStock',
    });
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList') as {
      itemListElement: { name: string }[];
    };
    expect(crumbs.itemListElement.map((c) => c.name)).toEqual([
      site.name,
      'Против выпадения',
      LOTION_NAME,
    ]);
  });
});

test.describe('тексты карточки отдельно от списка товаров (ADR 0009)', () => {
  const DNA = '/tovar/time-to-grow-dna-peptide-100-ml';

  test('готовая страница: тексты из её HTML, весь стартовый JS назван в HTML — без цепочки запросов', async ({
    page,
  }) => {
    const scripts: string[] = [];
    page.on('request', (r) => {
      const { origin, pathname } = new URL(r.url());
      if (
        origin === new URL(page.url() || 'http://localhost:8787').origin &&
        pathname.endsWith('.js')
      )
        scripts.push(pathname.slice(1));
    });
    const response = await page.goto(DNA);
    const html = (await response?.text()) ?? '';
    await page.waitForLoadState('networkidle');
    // после показа «доставим за 2–4 дня» становится датой — страница ожила
    await expect(page.getByText(/доставим примерно \d/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Как применять' })).toBeVisible();
    await expect(page).toHaveTitle(/DNA\+Peptide/);
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((file) => !html.includes(`"${file}"`))).toEqual([]);
  });

  test('переход внутри сайта: тексты товара подгружаются', async ({ page }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    await page
      .getByRole('link', { name: /Регулятор роста волос DNA\+Peptide/ })
      .first()
      .click();
    await expect(page).toHaveURL(DNA);
    await expect(page.getByRole('heading', { name: 'Как применять' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Вопросы' })).toBeVisible();
    await expect(page).toHaveTitle(/DNA\+Peptide/);
  });
});
