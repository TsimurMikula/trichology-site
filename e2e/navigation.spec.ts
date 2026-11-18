import { expect, test, type Page } from '@playwright/test';
import { LOTION } from './helpers';

/**
 * Переход по ссылке открывает новую страницу сверху (задача 15, п. 7а.3).
 * Проверяем все внутренние ссылки без якоря со страниц, откуда люди уходят дальше:
 * шапка, подвал, карточки товаров, плитки, «Подробнее», «Подбор за 1 минуту».
 */
const FROM = ['/', '/tovary', '/protiv-vypadeniya', LOTION, '/dostavka-oplata', '/404'];

/** Внутренние адреса ссылок на странице (без якоря и без внешних). */
const internalLinks = (page: Page) =>
  page.$$eval('a[href^="/"]', (links) => [
    ...new Set(
      links
        .map((a) => a.getAttribute('href') ?? '')
        .filter((href) => !href.includes('#') && !href.startsWith('/api/')),
    ),
  ]);

const scrollToBottom = (page: Page) =>
  page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });

test.describe('переходы', () => {
  for (const from of FROM) {
    test(`со страницы ${from} — новая страница открывается сверху`, async ({ page }) => {
      test.setTimeout(from === '/tovary' ? 480_000 : 120_000); // десятки переходов; в каталоге — все 61 карточка
      await page.goto(from);
      await page.waitForLoadState('networkidle');
      const hrefs = (await internalLinks(page)).filter((href) => href !== from);
      expect(hrefs.length).toBeGreaterThan(0);

      const wrong: string[] = [];
      for (const href of hrefs) {
        await page.goto(from);
        await page.waitForLoadState('networkidle');
        await scrollToBottom(page);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        // Клик кодом: ссылка может быть в закрытом меню или под липкой панелью — важен переход, не попадание мышью
        await page.$eval(`a[href="${href}"]`, (a) => {
          (a as HTMLAnchorElement).click();
        });
        // Путь, без запроса: заказ убирает ?t= из адреса
        await page.waitForURL((url) => url.pathname === new URL(href, url).pathname);
        // Роутер прокручивает после показа страницы — ждём до 2 с, иначе записываем, где осталась
        const atTop = await page
          .waitForFunction(() => window.scrollY === 0, null, { timeout: 2000 })
          .then(() => true)
          .catch(() => false);
        if (!atTop) wrong.push(`${href}: ${String(await page.evaluate(() => window.scrollY))}`);
      }
      expect(wrong).toEqual([]);
    });
  }

  test('ссылка с якорем ведёт к блоку, а не наверх', async ({ page }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    const anchor = page.locator('a[href*="/#"]').first();
    test.skip((await anchor.count()) === 0, 'на странице нет ссылок с якорем');
    const href = (await anchor.getAttribute('href')) ?? '';
    await page.$eval(`a[href="${href}"]`, (a) => {
      (a as HTMLAnchorElement).click();
    });
    await page.waitForURL((url) => url.hash !== '');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test('«Назад» возвращает на прежнее место', async ({ page }) => {
    await page.goto('/tovary');
    await page.waitForLoadState('networkidle');
    await scrollToBottom(page);
    const before = await page.evaluate(() => window.scrollY);
    await page.$eval(`a[href="${LOTION}"]`, (a) => {
      (a as HTMLAnchorElement).click();
    });
    await page.waitForURL(`**${LOTION}`);
    await page.goBack();
    await page.waitForURL('**/tovary');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
  });
});
