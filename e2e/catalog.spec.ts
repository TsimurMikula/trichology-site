import { expect, test, type Page } from '@playwright/test';
import { LOTION_NAME, openMenu } from './helpers';

const ldTypes = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) =>
      nodes.map((n) => (JSON.parse(n.textContent) as { '@type': string })['@type']),
    );

test.describe('каталог /tovary', () => {
  test('товары группами по типу, фильтры «Задача», «Причина», «Тип», «Бренд» и ссылки на подборки (N101, N105); скрытого нет', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Каталог');
    // 65 товаров К2 + Kirkland − 5 вторых объёмов (в сетке один объём, N100)
    await expect(page.locator('app-product-card')).toHaveCount(61);
    await expect(page.getByText('61 товар', { exact: true })).toBeVisible();
    await expect(page.getByText('Шампунь для жирной кожи')).toHaveCount(0);
    const titles = page.locator('app-catalog h2.block-title');
    await expect(titles.first()).toHaveText('Лосьоны и спреи');
    await expect(titles.nth(1)).toHaveText('Ампулы и сыворотки');
    for (const row of ['Задача', 'Причина', 'Тип', 'Бренд']) {
      await expect(page.getByRole('group', { name: row, includeHidden: true })).toHaveCount(1);
    }
    await expect(
      page
        .getByRole('navigation', { name: 'Бренды', exact: true })
        .getByRole('link', { name: 'DSD de Luxe', exact: true }),
    ).toHaveAttribute('href', '/dsd-de-luxe');
    await expect(
      page
        .getByRole('navigation', { name: 'По задаче', exact: true })
        .getByRole('link', { name: 'Против выпадения', exact: true }),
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
    const after = await hint.evaluate((el) => el.previousElementSibling?.tagName);
    expect(after).toBe('APP-PRODUCT-BROWSER');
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

  test('ссылка «Каталог» в шапке ведёт в каталог', async ({ page }) => {
    await page.goto('/minoksidil');
    const link = page.locator('header').getByRole('link', { name: 'Каталог' });
    await expect(link).toBeHidden(); // телефон: меню свёрнуто
    await openMenu(page);
    await link.click();
    await expect(page).toHaveURL(/\/tovary$/);
    // Меню на <details> закрывается после перехода (приложение не перезагружает страницу)
    await expect(link).toBeHidden();
  });
});

test.describe('фильтры каталога (N105, ADR 0010)', () => {
  test('два фильтра сразу: числа пересчитываются, ноль — серый; выбор в адресе; «Назад» и «Сбросить»', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const sheet = page.getByRole('dialog', { name: 'Фильтры' });
    await page.getByRole('button', { name: 'Фильтры', exact: true }).click();
    await expect(sheet).toBeVisible();
    // Фокус — на «Закрыть», не на первом варианте (N107); раскрыты «Задача» и «Причина», «Тип» и «Бренд» свёрнуты (N108)
    await expect(sheet.getByRole('button', { name: 'Закрыть фильтры' })).toBeFocused();
    await expect(sheet.getByRole('button', { name: 'Задача' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(sheet.getByRole('button', { name: 'Причина' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    for (const group of ['Тип', 'Бренд']) {
      await expect(sheet.getByRole('button', { name: group })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    }
    await expect(sheet.getByRole('button', { name: /^Kirkland/ })).toBeHidden();
    await expect(sheet.getByRole('button', { name: /^Шампуни/ })).toBeHidden();
    await sheet.getByRole('button', { name: 'Тип' }).click();
    await sheet.getByRole('button', { name: /^Шампуни/ }).click();
    await expect(page).toHaveURL(/\/tovary\?tip=shampuni$/);
    await expect(sheet.getByRole('button', { name: /^Показать 12 товаров/ })).toBeVisible();
    // у шампуней нет Kirkland и причины «после стресса» — в раскрытой группе варианты видны, но неактивны
    await sheet.getByRole('button', { name: 'Бренд' }).click();
    await expect(sheet.getByRole('button', { name: /^Kirkland/ })).toBeDisabled();
    await expect(sheet.getByRole('button', { name: /^После стресса/ })).toBeDisabled();
    await sheet.getByRole('button', { name: /^DSD de Luxe 3$/ }).click();
    await expect(page).toHaveURL(/tip=shampuni&brend=dsd-de-luxe$/);
    await sheet.getByRole('button', { name: 'Показать 3 товара' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('app-product-card')).toHaveCount(3);
    await expect(page.getByText('Найдено 3 товара')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Фильтры 2' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Убрать фильтр: Шампуни' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/tovary\?tip=shampuni$/);
    await expect(page.locator('app-product-card')).toHaveCount(12);

    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(/\/tovary$/);
    await expect(page.locator('app-product-card')).toHaveCount(61);
    await expect(page.getByText('61 товар', { exact: true })).toBeVisible();
  });

  test('«Задача» и «Причина» вместе: «и» между группами, выбранное — подписью свёрнутой группы (N107)', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const sheet = page.getByRole('dialog', { name: 'Фильтры' });
    await page.getByRole('button', { name: 'Фильтры', exact: true }).click();
    await sheet.getByRole('button', { name: /^Для роста/ }).click();
    await expect(sheet.getByRole('button', { name: 'Показать 30 товаров' })).toBeVisible();
    // «Причина» раскрыта сразу (N108)
    await sheet.getByRole('button', { name: /^Жирная кожа головы/ }).click();
    await expect(page).toHaveURL(/zadacha=rost&prichina=zhirnaya-kozha$/);
    await expect(sheet.getByRole('button', { name: 'Показать 3 товара' })).toBeVisible();
    await sheet.getByRole('button', { name: /^Причина/ }).click();
    await expect(sheet.getByRole('button', { name: 'Причина Жирная кожа головы' })).toBeVisible();
    // «Сбросить» в шапке панели — тихой кнопкой, без подчёркивания
    const reset = sheet.getByRole('button', { name: 'Сбросить', exact: true });
    await expect(reset).toHaveCSS('text-decoration-line', 'none');
    await reset.click();
    await expect(sheet.getByRole('button', { name: 'Показать 61 товар' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Закрыть фильтры' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('app-product-card')).toHaveCount(61);
  });

  test('порядок «Дешевле» / «Дороже» (N120): один список по цене, в адресе, вместе с фильтром; «Назад» — снова группы', async ({
    page,
  }) => {
    const prices = () =>
      page
        .locator('app-product-card .price')
        .evaluateAll((nodes) => nodes.map((n) => Number.parseInt(n.textContent, 10)));
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const sort = page.getByLabel('Порядок товаров');
    await expect(sort).toHaveValue('');
    await expect(sort.locator('option')).toHaveText(['Рекомендуем', 'Дешевле', 'Дороже']);

    await sort.selectOption('deshevle');
    await expect(page).toHaveURL(/\/tovary\?sort=deshevle$/);
    await expect(page.locator('app-catalog h2.block-title')).toHaveCount(0);
    await expect(page.locator('app-product-card')).toHaveCount(61);
    const up = await prices();
    expect(up).toEqual([...up].sort((a, b) => a - b));

    // фильтр после порядка: порядок остаётся, «Найдено N» верно
    await page.getByRole('button', { name: 'Фильтры', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Фильтры' });
    await sheet.getByRole('button', { name: 'Тип' }).click();
    await sheet.getByRole('button', { name: /^Шампуни/ }).click();
    await sheet.getByRole('button', { name: 'Показать 12 товаров' }).click();
    await expect(page).toHaveURL(/sort=deshevle&tip=shampuni$/);
    await expect(page.getByText('Найдено 12 товаров')).toBeVisible();
    const shampoos = await prices();
    expect(shampoos).toEqual([...shampoos].sort((a, b) => a - b));

    await sort.selectOption('dorozhe');
    await expect(page).toHaveURL(/sort=dorozhe&tip=shampuni$/);
    const down = await prices();
    expect(down).toEqual([...down].sort((a, b) => b - a));

    // «Сбросить» снимает фильтры, порядок оставляет
    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(/\/tovary\?sort=dorozhe$/);
    await expect(page.locator('app-product-card')).toHaveCount(61);

    // «Рекомендуем» — снова группы, параметр уходит из адреса
    await sort.selectOption('');
    await expect(page).toHaveURL(/\/tovary$/);
    await expect(page.locator('app-catalog h2.block-title').first()).toHaveText('Лосьоны и спреи');
    // «Назад» возвращает прошлый порядок
    await page.goBack();
    await expect(page).toHaveURL(/\/tovary\?sort=dorozhe$/);
    await expect(sort).toHaveValue('dorozhe');
    await expect(page.locator('app-catalog h2.block-title')).toHaveCount(0);
  });

  test('порядок: рамка фокуса — вокруг всей кнопки и только с клавиатуры; после нажатия пальцем её нет', async ({
    page,
  }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const sort = page.getByLabel('Порядок товаров');
    const box = page.locator('app-product-browser label.sort');
    await sort.click();
    await sort.selectOption('deshevle');
    await expect(page).toHaveURL(/\?sort=deshevle$/);
    await expect(sort).toBeFocused();
    await expect(box).toHaveCSS('outline-style', 'none');
    await expect(sort).toHaveCSS('outline-style', 'none');
    // с клавиатуры: с «Фильтры» по Tab — рамка у всей кнопки (значок + слово + стрелка)
    await page.getByRole('button', { name: 'Фильтры', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(sort).toBeFocused();
    await expect(box).toHaveCSS('outline-style', 'solid');
    await expect(sort).toHaveCSS('outline-style', 'none');
  });

  test('ссылка с порядком открывает его; неизвестный порядок — «Рекомендуем»', async ({ page }) => {
    await page.goto('/tovary?sort=dorozhe');
    await expect(page.getByLabel('Порядок товаров')).toHaveValue('dorozhe');
    await expect(page.locator('app-product-card .price').first()).toContainText('695 BYN');
    await page.goto('/tovary?sort=populyarnye');
    await expect(page.getByLabel('Порядок товаров')).toHaveValue('');
    await expect(page.locator('app-catalog h2.block-title').first()).toHaveText('Лосьоны и спреи');
  });

  test('ссылка с фильтрами открывает выбор; неизвестные значения — мимо', async ({ page }) => {
    await page.goto('/tovary?prichina=zhirnaya-kozha,net-takoy&utm_source=ig');
    await expect(page.locator('app-product-card')).toHaveCount(7);
    await expect(
      page.getByRole('button', { name: 'Убрать фильтр: Жирная кожа головы' }),
    ).toBeVisible();
  });

  test('главная: под товарами фокуса — «Все товары» с теми же фильтрами, грузятся у экрана', async ({
    page,
  }) => {
    await page.goto('/');
    const all = page.locator('#vse-tovary');
    await expect(all.getByRole('heading', { level: 2 })).toHaveText('Все товары');
    await expect(all.locator('app-product-card')).toHaveCount(0); // до прокрутки — только ссылка
    await expect(all.getByRole('link', { name: 'Открыть весь каталог' })).toHaveAttribute(
      'href',
      '/tovary',
    );
    await all.scrollIntoViewIfNeeded();
    await expect(all.locator('app-product-card')).toHaveCount(61);
    await expect(all.locator('h3.block-title').first()).toHaveText('Лосьоны и спреи');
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
  test('feed.yml — YML для Директа: товары в BYN, скрытых нет (задача 14)', async ({ request }) => {
    const res = await request.get('/feed.yml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<yml_catalog date="');
    expect(xml).toContain('<currency id="BYN" rate="1"/>');
    expect(xml).toContain('<url>https://gustota.by/tovar/');
    expect(xml).toContain('<picture>https://gustota.by/img/');
    expect(xml.match(/<offer /g)?.length).toBeGreaterThan(50);
  });

  test('название магазина в заголовках — из site.json через {shop} (N113)', async ({ page }) => {
    await page.goto('/kontakty');
    await expect(page).toHaveTitle('Контакты — Густота');
    await page.goto('/tovary');
    await expect(page).toHaveTitle(/ — Густота$/);
    await page.goto('/podbor');
    await expect(page).toHaveTitle(/ — Густота$/);
  });
});
