import { expect, test } from '@playwright/test';
import site from '../content/site.json' with { type: 'json' };

test('главная открывается', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(site.name);
});

test('несуществующий адрес — страница 404 с кодом 404', async ({ page }) => {
  const response = await page.goto('/net-takoj-stranicy');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Страница не найдена');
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

test('CSP не блокирует страницу', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) violations.push(m.text());
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(violations).toEqual([]);
});
