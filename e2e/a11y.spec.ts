// Доступность (задача 09, A2): axe по правилам WCAG 2.1 A/AA на всех типах страниц и состояниях.
// Порог — 0 нарушений уровней serious и critical; мелкие тоже показываем в отчёте.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { LOTION } from './helpers';

const audit = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return violations.map(
    (v) => `${v.impact ?? '?'} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
};

const PAGES = [
  '/',
  '/tovary',
  '/protiv-vypadeniya',
  LOTION,
  '/minoksidil',
  '/boroda',
  '/podbor',
  '/podbor/rost', // готовая страница подбора: вопрос 2 в HTML (N62)
  '/dostavka-oplata',
  '/_bloki', // все блоки × все тона, в том числе dark
];

test.describe('доступность (axe)', () => {
  for (const url of PAGES) {
    test(`страница ${url}`, async ({ page }) => {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      expect(await audit(page)).toEqual([]);
    });
  }

  test('форма отзыва: пустая и с ошибками', async ({ page }) => {
    await page.goto('/otzyv');
    // капча Cloudflare держит соединения — «networkidle» не наступает
    await expect(page.getByRole('heading', { name: 'Ваш отзыв', level: 1 })).toBeVisible();
    await page.waitForFunction(() =>
      document.querySelector('app-review')?.hasAttribute('ng-version'),
    );
    expect(await audit(page)).toEqual([]);
    await page.getByRole('button', { name: 'Отправить отзыв' }).click();
    await expect(page.getByText('Выберите товар')).toBeVisible();
    expect(await audit(page)).toEqual([]);
  });

  test('заказ: форма и ошибки полей', async ({ page }) => {
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await page.waitForLoadState('networkidle');
    expect(await audit(page)).toEqual([]);
    await page.getByRole('button', { name: 'Заказать' }).click();
    await expect(page.getByText('Напишите имя и фамилию')).toBeVisible();
    expect(await audit(page)).toEqual([]);
  });

  test('заказ: выбор отделения Белпочты', async ({ page }) => {
    await page.goto(LOTION);
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', { name: 'Заказать' }).first().click();
    await expect(page).toHaveURL(/\/zakaz$/);
    await page.getByLabel('Город или населённый пункт').fill('Смолев');
    await expect(page.getByLabel('Отделение Белпочты')).toBeVisible();
    expect(await audit(page)).toEqual([]);
    await page.getByLabel('Отделение Белпочты').selectOption({ index: 1 });
    expect(await audit(page)).toEqual([]);
  });

  test('подбор: вопрос и итог', async ({ page }) => {
    await page.goto('/podbor?cel=rost');
    await page.waitForLoadState('networkidle');
    expect(await audit(page)).toEqual([]);
    await page.goto('/podbor?o=cel-rost_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'По вашим ответам подходит',
    );
    expect(await audit(page)).toEqual([]);
  });

  test('итог подбора с «Применяют вместе», отмеченная добавка', async ({ page }) => {
    await page.goto('/podbor?o=cel-vypadenie_pol-muzh_gde-vsya_kak-gody_kozha-normalnaya');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Применяют вместе' })).toBeVisible();
    await page.locator('.addon input').first().check();
    expect(await audit(page)).toEqual([]);
  });

  test('итог подбора: «Показать ещё» раскрыт (N114)', async ({ page }) => {
    await page.goto('/podbor?o=cel-vypadenie_pol-muzh_gde-makushka_kak-gody_kozha-normalnaya');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /^Показать ещё/ }).click();
    expect(await audit(page)).toEqual([]);
  });

  test('каталог на компьютере: колонка фильтров с выбором (N127)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/tovary?zadacha=rost&tip=shampuni');
    await expect(page.getByText('Найдено 2 товара')).toBeVisible();
    expect(await audit(page)).toEqual([]);
  });

  test('каталог на телефоне: панель группы и панель всех фильтров (N127)', async ({ page }) => {
    await page.goto('/tovary?zadacha=rost');
    await page.waitForLoadState('networkidle');
    const sheet = page.locator('app-product-browser dialog');
    await page.locator('app-product-browser .group-chip', { hasText: 'Тип' }).click();
    await expect(sheet).toBeVisible();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(await audit(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Все фильтры/ }).click();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(await audit(page)).toEqual([]);
  });

  test('главная с блоком «Все товары» (N127)', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.locator('#vse-tovary').scrollIntoViewIfNeeded();
    await expect(page.locator('#vse-tovary app-product-card')).toHaveCount(61);
    expect(await audit(page)).toEqual([]);
  });

  test('меню открыто (телефон)', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.locator('.site-menu summary').click();
    await expect(page.locator('.site-menu')).toHaveAttribute('open', '');
    expect(await audit(page)).toEqual([]);
  });

  for (const url of ['/', LOTION, '/minoksidil']) {
    test(`после прокрутки ${url}: липкая кнопка на экране`, async ({ page }) => {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => {
        window.scrollTo(0, window.innerHeight * 1.5);
      });
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
      expect(await audit(page)).toEqual([]);
    });
  }
});
