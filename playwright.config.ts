import { defineConfig, devices } from '@playwright/test';

// e2e идут против собранного сайта и настоящего Worker (wrangler dev, окружение test).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: { baseURL: 'http://localhost:8787' },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: {
    // Своя пустая база на каждый запуск: лимит «5 заказов с адреса» не копится между прогонами.
    // В CI сайт уже собран шагом «Сборка» — второй раз не собираем.
    command: process.env['CI'] ? 'npm run e2e:api' : 'npm run build && npm run e2e:api',
    url: 'http://localhost:8787/api/health',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
