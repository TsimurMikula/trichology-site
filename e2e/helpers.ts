// Общее для e2e: адрес основного товара, заполнение получателя, сбор нарушений CSP.
import type { Page } from '@playwright/test';

export const LOTION = '/tovar/losyon-protiv-vypadeniya-x';

/** Поля получателя на /zakaz; `index` — заполнить и необязательный индекс. */
export const fillRecipient = async (page: Page, { index = false } = {}) => {
  await page.getByLabel('Фамилия и имя').fill('Иванова Анна');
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
