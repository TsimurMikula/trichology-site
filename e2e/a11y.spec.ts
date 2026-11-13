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
  '/podbor',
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
});
