import { expect, test, type Page } from '@playwright/test';
import { fillRecipient, submitOrder } from './helpers';

/** Подбор работает с JS: кнопки вариантов — после гидратации. */
const open = async (page: Page, url: string) => {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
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
    await page.getByRole('link', { name: 'Заказать' }).click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toContainText('Миноксидил 5 % Kirkland, 60 мл');
    await expect(page.locator('.line select')).toHaveValue('3');

    // Друг видит в сообщении, какое правило подбора сработало (server.md §6)
    await fillRecipient(page);
    const order = await submitOrder(page);
    expect(order.attribution['quiz']).toBe('rost-muzh');
  });

  test('совет с товарами (N51): проплешины — честный текст, что можно сейчас и оговорка', async ({
    page,
  }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-zhen_gde-pleshi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Сначала — к трихологу или дерматологу',
    );
    await expect(page.getByRole('heading', { name: 'Что можно сейчас' })).toBeVisible();
    await expect(page.getByText('Решение о применении принимаете вы')).toBeVisible();
    await expect(page.locator('app-product-card')).toHaveCount(2);
    await page.getByRole('link', { name: 'Подробнее: Лосьон против выпадения, 100 мл' }).click();
    await expect(page).toHaveURL(/\/tovar\/losyon-protiv-vypadeniya-x$/);
  });

  test('?cel=rost — первый ответ выбран, начинаем со второго вопроса', async ({ page }) => {
    await open(page, '/podbor?cel=rost');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Для кого подбираем?');
    await expect(page.locator('.count')).toHaveText('2 из 5');
    await page.getByRole('button', { name: 'Назад' }).click();
    await expect(page.getByRole('button', { name: 'Волос стало меньше' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('?cel= — первый вопрос не мелькает, пока грузится скрипт (п. 7а.2)', async ({ page }) => {
    // Скрипты задерживаем: так видно, что показывает готовая страница до гидратации
    await page.route('**/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto('/podbor?cel=rost', { waitUntil: 'domcontentloaded' });
    // Снимок сразу, без ожидания: скрипт ещё не пришёл
    expect(await page.getByRole('heading', { name: 'Что вас беспокоит?' }).isVisible()).toBe(false);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Для кого подбираем?', {
      timeout: 10_000,
    });
  });

  test('без ?cel= и ?o= первый вопрос виден сразу, до скрипта', async ({ page }) => {
    await page.route('**/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto('/podbor?ot=tovar', { waitUntil: 'domcontentloaded' });
    expect(await page.getByRole('heading', { name: 'Что вас беспокоит?' }).isVisible()).toBe(true);
  });

  test('пока нет товаров «можно при беременности», вопроса о беременности нет (N58)', async ({
    page,
  }) => {
    await open(page, '/podbor?cel=vypadenie');
    await pick(page, 'Для женщины');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Где это заметнее всего?');
    // Старая ссылка с ответом «беременность» — подбор с начала, а не пустой совет
    await open(page, '/podbor?o=cel-vypadenie_pol-zhen_beremennost-da');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что вас беспокоит?');
  });

  test('итог: фото товара, «Применяют вместе» галочкой и порог бесплатной доставки (N58)', async ({
    page,
  }) => {
    await open(page, '/podbor?o=cel-vypadenie_pol-muzh_gde-vsya_kak-gody_kozha-normalnaya');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'По вашим ответам подходит: Лосьон против выпадения, 100 мл',
    );
    await expect(page.locator('.offer app-photo img')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Применяют вместе' })).toBeVisible();
    const serum = page.getByRole('checkbox', { name: /Сыворотка в ампулах/ });
    await expect(serum).not.toBeChecked();
    await expect(page.locator('.to-free')).toHaveText('До бесплатной доставки 30 BYN');
    await expect(page.locator('app-sticky-bar b')).toHaveText('275 BYN');

    await serum.check();
    await expect(page.locator('.to-free')).toHaveText('Доставка бесплатно');
    await expect(page.locator('app-sticky-bar b')).toHaveText('400 BYN');
    await page.getByRole('link', { name: 'Заказать' }).click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await expect(page.locator('.line')).toHaveCount(2);
    await expect(page.locator('.lines')).toContainText('Сыворотка в ампулах');
  });

  test('битый ?o= — подбор с начала', async ({ page }) => {
    await open(page, '/podbor?o=cel-luna');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что вас беспокоит?');
  });
});
