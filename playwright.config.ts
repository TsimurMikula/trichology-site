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
    command: 'npm run build && npx wrangler dev --env test --port 8787',
    url: 'http://localhost:8787/api/health',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
