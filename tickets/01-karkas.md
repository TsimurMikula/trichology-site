# 01: Каркас, выкладка и защита

**Что сделать:** пустой сайт на Angular 22 собирается в готовый HTML и вместе с `/api/health` выкладывается одним Cloudflare Worker в тестовое окружение; каждый push в `main` проходит проверки и выкладывается сам; рабочее окружение настроено, но закрыто (`workers.dev` выключен, домен — в задаче 08).
**Заблокирована:** нет — можно начинать.
**Статус:** готова к работе
**Модель / effort:** Sonnet 5.5 / medium, в конце — ревью Opus 5.5 / high (`simplify` + просмотр конфигов). Без `/implement`.
**Читать:** `site/ARCHITECTURE.md` §0, §2, §8а, §8б; `site/docs/server.md` §8г, §9; `docs/adr/0003`.
**Швы для тестов:** логики нет — проверяем, что всё собирается и проверки CI ловят ошибки.

## Шаги
1. `wizard` (скилл) для пользователя: аккаунт Cloudflare (почта + пароль, 2FA), токен Cloudflare для CI с правами только на Workers и D1, секреты GitHub, 2FA на GitHub. Angular CLI MCP (`npx -y @angular/cli mcp --read-only`) — спросить одобрение.
2. Проект Angular 22 в `site/` (версия закреплена), standalone, без zone.js, пререндер всех маршрутов, адреса без `/` на конце; страница 404.
3. Папки по §2: `domain/` (пусто + `vitest.config.ts`), `worker/` с `/api/health`, `content/` (пусто), `tsconfig.worker.json`, `proxy.conf.json` (`ng serve` → `wrangler dev`).
4. `wrangler.jsonc`: окружение `test` (адрес `workers.dev`, Worker на всех путях добавляет `X-Robots-Tag: noindex`) и `production` (`workers_dev: false`, `run_worker_first` только `/api/*`); `assets.directory`, `not_found_handling: "404-page"`, `html_handling: "drop-trailing-slash"`, `observability.enabled`.
5. Заголовки защиты на всех ответах: CSP (свой домен; Метрика, Meta, TikTok, Turnstile — заранее в списке), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`. Проверить, умеет ли Angular 22 строгий CSP по хешам для пререндера (`autoCsp`); если нет — CSP списком.
6. Проверки: ESLint (строгий TS; границы — `domain` не импортирует Angular и Cloudflare, `src` и `worker` не импортируют друг друга; запрет `innerHTML` и `bypassSecurityTrust*`), Prettier, stylelint (HEX только в `tokens.css`), Vitest, Playwright (главная открывается; 404 отдаёт код 404).
7. GitHub Actions: lint → stylelint → Vitest → сборка → e2e → лимиты размера → `gitleaks` → `npm audit --audit-level=high` → `wrangler deploy --env test`. Действия закреплены по хешу, у `GITHUB_TOKEN` минимальные права. Dependabot — раз в неделю.
8. Замерить размер пустой сборки и закрепить лимиты в `angular.json` = факт + 20 % (ориентир — §8а).
9. Проверить откат: выложить, `wrangler rollback`, выложить снова. Фактические команды — в `site/docs/server.md`, если отличаются.

## Готово, когда
- [ ] Тестовый адрес `workers.dev` открывает пустую страницу, `/api/health` → `{ "ok": true }`; в ответах есть `X-Robots-Tag: noindex` и заголовки защиты.
- [ ] Несуществующий адрес → страница 404 с кодом 404.
- [ ] Push в `main` → CI зелёный → выкладка в тест; намеренная ошибка (HEX в компоненте, импорт Angular в `domain`, ключ в коде) роняет CI.
- [ ] Лимиты размера закреплены; откат проверен.
- [ ] `site/README.md` — как запустить у себя (Windows, Cursor / VS Code): нужная версия Node.js, установка, одна команда для сайта + API вместе (`npm run dev`), тесты в режиме наблюдения, Playwright UI, рекомендуемые расширения (`.vscode/extensions.json`: Angular Language Service, ESLint, Prettier, Vitest, Playwright). Проверено с нуля по этой инструкции.
- [ ] Коммит, push, запись в `handoff/`.

**Не входит:** домен, D1, Telegram, данные товаров, дизайн.
