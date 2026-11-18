import { expect, test } from '@playwright/test';
import home from '../content/home.json' with { type: 'json' };
import { watchCsp } from './helpers';

test('главная открывается', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  const first = home.blocks[0];
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    (first && 'headline' in first ? first.headline : undefined) ?? '',
  );
});

test('несуществующий адрес — страница 404 с кодом 404', async ({ page }) => {
  const response = await page.goto('/net-takoj-stranicy');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Страница не найдена');
});

test('нет файла .js — 404 без кэша: после выкладки файл появится, браузер не запомнит «нет» (N106)', async ({
  request,
}) => {
  const missing = await request.get('/chunk-Zz9Yy8Xx.js');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control']).toBe('no-store');
  const page = await request.get('/net-takoj-stranicy');
  expect(page.status()).toBe(404);
  expect(page.headers()['cache-control']).toBe('no-store');
});

test('/api/health отвечает ok', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

test('заголовки защиты и noindex в тестовом окружении', async ({ request }) => {
  for (const path of ['/', '/api/health', '/net-takoj-stranicy']) {
    const headers = (await request.get(path)).headers();
    expect(headers['x-robots-tag'], path).toContain('noindex');
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'");
    expect(headers['strict-transport-security'], path).toBeTruthy();
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    expect(headers['referrer-policy'], path).toBeTruthy();
    expect(headers['permissions-policy'], path).toBeTruthy();
  }
});

// Встроенные скрипты (в том числе повтор нажатий до запуска JS, N62) — по хешам в worker/src/headers.ts
test('CSP не блокирует страницы', async ({ page }) => {
  const violations = watchCsp(page);
  for (const url of [
    '/',
    '/tovary',
    '/minoksidil',
    '/podbor',
    '/podbor/rost',
    '/podbor?cel=rost',
  ]) {
    await page.goto(url);
    await page.waitForLoadState('networkidle');
  }
  // Нажатие на /podbor/rost: ответ записывается, переход ко 2-му вопросу без ошибок
  await page.goto('/podbor/rost');
  await page.waitForLoadState('networkidle');
  await page.locator('main button, main a.chip').first().click();
  await page.waitForLoadState('networkidle');
  expect(violations).toEqual([]);
});

test('служебные страницы открываются, в подвале есть ссылки на них', async ({ page }) => {
  for (const path of ['/dostavka-oplata', '/vozvrat', '/politika', '/kontakty']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
  }
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Доставка и оплата' }).last()).toBeVisible();
});

test('подвал ведёт на подборки и витрины («Средства по задаче»)', async ({ page }) => {
  await page.goto('/');
  for (const href of ['/protiv-vypadeniya', '/dlya-rosta', '/minoksidil', '/boroda']) {
    await expect(page.locator(`footer a[href="${href}"]`)).toHaveCount(1);
  }
  // Подборка без товаров в подвал не попадает — сборка не пропустит (N61)
  await expect(page.locator('footer a[href="/uhod"]')).toHaveCount(0);
});

test('чипы на главной — первый вопрос подбора: ссылка с ответом и ot=glavnaya, подбор продолжает со 2-го вопроса', async ({
  page,
}) => {
  await page.goto('/');
  const chip = page.getByRole('link', { name: /Волос стало меньше/ });
  await expect(chip).toHaveAttribute('href', '/podbor/rost?ot=glavnaya');
  await chip.click();
  await expect(page).toHaveURL(/\/podbor\/rost\?ot=glavnaya/);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Что вас беспокоит?');
});

test('телефон: кнопка подбора прилипает к низу только после первого экрана', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const pin = page.locator('.pin a');
  const top = () => pin.evaluate((el) => el.getBoundingClientRect().top);
  const height = page.viewportSize()?.height ?? 0;
  expect(await top()).toBeGreaterThanOrEqual(height); // первый экран: кнопки внизу нет
  await page.evaluate(() => {
    window.scrollTo(0, 1200);
  });
  await expect.poll(top).toBeLessThan(height);
  await expect(pin).toHaveAttribute('href', '/podbor');
  // Прибита к низу окна (fixed), а не прилипает в потоке (sticky + top: 100%): у sticky на телефоне,
  // пока прячется адресная строка, был зазор и прыжок после остановки прокрутки (п. 7а.1)
  expect(await pin.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
  await expect
    .poll(() => pin.evaluate((el) => Math.round(el.getBoundingClientRect().bottom)))
    .toBe(height);
  // У подвала кнопка уходит — подвал не закрыт
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect.poll(top).toBeGreaterThanOrEqual(height);
});

test('/_bloki: все виды блоков, закрыта от поиска, якорь ведёт к блоку', async ({
  page,
  request,
}) => {
  const response = await page.goto('/_bloki');
  expect(response?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  for (const type of [
    'hero',
    'quiz-chips',
    'products',
    'steps',
    'timeline',
    'why',
    'text',
    'links',
    'faq',
    'contacts',
  ]) {
    await expect(page.locator(`app-${type}-block`).first(), type).toBeAttached();
  }
  await expect(page.locator('app-product-card')).toHaveCount(3);
  await expect(page.locator('section.block[data-tone="soft"]')).toHaveCount(1);
  await page.getByRole('link', { name: 'К вопросам ниже' }).click();
  await expect(page).toHaveURL(/\/_bloki#voprosy$/);
  await expect(page.locator('#voprosy')).toBeInViewport();

  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /_');
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('_bloki');
});

test('долгий кэш: JS и CSS с хешем в имени — immutable, страницы — без него (N62)', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const files = await page.evaluate(() => [
    ...[...document.querySelectorAll('script[src]')].map((s) => (s as HTMLScriptElement).src),
    ...[...document.querySelectorAll('link[rel="stylesheet"], link[rel="modulepreload"]')].map(
      (l) => (l as HTMLLinkElement).href,
    ),
  ]);
  expect(files.length).toBeGreaterThan(1);
  for (const url of files) {
    const response = await request.get(url);
    expect(response.headers()['cache-control'], url).toContain('immutable');
  }
  const html = await request.get('/podbor/rost');
  expect(html.headers()['cache-control'] ?? '').not.toContain('immutable');
});
