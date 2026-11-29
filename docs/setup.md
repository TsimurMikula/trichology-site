# Сайт «Густота» — запуск у себя (Windows, Cursor / VS Code)

Устройство — [ARCHITECTURE.md](../ARCHITECTURE.md), правила — [CLAUDE.md](../CLAUDE.md).

## Нужно один раз
1. **Node.js 24** (LTS) — https://nodejs.org (версия в `.nvmrc`; npm идёт в комплекте). Проверка: `node -v` → `v24.x`.
2. **Git** и этот репозиторий.
3. В Cursor / VS Code откройте папку репозитория и согласитесь поставить рекомендуемые расширения из `.vscode/extensions.json`: Angular Language Service, ESLint, Prettier, Vitest, Playwright, Stylelint.
4. В терминале, в корне репозитория:
   ```bash
   npm ci
   npx playwright install chromium
   ```

## Каждый день
| Что | Команда |
|---|---|
| Сайт + API вместе (сайт — http://localhost:4200, API — через прокси на :8787) | `npm run dev` |
| Тесты логики и сервера (Vitest) в режиме наблюдения | `npm run test:watch` |
| Тесты один раз | `npm test` |
| e2e-тесты (Playwright) один раз / с окном и перемоткой | `npm run e2e` / `npm run e2e:ui` |
| Все проверки как в CI: типы, ESLint, стили, формат | `npm run lint && npm run lint:css && npm run format:check` |
| Выправить формат | `npm run format` |
| Боевая сборка (HTML + лимиты размера) | `npm run build` |

Файл `dist/browser` — готовый сайт; `npm run e2e` сам собирает его и поднимает Worker.

## Заказы локально
- `npm run dev` сам создаёт таблицы в локальной базе (миграции `worker/migrations`). Без секретов Telegram заказ пишется только в базу — это нормально.
- Чтобы заказы шли в тестовый чат и локально: файл `.dev.vars` (не в git) со строками `TELEGRAM_BOT_TOKEN=…` и `TELEGRAM_CHAT_ID=…` (значения — в `private/wizard-03.env` закрытого репозитория).
- Посмотреть заказы: `npx wrangler d1 execute gustota-test --local --env test --command "SELECT id + 1000 AS number, created_at, total FROM orders"` (для тестового сайта — `--remote`).
- Бот, тестовый чат, база и секреты теста создаются один раз: `bash scripts/wizard-03-telegram-d1.sh` из корня репозитория.

## Выкладка и откат
- **Тест выкладывается сам:** push в `main` → GitHub Actions → миграции D1 → `wrangler deploy --env test` (секреты `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` создаёт `scripts/wizard-01-accounts.sh`, запуск из корня репозитория: `bash scripts/wizard-01-accounts.sh`).
- **Рабочее окружение** (`npm run deploy:production`) настроено, но закрыто: `workers_dev: false`, адреса нет до задачи 08. Руками не выкладываем.
- **Откат за минуту:** `npx wrangler deployments list --env test` → `npx wrangler rollback <id прошлой версии> --env test`. Для рабочего — то же без `--env test`.

## Если что-то не так
- `npm run dev` пишет про занятый порт → закройте старый `wrangler`/`ng serve` (Ctrl-C в терминале).
- Playwright не находит браузер → `npx playwright install chromium`.
- Сборка упала на `finish-dist` с хешем → Angular изменил встроенный скрипт: скопируйте предложенный хеш в `INLINE_SCRIPT_HASHES` (`worker/src/headers.ts`).
