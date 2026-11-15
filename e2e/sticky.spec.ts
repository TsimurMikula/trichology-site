// Липкие панели внизу экрана (телефон) — поверх всей страницы при любой прокрутке (п. 7в.1).
import { expect, test, type Page } from '@playwright/test';
import { LOTION } from './helpers';

/**
 * Прокрутить страницу сверху вниз шагами по 60 px; в каждой точке, где панель на экране,
 * спросить браузер, что нарисовано в 5 точках по ширине панели на её средней линии.
 * Вернуть точки, где сверху не панель, — «прокрутка → что поверх».
 */
const coveredPoints = (page: Page, panel: string) =>
  page.evaluate(async (selector) => {
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const bad: string[] = [];
    const height = window.innerHeight;
    const end = document.documentElement.scrollHeight - height;
    let seen = 0;
    for (let y = 0; ; y = Math.min(y + 60, end)) {
      window.scrollTo(0, y);
      await frame();
      const el = document.querySelector(selector);
      if (!el) return ['панели нет'];
      const r = el.getBoundingClientRect();
      const top = Math.max(r.top, 0);
      const bottom = Math.min(r.bottom, height);
      // Панель на экране хотя бы на 20 px (на стыке она плавно уезжает)
      if (bottom - top >= 20) {
        seen++;
        const mid = (top + bottom) / 2;
        for (const share of [0.05, 0.25, 0.5, 0.75, 0.95]) {
          const hit = document.elementFromPoint(r.left + r.width * share, mid);
          if (hit && !el.contains(hit)) {
            const cls = hit.getAttribute('class');
            const name = `${hit.tagName.toLowerCase()}${cls ? '.' + cls.replace(/ /g, '.') : ''}`;
            bad.push(`прокрутка ${String(Math.round(y))}: ${name}`);
          }
        }
      }
      if (y >= end) break;
    }
    return seen ? [...new Set(bad)] : ['панель ни разу не на экране'];
  }, panel);

const pages: [string, string, string][] = [
  ['карточка', LOTION, 'app-sticky-bar'],
  ['витрина /minoksidil', '/minoksidil', 'app-sticky-bar'],
  ['витрина /boroda', '/boroda', 'app-sticky-bar'],
  [
    'итог подбора',
    '/podbor?o=cel-vypadenie_pol-muzh_gde-vsya_kak-gody_kozha-normalnaya',
    'app-sticky-bar',
  ],
  ['заказ', '/zakaz?tovar=lotion-x-100&kol=3', 'app-sticky-bar'],
  ['главная', '/', '.pin .button'],
];

for (const [name, url, panel] of pages) {
  test(`телефон, ${name}: при прокрутке до подвала ничто не рисуется поверх липкой панели (п. 7в.1)`, async ({
    page,
  }) => {
    await page.goto(url);
    await page.waitForLoadState(url.startsWith('/zakaz') ? 'load' : 'networkidle');
    await page.locator(panel).waitFor({ state: 'attached' });
    expect(await coveredPoints(page, panel)).toEqual([]);
  });
}

/**
 * Пройти страницу по Tab от начала до конца; вернуть элементы, которые получили фокус, но не видны:
 * липкая кнопка, уехавшая за край окна (translate), должна выпадать из порядка Tab (п. 8).
 */
const offscreenFocus = async (page: Page) => {
  const bad: string[] = [];
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      const visible = r.bottom > 1 && r.top < window.innerHeight - 1 && r.width > 0;
      const text = el.textContent.trim().slice(0, 30);
      return {
        visible,
        name: `${el.tagName.toLowerCase()} «${text}»`,
        footer: !!el.closest('footer'),
      };
    });
    if (!info) break;
    if (!info.visible) bad.push(info.name);
    if (info.footer) break; // дошли до подвала — липких кнопок дальше нет
  }
  return [...new Set(bad)];
};

for (const [name, url] of [
  ['карточка', LOTION],
  ['витрина /minoksidil', '/minoksidil'],
  ['главная', '/'],
] as const) {
  test(`телефон, ${name}: липкая «Заказать» за краем окна не получает фокус по Tab (п. 8)`, async ({
    page,
  }) => {
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    expect(await offscreenFocus(page)).toEqual([]);
  });
}

test('телефон: скрытая липкая кнопка возвращается, когда основная ушла за верх окна (п. 8)', async ({
  page,
}) => {
  await page.goto(LOTION);
  await page.waitForLoadState('networkidle');
  await page.locator('app-buy-box .button.order').scrollIntoViewIfNeeded();
  await expect(page.locator('app-sticky-bar')).toBeHidden();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(page.locator('app-sticky-bar .button')).toBeVisible();

  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.pin .button')).toBeHidden();
  await page.evaluate(() => {
    window.scrollTo(0, window.innerHeight * 1.5);
  });
  await expect(page.locator('.pin .button')).toBeVisible();
});
