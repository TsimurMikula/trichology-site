import { defineConfig } from 'vitest/config';

// Логика магазина (domain/) и сервер (worker/) — обычные тесты без браузера.
export default defineConfig({
  test: {
    include: ['domain/**/*.test.ts', 'worker/**/*.test.ts', 'content/**/*.test.ts'],
    passWithNoTests: true,
  },
});
