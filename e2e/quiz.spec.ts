import { expect, test, type Page } from '@playwright/test';
import { LOTION, LOTION_NAME, fillRecipient, submitOrder } from './helpers';

/** Подбор работает с JS: кнопки вариантов — после гидратации. */
const open = async (page: Page, url: string) => {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
};

/**
 * Держит файлы по шаблону, пока тест их не отпустит: так видно готовую страницу до стилей и гидратации.
 * Ждать `domcontentloaded` с задержкой нельзя — модульные скрипты его откладывают, и к нему всё уже загружено.
 */
const holdAssets = async (page: Page, pattern: RegExp): Promise<() => void> => {
  const held: (() => void)[] = [];
  let open = false;
  await page.route(pattern, async (route) => {
    if (!open) await new Promise<void>((resolve) => held.push(resolve));
    await route.continue();
  });
  return () => {
    open = true;
    for (const go of held) go();
  };
};

const pick = (page: Page, label: string) => page.getByRole('button', { name: label }).click();

test.describe('подбор', () => {
  test('в HTML — первый вопрос и метаданные страницы', async ({ page }) => {
    await page.goto('/podbor');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что вас беспокоит?');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/podbor$/);
  });

  test('подбор → рекомендация → заказ', async ({ page }) => {
    await open(page, '/podbor');
    await pick(page, 'Волос стало меньше');
    await pick(page, 'Для мужчины');
    await pick(page, 'Пробор и макушка');
    await pick(page, 'Постепенно, несколько лет');
    await expect(page.locator('.count')).toHaveText('5 из 5');
    await pick(page, 'Обычная');
    await expect(page.getByRole('heading', { name: 'Ваши ответы' })).toBeVisible();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Миноксидил 5 % Kirkland, 60 мл',
    );
    await expect(page).toHaveURL(/\?o=cel-rost_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya$/);
    await page.locator('.button.order').click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toContainText('Миноксидил 5 % Kirkland, 60 мл');
    // фасовка — по умолчанию 1 упаковка (N105): в правиле с несколькими товарами курс не навязываем (N115)
    await expect(page.locator('.line select')).toHaveValue('1');

    // Друг видит в сообщении, какое правило подбора сработало (server.md §6)
    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.attribution['quiz']).toBe('rost-muzh');
  });

  test('совет с товарами (N51): проплешины — честный текст, что можно сейчас и оговорка', async ({
    page,
  }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-zhen_beremennost-net_gde-pleshi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Сначала — к трихологу или дерматологу',
    );
    await expect(page.getByRole('heading', { name: 'Что можно сейчас' })).toBeVisible();
    await expect(page.getByText('Решение о применении принимаете вы')).toBeVisible();
    await expect(page.locator('app-product-card')).toHaveCount(2);
    await page.getByRole('link', { name: `Подробнее: ${LOTION_NAME}` }).click();
    await expect(page).toHaveURL(new RegExp(`${LOTION}$`));
  });

  test('?cel=rost — первый ответ выбран, начинаем со второго вопроса', async ({ page }) => {
    await open(page, '/podbor?cel=rost');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Для кого подбираем?');
    await expect(page.locator('.count')).toHaveText('2 из 6');
    await page.getByRole('button', { name: 'Назад' }).click();
    await expect(page.getByRole('button', { name: 'Волос стало меньше' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('?cel= — первый вопрос не мелькает, пока грузятся стили и скрипт (п. 7а.2, 7б.1)', async ({
    page,
  }) => {
    // Полный файл стилей пришёл, скрипт — ещё нет; и до стилей (в HTML — только критический CSS)
    for (const pattern of [/\.js$/, /\.(css|js)$/]) {
      const release = await holdAssets(page, pattern);
      await page.goto('/podbor?cel=rost', { waitUntil: 'commit' });
      // По тегу, не по роли: скрытый заголовок роль не находит — ждала бы, пока страховка снимет класс
      const first = page.locator('h1', { hasText: 'Что вас беспокоит?' });
      await first.waitFor({ state: 'attached' });
      expect(await first.isVisible(), String(pattern)).toBe(false);
      release();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Для кого подбираем?');
    }
  });

  test('без ?cel= и ?o= первый вопрос виден сразу, до стилей и скрипта', async ({ page }) => {
    const release = await holdAssets(page, /\.(css|js)$/);
    await page.goto('/podbor?ot=tovar', { waitUntil: 'commit' });
    // По тегу, не по роли: скрытый заголовок роль не находит — ждала бы, пока страховка снимет класс
    const first = page.locator('h1', { hasText: 'Что вас беспокоит?' });
    await first.waitFor({ state: 'attached' });
    expect(await first.isVisible()).toBe(true);
    release();
  });

  test('чип → готовая страница /podbor/rost: вопрос 2 в HTML, виден без скрипта, canonical — /podbor (N62)', async ({
    page,
  }) => {
    await page.route(/\.js$/, (route) => route.abort());
    await page.goto('/podbor/rost?ot=glavnaya');
    await expect(page.locator('h1')).toHaveText('Для кого подбираем?');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.count')).toHaveText('2 из 6');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/podbor$/);
  });

  test('готовая страница: ответ, нажатый до запуска скрипта, не теряется (повтор событий, N62)', async ({
    page,
  }) => {
    const release = await holdAssets(page, /\.js$/);
    await page.goto('/podbor/rost?ot=glavnaya', { waitUntil: 'commit' });
    await page.locator('button', { hasText: 'Для мужчины' }).click();
    release();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Где это заметнее всего?');
    await page.getByRole('button', { name: 'Назад' }).click();
    await page.getByRole('button', { name: 'Назад' }).click();
    // «Назад» с готовой страницы — к вопросу 1, адрес — /podbor
    await expect(page.getByRole('button', { name: 'Волос стало меньше' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page).toHaveURL(/\/podbor$/);
  });

  test('до запуска скрипта ссылки работают: повтор событий не глотает переходы (N62)', async ({
    page,
  }) => {
    const release = await holdAssets(page, /\.js$/);
    await page.goto('/podbor/rost', { waitUntil: 'commit' });
    await page.locator('footer a[href="/dostavka-oplata"]').click();
    await expect(page).toHaveURL(/\/dostavka-oplata$/);
    release();
  });

  test('?cel= в старой ссылке: подвал не прыгает, когда скрипт показывает вопрос 2 (CLS, N62)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shift: number };
      w.shift = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number }[]) w.shift += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const release = await holdAssets(page, /\.js$/);
    await page.goto('/podbor?cel=rost', { waitUntil: 'commit' });
    await page.locator('h1').waitFor({ state: 'attached' });
    await page.waitForTimeout(500); // спрятанный вопрос 1 и подвал уже на экране
    release();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Для кого подбираем?');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(
      0.01,
    );
  });

  test('беременность и ГВ — разные ответы; итог сразу, только товары с пометкой (N115)', async ({
    page,
  }) => {
    await open(page, '/podbor?cel=vypadenie');
    await pick(page, 'Для женщины');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Ждёте ребёнка или кормите грудью?',
    );
    await pick(page, 'Кормлю грудью');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Активатор роста волос Кофептид с NeuroStab, 100 мл',
    );
    await expect(page.locator('app-quiz-result > .note')).toContainText(
      'О кормлении грудью производитель не пишет',
    );
    await expect(page.locator('.cards app-product-card')).toHaveCount(1);
    await expect(page.locator('.cards .safe')).toHaveText('Можно при беременности — по инструкции');
    // Старая ссылка с прежним ответом «беременность» — подбор с начала
    await open(page, '/podbor?o=cel-vypadenie_pol-zhen_beremennost-da');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что вас беспокоит?');
  });

  test('ещё подходят: 2 видно сразу, один дешевле главного; «Показать ещё N» (N114)', async ({
    page,
  }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya');
    await expect(page.getByRole('heading', { name: 'Ещё подходят' })).toBeVisible();
    const cards = page.locator('.cards app-product-card');
    await expect(cards).toHaveCount(2);
    const more = page.getByRole('button', { name: /^Показать ещё \d+ подходящих$/ });
    const n = Number((await more.textContent())?.match(/\d+/)?.[0]);
    expect(n).toBeGreaterThan(2);
    await more.click();
    await expect(cards).toHaveCount(2 + n);
    await expect(more).toHaveCount(0);
    // Переход на карточку запасного — друг видит в заказе, из какого итога подбора пришли
    await cards
      .nth(0)
      .getByRole('link', { name: /^Подробнее:/ })
      .click();
    await expect(page).toHaveURL(/\/tovar\//);
  });

  test('жирная кожа: шампунь для неё — отмечен, шампуня линии нет (N115)', async ({ page }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-muzh_gde-vsya_kak-gody_kozha-zhirnaya');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Регулятор роста волос DNA+Peptide, 100 мл',
    );
    await expect(page.getByRole('checkbox', { name: /Фоллицель/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Шампунь-Активатор/ })).toHaveCount(0);
  });

  test('итог: фото товара, «Применяют вместе» галочкой — сумма и заказ (N58)', async ({ page }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Лосьон Три-Энерджи фактор 5,5 %, 100 мл',
    );
    await expect(page.locator('.offer app-photo img')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Применяют вместе' })).toBeVisible();
    const shampoo = page.getByRole('checkbox', { name: /Шампунь-Активатор/ });
    await expect(shampoo).not.toBeChecked();
    // по умолчанию 1 флакон (N105): 389 — выше порога бесплатной доставки
    await expect(page.locator('.delivery-line')).toHaveText('Доставка бесплатно');
    await expect(page.locator('app-sticky-bar b')).toHaveText('389 BYN');

    await shampoo.check();
    await expect(page.locator('app-sticky-bar b')).toHaveText('519 BYN');
    await page.locator('.button.order').click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toHaveCount(2);
    await expect(page.locator('.lines')).toContainText('Шампунь-Активатор');
  });

  test('итог: сначала всё о товаре, покупка внизу (N60)', async ({ page }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya');
    const order = await page
      .locator('main h2')
      .allTextContents()
      .then((titles) => titles.map((t) => t.trim()));
    expect(order).toEqual([
      'Почему это средство',
      'Кому подходит',
      'Как применять',
      'Когда ждать результат',
      'Сколько заказать',
      'Применяют вместе',
      'Ещё подходят',
    ]);
    // «Заказать» — после «Применяют вместе»
    const addon = await page.getByRole('heading', { name: 'Применяют вместе' }).boundingBox();
    const button = await page.locator('.button.order').boundingBox();
    expect(button?.y ?? 0).toBeGreaterThan(addon?.y ?? Infinity);
  });

  test('битый ?o= — подбор с начала', async ({ page }) => {
    await open(page, '/podbor?o=cel-luna');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что вас беспокоит?');
  });
});
