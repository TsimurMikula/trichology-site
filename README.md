# trichology-site — online shop for hair-loss care

Working name of the shop: «Густота» (Gustota).

**Live test version:** https://gustota-test.mikulatsimur.workers.dev (test environment: orders go to a test Telegram chat, the site is hidden from search engines).

A small e-commerce site for a sole proprietor in Minsk who sells cosmetics against hair loss: catalog, product pages, a short quiz that picks products, and an order form. No accounts and no online payment — the order lands in the owner's Telegram chat, and the owner moves it through statuses with buttons right in Telegram.

Built in about two weeks (November 2026) with Claude Code: I set the tasks, made the decisions and checked the result; Claude Code wrote the code.

## How an order works

```
Order form (static page)
   → Cloudflare Worker  POST /api/order   — validates input and Turnstile, recalculates the total with the same domain/ functions as the site
   → Cloudflare D1                         — stores the order
   → Telegram bot                          — message to the shop chat with status buttons (confirmed → sent → paid / refused / cancelled)
```

If Telegram is down, the order is still saved and a scheduled job re-sends it within minutes; if the API is down, the customer sees a button to order via Telegram directly.

## Stack

- **Angular 22**, pre-rendered to static HTML (SSG), standalone components, signals
- **Cloudflare Workers + D1** (SQLite) for the API, static assets served by the same Worker
- **TypeScript** everywhere; shop logic (prices, quiz, promo codes, order validation) lives in `domain/` as pure functions shared by the site and the Worker
- Content in `content/*.json`, validated by Valibot schemas at build time (no CMS — see [ADR 0002](docs/adr/0002-json-bez-cms.md))

## Quality

- **Lighthouse (mobile): 99–100** on all page types (measured 15.11.2026)
- JS budget: ≤ 110 KB on any page, enforced in CI (Angular budgets + a dist check)
- **Tests:** 566 Vitest tests for domain logic and the Worker (test-first on the seams), Playwright e2e for the main flows, axe accessibility checks on every page type
- **CI (GitHub Actions):** gitleaks, dependency audit, ESLint, type check, Prettier, Stylelint, unit tests, build, e2e — then automatic deploy to the test environment; one-click rollback workflow
- Security: strict CSP with script hashes, Turnstile captcha, secrets only in Cloudflare / GitHub secrets, no customer data in logs or analytics

## How it was made with Claude Code

- [CLAUDE.md](CLAUDE.md) — rules for every session
- [ARCHITECTURE.md](ARCHITECTURE.md), [GLOSSARY.md](GLOSSARY.md), [docs/adr/](docs/adr/) — architecture, shared vocabulary, decisions with reasons
- [tickets/](tickets/) — one file per task: what to build, which seams to test, how to check it
- `scripts/wizard-*.sh` — step-by-step scripts for the parts only a human can do (accounts, bot, secrets)

Docs, tickets and commit messages are in Russian. Business research (market, suppliers, prices) stays in a separate private repository, so some links to `research/` and `handoff/` in the docs point to files that are not here.

## Run locally

See [docs/setup.md](docs/setup.md) (Node 24, `npm ci`, `npm run dev`).

## Notes

Product photos and descriptions belong to their manufacturers and are used only for this test site.

---

# trichology-site — интернет-магазин средств против выпадения волос

Рабочее название магазина — «Густота».

**Тестовая версия:** https://gustota-test.mikulatsimur.workers.dev (заказы уходят в тестовый чат Telegram, сайт закрыт от поиска).

Небольшой магазин для ИП в Минске: каталог, карточки товаров, подбор средства по нескольким вопросам и форма заказа. Без личного кабинета и онлайн-оплаты — заказ приходит в Telegram-чат владельца, статусы он меняет кнопками прямо в Telegram.

Сделан примерно за две недели (ноябрь 2026) с Claude Code: постановка задач, решения и проверка — мои, код писал Claude Code.

## Как проходит заказ

Форма (статическая страница) → Cloudflare Worker `POST /api/order` (проверка данных и капчи Turnstile, пересчёт суммы теми же функциями из `domain/`, что и на сайте) → база Cloudflare D1 → бот Telegram: сообщение в чат магазина с кнопками статусов. Telegram недоступен — заказ всё равно сохранён и уйдёт позже; API недоступен — покупатель видит кнопку заказа через Telegram.

## Стек

Angular 22 (готовый HTML при сборке), Cloudflare Workers + D1, TypeScript; логика магазина — чистые функции в `domain/`; товары и тексты — `content/*.json` со схемами Valibot.

## Качество

Lighthouse на телефоне 99–100; JS ≤ 110 КБ на странице (проверяет CI); Vitest (логика и сервер, тест первым), e2e Playwright, axe на всех типах страниц; CI — gitleaks, аудит пакетов, линтеры, типы, тесты, сборка, e2e и автоматическая выкладка в тест; откат одной кнопкой.

## Как сделано с Claude Code

`CLAUDE.md` — правила сессий; `ARCHITECTURE.md`, `GLOSSARY.md`, `docs/adr/` — устройство, словарь, решения; `tickets/` — задача на файл; `scripts/wizard-*.sh` — пошаговые сценарии для того, что делает человек. Исследования рынка и поставщиков — в закрытом репозитории, поэтому ссылки на `research/` и `handoff/` в документах ведут на файлы, которых здесь нет.

Запуск у себя — [docs/setup.md](docs/setup.md).

Фото и описания товаров принадлежат производителям и используются только для тестового сайта.
