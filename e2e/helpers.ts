// Общее для e2e: адрес основного товара, заполнение получателя, отправка заказа, сбор нарушений CSP.
import type { Page } from '@playwright/test';

/** Основной товар e2e: в наличии, есть «дней на упаковку», курс 1 / 3 / 6, «Применяют вместе» (DSD 3.4). */
export const LOTION = '/tovar/dsd-de-luxe-3-4-dixidox-forte-10-ampul';
export const LOTION_ID = 'dsd-3-4-10amp';
export const LOTION_NAME = 'Лосьон Диксидокс Де Люкс форте 3.4, 10 ампул';
/** Товар со скидкой за курс (цена фасовки ниже штук × цена) — Kirkland. */
export const KIRKLAND = '/tovar/minoksidil-kirkland-5';

/** Поля получателя на /zakaz; `index` — заполнить и необязательный индекс. */
export const fillRecipient = async (page: Page, { index = false } = {}) => {
  await page.getByLabel('Имя и фамилия').fill('Иванова Анна');
  await page.getByLabel('Телефон').fill('80291234567');
  await page.getByLabel('Город или населённый пункт').fill('Смолевичи');
  if (index) await page.getByLabel('Индекс (необязательно)').fill('222201');
};

/** Нарушения CSP из консоли браузера; проверять `expect(violations).toEqual([])` в конце теста. */
export const watchCsp = (page: Page): string[] => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) violations.push(m.text());
  });
  return violations;
};

/**
 * Отправить заказ и вернуть тело запроса. Сервер подменён: настоящих заказов эти тесты не создают
 * (лимит «5 заказов с адреса за 10 минут» нужен другим тестам).
 */
export const submitOrder = async (page: Page) => {
  await page.route('**/api/order', (route) =>
    route.fulfill({ status: 201, json: { number: '1001', total: 27500 } }),
  );
  const request = page.waitForRequest(
    (r) => r.url().endsWith('/api/order') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Заказать' }).click();
  return (await request).postDataJSON() as {
    promo: string | null;
    lines: { productId: string; units: number }[];
    attribution: Record<string, string>;
  };
};

/** Меню шапки на телефоне — в <details>: открыть, чтобы ссылки стали видны. */
export const openMenu = async (page: Page) => {
  await page.locator('header details.site-menu summary').click();
};
