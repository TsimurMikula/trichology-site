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

const DESKTOP = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false };

/** Каталог после загрузки скриптов: до того фильтры неактивны (N127). */
const openCatalog = async (page: Page, path = '/tovary') => {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
};

const sheetOf = (page: Page) => page.locator('app-product-browser dialog');
const box = (page: Page, name: string) =>
  page.getByRole('checkbox', { name: new RegExp(`^${name} \\d+$`) });
const chip = (page: Page, name: string) =>
  page.locator('app-product-browser .group-chip', { hasText: name });
const robots = (page: Page) => page.locator('meta[name="robots"]');

/** Страница и строка чипов не шире окна (N127: прокрутки вбок нет). */
const noSideScroll = async (page: Page) => {
  const widths = await page.evaluate(() => {
    const row = document.querySelector('app-product-browser .chips-row');
    const root = document.documentElement;
    return [row?.scrollWidth, row?.clientWidth, root.scrollWidth, root.clientWidth];
  });
  expect(widths[0]).toBe(widths[1]);
  expect(widths[2]).toBe(widths[3]);
};

test.describe('фильтры каталога: компьютер — колонка слева (N105, N127)', () => {
  test.use(DESKTOP);

  test('«Для роста» + «Шампуни»: результат на первом экране, адрес, нули неактивны; «Назад» и «Сбросить»', async ({
    page,
  }) => {
    await openCatalog(page);
    await expect(page.locator('app-product-browser .chips-row')).toBeHidden();
    await expect(robots(page)).toHaveCount(0);
    await box(page, 'Для роста').check();
    await expect(box(page, 'Для роста')).toBeFocused();
    await box(page, 'Шампуни').check();
    await expect(page).toHaveURL(/\/tovary\?zadacha=rost&tip=shampuni$/);
    await expect(page.getByText('Найдено 2 товара')).toBeVisible();
    await expect(page.locator('app-product-card')).toHaveCount(2);
    const first = await page.locator('app-product-card').first().boundingBox();
    expect(first?.y).toBeLessThan(800);
    await expect(robots(page)).toHaveAttribute('content', 'noindex, follow');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://gustota.by/tovary',
    );
    await expect(page.locator('app-product-browser input:disabled').first()).toBeAttached();
    await expect(page.getByRole('button', { name: 'Убрать фильтр: Шампуни' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/tovary\?zadacha=rost$/);
    await expect(box(page, 'Шампуни')).not.toBeChecked();

    await sheetOf(page).getByRole('button', { name: 'Сбросить' }).click();
    await expect(page).toHaveURL(/\/tovary$/);
    await expect(page.getByText('61 товар', { exact: true })).toBeVisible();
    await expect(page.locator('app-product-card')).toHaveCount(61);
    await expect(robots(page)).toHaveCount(0);
  });

  test('колонка липкая; выбор после прокрутки возвращает к началу товаров', async ({ page }) => {
    await openCatalog(page);
    await page.evaluate(() => {
      window.scrollTo(0, 3000);
    });
    await expect(box(page, 'Для роста')).toBeInViewport();
    await box(page, 'Для роста').check();
    await expect(page.getByText('Найдено 30 товаров')).toBeInViewport();
  });

  test('клавиатура: пробел выбирает; «Все бренды» раскрывает остальные, фокус — на шестой', async ({
    page,
  }) => {
    await openCatalog(page);
    await box(page, 'Для роста').focus();
    await page.keyboard.press('Space');
    await expect(page).toHaveURL(/zadacha=rost$/);
    const brands = page.getByRole('group', { name: 'Бренд' }).getByRole('checkbox');
    await expect(brands).toHaveCount(5);
    const more = page.getByRole('button', { name: /^Все бренды · \d+$/ });
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(more).toHaveCount(0);
    expect(await brands.count()).toBeGreaterThan(5);
    await expect(page.locator('app-product-browser fieldset input:focus')).toHaveCount(1);
  });
});

test.describe('фильтры каталога: телефон — чипы групп и панель (N127)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('чип открывает свою группу; выбор в адресе; «Сбросить»; строка липкая', async ({ page }) => {
    await openCatalog(page);
    const sheet = sheetOf(page);
    await chip(page, 'Задача').click();
    await expect(page.getByRole('dialog', { name: 'Задача' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Закрыть фильтры' })).toBeFocused();
    await expect(sheet.getByRole('group')).toHaveCount(1);
    await box(page, 'Для роста').check();
    await sheet.getByRole('button', { name: 'Показать 30 товаров' }).click();
    await expect(sheet).toBeHidden();
    await expect(chip(page, 'Задача')).toBeFocused();
    await expect(chip(page, 'Задача')).toHaveAttribute('aria-label', 'Задача: Для роста');

    await chip(page, 'Тип').click();
    await box(page, 'Шампуни').check();
    await sheet.getByRole('button', { name: 'Показать 2 товара' }).click();
    await expect(page).toHaveURL(/\/tovary\?zadacha=rost&tip=shampuni$/);
    await expect(page.locator('app-product-browser .found')).toHaveText('2 товара', {
      useInnerText: true,
    });
    await expect(page.locator('app-product-browser .picked')).toBeHidden();

    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(/\/tovary$/);
    await expect(page.getByText('61 товар', { exact: true })).toBeVisible();

    await page.evaluate(() => {
      window.scrollTo(0, 4000);
    });
    const row = await page.locator('app-product-browser .chips-row').boundingBox();
    expect(Math.round(row?.y ?? -1)).toBe(0);
  });

  test('«все фильтры» — все группы гармошкой: «Задача» и «Причина» раскрыты; выбранное — подписью', async ({
    page,
  }) => {
    await openCatalog(page);
    const sheet = sheetOf(page);
    await page.getByRole('button', { name: 'Все фильтры' }).click();
    await expect(page.getByRole('dialog', { name: 'Фильтры' })).toBeVisible();
    for (const [group, open] of [
      ['Задача', 'true'],
      ['Причина', 'true'],
      ['Тип', 'false'],
      ['Бренд', 'false'],
    ] as const) {
      await expect(sheet.getByRole('button', { name: group })).toHaveAttribute(
        'aria-expanded',
        open,
      );
    }
    await box(page, 'Для роста').check();
    await box(page, 'Жирная кожа головы').check();
    await expect(page).toHaveURL(/zadacha=rost&prichina=zhirnaya-kozha$/);
    await expect(sheet.getByRole('button', { name: 'Показать 3 товара' })).toBeVisible();
    await sheet.getByRole('button', { name: /^Причина/ }).click();
    await expect(sheet.getByRole('button', { name: 'Причина Жирная кожа головы' })).toBeVisible();
    const reset = sheet.getByRole('button', { name: 'Сбросить', exact: true });
    await expect(reset).toHaveCSS('text-decoration-line', 'none');
    await reset.click();
    await expect(sheet.getByRole('button', { name: 'Показать 61 товар' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: 'Все фильтры' })).toBeFocused();
  });

  for (const width of [375, 360, 320]) {
    test(`ширина ${String(width)} px: выбор во всех группах — без прокрутки вбок`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      await openCatalog(
        page,
        '/tovary?zadacha=rost&prichina=zhirnaya-kozha&tip=ampuly&brend=fabao',
      );
      await expect(chip(page, 'Бренд')).toHaveClass(/\bon\b/);
      await noSideScroll(page);
      // 360–375 px — чипы в одну строку; уже — перенос
      const tops = await page
        .locator('app-product-browser .chips-row > button')
        .evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().top)));
      if (width >= 360) expect(new Set(tops).size).toBe(1);
    });
  }
});

test.describe('фильтры каталога без скриптов (N127)', () => {
  test.use({ javaScriptEnabled: false });

  test('видна вся сетка; флажки, чипы и порядок неактивны', async ({ page }) => {
    await page.goto('/tovary');
    await expect(page.locator('app-product-card')).toHaveCount(61);
    const controls = page.locator(
      'app-product-browser input, app-product-browser .chips-row button, app-product-browser select',
    );
    expect(await controls.count()).toBeGreaterThan(20);
    for (const control of await controls.all()) await expect(control).toBeDisabled();
  });
});

test.describe('фильтры каталога: порядок и ссылки', () => {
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
    await chip(page, 'Тип').click();
    await box(page, 'Шампуни').check();
    await sheetOf(page).getByRole('button', { name: 'Показать 12 товаров' }).click();
    await expect(page).toHaveURL(/sort=deshevle&tip=shampuni$/);
    await expect(page.locator('app-product-browser .found')).toHaveText('12 товаров', {
      useInnerText: true,
    });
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
    const frame = page.locator('app-product-browser label.sort');
    await sort.click();
    await sort.selectOption('deshevle');
    await expect(page).toHaveURL(/\?sort=deshevle$/);
    await expect(sort).toBeFocused();
    await expect(frame).toHaveCSS('outline-style', 'none');
    await expect(sort).toHaveCSS('outline-style', 'none');
    // с клавиатуры: с чипа «Бренд» по Tab — рамка у всей кнопки (значок + слово + стрелка)
    await chip(page, 'Бренд').focus();
    await page.keyboard.press('Tab');
    await expect(sort).toBeFocused();
    await expect(frame).toHaveCSS('outline-style', 'solid');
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
    await expect(chip(page, 'Причина')).toHaveAttribute(
      'aria-label',
      'Причина: Жирная кожа головы',
    );
    await expect(robots(page)).toHaveAttribute('content', 'noindex, follow');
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
    await expect(chip(page, 'Задача')).toBeEnabled();
    // Адрес с фильтром на главной — meta появляется вместе с блоком (заголовок ставит Worker сразу)
    await chip(page, 'Тип').click();
    await box(page, 'Шампуни').check();
    await expect(robots(page)).toHaveAttribute('content', 'noindex, follow');
  });

  for (const [name, view, filters] of [
    ['телефон', { width: 375, height: 812 }, '.chips-row'],
    ['компьютер', { width: 1280, height: 800 }, '.sheet'],
  ] as const) {
    test(`главная, ${name}: фильтр липнет только внутри «Все товары» и уезжает с концом блока`, async ({
      page,
    }) => {
      await page.setViewportSize(view);
      await openCatalog(page, '/');
      const all = page.locator('#vse-tovary');
      await all.scrollIntoViewIfNeeded();
      await expect(all.locator('app-product-card')).toHaveCount(61);
      const panel = all.locator(`app-product-browser ${filters}`);
      await all.locator('app-product-card').nth(30).scrollIntoViewIfNeeded();
      await expect(panel).toBeInViewport();
      await all.evaluate((el) => {
        window.scrollBy(0, el.getBoundingClientRect().bottom + 8);
      });
      await expect(panel).not.toBeInViewport();
    });
  }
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
